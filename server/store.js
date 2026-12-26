'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { isDeepStrictEqual } = require('util');
const { cleanDisplayName, HEROES, MAX_KILLS_BY_LEVEL, MIN_TIME_BY_LEVEL } = require('./security'); // §94/§96/§105 restored rows meet creation rules (name, hero, date, kills/time plausibility)

// Atomic JSON leaderboard store (Phase 7 foundation).
//
// Deliberately an abstraction with a tiny surface (load / addScore /
// listScores / consumeNonce) so production can swap in SQLite/Postgres
// once delight chooses hosting. The file lives OUTSIDE the static web
// allowlist (ELAH_DATA_DIR, default ./.elah-data) and is never served.
//
// Durability rules:
// - writes go to a temp file in the same directory, fsync, then rename
//   over the target (atomic on POSIX), keeping the previous good file
//   as .bak;
// - a corrupt main file falls back to .bak; if both are corrupt the
//   store fails closed (throws) instead of silently resetting history.
// Retention is per chapter, not one global top-500: boards are queried
// per level, and a global kills-sorted cap would evict every low-kill
// chapter (e.g. Stephen's non-combat endurance) once 500 high-kill
// scores exist. 36 chapters x 120 retained (100 board + 20 backfill) worst case.
const MAX_PER_LEVEL = 100; // visible board size per chapter
const RETAIN_PER_LEVEL = 120; // §104 buffer rows so hiding a score backfills the board
const MAX_STORE_BYTES = 8 * 1024 * 1024;
const MAX_NONCES = 15000; // §73 > 120/min budget x 120min token TTL (14,400), no sustained-load blackout
function compareScores(a, b) {
  return b.kills - a.kills || a.time - b.time || String(a.date).localeCompare(String(b.date));
}
const compareSpeed = (a, b) => a.time - b.time || b.kills - a.kills || String(a.date).localeCompare(String(b.date));
// Retain the union of top-by-kills and fastest-by-time per chapter, so the
// speed board cannot be starved by high-kill rows (Stephen/Daniel clears).
// Hidden rows have their own bounded retention pool and cannot starve the
// visible board while awaiting possible restoration.
function retainScores(scores, perLevel = RETAIN_PER_LEVEL, pinId = null) {
  const kept = new Map();
  // §106 pin: hide/restore must not evict its own target and then audit
  // success for a deleted row; pool normalises on the next retain.
  if (pinId !== null) { const pin = scores.find(s => s.id === pinId); if (pin) kept.set(pin.id, pin); }
  for (const cmp of [compareScores, compareSpeed]) {
    const counts = new Map();
    for (const score of scores.slice().sort(cmp)) {
      const key = `${score.level}:${score.hidden ? 'hidden' : 'visible'}`;
      const n = counts.get(key) || 0;
      if (n >= perLevel) continue;
      counts.set(key, n + 1);
      kept.set(score.id, score);
    }
  }
  return [...kept.values()].sort(compareScores);
}
function clampLimit(limit, fallback, max) {
  return Number.isFinite(limit) ? Math.min(max, Math.max(1, Math.floor(limit))) : fallback;
}

class LeaderboardStore {
  constructor(dataDir) {
    this.dir = dataDir;
    this.file = path.join(dataDir, 'leaderboard.json');
    this.backup = this.file + '.bak';
    this.data = null;
    this.loadError = null;
    try { this.data = this._load(); } catch (e) { this.loadError = e; }
  }

  _empty() { return { version: 1, scores: [], usedNonces: {} }; }

  _parse(raw) {
    const data = JSON.parse(raw);
    if (!data || data.version !== 1 || !Array.isArray(data.scores) ||
        !data.usedNonces || typeof data.usedNonces !== 'object' || Array.isArray(data.usedNonces)) {
      throw new Error('leaderboard store has unexpected shape');
    }
    const seenIds = new Set();
    // Known fields only, bounded like creation (§62): a restored row must
    // not carry a megabyte hero/date object into the public board.
    data.scores = retainScores(data.scores.flatMap(s => {
      if (!s || typeof s !== 'object' || typeof s.id !== 'string' || !s.id || s.id.length > 64 ||
        /[\u0000-\u001f\u007f]/.test(s.id) ||
        typeof s.name !== 'string' || (cleanDisplayName(s.name, null) !== s.name && !/^\p{L}$/u.test(s.name)) || // §94 Admin<bidi><script> restored verbatim; legacy single letter stays
        typeof s.hero !== 'string' || !HEROES.has(s.hero) || // §96 restored hero 'admin'/profanity loaded healthy onto the public board
        !Number.isInteger(s.level) || s.level < 1 || s.level > 36 ||
        !Number.isInteger(s.kills) || s.kills < 0 || s.kills > (MAX_KILLS_BY_LEVEL[s.level] ?? 1000) || /* §105 restored row must meet per-level plausibility, not just global caps */
        !Number.isInteger(s.time) || s.time < (MIN_TIME_BY_LEVEL[s.level] ?? 0) || s.time > 7200 ||
        typeof s.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s.date) ||
        !(() => { const d = new Date(s.date + 'T00:00:00Z'); return !Number.isNaN(d) && d.toISOString().slice(0, 10) === s.date && d.getTime() <= Date.now() + 86400000; })() || // §96 rollover (2026-02-31) and far-future (2999) dates restored verbatim
        (s.hidden !== undefined && typeof s.hidden !== 'boolean')) return []; // §104 deliberate: a corrupt leaderboard row is dropped, not evidence; moderation records fail closed instead
      if (seenIds.has(s.id)) return []; // duplicate ids corrupt rank/hide lookups
      seenIds.add(s.id);
      return [{ id: s.id, name: s.name, hero: s.hero, level: s.level, kills: s.kills,
        time: s.time, verified: false, plausible: true, date: s.date,
        ...(s.hidden ? { hidden: true } : {}) }];
    }));
    // Nonces: only unexpired keys survive a reload. More unexpired
    // nonces than the cap means a legacy/tampered store: fail closed
    // (backup fallback) instead of slicing some away and making their
    // run tokens replayable before expiry.
    const nowMs = Date.now();
    // §105 live nonces are SHA-256 hex expiring within the 2h run TTL;
    // a far-future or non-hex restored nonce pinned capacity forever
    // (prune only drops expired), permanently refusing submissions.
    const liveNonces = Object.entries(data.usedNonces)
      .filter(([k, exp]) => /^[a-f0-9]{64}$/.test(k) && Number.isFinite(exp) && exp > nowMs && exp <= nowMs + 2 * 60 * 60 * 1000 + 5 * 60 * 1000);
    if (liveNonces.length > MAX_NONCES) throw new Error('leaderboard store has too many unexpired nonces');
    data.usedNonces = Object.fromEntries(liveNonces);
    return data;
  }

  _readBounded(file) {
    const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK || 0));
    try { const st = fs.fstatSync(fd); if (!st.isFile()) throw new Error('leaderboard store is not a regular file'); if (st.size > MAX_STORE_BYTES) throw new Error('leaderboard store exceeds size bound'); const buf = Buffer.alloc(st.size); let off = 0; while (off < st.size) { const n = fs.readSync(fd, buf, off, st.size - off, off); if (!n) break; off += n; } return buf.subarray(0, off).toString('utf8'); } finally { fs.closeSync(fd); }
  }
  _load() {
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    let mainErr = null;
    try { return this._parse(this._readBounded(this.file)); }
    catch (e) { mainErr = e; }
    // Main missing/corrupt: the backup is the recovery copy either way.
    // Returning empty on ENOENT ignored a good .bak, and the next persist
    // then copied the fresh empty main over it, destroying the history.
    try { const data = this._parse(this._readBounded(this.backup)); this._recoveredFromBackup = true; return data; }
    catch (e) {
      if (mainErr.code === 'ENOENT' && e.code === 'ENOENT') return this._empty();
      throw new Error(`leaderboard store corrupt and backup unreadable: ${mainErr.message}`);
    }
  }
  // Snapshot-rollback mutation: if persist fails, in-memory state must
  // match disk exactly (evicted scores / pruned nonces included), or the
  // running server silently diverges from what a restart would load.
  // §65: clone + deep-equal for the snapshot/no-op check, so the mutated
  // state is JSON.stringify'd exactly once and that payload is handed
  // to _persist (previously stringified for compare and again to write).
  _mutate(fn) {
    if (this.loadError) throw this.loadError;
    const before = structuredClone(this.data);
    let result;
    try { result = fn(); }
    catch (e) { this.data = before; throw e; }
    // No-op mutations (e.g. hiding an already-hidden score during
    // pending-intent reconcile) must not persist or churn the backup.
    if (isDeepStrictEqual(this.data, before)) return result;
    try { this._persist(JSON.stringify(this.data)); }
    catch (e) { this.data = before; throw e; }
    return result;
  }

  get healthy() { return !this.loadError; }

  _persist(payload) {
    if (this.loadError) throw this.loadError;
    if (Buffer.byteLength(payload) > MAX_STORE_BYTES) throw new Error('leaderboard store exceeds size bound'); // §70 never persist a file load would refuse
    const tmp = `${this.file}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
    try {
    const fd = fs.openSync(tmp, 'w', 0o600);
    try {
      fs.writeFileSync(fd, payload);
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    if (!this._recoveredFromBackup) {
      // §66 backup must be durable before main is replaced: copy via
      // temp file, fsync it, rename into place, fsync the directory.
      const bakTmp = `${this.backup}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
      try {
        fs.copyFileSync(this.file, bakTmp); fs.chmodSync(bakTmp, 0o600);
        const bakFd = fs.openSync(bakTmp, 'r'); try { fs.fsyncSync(bakFd); } finally { fs.closeSync(bakFd); }
        fs.renameSync(bakTmp, this.backup);
        try { const d = fs.openSync(this.dir, 'r'); try { fs.fsyncSync(d); } finally { fs.closeSync(d); } } catch { /* best-effort */ }
      } catch (e) { try { fs.unlinkSync(bakTmp); } catch { /* gone */ } if (e.code !== 'ENOENT') throw e; }
    }
    fs.renameSync(tmp, this.file);
    try {
      const dirFd = fs.openSync(this.dir, 'r');
      try { fs.fsyncSync(dirFd); } finally { fs.closeSync(dirFd); }
    } catch { /* directory fsync is best-effort on some platforms */ }
    this._recoveredFromBackup = false;
    } catch (e) {
      // A failed persist must not leak its temp file: repeated failures
      // (full disk, replaced main) would litter the data dir unboundedly.
      try { fs.unlinkSync(tmp); } catch { /* already renamed/gone */ }
      throw e;
    }
  }

  _pruneNonces(nowMs) {
    // Expired only. Evicting an unexpired nonce to make room would make
    // its consumed run token replayable; at capacity new submissions
    // are refused instead (see consumeNonce/submitScore).
    const nonces = this.data.usedNonces;
    for (const k of Object.keys(nonces)) if (!(nonces[k] > nowMs)) delete nonces[k];
  }
  _nonceCapacityFull(nowMs) {
    this._pruneNonces(nowMs);
    return Object.keys(this.data.usedNonces).length >= MAX_NONCES;
  }

  // Exact replay peek (§65): same truthiness check consumeNonce /
  // submitScore apply, so the server can refuse a replay before it
  // spends any global mutation budget. An expired-but-unpruned nonce
  // still counts, exactly as it would in submitScore.
  hasUsedNonce(nonceHash) {
    if (this.loadError) throw this.loadError;
    return !!this.data.usedNonces[nonceHash];
  }

  // Returns false if the nonce was already consumed (replay), or
  // 'capacity' when the unexpired-nonce cap is full (nothing evicted).
  consumeNonce(nonceHash, expiresAtMs, nowMs) {
    if (this.hasUsedNonce(nonceHash)) return false;
    return this._mutate(() => {
      if (this._nonceCapacityFull(nowMs)) return 'capacity';
      this.data.usedNonces[nonceHash] = expiresAtMs;
      return true;
    });
  }

  // Atomic score submission: nonce consumption + score row in ONE
  // persist, so a failure/crash between them cannot burn the run token
  // with no score recorded. Returns false on replay, 'capacity' when
  // the unexpired-nonce cap is full, else the rank.
  submitScore(entry, nonceHash, expiresAtMs, nowMs) {
    if (this.hasUsedNonce(nonceHash)) return false;
    return this._mutate(() => {
      if (this._nonceCapacityFull(nowMs)) return 'capacity';
      this.data.usedNonces[nonceHash] = expiresAtMs;
      if (!this.data.scores.some(s => s.id === entry.id)) {
        this.data.scores = retainScores([...this.data.scores, entry]);
      }
      const row = this.data.scores.find(s => s.id === entry.id);
      if (!row || row.hidden) return null;
      const board = this.data.scores.filter(s => s.level === row.level && !s.hidden).sort(compareScores);
      const i = board.findIndex(s => s.id === entry.id);
      return i === -1 || i >= MAX_PER_LEVEL ? null : i + 1; /* §104 buffer rows retained, not ranked */
    });
  }

  addScore(entry) {
    if (this.loadError) throw this.loadError;
    // Idempotent on id: a retried submission must not duplicate the row.
    // Rank is per chapter (boards are per level), hidden rows excluded.
    const rankOf = (id) => {
      const row = this.data.scores.find(s => s.id === id);
      if (!row || row.hidden) return null;
      const board = this.data.scores.filter(s => s.level === row.level && !s.hidden).sort(compareScores);
      const i = board.findIndex(s => s.id === id);
      return i === -1 || i >= MAX_PER_LEVEL ? null : i + 1; /* §104 buffer rows retained, not ranked */
    };
    if (this.data.scores.some(s => s.id === entry.id)) return rankOf(entry.id);
    return this._mutate(() => {
      this.data.scores = retainScores([...this.data.scores, entry]);
      return rankOf(entry.id); // null: below its chapter's retention cut
    });
  }

  listScores({ limit = 50, level = null, sort = 'kills' } = {}) {
    if (this.loadError) throw this.loadError;
    return this.data.scores
      .filter(s => !s.hidden)
      .filter(s => level === null || s.level === level)
      .sort(sort === 'speed' ? compareSpeed : compareScores)
      .slice(0, clampLimit(limit, 50, 500))
      .map(s => ({
        name: s.name, hero: s.hero, level: s.level, kills: s.kills,
        time: s.time, verified: false, plausible: true, date: s.date,
      }));
  }
  adminListScores(limit = 200, level = null, offset = 0) {
    if (this.loadError) throw this.loadError;
    const start = Math.max(0, Math.min(100000, Math.floor(Number(offset) || 0)));
    return this.data.scores
      .filter(s => level === null || s.level === level)
      .slice(start, start + clampLimit(limit, 200, 1000))
      .map(s => ({ ...s }));
  }
  adminCountScores(level = null) {
    if (this.loadError) throw this.loadError;
    return this.data.scores.filter(s => level === null || s.level === level).length;
  }
  getScore(id) {
    if (this.loadError) throw this.loadError;
    const score = this.data.scores.find(s => s.id === id);
    return score ? { ...score } : null;
  }
  setScoreHidden(id, hidden) {
    if (this.loadError) throw this.loadError;
    if (!this.data.scores.some(s => s.id === id)) return null;
    return this._mutate(() => {
      const score = this.data.scores.find(s => s.id === id);
      score.hidden = !!hidden;
      this.data.scores = retainScores(this.data.scores, RETAIN_PER_LEVEL, id); /* §105 restore-all union; §106 pin target */
      const kept = this.data.scores.find(s => s.id === id);
      return { ...kept };
    });
  }
}

module.exports = { LeaderboardStore, retainScores, compareScores, compareSpeed, MAX_PER_LEVEL, RETAIN_PER_LEVEL, MAX_NONCES };

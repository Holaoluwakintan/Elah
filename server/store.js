'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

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
    data.scores = data.scores.filter(s => s && typeof s === 'object' &&
      typeof s.id === 'string' && typeof s.name === 'string' &&
      Number.isInteger(s.level) && Number.isInteger(s.kills) && Number.isInteger(s.time));
    return data;
  }

  _load() {
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    let mainErr = null;
    try { return this._parse(fs.readFileSync(this.file, 'utf8')); }
    catch (e) { if (e.code === 'ENOENT') return this._empty(); mainErr = e; }
    try { return this._parse(fs.readFileSync(this.backup, 'utf8')); }
    catch { throw new Error(`leaderboard store corrupt and backup unreadable: ${mainErr.message}`); }
  }

  get healthy() { return !this.loadError; }

  _persist() {
    if (this.loadError) throw this.loadError;
    const tmp = `${this.file}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
    const payload = JSON.stringify(this.data);
    const fd = fs.openSync(tmp, 'w', 0o600);
    try {
      fs.writeFileSync(fd, payload);
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    try { fs.copyFileSync(this.file, this.backup); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    fs.renameSync(tmp, this.file);
    try {
      const dirFd = fs.openSync(this.dir, 'r');
      try { fs.fsyncSync(dirFd); } finally { fs.closeSync(dirFd); }
    } catch { /* directory fsync is best-effort on some platforms */ }
  }

  _pruneNonces(nowMs) {
    const nonces = this.data.usedNonces;
    for (const k of Object.keys(nonces)) if (!(nonces[k] > nowMs)) delete nonces[k];
    const keys = Object.keys(nonces);
    if (keys.length > 10000) {
      keys.sort((a, b) => nonces[a] - nonces[b]);
      for (const k of keys.slice(0, keys.length - 10000)) delete nonces[k];
    }
  }

  // Returns false if the nonce was already consumed (replay).
  consumeNonce(nonceHash, expiresAtMs, nowMs) {
    if (this.loadError) throw this.loadError;
    this._pruneNonces(nowMs);
    if (this.data.usedNonces[nonceHash]) return false;
    this.data.usedNonces[nonceHash] = expiresAtMs;
    try { this._persist(); }
    catch (e) { delete this.data.usedNonces[nonceHash]; throw e; }
    return true;
  }

  addScore(entry) {
    if (this.loadError) throw this.loadError;
    this.data.scores.push(entry);
    this.data.scores.sort((a, b) => b.kills - a.kills || a.time - b.time || String(a.date).localeCompare(String(b.date)));
    this.data.scores = this.data.scores.slice(0, 500);
    try { this._persist(); }
    catch (e) {
      this.data.scores = this.data.scores.filter(s => s.id !== entry.id);
      throw e;
    }
    const rank = this.data.scores.findIndex(s => s.id === entry.id) + 1;
    return rank || null;
  }

  listScores({ limit = 50, level = null } = {}) {
    if (this.loadError) throw this.loadError;
    return this.data.scores
      .filter(s => !s.hidden)
      .filter(s => level === null || s.level === level)
      .slice(0, limit)
      .map(s => ({
        name: s.name, hero: s.hero, level: s.level, kills: s.kills,
        time: s.time, verified: true, date: s.date,
      }));
  }
  adminListScores(limit = 200) {
    if (this.loadError) throw this.loadError;
    return this.data.scores.slice(0, limit).map(s => ({ ...s }));
  }
  setScoreHidden(id, hidden) {
    if (this.loadError) throw this.loadError;
    const score = this.data.scores.find(s => s.id === id);
    if (!score) return null;
    const before = !!score.hidden;
    score.hidden = !!hidden;
    try { this._persist(); }
    catch (e) { score.hidden = before; throw e; }
    return { ...score };
  }
}

module.exports = { LeaderboardStore };

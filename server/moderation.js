'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/*
 * Local/dev moderation foundation.
 *
 * Public online remains hidden/disabled. This module only gives a future
 * operator durable report/action records and deterministic name/chat
 * filtering. It does not enable public chat, accounts, or leaderboards.
 * Session identifiers are stored only as SHA-256 hashes.
 */

const LEET = { '0': 'o', '1': 'i', '!': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '+': 't' };
// Small, explicit starter list. Operators should expand/review it with
// community/language advice before any public launch; context matters and
// false positives must have an appeal path.
const BLOCKED_TERMS = [
  'fuck', 'shit', 'bitch', 'bastard', 'asshole', 'dickhead', 'pussy',
  'nigger', 'nigga', 'faggot', 'retard', 'kill yourself', 'kys',
];
const RESERVED_COMPACT = new Set([
  'admin', 'administrator', 'moderator', 'mod', 'system', 'official',
  'elah', 'elahstaff', 'support', 'server', 'gamemaster', 'gm',
]);

const CONFUSABLES = {
  '\u0430':'a','\u0435':'e','\u043e':'o','\u0440':'p','\u0441':'c','\u0445':'x','\u0443':'y','\u0456':'i','\u0458':'j','\u0455':'s','\u04bb':'h','\u043a':'k','\u043c':'m','\u043d':'h','\u0442':'t','\u0432':'b',
  '\u03b1':'a','\u03b5':'e','\u03bf':'o','\u03c1':'p','\u03c4':'t','\u03c7':'x','\u03ba':'k','\u03bd':'v','\u03bc':'u','\u03b9':'i',
  '\u0561':'a','\u0565':'e','\u0585':'o','\u0578':'n','\u057d':'s','\u057f':'t','\u0570':'h','\u0571':'j',
};
function normalizeForFilter(value) {
  return String(value || '')
    .split('').map(ch => CONFUSABLES[ch.toLowerCase()] || ch).join('')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split('')
    .map(ch => LEET[ch] || ch)
    .join('')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}
function compactForFilter(value) {
  return normalizeForFilter(value).replace(/\s+/g, '').replace(/(.)\1{2,}/g, '$1$1');
}
// Sanction identity must distinguish valid non-Latin names: the filter
// normalizer drops them to '' (or a colliding Latin fragment), so a
// name-only block on 李雷 never matched and a李 sanctioned a雷. Keep
// Unicode letters/numbers (confusables/leet folded as in the filter).
function identityNameKey(value) {
  return String(value || '')
    .split('').map(ch => CONFUSABLES[ch.toLowerCase()] || ch).join('')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .split('').map(ch => LEET[ch] || ch).join('')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .replace(/(.)\1{2,}/gu, '$1$1');
}
function containsBlockedTerm(value) {
  const rawTokens = normalizeForFilter(value).split(' ').filter(Boolean);
  // Join separator evasion ("f u c k") without substring-matching inside
  // ordinary words ("Kyson", "retardant", "the sky's blue").
  const tokens = [];
  let joiningSingles = false;
  for (const token of rawTokens) {
    if (token.length === 1 && joiningSingles) tokens[tokens.length - 1] += token;
    else { tokens.push(token); joiningSingles = token.length === 1; }
    if (token.length !== 1) joiningSingles = false;
  }
  const variants = (token) => new Set([
    token,
    token.replace(/(.)\1{2,}/g, '$1$1'),
    token.replace(/(.)\1+/g, '$1'),
  ]);
  const tokenVariants = tokens.map(variants);
  const joined = ` ${tokens.join(' ')} `;
  // Split-chunk evasion ("Fu Ck", "f uck", "kill your self"): bounded
  // concatenations of adjacent tokens, compared whole — never substring
  // matching inside ordinary words.
  const chunks = new Set();
  for (let i = 0; i < tokens.length; i++) {
    let acc = '';
    for (let j = i; j < Math.min(tokens.length, i + 4); j++) {
      acc += tokens[j];
      if (acc.length > 16) break;
      if (j > i) chunks.add(acc);
    }
  }
  return BLOCKED_TERMS.some(term => {
    const t = normalizeForFilter(term);
    if (joined.includes(` ${t} `)) return true;
    const compactTerm = t.replace(/\s+/g, '');
    if ([...chunks].some(c => variants(c).has(compactTerm) || c === compactTerm)) return true;
    if (t.includes(' ')) return false;
    const termVariants = variants(t);
    return tokenVariants.some(set => [...set].some(v => termVariants.has(v)));
  });
}
function isReservedName(value) {
  // Exact reserved name (trailing digits stripped: admin123), or a reserved
  // word as its own token ("admin team", "mod_ola"). Prefix matching
  // rejected legitimate names like Modupe/Model/Modern/Supporter.
  const cleaned = String(value || '').replace(/([a-zA-Z])[0-9]+(?=$|[^a-zA-Z0-9])/g, '$1');
  const compact = compactForFilter(cleaned);
  if (RESERVED_COMPACT.has(compact)) return true;
  return normalizeForFilter(cleaned).split(' ').some(tok => RESERVED_COMPACT.has(tok));
}
function sessionHash(sessionId) {
  return crypto.createHash('sha256').update(String(sessionId || '')).digest('hex');
}
// Zero-width / bidi-control characters: display-spoofing vectors in chat,
// notes and report fields. Stripped (not rejected) so legitimate text and
// emoji survive; they can never reorder or hide what a moderator reads.
const SPOOF_RE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
function stripSpoof(value) { return String(value || '').replace(SPOOF_RE, ''); }
function cleanNote(value) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  const note = stripSpoof(value.normalize('NFC')).trim().replace(/\s+/g, ' ');
  return note.length <= 240 && !/[\u0000-\u001f\u007f]/.test(note) ? note : null;
}

// Store bounds. Caps must evict the *least valuable* records first: a
// report flood must not push still-open reports out of the queue, and
// action history trimming must not silently lift an active mute/block.
const MAX_REPORTS = 1000;
const MAX_ACTIONS = 2000;
const MAX_AUDIT = 1000;
const MAX_SCORE_FLAGS = 1000;
const MAX_ADMIN_INTENTS = 500;
const MAX_IDEMPOTENCY = 500;
const IDEMPOTENCY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_STORE_BYTES = 8 * 1024 * 1024;

function trimReports(reports, cap = MAX_REPORTS) {
  if (reports.length <= cap) return reports.slice();
  // Linear selection (a restored/tampered store must not hang startup):
  // resolved/dismissed oldest first, then oldest open.
  let excess = reports.length - cap;
  const drop = new Set();
  for (let i = 0; i < reports.length && excess > 0; i++) {
    if (reports[i].status !== 'open') { drop.add(i); excess--; }
  }
  for (let i = 0; i < reports.length && excess > 0; i++) {
    if (!drop.has(i)) { drop.add(i); excess--; }
  }
  return reports.filter((_, i) => !drop.has(i));
}
function _sameIdentity(a, b) {
  return !!((a.targetSessionHash && a.targetSessionHash === b.targetSessionHash) ||
    (a.targetNameKey && a.targetNameKey === b.targetNameKey));
}
function _isSanction(a) { return a.action === 'mute' || a.action === 'block'; }
function _sanctionActive(a, now) { return _isSanction(a) && (!a.expiresAt || a.expiresAt > now); }
function trimActions(actions, cap = MAX_ACTIONS, now = Date.now()) {
  const out = actions.slice();
  // An unmute/unblock is only load-bearing while an earlier sanction it
  // cancels is still active; expired sanctions are inert. Both go before
  // anything that currently enforces or cancels enforcement.
  // _active matches by name OR hash, so a name-only sanction cancelled
  // by a hash-only unblock (or reverse) may be load-bearing: retain the
  // cancellation unless the identities positively conflict.
  const couldCancel = (prev, a) =>
    !(prev.targetSessionHash && a.targetSessionHash && prev.targetSessionHash !== a.targetSessionHash) &&
    !(prev.targetNameKey && a.targetNameKey && prev.targetNameKey !== a.targetNameKey) &&
    !!((prev.targetSessionHash || prev.targetNameKey) && (a.targetSessionHash || a.targetNameKey));
  const cancellable = (a, i) => (a.action === 'unmute' || a.action === 'unblock') &&
    out.slice(0, i).some(prev => prev.action === a.action.slice(2) && _sanctionActive(prev, now) && couldCancel(prev, a));
  while (out.length > cap) {
    let i = out.findIndex((a, idx) =>
      (_isSanction(a) && !_sanctionActive(a, now)) ||
      ((a.action === 'unmute' || a.action === 'unblock') && !cancellable(a, idx)));
    if (i === -1) i = out.findIndex((a, idx) => !_sanctionActive(a, now) && !cancellable(a, idx));
    out.splice(i === -1 ? 0 : i, 1);
  }
  return out;
}
function trimScoreFlags(flags, cap = MAX_SCORE_FLAGS) {
  const entries = Object.entries(flags)
    .filter(([id, f]) => id.length >= 1 && id.length <= 64 && !/[\u0000-\u001f\u007f]/.test(id) &&
      f && typeof f === 'object' && Number.isFinite(f.flaggedAt))
    .sort((a, b) => a[1].flaggedAt - b[1].flaggedAt);
  return Object.fromEntries(entries.slice(-cap));
}

function _hashKey(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}
function _validIdempotencyKey(key) {
  return key === undefined || key === null || key === '' ||
    (typeof key === 'string' && key.length >= 8 && key.length <= 128 && !/[\u0000-\u001f\u007f]/.test(key));
}
function _pruneIdempotency(map, now = Date.now()) {
  const entries = Object.entries(map || {})
    .filter(([k, v]) => /^[a-f0-9]{64}$/.test(k) && v && typeof v === 'object' &&
      /^[a-f0-9]{64}$/.test(v.fingerprint || '') && Number.isFinite(v.at) &&
      v.at + IDEMPOTENCY_TTL_MS > now && Number.isInteger(v.status))
    .sort((a, b) => a[1].at - b[1].at);
  return Object.fromEntries(entries.slice(-MAX_IDEMPOTENCY));
}
function _validIntent(a) {
  return a && typeof a.id === 'string' && a.id.length <= 64 &&
    (a.action === 'hide_score' || a.action === 'restore_score') &&
    typeof a.scoreId === 'string' && a.scoreId.length >= 1 && a.scoreId.length <= 64 &&
    typeof a.hidden === 'boolean' && Number.isFinite(a.at);
}

class ModerationStore {
  constructor(dataDir) {
    this.dir = dataDir;
    this.file = path.join(dataDir, 'moderation.json');
    this.backup = this.file + '.bak';
    this.data = null;
    this.loadError = null;
    try { this.data = this._load(); } catch (e) { this.loadError = e; }
  }
  _empty() { return { version: 1, reports: [], actions: [], scoreFlags: {}, audit: [], adminIntents: [], idempotency: {} }; }
  _parse(raw) {
    const data = JSON.parse(raw);
    if (!data || data.version !== 1 || !Array.isArray(data.reports) || !Array.isArray(data.actions) ||
        !data.scoreFlags || typeof data.scoreFlags !== 'object' || Array.isArray(data.scoreFlags)) {
      throw new Error('moderation store has unexpected shape');
    }
    data.reports = trimReports(data.reports.filter(r => r && typeof r.id === 'string' && typeof r.status === 'string'));
    data.actions = trimActions(data.actions.filter(a => a && typeof a.id === 'string' && typeof a.action === 'string'));
    data.scoreFlags = trimScoreFlags(data.scoreFlags);
    // Audit trail added after v1 shipped: older stores have no audit key.
    data.audit = (Array.isArray(data.audit) ? data.audit : [])
      .filter(a => a && typeof a.action === 'string' && Number.isFinite(a.at)).slice(-MAX_AUDIT);
    // Pending cross-store intents + idempotency records (added after v1
    // shipped; older stores have neither key). Pending intents are never
    // evicted by the cap on load: a store with more than the cap is
    // corrupt/hostile and must fail closed rather than silently drop an
    // unreconciled hide/restore decision.
    data.adminIntents = Array.isArray(data.adminIntents) ? data.adminIntents.filter(_validIntent) : [];
    if (data.adminIntents.length > MAX_ADMIN_INTENTS) throw new Error('moderation store has too many pending admin intents');
    data.idempotency = _pruneIdempotency(
      data.idempotency && typeof data.idempotency === 'object' && !Array.isArray(data.idempotency)
        ? data.idempotency : {});
    return data;
  }
  _readBounded(file) {
    // A runaway/corrupt store file must fail closed (backup fallback),
    // never be parsed into memory unbounded at boot.
    if (fs.statSync(file).size > MAX_STORE_BYTES) throw new Error('moderation store exceeds size bound');
    return fs.readFileSync(file, 'utf8');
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
      throw new Error(`moderation store corrupt and backup unreadable: ${mainErr.message}`);
    }
  }
  get healthy() { return !this.loadError; }
  _persist() {
    if (this.loadError) throw this.loadError;
    const tmp = `${this.file}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
    try {
    const fd = fs.openSync(tmp, 'w', 0o600);
    try { fs.writeFileSync(fd, JSON.stringify(this.data)); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    if (!this._recoveredFromBackup) {
      try { fs.copyFileSync(this.file, this.backup); fs.chmodSync(this.backup, 0o600); }
      catch (e) { if (e.code !== 'ENOENT') throw e; }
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
  _mutate(fn) {
    if (this.loadError) throw this.loadError;
    const before = JSON.stringify(this.data);
    const result = fn();
    // Not-found / no-op mutations must not persist (or churn the backup):
    // callers return null / leave data untouched and nothing is written.
    if (JSON.stringify(this.data) === before) return result;
    try { this._persist(); }
    catch (e) { this.data = JSON.parse(before); throw e; }
    return result;
  }
  // ---- admin mutation + audit atomicity ----
  // Every successful admin mutation and its audit entry (plus any
  // idempotency record) commit in ONE _mutate/persist: a crash or a
  // failed write can never leave an applied-but-unaudited action, nor
  // an audit entry for an action that did not apply. Hide/restore also
  // touch the leaderboard file, so they use a durable pending intent in
  // this store (below) reconciled against the leaderboard on startup.
  _auditEntry({ action, actor = 'local-admin', at = Date.now(), detail = '' }) {
    return {
      id: crypto.randomBytes(12).toString('base64url'),
      action: String(action || '').slice(0, 40),
      actor: stripSpoof(actor).slice(0, 40) || 'local-admin',
      detail: String(detail || '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 160),
      at: Number.isFinite(at) ? at : Date.now(),
    };
  }
  _appendAudit(entry) {
    this.data.audit.push(entry);
    this.data.audit = this.data.audit.slice(-MAX_AUDIT);
  }
  _idemLookup(key, fingerprint, now) {
    if (!key) return null;
    const rec = this.data.idempotency[_hashKey(key)];
    if (!rec) return null;
    if (rec.at + IDEMPOTENCY_TTL_MS <= now) return null; // expired: treated as new
    if (rec.fingerprint !== fingerprint) {
      throw Object.assign(new Error('idempotency key reused with a different request'), { code: 'IDEMPOTENCY_CONFLICT' });
    }
    return rec;
  }
  // Replay peek without applying: hide/flag must answer an idempotent
  // replay even after the score row was evicted (§59).
  peekIdempotency(key, fingerprint, at = Date.now()) {
    if (!_validIdempotencyKey(key)) throw Object.assign(new Error('invalid idempotency key'), { code: 'BAD_IDEMPOTENCY_KEY' });
    const rec = this._idemLookup(key, fingerprint, at);
    return rec ? { result: rec.result, status: rec.status, replayed: true } : null;
  }
  _idemStore(key, fingerprint, status, result, at) {
    if (!key) return;
    this.data.idempotency[_hashKey(key)] = {
      fingerprint, status, at,
      result: JSON.parse(JSON.stringify(result ?? null)),
    };
    this.data.idempotency = _pruneIdempotency(this.data.idempotency, at);
  }
  // Run one audited admin mutation atomically. `apply` mutates this.data
  // and returns { result, detail } or null for not-found (no persist, no
  // audit). Idempotent replay returns the stored result without
  // re-applying or re-auditing.
  adminMutate({ action, actor = 'local-admin', at = Date.now(), idempotencyKey = '', fingerprint = '', status = 200, apply }) {
    if (!_validIdempotencyKey(idempotencyKey)) throw Object.assign(new Error('invalid idempotency key'), { code: 'BAD_IDEMPOTENCY_KEY' });
    const replay = this._idemLookup(idempotencyKey, fingerprint, at);
    if (replay) return { result: replay.result, status: replay.status, replayed: true };
    return this._mutate(() => {
      const applied = apply();
      if (!applied) return null;
      const audit = this._auditEntry({ action, actor, at, detail: applied.detail || '' });
      this._appendAudit(audit);
      this._idemStore(idempotencyKey, fingerprint, status, applied.result, at);
      return { result: applied.result, status, replayed: false, audit };
    });
  }
  get pendingIntentCount() { return this.healthy ? this.data.adminIntents.length : 0; }
  // Durable intent for a leaderboard hide/restore, written BEFORE the
  // leaderboard file is touched. Reconcile rolls it forward (apply +
  // audit + idempotency in one persist) so a crash in either window —
  // before the leaderboard write or before the audit write — converges
  // to exactly one applied, audited mutation.
  beginScoreVisibilityIntent({ action, scoreId, hidden, actor = 'local-admin', at = Date.now(), idempotencyKey = '', fingerprint = '' }) {
    if (!_validIdempotencyKey(idempotencyKey)) throw Object.assign(new Error('invalid idempotency key'), { code: 'BAD_IDEMPOTENCY_KEY' });
    const replay = this._idemLookup(idempotencyKey, fingerprint, at);
    if (replay) return { replayed: true, result: replay.result, status: replay.status };
    if (idempotencyKey) {
      const pending = this.data.adminIntents.find(i => i.idempotencyKeyHash === _hashKey(idempotencyKey));
      if (pending) {
        if (pending.fingerprint !== fingerprint) {
          throw Object.assign(new Error('idempotency key reused with a different request'), { code: 'IDEMPOTENCY_CONFLICT' });
        }
        return { replayed: false, intent: pending, resumed: true };
      }
    }
    if (this.data.adminIntents.length >= MAX_ADMIN_INTENTS) {
      throw Object.assign(new Error('too many pending admin intents'), { code: 'ADMIN_INTENTS_FULL' });
    }
    return this._mutate(() => {
      const intent = {
        id: crypto.randomBytes(12).toString('base64url'),
        action, scoreId: String(scoreId).slice(0, 64), hidden: !!hidden,
        actor: stripSpoof(actor).slice(0, 40) || 'local-admin',
        at, fingerprint,
        idempotencyKeyHash: idempotencyKey ? _hashKey(idempotencyKey) : '',
      };
      this.data.adminIntents.push(intent);
      return { replayed: false, intent };
    });
  }
  completeScoreVisibilityIntent(intentId, result, at = Date.now()) {
    return this._mutate(() => {
      const i = this.data.adminIntents.findIndex(x => x.id === intentId);
      if (i === -1) return null;
      const [intent] = this.data.adminIntents.splice(i, 1);
      const audit = this._auditEntry({ action: intent.action, actor: intent.actor, at: intent.at, detail: `score ${intent.scoreId}` });
      this._appendAudit(audit);
      if (intent.idempotencyKeyHash) {
        this.data.idempotency[intent.idempotencyKeyHash] = {
          fingerprint: intent.fingerprint, status: 200, at: intent.at,
          result: JSON.parse(JSON.stringify(result ?? null)),
        };
        this.data.idempotency = _pruneIdempotency(this.data.idempotency, at);
      }
      return { intent, audit };
    });
  }
  abortScoreVisibilityIntent(intentId) {
    return this._mutate(() => {
      const i = this.data.adminIntents.findIndex(x => x.id === intentId);
      if (i === -1) return null;
      return this.data.adminIntents.splice(i, 1)[0];
    });
  }
  // Roll every pending hide/restore intent forward against the
  // leaderboard store. Intents whose score no longer exists are dropped
  // without an audit entry (no mutation ever applied). Returns the
  // number reconciled; throws on persist failure with the intent left
  // pending for the next attempt. Caller must hold the instance lock.
  reconcileScoreVisibilityIntents(store, at = Date.now()) {
    let done = 0;
    for (const intent of [...this.data.adminIntents]) {
      const score = store.getScore(intent.scoreId);
      if (!score) { this.abortScoreVisibilityIntent(intent.id); done++; continue; }
      const updated = store.setScoreHidden(intent.scoreId, intent.hidden);
      if (!updated) { this.abortScoreVisibilityIntent(intent.id); done++; continue; }
      this.completeScoreVisibilityIntent(intent.id, { score: updated }, at);
      done++;
    }
    return done;
  }
  addReport(report) {
    const reporterSessionHash = report.reporterSessionId ? sessionHash(report.reporterSessionId) : '';
    const targetSessionHash = report.targetSessionId ? sessionHash(report.targetSessionId) : '';
    const reason = stripSpoof(report.reason).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 24);
    // One open report per reporter→target→reason: repeat taps (or a flood
    // from one guest) cannot evict other players' open reports from the
    // capped queue. A fresh report is allowed once the old one is closed.
    if (reporterSessionHash && targetSessionHash) {
      const existing = this.data && this.data.reports.find(r => r.status === 'open' &&
        r.reporterSessionHash === reporterSessionHash &&
        r.targetSessionHash === targetSessionHash && r.reason === reason);
      if (existing) return { ...existing, deduped: true };
    }
    const field = (v, max) => stripSpoof(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
    return this._mutate(() => {
      const entry = {
        id: crypto.randomBytes(12).toString('base64url'),
        status: 'open',
        roomCode: field(report.roomCode, 16),
        reporterId: field(report.reporterId, 64),
        reporterName: field(report.reporterName, 40),
        reporterSessionHash,
        targetId: field(report.targetId, 64),
        targetName: field(report.targetName, 40),
        targetSessionHash,
        reason,
        at: Number.isFinite(report.at) ? report.at : Date.now(),
        resolvedAt: null,
        resolution: '',
      };
      this.data.reports.push(entry);
      this.data.reports = trimReports(this.data.reports);
      return entry;
    });
  }
  _applyReportStatus(id, status, note, at) {
    const report = this.data.reports.find(r => r.id === id);
    if (!report) return null;
    // A closed report is final: a second resolve/dismiss (new request,
    // not an idempotent replay — replays return before apply runs)
    // must not overwrite status/resolvedAt/resolution or add audit.
    if (report.status !== 'open') {
      throw Object.assign(new Error('Report already closed'), { code: 'REPORT_CLOSED', status: 409 });
    }
    report.status = status;
    report.resolvedAt = at;
    report.resolution = note || '';
    return report;
  }
  setReportStatus(id, status, note, at) {
    return this._mutate(() => this._applyReportStatus(id, status, note, at));
  }
  _applyAction({ action, targetName = '', targetSessionHash = '', minutes = 0, note = '', at = Date.now(), actor = 'local-admin' }) {
    // Unmute/unblock are permanent cancellations, never timed (§59):
    // a minutes value supplied for them (dev UI default 1440) must not
    // let the original sanction reactivate when the un-action expires.
    const entryMinutes = (action === 'unmute' || action === 'unblock') ? 0 : Math.max(0, Math.min(525600, Math.floor(minutes) || 0));
    const entry = {
      id: crypto.randomBytes(12).toString('base64url'),
      action,
      targetName: stripSpoof(targetName).slice(0, 40),
      targetNameKey: identityNameKey(targetName),
      targetSessionHash: String(targetSessionHash || ''),
      minutes: entryMinutes,
      note: stripSpoof(note).slice(0, 240),
      actor: stripSpoof(actor).slice(0, 40) || 'local-admin',
      at,
      expiresAt: entryMinutes > 0 ? at + entryMinutes * 60000 : null,
    };
    this.data.actions.push(entry);
    this.data.actions = trimActions(this.data.actions, MAX_ACTIONS, at);
    return entry;
  }
  addAction(args) {
    return this._mutate(() => this._applyAction(args));
  }
  _active(kind, { name = '', sessionId = '', hash = '' } = {}, at = Date.now()) {
    const nameKey = identityNameKey(name);
    const h = hash || (sessionId ? sessionHash(sessionId) : '');
    let active = false;
    for (const a of this.data.actions) {
      const matches = (h && a.targetSessionHash === h) || (nameKey && a.targetNameKey === nameKey);
      if (!matches) continue;
      if (a.action === kind && (!a.expiresAt || a.expiresAt > at)) active = true;
      if (a.action === `un${kind}`) active = false; // stored timed un-actions stay permanent (§59)
    }
    return active;
  }
  isMuted(identity, at) { return this.healthy && this._active('mute', identity, at); }
  isBlocked(identity, at) { return this.healthy && this._active('block', identity, at); }
  _applyScoreFlag(scoreId, flagged, note, at) {
    if (flagged) {
      this.data.scoreFlags[scoreId] = { flaggedAt: at, note: note || '' };
      this.data.scoreFlags = trimScoreFlags(this.data.scoreFlags); // bounded; oldest flags evict first
    } else delete this.data.scoreFlags[scoreId];
    return { scoreId, flagged: flagged ? !!this.data.scoreFlags[scoreId] : false };
  }
  setScoreFlag(scoreId, flagged, note, at) {
    return this._mutate(() => this._applyScoreFlag(scoreId, flagged, note, at));
  }
  // Append-only record of successful admin mutations (who/what/when).
  // Bounded strings only; never stores tokens, notes beyond the action
  // record itself, or raw session ids. Capped so it cannot grow the store.
  // Legacy standalone audit append. Admin paths must use adminMutate /
  // the score-visibility intent flow so mutation+audit commit together;
  // this remains only for compatibility with older callers/tests.
  recordAudit(args) {
    return this._mutate(() => {
      const entry = this._auditEntry(args);
      this._appendAudit(entry);
      return entry;
    });
  }
  // Newest-first page of reports/actions/audit plus totals, so admin
  // API/CLI/UI can page past the old fixed 200 with limit/offset.
  // scoreFlags/pendingIntents stay whole (bounded maps/queues the UI
  // needs for flag state); their totals are reported too.
  snapshot(limit = 200, offset = 0) {
    if (this.loadError) throw this.loadError;
    // Clamp: slice(-0) would return the whole store, slice(-NaN) nothing.
    const n = Number.isFinite(limit) ? Math.min(1000, Math.max(1, Math.floor(limit))) : 200;
    const start = Number.isFinite(offset) ? Math.min(100000, Math.max(0, Math.floor(offset))) : 0;
    const page = rows => rows.slice().reverse().slice(start, start + n);
    const totals = {
      reports: this.data.reports.length,
      actions: this.data.actions.length,
      audit: this.data.audit.length,
      scoreFlags: Object.keys(this.data.scoreFlags).length,
      pendingIntents: this.data.adminIntents.length,
    };
    return {
      reports: page(this.data.reports),
      actions: page(this.data.actions),
      scoreFlags: { ...this.data.scoreFlags },
      audit: page(this.data.audit),
      pendingIntents: this.data.adminIntents.map(i => ({ ...i })),
      limit: n,
      offset: start,
      totals,
      reportsTotal: totals.reports,
      actionsTotal: totals.actions,
      auditTotal: totals.audit,
    };
  }
}

module.exports = {
  BLOCKED_TERMS, normalizeForFilter, compactForFilter, identityNameKey, containsBlockedTerm,
  isReservedName, sessionHash, cleanNote, stripSpoof, ModerationStore,
  trimReports, trimActions, trimScoreFlags,
  MAX_REPORTS, MAX_ACTIONS, MAX_AUDIT, MAX_SCORE_FLAGS,
  MAX_ADMIN_INTENTS, MAX_IDEMPOTENCY, IDEMPOTENCY_TTL_MS,
};

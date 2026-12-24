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

function normalizeForFilter(value) {
  return String(value || '')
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
  return BLOCKED_TERMS.some(term => {
    const t = normalizeForFilter(term);
    if (joined.includes(` ${t} `)) return true;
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
const MAX_STORE_BYTES = 8 * 1024 * 1024;

function trimReports(reports, cap = MAX_REPORTS) {
  const out = reports.slice();
  while (out.length > cap) {
    const i = out.findIndex(r => r.status !== 'open'); // resolved/dismissed go first
    out.splice(i === -1 ? 0 : i, 1); // all open: oldest open is the bound's price
  }
  return out;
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
  const cancellable = (a, i) => (a.action === 'unmute' || a.action === 'unblock') &&
    out.slice(0, i).some(prev => prev.action === a.action.slice(2) && _sanctionActive(prev, now) && _sameIdentity(prev, a));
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

class ModerationStore {
  constructor(dataDir) {
    this.dir = dataDir;
    this.file = path.join(dataDir, 'moderation.json');
    this.backup = this.file + '.bak';
    this.data = null;
    this.loadError = null;
    try { this.data = this._load(); } catch (e) { this.loadError = e; }
  }
  _empty() { return { version: 1, reports: [], actions: [], scoreFlags: {}, audit: [] }; }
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
    try { this._persist(); }
    catch (e) { this.data = JSON.parse(before); throw e; }
    return result;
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
  setReportStatus(id, status, note, at) {
    return this._mutate(() => {
      const report = this.data.reports.find(r => r.id === id);
      if (!report) return null;
      report.status = status;
      report.resolvedAt = at;
      report.resolution = note || '';
      return report;
    });
  }
  addAction({ action, targetName = '', targetSessionHash = '', minutes = 0, note = '', at = Date.now(), actor = 'local-admin' }) {
    return this._mutate(() => {
      const entryMinutes = Math.max(0, Math.min(525600, Math.floor(minutes) || 0));
      const entry = {
        id: crypto.randomBytes(12).toString('base64url'),
        action,
        targetName: stripSpoof(targetName).slice(0, 40),
        targetNameKey: compactForFilter(targetName),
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
    });
  }
  _active(kind, { name = '', sessionId = '', hash = '' } = {}, at = Date.now()) {
    const nameKey = compactForFilter(name);
    const h = hash || (sessionId ? sessionHash(sessionId) : '');
    let active = false;
    for (const a of this.data.actions) {
      const matches = (h && a.targetSessionHash === h) || (nameKey && a.targetNameKey === nameKey);
      if (!matches) continue;
      if (a.action === kind && (!a.expiresAt || a.expiresAt > at)) active = true;
      if (a.action === `un${kind}`) active = false;
    }
    return active;
  }
  isMuted(identity, at) { return this.healthy && this._active('mute', identity, at); }
  isBlocked(identity, at) { return this.healthy && this._active('block', identity, at); }
  setScoreFlag(scoreId, flagged, note, at) {
    return this._mutate(() => {
      if (flagged) {
        this.data.scoreFlags[scoreId] = { flaggedAt: at, note: note || '' };
        this.data.scoreFlags = trimScoreFlags(this.data.scoreFlags); // bounded; oldest flags evict first
      } else delete this.data.scoreFlags[scoreId];
      return { scoreId, flagged: flagged ? !!this.data.scoreFlags[scoreId] : false };
    });
  }
  // Append-only record of successful admin mutations (who/what/when).
  // Bounded strings only; never stores tokens, notes beyond the action
  // record itself, or raw session ids. Capped so it cannot grow the store.
  recordAudit({ action, actor = 'local-admin', at = Date.now(), detail = '' }) {
    return this._mutate(() => {
      const entry = {
        id: crypto.randomBytes(12).toString('base64url'),
        action: String(action || '').slice(0, 40),
        actor: String(actor || 'local-admin').slice(0, 40),
        detail: String(detail || '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 160),
        at: Number.isFinite(at) ? at : Date.now(),
      };
      this.data.audit.push(entry);
      this.data.audit = this.data.audit.slice(-MAX_AUDIT);
      return entry;
    });
  }
  snapshot(limit = 200) {
    if (this.loadError) throw this.loadError;
    // Clamp: slice(-0) would return the whole store, slice(-NaN) nothing.
    const n = Number.isFinite(limit) ? Math.min(1000, Math.max(1, Math.floor(limit))) : 200;
    return {
      reports: this.data.reports.slice(-n).reverse(),
      actions: this.data.actions.slice(-n).reverse(),
      scoreFlags: { ...this.data.scoreFlags },
      audit: this.data.audit.slice(-n).reverse(),
    };
  }
}

module.exports = {
  BLOCKED_TERMS, normalizeForFilter, compactForFilter, containsBlockedTerm,
  isReservedName, sessionHash, cleanNote, stripSpoof, ModerationStore,
  trimReports, trimActions, trimScoreFlags,
  MAX_REPORTS, MAX_ACTIONS, MAX_AUDIT, MAX_SCORE_FLAGS,
};

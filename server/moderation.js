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
  const spaced = ` ${normalizeForFilter(value)} `;
  const compact = compactForFilter(value);
  return BLOCKED_TERMS.some(term => {
    const t = normalizeForFilter(term);
    return spaced.includes(` ${t} `) || compact.includes(t.replace(/\s+/g, ''));
  });
}
function isReservedName(value) {
  const compact = compactForFilter(value).replace(/[0-9]+$/g, '');
  return RESERVED_COMPACT.has(compact) || [...RESERVED_COMPACT].some(r => compact.startsWith(r) && compact.length <= r.length + 3);
}
function sessionHash(sessionId) {
  return crypto.createHash('sha256').update(String(sessionId || '')).digest('hex');
}
function cleanNote(value) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  const note = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  return note.length <= 240 && !/[\u0000-\u001f\u007f]/.test(note) ? note : null;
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
    data.reports = data.reports.filter(r => r && typeof r.id === 'string' && typeof r.status === 'string');
    data.actions = data.actions.filter(a => a && typeof a.id === 'string' && typeof a.action === 'string');
    // Audit trail added after v1 shipped: older stores have no audit key.
    data.audit = (Array.isArray(data.audit) ? data.audit : [])
      .filter(a => a && typeof a.action === 'string' && Number.isFinite(a.at)).slice(-1000);
    return data;
  }
  _load() {
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    let mainErr = null;
    try { return this._parse(fs.readFileSync(this.file, 'utf8')); }
    catch (e) { if (e.code === 'ENOENT') return this._empty(); mainErr = e; }
    try { return this._parse(fs.readFileSync(this.backup, 'utf8')); }
    catch { throw new Error(`moderation store corrupt and backup unreadable: ${mainErr.message}`); }
  }
  get healthy() { return !this.loadError; }
  _persist() {
    if (this.loadError) throw this.loadError;
    const tmp = `${this.file}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
    const fd = fs.openSync(tmp, 'w', 0o600);
    try { fs.writeFileSync(fd, JSON.stringify(this.data)); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    try { fs.copyFileSync(this.file, this.backup); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    fs.renameSync(tmp, this.file);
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
    return this._mutate(() => {
      const entry = {
        id: crypto.randomBytes(12).toString('base64url'),
        status: 'open',
        roomCode: String(report.roomCode || ''),
        reporterId: String(report.reporterId || ''),
        reporterName: String(report.reporterName || ''),
        reporterSessionHash: report.reporterSessionId ? sessionHash(report.reporterSessionId) : '',
        targetId: String(report.targetId || ''),
        targetName: String(report.targetName || ''),
        targetSessionHash: report.targetSessionId ? sessionHash(report.targetSessionId) : '',
        reason: String(report.reason || ''),
        at: Number(report.at) || Date.now(),
        resolvedAt: null,
        resolution: '',
      };
      this.data.reports.push(entry);
      this.data.reports = this.data.reports.slice(-1000);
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
      const entry = {
        id: crypto.randomBytes(12).toString('base64url'),
        action,
        targetName: String(targetName || ''),
        targetNameKey: compactForFilter(targetName),
        targetSessionHash: String(targetSessionHash || ''),
        minutes: Math.max(0, Math.min(525600, Math.floor(minutes) || 0)),
        note: String(note || ''),
        actor,
        at,
        expiresAt: minutes > 0 ? at + Math.min(525600, Math.floor(minutes)) * 60000 : null,
      };
      this.data.actions.push(entry);
      this.data.actions = this.data.actions.slice(-2000);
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
      if (flagged) this.data.scoreFlags[scoreId] = { flaggedAt: at, note: note || '' };
      else delete this.data.scoreFlags[scoreId];
      return { scoreId, flagged: !!flagged };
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
      this.data.audit = this.data.audit.slice(-1000);
      return entry;
    });
  }
  snapshot(limit = 200) {
    if (this.loadError) throw this.loadError;
    return {
      reports: this.data.reports.slice(-limit).reverse(),
      actions: this.data.actions.slice(-limit).reverse(),
      scoreFlags: { ...this.data.scoreFlags },
      audit: this.data.audit.slice(-limit).reverse(),
    };
  }
}

module.exports = {
  BLOCKED_TERMS, normalizeForFilter, compactForFilter, containsBlockedTerm,
  isReservedName, sessionHash, cleanNote, ModerationStore,
};

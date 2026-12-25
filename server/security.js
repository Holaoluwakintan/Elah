'use strict';
const crypto = require('crypto');
const { containsBlockedTerm, isReservedName, stripSpoof } = require('./moderation');

// Campaign is 36 chapters. The client submits the first token of the
// chapter/hero display name, so Books II-III chapter tokens (moses, the,
// sinai, seven, ...) and hero-look ids are both accepted; display only.
const HEROES = new Set(['david', 'samson', 'abram', 'benaiah', 'barak', 'jael', 'mighty', 'adino', 'gideon', 'daniel', 'elijah', 'hezekiah', 'jonah', 'joshua', 'deborah', 'goliath',
  'moses', 'the', 'sinai', 'jordan', 'ai', 'gibeon', 'caleb', 'jonathan', 'adullam', 'keilah', 'ziklag', 'jehoshaphat', 'davidking',
  'elisha', 'esther', 'nehemiah', 'ezekiel', 'peter', 'paul', 'stephen', 'seven', 'new', 'john']);
const CAMPAIGN_LEVELS = 36;
const MODES = new Set(['coop', 'pvp', 'coop-endless']); // coop-endless: invite/dev only, private rooms enforced in server.js
const MAX_KILLS_BY_LEVEL = { 1: 50, 2: 150, 3: 80, 4: 70, 5: 100, 6: 120, 7: 120, 8: 120, 9: 80, 10: 90, 11: 100, 12: 90 };
// Books II-III: three stages (~11-15 foes) + boss adds; generous ceiling,
// Stephen (34) is non-combat endurance so near-zero kills are expected.
for (let l = 13; l <= CAMPAIGN_LEVELS; l++) MAX_KILLS_BY_LEVEL[l] = l === 34 ? 5 : 90;
const MIN_TIME_BY_LEVEL = { 1: 18, 2: 25, 3: 20, 4: 20, 5: 25, 6: 25, 7: 25, 8: 25, 9: 20, 10: 25, 11: 25, 12: 25 };
for (let l = 13; l <= CAMPAIGN_LEVELS; l++) MIN_TIME_BY_LEVEL[l] = l === 34 ? 40 : 25; // Stephen endurance is 50s

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
}
function hasOnlyKeys(obj, allowed) {
  return Object.keys(obj).every(k => allowed.includes(k));
}
function cleanDisplayName(value, fallback = 'Warrior') {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'string') return null;
  const name = stripSpoof(value.normalize('NFC')).trim().replace(/\s+/g, ' '); // §79 invisible filler cannot mint a lookalike name
  if (name.length < 2 || name.length > 20) return null;
  // Display names are data, never markup. Reject controls and HTML metacharacters
  // at the boundary; clients also render with textContent (defence in depth).
  if (/[<>\u0000-\u001f\u007f]/.test(name)) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.'-]*$/u.test(name)) return null; // \p{M}: Yorùbá ẹ́/ọ́ are letter+combining tone mark
  // Impersonation/profanity guard, including separator/leet variants.
  if (isReservedName(name) || containsBlockedTerm(name)) return null;
  return name;
}
function cleanChatText(value) {
  if (typeof value !== 'string') return null;
  // Strip zero-width/bidi controls: they reorder or hide rendered text
  // (spoofing other players / moderators) and have no legit chat use here.
  const text = stripSpoof(value.normalize('NFC')).trim().replace(/\s+/g, ' ');
  if (!text || text.length > 240 || /[\u0000-\u001f\u007f]/.test(text) || containsBlockedTerm(text)) return null;
  return text;
}
function intIn(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}
function numIn(value, min, max) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;
}
function vec3(value, bound = 120) {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const out = value.map(v => numIn(v, -bound, bound));
  return out.every(v => v !== null) ? out : null;
}
function direction(value) {
  const v = vec3(value, 2);
  if (!v) return null;
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 0.5 || len > 1.5) return null;
  return v.map(x => +(x / len).toFixed(4));
}

class RateLimiter {
  constructor({ now = () => Date.now(), maxKeys = 10000 } = {}) {
    this.now = now;
    this.maxKeys = maxKeys;
    this.buckets = new Map();
    this.lastPrune = 0;
  }
  // Fixed-window limiter. Returns {ok, retryAfterSec, remaining}.
  hit(key, limit, windowMs) {
    // A misconfigured limit/window must never wedge a bucket forever
    // (NaN resetAt) or silently disable limiting.
    limit = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
    windowMs = Number.isFinite(windowMs) && windowMs > 0 ? windowMs : 60_000;
    const t = this.now();
    // Reclaim expired buckets periodically, not only at the hard cap,
    // so a long-running server does not sit on 10k dead keys.
    if (this.buckets.size > 1024 && t - this.lastPrune >= 60_000) {
      this.lastPrune = t;
      this.prune(t);
    }
    let b = this.buckets.get(key);
    if (!b || t >= b.resetAt) {
      if (!b && this.buckets.size >= this.maxKeys) this.prune(t);
      if (!b && this.buckets.size >= this.maxKeys) { // §97 never evict a live bucket: 10k distinct keys in one window reset an exhausted victim (or admin-auth) to a fresh quota. Fail closed for the new key until the earliest window rolls.
        let earliest=Infinity; for (const v of this.buckets.values()) if (v.resetAt<earliest) earliest=v.resetAt;
        return { ok:false, retryAfterSec: Math.max(1, Math.ceil((earliest-t)/1000)), remaining:0 };
      }
      b = { count: 0, resetAt: t + windowMs };
      this.buckets.set(key, b);
    }
    if (this.buckets.get(key) === b) { this.buckets.delete(key); this.buckets.set(key, b); } // §67 LRU: active bucket not evicted first
    b.count += 1;
    const ok = b.count <= limit;
    return { ok, retryAfterSec: Math.max(1, Math.ceil((b.resetAt - t) / 1000)), remaining: Math.max(0, limit - b.count) };
  }
  prune(t = this.now()) {
    for (const [k, b] of this.buckets) if (t >= b.resetAt) this.buckets.delete(k);
  }
}

function b64url(buf) { return Buffer.from(buf).toString('base64url'); }
function sign(secret, payloadB64) {
  return crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
}
function timingSafeEqualStr(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}
function issueSigned(secret, payload) {
  const body = b64url(JSON.stringify(payload));
  return `${body}.${sign(secret, body)}`;
}
function verifySigned(secret, token, expectedType, nowMs) {
  if (!secret || typeof token !== 'string' || token.length > 1024) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!/^[A-Za-z0-9_-]+$/.test(body) || !/^[A-Za-z0-9_-]+$/.test(sig)) return null;
  if (!timingSafeEqualStr(sig, sign(secret, body))) return null;
  let payload;
  try { payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return null; }
  if (!isPlainObject(payload) || payload.v !== 1 || payload.typ !== expectedType) return null;
  if (!Number.isFinite(payload.iat) || !Number.isFinite(payload.exp)) return null;
  if (payload.iat > nowMs + 60_000 || payload.exp <= nowMs) return null;
  return payload;
}

function parseCookies(header) {
  const out = {};
  if (typeof header !== 'string' || header.length > 65536) return out; // §71 long unrelated cookies must not hide session
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    // §71 duplicate names are ambiguous (subdomain tossing): drop the name
    // entirely rather than trusting whichever value arrived first.
    if (/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(k) && v.length <= 1024) { if (k in out) out[k] = null; else out[k] = v; }
  }
  for (const k of Object.keys(out)) if (out[k] === null) delete out[k];
  return out;
}

function validateScoreInput(body) {
  if (!isPlainObject(body) || !hasOnlyKeys(body, ['name', 'hero', 'level', 'kills', 'time', 'token'])) return null;
  const name = cleanDisplayName(body.name, null);
  const hero = typeof body.hero === 'string' ? body.hero.toLowerCase() : '';
  const level = intIn(body.level, 1, CAMPAIGN_LEVELS);
  const kills = intIn(body.kills, 0, 1000);
  const time = intIn(body.time, 0, 7200);
  if (!name || !HEROES.has(hero) || level === null || kills === null || time === null) return null;
  if (typeof body.token !== 'string' || body.token.length < 20 || body.token.length > 1024) return null;
  return { name, hero, level, kills, time, token: body.token };
}

function scorePlausibility({ level, kills, time }, runPayload, nowMs) {
  const elapsedSec = (nowMs - runPayload.iat) / 1000;
  const minTime = MIN_TIME_BY_LEVEL[level];
  const maxKills = MAX_KILLS_BY_LEVEL[level];
  if (kills > maxKills) return 'kills exceed level ceiling';
  if (time < minTime) return 'clear time below level minimum';
  if (elapsedSec < minTime * 0.8) return 'run submitted too soon after issue';
  if (time > elapsedSec + 30) return 'claimed time exceeds server-observed run age';
  if (kills > time * 2 + 10) return 'kill rate is implausible';
  return null;
}

module.exports = {
  HEROES, MODES, CAMPAIGN_LEVELS, MAX_KILLS_BY_LEVEL, MIN_TIME_BY_LEVEL,
  isPlainObject, hasOnlyKeys, cleanDisplayName, cleanChatText,
  intIn, numIn, vec3, direction, RateLimiter,
  issueSigned, verifySigned, parseCookies, validateScoreInput, scorePlausibility,
};

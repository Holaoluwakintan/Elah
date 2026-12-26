'use strict';
/*
 * ELAH server — Phase 7 security rebuild (local foundation).
 *
 * Online stays OFF by default. ELAH_ONLINE=1 is an explicit local-dev
 * opt-in only, and even then the API/WebSocket fail closed unless
 * ELAH_HMAC_SECRET (>=32 chars, environment only) is set. Nothing here
 * is a public launch switch: Phase 8 fairness + delight's hosting /
 * account / moderation decisions still gate going public.
 *
 * One HTTP router. Static files come from an allowlist only; server
 * code, docs, scripts, data and dotfiles are never web-readable.
 *
 * Public static root is the built, QA-stripped bundle (dist-web/ from
 * scripts/build_web.js) — never the repo source tree, whose js/game.js
 * still carries the ?bot QA bot, window.__elah hook and ?online=1 /
 * ?realism=1 / ?dev=1 gates for local browser tests. Serving source
 * requires the explicit local-dev opt-in ELAH_DEV_SOURCE=1 (or the
 * --dev-source CLI flag). If the stripped bundle is missing or its
 * manifest does not verify, static serving fails closed (503) instead
 * of falling back to source.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const net = require('net');
const {
  HEROES, MODES, CAMPAIGN_LEVELS, isPlainObject, hasOnlyKeys, cleanDisplayName, cleanChatText,
  intIn, numIn, vec3, direction, RateLimiter, issueSigned, verifySigned,
  parseCookies, validateScoreInput, scorePlausibility,
} = require('./server/security');
const { LeaderboardStore } = require('./server/store');
const { ModerationStore, cleanNote, sessionHash, identityNameKey } = require('./server/moderation');
const { InstanceLock } = require('./server/instance_lock');
const { executeAdminAction } = require('./server/admin_actions');

const ROOT = __dirname;
const SESSION_COOKIE = 'elah_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const RUN_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 8192;
const MAX_WS_MESSAGE_BYTES = 16384;
const MAX_WS_FRAGMENTS = 64; // empty continuations never reach the byte cap (§59)
const MAX_ROOMS = 100;
const MAX_WS_CLIENTS = 200;
const MAX_WS_PER_IP = 8;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.hdr': 'application/octet-stream',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8', // §75 builder parity (credits.txt)
  '.ico': 'image/x-icon', // §75 builder parity (favicon.ico)
};
// Only these root files and directories may ever be served.
const STATIC_ROOT_FILES = new Set([
  'index.html', 'realism.html', 'credits.html', 'style.css', 'realism.css',
  'dev-arena.html', 'realism-replacement.html', 'moderation-dev.html', 'moderation-dev.css', 'character-compare.html',
  'sw.js', 'manifest.webmanifest', 'icon.svg', 'og.jpg', 'credits.txt', 'favicon.ico',
]);
const STATIC_DIRS = new Set(['js', 'assets', 'audio', 'vendor']);
// Required public shell, identical to REQUIRED_SHELL_FILES in
// scripts/bundle_exclusions.js (build_web --check). Duplicated because
// the Docker runtime image ships server/ without scripts/; the parity
// test in tests/server_security.test.mjs keeps the two lists equal and
// proves a bundle omitting any entry fails verification here.
const REQUIRED_SHELL_FILES = Object.freeze([
  'index.html', 'style.css', 'credits.html', 'sw.js',
  'manifest.webmanifest', 'icon.svg', 'og.jpg',
  'js/pwa.js', 'js/features.js', 'js/game.js',
  'js/core/growth.js', 'js/core/growth2.js', 'js/core/biome-kit.js',
  'js/core/i18n.js', 'js/core/input.js', 'js/core/level-nav.js',
  'js/core/math.js', 'js/core/save.js', 'js/core/text.js',
  'js/core/timers.js',
  'js/data/config.js', 'js/data/feats.js', 'js/data/levels.js',
  'js/data/tables.js',
  'vendor/three.module.min.js',
  'vendor/addons/loaders/GLTFLoader.js',
  'vendor/addons/utils/SkeletonUtils.js',
  'vendor/addons/utils/BufferGeometryUtils.js',
  'vendor/addons/postprocessing/EffectComposer.js',
  'vendor/addons/postprocessing/RenderPass.js',
  'vendor/addons/postprocessing/ShaderPass.js',
  'vendor/addons/postprocessing/UnrealBloomPass.js',
  'vendor/addons/postprocessing/Pass.js',
  'vendor/addons/postprocessing/MaskPass.js',
  'vendor/addons/shaders/CopyShader.js',
  'vendor/addons/shaders/LuminosityHighPassShader.js',
  'assets/hero2.glb', 'assets/icon-192.png', 'assets/icon-512.png',
]);


const MP_HEROES = new Set(['jael','david','samson','benaiah','joshua','gideon','elijah','hezekiah','jonah']);
function canonicalOrigin(value) {
  if (typeof value !== 'string') return null;
  try {
    const u = new URL(value.trim());
    if (!['http:','https:'].includes(u.protocol) || u.username || u.password) return null;
    if (value.trim() !== u.origin) return null; // no path/query/fragment/trailing slash
    return u.origin;
  } catch { return null; }
}
function canonicalIp(value) {
  if (typeof value !== 'string') return null;
  let ip = value.trim().toLowerCase().split('%')[0]; // strip zone id (§63)
  if (!net.isIP(ip)) return null;
  if (net.isIP(ip) === 6) {
    // §63/§103 canonicalize by parsed bytes: expanded IPv4-mapped forms
    // (0:0:0:0:0:ffff:1.2.3.4) must equal dotted IPv4, else every
    // mapped client shares one abuse bucket; expanded loopback too.
    // General IPv6 must also compress to one spelling, else an exact
    // trusted-proxy rule written compressed never matches the same
    // proxy written expanded in a forwarded chain.
    const b = ipBytes(ip);
    if (b.slice(0, 10).every(x => x === 0) && b[10] === 255 && b[11] === 255) return b.slice(12).join('.');
    const g = []; for (let i = 0; i < 16; i += 2) g.push((b[i] << 8) | b[i + 1]);
    let best = -1, bestLen = 0, cur = -1, curLen = 0;
    for (let i = 0; i < 8; i++) {
      if (g[i] === 0) { if (cur < 0) { cur = i; curLen = 1; } else curLen++; if (curLen > bestLen) { best = cur; bestLen = curLen; } }
      else { cur = -1; curLen = 0; }
    }
    if (bestLen < 2) return g.map(x => x.toString(16)).join(':');
    const left = g.slice(0, best).map(x => x.toString(16)).join(':');
    const right = g.slice(best + bestLen).map(x => x.toString(16)).join(':');
    return left + '::' + right;
  }
  return ip;
}
function ipBytes(ip) {
  if (net.isIP(ip) === 4) return ip.split('.').map(Number);
  // Expand IPv6 (including embedded IPv4) to 16 bytes for CIDR checks.
  let v = ip;
  if (v.includes('.')) {
    const i = v.lastIndexOf(':'); const v4 = v.slice(i + 1).split('.').map(Number);
    v = v.slice(0, i + 1) + ((v4[0] << 8) | v4[1]).toString(16) + ':' + ((v4[2] << 8) | v4[3]).toString(16);
  }
  const [left, right] = v.split('::');
  const l = left ? left.split(':') : [], r = right ? right.split(':') : [];
  const groups = [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r];
  const out = [];
  for (const g of groups) { const n = parseInt(g || '0', 16); out.push(n >> 8, n & 255); }
  return out;
}
function ipMatches(ip, rule) {
  // §103 strict rule shape: a malformed CIDR ('203.0.113.0/', extra
  // segments, signed/space-padded bits) must never parse as /0 and
  // trust every peer's forwarded headers.
  const parts = String(rule).trim().split('/');
  if (parts.length > 2) return false;
  const [baseRaw, bitsRaw] = parts;
  const base = canonicalIp(baseRaw);
  if (!base || net.isIP(base) !== net.isIP(ip)) return false;
  if (bitsRaw === undefined) return canonicalIp(ip) === base;
  if (!/^(0|[1-9]\d*)$/.test(bitsRaw)) return false;
  const bits = Number(bitsRaw), max = net.isIP(ip) === 4 ? 32 : 128;
  if (bits > max) return false;
  const a = ipBytes(ip), b = ipBytes(base);
  for (let i = 0; i < bits; i++) {
    if (((a[i >> 3] >> (7 - (i & 7))) & 1) !== ((b[i >> 3] >> (7 - (i & 7))) & 1)) return false;
  }
  return true;
}
const isLoopbackIp = ip => ip === '127.0.0.1' || ip === '::1';
// Abuse limits aggregate IPv6 by /64: a normal host can rotate addresses
// inside its prefix, so exact-IP buckets would be trivially bypassed.
function abuseIpKey(ip) { if (!ip || net.isIP(ip) !== 6) return ip || 'unknown'; return 'v6:' + ipBytes(ip).slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join(''); }

// §84 bounded quote-aware tag scan + linear CSS comment strip, parity
// with scripts/strip_qa.js: crafted repeated '<meta '/'<base '/'/*'
// input must not hang bundle verification at startup.
function scanTagAttrsBounded(src, tag) {
  const out = [];
  let prevEnd = -1; /* §85 skip '<meta' inside a previous tag's attrs (quadratic rescan) */
  for (const m of String(src).matchAll(new RegExp('<' + tag + '\\b', 'gi'))) {
    if (m.index < prevEnd) continue;
    let i = m.index + m[0].length, quote = null;
    const tagEnd = Math.min(src.length, i + 8192);
    while (i < tagEnd) {
      const c = src[i];
      if (quote) { if (c === quote) quote = null; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
      i++;
    }
    if (i >= tagEnd && src[i] !== '>') return null; // unclosed tag fails closed
    prevEnd = i;
    out.push({ attrs: src.slice(m.index + m[0].length, i), index: m.index, end: i });
  }
  return out;
}
function stripCssCommentsBounded(src) {
  const s = String(src); let out = '', i = 0;
  while (i < s.length) {
    const open = s.indexOf('/*', i);
    if (open < 0) { out += s.slice(i); break; }
    out += s.slice(i, open);
    const close = s.indexOf('*/', open + 2);
    if (close < 0) break; // unterminated comment eats the rest (CSS rules)
    i = close + 2;
  }
  return out;
}


// §97 external-reference normalisation: CSS escapes (\68ttps, u\72l,
// @\69mport, \/\/) and image-set() string forms passed the plain regexes,
// and manifest URLs hid behind backslashes/C0/tab that the WHATWG URL
// parser strips. Decode first, then check; collect manifest URL fields
// recursively so future fields fail closed (related_applications is
// external by design and skipped).
function decodeCssEscapes(src) {
  return String(src).replace(/\\([0-9a-fA-F]{1,6})[ \t\r\n\f]?/g, (_, h) => {
    const n = parseInt(h, 16);
    return n === 0 || n > 0x10FFFF ? '\uFFFD' : String.fromCodePoint(n);
  }).replace(/\\([\s\S])/g, (_, c) => (c === '\n' || c === '\r' || c === '\f' ? '' : c));
}
function cssHasExternal(src) {
  const css = decodeCssEscapes(src).replace(/\s+/g, ' ');
  return /@import\b/i.test(css)
    || /url\(\s*['"]?\s*(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}/i.test(css)
    || /url\(\s*['"]?\s*(?!data:)[a-z][a-z0-9+.-]*:/i.test(css)
    || /(?:-webkit-)?image-set\(\s*['"]\s*(?:(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}|(?!data:)[a-z][a-z0-9+.-]*:)/i.test(css);
}
function manifestHasExternal(m) {
  if (m && m.prefer_related_applications === true && Array.isArray(m.related_applications) &&
      m.related_applications.some(a => a && typeof a.url === 'string' && urlIsExternal(a.url, false))) return true; /* §105 parity */
  const urls = []; let overflow = false; /* §107 cap truncation failed open, builder parity */
  const walk = (v, depth) => {
    if (!v || typeof v !== 'object') return;
    if (depth > 8 || urls.length > 512) { overflow = true; return; }
    if (Array.isArray(v)) { for (const x of v) walk(x, depth + 1); return; }
    for (const [k, val] of Object.entries(v)) {
      if (k === 'related_applications') continue;
      if (typeof val === 'string' && ['url', 'src', 'action', 'start_url', 'scope', 'id'].includes(k)) urls.push(val);
      else walk(val, depth + 1);
    }
  };
  walk(m, 0);
  if (overflow) return true;
  return urls.some(u => {
    const t = u.replace(/[\t\r\n]/g, '').replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, '');
    return t.includes('\\') || /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(t) || /^[a-z][a-z0-9+.-]*:/i.test(t);
  });
}
const decodeEntities = (s) => String(s).replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(Math.min(0x10FFFF, parseInt(h, 16))))
  .replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(Math.min(0x10FFFF, Number(d))))
  .replace(/&(colon|sol|Tab|NewLine);/gi, (_, n) => ({ colon: ':', sol: '/', tab: '\t', newline: '\n' })[n.toLowerCase()]);
function htmlAttrUrl(attrs, name) {
  // §99 quote-aware attribute tokenizer, first duplicate wins: the
  // regex found attribute-looking text inside another attribute's
  // quoted value (data-x="src=js/game.js " src=https://evil) before
  // the real attribute, hiding external script/img/base URLs and
  // faking the CSP meta. Entities decode after tokenising, matching
  // browser parsing (&quot; never ends a value).
  const s = String(attrs), want = name.toLowerCase(); let i = 0;
  while (i < s.length) {
    while (i < s.length && /[\s/]/.test(s[i])) i++;
    if (i >= s.length) break;
    let j = i; while (j < s.length && !/[\s=/>]/.test(s[j])) j++;
    const attr = s.slice(i, j).toLowerCase(); i = j;
    while (i < s.length && /\s/.test(s[i])) i++;
    let value = '';
    if (s[i] === '=') {
      i++; while (i < s.length && /\s/.test(s[i])) i++;
      const q = s[i];
      if (q === '"' || q === "'") { const end = s.indexOf(q, i + 1); value = end < 0 ? s.slice(i + 1) : s.slice(i + 1, end); i = end < 0 ? s.length : end + 1; }
      else { let k = i; while (k < s.length && !/[\s>]/.test(s[k])) k++; value = s.slice(i, k); i = k; }
    }
    if (attr === want) return decodeEntities(value).replace(/[\t\r\n]/g, '').trim();
    if (!attr) i++;
  }
  return '';
}
function urlIsExternal(u, allowData) {
  const t = String(u).replace(/[\t\r\n]/g, '').replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, '');
  if (!t) return false;
  if (allowData && /^(?:data|blob):/i.test(t)) return false;
  return /^[\\/]{2}/.test(t) || /^[a-z][a-z0-9+.-]*:/i.test(t); // §99 /\evil and https:evil are off-origin under WHATWG parsing
}

// §98 CSP meta was a substring search: the exact string inside an HTML
// comment, <template> or after load-bearing content satisfied builder
// and server verification while applying no policy, and unscanned
// attributes (srcset/poster/ping/use/image) then loaded externally on
// header-less surfaces (Capacitor www, generic static preview). Parse
// real meta tags in comment-blanked text, require the pinned policy
// before the first load-bearing element, scan the extra attributes,
// and scan <style> bodies linearly (the lazy regex was quadratic on
// repeated unclosed <style> tags, hanging verification).
const CSP_META_CONTENT = "default-src 'self'; script-src 'self' 'sha256-ysRZfogXlxawiIWfKBuUvk70uo71lbSjpW3k4AQhWl8='; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' blob:; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-src 'none'";
function blankHtmlComments(src) {
  const s = String(src); let out = '', i = 0;
  while (i < s.length) {
    const open = s.indexOf('<!--', i);
    if (open < 0) { out += s.slice(i); break; }
    out += s.slice(i, open);
    const close = s.indexOf('-->', open + 4);
    const end = close < 0 ? s.length : close + 3;
    out += ' '.repeat(end - open);
    i = end;
  }
  return out;
}
function styleBodies(src) { // null = unclosed/oversized, fail closed
  const s = String(src), lower = s.toLowerCase(), out = [];
  let i = 0;
  while (true) {
    const open = lower.indexOf('<style', i);
    if (open < 0) return out;
    const after = s[open + 6];
    if (after !== undefined && /[\w-]/.test(after)) { i = open + 6; continue; }
    let j = open + 6, quote = null;
    const tagEnd = Math.min(s.length, j + 8192);
    while (j < tagEnd) {
      const c = s[j];
      if (quote) { if (c === quote) quote = null; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
      j++;
    }
    if (j >= tagEnd && s[j] !== '>') return null;
    const close = lower.indexOf('</style', j + 1);
    if (close < 0 || close - j > 1048576) return null;
    out.push(s.slice(j + 1, close));
    const gt = s.indexOf('>', close);
    i = gt < 0 ? s.length : gt + 1;
  }
}
function multiUrlHasExternal(v, allowData) {
  // srcset/imagesrcset candidates and ping URL lists; data: URLs
  // contain commas, so check the first token of each comma part and
  // also any whitespace-separated absolute URL anywhere in the value.
  const t = String(v || '');
  if (/(?:^|[\s,])(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}/i.test(t)) return true;
  return t.split(',').some(part => {
    const tok = part.trim().split(/\s+/)[0] || '';
    return tok && urlIsExternal(tok, allowData);
  });
}
const LOAD_BEARING_ATTRS = { link: ['href', 'src', 'imagesrcset'], img: ['src', 'srcset'],
  video: ['src', 'poster'], audio: ['src'], source: ['src', 'srcset'], track: ['src'],
  input: ['src', 'formaction'], button: ['formaction'], frame: ['src'], form: ['action'],
  body: ['background'], table: ['background'], td: ['background'], th: ['background'],
  use: ['href', 'xlink:href'], image: ['href', 'xlink:href', 'src', 'srcset'], mglyph: ['src'], a: ['ping'], /* §107 image src/mglyph parity */
  feimage: ['href', 'xlink:href'], area: ['ping'], tr: ['background'] }; /* §104 frame/background/formaction parity */

function hasPinnedCspMeta(src) {
  const text = blankHtmlComments(String(src)).replace(/[\t\r\n]/g, ' ');
  const metas = scanTagAttrsBounded(text, 'meta');
  if (!metas) return false;
  const load = text.search(/<(?:script|link|img|style|video|audio|source|track|input|iframe|object|embed|form|base|template|noscript|title|textarea|xmp|svg|math|plaintext)\b/i); // §99 meta inside RCDATA/foreign content is text, not a policy
  return metas.some(t => (load < 0 || t.index < load)
    && htmlAttrUrl(t.attrs, 'http-equiv').toLowerCase() === 'content-security-policy'
    && htmlAttrUrl(t.attrs, 'content') === CSP_META_CONTENT);
}


// §95 string/regex-aware comment strip + literal blanking. A comment
// between object and member (location/*x*/.search) defeated every
// member-access pattern, and a string/regex literal containing the
// exact stripped gate text satisfied the exact-shape checks while
// computed keys enabled the gates. Scans therefore also run on a
// comment-stripped copy, and exact/count/shape checks run on code
// with literal contents blanked (template ${…} code kept).
function stripJsComments(src) {
  const s = String(src); let out = '', i = 0, prev = '';
  const regexAllowed = () => !prev || '(,=:[!&|?{};+-*%<>^~'.includes(prev) ||
    /(?:^|\W)(?:return|typeof|case|in|of|new|delete|void|instanceof|yield|await)$/.test(prev);
  while (i < s.length) {
    const c = s[i], n = s[i + 1];
    if (c === '/' && n === '/') { const nl = s.indexOf('\n', i); i = nl < 0 ? s.length : nl; out += ' '; continue; }
    if (c === '/' && n === '*') { const close = s.indexOf('*/', i + 2); i = close < 0 ? s.length : close + 2; out += ' '; continue; }
    if (c === "'" || c === '"' || c === '`') {
      out += c; i++;
      while (i < s.length && s[i] !== c) { if (s[i] === '\\') { out += s.slice(i, i + 2); i += 2; continue; } out += s[i]; i++; }
      if (i < s.length) { out += s[i]; i++; }
      prev = c; continue;
    }
    if (c === '/' && regexAllowed()) { // regex literal: copy whole, // inside is not a comment
      let j = i + 1, inClass = false;
      while (j < s.length && s[j] !== '\n') {
        if (s[j] === '\\') { j += 2; continue; }
        if (s[j] === '[') inClass = true;
        else if (s[j] === ']') inClass = false;
        else if (s[j] === '/' && !inClass) break;
        j++;
      }
      if (j < s.length && s[j] === '/') { out += s.slice(i, j + 1); i = j + 1; prev = '/'; continue; }
    }
    out += c;
    if (!/\s/.test(c)) prev = /[\w$]/.test(c) ? (prev + c).slice(-12) : c;
    i++;
  }
  return out;
}
function blankLiteralContents(code) {
  const s = String(code); let out = '', i = 0, prev = '';
  const regexAllowed = () => !prev || '(,=:[!&|?{};+-*%<>^~'.includes(prev) ||
    /(?:^|\W)(?:return|typeof|case|in|of|new|delete|void|instanceof|yield|await)$/.test(prev);
  while (i < s.length) {
    const c = s[i];
    if (c === "'" || c === '"') {
      out += c; i++;
      while (i < s.length && s[i] !== c && s[i] !== '\n') { if (s[i] === '\\') i++; out += ' '; i++; }
      if (i < s.length && s[i] === c) { out += c; i++; }
      prev = c; continue;
    }
    if (c === '`') { // blank template text, keep ${…} expression code
      out += c; i++;
      while (i < s.length && s[i] !== '`') {
        if (s[i] === '\\') { out += '  '; i += 2; continue; }
        if (s[i] === '$' && s[i + 1] === '{') {
          let depth = 0, j = i + 1;
          while (j < s.length) { if (s[j] === '{') depth++; else if (s[j] === '}' && --depth === 0) break; j++; }
          out += '${' + blankLiteralContents(s.slice(i + 2, j)) + '}';
          i = j + 1; continue;
        }
        out += s[i] === '\n' ? '\n' : ' '; i++;
      }
      if (i < s.length) { out += '`'; i++; }
      prev = '`'; continue;
    }
    if (c === '/' && regexAllowed()) {
      let j = i + 1, inClass = false;
      while (j < s.length && s[j] !== '\n') {
        if (s[j] === '\\') { j += 2; continue; }
        if (s[j] === '[') inClass = true;
        else if (s[j] === ']') inClass = false;
        else if (s[j] === '/' && !inClass) break;
        j++;
      }
      if (j < s.length && s[j] === '/' && j > i + 1) { out += '/' + ' '.repeat(j - i - 1) + '/'; i = j + 1; prev = '/'; continue; }
    }
    out += c;
    if (!/\s/.test(c)) prev = /[\w$]/.test(c) ? (prev + c).slice(-12) : c;
    i++;
  }
  return out;
}


// §87 linear destructured-location scan (regex was quadratic on
// crafted '{search search…' bundle JS at startup verification).
function hasDestructuredLocation(src) {
  const text = String(src); let segStart = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '{') segStart = i + 1;
    else if (c === '}' && segStart >= 0) {
      const seg = text.slice(segStart, i); segStart = -1;
      if (/\b(?:search|searchParams|href)\b/.test(seg) &&
          /^\s*=\s*(?:window\.|document\.)?location\b/.test(text.slice(i + 1, i + 65))) return true;
      if (/\bsearch\b/.test(seg) && /^\s*=(?!\s*(?:params|Q)\b)/.test(text.slice(i + 1, i + 65))) return true; /* §104 {search:s}=urlObject parity */
      if (/\b(?:href|toString)\b/.test(seg) && /^\s*=/.test(text.slice(i + 1, i + 65))) return true; /* §105 {href:h}=urlObject parity */
      if (/\b(?:location|document)\b/.test(seg) &&
          /^\s*=\s*(?:window|globalThis|self|parent)\b/.test(text.slice(i + 1, i + 65))) return true; /* §102 const {location:l}=window parity */
    }
  }
  return false;
}

function envConfig(env = process.env) {
  const secret = env.ELAH_HMAC_SECRET || '';
  return {
    port: Number(env.PORT || 8791),
    online: env.ELAH_ONLINE === '1',
    singleInstance: env.ELAH_SINGLE_INSTANCE === '1', // operator asserts exactly one instance (rooms/stores are per-process)
    secret,
    secretOk: typeof secret === 'string' && secret.length >= 32,
    dataDir: env.ELAH_DATA_DIR || path.join(ROOT, '.elah-data'),
    allowedOrigins: (env.ELAH_ALLOWED_ORIGINS || '').split(',').map(canonicalOrigin).filter(Boolean),
    publicOrigin: canonicalOrigin(env.ELAH_PUBLIC_ORIGIN || ''),
    trustedProxies: (env.ELAH_TRUSTED_PROXIES || '').split(',').map(s => s.trim()).filter(Boolean),
    trustProxy: env.ELAH_TRUST_PROXY === '1',
    devSource: env.ELAH_DEV_SOURCE === '1',
    staticDir: env.ELAH_STATIC_DIR || '',
    realismDev: env.ELAH_REALISM_DEV === '1',
    moderationAdmin: env.ELAH_MODERATION_ADMIN === '1',
    devArena: env.ELAH_DEV_ARENA === '1',
    adminToken: env.ELAH_ADMIN_TOKEN || '',
    maxHttpConnections: env.ELAH_MAX_HTTP_CONNECTIONS,
  };
}

function createElahServer(options = {}) {
  const config = { ...envConfig(options.env || process.env), ...options.config };
  config.allowedOrigins = (config.allowedOrigins || []).map(canonicalOrigin).filter(Boolean);
  config.publicOrigin = canonicalOrigin(config.publicOrigin || '');
  config.trustedProxies = Array.isArray(config.trustedProxies) ? config.trustedProxies : [];
  const now = options.now || (() => Date.now());
  const log = options.log || console;
  // Single-instance guard: rooms are in-memory and stores are whole-file
  // JSON, so a second process on one data dir must fail online/admin
  // closed rather than diverge. Static-only instances need no lock.
  const instanceLock = new InstanceLock(config.dataDir);
  const lockNeeded = !!(config.online || config.moderationAdmin);
  const lockHeld = lockNeeded ? instanceLock.acquire() : false;
  if (lockNeeded && !lockHeld) {
    log.error('Another ELAH instance owns ' + config.dataDir +
      ' — online/admin fail closed on this process (multi-instance hosting is undecided).');
  }
  const store = options.store || new LeaderboardStore(config.dataDir);
  const moderation = options.moderation || new ModerationStore(config.dataDir);
  // Converge hide/restore intents interrupted by a crash before serving
  // anything. Only the lock owner may reconcile; a second instance must
  // not race the owner's stores. Unreconciled intents fail online/admin
  // mutations closed until a later reconcile succeeds.
  let adminReconcileOk = true;
  if (lockHeld && store.healthy && moderation.healthy && moderation.pendingIntentCount) {
    try { moderation.reconcileScoreVisibilityIntents(store); }
    catch (e) { adminReconcileOk = false; log.error('Pending admin intent reconcile failed:', e && e.message); }
  }
  const limiter = new RateLimiter({ now });
  const rooms = new Map();
  const wsClients = new Set();
  let nextPlayerSeq = 1;

  const onlineReady = () => config.online && config.singleInstance && instanceLock.held && config.secretOk && store.healthy && moderation.healthy && adminReconcileOk && moderation.pendingIntentCount === 0 && (staticReady || (config.devSource && !config.staticDir)); // corrupt storage / unverified bundle / second instance / unreconciled admin intent fail closed

  // --- static root: stripped public bundle by default, source dev-only ---
  // Precedence: explicit ELAH_STATIC_DIR > ELAH_DEV_SOURCE=1 (repo source)
  // > <repo>/dist-web. A staticDir override is operator-explicit, so it is
  // held to the same stripped-bundle verification as dist-web.
  const staticRoot = config.staticDir
    ? path.resolve(ROOT, config.staticDir)
    : config.devSource ? ROOT : path.join(ROOT, 'dist-web');
  let realStaticRoot = staticRoot;
  try { realStaticRoot = fs.realpathSync(staticRoot); } catch { /* verified below */ }
  // Verify the public bundle really is the QA-stripped build. The manifest
  // is self-attested, so this is skew/tamper-evidence rather than a
  // signature: exact file list, every size/hash, no symlinks or special
  // files, no forbidden paths, and QA-marker scan of gate-carrying files.
  // Verified bytes are kept in memory and served from the snapshot:
  // swapping/tampering dist-web after startup cannot change what this
  // process serves (post-start static-swap). Bundle is ~8 MiB; the cap
  // stops an operator-pointed huge directory from exhausting memory.
  const MAX_SNAPSHOT_BYTES = 64 * 1024 * 1024;
  function verifyPublicBundle() {
    try {
      const manifestPath = path.join(staticRoot, 'build-manifest.json');
      const manifestStat = fs.lstatSync(manifestPath);
      if (manifestStat.isSymbolicLink() || !manifestStat.isFile() || manifestStat.size > 1024 * 1024) return null; // bounded regular manifest; a FIFO/symlink must fail closed, never hang startup (§59)
      // §79 verified reads race swaps: open no-follow/nonblock, fstat the
      // opened file, read exactly the verified size.
      const readVerified = (file, bytes) => {
        const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0));
        try {
          const st = fs.fstatSync(fd);
          if (!st.isFile() || st.size !== bytes) return null;
          const buf = Buffer.alloc(bytes); let done = 0;
          while (done < bytes) { const n = fs.readSync(fd, buf, done, bytes - done, done); if (n <= 0) return null; done += n; }
          return fs.readSync(fd, Buffer.alloc(1), 0, 1, bytes) === 0 ? buf : null;
        } finally { fs.closeSync(fd); }
      };
      const manifestBytes = readVerified(manifestPath, manifestStat.size);
      if (manifestBytes === null) return null;
      const manifest = JSON.parse(manifestBytes.toString('utf8'));
      if (manifest.qaStripped !== true || manifest.realismIncluded === true) return null;
      if (!Array.isArray(manifest.files) || !manifest.files.length || manifest.files.length > 2000) return null;
      const expected = new Map(); const seenNorm = new Set();
      let total = 0;
      for (const entry of manifest.files) {
        if (!entry || typeof entry.path !== 'string' || entry.path.length > 200 || expected.has(entry.path)) return null;
        if (/^(?:realism|dev-arena|character-compare|moderation-dev)(?:\.|$)|^js\/(?:realism|realism-gate|dev-arena|character-compare|moderation-dev|procedural-preview)(?:\.|$)|^js\/core\/procedural-actor(?:\.|$)|^assets\/(real|tex|mh|models|procedural|cc0-prototypes|realism-low|realism-med)\//i.test(entry.path) || ['vendor/addons/libs/meshopt_decoder.module.js','vendor/addons/loaders/RGBELoader.js','vendor/addons/postprocessing/BokehPass.js','vendor/addons/shaders/BokehShader.js','vendor/addons/postprocessing/OutputPass.js','vendor/addons/shaders/OutputShader.js'].includes(entry.path.toLowerCase())) return null; // §94 builder parity: realism-gate + six realism vendor modules; js/realismfoo.js stays legal (§89)
        const parts = entry.path.split('/');
        if (entry.path.includes('\\') || /[\u0000-\u001f\u007f]/.test(entry.path) || !parts.length || parts.some(part => !part || part === '.' || part === '..' || part.startsWith('.') || /[. ]$/.test(part) || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) return null; // §87 backslash/reserved parity
        if (!(parts.length === 1 ? STATIC_ROOT_FILES.has(parts[0]) : STATIC_DIRS.has(parts[0]))) return null;
        // Directory+extension allowlist parity with the builder (§49/§56):
        // a stray same-origin HTML/JS/JSON in the wrong tree must fail
        // verification here too, not only at build time.
        { const rel = entry.path.toLowerCase(); const ext = path.extname(rel);
          if (ext === '.html' && !['index.html','credits.html'].includes(rel)) return null;
          if (ext === '.js' && !(rel === 'sw.js' || rel.startsWith('js/') || rel.startsWith('vendor/'))) return null;
          if (ext === '.json' && rel !== 'audio/narration/manifest.json') return null;
          if (ext === '.txt' && rel !== 'credits.txt') return null;
          if (ext === '.ico' && rel !== 'favicon.ico') return null;
          if (ext === '.css' && rel !== 'style.css') return null;
          if (ext === '.svg' && !(rel === 'icon.svg' || rel.startsWith('assets/'))) return null;
          if (ext === '.webmanifest' && rel !== 'manifest.webmanifest') return null;
          if (/^(audio|assets)\/.*\.(html|json|txt)$/.test(rel) && rel !== 'audio/narration/manifest.json') return null;
        }
        if (!MIME[path.extname(parts[parts.length - 1]).toLowerCase()]) return null;
        if (!Number.isSafeInteger(entry.bytes) || entry.bytes < 0 || !/^[a-f0-9]{64}$/.test(entry.sha256 || '')) return null;
        const normKey = entry.path.normalize('NFC').toLowerCase(); if (seenNorm.has(normKey)) return null; seenNorm.add(normKey);
        expected.set(entry.path, entry); total += entry.bytes;
      }
      if (manifest.totalBytes !== total) return null; // §87 totalBytes mandatory, builder parity
      if (!/^[a-f0-9]{12}$/.test(manifest.cacheHash || '')) return null; // §99 cacheHash mandatory: SW refuses verified precache without it
      if (total > MAX_SNAPSHOT_BYTES) return null;
      for (const rel of REQUIRED_SHELL_FILES) if (!expected.has(rel) || !(expected.get(rel).bytes > 0)) return null; // shell parity + non-empty (§62)
      const actual = []; let walkedEntries = 0;
      const walk = (dir, base = '', depth = 0) => {
        if (depth > 32) throw new Error('public bundle tree too deep');
        const handle = fs.opendirSync(dir); // §79 cap during enumeration, never load a whole huge directory
        try {
        let e;
        while ((e = handle.readSync()) !== null) {
          if (++walkedEntries > 4000) throw new Error('public bundle tree too large'); // §69 bounded traversal
          const rel = base ? `${base}/${e.name}` : e.name;
          const full = path.join(dir, e.name);
          const st = fs.lstatSync(full);
          if (st.isSymbolicLink()) throw new Error('symlink in public bundle');
          if (st.isDirectory()) walk(full, rel, depth + 1);
          else if (st.isFile()) {
            if (rel === 'build-manifest.json') continue;
            // Reject oversized/extra actual files from lstat alone,
            // before any read: a tampered bundle must not OOM startup.
            const entry = expected.get(rel);
            if (!entry || st.size !== entry.bytes || actual.length >= expected.size) throw new Error('public bundle size/count mismatch');
            actual.push(rel);
          }
          else throw new Error('special file in public bundle');
        }
        } finally { handle.closeSync(); }
      };
      walk(staticRoot);
      actual.sort(); const wanted = [...expected.keys()].sort();
      if (JSON.stringify(actual) !== JSON.stringify(wanted)) return null;
      const snapshot = new Map();
      for (const [rel, entry] of expected) {
        const data = readVerified(path.join(staticRoot, ...rel.split('/')), entry.bytes);
        if (data === null) return null;
        if (crypto.createHash('sha256').update(data).digest('hex') !== entry.sha256) return null;
        if (rel === 'sw.js' && data.toString('utf8').includes('__ELAH_CACHE_HASH__')) return null;
        if (/\.glb$/i.test(rel)) { /* §106 GLB uri parity: GLTFLoader fetches buffer/image uris off-bundle */
          let badGlb = false;
          try { if (data.length >= 20 && data.toString('ascii',0,4) === 'glTF' && data.toString('ascii',16,20) === 'JSON') { const jl = data.readUInt32LE(12); if (20 + jl <= data.length) { const doc = JSON.parse(data.toString('utf8',20,20+jl)); badGlb = false; const walkGlb = (v,d) => { if (badGlb || !v || typeof v !== 'object' || d > 12) return; for (const [k,x] of Object.entries(v)) { if (k === 'uri' && typeof x === 'string' && !/^data:(?:image\/[a-z0-9.+-]+|application\/octet-stream)[;,]/i.test(x)) { badGlb = true; return; } walkGlb(x,d+1); } }; walkGlb(doc,0); } } } catch { badGlb = false; }
          if (badGlb) return null;
        }
        if (/\.(?:js|html?|svg|css|webmanifest)$/i.test(rel)) { /* §81 CSS/manifest parity */
          const js = data.toString('utf8');
          const isJs = /\.js$/i.test(rel), isHtml = /\.html?$/i.test(rel);
          const forbiddenJs = (src, _stripped) => { if (!_stripped) { const stripped = stripJsComments(String(src)); if (stripped !== String(src) && forbiddenJs(stripped, true)) return true; } /* §95 comment between object and member parity */ const flat = String(src).replace(/\s+/g, ' '); const norm = flat.replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, h) => { const n = parseInt(h, 16); return n <= 0x10FFFF ? String.fromCodePoint(n) : '\uFFFD'; }).replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\[\s*['"`]([A-Za-z_$][A-Za-z0-9_$]*)['"`]\s*\]/g, '.$1').replace(/\?\.\s*\(/g, '(').replace(/\(\s*\(\s*(['"`][^'"`\n]{0,512}['"`])\s*\)/g, '($1').replace(/=\s*\(\s*(['"`][^'"`\n]{0,512}['"`])\s*\)/g, '=$1') /* §107 optional-call/parenthesised-literal parity */.replace(/\?\./g, '.').replace(/\(\s*((?:window|document|self|top|parent|globalThis)\s*\.\s*location|location)\s*\)/g, ' $1 ').replace(/\[\s*`([A-Za-z_$][A-Za-z0-9_$]*)?\$\{\s*['"`]([A-Za-z0-9_$]*)['"`]\s*\}([A-Za-z0-9_$]*)`\s*\]/g, (_, a, b, c) => '.' + (a || '') + b + (c || '')).replace(rel === 'js/pwa.js' ? /new URL\('\.', location\.href\)\.pathname/g : /$^/, 'new URL().pathname').replace(rel === 'js/game.js' ? /const u\s*=\s*new URL\(location\.href\);\s*(?:u\.(?:searchParams\.(?:delete|set|has)\([^)]{0,64}\)|search\s*=\s*'')|if\(u\.searchParams\.has\([^)]{0,64}\)\))/g : /$^/, 'const u = new URL(); u.searchParams.delete()') /* §105 exact shipped constructions only, parity */.replace(/\blocation\.href\s*=(?!=)/g, 'location.assign=').replace(/\bif\s*\(\s*(?:window|globalThis|self|parent)\s*\)/g, 'if(true)').replace(/\.setContext\(self\)/g, '.setContext(x)').replace(rel === 'js/game.js' ? 'new URLSearchParams(location.search)' : '\u0000never', 'new URLSearchParams()').split(rel === 'js/game.js' ? 'location.pathname + location.search' : '\u0000never').join('location.pathname') /* §109 exact-construction allowlist is game.js only, builder parity */; const extra = /\blocation\s*\.\s*search\b|\b(?:self|top|parent|window|document|globalThis)\s*\.\s*location\s*\.\s*href\s*\.\s*(?:includes|indexOf|match|search|split)\b|\blocation\s*\.\s*href\s*\.\s*split\b|new\s+URL\s*\([^)]{0,256}\blocation\b[^)]{0,256}\)\s*\.\s*(?:search|searchParams)\b|\{[^}]{0,256}\bsearchParams\b[^}]{0,256}\}\s*=\s*new\s+URL\b|\.(?:get|has)\s*\.\s*(?:call|apply)\s*\(|getEntries(?:ByType)?\s*\([^)]{0,128}\)\s*(?:\[[^\]]{0,32}\]\s*)?\.\s*name\b|\blocation\s*\.\s*search\b|\blocation\s*\.\s*href\b|\blocation\s*\[\s*`[^`]*\$\{|(?:^|[=(:,;]|\breturn\s+|\bcase\s+)\s*(?:window\s*\.\s*|document\s*\.\s*|self\s*\.\s*|top\s*\.\s*|parent\s*\.\s*|globalThis\s*\.\s*)?location\s*(?=[;,)\]}]|\|\||&&|\?)|(?:^|[=(:,;]|\breturn\s+|\bcase\s+)\s*document\s*(?=[;,)\]}]|\|\||&&|\?)|(?:&&|\|\||\?\?|\?|\[)\s*(?:window\s*\.\s*|document\s*\.\s*|self\s*\.\s*|top\s*\.\s*|parent\s*\.\s*|globalThis\s*\.\s*)?location\s*(?=[;,)\]}?:]|&&|\|\|)|(?:&&|\|\||\?\?|\?|\[)\s*document\s*(?=[;,)\]}?:]|&&|\|\|)|\b\w+\s*\[\s*\d+\s*\]\s*\.\s*name\b|\bimport\s*\.\s*meta\b|\.(?:includes|indexOf|match|search)\s*\(\s*['"`]#?(?:bot|online|realism|dev|qaSpeed|qaRender|botMenu)\b|\.hash\s*===?\s*['"`]#(?:bot|online|realism|dev|qaSpeed|qaRender|botMenu)\b|\.hash\s*\.\s*(?:slice|substring|substr|endsWith|includes|indexOf|match|search|split)\b|\.hash\s*\.\s*startsWith\s*\(\s*(?!['"`]#coop=)|\.(?:endsWith|startsWith)\s*\(\s*['"`]#?(?:bot|online|realism|dev|qaSpeed|qaRender|botMenu)\b|\.(?:slice|substring|substr)\s*\([^)]{0,32}\)\s*===?\s*['"`]#?(?:bot|online|realism|dev|qaSpeed|qaRender|botMenu)\b|\.hash\s*===?\s*['"`]#['"`]\s*\+|(?:^|[=(:,;]|\breturn\s+|\bcase\s+|=>\s*)\s*(?:window|globalThis|self|parent)\s*(?=[;,)\]}]|\|\||&&|\?)|(?:&&|\|\||\?\?|\?|\[)\s*(?:window|globalThis|self|parent)\s*(?=[;,)\]}?:]|&&|\|\|)|\b(?:window|globalThis|self|parent)\s*\.\s*(?:location|document)\s*(?=[;,)\]}]|\|\||&&|\?)|\.search\b(?!\s*(?:=(?!=)|\())|Reflect\s*\.\s*get\s*\([^)]{0,256}['"`](?:search|href|searchParams)['"`]|\.toString\s*\(\s*\)\s*\.\s*split\s*\(\s*['\"`]\?|new\s+URL\b[^;]{0,256}?\blocation\b|(?:=>|\byield)\s*(?:window\s*\.\s*|document\s*\.\s*|self\s*\.\s*|top\s*\.\s*|parent\s*\.\s*|globalThis\s*\.\s*)?location\s*(?=[;,)\]}]|\|\||&&|\?)|getEntries(?:ByType)?\s*\([^)]{0,128}\)[\s\S]{0,256}?\.\s*name\b|\{[^}]{0,256}\bname\b[^}]{0,256}\}\s*=\s*[^;]{0,128}?getEntries/; /* §105 aliased URL/nav parity */ /* §100 hash parity; §102 bare-global parity; §104 aliased URL .search parity */ const big106 = /window(?:\.__elah|\[['"]__elah['"]\])|\.(?:get|has)\s*(?:\?\.)?\s*\(\s*['"`](?:bot|online|realism|dev|l|hd|shotx|qaSpeed|qaRender|botMenu)['"`]\s*\)|['"](?:qaSpeed|qaRender|botMenu)['"]|(?:location|document\s*\.\s*location|window\s*\.\s*location)\s*\.\s*search\s*(?:\.|\[)|\blocation\s*(?:\.href\s*\.\s*(?:includes|indexOf|match|search)|\[\s*['"](?:search|href)['"]\s*\])|\bdocument\s*\.\s*URL\b|\.(?:get|has)\s*\[|\[\s*['"](?:get|has)['"]\s*\]\s*\(|['"](?:bo|onli|real|de|qaSpe|qaRen|botMe)['"]\s*\+|(?:globalThis|self|window)\s*(?:\.__elah|\[\s*['"]__elah['"]\s*\])|\.search\s*(?:\.|\[|\?\.)|\b(?:params|Q)\s*\.\s*toString\s*\(\s*\)\s*\.\s*(?:includes|indexOf|match|search)\b|['"`](?:bot|online|realism|dev|qaSpeed|qaRender|botMenu)=|\[\s*['"`](?:__el|__ela)['"`]\s*\+|=\s*(?:window\s*\.\s*|document\s*\.\s*)?location\s*\.\s*search\b|\.(?:get|has)\s*\.\s*bind\s*\(|\b(?:window|document|globalThis|self)\s*\[\s*['"\x60][^'"\x60]*['"\x60]\s*\+|\[\s*['"\x60](?:loc|loca|locat|sea|sear|searc|href)['"\x60]\s*\+|['"\x60](?:onl|rea|qaS|qaR|botM)['"\x60]\s*\+|\[\s*`(?:get|has|__elah)`\s*\]|\.(?:get|has)\s*(?:\?\.)?\s*\(\s*`[^`]*\$\{|['"`](?:b|o|on|onlin|r|re|reali|realis|d|q|qa|qaSp|qaSpe|qaSpee|qaRe|qaRen|qaRend|qaRende|botMe|botMen)['"`]\s*\+|\blocation\s*\.\s*search\s*=(?!=)|\b(?:baseURI|documentURI)\b|getEntriesByType\s*\(\s*['\x60]navigation['\x60]\s*\)[^\n;]{0,256}\.\s*name\b|getEntriesByType\s*\(\s*['\x60]navigation['\x60]\s*\)\s*\[\s*\d+\s*\]\s*\.\s*name\b|\bString\s*\(\s*(?:window\.|document\.)?location\s*\)|\blocation\s*\.\s*toString\s*\(|\$\{\s*(?:window\.|document\.)?location\s*\}|['"\x60]\s*\+\s*(?:window\.|document\.)?location(?![\w$.])|\b(?:window\.|document\.)?location\s*\+\s*['"\x60]|Reflect\s*\.\s*get\s*\([^)]{0,256}\blocation\b|getOwnPropertyDescriptor\s*\([^)]{0,256}\blocation\b|(?<!URLSearchParams\s*)\(\s*(?:window\s*\.\s*|document\s*\.\s*)?location\s*\.\s*search\s*\)|\.searchParams\s*\.\s*(?:toString|entries|keys|values|forEach)\b|\b\w+\s*\.\s*toString\s*\(\s*\)\s*\.\s*(?:includes|indexOf|match|search)\s*\(\s*['\"`](?:bot|online|realism|dev|qaSpeed|qaRender|botMenu)\b|\b(?:window|document|globalThis|self|top|parent)\s*\[\s*(?!['"`])|\bString\s*\.\s*(?:fromCharCode|fromCodePoint)\s*\(\s*\d|\b(?:atob|decodeURIComponent)\s*\(\s*['\"`]|Reflect\s*\.\s*get\s*\(\s*(?:window|document|globalThis|self|top|parent)\b|getOwnPropertyDescriptor\s*\(\s*(?:window|document|globalThis|self|top|parent)\b|\b(?:fetch|sendBeacon)\s*\(\s*['"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\bimport\s*\(\s*['"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\b(?:import|export)\b[^;]{0,200}?\bfrom\s*['"`](?:[a-z][a-z0-9+.-]*:)?[\\/]{2}|\bimport\s*['"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\.src\s*=\s*['"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\bnew\s+(?:WebSocket|Worker|SharedWorker)\s*\(\s*['"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\b(?:fetch|sendBeacon|import)\s*\(\s*['"`](?!(?:data|blob):)[a-z][a-z0-9+.-]*:['"`]\s*\+|\.open\s*\(\s*['"`][A-Za-z]+['"`]\s*,\s*['"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\.setAttribute\s*\(\s*['"`](?:src|href|action|formaction|poster|background|ping)['"`]\s*,\s*['"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\b(?:insertAdjacentHTML|document\s*\.\s*write|document\s*\.\s*writeln)\s*\([^)]{0,512}?(?:src|href|action|formaction)\s*=\s*['"]?\s*(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}|\bserviceWorker\s*\.\s*register\s*\(\s*['\"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\beval\b|[)\]]\s*\.\s*constructor\b|\b(?:setTimeout|setInterval)\s*\(\s*['\"`]|\bimport\s*\(\s*(?!['\"`])|\bimport\s*\(\s*['\"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\.\s*(?:innerHTML|outerHTML)\s*\+?=\s*[^;]{0,512}?(?:src|href|action|formaction)\s*=\s*['\"]?\s*(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}|\b(?:fetch|sendBeacon|import)\s*\(\s*['\"`][^'\"`]{0,32}['\"`]\s*\+\s*['\"`][^'\"`]{0,64}?(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}|\b(?:fetch|sendBeacon|import)\s*\(\s*`[^`]{0,32}\$\{|\bnew\s+URL\s*\(\s*['\"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\.\s*(?:action|formaction|srcset|poster|data|href|ping)\s*=\s*['\"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\.setAttribute(?:NS)?\s*\([^)]{0,128}?['\"`]\s*(?:[a-z][a-z0-9+.-]*:[\\/]{2}|[\\/]{2}|(?:javascript|data|vbscript):)|\bReflect\s*\.\s*set\s*\([^)]{0,128}?['\"`](?:src|href|action|formaction|poster|srcset|ping)['\"`]|\.style\s*\.\s*setProperty\s*\([^)]{0,256}?(?:url\s*\(\s*['\"]?\s*(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}|@import)|\b(?:insertRule|replaceSync)\s*\([^)]{0,256}?(?:url\s*\(\s*['\"]?\s*(?:[a-z][a-z0-9+.-]*:)?[\\/]{2}|@import)|\bnew\s+(?:FontFace|Audio)\s*\([^)]{0,128}?['\"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\.\s*srcdoc\b|\bimportScripts\s*\(\s*['"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\bnew\s+(?:EventSource|Request)\s*\(\s*['"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\.\s*(?:add|addAll)\s*\(\s*\[?\s*['"`]\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\b(?:fetch|sendBeacon|import)\s*\(\s*['"`]\/[\/"'`]*['"`]\s*\+\s*['"`]\/|\.\s*(?:src|href|action|formaction|poster|srcset|ping)\s*=\s*['"`]\/[\/"'`]*['"`]\s*\+\s*['"`]\/|\b(?:fetch|sendBeacon)\s*`\s*(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\bObject\s*\.\s*assign\s*\([^)]{0,256}?\b(?:src|href|action|formaction|poster|srcset|ping)\s*:\s*['"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\bObject\s*\.\s*defineProperty\s*\([^)]{0,256}?['"`](?:src|href|action|formaction|poster|srcset|ping)['"`][^)]{0,128}?\bvalue\s*:\s*['"`]\s*(?!(?:data|blob):)(?:[a-z][a-z0-9+.-]*:|[\\/]{2})|\bRTCPeerConnection\b|\biceServers\b/i; /* §106 server gate applies the full pattern set to normalised JS too, builder parity: unicode-escaped/computed-member spellings refused by the builder were served */ return /\bFunction\s*\(/.test(flat) || /\bFunction\s*\(/.test(norm) || big106.test(flat) || big106.test(norm) || hasDestructuredLocation(flat) /* §105 capital-F only: CI Node 22 has no regex modifier groups */ || hasDestructuredLocation(norm) || /\\u00(?:62|6c|6f|72|64)/i.test(src)  /* §105 dynamic-code/external parity */ /* §104 setAttribute/injected-markup/SW-register parity */ /* §96 dynamic member-name gate parity; §98 off-origin JS load parity */ || /window(?:\.__elah|\[['"]__elah['"]\])|\.(?:get|has)\s*(?:\?\.)?\s*\(\s*['"`](?:bot|online|realism|dev|l|hd|shotx|qaSpeed|qaRender|botMenu)['"`]\s*\)|['"](?:qaSpeed|qaRender|botMenu)['"]|(?:location|document\s*\.\s*location|window\s*\.\s*location)\s*\.\s*search\s*(?:\.|\[)|\blocation\s*(?:\.href\s*\.\s*(?:includes|indexOf|match|search)|\[\s*['"](?:search|href)['"]\s*\])|\bdocument\s*\.\s*URL\b|\.(?:get|has)\s*\[|\[\s*['"](?:get|has)['"]\s*\]\s*\(|['"](?:bo|onli|real|de|qaSpe|qaRen|botMe)['"]\s*\+|(?:globalThis|self|window)\s*(?:\.__elah|\[\s*['"]__elah['"]\s*\])|\.search\s*(?:\.|\[|\?\.)|\b(?:params|Q)\s*\.\s*toString\s*\(\s*\)\s*\.\s*(?:includes|indexOf|match|search)\b|['"`](?:bot|online|realism|dev|qaSpeed|qaRender|botMenu)=|\[\s*['"`](?:__el|__ela)['"`]\s*\+|=\s*(?:window\s*\.\s*|document\s*\.\s*)?location\s*\.\s*search\b|\.(?:get|has)\s*\.\s*bind\s*\(|\b(?:window|document|globalThis|self)\s*\[\s*['"\x60][^'"\x60]*['"\x60]\s*\+|\[\s*['"\x60](?:loc|loca|locat|sea|sear|searc|href)['"\x60]\s*\+|['"\x60](?:onl|rea|qaS|qaR|botM)['"\x60]\s*\+|\[\s*`(?:get|has|__elah)`\s*\]|\.(?:get|has)\s*(?:\?\.)?\s*\(\s*`[^`]*\$\{|['"`](?:b|o|on|onlin|r|re|reali|realis|d|q|qa|qaSp|qaSpe|qaSpee|qaRe|qaRen|qaRend|qaRende|botMe|botMen)['"`]\s*\+|\blocation\s*\.\s*search\s*=(?!=)|\b(?:baseURI|documentURI)\b|getEntriesByType\s*\(\s*['\x60]navigation['\x60]\s*\)[^\n;]{0,256}\.\s*name\b|getEntriesByType\s*\(\s*['\x60]navigation['\x60]\s*\)\s*\[\s*\d+\s*\]\s*\.\s*name\b|\bString\s*\(\s*(?:window\.|document\.)?location\s*\)|\blocation\s*\.\s*toString\s*\(|\$\{\s*(?:window\.|document\.)?location\s*\}|['"\x60]\s*\+\s*(?:window\.|document\.)?location(?![\w$.])|\b(?:window\.|document\.)?location\s*\+\s*['"\x60]|Reflect\s*\.\s*get\s*\([^)]{0,256}\blocation\b|getOwnPropertyDescriptor\s*\([^)]{0,256}\blocation\b|(?<!URLSearchParams\s*)\(\s*(?:window\s*\.\s*|document\s*\.\s*)?location\s*\.\s*search\s*\)|\.searchParams\s*\.\s*(?:toString|entries|keys|values|forEach)\b|\b\w+\s*\.\s*toString\s*\(\s*\)\s*\.\s*(?:includes|indexOf|match|search)\s*\(\s*['\"`](?:bot|online|realism|dev|qaSpeed|qaRender|botMenu)\b/.test(norm) || extra.test(norm); }; /* §90/§91/§92 normalised raw-query gate parity */ /* §73/§78/§84 parity with strip_qa FORBIDDEN, type-scoped like the builder: CSS .search selectors / comment URLs and bare params.toString() are not JS gate probes */
          if (isJs && forbiddenJs(js)) return null;
          if ((isHtml || /\.svg$/i.test(rel) || /\.webmanifest$/i.test(rel)) && /online=1|__elah|qaSpeed|botMenu/.test(js)) return null;
          const htmlDecoded = js.replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(Math.min(0x10FFFF, parseInt(h, 16)))).replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(Math.min(0x10FFFF, Number(d)))).replace(/&(colon|sol|Tab|NewLine);/gi, (_, n) => ({ colon: ':', sol: '/', tab: '\t', newline: '\n' })[n.toLowerCase()]).replace(/[\t\r\n]/g, ' '); const htmlNorm = htmlDecoded.replace(/ /g,'') + '\n' + htmlDecoded; /* §81 dual norm: deleted-ws joins <svg onload>, spaced keeps handler boundary */
          if (isHtml) { /* §84 bounded tag scans (regexes were quadratic on repeated '<script '/'<base ') */
            const scripts = scanTagAttrsBounded(js, 'script'); // §99 raw attrs: entity-decoding first let &quot; fake boundaries
            const bases = scanTagAttrsBounded(js, 'base');
            if (!scripts || !bases) return null;
            const attrUrl = htmlAttrUrl; // §99 tokenizer parity
            const external = (u) => urlIsExternal(u, false);
            if (bases.some(t => external(attrUrl(t.attrs, 'href')))) return null; // §73 external base
            let nextClose = -2, coveredUntil = -1; const lower = js.toLowerCase(), outerScripts = [];
            for (const t of scripts) { /* §86 nested '<script' text is body, scanned whole once; suffix rescans were quadratic */
              if (t.end <= coveredUntil) continue;
              outerScripts.push(t);
              if (nextClose !== -1 && nextClose < t.end) nextClose = lower.indexOf('</script>', t.end);
              t.body = nextClose < 0 ? '' : js.slice(t.end + 1, nextClose);
              coveredUntil = nextClose < 0 ? js.length : nextClose + 9;
            }
            if (outerScripts.some(t => { const u = attrUrl(t.attrs, 'src'); return external(u) || (u && (!/^(?:\.\/)?(?:(?:js|vendor)\/[\w./-]+\.js|sw\.js)$/.test(u.replace(/\\/g, '/')) || u.split('/').includes('..'))); })) return null; // §73 external script; §95 non-JS script src allowlist parity
            for (const t of outerScripts) if (t.body.trim() && (forbiddenJs(t.body) || /URLSearchParams|\bsearchParams\b/.test(t.body))) return null; // §87 inline-body parity with builder
            for (const t of outerScripts) if (htmlAttrUrl(t.attrs, 'type').toLowerCase() === 'importmap') { let map; try { map = JSON.parse(t.body); } catch { return null; } const vals=[]; const walkMap=(v,d)=>{ if(!v||typeof v!=='object'||d>4) return; for (const x of Object.values(v)) { if (typeof x==='string') vals.push(x); else walkMap(x,d+1); } }; walkMap(map,0); if (vals.some(u => urlIsExternal(u, false))) return null; } // §98 external importmap parity
          }
          if (/\.(?:html?|svg)$/i.test(rel) && ((/\.svg$/i.test(rel) && /<script\b/i.test(htmlNorm)) || /[\s/]on[a-z]+\s*=/i.test(htmlNorm) || /(?:href|src|action)\s*=\s*['"]?\s*javascript:/i.test(htmlNorm) || (() => { const metas = scanTagAttrsBounded(js, 'meta'); return !metas || metas.some(t => htmlAttrUrl(t.attrs, 'http-equiv').toLowerCase() === 'refresh'); })() || /<(?:iframe|frameset|frame|form|object|embed)\b/i.test(htmlNorm) || (/\.svg$/i.test(rel) && /(?:href|xlink:href)\s*=\s*['"]?\s*(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(htmlNorm)))) return null; // §80 inline handlers/javascript:/refresh/frame/form + scripted SVG refused (CSP meta is not the only gate)
          if ((rel === 'index.html' || rel === 'credits.html') && !hasPinnedCspMeta(js)) return null; // §99 raw attrs // §98 real pinned CSP meta before load-bearing content, not a substring in a comment
          if (/\.css$/i.test(rel) && cssHasExternal(stripCssCommentsBounded(js))) return null; /* §97 escape-decoded external CSS parity */
          if (/\.webmanifest$/i.test(rel)) { let m; try { m = JSON.parse(js); } catch { return null; } if (manifestHasExternal(m)) return null; } /* §97 recursive manifest parity */
          if (isHtml || /\.svg$/i.test(rel)) { /* §97 load-bearing HTML/SVG refs parity; <a href> allowed */
            const bodies = styleBodies(js); if (!bodies) return null; // §99 raw
            for (const body of bodies) if (cssHasExternal(stripCssCommentsBounded(body))) return null;
            for (const [tag, names] of Object.entries(LOAD_BEARING_ATTRS)) { const tags=scanTagAttrsBounded(js,tag); /* §99 raw attrs */ if(!tags) return null; for (const t of tags) { for (const name of names) { const u=htmlAttrUrl(t.attrs,name); const multi = name==='srcset'||name==='imagesrcset'||name==='ping'; if (u && (multi ? multiUrlHasExternal(u, tag!=='a') : urlIsExternal(u, tag!=='link'))) return null; } const st=htmlAttrUrl(t.attrs,'style'); if (st && cssHasExternal(st)) return null; } }
            for (const m of js.matchAll(/\bstyle\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|([^\s>]+))/gi)) if (cssHasExternal(decodeEntities(m[1] ?? m[2] ?? m[3] ?? ''))) return null; // §99 unquoted style= too, raw attrs
            for (const tag of ['animate', 'set']) { const tags = scanTagAttrsBounded(js, tag); if (!tags) return null; for (const t of tags) { const an = htmlAttrUrl(t.attrs, 'attributeName').toLowerCase(); if (!['href', 'xlink:href', 'src'].includes(an)) continue; for (const name of ['values', 'to', 'from', 'by']) { const u = htmlAttrUrl(t.attrs, name); if (u && u.split(';').some(part => urlIsExternal(part.trim(), false))) return null; } } } /* §107 SMIL href/src parity */
          }
          if (isJs && rel !== 'js/game.js' && rel !== 'js/features.js' && (js.includes('URLSearchParams') || /\bsearchParams\b/.test(js))) return null; // §66/§78
          /* §78 parity with strip_qa: gate checks run on comment-stripped
             code; duplicate gate properties/constants and non-stripped
             gate values are refused (block comments satisfied §77). */
          const rawCode = stripJsComments(js);
          const code = blankLiteralContents(rawCode); /* §95 fake literal gate text must not satisfy exact checks */
          const codeHas = (exact) => (exact.includes("'") ? rawCode : code).includes(exact);
          const count = (re) => (code.match(re) || []).length;
          if (rel === 'js/game.js' && (!["for (const k of ['q','challenge','nomusic','intro'])", 'const BOT = false;', 'const QA_SPEED = 1;', 'const BOT_MENU = false;', 'const QA_RENDER = 1;', 'const HD = 0;', 'const LQ = null,', 'const SHOT_X = 1;'].every(codeHas) || ['BOT', 'BOT_MENU', 'QA_SPEED', 'QA_RENDER', 'HD', 'SHOT_X'].some(name => count(new RegExp('\\b' + name + '\\s*=(?!=)', 'g')) !== 1))) return null;
          if (rel === 'js/features.js' && (!['const params = new URLSearchParams();', 'const devOnline = false;', 'online: devOnline,', 'multiplayer: devOnline,', 'leaderboard: devOnline,', 'proceduralArena: false,', 'realismPreview: false,'].every(codeHas) || ['online', 'multiplayer', 'leaderboard', 'proceduralArena', 'realismPreview'].some(key => count(new RegExp('\\b' + key + '\\s*:', 'g')) !== 1) || count(/\bdevOnline\s*=(?!=)/g) !== 1 || count(/\bparams\s*=(?!=)/g) !== 1 || /\b(?:online|multiplayer|leaderboard)\s*:(?!\s*devOnline\b)/.test(code) || /\b(?:proceduralArena|realismPreview)\s*:(?!\s*false\b)/.test(code) || !/export\s+const\s+FEATURES\s*=\s*Object\.freeze\(\{\s*online:\s*devOnline,\s*multiplayer:\s*devOnline,\s*leaderboard:\s*devOnline,\s*proceduralArena:\s*false,\s*realismPreview:\s*false,?\s*\}\);/.test(code))) return null; // §75/§78/§79 exact frozen gate shape parity (computed/spread duplicates refused)
        }
        if (/\.js$/i.test(rel) && (rel === 'js/game.js' || rel === 'js/features.js')) { /* §89 only exact stripped live-query constructions */
          const codeOnly = blankLiteralContents(stripJsComments(data.toString('utf8'))); /* §95 fake literal live-query text does not count */
          if (/\.searchParams(?![\s]*\.\s*(?:delete|set|has)\s*\()/.test(codeOnly)) return null;
          const liveParams = (codeOnly.match(/new\s+URLSearchParams\s*\(\s*(?:window\.|document\.)?location\.search\s*\)/g) || []).length;
          if (liveParams !== (rel === 'js/game.js' ? 1 : 0)) return null;
        }
        snapshot.set(rel, { data, sha256: entry.sha256 });
      }
      { const sw=snapshot.get('sw.js').data.toString('utf8');
        const m=sw.match(/elah-([a-f0-9]{12})-/); if(!m) return null;
        { const precached = new Set();
          for (const listName of ['PRECACHE', 'PRECACHE_OPTIONAL']) { /* §89 precache entries must exist in snapshot */
            const marker = 'const ' + listName + ' = ['; const mStart = sw.indexOf(marker); const mEnd = mStart < 0 ? -1 : sw.indexOf('];', mStart + marker.length); if (mStart < 0 || mEnd < 0) return null; /* §92 linear precache scan, builder parity */
            for (const lit of sw.slice(mStart + marker.length, mEnd).matchAll(/'([^']*)'|"([^"]*)"|`([^`]*)`/g)) { const v = lit[1] ?? lit[2] ?? lit[3]; if (!v.startsWith('./') || !snapshot.has(v.slice(2))) return null; if (precached.has(v)) return null; precached.add(v); } /* §96 cache.addAll rejects duplicates: one copy-paste duplicate broke SW install for every new user */
          }
          for (const rel of REQUIRED_SHELL_FILES) if (rel !== 'og.jpg' && rel !== 'sw.js' && !precached.has('./' + rel)) return null; /* §96 required-shell coverage: dropping ./js/game.js from PRECACHE built and served, offline boot then failed */
        }
        { let rest=sw.replace(/(^|\s)\/\/[^\n]*/gm,'$1'); for (const listName of ['PRECACHE','PRECACHE_OPTIONAL']) { const marker='const '+listName+' = ['; const s=rest.indexOf(marker); const e=s<0?-1:rest.indexOf('];',s+marker.length); if(s>=0&&e>=0)rest=rest.slice(0,s)+rest.slice(e+2); } rest=rest.replace(/Object\.freeze\(PRECACHE(?:_OPTIONAL)?\);?/g,'').replace(/\[\.\.\.PRECACHE, \.\.\.PRECACHE_OPTIONAL\]/g,'[]').replace(/\bPRECACHE(?:_OPTIONAL)?\.map\b/g,'LIST.map').replace(/for \(const path of PRECACHE(?:_OPTIONAL)?\)/g,'for (const path of LIST)').replace(/addPrecache\(cache, PRECACHE(?:_OPTIONAL)?,/g,'addPrecache(cache, LIST,'); if(/\bPRECACHE(?:_OPTIONAL)?\b/.test(rest))return null; } /* §94 precache alias/spread parity with builder; §98 verified-precache call sites */
        const hash=crypto.createHash('sha256');
        hash.update('sw.js').update('\0').update(sw.replaceAll(m[1],'__ELAH_CACHE_HASH__')).update('\0');
        const dfs=(x,y)=>{const a=x.split('/'),b=y.split('/');for(let i=0;i<Math.min(a.length,b.length);i++){if(a[i]!==b[i])return a[i]<b[i]?-1:1;}return a.length-b.length;};
        for(const rel of [...snapshot.keys()].sort(dfs)){if(rel==='sw.js')continue;hash.update(rel).update('\0').update(snapshot.get(rel).data).update('\0');}
        if(hash.digest('hex').slice(0,12)!==m[1])return null;
        if(manifest.cacheHash!==m[1])return null; } // §99 manifest identity must equal the sw.js stamp, builder parity
      /* §96 sw.js fetches build-manifest.json at install to hash-verify
         runtime-cache copy-forward (§93); the snapshot excluded it, so
         node/Docker hosting 404'd it and every update dropped cached
         music. Serve the already-verified bytes, snapshot mode only. */
      snapshot.set('build-manifest.json', { data: manifestBytes, sha256: crypto.createHash('sha256').update(manifestBytes).digest('hex') });
      return snapshot;
    } catch { return null; }
  }
  const staticSnapshot = config.devSource && !config.staticDir ? null : verifyPublicBundle();
  const staticReady = config.devSource && !config.staticDir ? true : !!staticSnapshot;
  if (!staticReady) {
    log.error('Public bundle missing/unverified at ' + staticRoot +
      ' — static serving fails closed. Run: node scripts/build_web.js' +
      ' (or ELAH_DEV_SOURCE=1 for local source serving).');
  }

  function peerIp(req) { return canonicalIp(req.socket.remoteAddress || '') || 'unknown'; }
  function trustedPeer(req) {
    const peer = peerIp(req);
    if (peer === 'unknown') return false;
    if (config.trustedProxies.length) return config.trustedProxies.some(rule => ipMatches(peer, rule));
    // Legacy ELAH_TRUST_PROXY=1 only trusts a same-host proxy. A direct
    // remote peer can never spoof forwarded headers into rate limits.
    return Boolean(config.trustProxy && isLoopbackIp(peer));
  }
  function clientIp(req) {
    const peer = peerIp(req);
    if (!trustedPeer(req) || typeof req.headers['x-forwarded-for'] !== 'string') return peer;
    const chain = req.headers['x-forwarded-for'].split(',').map(canonicalIp);
    if (!chain.length || chain.some(ip => !ip)) return peer;
    // Walk from the right: entries appended by trusted proxies are
    // trustworthy; the first untrusted address is the client. The
    // leftmost entry is attacker-supplied under an appending proxy.
    const all = [...chain, peer];
    for (let i = all.length - 1; i >= 0; i--) {
      const ip = all[i];
      const trusted = config.trustedProxies.length
        ? config.trustedProxies.some(rule => ipMatches(ip, rule))
        : isLoopbackIp(ip);
      if (!trusted) return ip;
    }
    return chain[0];
  }
  function isHttps(req) {
    if (req.socket.encrypted) return true;
    if (!trustedPeer(req) || typeof req.headers['x-forwarded-proto'] !== 'string') return false;
    const tokens = req.headers['x-forwarded-proto'].split(',').map(x => x.trim().toLowerCase());
    return tokens[tokens.length - 1] === 'https'; // proxy-observed hop, not client claim
  }
  function originAllowed(req) {
    const origin = canonicalOrigin(req.headers.origin || '');
    if (!origin) return false;
    if (config.allowedOrigins.includes(origin)) return true;
    if (config.publicOrigin) return origin === config.publicOrigin;
    // No configured public origin: Host-based same-origin is local-dev
    // only (loopback Host), never arbitrary attacker-pointed hostnames.
    try {
      const u = new URL(origin);
      const host = String(req.headers.host || '').toLowerCase();
      const hostname = host.replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
      if (!['localhost','127.0.0.1','::1'].includes(hostname)) return false;
      if (u.host.toLowerCase() !== host) return false;
      return (u.protocol === 'https:') === isHttps(req);
    } catch { return false; }
  }
  // Erase-all cookie clear only: accept Origin host exactly matching
  // Host even on a custom domain with no configured public origin.
  // Custom header + rate limit still apply; general API/WS unchanged.
  function adminOriginAllowed(req) {
    if (originAllowed(req)) return true;
    try { const origin=canonicalOrigin(req.headers.origin||''); if(!origin)return false;
      const u=new URL(origin), host=String(req.headers.host||'').toLowerCase();
      const hostname=host.replace(/:\d+$/,'').replace(/^\[|\]$/g,'');
      return ['localhost','127.0.0.1','::1'].includes(hostname)&&u.host.toLowerCase()===host&&(u.protocol==='https:')===isHttps(req);
    } catch { return false; }
  }
  function eraseOriginAllowed(req) {
    if (originAllowed(req)) return true;
    try {
      const origin = canonicalOrigin(req.headers.origin || '');
      if (!origin) return false;
      const u = new URL(origin);
      const host = String(req.headers.host || '').toLowerCase();
      return !!host && u.host.toLowerCase() === host;
    } catch { return false; }
  }
  function securityHeaders(req) {
    const h = {
      'Content-Security-Policy': [
        "default-src 'self'",
        // Phase 9: boot/gate scripts are external files; the only inline
        // script left is the import map, allowed by exact SHA-256 hash
        // (asserted against index/realism HTML in tests/check_project.js).
        // style 'unsafe-inline' remains: menu buttons and JS-set cssText
        // still use inline styles; removing those is tracked in STATUS.
        "script-src 'self' 'sha256-ysRZfogXlxawiIWfKBuUvk70uo71lbSjpW3k4AQhWl8='",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "media-src 'self' blob:",
        "font-src 'self' data:",
        "connect-src 'self' blob:",
        "worker-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
        "frame-src 'none'",
        "form-action 'self'",
      ].join('; '),
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=()',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Resource-Policy': 'same-origin',
    };
    if (isHttps(req)) h['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
    return h;
  }
  function corsHeaders(req) {
    if (!originAllowed(req)) return {};
    return {
      'Access-Control-Allow-Origin': req.headers.origin,
      'Access-Control-Allow-Credentials': 'true',
      'Vary': 'Origin, Host',
    };
  }
  function sendJson(req, res, status, obj, extra = {}) {
    const body = JSON.stringify(obj);
    res.writeHead(status, {
      ...securityHeaders(req), ...corsHeaders(req),
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
      ...extra,
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  }
  function sendError(req, res, status, message, extra = {}) {
    sendJson(req, res, status, { error: message }, extra);
  }
  function rateLimited(req, res, key, limit, windowMs) {
    const r = limiter.hit(key, limit, windowMs);
    if (r.ok) return false;
    sendError(req, res, 429, 'Too many requests', { 'Retry-After': String(r.retryAfterSec) });
    return true;
  }
  // §65 global persist-causing mutation budgets. Per-IP limits alone let
  // a distributed flood force unbounded whole-file store persists
  // (fsync + rename each), so score submissions and player reports each
  // get a separate fixed-window global bucket: 120/60s by default,
  // overridable via config.globalScoreMutationLimit /
  // globalScoreMutationWindowMs and config.globalReportMutationLimit /
  // globalReportMutationWindowMs. Callers check only after validation
  // and the replay/dedupe peek, immediately before the mutation, so
  // invalid, replayed and deduped requests never consume budget and a
  // refusal consumes nothing downstream (run token stays unspent).
  // Admin routes never call this: they keep their own loopback/token
  // bucket and stay able to moderate while a global budget is exhausted.
  // Dedicated counters, not RateLimiter keys: a flood of per-IP keys
  // must not evict the global bucket and reset it.
  const globalMutationBuckets = {
    score: { count: 0, resetAt: 0 },
    report: { count: 0, resetAt: 0 },
  };
  function globalMutationBudget(kind, peek = false) {
    const limit = kind === 'score'
      ? (config.globalScoreMutationLimit ?? 120)
      : (config.globalReportMutationLimit ?? 120);
    const windowMs = kind === 'score'
      ? (config.globalScoreMutationWindowMs ?? 60_000)
      : (config.globalReportMutationWindowMs ?? 60_000);
    // Same fail-closed sanitising as RateLimiter.hit.
    const cap = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
    const window = Number.isFinite(windowMs) && windowMs > 0 ? windowMs : 60_000;
    const t = now();
    const bucket = globalMutationBuckets[kind];
    if (t >= bucket.resetAt) { bucket.count = 0; bucket.resetAt = t + window; }
    if (!peek) bucket.count += 1; /* §109 peek: a globally refused valid attempt burns no per-IP bucket */
    return {
      ok: peek ? bucket.count < cap : bucket.count <= cap,
      retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - t) / 1000)),
    };
  }

  // ------------------------------------------------------------ sessions
  function sessionSecureContext(req) {
    return isHttps(req) || (config.publicOrigin && config.publicOrigin.startsWith('https:')) || config.allowedOrigins.some(o => o.startsWith('https:'));
  }
  function clearSessionCookies(req) {
    // §72 erase clears BOTH names: the __Host- cookie is the real one in
    // secure deployments, and a plain leftover must not survive either.
    const secure = sessionSecureContext(req) || String(req.headers.origin || '').startsWith('https:');
    return [
      `__Host-${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure`,
      `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`,
    ];
  }
  function sessionFromRequest(req) {
    if (!config.secretOk) return null;
    const cookies = parseCookies(req.headers.cookie);
    // §72 in a secure context the plain name is never read: accepting it
    // would let a subdomain-tossed cookie fixate the guest session.
    const token = cookies['__Host-' + SESSION_COOKIE] || (sessionSecureContext(req) ? null : cookies[SESSION_COOKIE]);
    const payload = verifySigned(config.secret, token, 'guest-session', now());
    if (!payload || typeof payload.sid !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(payload.sid)) return null;
    return payload;
  }
  function issueSessionCookie(req, res) {
    const t = now();
    const payload = { v: 1, typ: 'guest-session', sid: crypto.randomBytes(24).toString('base64url'), iat: t, exp: t + SESSION_TTL_MS };
    const token = issueSigned(config.secret, payload);
    const secure = sessionSecureContext(req);
    const attrs = [ // §71 __Host- prefix blocks subdomain cookie tossing when Secure
      `${secure ? '__Host-' : ''}${SESSION_COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax',
      `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    ];
    if (secure) attrs.push('Secure');
    res.setHeader('Set-Cookie', attrs.join('; '));
    return payload;
  }

  function readJsonBody(req) {
    return new Promise((resolve, reject) => {
      const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (type !== 'application/json') { reject(Object.assign(new Error('content-type'), { status: 415 })); req.resume(); return; }
      const declared = Number(req.headers['content-length'] || 0);
      if (declared > MAX_BODY_BYTES) { reject(Object.assign(new Error('too large'), { status: 413 })); req.resume(); return; }
      const chunks = [];
      let size = 0;
      let done = false;
      const timer = setTimeout(() => { if (!done) { done = true; reject(Object.assign(new Error('timeout'), { status: 408 })); req.destroy(); } }, 10000);
      req.on('data', chunk => {
        // After rejecting (oversize/timeout) keep draining the socket so
        // the 413 can be sent, but never keep buffering: storing every
        // later chunk would let one huge body grow memory unbounded.
        if (done) return;
        size += chunk.length;
        if (size > MAX_BODY_BYTES) {
          done = true; clearTimeout(timer); chunks.length = 0;
          reject(Object.assign(new Error('too large'), { status: 413 }));
          req.resume();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (done) return;
        done = true; clearTimeout(timer);
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
        catch { reject(Object.assign(new Error('invalid json'), { status: 400 })); }
      });
      req.on('error', () => {
        if (!done) { done = true; clearTimeout(timer); reject(Object.assign(new Error('read error'), { status: 400 })); }
      });
    });
  }

  // ------------------------------------------------------------ local admin
  function isLoopback(req) {
    // Both socket peer and resolved client must be loopback: a same-host
    // reverse proxy must not make every external request "local".
    if (!isLoopbackIp(peerIp(req)) || !isLoopbackIp(clientIp(req))) return false;
    // §101 forwarded headers with no trusted-proxy config mean a proxy
    // forwarded this request and clientIp() fell back to the loopback
    // peer: the loopback factor was not real. The RFC Forwarded header
    // is never parsed here, so its presence always refuses; x-forwarded-*
    // is honoured only from a trusted peer that also sent x-forwarded-for
    // resolving loopback above.
    const h = req.headers;
    if (h.forwarded !== undefined) return false;
    const xf = ['x-forwarded-for', 'x-forwarded-proto', 'x-forwarded-host', 'x-forwarded-port']
      .some(k => h[k] !== undefined);
    if (xf && (!trustedPeer(req) || typeof h['x-forwarded-for'] !== 'string')) return false;
    return true;
  }
  function adminConfiguredFor(req) {
    return !!(config.moderationAdmin && instanceLock.held && isLoopback(req)
      && typeof config.adminToken === 'string' && config.adminToken.length >= 32);
  }
  function adminAuthorized(req) {
    if (!adminConfiguredFor(req)) return false;
    const token = config.adminToken;
    const supplied = String(req.headers['x-elah-admin'] || '');
    const suppliedBuf = Buffer.from(supplied), tokenBuf = Buffer.from(token);
    return suppliedBuf.length === tokenBuf.length && crypto.timingSafeEqual(suppliedBuf, tokenBuf);
  }
  async function handleAdmin(req, res, url) {
    // Deliberately 404 unless explicitly enabled locally with a long token.
    // This is not a public moderation console and does not enable online.
    // Failed auth is rate-limited separately (token guessing) without
    // revealing the endpoint for the first attempts; authorized use has
    // its own generous bucket so a leaked token cannot spam mutations.
    const ip = clientIp(req);
    if (!adminAuthorized(req)) {
      // §70 disabled/unconfigured admin stays indistinguishable 404;
      // only configured loopback token guessing earns a 429.
      if (adminConfiguredFor(req) && rateLimited(req, res, `admin-auth:${abuseIpKey(ip)}`, config.adminAuthRateLimit ?? 10, 60_000)) return;
      return sendError(req, res, 404, 'Not found');
    }
    if (rateLimited(req, res, `admin:${abuseIpKey(ip)}`, config.adminRateLimit ?? 120, 60_000)) return;
    if (!moderation.healthy || !store.healthy) return sendError(req, res, 503, 'Moderation storage unavailable');
    if (moderation.pendingIntentCount) {
      try { moderation.reconcileScoreVisibilityIntents(store); adminReconcileOk = moderation.pendingIntentCount === 0; }
      catch (e) { adminReconcileOk = false; log.error('Pending admin intent reconcile failed:', e && e.message); }
      if (moderation.pendingIntentCount && req.method === 'POST') {
        return sendError(req, res, 503, 'Pending moderation intent could not be reconciled');
      }
    }
    const route = `${req.method} ${url.pathname}`;
    if (route === 'GET /api/admin/moderation') {
      const levelRaw = url.searchParams.get('level');
      const level = levelRaw === null ? null : intIn(Number(levelRaw), 1, 36);
      if (levelRaw !== null && level === null) return sendError(req, res, 400, 'Invalid level');
      // One limit/offset pages every moderation section (reports,
      // actions, audit) and the leaderboard together; totals say how
      // much exists beyond the page. Defaults preserve the old shape
      // (first 200 of each, newest first for moderation records).
      const limit = intIn(Number(url.searchParams.get('limit') || 200), 1, 1000);
      const offset = intIn(Number(url.searchParams.get('offset') || 0), 0, 100000);
      if (limit === null || offset === null) return sendError(req, res, 400, 'Invalid pagination');
      const snap = moderation.snapshot(limit, offset);
      const leaderboard = store.adminListScores(limit, level, offset)
        .map(row => ({ ...row, flagged: Object.hasOwn(snap.scoreFlags, row.id) && !!snap.scoreFlags[row.id] }));
      const leaderboardTotal = store.adminCountScores(level);
      return sendJson(req, res, 200, {
        ...snap, leaderboard, leaderboardLevel: level,
        leaderboardLimit: limit, leaderboardOffset: offset, leaderboardTotal,
        limit, offset,
        totals: { ...snap.totals, leaderboard: leaderboardTotal },
      });
    }
    if (route === 'POST /api/admin/moderation/action') {
      if (!adminOriginAllowed(req) || req.headers['x-elah-client'] !== '1') return sendError(req, res, 403, 'Origin not allowed');
      let body;
      try { body = await readJsonBody(req); }
      catch (e) { return sendError(req, res, e.status || 400, 'Bad request'); }
      if (!adminAuthorized(req) || !moderation.healthy || !store.healthy || moderation.pendingIntentCount) return sendError(req, res, 503, 'Moderation unavailable');
      if (!isPlainObject(body) || !hasOnlyKeys(body, ['action', 'reportId', 'scoreId', 'targetName', 'targetSessionHash', 'minutes', 'note', 'idempotencyKey'])) {
        return sendError(req, res, 400, 'Invalid moderation action');
      }
      const note = cleanNote(body.note);
      if (note === null) return sendError(req, res, 400, 'Invalid note');
      // §66 permanent mute/block requires an explicit minutes:0;
      // omitting duration must not silently create a permanent sanction.
      const minutes = ['mute', 'block'].includes(body.action) && body.minutes === undefined
        ? null
        : !['mute', 'unmute', 'block', 'unblock'].includes(body.action) || body.minutes === undefined
          ? 0 : intIn(body.minutes, 0, 525600);
      if (minutes === null) return sendError(req, res, 400, 'Invalid duration');
      try {
        // Mutation + audit (+ idempotency) commit atomically; see
        // server/admin_actions.js. Not-found targets persist nothing.
        const out = executeAdminAction({
          moderation, store, action: body.action,
          reportId: body.reportId, scoreId: body.scoreId,
          targetName: body.targetName, targetSessionHash: body.targetSessionHash,
          minutes, note, at: now(), actor: 'local-admin',
          idempotencyKey: body.idempotencyKey || '',
        });
        if (body.action === 'block' && out.status < 300) ejectBlockedPlayers();
        return sendJson(req, res, out.status, out.replayed ? { ...out.body, idempotentReplay: true } : out.body);
      } catch (e) {
        if (e && e.status) return sendError(req, res, e.status, e.message);
        log.error('Moderation admin error:', e && e.message);
        return sendError(req, res, 500, 'Internal error');
      }
    }
    return sendError(req, res, 404, 'Not found');
  }

  // ------------------------------------------------------------ API
  async function handleApi(req, res, url) {
    if (url.pathname.startsWith('/api/admin/')) return handleAdmin(req, res, url);
    const ip = clientIp(req);
    // Erase-all must clear the guest cookie in the normal shipped state
    // (online disabled). This one narrow route stays available before
    // the online gate, with the same origin/custom-header/rate checks;
    // it enables no other online route and creates nothing.
    if (req.method === 'DELETE' && url.pathname === '/api/session') {
      if (!eraseOriginAllowed(req)) { if (rateLimited(req, res, `api-bad-origin:${abuseIpKey(ip)}`, config.apiRateLimit ?? 180, 60_000)) return; return sendError(req, res, 403, 'Origin not allowed'); } /* §107 failed-origin requests charge their own bucket, never the victim IP's API bucket */
      if (rateLimited(req, res, `api:${abuseIpKey(ip)}`, config.apiRateLimit ?? 180, 60_000)) return;
      if (req.headers['x-elah-client'] !== '1') return sendError(req, res, 403, 'Missing client header');
      res.setHeader('Set-Cookie', clearSessionCookies(req));
      return sendJson(req, res, 200, { ok: true });
    }
    // The HTTP API shares the WebSocket onlineReady gate exactly:
    // single-instance assertion + instance lock + secret + healthy
    // stores + verified bundle/dev-source. A second instance or an
    // unverified bundle must not serve sessions/scores while /ws is
    // closed. (Admin routes above keep their own loopback/lock gate
    // and work with online off.)
    if (!config.online) return sendError(req, res, 503, 'Online features are disabled');
    if (!onlineReady()) return sendError(req, res, 503, 'Online features are unavailable');
    // §107/§108 cross-origin requests (preflight, state-changing, and
    // GET/HEAD carrying a present-but-disallowed Origin) must not
    // exhaust the victim IP's shared API/board buckets: origin is
    // validated first and failures charge a separate bucket. Absent
    // Origin stays allowed on reads for non-browser clients.
    if ((req.method === 'OPTIONS' || (req.method !== 'GET' && req.method !== 'HEAD') || req.headers.origin) && !originAllowed(req)) {
      if (rateLimited(req, res, `api-bad-origin:${abuseIpKey(ip)}`, config.apiRateLimit ?? 180, 60_000)) return;
      return sendError(req, res, 403, 'Origin not allowed');
    }
    if (rateLimited(req, res, `api:${abuseIpKey(ip)}`, config.apiRateLimit ?? 180, 60_000)) return;
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        ...securityHeaders(req), ...corsHeaders(req),
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-ELAH-Client',
        'Access-Control-Max-Age': '600',
        'Content-Length': '0',
      });
      return res.end();
    }

    const route = `${req.method} ${url.pathname}`;
    const stateChanging = req.method !== 'GET' && req.method !== 'HEAD';
    if (stateChanging) {
      // CSRF defence in depth: same/allowlisted Origin + custom header
      // (cross-origin simple requests cannot set it without preflight).
      if (!originAllowed(req)) return sendError(req, res, 403, 'Origin not allowed');
      if (req.headers['x-elah-client'] !== '1') return sendError(req, res, 403, 'Missing client header');
    }

    try {
      if (route === 'POST /api/session') {
        await readJsonBody(req).catch(e => { if (e.status !== 415) throw e; }); if (!onlineReady()) return sendError(req, res, 503, 'Online features are unavailable');
        const existing = sessionFromRequest(req);
        /* §109 shared NAT bucket charged only for a valid new mint:
           invalid bodies and ordinary reconnects must not eat it. */
        if (!existing && rateLimited(req, res, `session:${abuseIpKey(ip)}`, config.sessionRateLimit ?? 30, 60_000)) return;
        const session = existing || issueSessionCookie(req, res);
        return sendJson(req, res, 200, { guest: true, expiresAt: new Date(session.exp).toISOString() });
      }
      if (route === 'DELETE /api/session') {
        res.setHeader('Set-Cookie', clearSessionCookies(req));
        return sendJson(req, res, 200, { ok: true });
      }
      if (route === 'GET /api/leaderboard') {
        const limitRaw = url.searchParams.get('limit');
        const levelRaw = url.searchParams.get('level');
        const limit = limitRaw === null ? 50 : intIn(Number(limitRaw), 1, 100);
        const level = levelRaw === null ? null : intIn(Number(levelRaw), 1, CAMPAIGN_LEVELS);
        const sort = url.searchParams.get('sort') || 'kills';
        if (limit === null || (levelRaw !== null && level === null) || !['kills', 'speed'].includes(sort)) return sendError(req, res, 400, 'Invalid query');
        if (rateLimited(req, res, `board:${abuseIpKey(ip)}`, 90, 60_000)) return; /* §109 valid reads only */
        return sendJson(req, res, 200, { scores: store.listScores({ limit, level, sort }) });
      }
      if (route === 'POST /api/runs') {
        const session = sessionFromRequest(req);
        if (!session) return sendError(req, res, 401, 'Guest session required');
        const body = await readJsonBody(req); if (!onlineReady()) return sendError(req, res, 503, 'Online features are unavailable');
        if (!isPlainObject(body) || !hasOnlyKeys(body, ['level'])) return sendError(req, res, 400, 'Invalid run request');
        const level = intIn(body.level, 1, CAMPAIGN_LEVELS);
        if (level === null) return sendError(req, res, 400, 'Invalid level');
        if (rateLimited(req, res, `runs:${abuseIpKey(ip)}`, 30, 60_000)) return; /* §109 valid mints only */
        const t = now();
        const token = issueSigned(config.secret, {
          v: 1, typ: 'run', sid: session.sid, level,
          nonce: crypto.randomBytes(18).toString('base64url'),
          iat: t, exp: t + RUN_TTL_MS,
        });
        return sendJson(req, res, 201, { token, level, expiresAt: new Date(t + RUN_TTL_MS).toISOString() });
      }
      if (route === 'POST /api/score') {
        const session = sessionFromRequest(req);
        if (!session) return sendError(req, res, 401, 'Guest session required');
        const body = await readJsonBody(req); if (!onlineReady()) return sendError(req, res, 503, 'Online features are unavailable');
        const input = validateScoreInput(body);
        if (input && moderation.isBlocked({ name: input.name, sessionId: session.sid }, now())) return sendError(req, res, 403, 'Score verification failed');
        if (!input) return sendError(req, res, 400, 'Invalid score payload');
        const run = verifySigned(config.secret, input.token, 'run', now());
        if (!run || run.sid !== session.sid || run.level !== input.level ||
            typeof run.nonce !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(run.nonce)) {
          return sendError(req, res, 403, 'Score verification failed');
        }
        const implausible = scorePlausibility(input, run, now());
        if (implausible) return sendError(req, res, 403, 'Score verification failed');
        const nonceHash = crypto.createHash('sha256').update(run.nonce).digest('hex');
        // Replay peek before the global budget (§65): a replay is a 409
        // and spends no budget; a budget refusal is a 429 and leaves the
        // run token unconsumed for a retry after the window rolls over.
        if (store.hasUsedNonce(nonceHash)) return sendError(req, res, 409, 'Run token already used');
        const scorePeek = globalMutationBudget('score', true);
        if (!scorePeek.ok) {
          return sendError(req, res, 429, 'Too many requests',
            { 'Retry-After': String(scorePeek.retryAfterSec) });
        }
        if (rateLimited(req, res, `score:${abuseIpKey(ip)}`, 15, 60_000)) return; /* §109 valid submissions only */
        const scoreBudget = globalMutationBudget('score');
        if (!scoreBudget.ok) {
          return sendError(req, res, 429, 'Too many requests',
            { 'Retry-After': String(scoreBudget.retryAfterSec) });
        }
        const entry = {
          id: crypto.randomBytes(12).toString('base64url'),
          name: input.name, hero: input.hero, level: input.level,
          kills: input.kills, time: input.time, verified: false, plausible: true,
          date: new Date(now()).toISOString().slice(0, 10),
        };
        const rank = store.submitScore(entry, nonceHash, run.exp, now());
        if (rank === false) return sendError(req, res, 409, 'Run token already used');
        if (rank === 'capacity') return sendError(req, res, 503, 'Score service at capacity, try again later');
        return sendJson(req, res, 201, { rank });
      }
      if (url.pathname.startsWith('/api/')) {
        const known = ['/api/session', '/api/leaderboard', '/api/runs', '/api/score'];
        if (known.includes(url.pathname)) {
          return sendError(req, res, 405, 'Method not allowed', { Allow: 'GET, POST, DELETE, OPTIONS' });
        }
        return sendError(req, res, 404, 'Not found');
      }
    } catch (e) {
      if (e && e.status) return sendError(req, res, e.status, e.status === 413 ? 'Payload too large' : 'Bad request');
      log.error('API error:', e && e.message);
      return sendError(req, res, 500, 'Internal error');
    }
    return sendError(req, res, 404, 'Not found');
  }

  // ------------------------------------------------------------ static
  function staticPathAllowed(relPosix) {
    const parts = relPosix.split('/');
    if (!parts.length || parts.some(part => !part || part === '.' || part === '..' || part.startsWith('.') || /[. ]$/.test(part))) return false;
    const allowed = parts.length === 1 ? STATIC_ROOT_FILES.has(parts[0]) : STATIC_DIRS.has(parts[0]);
    if (!allowed) return false;
    const lower = relPosix.toLowerCase();
    const realismPath = lower === 'realism.html' || lower === 'realism.css' ||
      lower === 'js/realism.js' || lower === 'js/realism-gate.js' ||
      ['assets/tex/', 'assets/mh/', 'assets/models/', 'assets/real/', 'assets/realism-low/', 'assets/realism-med/'].some(p => lower.startsWith(p));
    if (realismPath && !(config.devSource && config.realismDev)) return false;
    const devArenaPath = ['dev-arena.html','realism-replacement.html','character-compare.html','js/character-compare.js','js/dev-arena.js','js/core/procedural-actor.js','procedural-preview.html','js/procedural-preview.js'].includes(lower) || lower.startsWith('assets/procedural/') || lower.startsWith('assets/cc0-prototypes/');
    if (devArenaPath && !(config.devSource && config.devArena)) return false;
    const moderationDevPath = ['moderation-dev.html','moderation-dev.css','js/moderation-dev.js'].includes(lower);
    if (moderationDevPath && !(config.devSource && config.moderationAdmin)) return false;
    return Boolean(MIME[path.extname(parts[parts.length - 1]).toLowerCase()]);
  }
  function resolveStatic(urlPath) {
    let decoded;
    try { decoded = decodeURIComponent(urlPath); } catch { return null; }
    if (decoded.includes('\0') || decoded.includes('\\')) return null;
    if (decoded === '/') decoded = '/index.html';
    const parts = decoded.split('/').filter(Boolean);
    if (!parts.length || parts.some(p => p === '.' || p === '..' || p.startsWith('.'))) return null;
    // Provenance gates live in staticPathAllowed and are re-run on the
    // real path below, so symlink/hardlink/case aliases cannot bypass them.
    if (!staticPathAllowed(parts.join('/'))) return null;
    const candidate = path.join(staticRoot, ...parts);
    const rel = path.relative(staticRoot, candidate);
    if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
    return candidate;
  }

  // Accept-Encoding with quality values: 'br;q=0, gzip' must not get
  // Brotli, 'gzip;q=0' must not get gzip, '*' covers unlisted codings,
  // and 'identity;q=0' with nothing acceptable is a 406, not a lie.
  function parseAcceptEncoding(header) {
    const q = new Map();
    for (const part of String(header || '').toLowerCase().split(',')) {
      const [tokenRaw, ...params] = part.split(';');
      const token = tokenRaw.trim();
      if (!token) continue;
      let quality = 1;
      for (const p of params) {
        const m = /^\s*q\s*=\s*([0-9]*\.?[0-9]+)\s*$/.exec(p);
        if (m) quality = Math.min(1, Math.max(0, parseFloat(m[1])));
        else if (/^\s*q\s*=/.test(p)) quality = 0; // malformed q: do not send it
      }
      if (!q.has(token)) q.set(token, quality);
    }
    const qualityOf = (name) => q.has(name) ? q.get(name) : (q.has('*') ? q.get('*') : 0);
    const candidates = [['br', qualityOf('br')], ['gzip', qualityOf('gzip')]]
      .filter(([, quality]) => quality > 0)
      .sort((a, b) => b[1] - a[1]); // stable: br wins ties
    const identityQ = q.has('identity') ? q.get('identity') : (q.has('*') && q.get('*') === 0 ? 0 : 1);
    return { coding: candidates.length ? candidates[0][0] : null, identityOk: identityQ > 0 };
  }
  function pickEncoding(header) {
    const { coding, identityOk } = parseAcceptEncoding(header);
    if (coding) return coding;
    return identityOk ? '' : null;
  }
  // §74 identity;q=0 must hold on every path, not only large
  // compressible files: small/incompressible/range responses used to
  // short-circuit to identity. Returns {encoding, range} or null (406).
  // Range is honoured only with acceptable identity; with identity
  // refused the range is dropped and the encoded full body is sent.
  // If-Range can never strong-match our weak ETags (and no
  // Last-Modified is sent), so its presence ignores Range (RFC 9110).
  // Invalid ranges (bytes=-0, bytes=5-3, bytes=-) are ignored, not 416;
  // only a valid range starting past the end is unsatisfiable.
  function planStaticResponse(req, compressible, size) {
    const { coding, identityOk } = parseAcceptEncoding(req.headers['accept-encoding']);
    let range = null;
    const m = !req.headers['if-range'] && req.headers.range
      ? /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range).trim()) : null;
    if (m && (m[1] || m[2])) {
      if (m[1]) {
        const start = parseInt(m[1], 10);
        const end = m[2] ? parseInt(m[2], 10) : size - 1;
        if (start < size && end >= start) range = { start, end: Math.min(end, size - 1) };
        else if (start >= size) range = 'unsatisfiable';
        // end < start: invalid, ignore the header entirely
      } else {
        const suffix = parseInt(m[2], 10);
        if (suffix > 0) range = size === 0 ? 'unsatisfiable' : { start: Math.max(0, size - suffix), end: size - 1 }; // §75 no bytes 0--1/0
        // suffix 0: invalid, ignore
      }
    }
    if (range && identityOk) return { encoding: '', range };
    if (!identityOk && !coding) return null;
    // Identity refused but a coding is acceptable: encode even small
    // or incompressible bodies rather than sending refused identity.
    const encoding = coding && (!identityOk || (compressible && size > 1024)) ? coding : '';
    return { encoding, range: null };
  }
  function etagMatches(header, etag) {
    if (!header) return false;
    const strip = (v) => v.trim().replace(/^W\//, '');
    return String(header).split(',').some(v => v.trim() === '*' || strip(v) === strip(etag));
  }

  // Serve verified snapshot bytes (public mode). The filesystem is never
  // consulted after startup, so a post-start swap/tamper/delete/symlink
  // of dist-web cannot change responses; restart to pick up a new build.
  function serveSnapshot(req, res, url) {
    let decoded;
    try { decoded = decodeURIComponent(url.pathname); } catch { return sendError(req, res, 404, 'Not found'); }
    if (decoded.includes('\0') || decoded.includes('\\')) return sendError(req, res, 404, 'Not found');
    if (decoded === '/') decoded = '/index.html';
    const parts = decoded.split('/').filter(Boolean);
    const rel = parts.join('/');
    if (!parts.length || (rel !== 'build-manifest.json' && !staticPathAllowed(rel))) return sendError(req, res, 404, 'Not found'); // §96 verified manifest, snapshot only (dev-source still refuses it)
    const entry = staticSnapshot.get(rel);
    if (!entry) return sendError(req, res, 404, 'Not found');
    const ext = path.extname(rel).toLowerCase();
    const data = entry.data;
    const compressible = ['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.glb', '.hdr'].includes(ext);
    const plan = planStaticResponse(req, compressible, data.length);
    if (!plan) return sendError(req, res, 406, 'Not acceptable', { Vary: 'Accept-Encoding' });
    const encoding = plan.encoding;
    const etag = `W/"${entry.sha256.slice(0, 32)}${encoding ? '-' + encoding : ''}"`;
    const noCache = ext === '.html' || path.basename(rel) === 'sw.js' || rel === 'build-manifest.json'; // §96 manifest must revalidate with the shell it describes
    const headers = { ...securityHeaders(req), 'Content-Type': MIME[ext], 'ETag': etag,
      'Cache-Control': noCache ? 'no-cache' : 'public, max-age=3600, stale-while-revalidate=86400',
      'Accept-Ranges': 'bytes', 'Vary': 'Accept-Encoding' };
    if (etagMatches(req.headers['if-none-match'], etag)) { res.writeHead(304, headers); return res.end(); }
    if (plan.range === 'unsatisfiable') {
      res.writeHead(416, { ...headers, 'Content-Range': `bytes */${data.length}` }); return res.end();
    }
    if (plan.range) {
      const { start, end } = plan.range;
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${data.length}`, 'Content-Length': end - start + 1 });
      return res.end(req.method === 'HEAD' ? undefined : data.subarray(start, end + 1));
    }
    if (encoding) {
      // Snapshot bytes never change: compress once per encoding and
      // reuse for every GET/HEAD instead of recompressing ~1MB of JS
      // (and, for HEAD, compressing just to learn the length).
      if (!entry._compressed) entry._compressed = {};
      if (!entry._compressed[encoding]) {
        entry._compressed[encoding] = encoding === 'br'
          ? zlib.brotliCompressSync(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })
          : zlib.gzipSync(data, { level: 6 });
      }
      const body = entry._compressed[encoding];
      res.writeHead(200, { ...headers, 'Content-Encoding': encoding, 'Content-Length': body.length });
      return res.end(req.method === 'HEAD' ? undefined : body);
    }
    res.writeHead(200, { ...headers, 'Content-Length': data.length });
    return res.end(req.method === 'HEAD' ? undefined : data);
  }

  function handleStatic(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendError(req, res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
    }
    if (!staticReady) return sendError(req, res, 503, 'Public bundle unavailable');
    if (staticSnapshot) return serveSnapshot(req, res, url);
    const filePath = resolveStatic(url.pathname);
    if (!filePath) return sendError(req, res, 404, 'Not found');
    fs.realpath(filePath, (realErr, realPath) => {
      if (realErr) return sendError(req, res, 404, 'Not found');
      const rel = path.relative(realStaticRoot, realPath);
      const relPosix = rel.split(path.sep).join('/');
      const confined = !rel.startsWith('..') && !path.isAbsolute(rel) && staticPathAllowed(relPosix);
      if (!confined) return sendError(req, res, 404, 'Not found');
      fs.stat(realPath, (err, stats) => {
        if (err || !stats.isFile() || stats.nlink > 1) return sendError(req, res, 404, 'Not found'); // §106 hardlink alias realpath is itself: nlink check closes provenance bypass
        const ext = path.extname(realPath).toLowerCase();
        if (!MIME[ext] || ext !== path.extname(url.pathname === '/' ? '/index.html' : url.pathname).toLowerCase()) return sendError(req, res, 404, 'Not found');
        const compressible = ['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.glb', '.hdr'].includes(ext);
        const plan = planStaticResponse(req, compressible, stats.size);
        if (!plan) return sendError(req, res, 406, 'Not acceptable', { Vary: 'Accept-Encoding' });
        const encoding = plan.encoding;
        const etag = `W/"${stats.size}-${Math.floor(stats.mtimeMs)}${encoding ? '-' + encoding : ''}"`;
        const noCache = ext === '.html' || path.basename(realPath) === 'sw.js';
        const headers = {
          ...securityHeaders(req),
          'Content-Type': MIME[ext],
          'ETag': etag,
          'Cache-Control': noCache ? 'no-cache' : 'public, max-age=3600, stale-while-revalidate=86400',
          'Accept-Ranges': 'bytes',
          'Vary': 'Accept-Encoding',
        };
        if (etagMatches(req.headers['if-none-match'], etag)) { res.writeHead(304, headers); return res.end(); }
        // A file deleted/unreadable between stat and read must fail this
        // response only: an unhandled stream 'error' would crash the server.
        const pipeFile = (stream, via) => {
          stream.on('error', () => res.destroy());
          if (via) { via.on('error', () => res.destroy()); stream.pipe(via).pipe(res); }
          else stream.pipe(res);
        };
        if (plan.range === 'unsatisfiable') {
          res.writeHead(416, { ...headers, 'Content-Range': `bytes */${stats.size}` });
          return res.end();
        }
        if (plan.range) {
          const { start, end } = plan.range;
          res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${stats.size}`, 'Content-Length': end - start + 1 });
          if (req.method === 'HEAD') return res.end();
          return pipeFile(fs.createReadStream(realPath, { start, end }));
        }
        if (encoding) {
          res.writeHead(200, { ...headers, 'Content-Encoding': encoding });
          if (req.method === 'HEAD') return res.end();
          const compressor = encoding === 'br'
            ? zlib.createBrotliCompress({ params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })
            : zlib.createGzip({ level: 6 });
          return pipeFile(fs.createReadStream(realPath), compressor);
        }
        res.writeHead(200, { ...headers, 'Content-Length': stats.size });
        if (req.method === 'HEAD') return res.end();
        return pipeFile(fs.createReadStream(realPath));
      });
    });
  }

  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname === '/healthz') {
        if (req.method !== 'GET' && req.method !== 'HEAD') return sendError(req, res, 405, 'Method not allowed');
        return sendJson(req, res, staticReady ? 200 : 503, { ok: staticReady, online: onlineReady() });
      }
      if (url.pathname.startsWith('/api/') || req.method === 'OPTIONS') {
        handleApi(req, res, url).catch(e => {
          log.error('API handler error:', e && e.message);
          if (!res.headersSent) sendError(req, res, 500, 'Internal error');
        });
        return;
      }
      handleStatic(req, res, url);
    } catch (e) {
      log.error('Request error:', e && e.message);
      if (!res.headersSent) sendError(req, res, 400, 'Bad request');
    }
  });
  const maxHttpConnections = Number.isInteger(config.maxHttpConnections) && config.maxHttpConnections >= 16 && config.maxHttpConnections <= 10000
    ? config.maxHttpConnections
    : (Number.isInteger(Number(config.maxHttpConnections)) && Number(config.maxHttpConnections) >= 16 && Number(config.maxHttpConnections) <= 10000 ? Number(config.maxHttpConnections) : 512);
  server.maxConnections = maxHttpConnections; // §66 bound FDs even while online is disabled
  { // §71 per-peer HTTP cap: one source cannot exhaust every slot with
    // partial headers; loopback (health/admin/local tests) is exempt.
    const perIpCap = Math.max(16, Math.floor(maxHttpConnections / 8));
    const httpConnectionsByIp = new Map();
    server.on('connection', socket => {
      const peer = canonicalIp(socket.remoteAddress || '');
      if (!peer || isLoopbackIp(peer)) return;
      // §72 a configured trusted proxy carries every user: capping its
      // peer bucket would cap the whole site (global cap still bounds
      // FDs, per-client limits apply post-header via clientIp).
      if (config.trustedProxies.length && config.trustedProxies.some(rule => ipMatches(peer, rule))) return;
      const key = abuseIpKey(peer); // IPv6 rotates inside its /64
      const n = (httpConnectionsByIp.get(key) || 0) + 1;
      if (n > perIpCap) { socket.destroy(); return; }
      httpConnectionsByIp.set(key, n);
      socket.on('close', () => { const c = (httpConnectionsByIp.get(key) || 1) - 1; if (c <= 0) httpConnectionsByIp.delete(key); else httpConnectionsByIp.set(key, c); });
    });
  }
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  server.maxRequestsPerSocket = 200;

  // ------------------------------------------------------------ WebSocket
  function wsFrame(opcode, payload) {
    const len = payload.length;
    let header;
    if (len < 126) { header = Buffer.alloc(2); header[1] = len; }
    else if (len < 65536) { header = Buffer.alloc(4); header[1] = 126; header.writeUInt16BE(len, 2); }
    else { header = Buffer.alloc(10); header[1] = 127; header.writeBigUInt64BE(BigInt(len), 2); }
    header[0] = 0x80 | opcode;
    return Buffer.concat([header, payload]);
  }
  const MP = require('./server/multiplayer');
  const reconnectGraceMs = config.reconnectGraceMs ?? MP.RECONNECT_GRACE_MS;
  const respawnMs = config.respawnMs ?? MP.RESPAWN_MS;
  const waveDelayMs = config.waveDelayMs ?? 1500;
  const MAX_WS_BUFFERED = 256 * 1024;

  function sendWS(client, data, { droppable = false } = {}) {
    if (!client || client.closed || client.socket.destroyed || !client.socket.writable) return false;
    // Slow-client protection: never buffer unboundedly for one socket.
    // Droppable snapshots are skipped; critical traffic closes the socket
    // (the player slot survives for reconnect within the grace window).
    if (client.socket.writableLength > MAX_WS_BUFFERED) {
      if (droppable) return false;
      // Defer cleanup: synchronous close inside a broadcast re-entered
      // disconnect/host-migration and delivered stale snapshots after
      // newer ones. The slot survives for reconnect either way.
      if (!client.pendingClose) {
        client.pendingClose = true;
        setImmediate(() => closeWS(client, 1013));
      }
      return false;
    }
    client.socket.write(wsFrame(1, Buffer.from(JSON.stringify(data))));
    return true;
  }
  function closeWS(client, code = 1000) {
    if (client.closed) return;
    client.closed = true;
    try {
      const payload = Buffer.alloc(2);
      payload.writeUInt16BE(code, 0);
      client.socket.write(wsFrame(8, payload));
    } catch { /* socket already gone */ }
    client.socket.end();
    disconnectFromRoom(client); clearInterval(client.heartbeat);
    wsClients.delete(client); // §101 closed clients must not hold global/per-IP capacity until FIN
    const t=setTimeout(()=>{try{client.socket.destroy();}catch{} cleanupClient(client);},2000); if(t.unref)t.unref();
    client.socket.once('close',()=>{clearTimeout(t);cleanupClient(client);});
  }
  function publicPlayer(p, room) {
    return {
      id: p.id, name: p.name, hero: p.hero, isHost: room && p.id === room.hostId,
      ready: p.ready, connected: p.connected, alive: p.alive,
      hp: p.hp, maxHp: p.maxHp, pos: p.pos, yaw: p.yaw,
    };
  }
  function roomSnapshot(room) {
    room.revision = (room.revision || 0) + 1;
    return {
      revision: room.revision,
      code: room.code, mode: room.mode, level: room.level, hostId: room.hostId,
      state: room.state, visibility: room.visibility, score: roomScore(room), wave: room.waveIndex + 1,
      players: [...room.players.values()].map(p => publicPlayer(p, room)),
    };
  }
  function gameSnapshot(room, player) {
    return {
      room: roomSnapshot(room), playerId: player.id, lastSeq: player.lastSeq,
      waveIndex: room.waveIndex, waveState: room.waveState, kills: room.kills,
      score: roomScore(room), wave: room.waveIndex + 1, revives: room.revives || 0,
      blessingChoices: room.blessingChoices || null,
      blessingWave: room.waveState === 'blessing' ? room.waveIndex + 1 : null,
      extractAvailable: room.waveState === 'blessing' && (room.waveIndex + 1) % 5 === 0,
      extractBonus: 1500 + (room.waveIndex + 1) * 250,
      blessingMsLeft: room.waveState === 'blessing' && room.blessingDeadlineAt ? Math.max(0, room.blessingDeadlineAt - now()) : null,
      enemies: (room.enemies || []).map(e => MP.publicEnemy(e)),
      boss: room.boss ? { id: 'boss', kind: room.boss.kind, x: +room.boss.x.toFixed(2), z: +room.boss.z.toFixed(2), hp: room.boss.hp, maxHp: room.boss.maxHp, alive: room.boss.alive } : null,
    };
  }
  function broadcast(room, data, except = null, opts = {}) {
    for (const p of [...room.players.values()]) {
      if (p.connected && p.client && p.client !== except && room.players.get(p.id) === p) sendWS(p.client, data, opts);
    }
  }
  // Pairwise block/mute keys: HMAC(secret, recipientSession, targetSession).
  // The same target has a different key for every recipient, so a key
  // stored on one device cannot be correlated with the same warrior on
  // another device or reversed to a session id; it is stable only for
  // that pair of guest sessions (see docs/MODERATION-ADMIN.md bounds).
  function peerBlockKey(recipientSessionId, targetSessionId) {
    if (!config.secretOk || !recipientSessionId || !targetSessionId ||
        recipientSessionId === targetSessionId) return null;
    return crypto.createHmac('sha256', config.secret)
      .update(`elah-peer-block-v1\0${recipientSessionId}\0${targetSessionId}`)
      .digest('base64url');
  }
  function sendPeerBlockKeys(client, room) {
    if (!client || !room) return;
    const keys = {};
    for (const other of room.players.values()) {
      if (other.sessionId === client.sessionId) continue;
      const key = peerBlockKey(client.sessionId, other.sessionId);
      if (key) keys[other.id] = key;
    }
    sendWS(client, { type: 'peer_block_keys', keys });
  }
  // Tell every existing member their pairwise key for a (re)joined
  // player, individually: keys differ per recipient, so this can never
  // be one broadcast payload. Sent before player_joined/reconnected so
  // a blocked warrior's first chat is already filtered.
  function notifyPeerBlockKey(room, subject) {
    for (const other of room.players.values()) {
      if (other.id === subject.id || !other.connected || !other.client) continue;
      const key = peerBlockKey(other.sessionId, subject.sessionId);
      if (key) sendWS(other.client, { type: 'peer_block_keys', keys: { [subject.id]: key } });
    }
  }
  function projectileImpactMessage(proj, reason, pos, targetId) {
    return {
      type: 'projectile_impact', projectileId: proj.id, seq: proj.seq,
      ownerId: proj.ownerId, kind: proj.kind, reason,
      pos: pos.map(v => +v.toFixed(3)),
      ...(targetId ? { targetId } : {}),
    };
  }
  // Exactly-one terminal event per accepted projectile: anything still
  // flying when the match ends is cancelled with an impact event so
  // client visuals reconcile instead of flying on into the next state.
  function flushProjectiles(room, reason = 'cancelled') {
    if (!room.projectiles || !room.projectiles.length) return;
    const flying = room.projectiles;
    room.projectiles = [];
    for (const proj of flying) {
      if (proj.terminal) continue;
      proj.terminal = true;
      broadcast(room, projectileImpactMessage(proj, reason, proj.pos));
    }
  }
  function clearRoomTimer(room) {
    if (room.timer) { clearTimeout(room.timer); room.timer = null; }
  }
  function migrateHost(room) {
    if (room.players.has(room.hostId) && room.players.get(room.hostId).connected) return false;
    const next = [...room.players.values()].find(p => p.connected) || room.players.values().next().value;
    if (!next || next.id === room.hostId) return false;
    room.hostId = next.id;
    broadcast(room, { type: 'host_changed', hostId: room.hostId, room: roomSnapshot(room) });
    return true;
  }
  function maybeAdvanceBlessing(room) {
    if (room.mode !== 'coop-endless' || room.state !== 'playing' || room.waveState !== 'blessing') return;
    const standing = [...room.players.values()].filter(p => p.connected && p.alive);
    const waiting = standing.filter(p => !(room.blessingPicked && room.blessingPicked.has(p.id)));
    if (!standing.length || waiting.length || !room.players.size) return;
    // Extraction (champion waves) needs every standing warrior to vote
    // extract; a single blessing vote means the host stands and fights.
    if (standing.length && room.extractVotes && standing.every(p => room.extractVotes.has(p.id))) {
      room.extracted = true;
      finishCoop(room, true, { extracted: true });
      return;
    }
    scheduleWave(room, room.waveIndex + 1, config.nextWaveDelayMs ?? 1200);
  }
  // A blocked player who sends nothing must not keep a room slot:
  // sweep after admin block commits, and recheck before start_game.
  function ejectBlockedPlayers(roomOnly = null) {
    let ejected = 0;
    for (const room of roomOnly ? [roomOnly] : [...rooms.values()]) {
      for (const player of [...room.players.values()]) {
        if (!moderation.isBlocked({ name: player.name, sessionId: player.sessionId }, now())) continue;
        const client = player.client;
        removePlayer(room, player, 'blocked');
        if (client) { client.roomCode = null; closeWS(client, 1008); }
        ejected++;
      }
    }
    return ejected;
  }
  function removePlayer(room, player, reason = 'left') {
    { const t = now(); room.recentDeparted = (room.recentDeparted || []).filter(d => t - d.leftAt < 10 * 60_000 && d.id !== player.id && d.sessionId !== player.sessionId); /* §103 one roster slot per session: join/leave churn cannot evict a victim */
      room.recentDeparted.push({ id: player.id, name: player.name, sessionId: player.sessionId, leftAt: t });
      if (room.recentDeparted.length > 32) room.recentDeparted.splice(0, room.recentDeparted.length - 32); } /* §102 bounded recent-departed roster for report-after-leave */
    if (player.disconnectTimer) { clearTimeout(player.disconnectTimer); player.disconnectTimer = null; }
    if (player.respawnTimer) { clearTimeout(player.respawnTimer); player.respawnTimer = null; }
    room.players.delete(player.id);
    for (const other of room.players.values()) {
      if (other.connected && other.client) sendWS(other.client, { type: 'peer_block_keys', keys: {}, removed: [player.id] });
    }
    if (room.players.size === 0) {
      clearRoomTimer(room);
      room.generation += 1;
      rooms.delete(room.code);
      return;
    }
    const wasHost = room.hostId === player.id;
    if (wasHost) {
      const next = [...room.players.values()].find(p => p.connected) || room.players.values().next().value;
      room.hostId = next.id;
    }
    broadcast(room, { type: 'player_left', playerId: player.id, reason, room: roomSnapshot(room) });
    if (wasHost) broadcast(room, { type: 'host_changed', hostId: room.hostId, room: roomSnapshot(room) });
    // Co-op defeat can become true when the last living player leaves.
    if ((room.mode === 'coop' || room.mode === 'coop-endless') && room.state === 'playing' &&
        [...room.players.values()].every(p => !p.alive)) finishCoop(room, false);
    // PvP forfeit: leaving/timing out mid-duel ends it for the remaining player.
    if (room.mode === 'pvp' && room.state === 'playing') {
      const winner = [...room.players.values()].find(p => p.connected) || null;
      room.state = 'finished'; room.finishedAt = now(); room.lastActivityAt = room.finishedAt; room.generation += 1; clearRoomTimer(room);
      flushProjectiles(room);
      broadcast(room, { type: 'pvp_victory', winnerId: winner ? winner.id : null, loserId: player.id, reason: 'forfeit' });
    }
    maybeAdvanceBlessing(room);
  }
  function leaveRoom(client, notify = true) {
    if (!client.roomCode) return;
    const room = rooms.get(client.roomCode);
    client.roomCode = null;
    if (!room) return;
    const player = room.players.get(client.playerId);
    if (player && player.client === client) removePlayer(room, player, 'left');
    void notify;
  }
  function disconnectFromRoom(client) {
    if (!client.roomCode) return;
    const room = rooms.get(client.roomCode);
    client.roomCode = null;
    if (!room) return;
    const player = room.players.get(client.playerId);
    if (!player || player.client !== client) return;
    // Slot, HP, position, cooldowns and sequence survive for the grace
    // window so the same guest session can resume with a snapshot.
    player.connected = false;
    player.client = null;
    player.disconnectedAt = now();
    broadcast(room, { type: 'player_disconnected', playerId: player.id, graceMs: reconnectGraceMs, room: roomSnapshot(room) });
    migrateHost(room);
    maybeAdvanceBlessing(room);
    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    player.disconnectTimer = setTimeout(() => {
      player.disconnectTimer = null;
      if (!player.connected && rooms.get(room.code) === room && room.players.get(player.id) === player) {
        removePlayer(room, player, 'timeout');
      }
    }, reconnectGraceMs);
    player.disconnectTimer.unref();
  }
  function cleanupClient(client) {
    if (client.cleaned) return;
    client.cleaned = true;
    clearInterval(client.heartbeat);
    disconnectFromRoom(client);
    wsClients.delete(client);
  }
  function makeRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      const bytes = crypto.randomBytes(8);
      for (const b of bytes) code += chars[b % chars.length];
      if (!rooms.has(code)) return code;
    }
    return null;
  }
  function findSessionPlayer(sessionId) {
    for (const room of rooms.values()) {
      for (const p of room.players.values()) if (p.sessionId === sessionId) return { room, player: p };
    }
    return null;
  }
  function newPlayer(client, name, hero, ready, seqBaseline = -1) {
    return {
      id: client.playerId, sessionId: client.sessionId, ip: client.ip || '', name, hero, ready,
      client, connected: true, alive: true, hp: MP.PLAYER_MAX_HP, maxHp: MP.PLAYER_MAX_HP,
      pos: null, yaw: Math.PI, anim: 'Idle_Loop', posAt: 0, spawnIndex: 0,
      // Fresh slot only: baseline to the client's last-used seq so a
      // persisted high seq from an earlier room is not gap-rejected
      // forever. Resume never re-baselines (see join_room), so replay
      // protection on a resumed slot is unchanged.
      cooldowns: {}, lastSeq: seqBaseline, disconnectTimer: null, respawnTimer: null,
      lastChat: '', lastChatAt: 0,
    };
  }
  function scheduleWave(room, waveIndex, delayMs) {
    clearRoomTimer(room);
    const generation = room.generation;
    room.timer = setTimeout(() => {
      room.timer = null;
      if (rooms.get(room.code) === room && room.state === 'playing' && room.generation === generation) {
        spawnWave(room, waveIndex);
      }
    }, delayMs);
    room.timer.unref();
  }
  function roomScore(room) {
    if (room.mode !== 'coop-endless') return 0;
    if (Number.isFinite(room.finalScore)) return room.finalScore;
    const seconds = room.startedAt ? Math.max(0, Math.floor((now() - room.startedAt) / 1000)) : 0;
    const base = MP.endlessScore({ kills: room.kills, wave: Math.max(1, room.waveIndex + 1), seconds, revives: room.revives || 0 });
    return base + (room.extracted ? 1500 + (room.waveIndex + 1) * 250 : 0);
  }
  function endlessWaveCleared(room) {
    room.waveState = 'blessing';
    room.blessingChoices = MP.endlessBlessingChoices(room.code, room.waveIndex + 1);
    room.blessingPicked = new Set();
    room.extractVotes = new Set();
    const blessingMs = config.blessingMs ?? 20000;
    room.blessingDeadlineAt = now() + blessingMs;
    broadcast(room, { type: 'wave_cleared', waveIndex: room.waveIndex, score: roomScore(room) });
    broadcast(room, {
      type: 'blessing_choices', wave: room.waveIndex + 1, choices: room.blessingChoices, score: roomScore(room),
      extractAvailable: (room.waveIndex + 1) % 5 === 0, extractBonus: 1500 + (room.waveIndex + 1) * 250,
      blessingMs,
    });
    // Never soft-lock on a player who does not choose: advance after the
    // blessing window (tests shorten it via config.blessingMs).
    scheduleWave(room, room.waveIndex + 1, blessingMs);
  }
  function spawnWave(room, waveIndex) {
    if (room.state !== 'playing' || room.waveState === 'active' || room.waveState === 'boss') return;
    if (room.mode === 'coop-endless') {
      const plan = MP.endlessWave(room.code, waveIndex + 1, room.players.size);
      room.waveIndex = waveIndex;
      room.blessingChoices = null; room.blessingPicked = null; room.extractVotes = null; room.blessingDeadlineAt = null;
      room.enemies = plan.list.map((def, idx) => { const e = MP.makeEnemy(waveIndex, idx, def); e.maxHp = e.hp = Math.round(e.hp * plan.hpScale); return e; });
      if (plan.boss) {
        const hp = Math.round(MP.BOSS.hp * plan.hpScale);
        room.boss = { id: 'boss', kind: MP.BOSS.kind, x: MP.BOSS.x, z: MP.BOSS.z, hp, maxHp: hp, alive: true, atkReadyAt: 0, targetId: null };
        room.waveState = 'boss';
        broadcast(room, { type: 'server_wave_spawn', waveIndex, name: plan.name, enemies: room.enemies.map(e => MP.publicEnemy(e)), score: roomScore(room) });
        broadcast(room, { type: 'server_boss_spawn', boss: gameSnapshot(room, room.players.values().next().value).boss });
      } else {
        room.boss = null; room.waveState = 'active';
        broadcast(room, { type: 'server_wave_spawn', waveIndex, name: plan.name, enemies: room.enemies.map(e => MP.publicEnemy(e)), score: roomScore(room) });
      }
      return;
    }
    const waves = MP.COOP_WAVES[room.level];
    if (!waves) return;
    if (waveIndex >= waves.length) {
      room.waveState = 'boss';
      room.boss = { id: 'boss', kind: MP.BOSS.kind, x: MP.BOSS.x, z: MP.BOSS.z, hp: MP.BOSS.hp, maxHp: MP.BOSS.hp, alive: true, atkReadyAt: 0, targetId: null };
      broadcast(room, { type: 'server_boss_spawn', boss: gameSnapshot(room, room.players.values().next().value).boss });
      return;
    }
    const w = waves[waveIndex];
    room.waveIndex = waveIndex;
    room.waveState = 'active';
    room.enemies = w.list.map((def, idx) => MP.makeEnemy(waveIndex, idx, def));
    broadcast(room, { type: 'server_wave_spawn', waveIndex, name: w.name, enemies: room.enemies.map(e => MP.publicEnemy(e)) });
  }
  function finishCoop(room, victory, opts = {}) {
    if (room.state !== 'playing') return;
    if (opts.extracted) room.extracted = true;
    room.finalScore = roomScore(room);
    flushProjectiles(room);
    room.state = 'finished'; room.finishedAt = now(); room.lastActivityAt = room.finishedAt;
    room.waveState = victory ? 'won' : 'lost';
    room.generation += 1;
    clearRoomTimer(room);
    broadcast(room, { type: victory ? 'coop_victory' : 'coop_defeat', kills: room.kills, score: roomScore(room), wave: room.waveIndex + 1, revives: room.revives || 0, extracted: !!room.extracted });
  }
  function damageEnemy(room, enemy, dmg, attackerId) {
    if (!enemy.alive || room.state !== 'playing') return;
    enemy.hp = Math.max(0, enemy.hp - dmg);
    const isBoss = enemy === room.boss;
    if (enemy.hp > 0) {
      broadcast(room, isBoss
        ? { type: 'boss_damaged', hp: enemy.hp, maxHp: enemy.maxHp, dmg, attackerId }
        : { type: 'enemy_damaged', enemyId: enemy.id, hp: enemy.hp, maxHp: enemy.maxHp, dmg, attackerId });
      return;
    }
    enemy.alive = false;
    room.kills += 1;
    if (isBoss && room.mode !== 'coop-endless') { finishCoop(room, true); return; }
    broadcast(room, { type: 'enemy_died', enemyId: enemy.id, killerId: attackerId, kills: room.kills, score: roomScore(room) });
    const addsClear = room.enemies.every(e => !e.alive);
    const bossClear = !room.boss || !room.boss.alive;
    if (room.mode === 'coop-endless' && addsClear && bossClear && (room.waveState === 'active' || room.waveState === 'boss')) {
      endlessWaveCleared(room);
    } else if (addsClear && room.waveState === 'active') {
      room.waveState = 'cleared';
      broadcast(room, { type: 'wave_cleared', waveIndex: room.waveIndex });
      scheduleWave(room, room.waveIndex + 1, config.nextWaveDelayMs ?? 3200);
    }
  }
  function damagePlayerServer(room, player, dmg, sourceId, atkType = 'enemy') {
    if (!player.alive || room.state !== 'playing') return;
    player.hp = Math.max(0, player.hp - Math.round(dmg));
    if (player.hp > 0) {
      broadcast(room, { type: 'player_damaged', playerId: player.id, hp: player.hp, maxHp: player.maxHp, dmg: Math.round(dmg), sourceId, atkType, alive: true });
      return;
    }
    player.alive = false;
    broadcast(room, { type: 'player_damaged', playerId: player.id, hp: 0, maxHp: player.maxHp, dmg: Math.round(dmg), sourceId, atkType, alive: false });
    broadcast(room, { type: 'player_died', playerId: player.id, sourceId });
    if (room.mode === 'pvp') {
      room.state = 'finished'; room.finishedAt = now(); room.lastActivityAt = room.finishedAt;
      room.generation += 1;
      clearRoomTimer(room);
      flushProjectiles(room);
      broadcast(room, { type: 'pvp_victory', winnerId: sourceId, loserId: player.id });
      return;
    }
    if ([...room.players.values()].every(p => !p.alive)) { finishCoop(room, false); return; }
    if (player.respawnTimer) clearTimeout(player.respawnTimer);
    player.respawnTimer = setTimeout(() => {
      player.respawnTimer = null;
      if (rooms.get(room.code) !== room || room.state !== 'playing' || room.players.get(player.id) !== player || player.alive) return;
      player.alive = true;
      player.hp = MP.RESPAWN_HP;
      player.pos = MP.spawnSlot(room.mode, player.spawnIndex);
      player.posAt = now();
      player.moveBudget = MP.MOVE_SLACK; player.budgetAt = now(); // §63
      broadcast(room, { type: 'player_respawned', playerId: player.id, hp: player.hp, maxHp: player.maxHp, pos: player.pos });
      if (player.connected && player.client) sendWS(player.client, { type: 'correction', pos: player.pos, yaw: player.yaw, hp: player.hp, reason: 'respawn' });
    }, respawnMs);
    player.respawnTimer.unref();
  }
  // Server simulation tick: enemy/boss movement + attacks, 10 Hz snapshots.
  let lastRoomSweep = 0;
  const simTimer = setInterval(() => {
    if (!onlineReady()) { for (const client of [...wsClients]) closeWS(client, 1013); return; }
    const t = now();
    // Lobby/finished rooms must not hold global capacity forever.
    if (t - lastRoomSweep >= 30000) {
      lastRoomSweep = t;
      for (const room of [...rooms.values()]) {
        const idleMs = t - (room.lastActivityAt || room.createdAt || t);
        const ttl = room.state === 'finished' ? (config.finishedRoomTtlMs ?? 600000)
          : room.state === 'lobby' ? (config.lobbyRoomTtlMs ?? 1800000)
          : (config.playingRoomIdleTtlMs ?? 1800000); // §68 idle playing rooms cannot squat capacity; active play sends state/intents
        // §66 keepalive messages cannot squat lobby capacity forever:
        // a lobby also has an absolute lifetime from creation.
        const lobbyAgeMs = room.state === 'lobby' ? t - (room.createdAt || t) : 0;
        const lobbyMaxMs = config.lobbyRoomMaxMs ?? 7200000;
        // §70 absolute caps: keepalives cannot squat finished/playing rooms.
        const finishedAgeMs = room.state === 'finished' ? t - (room.finishedAt || room.lastActivityAt || room.createdAt || t) : 0;
        const playingAgeMs = room.state === 'playing' ? t - (room.startedAt || room.createdAt || t) : 0;
        if (idleMs > ttl || lobbyAgeMs > lobbyMaxMs
          || finishedAgeMs > (config.finishedRoomMaxMs ?? 1800000)
          || playingAgeMs > (config.playingRoomMaxMs ?? 14400000)) {
          for (const player of [...room.players.values()]) {
            const c = player.client;
            removePlayer(room, player, 'expired');
            if (c) { c.roomCode = null; sendWS(c, { type: 'error', message: 'Room expired' }); }
          }
          if (rooms.get(room.code) === room) { clearRoomTimer(room); rooms.delete(room.code); }
        }
      }
    }
    for (const room of rooms.values()) {
      if (room.state !== 'playing') continue;
      // Authoritative projectiles (all modes): gravity-stepped swept
      // collision against terrain-height actor spheres, Elah boulder
      // cover and the terrain itself, truncated at range (see
      // MP.stepProjectile). Every accepted projectile ends in exactly
      // one projectile_impact broadcast.
      if (room.projectiles && room.projectiles.length) {
        const remaining = [];
        for (const proj of room.projectiles) {
          if (proj.terminal) continue;
          const dt = Math.min(0.5, Math.max(0, (t - proj.lastAt) / 1000));
          proj.lastAt = t;
          let targets;
          if (room.mode === 'pvp') {
            targets = [...room.players.values()]
              .filter(target => target.id !== proj.ownerId && target.alive && target.pos)
              .map(target => ({ id: target.id, ref: target, spheres: MP.playerSpheres(target) }));
          } else {
            targets = [
              ...(room.enemies || []).filter(e => e.alive)
                .map(e => ({ id: e.id, ref: e, spheres: MP.actorSpheres(e, false) })),
              ...(room.boss && room.boss.alive
                ? [{ id: 'boss', ref: room.boss, spheres: MP.actorSpheres(room.boss, true) }] : []),
            ];
          }
          const impact = MP.stepProjectile(proj, dt, targets);
          if (!impact && t <= proj.expiresAt) { remaining.push(proj); continue; }
          proj.terminal = true;
          const reason = impact ? impact.reason : 'expired';
          const targetId = impact && impact.target ? impact.target.id : null;
          broadcast(room, projectileImpactMessage(proj, reason, proj.pos, targetId));
          if (impact && impact.target && room.state === 'playing') {
            if (room.mode === 'pvp') {
              damagePlayerServer(room, impact.target.ref, MP.ATTACKS[proj.kind].dmg * MP.PVP_DAMAGE_SCALE, proj.ownerId, proj.kind);
            } else {
              damageEnemy(room, impact.target.ref, Math.round(MP.ATTACKS[proj.kind].dmg * (proj.dmgMul || 1)), proj.ownerId);
            }
          }
          // Damage may have finished the match and flushed the rest;
          // the loop then only sees terminal projectiles.
          if (room.state !== 'playing') break;
        }
        if (room.state === 'playing') room.projectiles = remaining;
      }
      if (room.mode !== 'coop' && room.mode !== 'coop-endless') continue;
      const dtMs = room.lastTickAt ? t - room.lastTickAt : 100;
      room.lastTickAt = t;
      const events = MP.tickEnemies(room, t, dtMs);
      for (const ev of events) {
        const target = room.players.get(ev.targetId);
        if (target) damagePlayerServer(room, target, ev.dmg, ev.enemyId, 'enemy');
        if (room.state !== 'playing') break;
      }
      if (room.state === 'playing' && ((room.enemies && room.enemies.some(e => e.alive)) || (room.boss && room.boss.alive))) {
        broadcast(room, {
          type: 'enemy_state',
          enemies: (room.enemies || []).map(e => MP.publicEnemy(e)),
          boss: room.boss ? { id: 'boss', kind: room.boss.kind, x: +room.boss.x.toFixed(2), z: +room.boss.z.toFixed(2), hp: room.boss.hp, maxHp: room.boss.maxHp, alive: room.boss.alive } : null,
        }, null, { droppable: true });
      }
    }
  }, 100);
  simTimer.unref();


  // Ordinary refusals (capacity, sanction, cooldown, state races) are
  // not protocol abuse and must not earn disconnect strikes (§68).
  function wsRefuse(client, message) { sendWS(client, { type: 'error', message }); }
  function wsError(client, message) {
    const t = now();
    client.strikeAt = (client.strikeAt || []).filter(at => t - at < 5 * 60_000);
    client.strikeAt.push(t);
    client.strikes = client.strikeAt.length;
    sendWS(client, { type: 'error', message });
    if (client.strikes >= 5) closeWS(client, 1008);
  }

  function handleWsMessage(client, msg) {
    if (client.closed) return;
    if (now() >= client.sessionExp) return closeWS(client, 1008); // §69 expiry enforced per message, not only heartbeat
    if (!onlineReady()) return closeWS(client, 1013);
    if (!isPlainObject(msg) || typeof msg.type !== 'string') return wsError(client, 'Invalid message');
    const ip = client.ip;
    const limited = (key, limit, windowMs) => !limiter.hit(`ws:${key}:${abuseIpKey(ip)}:${client.playerId}`, limit, windowMs).ok;
    // Aggregate per-IP bucket: per-player keys rotate on reconnect (new
    // playerId), so chat/report also share one IP-wide ceiling. Checked
    // after the per-player bucket, so one player already over their own
    // limit does not keep eating the shared (possibly NAT) quota.
    const ipLimited = (key, limit, windowMs) => !limiter.hit(`ws:${key}-ip:${abuseIpKey(ip)}`, limit, windowMs).ok;
    if (limited('all', 600, 10_000)) return closeWS(client, 1008);
    // §70 only lobby-progress/gameplay intents count as room activity;
    // list_rooms/chat/report/invalid keepalives cannot extend a room.
    if (client.roomCode && rooms.has(client.roomCode)
      && ['update_lobby','start_game','state','attack','shoot_projectile','spirit','hit_enemy','hit_boss','hit_player','choose_blessing','revive_player'].includes(msg.type)) {
      rooms.get(client.roomCode).lastActivityAt = now();
    }

    if (msg.type === 'list_rooms') {
      if (!hasOnlyKeys(msg, ['type']) || limited('list', 30, 60_000)) return wsError(client, 'Invalid message');
      const eligible = [...rooms.values()]
        .filter(r => r.visibility === 'public' && r.state === 'lobby' && r.players.size < (r.mode === 'pvp' ? 2 : 4) && r.players.get(r.hostId)?.connected);
      // §77 round-robin by host source: first-50 insertion order let a small
      // flood of junk lobbies hide every later legitimate room.
      const byHost = new Map();
      for (const r of eligible) { const k = abuseIpKey(r.players.get(r.hostId)?.ip || ''); if (!byHost.has(k)) byHost.set(k, []); byHost.get(k).push(r); }
      const fair = [];
      for (let round = 0; fair.length < 50; round++) {
        let added = false;
        for (const group of byHost.values()) if (group[round]) { fair.push(group[round]); added = true; if (fair.length >= 50) break; }
        if (!added) break;
      }
      const list = fair
        .map(r => ({ code: r.code, mode: r.mode, level: r.level, playersCount: r.players.size, maxPlayers: r.mode === 'pvp' ? 2 : 4 }));
      return sendWS(client, { type: 'room_list', rooms: list });
    }
    // Fresh-slot seq baseline: the client's last-used seq, so a new
    // slot starts where the client is instead of gap-rejecting every
    // intent from a persisted high seq. Only ever applied to a brand
    // new player slot; resume keeps the slot's own lastSeq.
    const seqBaseline = msg.seq === undefined ? -1
      : (Number.isInteger(msg.seq) && msg.seq >= 0 && msg.seq <= 1_900_000_000 ? msg.seq : null);
    if (msg.type === 'create_room') {
      if (!hasOnlyKeys(msg, ['type', 'name', 'mode', 'level', 'hero', 'visibility', 'seq']) || limited('room', 10, 60_000)) return wsError(client, 'Invalid room request');
      if (seqBaseline === null) return wsError(client, 'Invalid room request');
      const name = cleanDisplayName(msg.name);
      const mode = MODES.has(msg.mode) ? msg.mode : null;
      const level = intIn(msg.level === undefined ? 1 : msg.level, 1, 12);
      const hero = MP_HEROES.has(msg.hero) ? msg.hero : null;
      const visibility = msg.visibility === undefined ? 'private' : msg.visibility;
      if (!name || !mode || level === null || !hero || !['public', 'private'].includes(visibility)) return wsError(client, 'Invalid room request');
      if (moderation.isBlocked({ name, sessionId: client.sessionId }, now())) return wsError(client, 'This warrior cannot join online rooms');
      if (mode === 'pvp' && level !== 1) return wsError(client, 'PvP currently runs in the Valley of Elah (Level 1)'); // §70 advertised level must be played level
      if (mode === 'coop' && !MP.COOP_SUPPORTED_LEVELS.has(level)) return wsError(client, 'Co-op currently supports David (Level 1) only');
      if (mode === 'coop-endless' && visibility !== 'private') return wsError(client, 'Co-op Last Stand is invite-only while online is in dev');
      if (mode === 'coop-endless' && level !== 1) return wsError(client, 'Co-op Last Stand runs in the Valley of Elah (Level 1)');
      const existing = findSessionPlayer(client.sessionId);
      if (existing && existing.player.connected) return wsError(client, 'Already in a room');
      // §77 the caller's own disconnected sole-player room is removed by
      // creation, so it must not count against either capacity cap.
      const ownGhost = existing && existing.room.players.size === 1 ? existing.room : null;
      if (rooms.size - (ownGhost ? 1 : 0) >= (config.maxRooms ?? MAX_ROOMS)) return wsRefuse(client, 'Room capacity reached');
      if ([...rooms.values()].filter(r => r !== ownGhost && [...r.players.values()].some(pl => pl.ip && abuseIpKey(pl.ip) === abuseIpKey(ip))).length >= (config.maxRoomsPerIp ?? 10)) return wsRefuse(client, 'Room capacity reached');
      if (ipLimited('room-create', 20, 60_000)) return wsRefuse(client, 'Room rate limit — please try again later'); /* §104/§108 shared NAT bucket charged only for an otherwise-valid create; refusal is not this client's abuse: no strike */
      const code = makeRoomCode();
      if (!code) return wsError(client, 'Could not create room');
      if (existing) removePlayer(existing.room, existing.player, 'left');
      leaveRoom(client);
      const room = {
        code, mode, level, visibility, hostId: client.playerId, state: 'lobby',
        players: new Map(), kills: 0, waveIndex: -1, waveState: 'waiting',
        enemies: [], boss: null, timer: null, generation: 0, lastTickAt: 0, reports: [], recentDeparted: [], /* §102 chat-and-leave must remain reportable */
        revives: 0, startedAt: 0, createdAt: now(), lastActivityAt: now(), blessingChoices: null, blessingPicked: null, extractVotes: null, extracted: false, blessingDeadlineAt: null, revision: 0, projectiles: [],
      };
      const player = newPlayer(client, name, hero, true, seqBaseline);
      room.players.set(client.playerId, player);
      rooms.set(code, room);
      client.roomCode = code;
      sendPeerBlockKeys(client, room);
      return sendWS(client, { type: 'room_joined', playerId: client.playerId, lastSeq: player.lastSeq, room: roomSnapshot(room) });
    }
    if (msg.type === 'join_room' || msg.type === 'resume_room') {
      if (!hasOnlyKeys(msg, ['type', 'code', 'name', 'hero', 'seq']) || limited('room', 20, 60_000)) return wsError(client, 'Invalid join request');
      if (seqBaseline === null) return wsError(client, 'Invalid join request');
      const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
      const name = cleanDisplayName(msg.name);
      const hero = MP_HEROES.has(msg.hero) ? msg.hero : null;
      if (!/^[A-Z2-9]{8}$/.test(code) || !name || !hero) return wsError(client, 'Invalid join request');
      if (moderation.isBlocked({ name, sessionId: client.sessionId }, now())) return wsError(client, 'This warrior cannot join online rooms');
      const room = rooms.get(code);
      if (!room) return wsError(client, 'Room not found');
      // Reconnect/resume: the same guest session rebinds to its slot,
      // even mid-match, and receives a full authoritative snapshot.
      const existing = [...room.players.values()].find(p => p.sessionId === client.sessionId);
      if (existing && moderation.isBlocked({ name: existing.name, sessionId: client.sessionId }, now())) return wsError(client, 'This warrior cannot join online rooms');
      if (existing) {
        if (existing.connected && existing.client !== client) return wsError(client, 'Already connected to this room');
        if (existing.connected && existing.client === client && client.roomCode === code) {
          sendPeerBlockKeys(client, room);
          sendWS(client, { type: 'room_resumed', playerId: existing.id, lastSeq: existing.lastSeq, snapshot: gameSnapshot(room, existing), room: roomSnapshot(room) });
          return;
        }
        leaveRoom(client);
        if (existing.disconnectTimer) { clearTimeout(existing.disconnectTimer); existing.disconnectTimer = null; }
        existing.connected = true;
        existing.client = client;
        existing.ip = client.ip; // §89 resumed slot counts against its current IP, not a stale one
        if (room.state === 'lobby') existing.ready = false; // resume must re-ready
        client.playerId = existing.id;
        client.roomCode = code;
        migrateHost(room);
        // Resume: lastSeq is the slot's own, never the client's
        // baseline — replayed intents stay duplicates.
        sendPeerBlockKeys(client, room);
        notifyPeerBlockKey(room, existing);
        sendWS(client, { type: 'room_resumed', playerId: existing.id, lastSeq: existing.lastSeq, snapshot: gameSnapshot(room, existing), room: roomSnapshot(room) });
        return broadcast(room, { type: 'player_reconnected', playerId: existing.id, room: roomSnapshot(room) }, client);
      }
      const elsewhere = findSessionPlayer(client.sessionId);
      if (elsewhere && elsewhere.player.connected) return wsError(client, 'Already in a room');
      if (room.state !== 'lobby') return wsRefuse(client, 'Match already started');
      if (room.players.size >= (room.mode === 'pvp' ? 2 : 4)) return wsRefuse(client, 'Room is full');
      // §77 duplicate display names make chat impersonation indistinguishable
      // (identity key also catches confusable spellings). Resume exempt above.
      if ([...room.players.values()].some(p => identityNameKey(p.name) === identityNameKey(name))) return wsError(client, 'That name is already in this room — choose another');
      if (ipLimited('room-join', 40, 60_000)) return wsRefuse(client, 'Join rate limit — please try again later'); /* §104/§108 shared bucket charged only for an otherwise-valid join; no strike */
      if (elsewhere) removePlayer(elsewhere.room, elsewhere.player, 'left');
      leaveRoom(client);
      const player = newPlayer(client, name, hero, false, seqBaseline);
      room.players.set(client.playerId, player);
      client.roomCode = code;
      migrateHost(room); // ghost host must not wedge a joined lobby
      sendPeerBlockKeys(client, room);
      notifyPeerBlockKey(room, player);
      sendWS(client, { type: 'room_joined', playerId: client.playerId, lastSeq: player.lastSeq, room: roomSnapshot(room) });
      return broadcast(room, {
        type: 'player_joined',
        player: { id: client.playerId, name, hero },
        room: roomSnapshot(room),
      }, client);
    }
    if (msg.type === 'leave_room') {
      if (!hasOnlyKeys(msg, ['type'])) return wsError(client, 'Invalid message');
      leaveRoom(client);
      return sendWS(client, { type: 'room_left' });
    }

    const room = client.roomCode ? rooms.get(client.roomCode) : null;
    if (!room || !room.players.has(client.playerId)) return wsError(client, 'Join a room first');
    const player = room.players.get(client.playerId);
    if (player.client !== client) return wsError(client, 'Stale connection');
    if (moderation.isBlocked({ name: player.name, sessionId: player.sessionId }, now())) {
      removePlayer(room, player, 'blocked');
      client.roomCode = null;
      return closeWS(client, 1008);
    }

    // Sequenced gameplay intents: duplicates/replays are dropped without
    // applying twice. Sequence is checked after schema validation so a
    // malformed high-seq message cannot lock a player out.
    const acceptSeq = (seq) => {
      if (!Number.isInteger(seq) || seq < 0 || seq > 2_000_000_000) return 'invalid';
      if (seq > player.lastSeq + 100_000) return 'invalid'; // gap bound: no slot poisoning
      if (seq <= player.lastSeq) {
        if (now() - (player.lastSeqResyncAt || 0) > 2000) {
          player.lastSeqResyncAt = now();
          sendWS(client, { type: 'seq_resync', lastSeq: player.lastSeq });
        }
        return 'duplicate';
      }
      player.lastSeq = seq;
      return 'ok';
    };

    switch (msg.type) {
      case 'update_lobby': {
        if (room.state !== 'lobby' || !hasOnlyKeys(msg, ['type', 'hero', 'ready', 'level', 'mode', 'visibility']) || limited('lobby', 60, 10_000)) return wsError(client, 'Invalid lobby update');
        // Validate-then-commit: a combined update either applies whole
        // or not at all; partial mutation diverged lobby views.
        const next = { hero: player.hero, ready: player.ready, level: room.level, mode: room.mode, visibility: room.visibility };
        let resetAllReady = false, resetOwnReady = false;
        if (msg.hero !== undefined) {
          if (!MP_HEROES.has(msg.hero)) { sendWS(client, { type: 'lobby_updated', room: roomSnapshot(room) }); return wsError(client, 'Invalid hero'); }
          if (msg.hero !== player.hero) resetOwnReady = true;
          next.hero = msg.hero;
        }
        if (msg.ready !== undefined) {
          if (typeof msg.ready !== 'boolean') { sendWS(client, { type: 'lobby_updated', room: roomSnapshot(room) }); return wsError(client, 'Invalid ready state'); }
          next.ready = msg.ready;
        }
        if (msg.level !== undefined) {
          if (room.hostId !== client.playerId || intIn(msg.level, 1, 12) === null) { sendWS(client, { type: 'lobby_updated', room: roomSnapshot(room) }); return wsError(client, 'Invalid level'); }
          const modeForLevel = msg.mode !== undefined ? msg.mode : room.mode;
          if ((modeForLevel === 'coop' || modeForLevel === 'coop-endless' || modeForLevel === 'pvp') && msg.level !== 1) { sendWS(client, { type: 'lobby_updated', room: roomSnapshot(room) }); return wsError(client, modeForLevel === 'pvp' ? 'PvP currently runs in the Valley of Elah (Level 1)' : 'Co-op currently supports David (Level 1) only'); }
          if (msg.level !== room.level) resetAllReady = true;
          next.level = msg.level;
        }
        if (msg.mode !== undefined) {
          if (room.hostId !== client.playerId || !MODES.has(msg.mode)) { sendWS(client, { type: 'lobby_updated', room: roomSnapshot(room) }); return wsError(client, 'Invalid mode'); }
          if (msg.mode === 'pvp' && room.players.size > 2) { sendWS(client, { type: 'lobby_updated', room: roomSnapshot(room) }); return wsError(client, 'PvP rooms hold two players'); }
          if (msg.mode !== room.mode) resetAllReady = true;
          next.mode = msg.mode;
          if ((next.mode === 'coop' || next.mode === 'coop-endless' || next.mode === 'pvp') && next.level !== 1) {
            if (msg.level !== undefined) { sendWS(client, { type: 'lobby_updated', room: roomSnapshot(room) }); return wsError(client, next.mode === 'pvp' ? 'PvP currently runs in the Valley of Elah (Level 1)' : 'Co-op currently supports David (Level 1) only'); }
            next.level = 1;
          }
          if (next.mode === 'coop-endless') next.visibility = 'private';
        }
        if (msg.visibility !== undefined) {
          if (room.hostId !== client.playerId || !['public', 'private'].includes(msg.visibility) || (next.mode === 'coop-endless' && msg.visibility !== 'private')) { sendWS(client, { type: 'lobby_updated', room: roomSnapshot(room) }); return wsError(client, 'Invalid visibility'); }
          next.visibility = msg.visibility;
        }
        if (next.visibility !== room.visibility) resetAllReady = true; /* §102 consent was to the old visibility; re-ready before start */
        const changed = next.hero !== player.hero || next.ready !== player.ready || next.level !== room.level || next.mode !== room.mode || next.visibility !== room.visibility || resetAllReady || resetOwnReady;
        player.hero = next.hero;
        room.level = next.level; room.mode = next.mode; room.visibility = next.visibility;
        if (resetAllReady) for (const p of room.players.values()) p.ready = p.id === room.hostId;
        player.ready = resetOwnReady && msg.ready === undefined ? false : next.ready;
        if (resetAllReady && msg.ready === undefined && player.id !== room.hostId) player.ready = false;
        if (!changed) return sendWS(client, { type: 'lobby_updated', room: roomSnapshot(room) });
        return broadcast(room, { type: 'lobby_updated', room: roomSnapshot(room) });
      }
      case 'start_game': {
        if (!hasOnlyKeys(msg, ['type']) || room.hostId !== client.playerId || room.state !== 'lobby') return wsError(client, 'Cannot start match');
        ejectBlockedPlayers(room);
        if (rooms.get(room.code) !== room || room.hostId !== client.playerId || !room.players.has(client.playerId)) return wsError(client, 'Cannot start match');
        if (room.mode === 'pvp' && room.players.size < 2) return wsError(client, 'PvP needs two players');
        if ([...room.players.values()].some(p => !p.connected)) return wsError(client, 'A player is disconnected');
        if ([...room.players.values()].some(p => !p.ready)) return wsError(client, 'Every warrior must be ready');
        if ((room.mode === 'coop' || room.mode === 'coop-endless') && room.level !== 1) return wsError(client, 'Co-op currently supports David (Level 1) only');
        room.state = 'playing';
        room.kills = 0; room.revives = 0; room.startedAt = now(); room.blessingChoices = null; room.blessingPicked = null; room.extractVotes = null; room.extracted = false; room.finalScore = undefined; room.blessingDeadlineAt = null;
        room.waveIndex = -1;
        room.waveState = 'waiting';
        room.enemies = [];
        room.boss = null;
        room.projectiles = [];
        room.generation += 1;
        room.lastTickAt = now();
        let idx = 0;
        for (const p of room.players.values()) {
          p.spawnIndex = idx++;
          p.alive = true;
          p.hp = p.maxHp = MP.PLAYER_MAX_HP;
          p.pos = MP.spawnSlot(room.mode, p.spawnIndex);
          p.yaw = room.mode === 'pvp' && p.spawnIndex === 1 ? 0 : Math.PI;
          p.posAt = now();
          p.moveBudget = MP.MOVE_SLACK; p.budgetAt = now(); // §63
          p.cooldowns = {}; p.dmgMul = 1; p.blessings = [];
          if (p.respawnTimer) { clearTimeout(p.respawnTimer); p.respawnTimer = null; }
        }
        for (const p of [...room.players.values()]) {
          if (p.connected && p.client) sendWS(p.client, { type: 'game_started', lastSeq: p.lastSeq, room: roomSnapshot(room), snapshot: gameSnapshot(room, p) });
        }
        if (room.mode === 'coop' || room.mode === 'coop-endless') scheduleWave(room, 0, waveDelayMs);
        return;
      }
      case 'chat': {
        if (!hasOnlyKeys(msg, ['type', 'text'])) return wsError(client, 'Chat rate limit');
        if (moderation.isMuted({ name: player.name, sessionId: player.sessionId }, now()) || moderation.isBlocked({ name: player.name, sessionId: player.sessionId }, now())) return wsRefuse(client, 'Chat is muted for this warrior'); /* §107 sanction check before charging the strike-bearing bucket */
        if (limited('chat', 10, 30_000)) return wsError(client, 'Chat rate limit');
        const text = cleanChatText(msg.text);
        if (!text) return wsError(client, 'Message blocked by the name/chat filter');
        if (text === player.lastChat && now() - player.lastChatAt < 10_000) return wsError(client, 'Repeated chat message');
        if (ipLimited('chat', 40, 30_000)) return wsRefuse(client, 'Chat rate limit'); /* §104 shared bucket full by NAT peers must not disconnect an innocent chatter */ /* §102 muted/invalid chat must not eat the shared NAT bucket */
        player.lastChat = text;
        player.lastChatAt = now();
        return broadcast(room, { type: 'chat', senderId: client.playerId, name: player.name, text });
      }
      case 'report_player': {
        if (!hasOnlyKeys(msg, ['type', 'targetId', 'reason'])) return wsError(client, 'Invalid report'); /* §110 per-player bucket charged only for a valid, non-deduped, globally-admissible report */
        const target = typeof msg.targetId === 'string'
          ? (room.players.get(msg.targetId) || (room.recentDeparted || []).find(d => d.id === msg.targetId && now() - d.leftAt < 10 * 60_000) || null)
          : null; /* §102 report-after-leave within the bounded window */
        if (!target || target.id === player.id || target.sessionId === player.sessionId || !['chat', 'name', 'griefing', 'cheating'].includes(msg.reason)) /* §103 departed self-report via a fresh connection is still self */ return wsError(client, 'Invalid report');
        const report = { reporterId: player.id, targetId: target.id, reason: msg.reason, at: now() };
        const reportInput = {
          roomCode: room.code, reporterId: player.id, reporterName: player.name,
          reporterSessionId: player.sessionId, targetId: target.id, targetName: target.name,
          targetSessionId: target.sessionId, reason: msg.reason, at: report.at,
        };
        // Dedupe peek before the global budget (§65): a repeat of an
        // already-open report is acked without persisting, spends no
        // budget, and adds no duplicate in-room record.
        if (moderation.hasOpenReport(reportInput)) return sendWS(client, { type: 'report_received' });
        // A queue full of open reports refuses plainly (no strike, no
        // budget spent) rather than evicting open evidence (§65).
        if (moderation.isReportQueueFull()) {
          return sendWS(client, { type: 'error', message: 'Report queue is full — please try again later' });
        }
        // §110 peek the global budget before charging either bucket,
        // mirroring score (§109): a globally refused valid report must
        // not burn the per-player or shared NAT bucket and convert a
        // later honest report into a strike or a NAT-wide refusal.
        const reportPeek = globalMutationBudget('report', true);
        if (!reportPeek.ok) {
          return sendWS(client, { type: 'error', message: 'Report rate limit — please try again later' });
        }
        if (limited('report', 5, 60_000)) return wsError(client, 'Invalid report');
        if (ipLimited('report', 20, 60_000)) return wsRefuse(client, 'Report rate limit'); /* §104 shared bucket: no strike */ /* §102 invalid/deduped reports must not eat the shared NAT bucket */
        // Global budget refusal is not abuse: plain sendWS, never
        // wsError, so it adds no strike toward disconnect (§65).
        const reportBudget = globalMutationBudget('report');
        if (!reportBudget.ok) {
          return sendWS(client, { type: 'error', message: 'Report rate limit — please try again later' });
        }
        let saved;
        try { saved = moderation.addReport(reportInput); }
        catch (e) { log.error('Moderation report persist failed:', e && e.message); return wsRefuse(client, 'Report could not be saved — please try again'); } /* §107 server fault must not strike the reporter */
        // In-room record only after the persist actually succeeded:
        // refused/failed reports leave no room.reports entry (§65).
        if (!saved.deduped) {
          room.reports.push(report);
          if (room.reports.length > 50) room.reports.splice(0, room.reports.length - 50);
        }
        log.warn && log.warn(`ELAH report room=${room.code} target=${target.id} reason=${msg.reason}`);
        return sendWS(client, { type: 'report_received' });
      }
      case 'state': {
        if (room.state !== 'playing' || !player.alive || !hasOnlyKeys(msg, ['type', 'seq', 'pos', 'yaw', 'anim']) || limited('state', 400, 10_000)) return;
        const pos = vec3(msg.pos, 150);
        const yaw = numIn(msg.yaw, -Math.PI * 4, Math.PI * 4);
        if (!pos || yaw === null || !MP.ANIM_ALLOWLIST.has(msg.anim)) return wsError(client, 'Invalid state');
        const seq = acceptSeq(msg.seq);
        if (seq === 'invalid') return wsError(client, 'Invalid sequence');
        if (seq === 'duplicate') return;
        const verdict = MP.validateMove(player, pos, now());
        if (!verdict.ok) {
          if (!limited('correction', 10, 10_000)) {
            sendWS(client, { type: 'correction', pos: verdict.pos, yaw: player.yaw, hp: player.hp, reason: verdict.reason });
          }
          return;
        }
        player.pos = verdict.pos;
        player.yaw = yaw;
        player.anim = msg.anim;
        player.posAt = now();
        return broadcast(room, {
          type: 'state', senderId: client.playerId, seq: msg.seq,
          pos: player.pos, yaw, anim: msg.anim, hp: player.hp, maxHp: player.maxHp, alive: player.alive,
        }, client, { droppable: true });
      }
      case 'attack': {
        // Visual swing only; outcomes come from hit intents below.
        if (room.state !== 'playing' || !player.alive || !hasOnlyKeys(msg, ['type', 'seq', 'atkType']) || limited('attack', 40, 10_000)) return wsError(client, 'Invalid attack');
        if (!['melee', 'melee_strong'].includes(msg.atkType) || !player.pos) return wsError(client, 'Invalid attack');
        const seq = acceptSeq(msg.seq);
        if (seq === 'invalid') return wsError(client, 'Invalid sequence');
        if (seq === 'duplicate') return;
        return broadcast(room, { type: 'attack', senderId: client.playerId, atkType: msg.atkType, pos: player.pos, yaw: player.yaw }, client, { droppable: true });
      }
      case 'shoot_projectile': {
        // Every shoot intent gets exactly one correlated terminal
        // event: projectile_rejected (by seq) if refused here, or one
        // projectile_impact after acceptance — so the shooter's local
        // visual, spawned optimistically, always reconciles. A
        // duplicate seq is the one exception: it is a replay of an
        // intent whose terminal event is still coming, so it gets no
        // second terminal event (seq_resync covers the client).
        const rejectProjectile = (reason, message) => {
          sendWS(client, {
            type: 'projectile_rejected',
            seq: Number.isInteger(msg.seq) ? msg.seq : null,
            kind: ['stone', 'arrow'].includes(msg.kind) ? msg.kind : null,
            reason,
          });
          if (message) wsError(client, message);
        };
        if (room.state !== 'playing' || !player.alive) { rejectProjectile('not_playing', 'Invalid projectile'); return; }
        if (!hasOnlyKeys(msg, ['type', 'seq', 'kind', 'dir']) || limited('projectile', 40, 10_000)) { rejectProjectile('invalid', 'Invalid projectile'); return; }
        const dir = direction(msg.dir);
        const expectedKind = room.mode === 'pvp' ? 'stone' : (room.level === 3 || room.level >= 5) ? 'arrow' : 'stone'; // PvP is always the Elah arena
        if (!dir || msg.kind !== expectedKind || !player.pos || now() - player.posAt > 3000) { rejectProjectile('invalid', 'Invalid projectile'); return; }
        // Aim must roughly match facing; no backwards hitscan.
        const horiz = Math.hypot(dir[0], dir[2]);
        if (horiz < 0.2) { rejectProjectile('invalid', 'Invalid projectile'); return; }
        let diff = Math.atan2(dir[0], dir[2]) - player.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > 1.2) { rejectProjectile('facing', 'Invalid projectile'); return; }
        const seq = acceptSeq(msg.seq);
        if (seq === 'invalid') { rejectProjectile('invalid_seq', 'Invalid sequence'); return; }
        if (seq === 'duplicate') return;
        const verdict = MP.resolveAttack(player, msg.kind, player.pos, now()); // cooldown/alive only; target is simulated
        if (!verdict.ok) { rejectProjectile(verdict.reason || 'cooldown'); return; }
        MP.stampCooldown(player, msg.kind, now());
        const pos = [player.pos[0], player.pos[1] + 1.3, player.pos[2]];
        const proj = {
          id: crypto.randomBytes(8).toString('hex'), seq: msg.seq,
          ownerId: player.id, kind: msg.kind,
          pos: [...pos], dir, speed: MP.PROJECTILE_SPEED,
          vel: dir.map(v => v * MP.PROJECTILE_SPEED),
          travelled: 0, range: MP.ATTACKS[msg.kind].range,
          dmgMul: player.dmgMul || 1,
          lastAt: now(), expiresAt: now() + 2000, terminal: false,
        };
        room.projectiles = room.projectiles || [];
        room.projectiles.push(proj);
        // Shooter tags its optimistic visual with the projectile id;
        // peers spawn theirs from the broadcast. Both reconcile on the
        // single projectile_impact carrying the same id (+ seq).
        sendWS(client, { type: 'projectile_accepted', projectileId: proj.id, seq: proj.seq, kind: proj.kind });
        return broadcast(room, {
          type: 'shoot_projectile', projectileId: proj.id, senderId: client.playerId,
          kind: msg.kind, pos, dir, speed: MP.PROJECTILE_SPEED, gravity: MP.PROJECTILE_GRAVITY,
        }, client, { droppable: true });
      }
      case 'spirit': {
        if (room.state !== 'playing' || !hasOnlyKeys(msg, ['type', 'seq']) || limited('spirit', 20, 10_000)) return wsError(client, 'Invalid spirit event');
        if (!player.pos || now() - player.posAt > 3000) return wsError(client, 'Invalid spirit event'); // §63 stale position
        const seq = acceptSeq(msg.seq);
        if (seq === 'invalid') return wsError(client, 'Invalid sequence');
        if (seq === 'duplicate') return;
        const verdict = MP.resolveAttack(player, 'spirit', player.pos, now());
        if (!verdict.ok) return wsRefuse(client, 'Spirit not ready');
        MP.stampCooldown(player, 'spirit', now());
        broadcast(room, { type: 'spirit', senderId: client.playerId, hero: player.hero, pos: player.pos });
        if (room.mode === 'coop' || room.mode === 'coop-endless') {
          for (const e of [...(room.enemies || [])]) {
            if (e.alive && MP.dist2d(player.pos, e) <= MP.ATTACKS.spirit.range) damageEnemy(room, e, Math.round(verdict.dmg * (player.dmgMul || 1)), player.id);
          }
          if (room.boss && room.boss.alive && MP.dist2d(player.pos, room.boss) <= MP.ATTACKS.spirit.range) {
            damageEnemy(room, room.boss, Math.round(verdict.dmg * (player.dmgMul || 1)), player.id);
          }
        } else {
          for (const other of room.players.values()) {
            if (other.id !== player.id && other.alive && other.pos && MP.dist2d(player.pos, other.pos) <= MP.ATTACKS.spirit.range) {
              damagePlayerServer(room, other, verdict.dmg * MP.PVP_DAMAGE_SCALE, player.id, 'spirit');
            }
          }
        }
        return;
      }
      case 'hit_enemy':
      case 'hit_boss': {
        const isBossHit = msg.type === 'hit_boss';
        const keys = isBossHit ? ['type', 'seq', 'atkType'] : ['type', 'seq', 'enemyId', 'atkType'];
        if ((room.mode !== 'coop' && room.mode !== 'coop-endless') || room.state !== 'playing' || !hasOnlyKeys(msg, keys) || limited('hit', 120, 10_000)) return wsError(client, 'Invalid hit');
        if (!['melee', 'melee_strong'].includes(msg.atkType)) return wsError(client, 'Ranged hits are server-simulated');
        if (!player.pos || now() - player.posAt > 3000) return; // §63 stale position
        const enemy = isBossHit ? room.boss : (room.enemies || []).find(e => e.id === msg.enemyId);
        if (!enemy || !enemy.alive) return;
        const seq = acceptSeq(msg.seq);
        if (seq === 'invalid') return wsError(client, 'Invalid sequence');
        if (seq === 'duplicate') return;
        const verdict = MP.resolveAttack(player, msg.atkType, enemy, now());
        if (!verdict.ok) return; // out of range / cooldown / facing: no outcome, no strike
        MP.stampCooldown(player, msg.atkType, now());
        return damageEnemy(room, enemy, Math.round(verdict.dmg * (player.dmgMul || 1)), player.id);
      }
      case 'hit_player': {
        if (room.mode !== 'pvp' || room.state !== 'playing' ||
            !hasOnlyKeys(msg, ['type', 'seq', 'targetId', 'atkType']) || limited('hit', 120, 10_000)) return wsError(client, 'Invalid hit');
        if (!['melee', 'melee_strong'].includes(msg.atkType)) return wsError(client, 'Ranged hits are server-simulated');
        const target = typeof msg.targetId === 'string' ? room.players.get(msg.targetId) : null;
        if (!player.pos || now() - player.posAt > 3000) return; // §63 stale position
        if (!target || target.id === player.id || !target.alive || !target.pos) return;
        const seq = acceptSeq(msg.seq);
        if (seq === 'invalid') return wsError(client, 'Invalid sequence');
        if (seq === 'duplicate') return;
        const verdict = MP.resolveAttack(player, msg.atkType, target.pos, now());
        if (!verdict.ok) return;
        MP.stampCooldown(player, msg.atkType, now());
        return damagePlayerServer(room, target, verdict.dmg * MP.PVP_DAMAGE_SCALE, player.id, msg.atkType);
      }
      case 'choose_blessing': {
        if (room.mode !== 'coop-endless' || room.state !== 'playing' || room.waveState !== 'blessing' || !player.alive ||
            !hasOnlyKeys(msg, ['type', 'seq', 'blessingId']) || limited('blessing', 20, 60_000)) return wsError(client, 'Invalid blessing choice');
        const isExtract = msg.blessingId === 'extract';
        if (isExtract && (room.waveIndex + 1) % 5 !== 0) return wsError(client, 'Extraction is only offered after a champion wave');
        const choice = isExtract ? { id: 'extract' } : (room.blessingChoices || []).find(b => b.id === msg.blessingId);
        if (!choice) return wsError(client, 'Blessing not offered');
        const seq = acceptSeq(msg.seq);
        if (seq === 'invalid') return wsError(client, 'Invalid sequence');
        if (seq === 'duplicate') return;
        if (!room.blessingPicked) room.blessingPicked = new Set();
        if (room.blessingPicked.has(player.id)) return wsRefuse(client, 'Blessing already chosen this wave');
        room.blessingPicked.add(player.id);
        if (isExtract) { if (!room.extractVotes) room.extractVotes = new Set(); room.extractVotes.add(player.id); }
        player.blessings = [...(player.blessings || []), choice.id];
        if (choice.id === 'heal') player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.35));
        else if (choice.id === 'might') player.dmgMul = (player.dmgMul || 1) * 1.12;
        else if (choice.id === 'guard') { player.maxHp += 25; player.hp = Math.min(player.maxHp, player.hp + 25); }
        else if (choice.id === 'swift') { player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.18)); player.dmgMul = (player.dmgMul || 1) * 1.06; }
        else if (choice.id === 'endure') player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.25));
        broadcast(room, { type: 'blessing_chosen', playerId: player.id, blessingId: choice.id, hp: player.hp, maxHp: player.maxHp, score: roomScore(room) });
        maybeAdvanceBlessing(room);
        return;
      }
      case 'revive_player': {
        if ((room.mode !== 'coop' && room.mode !== 'coop-endless') || room.state !== 'playing' ||
            !hasOnlyKeys(msg, ['type', 'seq', 'targetId']) || limited('revive', 20, 60_000)) return wsError(client, 'Invalid revive');
        const target = typeof msg.targetId === 'string' ? room.players.get(msg.targetId) : null;
        if (!target || target.id === player.id || target.alive || !player.alive || !player.pos || now() - player.posAt > 3000 || !target.pos) return wsError(client, 'Cannot revive that player'); // §63 stale position
        if (MP.dist2d(player.pos, target.pos) > 4.5) return wsRefuse(client, 'Too far to revive');
        const seq = acceptSeq(msg.seq);
        if (seq === 'invalid') return wsError(client, 'Invalid sequence');
        if (seq === 'duplicate') return;
        if (target.respawnTimer) { clearTimeout(target.respawnTimer); target.respawnTimer = null; }
        target.alive = true;
        target.hp = Math.max(1, Math.round(target.maxHp * 0.5));
        target.posAt = now(); target.moveBudget = MP.MOVE_SLACK; target.budgetAt = now(); // §63
        room.revives = (room.revives || 0) + 1;
        broadcast(room, { type: 'player_revived', playerId: target.id, byId: player.id, hp: target.hp, maxHp: target.maxHp, pos: target.pos, score: roomScore(room) });
        if (target.connected && target.client) sendWS(target.client, { type: 'correction', pos: target.pos, yaw: target.yaw, hp: target.hp, reason: 'revive' });
        return;
      }
      default:
        // No generic relay and no host snapshots: forged victory/defeat/
        // spawn/death, sync_enemies and every other unlisted type die here.
        return wsError(client, 'Unknown message type');
    }
  }

  server.on('upgrade', (req, socket, head) => {
    const reject = (status, text) => {
      socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\n\r\n`);
      socket.destroy();
    };
    let url;
    try { url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`); }
    catch { return reject(400, 'Bad Request'); }
    if (url.pathname !== '/ws') return reject(404, 'Not Found');
    if (!onlineReady()) return reject(503, 'Service Unavailable');
    if (!originAllowed(req)) return reject(403, 'Forbidden');
    const session = sessionFromRequest(req);
    if (!session) return reject(401, 'Unauthorized');
    const ip = clientIp(req);
    const key = req.headers['sec-websocket-key'];
    if (typeof key !== 'string' || !/^[A-Za-z0-9+/]{22}==$/.test(key)) return reject(400, 'Bad Request');
    if (String(req.headers['sec-websocket-version']) !== '13') return reject(426, 'Upgrade Required');
    if (wsClients.size >= (config.maxWsClients ?? MAX_WS_CLIENTS)) return reject(503, 'Service Unavailable');
    if ([...wsClients].filter(c => abuseIpKey(c.ip) === abuseIpKey(ip)).length >= (config.maxWsPerIp ?? MAX_WS_PER_IP)) return reject(429, 'Too Many Requests');
    /* §108 invalid/capacity-refused handshakes must not eat the shared
       per-IP connect bucket a NAT peer needs. */
    if (!limiter.hit(`ws-connect:${abuseIpKey(ip)}`, config.wsConnectLimit ?? 30, 60_000).ok) return reject(429, 'Too Many Requests');

    const accept = crypto.createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');
    socket.write([
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n',
    ].join('\r\n'));
    socket.setTimeout(0);
    socket.setNoDelay(true);

    const client = {
      socket, ip, sessionId: session.sid, sessionExp: session.exp,
      playerId: `p${nextPlayerSeq++}_${crypto.randomBytes(6).toString('base64url')}`,
      roomCode: null, strikes: 0, strikeAt: [], closed: false, cleaned: false,
      lastSeen: now(), awaitingPongSince: 0, heartbeat: null,
    };
    wsClients.add(client);
    client.heartbeat = setInterval(() => {
      if (!onlineReady()) return closeWS(client, 1013);
      const t = now();
      if (client.incompleteFrameSince && t - client.incompleteFrameSince > (config.wsFrameTimeoutMs ?? 60000)) return closeWS(client, 1008); // §66 trickled partial frame/message deadline
      // Guest-session expiry applies to open sockets too: holding a
      // socket open must not retain the identity past its 30-day TTL.
      if (t >= client.sessionExp) return closeWS(client, 1008);
      if (t - client.lastSeen > 90_000) return closeWS(client, 1001);
      if (client.awaitingPongSince && t - client.awaitingPongSince > 45_000) return closeWS(client, 1001);
      if (!client.awaitingPongSince) {
        client.awaitingPongSince = t;
        if (!socket.destroyed && socket.writable) socket.write(wsFrame(9, Buffer.from('hb')));
      }
    }, config.wsHeartbeatMs ?? 30_000);
    client.heartbeat.unref();

    // §74 chunk list, not Buffer.concat per chunk: a trickled max-size
    // frame in 1-byte chunks copied ~128MiB quadratically. Header peek
    // copies at most 10 bytes; a complete frame is concatenated once.
    let chunks = [];
    let chunkHead = 0; // §75 head index: shift() per 1-byte chunk was quadratic again
    let bufferedBytes = 0;
    const peekBytes = (n) => {
      const out = Buffer.alloc(Math.min(n, bufferedBytes));
      let off = 0;
      for (let i = chunkHead; i < chunks.length; i++) {
        if (off >= out.length) break;
        const c = chunks[i];
        const take = Math.min(c.length, out.length - off);
        c.copy(out, off, 0, take); off += take;
      }
      return out;
    };
    const takeBytes = (n) => {
      const parts = [];
      let need = n;
      while (need > 0) {
        const c = chunks[chunkHead];
        if (c.length <= need) { parts.push(c); chunkHead++; bufferedBytes -= c.length; need -= c.length; }
        else { parts.push(c.subarray(0, need)); chunks[chunkHead] = c.subarray(need); bufferedBytes -= need; need = 0; }
      }
      if (chunkHead > 1024 && chunkHead * 2 >= chunks.length) { chunks = chunks.slice(chunkHead); chunkHead = 0; }
      return parts.length === 1 ? parts[0] : Buffer.concat(parts, n);
    };
    let fragments = [];
    let fragmentBytes = 0;
    const decoder = new TextDecoder('utf-8', { fatal: true });

    socket.on('data', chunk => {
      if (client.closed) return;
      if (!bufferedBytes && !fragments.length && !client.incompleteFrameSince) client.incompleteFrameSince = now();
      if (chunk.length) { chunks.push(chunk); bufferedBytes += chunk.length; }
      // A TCP chunk may coalesce many legal small frames; cap each frame
      // (and fragmented message) below, not the aggregate chunk. An
      // incomplete frame is bounded by that same per-frame cap.
      let framesThisChunk = 0;
      while (bufferedBytes >= 2) {
        if (++framesThisChunk > 10000) return closeWS(client, 1008);
        const header = peekBytes(10);
        const byte0 = header[0];
        const byte1 = header[1];
        const fin = (byte0 & 0x80) !== 0;
        const rsv = byte0 & 0x70;
        const opcode = byte0 & 0x0f;
        const masked = (byte1 & 0x80) !== 0;
        let payloadLen = byte1 & 0x7f;
        let offset = 2;
        if (rsv !== 0 || !masked) return closeWS(client, 1002); // client frames must be masked, no extensions
        if (payloadLen === 126) {
          if (bufferedBytes < 4) return;
          payloadLen = header.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (bufferedBytes < 10) return;
          const big = header.readBigUInt64BE(2);
          if (big > BigInt(MAX_WS_MESSAGE_BYTES)) return closeWS(client, 1009);
          payloadLen = Number(big);
          offset = 10;
        }
        if (payloadLen > MAX_WS_MESSAGE_BYTES) return closeWS(client, 1009);
        if (opcode >= 8 && (!fin || payloadLen > 125)) return closeWS(client, 1002);
        if (bufferedBytes < offset + 4 + payloadLen) return;
        client.lastSeen = now(); // §66 only a complete frame proves liveness
        const frame = takeBytes(offset + 4 + payloadLen);
        const maskKey = frame.subarray(offset, offset + 4);
        offset += 4;
        const payload = Buffer.from(frame.subarray(offset, offset + payloadLen));
        for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i % 4];

        if (opcode === 8) return closeWS(client, 1000);
        if (opcode === 9) {
          const tPing = Date.now();
          if (!client.pingWindowAt || tPing - client.pingWindowAt > 10000) { client.pingWindowAt = tPing; client.pingCount = 0; }
          if (++client.pingCount > 30) return closeWS(client, 1008); // ping flood
          if (!socket.destroyed && socket.writableLength <= MAX_WS_BUFFERED) socket.write(wsFrame(10, payload));
          continue;
        }
        if (opcode === 10) {
          if (client.awaitingPongSince && payload.toString('utf8') === 'hb') { client.awaitingPongSince = 0; continue; }
          const tPong = Date.now();
          if (!client.pongWindowAt || tPong - client.pongWindowAt > 10000) { client.pongWindowAt = tPong; client.pongCount = 0; }
          if (++client.pongCount > 30) return closeWS(client, 1008); // unsolicited pong flood
          continue;
        }
        if (opcode === 2) return closeWS(client, 1003); // text only
        if (opcode === 1) {
          if (fragments.length) return closeWS(client, 1002);
          fragments = [payload];
          fragmentBytes = payload.length;
        } else if (opcode === 0) {
          if (!fragments.length) return closeWS(client, 1002);
          if (fragments.length >= MAX_WS_FRAGMENTS) return closeWS(client, 1009);
          fragments.push(payload);
          fragmentBytes += payload.length;
          if (fragmentBytes > MAX_WS_MESSAGE_BYTES) return closeWS(client, 1009);
        } else {
          return closeWS(client, 1002);
        }
        if (!fin) continue;
        const whole = Buffer.concat(fragments);
        fragments = [];
        fragmentBytes = 0;
        let text;
        try { text = decoder.decode(whole); }
        catch { return closeWS(client, 1007); }
        let msg;
        try { msg = JSON.parse(text); }
        catch { wsError(client, 'Invalid JSON'); if (client.closed) return; continue; }
        try { handleWsMessage(client, msg); }
        catch (e) { log.error('WS handler error:', e && e.message); wsError(client, 'Internal error'); }
        if (client.closed) return;
        // §68 a completed message followed by leftover bytes starts a
        // NEW incomplete frame: its deadline runs from this chunk, not
        // from an earlier partial that has since completed.
        if (bufferedBytes && !fragments.length) client.incompleteFrameSince = now();
      }
      if (!bufferedBytes && !fragments.length) client.incompleteFrameSince = 0;
      else if (!client.incompleteFrameSince) client.incompleteFrameSince = now();
    });
    if (head && head.length) socket.emit('data', head); // pipelined first frame (§60)
    socket.on('end', () => { cleanupClient(client); socket.end(); }); // half-close must not leave a ghost slot
    socket.on('close', () => cleanupClient(client));
    socket.on('error', () => cleanupClient(client));
  });

  function shutdown() {
    clearInterval(simTimer);
    for (const room of rooms.values()) {
      clearRoomTimer(room);
      for (const p of room.players.values()) {
        if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
        if (p.respawnTimer) clearTimeout(p.respawnTimer);
      }
    }
    rooms.clear();
    for (const client of [...wsClients]) closeWS(client, 1001);
    if (server.closeAllConnections) server.closeAllConnections();
    return new Promise(resolve => server.close(() => { instanceLock.release(); resolve(); })); // §72 lock held until fully closed: no second owner mid-shutdown
  }

  return { server, config, store, moderation, rooms, wsClients, shutdown, onlineReady, staticRoot, staticReady, instanceLock };
}

if (require.main === module) {
  const app = createElahServer({
    config: process.argv.includes('--dev-source') ? { devSource: true } : {},
  });
  console.log(app.config.devSource && !app.config.staticDir
    ? 'Static: DEV SOURCE tree (ELAH_DEV_SOURCE/--dev-source; QA gates live — local only)'
    : `Static: stripped public bundle at ${app.staticRoot}${app.staticReady ? '' : ' (UNVERIFIED — serving 503)'}`);
  const host = process.env.ELAH_HOST || '127.0.0.1';
  app.server.listen(app.config.port, host, () => {
    console.log(`Server listening on http://${host}:${app.config.port}`);
    if (!app.config.online) console.log('Online features disabled (set ELAH_ONLINE=1 only for local development)');
    else if (!app.config.secretOk) console.log('Online requested but ELAH_HMAC_SECRET is missing/short; API and WebSocket fail closed');
    else if (!app.config.singleInstance) console.log('Online requested but ELAH_SINGLE_INSTANCE=1 not set; API and WebSocket fail closed (rooms/stores are per-process)');
    else if (!app.instanceLock.held) console.log('Online requested but another instance owns the data directory; API and WebSocket fail closed');
    else if (!app.store.healthy) console.log('Online requested but leaderboard storage is corrupt; API and WebSocket fail closed');
    else console.log('Online development features enabled on /api and /ws (not a public launch)');
  });
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => app.shutdown().then(() => process.exit(0)));
  }
}

module.exports = { createElahServer, envConfig, REQUIRED_SHELL_FILES };

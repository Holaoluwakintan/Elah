#!/usr/bin/env node
// ============================================================
// ELAH WARRIOR — asset compression audit (read-only)
// ============================================================
// Measures every runtime asset (assets/, audio/, vendor/, js/
// plus the root web shell) and reports:
//   * raw / gzip-6 / brotli-5 sizes (brotli only where it can
//     plausibly help: text, GLB, HDR — JPEG/MP3/PNG are already
//     compressed and gain ~nothing from another pass)
//   * public-runtime vs realism-dev-only split, mirroring the
//     exclusion lists in scripts/build_web.js / build_mobile.js
//     (realism stays dev-only pending provenance; online stays
//     hidden — this audit changes neither)
//   * largest files, per-extension totals, exact-duplicate
//     bytes (SHA-256), image dimensions, MP3 bitrate/duration,
//     GLB structure (triangles, animations, embedded images,
//     compression extensions, JSON-chunk share)
//   * current-transfer estimate: server.js brotli/gzip-compresses
//     text, GLB and HDR (Range responses stay raw).
//     the audit prices adding gzip/brotli for those types.
//
// It never writes, recompresses, or deletes anything. Lossy
// re-encodes (WebP/AVIF/KTX2, Opus, meshopt/Draco GLB) are
// flagged as candidates for a human-reviewed derivative, not
// applied: originals stay untouched.
//
// Usage:
//   node scripts/audit_asset_compression.js           report
//   node scripts/audit_asset_compression.js --check   + budget gate (exit 1 on breach)
//   node scripts/audit_asset_compression.js --json    machine-readable
//   node scripts/audit_asset_compression.js --top 30  largest-files list length
// ============================================================
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const bundleExclusions = require('./bundle_exclusions.js');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
// §108 strict flags: a mistyped --chek must not silently skip the gate.
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--top') { if (!/^\d+$/.test(args[i + 1] || '')) { console.error('usage: audit_asset_compression.js [--check] [--json] [--top N]'); process.exit(2); } i++; }
  else if (args[i] !== '--check' && args[i] !== '--json') { console.error('usage: audit_asset_compression.js [--check] [--json] [--top N]'); process.exit(2); }
}
const CHECK = args.includes('--check');
const JSON_OUT = args.includes('--json');
const topIdx = args.indexOf('--top');
const TOP = topIdx >= 0 ? Math.max(1, parseInt(args[topIdx + 1], 10) || 20) : 20;

// ── Budgets (measured 2026-12-23 @ 8d16885 + small headroom) ──
// Ceilings, not targets: they exist so a future asset drop that
// silently bloats the public bundle fails loudly. Raise one only
// with a measured reason recorded in docs/ASSET-COMPRESSION.md.
const BUDGETS = {
  publicRawBytes:        8799611, // §107 measured 8,799,511, audit code only, no new assets
  publicGzipBytes:       6200000, // measured 6,001,193 (gzip-6 of every public file)
  publicBrotliMixBytes:  6150000, // measured 5,947,362 // brotli-5 text/GLB + raw already-compressed media
  largestPublicBytes:    1800000, // assets/hero2.glb 1,706,612 (also in check_perf_budget.js)
  heroGlbBytes:          1800000,
  musicTotalBytes:       4800000, // mirrors check_perf_budget.js
  realismDevRawBytes:    15400000, // measured 14,868,585 // dev-only; must never leak into the public bundle
  characterDevRawBytes: 23600000, // measured 23,189,524: CC0 x4 x3 LOD, 2K skin/cloth PBR, curve-ribbon hair/beard, sculpt displacements; dev-only, excluded from public/mobile
  duplicateRedundantBytes: 1000000, // measured 931,265 // exact-duplicate copies across realism tiers
};

// ── Scope classification (mirror build_web.js exclusions) ──
// One exclusion list, shared with the builders (§59): this audit's copy
// had drifted and counted js/character-compare.js as public runtime.
const CHARACTER_DEV_PREFIXES = ['assets/cc0-prototypes/'];
const INTERNAL_FILES = new Set(['audio/narration/narrator_script.txt']);
function scopeOf(rel) {
  if (INTERNAL_FILES.has(rel)) return 'internal';
  if (CHARACTER_DEV_PREFIXES.some(p => rel.startsWith(p))) return 'character-dev-only';
  if (bundleExclusions.excluded(rel)) return 'realism-dev-only';
  return 'public-runtime';
}

const ROOT_FILES = ['index.html', 'style.css', 'credits.html', 'realism.html', 'realism.css', 'dev-arena.html', 'character-compare.html', 'realism-replacement.html', 'moderation-dev.html', 'moderation-dev.css',
  'sw.js', 'manifest.webmanifest', 'icon.svg', 'og.jpg'];
const DIRS = ['assets', 'audio', 'vendor', 'js'];
function listFiles() {
  const out = [...ROOT_FILES];
  for (const d of DIRS) {
    (function walk(dir) {
      for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else out.push(path.relative(ROOT, p).split(path.sep).join('/'));
      }
    })(path.join(ROOT, d));
  }
  return out;
}

// ── Format probes (pure Node, header-only) ──
function probePng(b) {
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47) return null;
  return { format: 'png', width: b.readUInt32BE(16), height: b.readUInt32BE(20), bitDepth: b[24], colorType: b[25] };
}
function probeJpeg(b) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2, progressive = false;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const marker = b[i + 1];
    if (marker === 0xd9 || marker === 0xda) break;
    const len = b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      progressive = marker === 0xc2;
      return { format: 'jpeg', height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7),
               components: b[i + 9], progressive };
    }
    i += 2 + len;
  }
  return { format: 'jpeg', width: null, height: null, progressive };
}
// First MPEG audio frame header -> bitrate/sample-rate/channels.
// Duration is size-derived (CBR assumption; these files are CBR).
const MP3_BITRATES = { // MPEG-1 Layer III, kbps, index 1..14
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160], // MPEG-2/2.5 L3
};
const MP3_RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
function probeMp3(b) {
  let i = 0;
  if (b.subarray(0, 3).toString('latin1') === 'ID3' && b.length > 10) {
    i = 10 + ((b[6] & 0x7f) << 21 | (b[7] & 0x7f) << 14 | (b[8] & 0x7f) << 7 | (b[9] & 0x7f));
  }
  for (; i + 4 <= b.length; i++) {
    if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) continue;
    const version = (b[i + 1] >> 3) & 0x3, layer = (b[i + 1] >> 1) & 0x3;
    const brIdx = (b[i + 2] >> 4) & 0xf, srIdx = (b[i + 2] >> 2) & 0x3;
    if (version === 1 || layer !== 1 || brIdx === 0 || brIdx === 15 || srIdx === 3) continue;
    const kbps = (version === 3 ? MP3_BITRATES[1] : MP3_BITRATES[2])[brIdx];
    const sampleRate = MP3_RATES[version][srIdx];
    const channels = ((b[i + 3] >> 6) & 0x3) === 3 ? 1 : 2;
    return { format: 'mp3', kbps, sampleRate, channels,
             durationSec: Math.round((b.length * 8) / (kbps * 1000) * 10) / 10 };
  }
  return { format: 'mp3', kbps: null };
}
function probeGlb(b) {
  if (b.length < 20 || b.readUInt32LE(0) !== 0x46546c67) return null; // 'glTF'
  const jsonLen = b.readUInt32LE(12);
  let g; try { g = JSON.parse(b.subarray(20, 20 + jsonLen).toString('utf8')); } catch { return { format: 'glb', parseError: true }; }
  let tris = 0;
  for (const mesh of g.meshes || []) for (const prim of mesh.primitives || []) {
    const acc = (g.accessors || [])[prim.indices ?? prim.attributes.POSITION];
    if (acc) tris += Math.floor(acc.count / 3);
  }
  const embeddedImageBytes = (g.images || []).reduce((n, im) =>
    n + ((g.bufferViews || [])[im.bufferView]?.byteLength || 0), 0);
  return { format: 'glb', jsonBytes: jsonLen, jsonShare: Math.round(jsonLen / b.length * 1000) / 10,
    triangles: tris, meshes: (g.meshes || []).length, animations: (g.animations || []).length,
    animationChannels: (g.animations || []).reduce((n, a) => n + (a.channels || []).length, 0),
    embeddedImages: (g.images || []).length, embeddedImageBytes,
    extensionsUsed: g.extensionsUsed || [] };
}

// ── Measure ──
const TEXT_EXTS = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.txt']);
const BROTLI_EXTS = new Set([...TEXT_EXTS, '.glb', '.hdr']); // media formats gain ~nothing
const files = listFiles().map(rel => {
  const buf = fs.readFileSync(path.join(ROOT, rel));
  const ext = path.posix.extname(rel).toLowerCase();
  const gzip = zlib.gzipSync(buf, { level: 6 }).length;
  const brotli = BROTLI_EXTS.has(ext)
    ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length
    : null;
  const probe = ext === '.png' ? probePng(buf) : ext === '.jpg' || ext === '.jpeg' ? probeJpeg(buf)
    : ext === '.mp3' ? probeMp3(buf) : ext === '.glb' ? probeGlb(buf) : null;
  return { path: rel, scope: scopeOf(rel), ext, bytes: buf.length, gzipBytes: gzip,
    brotliBytes: brotli, sha256: crypto.createHash('sha256').update(buf).digest('hex'), probe };
});

const sum = (arr, k) => arr.reduce((n, f) => n + (f[k] ?? f.bytes), 0);
const byScope = {};
for (const scope of ['public-runtime', 'realism-dev-only', 'character-dev-only', 'internal']) {
  const a = files.filter(f => f.scope === scope);
  byScope[scope] = { files: a.length, rawBytes: sum(a, 'bytes'), gzipBytes: sum(a, 'gzipBytes'),
    // Transfer mix: brotli where measured, raw where already-compressed media.
    brotliMixBytes: a.reduce((n, f) => n + (f.brotliBytes ?? f.bytes), 0) };
}
const pub = files.filter(f => f.scope === 'public-runtime');
// server.js today: brotli-5 preferred for text/GLB/HDR, gzip fallback.
const currentTransfer = byScope['public-runtime'].brotliMixBytes;
const gzipAllTransfer = pub.reduce((n, f) => n + (f.ext === '.jpg' || f.ext === '.mp3' || f.ext === '.png' ? f.bytes : f.gzipBytes), 0);

// Exact duplicates (repo weight; a single runtime tier downloads one copy).
const byHash = new Map();
for (const f of files) { if (!byHash.has(f.sha256)) byHash.set(f.sha256, []); byHash.get(f.sha256).push(f); }
const dupGroups = [...byHash.values()].filter(g => g.length > 1)
  .map(g => ({ bytesEach: g[0].bytes, copies: g.length, redundantBytes: g[0].bytes * (g.length - 1),
               paths: g.map(f => f.path) }))
  .sort((a, b) => b.redundantBytes - a.redundantBytes);
const duplicateRedundantBytes = dupGroups.reduce((n, g) => n + g.redundantBytes, 0);

// ── Opportunities (priced where measurable, flagged where not) ──
const opportunities = [];
for (const f of files) {
  if (f.ext === '.glb' && f.bytes > 50000) {
    const exts = f.probe?.extensionsUsed || [];
    const compressed = exts.some(e => /meshopt|draco/i.test(e));
    if (f.gzipBytes < f.bytes * 0.8) opportunities.push({ path: f.path, scope: f.scope, kind: 'http-compression',
      savingBytes: f.bytes - f.gzipBytes,
      note: `GLB is HTTP-compressed by server.js; gzip-6 saves ${f.bytes - f.gzipBytes} B vs raw` +
            (f.brotliBytes ? `, brotli-5 saves ${f.bytes - f.brotliBytes} B` : '') +
            `. Verify any CDN/host does the same before assuming production transfer.` });
    if (!compressed) opportunities.push({ path: f.path, scope: f.scope, kind: 'glb-geometry-compression',
      savingBytes: null,
      note: `No EXT_meshopt_compression/KHR_draco_mesh_compression. Meshopt decoder is already vendored ` +
            `(realism loader wires it; main game loader does not yet). Derivative needs a visual/animation ` +
            `QA pass — animation data dominates this file, so test before assuming geometry savings.` });
  }
  if ((f.ext === '.jpg' || f.ext === '.png') && f.bytes > 30000) {
    opportunities.push({ path: f.path, scope: f.scope, kind: 'image-format', savingBytes: null,
      note: `${f.probe?.width}x${f.probe?.height} ${f.ext.slice(1).toUpperCase()}. WebP/AVIF (photos) or KTX2/Basis ` +
            `(GPU textures) candidate — lossy, so derivative + side-by-side check; normal/alpha maps need ` +
            `channel-safe settings. HTTP gzip/brotli will not help this file.` });
  }
  if (f.ext === '.mp3' && f.probe?.kbps > 96) {
    opportunities.push({ path: f.path, scope: f.scope, kind: 'audio-bitrate', savingBytes: null,
      note: `${f.probe.kbps} kbps MP3. Re-encode from the lossless source only (never MP3->MP3/Opus ` +
            `transcode); keep an MP3 fallback for Safari if Opus is added.` });
  }
  if (f.ext === '.hdr') {
    opportunities.push({ path: f.path, scope: f.scope, kind: 'http-compression',
      savingBytes: f.bytes - f.gzipBytes,
      note: `Radiance HDR is dev-only realism and already skipped on Low/Medium. gzip-6 saves ` +
            `${f.bytes - f.gzipBytes} B if it is ever served; a smaller/EXR derivative is a quality call.` });
  }
}
if (duplicateRedundantBytes > 0) opportunities.push({ path: '(repo)', scope: 'realism-dev-only',
  kind: 'duplicate-dedupe', savingBytes: duplicateRedundantBytes,
  note: `${dupGroups.length} exact-duplicate groups (mostly realism-low vs realism-med textures that ` +
        `resized to identical bytes). Repo/clone weight only — one tier downloads one copy, so this is ` +
        `not a player-facing saving. Dedupe by pointing both tiers at one path if realism ships.` });
const sizeOf = o => files.find(f => f.path === o.path)?.bytes ?? 0;
opportunities.sort((a, b) => (b.savingBytes ?? -1) - (a.savingBytes ?? -1) || sizeOf(b) - sizeOf(a));

// ── Budget gate ──
const hero = files.find(f => f.path === 'assets/hero2.glb');
const music = pub.filter(f => f.path.startsWith('audio/music_'));
const checks = [
  ['public raw', byScope['public-runtime'].rawBytes, BUDGETS.publicRawBytes],
  ['public gzip-6 (all files)', byScope['public-runtime'].gzipBytes, BUDGETS.publicGzipBytes],
  ['public brotli-mix transfer', byScope['public-runtime'].brotliMixBytes, BUDGETS.publicBrotliMixBytes],
  ['largest public file', Math.max(...pub.map(f => f.bytes)), BUDGETS.largestPublicBytes],
  ['hero GLB', hero.bytes, BUDGETS.heroGlbBytes],
  ['music total', sum(music, 'bytes'), BUDGETS.musicTotalBytes],
  ['realism dev-only raw (excluded from public)', byScope['realism-dev-only'].rawBytes, BUDGETS.realismDevRawBytes],
  ['character dev-only raw (excluded from public)', byScope['character-dev-only'].rawBytes, BUDGETS.characterDevRawBytes],
  ['exact-duplicate redundant bytes', duplicateRedundantBytes, BUDGETS.duplicateRedundantBytes],
].map(([label, value, limit]) => ({ label, value, limit, ok: value <= limit }));

const report = { generatedFrom: 'scripts/audit_asset_compression.js (read-only)',
  scopes: byScope,
  publicTransfer: { currentServerGzipTextOnlyBytes: currentTransfer,
    gzipTextPlusGlbBytes: gzipAllTransfer,
    brotliMixBytes: byScope['public-runtime'].brotliMixBytes,
    savingGzipGlbBytes: currentTransfer - gzipAllTransfer,
    savingBrotliMixVsCurrentBytes: currentTransfer - byScope['public-runtime'].brotliMixBytes },
  byExtension: Object.fromEntries([...new Set(files.map(f => f.ext))].sort().map(ext => {
    const a = files.filter(f => f.ext === ext);
    return [ext, { files: a.length, rawBytes: sum(a, 'bytes'), gzipBytes: sum(a, 'gzipBytes') }];
  })),
  largest: [...files].sort((a, b) => b.bytes - a.bytes).slice(0, TOP)
    .map(({ sha256, ...f }) => f),
  duplicates: { groups: dupGroups.length, redundantBytes: duplicateRedundantBytes, top: dupGroups.slice(0, 10) },
  opportunities, checks };

if (JSON_OUT) { console.log(JSON.stringify(report, null, 2)); }
else {
  const kb = n => `${(n / 1024).toFixed(1)} KiB`;
  const mb = n => `${(n / 1048576).toFixed(2)} MiB`;
  console.log('\n--- ELAH WARRIOR ASSET COMPRESSION AUDIT (read-only) ---');
  for (const [scope, s] of Object.entries(byScope)) {
    console.log(`  ${scope}: ${s.files} files, raw ${s.rawBytes.toLocaleString()} B (${mb(s.rawBytes)}), ` +
      `gzip-6 ${s.gzipBytes.toLocaleString()} B, brotli-mix ${s.brotliMixBytes.toLocaleString()} B`);
  }
  const t = report.publicTransfer;
  console.log(`  public transfer today (server.js brotli text/GLB/HDR): ${t.currentServerGzipTextOnlyBytes.toLocaleString()} B`);
  console.log(`  gzip fallback text/GLB: ${t.gzipTextPlusGlbBytes.toLocaleString()} B`);
  console.log(`  brotli-5 text/GLB: ${t.brotliMixBytes.toLocaleString()} B`);
  console.log(`  exact duplicates: ${dupGroups.length} groups, ${duplicateRedundantBytes.toLocaleString()} B redundant (repo weight)`);
  console.log(`\n  Largest ${TOP} files (raw -> gzip-6${' / brotli-5'}):`);
  for (const f of report.largest) {
    const extra = f.probe?.width ? ` ${f.probe.width}x${f.probe.height}`
      : f.probe?.kbps ? ` ${f.probe.kbps}kbps ${f.probe.durationSec}s`
      : f.probe?.format === 'glb' ? ` ${f.probe.triangles} tris, ${f.probe.animations} anims, JSON ${f.probe.jsonShare}%` : '';
    console.log(`    ${f.path} [${f.scope}] ${f.bytes.toLocaleString()} -> ${f.gzipBytes.toLocaleString()}` +
      `${f.brotliBytes ? ' / ' + f.brotliBytes.toLocaleString() : ''} B (${kb(f.bytes)})${extra}`);
  }
  console.log('\n  Opportunities (priced first; unpriced need a reviewed derivative):');
  for (const o of opportunities.slice(0, 15)) {
    console.log(`    [${o.kind}] ${o.path}${o.savingBytes ? ` — saves ${o.savingBytes.toLocaleString()} B` : ''}`);
    console.log(`      ${o.note}`);
  }
  if (CHECK) {
    console.log('\n  Budget gate:');
    for (const c of checks) console.log(`    ${c.ok ? '✓' : '✗'} ${c.label}: ${c.value.toLocaleString()} B (budget ≤${c.limit.toLocaleString()} B)`);
  }
}
if (CHECK && checks.some(c => !c.ok)) { console.error('\n❌ Asset compression budget FAILED'); process.exit(1); }
if (CHECK && !JSON_OUT) console.log('\n✅ Asset compression budget PASSED');

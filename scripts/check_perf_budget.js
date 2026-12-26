// ============================================================
// ELAH WARRIOR — Step 2: Performance Budget Static Analyser
// ============================================================
// Part of the CI release gate (npm test).
// Statically analyses js/game.js to enforce:
//
//  1. InstancedMesh usage — scattered geometry MUST use
//     InstancedMesh or mergeGeometries, NOT naked forEach loops
//     of individual Meshes (which blow draw calls).
//
//  2. draw-call budget — counts number of explicit Mesh / Points /
//     Sprite constructor calls that are NOT instanced and NOT
//     merged. Fails if the uninstanced object count exceeds the
//     MAX_UNINSTANCED_OBJECTS budget (200 objects).
//     (This is a static heuristic; real draw calls are measured
//     at runtime by the AQE FPS monitor.)
//
//  3. Texture/image asset count — warns if more than MAX_TEXTURES
//     distinct texture loads are found (each is a draw-call source).
//
//  4. Giant inline string literals — warns if any single string
//     literal > 2000 chars is found outside comments (usually a
//     baked geometry or base64 blob that should be a file asset).
// ============================================================

const fs   = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT    = path.join(__dirname, '..');
const GAME_JS = path.join(ROOT, 'js', 'game.js');

const MAX_UNINSTANCED_OBJECTS = 200;  // audit budget
const MAX_TEXTURES            = 60;   // texture count warning threshold
const MAX_INLINE_STR_LEN      = 4000; // characters — >4000 suggests baked geometry/base64 blob
// (window.__elah QA object intentionally spans 2668 chars on one line — not a perf risk)

console.log('\n--- ELAH WARRIOR PERFORMANCE BUDGET CHECK ---');

const src = fs.readFileSync(GAME_JS, 'utf8').replace(/\r\n/g, '\n');
let warnings = 0;
let errors   = 0;

// ── 1. Count uninstanced new THREE.Mesh / new THREE.Points / new THREE.Sprite ──
// Exclude lines that are part of an InstancedMesh setup or mergeGeometries block.
// Strategy: count "new THREE.Mesh(" on lines that do NOT have "instanced" nearby,
// and are NOT inside an InstancedMesh block.
const lines = src.split('\n');
// §96 the scan covered only game.js: biome-kit (shipped, precached,
// lazy) held 59 more uninstanced constructors, so the combined 225
// already exceeded the 200 budget the gate claimed to enforce and
// growth there was invisible to CI. Per-module budgets, same heuristic.
function uninstancedIn(text) {
  let count = 0, depth = 0;
  for (const line of text.split('\n')) {
    const lc = line.toLowerCase();
    if (lc.includes('instancedmesh') || lc.includes('mergegeometries')) depth = 2;
    else if (depth > 0) depth--;
    if (/new THREE\.(Mesh|Points|Sprite)\b/.test(line) && depth === 0 && !lc.includes('instanced'))
      count += (line.match(/new THREE\.(?:Mesh|Points|Sprite)\b/g) || []).length; // §90 count occurrences, not lines
  }
  return count;
}
const MESH_BUDGETS = [['js/game.js', MAX_UNINSTANCED_OBJECTS], ['js/core/biome-kit.js', 70], ['js/features.js', 0]];
let uninstancedCount = 0;
for (const [rel, limit] of MESH_BUDGETS) {
  const n = rel === 'js/game.js' ? uninstancedIn(src) : uninstancedIn(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  uninstancedCount += n;
  console.log(`  Uninstanced mesh-like objects in ${rel} (heuristic): ${n} (budget ≤${limit})`);
  if (n > limit) { console.error(`  ✗ BUDGET EXCEEDED: ${rel} ${n} > ${limit} — migrate scattered geometry to InstancedMesh or mergeGeometries.`); errors++; }
}
console.log(`  Uninstanced mesh-like objects total: ${uninstancedCount}`);
if (!errors) console.log('  ✓ Uninstanced object counts within per-module budgets');

// ── 2. Count texture load calls ──────────────────────────────
const textureLoadMatches = src.match(/TextureLoader\(\)|\.load\s*\(\s*['"]|new THREE\.(?:CanvasTexture|DataTexture)\b/g) || []; // §90 canvas/data textures count too
const textureCount = textureLoadMatches.length;
console.log(`  Texture loads found: ${textureCount}`);
if (textureCount > MAX_TEXTURES) {
  console.error(`  ✗ BUDGET EXCEEDED: ${textureCount} texture loads > ${MAX_TEXTURES}`); // §90 failing, not advisory
  errors++;
} else {
  console.log(`  ✓ Texture load count within budget (≤${MAX_TEXTURES})`);
}

// ── 3. Detect lines longer than MAX_INLINE_STR_LEN ──────────
// A line > MAX_INLINE_STR_LEN chars almost always means baked geometry,
// base64 blobs, or minified data that belongs in an external asset file.
// (Excludes the intentional window.__elah QA debug object line.)
let longLineCount = 0;
lines.forEach((line, idx) => {
  if (line.length > MAX_INLINE_STR_LEN && !line.includes('window.__elah') && !line.includes('sceneStats') && !line.includes('faceshot')) {
    const preview = line.slice(0, 80).replace(/\r/g, '');
    console.warn(`  ⚠ Long line (${line.length} chars) at line ${idx + 1}: "${preview}…"`);
    longLineCount++;
    warnings++;
  }
});
if (longLineCount === 0) {
  console.log(`  ✓ No suspiciously long lines found (potential baked data blobs)`);
}

// ── 4. Check for direct document.write (security/perf red flag) ──
if (/document\.write\b/.test(src)) {
  console.error('  ✗ document.write() found in game.js — must be removed');
  errors++;
} else {
  console.log('  ✓ No document.write() calls');
}

// ── 5. Confirm AQE is present ────────────────────────────────
if (src.includes('AQE') && src.includes('DOWN_THRESH')) {
  console.log('  ✓ Adaptive Quality Engine (AQE) present');
} else {
  console.error('  ✗ AQE not found in game.js — patch_step1_adaptive_quality.js must be applied first');
  errors++;
}


// ── 6. Measured payload budgets (Phase 5, 2026-12-22) ─────────
// Thresholds are the measured baseline + small headroom, not targets.
// Browser baseline (Chromium SwiftShader, SW bypassed, ?q=low&nomusic):
// menu 38 requests / 3,397,263 encoded bytes before Phase 5.
function fileBytes(rel) { return fs.statSync(path.join(ROOT, rel)).size; }
function gzipBytes(rel) { return zlib.gzipSync(fs.readFileSync(path.join(ROOT, rel)), { level: 6 }).length; }
function budget(label, value, limit, unit = 'B') {
  const ok = value <= limit;
  console.log(`  ${ok ? '✓' : '✗'} ${label}: ${value.toLocaleString()} ${unit} (budget ≤${limit.toLocaleString()} ${unit})`);
  if (!ok) errors++;
  return ok;
}
// Static import graph from js/game.js (dynamic imports excluded on purpose:
// post-processing must stay out of the Low initial graph).
const graph = new Set();
(function walk(rel) {
  if (graph.has(rel)) return; graph.add(rel);
  const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  for (const m of text.matchAll(/^\s*(?:import|export)\s+(?:[^'"]*\s+from\s+)?['"]([^'"]+)['"]/gm)) { // §98 re-exports are graph edges
    let dep = m[1];
    if (dep === 'three') dep = 'vendor/three.module.min.js';
    else if (dep.startsWith('three/addons/')) dep = 'vendor/addons/' + dep.slice('three/addons/'.length);
    else if (dep.startsWith('.')) dep = path.posix.normalize(path.posix.join(path.posix.dirname(rel), dep));
    else continue;
    if (fs.existsSync(path.join(ROOT, dep))) walk(dep);
  }
})('js/game.js');
const shell = ['index.html', 'style.css', 'icon.svg', 'manifest.webmanifest', 'js/pwa.js', 'js/core/i18n.js', ...graph]; // §90 defer pwa.js + boot dynamic-import i18n.js are initial code too
// §101 boot waterfall: the five heaviest boot modules were discovered
// only after game.js downloaded/parsed. Preload exactly those (post
// chain, net.js and biome-kit stay lazy so Low/hidden-online/chapter
// costs are not paid up front); a stale preload wastes metered bytes.
{ const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const pre = [...idx.matchAll(/<link\s+rel="modulepreload"\s+href="([^"]+)"/g)].map(m => m[1]).sort();
  const want = ['./js/core/i18n.js', './vendor/addons/loaders/GLTFLoader.js', './vendor/addons/utils/BufferGeometryUtils.js', './vendor/addons/utils/SkeletonUtils.js', './vendor/three.module.min.js'].sort();
  if (JSON.stringify(pre) !== JSON.stringify(want)) { console.error('  ✗ modulepreload set drifted: ' + JSON.stringify(pre)); errors++; }
  else console.log('  ✓ modulepreload set is exactly the five boot modules'); }
const shellRaw = shell.reduce((n, f) => n + fileBytes(f), 0);
const shellGzip = shell.reduce((n, f) => n + gzipBytes(f), 0);
// +Book I procedural art/motifs, beta diagnostics, Yoruba: shell +~14KB raw,
// offset by deleting 165KB shared card JPGs from the bundle.
// +objective mechanics/boss patterns/procedural effort/perf diagnostics
// (2026-12-23): +~12KB raw/+~3KB gzip; precache budget below still passes.
// +Valley grounding/cloth silhouettes/story-skip a11y (2026-12-23):
// +~3.1KB raw/+~1.5KB gzip over prior ceiling; minimal raise only.
// +David/Goliath youth/rugged morphs, curl/beard hair shading, scar/skin
// paint (2026-12-23): +~5.7KB raw/+~1.4KB gzip; minimal raise only,
// no new assets/draw calls (shader work on the existing sculpted base).
// +Character-reference pass (2026-12-23): fine-curl/strand-beard/sleek hair
// shaders, Deborah/Esther translated dress, quieter armour, grounded versus
// in js/game.js (~+7.5KB raw); minimal raise only, no new assets/draw calls.
// +Leaderboard i18n + lb/mp dialog focus trap (2026-12-23): ~+2.5KB raw
// shell (Yoruba strings load lazily with i18n.js, outside the shell graph);
// minimal raise only, gzip ceiling unchanged and still passing.
// +Settings/angel/group aria-label i18n + aria-atomic live regions
// (2026-12-24): +~0.5KB raw/+~0.1KB gzip; minimal raise only.
// +Beta robustness/a11y (2026-12-24): paste-save import, session/next-goal
// localisation, WebGL context-loss + storage-failure recovery, pause
// objective recap, hazard-zone correctness, Valley brook reeds/stones:
// +~8.2KB raw/+~2.7KB gzip; minimal raise only, no new assets.
// +Accessibility batch (2026-12-24): 12px text floor, contrast pills,
// short-height menu, numeric FPS badge, menu focus, Yoruba draft label:
// +~5.6KB raw shell; minimal raise only, no new assets/requests.
// +Integrity/anti-freeze core batch (2026-12-24): save/group caps,
// NaN/Infinity guards in math/timers/input/growth: +~2.3KB raw.
// +Touch multi-touch/session summary + prefers-contrast (2026-12-24):
// net +~1.0KB raw/+~0.5KB gzip after dead-code reclaim; minimal raise.
// +P1-5 a11y leftovers (2026-12-24): MP mode radiogroup keyboard pattern,
// leaderboard tab semantics, level-card completed/locked/selected names,
// settings toggle label association: +~3.4KB raw/+~1.0KB gzip shell;
// minimal raise only, no new assets/requests.
// +Save-import integrity (2026-12-24): junk-key filtering before caps
// in js/core/save.js +231B raw; minimal raise only.
// +Level-card i18n + colour-vision tell shapes (2026-12-24): localized
// card state/lock dialog wiring + dashed/arc/square tell geometries in
// js/game.js +~1.8KB raw/+~0.8KB gzip; minimal raise only, no new
// assets/requests/draw calls. Yoruba strings stay lazy in i18n.js.
// +Partly-shipped close-out (2026-12-24): HUD Size slider/CSS scale,
// gamepad remap+invert-Y+left-stick camera, touch-action exemptions,
// narrator gate: +~12.4KB raw/+~3.5KB gzip shell (Yoruba strings lazy in
// i18n.js); minimal raise only, no new assets/requests/draw calls.
// +P0 beta report fields/diagnostics, save prominence, erase-all, Helmet
// finale hook (2026-12-24): +~5.1KB raw/+~1.8KB gzip shell; no new
// assets/requests/draw calls. Minimal raise only.
// +Collider-ownership/flow-guard/storage-persist (2026-12-24): +~0.7KB
// raw shell (biome-kit is lazy; game.js guard+persist only); minimal
// raise only, no new assets/requests/draw calls.
// +i18n/a11y completion (2026-12-24): all 288 dictionary keys wired to
// real surfaces, templated prompts, toast/caption/SR queues, in-game
// confirm dialog + first-run flash warning: +~15.4KB raw/+~5.1KB gzip
// shell (new Yorùbá draft strings lazy/precached in i18n.js); minimal
// raise only, no new assets/requests/draw calls.
// +Controls batch (2026-12-24): movement/camera remap, touch opacity,
// push/sprint hold-toggle, gyro guard/calibrate/sensitivity + settings
// rows: +~11.8KB raw/+~3.7KB gzip shell (Yoruba strings lazy in i18n.js);
// minimal raise only, no new assets/requests/draw calls.
// +Sprint-toggle gating + story/verse/boss framing i18n/a11y
// (2026-12-24): escape+moving latch helpers/wiring, 12 framing keys
// (Yoruba draft lazy in i18n.js), escape aria-label swap: +~2.9KB raw
// shell / +~4.5KB precache incl. dictionary; comment reclaim applied
// first. Minimal raise to measured total +~100B; no new
// assets/requests/draw calls. (Totals also absorb concurrent in-tree
// level-nav/save fixes, +~0.3KB shell.)
// +one-hand layouts/CSS/tap-attack + visible HUD/combat label i18n
// (EN/Yorùbá draft keys in lazy dictionary): +~4.1KB raw/+~1.0KB gzip
// shell, +~6.6KB precache incl. dictionary. Minimal raise to measured
// total +~100B; no new assets/requests/draw calls.
// +audit fixes (active endless time, challenge consume-once, import
// write check, hold honesty): +~0.7KB raw shell. Minimal raise.
// +audit batch (2026-12-24): endless-exit/overlay teardown, cross-tab
// save adoption, daily-key/fight-again, settings label click, SW
// precache-put guard: +~1.7KB raw shell after label-for reclaim.
// Minimal raise to measured +~100B; no new assets/requests/draw calls.
// +§41 (2026-12-24): instruction-string i18n wiring (145 net new keys;
// Yorùbá draft lazy/precached in i18n.js), hold-to-attack/auto-lock,
// settings reorder/first-run setup, text scaling, one-hand+large CSS,
// targetability/cross-tab fixes: +~21.6KB raw/+~4.9KB gzip shell,
// +~45.3KB precache incl. dictionary. No new files/assets/requests/
// draw calls. Minimal raise to measured total +~100B.
// +§42 (2026-12-24): audit fixes (interact queue, endless restart/banking,
// gamepad slider/select, hold disarm, HUD spirit/badge, peer projectiles,
// retry honesty): +~2.6KB raw/+~0.7KB gzip shell, +~2.4KB precache.
// No new files/assets/requests/draw calls. Minimal raise +~100B.
// +§43 (2026-12-24): one-hand zone tap/hold, beta draft/preview, FPS/AQE
// honesty, gyro/remap focus, modal repeat guard: +~1.2KB raw/+~0.3KB
// gzip shell, +~1.3KB precache. No new files/assets/requests/draw calls.
// +§44 (2026-12-24): Tier B i18n (75 keys), save quarantine/cross-tab,
// focus restoration, net seq/revision: +~5.0KB raw/+~1.4KB gzip shell.
// Hero GLB + post chain moved optional->critical precache (boot awaits
// hero; Medium/High dynamic-import post): critical +~1.75MB/9 files,
// optional ceiling tightened to icons/credits only. No new assets.
// +§45 (2026-12-24): preserved-save recovery UI/transaction, client
// projectile LOS, swap-safe remap, active-time/retry honesty, clip/PWA/
// beta-draft fixes, beta/win/level i18n (53 keys, Yorùbá draft lazy):
// +~20.7KB raw/+~6.3KB gzip shell, +~28.3KB precache incl. dictionary.
// No new assets/requests/draw calls. Minimal raise to measured +~100B.
// +§46 (2026-12-24): server/net batch client side — pairwise block/mute
// keys + migration, fresh-room seq baseline, projectile impact/rejected
// visual reconciliation, ambiguous/self chat-command refusal:
// +~1.9KB raw/+~0.6KB gzip shell, +~1.9KB precache. No new
// files/assets/requests/draw calls. Minimal raise to measured +~100B.
// +§47 (2026-12-24): client gameplay/beta/a11y/security batch — modal
// simulation/input holds + dialog stack/focus, endless reset-leak and
// modifier/weekly honesty, MP authority/corpse/bar/boss-death/blessing
// extract/timeout, preserved exact-copy race, dynamic-import retry,
// clip cap, leaderboard name/fetch/rank/level names, spoils pool merge:
// +~16.4KB raw/+~5.4KB gzip shell, +~16.4KB precache. No new
// files/assets/requests/draw calls. Minimal raise to measured +~100B.
// +§48 i18n batch (2026-12-24): boss-pattern/Samson/escape/growth-card
// instruction i18n (92 keys, Yorùbá draft lazy/precached in i18n.js),
// loadout action aria + remap/sprint/push-mode label fixes:
// +~4.8KB raw/+~1.4KB gzip shell, +~23.0KB precache incl. dictionary.
// No new files/assets/requests/draw calls. Minimal raise +~100B.
// +§49 audit batch: Adullam movement/teardown, SW pinned-hit/no-JS-mix,
// audio/WebGL recovery, prompt/caption/Kishon/SR a11y, erase/invite:
// +~2.7KB raw/+~0.8KB gzip shell, +~2.7KB precache. No new assets.
// +§50 audit batch: erase epoch/timeouts, early boot report, portrait/
// blur pause, pause unpause, resize redraw/DPR, Joshua bonus tracking,
// non-combat pools/copy: +~3.7KB raw/+~1.2KB gzip shell, +~4.1KB
// precache incl. 2 dictionary keys. No new assets/requests/draw calls.
// +§51 audit batch: flash-reduction sprites, growth/endless boss HUD,
// non-combat relic/covenant pools, execution/env/focus/angel fixes,
// boot-copy fallback, erase reprecache, 11 dictionary keys:
// +~3.3KB raw/+~1.1KB gzip shell, +~4.9KB precache incl. dictionary/SW.
// No new assets/requests/draw calls. Minimal raise to measured +~100B.
// +§52 audit batch: beta placeholders/triage identity, enclosed endless
// spawns, Stephen alone, cross-tab economy, urgent SR prompts, visible
// dialog focus, portrait Settings wrap, 1 dictionary key:
// +~1.8KB raw/+~0.5KB gzip shell, +~1.8KB precache. No new assets.
// Minimal raise to measured +~100B.
// +§53 audit batch: Daniel non-combat, display-level SR/recovery,
// non-combat labels/upgrade filter, actor GPU teardown, endless
// extraction phase + spawn depth cap: +~3.2KB raw/+~0.8KB gzip shell,
// +~3.2KB precache. No new assets/requests/draw calls; teardown
// reduces GPU memory. Minimal raise to measured +~100B.
// +§54 audit batch: spawn visibility, Jericho/Adullam caps, results
// spoils and dialog guards: +~0.6KB raw/+~0.1KB gzip shell/precache.
// No new assets/requests/draw calls. Minimal raise to measured +~100B.
budget('initial shell+code raw', shellRaw, 2291289); // §106 measured 2,291,189 audit fixes, code only
budget('initial shell+code gzip', shellGzip, 649822); // §106 measured 649,722
budget('initial static modules', graph.size, 20, 'files');
if ([...graph].some(f => f.includes('postprocessing'))) { console.error('  ✗ post-processing leaked into static import graph (Low must not download it)'); errors++; }
else console.log('  ✓ post-processing is dynamic-import only (Low initial graph excludes it)');
budget('hero model assets/hero2.glb', fileBytes('assets/hero2.glb'), 1800000);
// §98 first-playable transfer: shell understated boot cost because
// index.html preloads the hero GLB (awaited at boot, no fallback) and
// Medium/High dynamic-import the post chain at boot.
const POST_CHAIN = ['vendor/addons/postprocessing/EffectComposer.js', 'vendor/addons/postprocessing/RenderPass.js',
  'vendor/addons/postprocessing/ShaderPass.js', 'vendor/addons/postprocessing/UnrealBloomPass.js',
  'vendor/addons/postprocessing/Pass.js', 'vendor/addons/postprocessing/MaskPass.js',
  'vendor/addons/shaders/CopyShader.js', 'vendor/addons/shaders/LuminosityHighPassShader.js'];
budget('first-playable raw (shell + hero + post chain)', shellRaw + fileBytes('assets/hero2.glb') + POST_CHAIN.reduce((n, f) => n + fileBytes(f), 0), 4024149); // §106 measured 4,024,049, code only
// Hero triangles from GLB JSON chunk (index accessor counts).
try {
  const glb = fs.readFileSync(path.join(ROOT, 'assets/hero2.glb'));
  const jsonLen = glb.readUInt32LE(12);
  const gltf = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'));
  let tris = 0;
  for (const mesh of gltf.meshes || []) for (const prim of mesh.primitives || []) {
    const acc = gltf.accessors[prim.indices ?? prim.attributes.POSITION];
    tris += Math.floor(acc.count / 3);
  }
  budget('hero triangles', tris, 24000, 'tris');
} catch (e) { console.error('  ✗ hero GLB parse failed', e.message); errors++; }
// Level cards are unique procedural SVG generated in growth2.js (no JPG payload).
budget('growth2 card/biome/motif module', fileBytes('js/core/growth2.js'), 26000);
budget('biome-kit terrain/crowd module (lazy)', fileBytes('js/core/biome-kit.js'), 42000);
const music = fs.readdirSync(path.join(ROOT, 'audio')).filter(f => f.startsWith('music_'));
budget('music total (streamed per track, not initial)', music.reduce((n, f) => n + fileBytes('audio/' + f), 0), 4800000);
budget('music largest track', Math.max(...music.map(f => fileBytes('audio/' + f))), 950000);
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
// Phase 9: critical shell precache vs best-effort optional (hero/icons).
// Optional downloads happen after load+idle and never block first paint
// or the update itself, so they carry their own measured ceiling.
/* §86 reuse the builder parser: quote style must not shrink the
   measured precache, mutation is refused, and a missing entry fails
   instead of being silently filtered out of the budget. */
let precacheLists = { critical: [], optional: [] };
try { precacheLists = require('./sw_cache.js').precacheLists(sw); }
catch (e) { console.error('  ✗ precache parse failed:', e.message); errors++; }
const swList = (list) => list.filter(f => {
  if (fs.existsSync(path.join(ROOT, f))) return true;
  console.error(`  ✗ precache file missing: ${f}`); errors++; return false;
});
const precache = swList(precacheLists.critical);
budget('service-worker critical precache raw', precache.reduce((n, f) => n + fileBytes(f), 0), 4059080); // §106 measured 4,058,980 audit fixes, code only
budget('service-worker critical precache files', precache.length, 33, 'files'); // §44 +hero/post chain
const precacheOptional = swList(precacheLists.optional);
budget('service-worker optional precache raw (icons/credits, post-load)', precacheOptional.reduce((n, f) => n + fileBytes(f), 0), 51000); // §44 tightened: hero/post now critical
budget('service-worker optional precache files', precacheOptional.length, 4, 'files'); // §44 icons/credits only
if (fs.existsSync(path.join(ROOT, 'manifest.json'))) { console.error('  ✗ duplicate manifest.json returned'); errors++; }
else console.log('  ✓ single manifest (manifest.webmanifest)');
if (/assets\/(tex|mh|models|real)\//.test(src)) { console.error('  ✗ main game references realism-only asset dirs'); errors++; }
else console.log('  ✓ main game does not reference realism-only asset dirs');
if (/background-image:url\(assets\/art/.test(src)) { console.error('  ✗ level art is eager again'); errors++; }
else console.log('  ✓ level-card art is lazy (data-art + IntersectionObserver)');


// ── 7. Realism preview budgets (Phase 6, 2026-12-22) ─────────
// Before: every tier downloaded the same 94 requests / 11,203,779 B in
// Chromium (cache disabled), Low included. Low must stay genuinely low:
// resized textures, LOD models, no HDR, no post-processing modules.
{
  const realismSrc = fs.readFileSync(path.join(ROOT, 'js/realism.js'), 'utf8');
  const rGraph = new Set();
  (function walk(rel) {
    if (rGraph.has(rel)) return; rGraph.add(rel);
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const m of text.matchAll(/^\s*(?:import|export)\s+(?:[^'"]*\s+from\s+)?['"]([^'"]+)['"]/gm)) { // §98 re-exports are graph edges
      let dep = m[1];
      if (dep === 'three') dep = 'vendor/three.module.min.js';
      else if (dep.startsWith('three/addons/')) dep = 'vendor/addons/' + dep.slice('three/addons/'.length);
      else if (dep.startsWith('.')) dep = path.posix.normalize(path.posix.join(path.posix.dirname(rel), dep));
      else continue;
      if (fs.existsSync(path.join(ROOT, dep))) walk(dep);
    }
  })('js/realism.js');
  if ([...rGraph].some(f => f.includes('postprocessing') || f.includes('RGBELoader'))) {
    console.error('  ✗ realism post-processing/HDR leaked into static import graph (Low must not download it)'); errors++;
  } else console.log('  ✓ realism post-processing/HDR are dynamic-import only (Low excludes them)');
  const dirBytes = (rel) => {
    let n = 0;
    for (const e of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
      const p = path.join(rel, e.name);
      n += e.isDirectory() ? dirBytes(p) : fileBytes(p);
    }
    return n;
  };
  const shellBytes = fileBytes('realism.html') + fileBytes('realism.css');
  budget('realism gate shell (html+css, before explicit start)', shellBytes, 16000);
  const graphBytes = [...rGraph].reduce((n, f) => n + fileBytes(f), 0);
  const human = fileBytes('assets/real/mh/human_m.glb');
  const lowModels = ['namaqualand_boulder_02_lod1', 'namaqualand_boulder_05_lod1', 'namaqualand_stones_01', 'shrub_04']
    .reduce((n, m) => n + fileBytes(`assets/models/${m}.glb`), 0);
  const medModels = ['namaqualand_boulder_02', 'namaqualand_boulder_05', 'namaqualand_stones_01', 'shrub_04', 'dead_tree_trunk', 'namaqualand_boulder_02_lod1', 'namaqualand_boulder_05_lod1']
    .reduce((n, m) => n + fileBytes(`assets/models/${m}.glb`), 0);
  budget('realism Low textures (resized derivatives)', dirBytes('assets/realism-low'), 1500000);
  budget('realism Medium textures (resized derivatives)', dirBytes('assets/realism-med'), 2950000);
  budget('realism Low estimated initial payload', shellBytes + graphBytes + dirBytes('assets/realism-low') + lowModels + human, 5600000);
  budget('realism Medium estimated initial payload', shellBytes + graphBytes + dirBytes('assets/realism-med') + medModels + human + fileBytes('assets/real/mh/human_lo.glb'), 8000000);
  if (!/low:\s*\{[^}]*shadow: 0,[^}]*post: false/.test(realismSrc)) { console.error('  ✗ realism Low must have shadows off and post off'); errors++; }
  else console.log('  ✓ realism Low: shadows off, post off');
  if (!/hdr: false/.test(realismSrc.split('med:')[0])) { console.error('  ✗ realism Low must skip HDR'); errors++; }
  else console.log('  ✓ realism Low/Medium skip the HDR file');
}

// ── Summary ──────────────────────────────────────────────────
console.log('');
if (errors > 0) {
  console.error(`❌ PERFORMANCE BUDGET FAILED (${errors} error${errors > 1 ? 's' : ''}, ${warnings} warning${warnings !== 1 ? 's' : ''})`);
  process.exit(1);
} else if (warnings > 0) {
  console.log(`⚠ Performance budget PASSED with ${warnings} warning${warnings !== 1 ? 's' : ''} — review recommended`);
} else {
  console.log('✅ Performance budget PASSED — all checks within limits');
}

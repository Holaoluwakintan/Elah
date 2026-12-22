// ELAH honest project checks (Phase 1).
// These checks are expected to FAIL on known blockers until Phase 2 fixes them.
// A green run must mean the claims are true, not merely that files parse.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const errors = [];
const warnings = [];
const ok = [];
function check(name, condition, detail) {
  if (condition) ok.push(name);
  else errors.push(`${name}${detail ? ` — ${detail}` : ''}`);
}
function warn(name, condition, detail) {
  if (!condition) warnings.push(`${name}${detail ? ` — ${detail}` : ''}`);
}
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(ROOT, rel)); }

// 1. Parse every runtime JS file, including realism and feature gates.
const moduleFiles = ['js/game.js', 'js/realism.js', 'js/net.js', 'js/features.js', 'js/data/levels.js', 'js/data/feats.js'];
for (const rel of moduleFiles) {
  try { new vm.SourceTextModule(read(rel), { identifier: rel }); ok.push(`parse ${rel}`); }
  catch (e) { errors.push(`parse ${rel} — ${e.message}`); }
}
for (const rel of ['server.js', 'sw.js']) {
  try { new vm.Script(read(rel), { filename: rel }); ok.push(`parse ${rel}`); }
  catch (e) { errors.push(`parse ${rel} — ${e.message}`); }
}

// 2. Relative imports resolve; bare imports must be in the import map.
const indexHtml = read('index.html');
const importMapMatch = indexHtml.match(/<script type="importmap">([\s\S]*?)<\/script>/);
let importMap = {};
try { importMap = JSON.parse(importMapMatch[1]).imports || {}; } catch { errors.push('import map parses'); }
for (const rel of moduleFiles) {
  const src = read(rel);
  for (const m of src.matchAll(/from\s+['"]([^'"]+)['"]|import\s+['"]([^'"]+)['"]/g)) {
    const spec = m[1] || m[2];
    if (spec.startsWith('.')) {
      const target = path.normalize(path.join(path.dirname(rel), spec));
      check(`import ${rel} -> ${spec}`, exists(target), `missing ${target}`);
    } else {
      const mapped = Object.keys(importMap).some(k => spec === k || spec.startsWith(k));
      check(`import map covers ${spec} (from ${rel})`, mapped);
    }
  }
}

// 3. HTML IDs: unique, and JS $() references exist in the matching page.
function htmlIds(html) { return [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]); }
for (const page of ['index.html', 'realism.html']) {
  const ids = htmlIds(read(page));
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  check(`${page} IDs unique`, dup.length === 0, `duplicates: ${[...new Set(dup)].join(', ')}`);
}
const indexIds = new Set(htmlIds(indexHtml));
const gameJs = read('js/game.js');
// IDs created dynamically in JS (innerHTML templates) are not in index.html.
const dynamicIds = new Set([...gameJs.matchAll(/\bid=\\?["']([a-zA-Z0-9_-]+)\\?["']/g), ...gameJs.matchAll(/\.id\s*=\s*['"]([a-zA-Z0-9_-]+)['"]/g)].map(m => m[1]));
const missingIds = [...new Set([...gameJs.matchAll(/\$\('([a-zA-Z0-9_-]+)'\)/g)].map(m => m[1]))]
  .filter(id => !indexIds.has(id) && !dynamicIds.has(id));
check('game.js $() IDs exist in index.html or are created dynamically', missingIds.length === 0, `missing: ${missingIds.join(', ')}`);

// 4. No .screen nested inside another .screen (invisible covenant/relic bug).
{
  const stack = [];
  const nested = [];
  for (const m of indexHtml.matchAll(/<(\/?)div\b([^>]*)>/g)) {
    const closing = m[1] === '/';
    const attrs = m[2] || '';
    if (closing) { stack.pop(); continue; }
    const id = (attrs.match(/\bid="([^"]+)"/) || [])[1] || '';
    const cls = (attrs.match(/\bclass="([^"]+)"/) || [])[1] || '';
    const isScreen = cls.split(/\s+/).includes('screen');
    if (isScreen && stack.some(s => s.isScreen)) nested.push(`#${id} inside #${stack.filter(s => s.isScreen).pop().id}`);
    stack.push({ id, isScreen });
  }
  check('no .screen nested inside another .screen', nested.length === 0, nested.join('; '));
}

// 5. Level order: 12 unique keys, runs 1..12 exactly once.
const levelsJs = read('js/data/levels.js');
const orderBlock = levelsJs.split('];')[0];
const order = [...orderBlock.matchAll(/\{ key: '([^']+)', run: (\d+)/g)].map(m => ({ key: m[1], run: +m[2] }));
check('LEVEL_ORDER has 12 levels', order.length === 12, `found ${order.length}`);
check('LEVEL_ORDER keys unique', new Set(order.map(l => l.key)).size === order.length);
check('LEVEL_ORDER runs are 1..12 once each', JSON.stringify(order.map(l => l.run).sort((a, b) => a - b)) === JSON.stringify([1,2,3,4,5,6,7,8,9,10,11,12]));

// 6. Dynamic asset paths for every run: music and level art must exist.
const musicMap = {};
for (const m of gameJs.matchAll(/(\d+):'(l\d+)'/g)) musicMap[+m[1]] = m[2];
for (const { run } of order) {
  const track = musicMap[run] || `l${run}`;
  check(`music for run ${run}`, exists(`audio/music_${track}.mp3`), `missing audio/music_${track}.mp3`);
  check(`level art for run ${run}`, exists(`assets/art/l${run}.jpg`), `missing assets/art/l${run}.jpg`);
}
check('menu music exists', exists('audio/music_menu.mp3'));

// 7. Static asset references in HTML/CSS/JS exist.
{
  const refs = new Set();
  const sources = ['index.html', 'realism.html', 'style.css', 'realism.css', 'js/game.js', 'js/realism.js', 'sw.js', 'manifest.webmanifest'];
  for (const rel of sources) {
    const src = read(rel);
    for (const m of src.matchAll(/['"(\s]((?:assets|audio|vendor|js)\/[A-Za-z0-9_.\/-]+|icon\.svg|og\.jpg|manifest\.webmanifest|style\.css|realism\.css|credits\.html)['")\s]/g)) {
      refs.add(m[1]);
    }
  }
  const missing = [...refs].filter(r => !r.includes('${') && /\.[a-z0-9]+$/i.test(r) && !exists(r));
  check('static asset references exist', missing.length === 0, `missing: ${missing.join(', ')}`);
}

// 8. Arena schema is consistent (one format only).
{
  const usesOld = /\{\s*x0:/.test(gameJs);
  const usesNew = /\{\s*minX:/.test(gameJs);
  check('arena bounds use one schema', !(usesOld && usesNew), 'both {x0,x1,z0,z1} and {minX,maxX,minZ,maxZ} found');
}

// 9. Every STATS branch defines required numeric keys.
{
  const statsBlock = (gameJs.match(/let STATS = \(\) =>([\s\S]*?)\n\n\/\/ -+ input/) || [])[1] || '';
  const branches = statsBlock.split(/\?\s*\(\{/).slice(1).map(b => b.split('})')[0]);
  const required = ['maxHp', 'staff', 'sling', 'slingCd', 'spiritGain', 'wave'];
  const bad = [];
  branches.forEach((branch, i) => {
    for (const key of required) if (!new RegExp(`\\b${key}:`).test(branch)) bad.push(`branch ${i + 1} missing ${key}`);
  });
  check('STATS branches define required keys', branches.length >= 11 && bad.length === 0, bad.join('; ') || `branches=${branches.length}`);
}

// 10. Feats: every defined feat has an unlock call site.
{
  const featIds = [...read('js/data/feats.js').matchAll(/\bid:\s*'([^']+)'/g)].map(m => m[1]);
  const unlocked = new Set([...gameJs.matchAll(/unlockFeat\(['"]([^'"]+)['"]\)/g)].map(m => m[1]));
  for (const m of gameJs.matchAll(/FEAT_BY_RUN\s*=\s*\{([^}]+)\}/g)) for (const v of m[1].matchAll(/'([^']+)'/g)) unlocked.add(v[1]);
  const never = featIds.filter(id => !unlocked.has(id));
  check('every feat can unlock', never.length === 0, `never unlocked: ${never.join(', ')}`);
}

// 11. Online safety gates (Phase 0): client default off, server fail-closed.
{
  const features = read('js/features.js');
  check('online off by default in client', /devOnline/.test(features) && !/online:\s*true/.test(features));
  const server = read('server.js');
  check('server online requires ELAH_ONLINE=1', /ELAH_ONLINE === '1'/.test(server));
  check('server has no hardcoded HMAC fallback', !/HMAC_SECRET\s*=\s*process\.env\.[A-Z_]+\s*\|\|\s*['"][^'"]+['"]/.test(server));
}

// 12. Warnings: known quality issues that should not silently grow.
{
  const artHashes = new Map();
  const crypto = require('crypto');
  for (const { run } of order) {
    const p = path.join(ROOT, `assets/art/l${run}.jpg`);
    if (fs.existsSync(p)) {
      const h = crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex');
      if (!artHashes.has(h)) artHashes.set(h, []);
      artHashes.get(h).push(run);
    }
  }
  const dupArt = [...artHashes.values()].filter(v => v.length > 1);
  warn('level art unique per level', dupArt.length === 0, `shared art for runs: ${dupArt.map(v => v.join('/')).join(', ')}`);
  warn('single manifest file', !(exists('manifest.json') && exists('manifest.webmanifest')), 'manifest.json and manifest.webmanifest both exist');
}

console.log(`\n--- ELAH HONEST PROJECT CHECKS ---`);
console.log(`Passed: ${ok.length}`);
if (warnings.length) { console.log(`\nWarnings (${warnings.length}):`); warnings.forEach(w => console.log(`  ⚠ ${w}`)); }
if (errors.length) {
  console.log(`\nFailures (${errors.length}):`);
  errors.forEach(e => console.log(`  ✗ ${e}`));
  console.log('\n❌ Project checks failed. These are real blockers, not test noise.');
  process.exit(1);
}
console.log('\n✅ All project checks passed.');

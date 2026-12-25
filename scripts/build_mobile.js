// ============================================================
// ELAH WARRIOR — Mobile App Asset Bundler for Capacitor
// ============================================================
// Copies pure client runtime files into www/ for Android/iOS builds
// without copying node_modules, .git, scripts, or backend server code.
//
// Phase 6 realism decision (pending delight approval): the optional
// realism preview is WEB-ONLY for now. It is excluded from the mobile
// bundle consistently — page, CSS, script and every realism-only asset
// directory — and js/features.js hides its menu link in the native
// shell. Previously the bundle omitted realism.html/css but still
// shipped ~11 MB of realism assets and a broken link.
// ============================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { resolveBuildPaths } = require('./build_paths.js');
const { ROOT, OUT: WWW } = resolveBuildPaths(path.join(__dirname, '..'), 'www');
for (const a of process.argv.slice(2)) if (!['--check','--dev-qa'].includes(a)) { console.error(`✗ unknown argument: ${a}`); process.exit(1); }
const DEV_QA = process.argv.includes('--dev-qa'); // local QA builds only; public bundle strips QA gates
const { stripBundleFile, assertNoQa, assertFileParses } = require('./strip_qa.js');
// Exclusion rules are shared with build_web.js (one list, no drift):
// realism/dev provenance gate + internal working files. Mobile never
// takes the web builder's --include-realism-dev opt-in.
const bundleExclusions = require('./bundle_exclusions.js');
const { stampSwCache, verifySwCache } = require('./sw_cache.js');
const excluded = rel => bundleExclusions.excluded(rel);

const ROOT_FILES = [
  'index.html',
  'style.css',
  'credits.html',
  'sw.js',
  'manifest.webmanifest',
  'icon.svg',
  'og.jpg'
];
const DIRS = ['js', 'audio', 'assets', 'vendor'];


if (process.argv.includes('--check')) {
  const manifestPath = path.join(WWW, 'build-manifest.json');
  let bad = 0;
  let manifest;
  try {
    const st = fs.lstatSync(manifestPath);
    if (st.isSymbolicLink() || !st.isFile()) throw new Error('manifest is not a regular file');
    if (st.size > 1024 * 1024) throw new Error('manifest exceeds the 1 MiB manifest cap');
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (e) { console.error(`✗ www/build-manifest.json unusable: ${e.message}`); process.exit(1); }
  if (manifest.qaStripped !== true) { console.error('✗ www is not QA-stripped (dev-qa build?)'); bad++; }
  const expected = (manifest.files || []).map(f => f.path);
  const seen = new Set(), seenNorm = new Set();
  for (const rel of expected) {
    const key = typeof rel === 'string' ? rel.normalize('NFC').toLowerCase() : '';
    if (typeof rel !== 'string' || !rel || rel.startsWith('/') || rel.includes('\\') || rel.split('/').includes('..') || seen.has(rel) || seenNorm.has(key)) { console.error(`✗ unsafe/duplicate manifest path: ${rel}`); bad++; }
    seen.add(rel); seenNorm.add(key);
  }
  for (const rel of bundleExclusions.REQUIRED_SHELL_FILES) if (!seen.has(rel)) { console.error(`✗ required shell file missing: ${rel}`); bad++; }
  for (const f of manifest.files || []) if (bundleExclusions.REQUIRED_SHELL_FILES.includes(f.path) && !(f.bytes > 0)) { console.error(`✗ required shell file is empty: ${f.path}`); bad++; }
  const actual = [], dirs = [];
  (function walk(dir, base = '') {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)) {
      const rel = base ? `${base}/${e.name}` : e.name, full = path.join(dir, e.name), st = fs.lstatSync(full);
      if (st.isSymbolicLink() || (!st.isDirectory() && !st.isFile())) { console.error(`✗ symlink/special in www: ${rel}`); bad++; continue; }
      if (st.isDirectory()) { dirs.push(rel); walk(full, rel); }
      else if (rel !== 'build-manifest.json') actual.push(rel);
    }
  })(WWW);
  const expectedDirs = [...new Set(expected.flatMap(rel => rel.split('/').slice(0,-1).map((_,i)=>rel.split('/').slice(0,i+1).join('/'))))].sort();
  if (JSON.stringify(actual.sort()) !== JSON.stringify([...expected].sort())) { console.error('✗ www file list differs from manifest'); bad++; }
  if (JSON.stringify(dirs.sort()) !== JSON.stringify(expectedDirs)) { console.error('✗ www directory list differs from manifest'); bad++; }
  let total = 0;
  for (const f of manifest.files || []) {
    total += f.bytes || 0;
    const p = path.join(WWW, f.path); let st = null; try { st = fs.lstatSync(p); } catch {}
    if (!st || st.isSymbolicLink() || !st.isFile()) { console.error(`✗ not a regular file: ${f.path}`); bad++; continue; }
    if (bundleExclusions.forbiddenInBundle(f.path)) { console.error(`✗ forbidden file: ${f.path}`); bad++; }
    if (st.size !== f.bytes) { console.error(`✗ size mismatch: ${f.path}`); bad++; continue; }
    if (crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') !== f.sha256) { console.error(`✗ hash mismatch: ${f.path}`); bad++; }
    if (f.path.toLowerCase().replace(/[. ]+$/,'').endsWith('.js')) { try { assertNoQa(f.path, fs.readFileSync(p, 'utf8')); } catch (e) { console.error(`✗ ${e.message}`); bad++; } }
  }
  try { if (!verifySwCache(WWW)) { console.error('✗ sw.js cache hash does not match bundle content'); bad++; } } catch { bad++; }
  if (manifest.totalBytes !== total) { console.error('✗ manifest totalBytes mismatch'); bad++; }
  if ((manifest.files||[]).length > 2000 || total > 64*1024*1024) { console.error('✗ bundle exceeds server snapshot caps (2000 files / 64 MiB)'); bad++; } // §63
  if (bad) process.exit(1);
  console.log(`✓ www verified: ${manifest.files.length} files, ${(manifest.totalBytes / 1048576).toFixed(2)} MiB, version ${manifest.version}`);
  process.exit(0);
}

console.log('--- BUNDLING ELAH WARRIOR FOR MOBILE (www/) ---');
let plan;
try { plan = bundleExclusions.planBundleSource({ root: ROOT, rootFiles: ROOT_FILES, dirs: DIRS, isExcluded: excluded }); }
catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
{ // Same required shell as the web bundle (shared list, no drift).
  const planned = new Set(plan.files);
  const missing = bundleExclusions.REQUIRED_SHELL_FILES.filter(rel => !planned.has(rel));
  if (missing.length) { console.error(`✗ required shell file missing from bundle source: ${missing.join(', ')}`); process.exit(1); }
}
const TMP = bundleExclusions.prepareTmpOut(WWW);
let copiedFiles = 0, copiedBytes = 0;
try {
  for (const rel of plan.files) {
    const dest = path.join(TMP, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(ROOT, rel), dest);
    copiedFiles++; copiedBytes += fs.statSync(dest).size;
  }
  for (const f of ROOT_FILES) console.log(`✓ Copied ${f}`);
  for (const d of DIRS) console.log(`✓ Copied directory: ${d}/`);
  if (!DEV_QA) {
    for (const rel of ['js/game.js', 'js/features.js']) {
      const dest = path.join(TMP, rel);
      const before = fs.statSync(dest).size;
      fs.writeFileSync(dest, stripBundleFile(rel, fs.readFileSync(dest, 'utf8')));
      assertFileParses(dest); // stripped bundle must still parse
      assertNoQa(rel, fs.readFileSync(dest, 'utf8')); // and carry no QA gates
      copiedBytes += fs.statSync(dest).size - before;
    }
  }
  { const before = fs.statSync(path.join(TMP, 'sw.js')).size; stampSwCache(TMP); copiedBytes += fs.statSync(path.join(TMP, 'sw.js')).size - before; }
  // Required runtime files must be present.
  for (const f of ['index.html', 'style.css', 'js/game.js', 'js/pwa.js', 'manifest.webmanifest', 'assets/hero2.glb']) {
    if (!fs.existsSync(path.join(TMP, f))) throw new Error(`required mobile file missing from www/: ${f}`);
  }
  // Deterministic hash manifest (sorted, no timestamps): the same commit
  // rebuilds byte-identically and www/ can be verified before cap sync.
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const manifestFiles = [];
  (function walk(dir, base) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, base);
      else manifestFiles.push({ path: path.relative(base, p).split(path.sep).join('/'), bytes: fs.statSync(p).size, sha256: crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') });
    }
  })(TMP, TMP);
  // Defence in depth (parity with build_web): scan the WHOLE finished tree,
  // not a named few — nothing server-side, secret-shaped, hidden, realism/
  // dev, or internal may ship however it got into www/.
  for (const { path: rel } of manifestFiles) {
    if (!DEV_QA && rel.toLowerCase().replace(/[. ]+$/,'').endsWith('.js')) assertNoQa(rel, fs.readFileSync(path.join(TMP, rel), 'utf8'));
    if (bundleExclusions.forbiddenInBundle(rel)) throw new Error(`forbidden file in mobile bundle: ${rel}`);
  }
  if (fs.readFileSync(path.join(TMP, 'sw.js'), 'utf8').includes('__ELAH_CACHE_HASH__')) throw new Error('sw.js cache hash was not stamped');
  { const manifestText = JSON.stringify({ name: pkg.name, version: pkg.version, totalBytes: copiedBytes, qaStripped: !DEV_QA, files: manifestFiles }, null, 2) + '\n'; if (Buffer.byteLength(manifestText) > 1024 * 1024) throw new Error('build manifest exceeds the 1 MiB cap'); fs.writeFileSync(path.join(TMP, 'build-manifest.json'), manifestText); }
  bundleExclusions.commitTmpOut(TMP, WWW); // previous bundle survives any failure above
  var builtPkg = pkg;
} catch (e) {
  bundleExclusions.discardTmpOut(TMP);
  console.error(`✗ ${e.message}`); process.exit(1);
}
console.log(`✓ Mobile bundle: ${copiedFiles} files, ${(copiedBytes / 1048576).toFixed(2)} MiB, version ${builtPkg.version}`);
console.log(`✓ Realism preview excluded (web-only): ${plan.excludedFiles} files, ${(plan.excludedBytes / 1048576).toFixed(2)} MiB kept out`);
console.log(`QA gates ${DEV_QA ? 'RETAINED (dev-qa)' : 'stripped from public bundle'}`);
console.log('🎉 Mobile bundle ready at www/');

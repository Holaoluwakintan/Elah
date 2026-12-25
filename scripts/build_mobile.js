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
if (process.argv.includes('--check') && DEV_QA) { console.error('✗ --check verifies the public QA-stripped bundle; it cannot combine with --dev-qa'); process.exit(1); } // §89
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
  let manifest;
  try {
    manifest = JSON.parse(bundleExclusions.readRegularFileSync(manifestPath, 'www/build-manifest.json', 1024 * 1024).toString('utf8')); /* §82 no-follow bounded manifest read */
  } catch (e) { console.error(`✗ www/build-manifest.json unusable: ${e.message} (1 MiB manifest cap; regular file required)`); process.exit(1); }
  try {
    bundleExclusions.verifyBundleTree(WWW, manifest, { label: 'www', assertNoQa, verifySwCache });
  } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
  console.log(`✓ www verified: ${manifest.files.length} files, ${(manifest.totalBytes / 1048576).toFixed(2)} MiB, version ${manifest.version}`);
  process.exit(0);
}

console.log('--- BUNDLING ELAH WARRIOR FOR MOBILE (www/) ---');
const pkg = JSON.parse(bundleExclusions.readRegularFileSync(path.join(ROOT, 'package.json'), 'package.json', 256 * 1024).toString('utf8')); /* §82 read before copying; symlink/FIFO refuses */
if (typeof pkg.name !== 'string' || !pkg.name || pkg.name.length > 128 || typeof pkg.version !== 'string' || !pkg.version || pkg.version.length > 64) { console.error('✗ package.json name/version must be bounded strings'); process.exit(1); }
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
    bundleExclusions.copyPlannedFile(path.join(ROOT, rel), dest, plan.fileSizes.get(rel), rel); // §76 no plan->copy race
    copiedFiles++; copiedBytes += fs.statSync(dest).size;
  }
  bundleExclusions.assertRegularTree(TMP); // §80 guard before any strip/stamp read-write, not only before manifest
  for (const f of ROOT_FILES) console.log(`✓ Copied ${f}`);
  for (const d of DIRS) console.log(`✓ Copied directory: ${d}/`);
  if (!DEV_QA) {
    for (const rel of ['js/game.js', 'js/features.js']) {
      const dest = path.join(TMP, rel);
      const before = fs.statSync(dest).size;
      bundleExclusions.writeRegularFileSync(dest, stripBundleFile(rel, bundleExclusions.readRegularFileSync(dest, rel).toString('utf8')), rel); // §80 no-follow strip write
      assertFileParses(dest, bundleExclusions.readRegularFileSync(dest, rel).toString('utf8')); // §82 parse checked bytes
      assertNoQa(rel, bundleExclusions.readRegularFileSync(dest, rel).toString('utf8')); // and carry no QA gates
      copiedBytes += fs.statSync(dest).size - before;
    }
  }
  let cacheHash; { const before = fs.statSync(path.join(TMP, 'sw.js')).size; cacheHash = stampSwCache(TMP); copiedBytes += fs.statSync(path.join(TMP, 'sw.js')).size - before; }
  // Required runtime files must be present.
  for (const f of ['index.html', 'style.css', 'js/game.js', 'js/pwa.js', 'manifest.webmanifest', 'assets/hero2.glb']) {
    if (!fs.existsSync(path.join(TMP, f))) throw new Error(`required mobile file missing from www/: ${f}`);
  }
  // Deterministic hash manifest (sorted, no timestamps): the same commit
  // rebuilds byte-identically and www/ can be verified before cap sync.
  bundleExclusions.assertRegularTree(TMP); // §79 inner symlink swap refuses before manifest scan
  const manifestFiles = [];
  (function walk(dir, base) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, base);
      else { const rel = path.relative(base, p).split(path.sep).join('/'); const data = bundleExclusions.readRegularFileSync(p, rel); manifestFiles.push({ path: rel, bytes: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') }); } // §80 no-follow manifest hash
    }
  })(TMP, TMP);
  // Defence in depth (parity with build_web): scan the WHOLE finished tree,
  // not a named few — nothing server-side, secret-shaped, hidden, realism/
  // dev, or internal may ship however it got into www/.
  for (const { path: rel } of manifestFiles) {
    if (!DEV_QA && /\.(?:js|html?|svg)$/.test(rel.toLowerCase().replace(/[. ]+$/,''))) assertNoQa(rel, bundleExclusions.readRegularFileSync(path.join(TMP, rel), rel).toString('utf8'));
    if (bundleExclusions.forbiddenInBundle(rel)) throw new Error(`forbidden file in mobile bundle: ${rel}`);
  }
  if (bundleExclusions.readRegularFileSync(path.join(TMP, 'sw.js'), 'sw.js').toString('utf8').includes('__ELAH_CACHE_HASH__')) throw new Error('sw.js cache hash was not stamped');
  const manifest = { name: pkg.name, version: pkg.version, totalBytes: copiedBytes, cacheHash, qaStripped: !DEV_QA, files: manifestFiles };
  { const manifestText = JSON.stringify(manifest, null, 2) + '\n'; if (Buffer.byteLength(manifestText) > 1024 * 1024) throw new Error('build manifest exceeds the 1 MiB cap'); bundleExclusions.writeRegularFileSync(path.join(TMP, 'build-manifest.json'), manifestText, 'build-manifest.json', { create: true }); /* §80 manifest write cannot follow a planted symlink */ }
  bundleExclusions.assertRegularTree(TMP);
  if (!DEV_QA) bundleExclusions.verifyBundleTree(TMP, manifest, { label: 'www', assertNoQa, verifySwCache }); // §79 final-verify before commit
  bundleExclusions.commitTmpOut(TMP, WWW, { publicBundle: !DEV_QA }); // previous bundle survives any failure above; §88 public modes readable by serving user
  var builtPkg = pkg;
} catch (e) {
  bundleExclusions.discardTmpOut(TMP);
  console.error(`✗ ${e.message}`); process.exit(1);
}
console.log(`✓ Mobile bundle: ${copiedFiles} files, ${(copiedBytes / 1048576).toFixed(2)} MiB, version ${builtPkg.version}`);
console.log(`✓ Realism preview excluded (web-only): ${plan.excludedFiles} files, ${(plan.excludedBytes / 1048576).toFixed(2)} MiB kept out`);
console.log(`QA gates ${DEV_QA ? 'RETAINED (dev-qa)' : 'stripped from public bundle'}`);
console.log('🎉 Mobile bundle ready at www/');

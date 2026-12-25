// ELAH web/PWA release bundle (Phase 9): publish ONLY runtime web files.
// The old GitHub Pages workflow uploaded the whole repo (server, scripts,
// Android sources, docs). This builds dist-web/ from an allowlist and
// writes a deterministic build-manifest.json (sorted paths + SHA-256, no
// timestamps) so two builds of the same commit are byte-identical and
// verifiable: `node scripts/build_web.js --check` re-hashes dist-web/.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { resolveBuildPaths } = require('./build_paths.js');
const { ROOT, OUT } = resolveBuildPaths(path.join(__dirname, '..'), 'dist-web');

for (const a of process.argv.slice(2)) if (!['--check','--dev-qa','--include-realism-dev'].includes(a)) { console.error(`✗ unknown argument: ${a}`); process.exit(1); }
const INCLUDE_REALISM_DEV = process.argv.includes('--include-realism-dev');
const DEV_QA = process.argv.includes('--dev-qa'); // local QA builds only; public bundle strips QA gates
if (process.argv.includes('--check') && (DEV_QA || INCLUDE_REALISM_DEV)) { console.error('✗ --check verifies the public QA-stripped bundle; it cannot combine with --dev-qa/--include-realism-dev'); process.exit(1); } // §89 contradictory flags must not silently pass
if (INCLUDE_REALISM_DEV && !DEV_QA) { console.error('✗ --include-realism-dev requires --dev-qa (realism JS reads its dev query gate; a QA-stripped realism bundle cannot work)'); process.exit(1); } // §70 fail early, not in QA scan
const { stripBundleFile, assertNoQa, assertFileParses } = require('./strip_qa.js');
// Exclusion rules are shared with build_mobile.js (one list, no drift):
// realism/dev provenance gate + internal working files. See that module.
const bundleExclusions = require('./bundle_exclusions.js');
const { stampSwCache, verifySwCache } = require('./sw_cache.js');
const excluded = rel => bundleExclusions.excluded(rel, { includeRealismDev: INCLUDE_REALISM_DEV });
const ROOT_FILES = ['index.html', 'style.css', 'credits.html', ...(INCLUDE_REALISM_DEV ? ['realism.html', 'realism.css'] : []), 'sw.js', 'manifest.webmanifest', 'icon.svg', 'og.jpg'];
const DIRS = ['js', 'audio', 'assets', 'vendor'];

function assertNoSymlink(p, rel) { const st = fs.lstatSync(p); if (st.isSymbolicLink()) { console.error(`✗ symlink in web bundle source (refusing to follow): ${rel}`); process.exit(1); } if (!st.isFile() && !st.isDirectory()) { console.error(`✗ special file in web bundle source: ${rel}`); process.exit(1); } }
function sha256(file, rel = file) { return crypto.createHash('sha256').update(bundleExclusions.readRegularFileSync(file, rel)).digest('hex'); } // §80 no-follow manifest hash
function listFiles(dir, base = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(p, base));
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

if (process.argv.includes('--check')) {
  const manifestPath = path.join(OUT, 'build-manifest.json');
  let manifest;
  try {
    manifest = JSON.parse(bundleExclusions.readRegularFileSync(manifestPath, 'dist-web/build-manifest.json', 1024 * 1024).toString('utf8')); /* §82 no-follow bounded manifest read */
  } catch (e) {
    console.error(`✗ ${e.code === 'ENOENT' ? 'dist-web/build-manifest.json missing — run node scripts/build_web.js first' : e.message + ' (1 MiB manifest cap; regular file required)'}`);
    process.exit(1);
  }
  try {
    bundleExclusions.verifyBundleTree(OUT, manifest, { label: 'dist-web', assertNoQa, verifySwCache });
  } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
  console.log(`✓ dist-web verified: ${manifest.files.length} files, ${(manifest.totalBytes / 1048576).toFixed(2)} MiB, version ${manifest.version}`);
  process.exit(0);
}
const pkg = JSON.parse(bundleExclusions.readRegularFileSync(path.join(ROOT, 'package.json'), 'package.json', 256 * 1024).toString('utf8')); /* §82 package.json symlink/FIFO must not leak or hang */
if (typeof pkg.name !== 'string' || !pkg.name || pkg.name.length > 128 || typeof pkg.version !== 'string' || !pkg.version || pkg.version.length > 64) { console.error('✗ package.json name/version must be bounded strings'); process.exit(1); }

let plan;
try { plan = bundleExclusions.planBundleSource({ root: ROOT, rootFiles: ROOT_FILES, dirs: DIRS, isExcluded: excluded }); }
catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
{ // Never emit a bundle --check / the server would refuse as shell-less.
  const planned = new Set(plan.files);
  const missing = bundleExclusions.REQUIRED_SHELL_FILES.filter(rel => !planned.has(rel));
  if (missing.length) { console.error(`✗ required shell file missing from bundle source: ${missing.join(', ')}`); process.exit(1); }
}
const TMP = bundleExclusions.prepareTmpOut(OUT);
try {
  let files = 0, bytes = 0;
  for (const rel of plan.files) {
    const dest = path.join(TMP, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    bundleExclusions.copyPlannedFile(path.join(ROOT, rel), dest, plan.fileSizes.get(rel), rel); files++; bytes += plan.fileSizes.get(rel); // §76 no plan->copy race
  }
  bundleExclusions.assertRegularTree(TMP); // §80 guard before any strip/stamp read-write, not only before manifest
  if (!DEV_QA) {
    for (const rel of ['js/game.js', 'js/features.js']) {
      const dest = path.join(TMP, rel);
      const before = fs.statSync(dest).size;
      bundleExclusions.writeRegularFileSync(dest, stripBundleFile(rel, bundleExclusions.readRegularFileSync(dest, rel).toString('utf8')), rel); // §80 no-follow strip write
      assertFileParses(dest, bundleExclusions.readRegularFileSync(dest, rel).toString('utf8')); // §82 parse checked bytes, not a re-opened path
      assertNoQa(rel, bundleExclusions.readRegularFileSync(dest, rel).toString('utf8')); // and carry no QA gates
      bytes += fs.statSync(dest).size - before;
    }
  }
  let cacheHash; { const before = fs.statSync(path.join(TMP, 'sw.js')).size; cacheHash = stampSwCache(TMP); bytes += fs.statSync(path.join(TMP, 'sw.js')).size - before; }
  // Defence in depth: nothing server-side may ever enter the web bundle.
  for (const rel of listFiles(TMP)) {
    if (!DEV_QA && /\.(?:js|html?|svg)$/.test(rel.toLowerCase().replace(/[. ]+$/,''))) assertNoQa(rel, bundleExclusions.readRegularFileSync(path.join(TMP, rel), rel).toString('utf8'));
    if (bundleExclusions.forbiddenInBundle(rel, { includeRealismDev: INCLUDE_REALISM_DEV })) {
      throw new Error(`forbidden file in web bundle: ${rel}`);
    }
  }
  bundleExclusions.assertRegularTree(TMP); // §79 inner symlink swap refuses before manifest scan
  const manifest = {
    name: pkg.name, version: pkg.version, totalBytes: bytes, cacheHash, realismIncluded: INCLUDE_REALISM_DEV, qaStripped: !DEV_QA,
    files: listFiles(TMP).map(rel => ({ path: rel, bytes: fs.statSync(path.join(TMP, rel)).size, sha256: sha256(path.join(TMP, rel), rel) })),
  };
  { const manifestText = JSON.stringify(manifest, null, 2) + '\n'; if (Buffer.byteLength(manifestText) > 1024 * 1024) throw new Error('build manifest exceeds the 1 MiB server cap'); bundleExclusions.writeRegularFileSync(path.join(TMP, 'build-manifest.json'), manifestText, 'build-manifest.json', { create: true }); /* §80 manifest write cannot follow a planted symlink */ }
  bundleExclusions.assertRegularTree(TMP);
  if (!DEV_QA) bundleExclusions.verifyBundleTree(TMP, manifest, { label: 'dist-web', assertNoQa, verifySwCache }); // §79 final-verify before commit
  bundleExclusions.commitTmpOut(TMP, OUT, { publicBundle: !DEV_QA }); // previous bundle survives any failure above; §88 public modes readable by serving user
  var builtFiles = files, builtBytes = bytes;
} catch (e) {
  bundleExclusions.discardTmpOut(TMP);
  console.error(`✗ ${e.message}`); process.exit(1);
}
console.log(`✓ Web bundle: ${builtFiles} files, ${(builtBytes / 1048576).toFixed(2)} MiB, version ${pkg.version} -> dist-web/ (allowlist only; realism ${INCLUDE_REALISM_DEV ? 'DEV-ONLY included' : 'excluded pending provenance'}; QA gates ${DEV_QA ? 'RETAINED (dev-qa)' : 'stripped'})`);

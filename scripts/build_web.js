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
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

for (const a of process.argv.slice(2)) if (!['--check','--dev-qa','--include-realism-dev'].includes(a)) { console.error(`✗ unknown argument: ${a}`); process.exit(1); }
const INCLUDE_REALISM_DEV = process.argv.includes('--include-realism-dev');
const DEV_QA = process.argv.includes('--dev-qa'); // local QA builds only; public bundle strips QA gates
const { stripBundleFile, assertNoQa, assertFileParses } = require('./strip_qa.js');
// Exclusion rules are shared with build_mobile.js (one list, no drift):
// realism/dev provenance gate + internal working files. See that module.
const bundleExclusions = require('./bundle_exclusions.js');
const { stampSwCache, verifySwCache } = require('./sw_cache.js');
const excluded = rel => bundleExclusions.excluded(rel, { includeRealismDev: INCLUDE_REALISM_DEV });
const ROOT_FILES = ['index.html', 'style.css', 'credits.html', ...(INCLUDE_REALISM_DEV ? ['realism.html', 'realism.css'] : []), 'sw.js', 'manifest.webmanifest', 'icon.svg', 'og.jpg'];
const DIRS = ['js', 'audio', 'assets', 'vendor'];

function assertNoSymlink(p, rel) { const st = fs.lstatSync(p); if (st.isSymbolicLink()) { console.error(`✗ symlink in web bundle source (refusing to follow): ${rel}`); process.exit(1); } if (!st.isFile() && !st.isDirectory()) { console.error(`✗ special file in web bundle source: ${rel}`); process.exit(1); } }
function sha256(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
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
  let manifestStat = null; try { manifestStat = fs.lstatSync(manifestPath); } catch { /* missing below */ }
  if (!manifestStat) { console.error('✗ dist-web/build-manifest.json missing — run node scripts/build_web.js first'); process.exit(1); }
  if (manifestStat.isSymbolicLink() || !manifestStat.isFile()) { console.error('✗ dist-web/build-manifest.json is not a regular file'); process.exit(1); }
  if (manifestStat.size > 1024 * 1024) { console.error('✗ dist-web/build-manifest.json exceeds the 1 MiB manifest cap'); process.exit(1); }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const actual = listFiles(OUT).filter(f => f !== 'build-manifest.json');
  const expected = (manifest.files || []).map(f => f.path);
  // Manifest paths are untrusted input to --check: reject escapes/dupes
  // before any of them is read or hashed.
  const seenPaths = new Set(), seenNormPaths = new Set();
  for (const rel of expected) {
    const normKey = typeof rel === 'string' ? rel.normalize('NFC').toLowerCase() : '';
    if (typeof rel !== 'string' || !rel || rel.startsWith('/') || rel.includes('\\') || rel.split('/').includes('..') || seenPaths.has(rel) || seenNormPaths.has(normKey)) {
      console.error(`✗ unsafe/duplicate manifest path: ${rel}`); process.exit(1);
    }
    seenPaths.add(rel); seenNormPaths.add(normKey);
  }
  // Exact tree: an extra empty directory is drift too.
  const listDirs = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => e.isDirectory()).flatMap(e => {
      const rel = path.relative(base, path.join(dir, e.name)).split(path.sep).join('/');
      return [rel, ...listDirs(path.join(dir, e.name), base)];
    }).sort();
  const expectedDirs = [...new Set(expected.flatMap(rel => {
    const parts = rel.split('/').slice(0, -1);
    return parts.map((_, i) => parts.slice(0, i + 1).join('/'));
  }))].sort();
  let bad = 0;
  // --check is the public-bundle gate: a dev-qa / realism-dev build must
  // not print "verified" here even though its hashes are self-consistent.
  if (manifest.qaStripped !== true) { console.error('✗ dist-web is not QA-stripped (dev-qa build?)'); bad++; }
  if (manifest.realismIncluded === true) { console.error('✗ dist-web includes realism dev files'); bad++; }
  if (JSON.stringify(actual) !== JSON.stringify([...expected].sort())) { console.error('✗ dist-web file list differs from manifest'); bad++; }
  // Required shell parity with server verification: a self-consistent
  // manifest that omits shell files is still not a working bundle.
  for (const rel of bundleExclusions.REQUIRED_SHELL_FILES) {
    if (!seenPaths.has(rel)) { console.error(`✗ required shell file missing from bundle: ${rel}`); bad++; }
  }
  for (const f of manifest.files || []) if (bundleExclusions.REQUIRED_SHELL_FILES.includes(f.path) && !(f.bytes > 0)) { console.error(`✗ required shell file is empty: ${f.path}`); bad++; }
  if (JSON.stringify(listDirs(OUT)) !== JSON.stringify(expectedDirs)) { console.error('✗ dist-web directory list differs from manifest'); bad++; }
  let total = 0;
  for (const f of manifest.files || []) {
    const p = path.join(OUT, f.path);
    total += f.bytes || 0;
    let st = null; try { st = fs.lstatSync(p); } catch { /* missing below */ }
    if (!st || st.isSymbolicLink() || !st.isFile()) { console.error(`✗ not a regular file (symlink/special/missing): ${f.path}`); bad++; continue; }
    if (bundleExclusions.forbiddenInBundle(f.path)) { console.error(`✗ forbidden file in bundle: ${f.path}`); bad++; }
    if (st.size !== f.bytes) { console.error(`✗ size mismatch: ${f.path}`); bad++; continue; } // size before hash: never read oversized file
    if (sha256(p) !== f.sha256) { console.error(`✗ hash mismatch: ${f.path}`); bad++; }
  }
  if (manifest.totalBytes !== total) { console.error('✗ manifest totalBytes mismatch'); bad++; }
  if ((manifest.files||[]).length > 2000 || total > 64*1024*1024) { console.error('✗ bundle exceeds server snapshot caps (2000 files / 64 MiB)'); bad++; } // §63
  try { if (!verifySwCache(OUT)) { console.error('✗ sw.js cache hash does not match bundle content'); bad++; } } catch { bad++; }
  if (manifest.qaStripped) {
    for (const rel of expected.filter(f => f.toLowerCase().replace(/[. ]+$/,'').endsWith('.js'))) {
      try { assertNoQa(rel, fs.readFileSync(path.join(OUT, rel), 'utf8')); }
      catch (e) { console.error(`✗ ${e.message}`); bad++; }
    }
  }
  if (bad) process.exit(1);
  console.log(`✓ dist-web verified: ${manifest.files.length} files, ${(manifest.totalBytes / 1048576).toFixed(2)} MiB, version ${manifest.version}`);
  process.exit(0);
}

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
    fs.copyFileSync(path.join(ROOT, rel), dest); files++; bytes += fs.statSync(dest).size;
  }
  if (!DEV_QA) {
    for (const rel of ['js/game.js', 'js/features.js']) {
      const dest = path.join(TMP, rel);
      const before = fs.statSync(dest).size;
      fs.writeFileSync(dest, stripBundleFile(rel, fs.readFileSync(dest, 'utf8')));
      assertFileParses(dest); // stripped bundle must still parse
      assertNoQa(rel, fs.readFileSync(dest, 'utf8')); // and carry no QA gates
      bytes += fs.statSync(dest).size - before;
    }
  }
  { const before = fs.statSync(path.join(TMP, 'sw.js')).size; stampSwCache(TMP); bytes += fs.statSync(path.join(TMP, 'sw.js')).size - before; }
  // Defence in depth: nothing server-side may ever enter the web bundle.
  for (const rel of listFiles(TMP)) {
    if (!DEV_QA && rel.toLowerCase().replace(/[. ]+$/,'').endsWith('.js')) assertNoQa(rel, fs.readFileSync(path.join(TMP, rel), 'utf8'));
    if (bundleExclusions.forbiddenInBundle(rel, { includeRealismDev: INCLUDE_REALISM_DEV })) {
      throw new Error(`forbidden file in web bundle: ${rel}`);
    }
  }
  const manifest = {
    name: pkg.name, version: pkg.version, totalBytes: bytes, realismIncluded: INCLUDE_REALISM_DEV, qaStripped: !DEV_QA,
    files: listFiles(TMP).map(rel => ({ path: rel, bytes: fs.statSync(path.join(TMP, rel)).size, sha256: sha256(path.join(TMP, rel)) })),
  };
  { const manifestText = JSON.stringify(manifest, null, 2) + '\n'; if (Buffer.byteLength(manifestText) > 1024 * 1024) throw new Error('build manifest exceeds the 1 MiB server cap'); fs.writeFileSync(path.join(TMP, 'build-manifest.json'), manifestText); }
  bundleExclusions.commitTmpOut(TMP, OUT); // previous bundle survives any failure above
  var builtFiles = files, builtBytes = bytes;
} catch (e) {
  bundleExclusions.discardTmpOut(TMP);
  console.error(`✗ ${e.message}`); process.exit(1);
}
console.log(`✓ Web bundle: ${builtFiles} files, ${(builtBytes / 1048576).toFixed(2)} MiB, version ${pkg.version} -> dist-web/ (allowlist only; realism ${INCLUDE_REALISM_DEV ? 'DEV-ONLY included' : 'excluded pending provenance'}; QA gates ${DEV_QA ? 'RETAINED (dev-qa)' : 'stripped'})`);

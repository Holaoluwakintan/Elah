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

const ROOT = path.join(__dirname, '..');
const DEV_QA = process.argv.includes('--dev-qa'); // local QA builds only; public bundle strips QA gates
const { stripBundleFile, assertNoQa, assertFileParses } = require('./strip_qa.js');
// Exclusion rules are shared with build_web.js (one list, no drift):
// realism/dev provenance gate + internal working files. Mobile never
// takes the web builder's --include-realism-dev opt-in.
const bundleExclusions = require('./bundle_exclusions.js');
const { stampSwCache } = require('./sw_cache.js');
const excluded = rel => bundleExclusions.excluded(rel);
const WWW  = path.join(ROOT, 'www');

let copiedFiles = 0, copiedBytes = 0, excludedFiles = 0, excludedBytes = 0;
function copyDirRecursive(src, dest, relBase) {
  if (!fs.existsSync(src)) return;
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) {
      if (excluded(rel) || excluded(rel + '/')) continue; // never followed, never shipped
      console.error(`✗ symlink in mobile bundle source (refusing to follow): ${rel}`); process.exit(1);
    }
    if (excluded(rel) || excluded(rel + '/')) {
      // Count what was kept out so the saving is visible in build logs.
      const count = (p) => {
        const st = fs.statSync(p);
        if (st.isDirectory()) fs.readdirSync(p).forEach(n => count(path.join(p, n)));
        else { excludedFiles++; excludedBytes += st.size; }
      };
      count(srcPath);
      continue;
    }
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath, rel);
    } else if (!entry.isFile()) {
      console.error(`✗ special file in mobile bundle source: ${rel}`); process.exit(1);
    } else {
      fs.copyFileSync(srcPath, destPath);
      copiedFiles++; copiedBytes += fs.statSync(srcPath).size;
    }
  }
}

console.log('--- BUNDLING ELAH WARRIOR FOR MOBILE (www/) ---');

if (fs.existsSync(WWW)) {
  fs.rmSync(WWW, { recursive: true, force: true });
}
fs.mkdirSync(WWW, { recursive: true });

// Copy root client files (realism.html/realism.css deliberately absent)
const ROOT_FILES = [
  'index.html',
  'style.css',
  'credits.html',
  'sw.js',
  'manifest.webmanifest',
  'icon.svg',
  'og.jpg'
];

for (const f of ROOT_FILES) {
  const p = path.join(ROOT, f);
  if (fs.existsSync(p) && !excluded(f)) {
    if (fs.lstatSync(p).isSymbolicLink()) { console.error(`✗ symlink in mobile bundle source (refusing to follow): ${f}`); process.exit(1); }
    fs.copyFileSync(p, path.join(WWW, f));
    copiedFiles++; copiedBytes += fs.statSync(p).size;
    console.log(`✓ Copied ${f}`);
  }
}

// Copy runtime client directories (realism-only paths excluded above)
const DIRS = ['js', 'audio', 'assets', 'vendor'];
for (const d of DIRS) {
  const srcDir = path.join(ROOT, d);
  const destDir = path.join(WWW, d);
  if (fs.existsSync(srcDir)) {
    if (fs.lstatSync(srcDir).isSymbolicLink()) { console.error(`✗ symlink in mobile bundle source (refusing to follow): ${d}`); process.exit(1); }
    copyDirRecursive(srcDir, destDir, d);
    console.log(`✓ Copied directory: ${d}/`);
  }
}

if (!DEV_QA) {
  for (const rel of ['js/game.js', 'js/features.js']) {
    const dest = path.join(WWW, rel);
    const before = fs.statSync(dest).size;
    fs.writeFileSync(dest, stripBundleFile(rel, fs.readFileSync(dest, 'utf8')));
    assertFileParses(dest); // stripped bundle must still parse
    assertNoQa(rel, fs.readFileSync(dest, 'utf8')); // and carry no QA gates
    copiedBytes += fs.statSync(dest).size - before;
  }
}
{ const before=fs.statSync(path.join(WWW,'sw.js')).size; stampSwCache(WWW); copiedBytes+=fs.statSync(path.join(WWW,'sw.js')).size-before; }
// Required runtime files must be present.
for (const f of ['index.html', 'style.css', 'js/game.js', 'js/pwa.js', 'manifest.webmanifest', 'assets/hero2.glb']) {
  if (!fs.existsSync(path.join(WWW, f))) { console.error(`✗ required mobile file missing from www/: ${f}`); process.exit(1); }
}
// Deterministic hash manifest (sorted, no timestamps): the same commit
// rebuilds byte-identically and www/ can be verified before cap sync.
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const manifestFiles = [];
(function walk(dir, base) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base);
    else manifestFiles.push({ path: path.relative(base, p).split(path.sep).join('/'), bytes: fs.statSync(p).size, sha256: crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') });
  }
})(WWW, WWW);
// Defence in depth (parity with build_web): scan the WHOLE finished tree,
// not a named few — nothing server-side, secret-shaped, hidden, realism/
// dev, or internal may ship however it got into www/.
for (const { path: rel } of manifestFiles) {
  if (bundleExclusions.forbiddenInBundle(rel)) {
    console.error(`✗ forbidden file in mobile bundle: ${rel}`); process.exit(1);
  }
}
fs.writeFileSync(path.join(WWW, 'build-manifest.json'), JSON.stringify({ name: pkg.name, version: pkg.version, totalBytes: copiedBytes, qaStripped: !DEV_QA, files: manifestFiles }, null, 2) + '\n');
console.log(`✓ Mobile bundle: ${copiedFiles} files, ${(copiedBytes / 1048576).toFixed(2)} MiB, version ${pkg.version}`);
console.log(`✓ Realism preview excluded (web-only): ${excludedFiles} files, ${(excludedBytes / 1048576).toFixed(2)} MiB kept out`);
console.log(`QA gates ${DEV_QA ? 'RETAINED (dev-qa)' : 'stripped from public bundle'}`);
console.log('🎉 Mobile bundle ready at www/');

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

const ROOT = path.join(__dirname, '..');
const WWW  = path.join(ROOT, 'www');

// Paths (relative to repo root, posix-style) never copied to mobile.
const EXCLUDE_PREFIXES = [
  'realism.html',
  'realism.css',
  'js/realism.js',
  'assets/tex/',
  'assets/mh/',
  'assets/models/',
  'assets/real/',
  'assets/realism-low/',
  'assets/realism-med/',
];
function excluded(rel) {
  const r = rel.split(path.sep).join('/');
  return EXCLUDE_PREFIXES.some(p => r === p || r.startsWith(p));
}

let copiedFiles = 0, copiedBytes = 0, excludedFiles = 0, excludedBytes = 0;
function copyDirRecursive(src, dest, relBase) {
  if (!fs.existsSync(src)) return;
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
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
    copyDirRecursive(srcDir, destDir, d);
    console.log(`✓ Copied directory: ${d}/`);
  }
}

console.log(`✓ Mobile bundle: ${copiedFiles} files, ${(copiedBytes / 1048576).toFixed(2)} MiB`);
console.log(`✓ Realism preview excluded (web-only): ${excludedFiles} files, ${(excludedBytes / 1048576).toFixed(2)} MiB kept out`);
console.log('🎉 Mobile bundle ready at www/');

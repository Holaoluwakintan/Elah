// ELAH web/PWA release bundle (Phase 9): publish ONLY runtime web files.
// The old GitHub Pages workflow uploaded the whole repo (server, scripts,
// Android sources, docs). This builds dist-web/ from an allowlist and
// writes a deterministic build-manifest.json (sorted paths + SHA-256, no
// timestamps) so two builds of the same commit are byte-identical and
// verifiable: `node scripts/build_web.js --check` re-hashes dist-web/.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist-web');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

const INCLUDE_REALISM_DEV = process.argv.includes('--include-realism-dev');
const DEV_QA = process.argv.includes('--dev-qa'); // local QA builds only; public bundle strips QA gates
const { stripBundleFile, assertNoQa, assertFileParses } = require('./strip_qa.js');
const ROOT_FILES = ['index.html', 'style.css', 'credits.html', ...(INCLUDE_REALISM_DEV ? ['realism.html', 'realism.css'] : []), 'sw.js', 'manifest.webmanifest', 'icon.svg', 'og.jpg'];
const DIRS = ['js', 'audio', 'assets', 'vendor'];
// Provenance gate: realism-only files have no complete per-file licence
// record (docs/REALISM-ASSET-PROVENANCE.md), so the default public bundle
// excludes the whole preview. --include-realism-dev is local-only.
const REALISM_EXCLUDE_PREFIXES = ['js/realism.js', 'js/realism-gate.js', 'js/procedural-preview.js', 'js/core/procedural-actor.js', 'js/dev-arena.js', 'js/moderation-dev.js', 'dev-arena.html', 'character-compare.html', 'js/character-compare.js', 'realism-replacement.html', 'moderation-dev.html', 'moderation-dev.css', 'assets/procedural/', 'assets/cc0-prototypes/', 'assets/tex/', 'assets/mh/', 'assets/models/', 'assets/real/', 'assets/realism-low/', 'assets/realism-med/'];
const excluded = rel => !INCLUDE_REALISM_DEV && REALISM_EXCLUDE_PREFIXES.some(p => rel === p || rel.startsWith(p));
// Internal working files inside runtime dirs must never ship (Phase 10):
// the narrator recording script is production notes, not game content.
const EXCLUDE_FILES = new Set(['audio/narration/narrator_script.txt']);

function sha256(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
function listFiles(dir, base = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(p, base));
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

if (process.argv.includes('--check')) {
  const manifestPath = path.join(OUT, 'build-manifest.json');
  if (!fs.existsSync(manifestPath)) { console.error('✗ dist-web/build-manifest.json missing — run node scripts/build_web.js first'); process.exit(1); }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const actual = listFiles(OUT).filter(f => f !== 'build-manifest.json');
  const expected = manifest.files.map(f => f.path);
  let bad = 0;
  if (JSON.stringify(actual) !== JSON.stringify(expected)) { console.error('✗ dist-web file list differs from manifest'); bad++; }
  for (const f of manifest.files) {
    const p = path.join(OUT, f.path);
    if (!fs.existsSync(p) || sha256(p) !== f.sha256 || fs.statSync(p).size !== f.bytes) { console.error(`✗ hash/size mismatch: ${f.path}`); bad++; }
  }
  if (manifest.qaStripped) {
    for (const rel of ['js/game.js', 'js/features.js']) {
      try { assertNoQa(rel, fs.readFileSync(path.join(OUT, rel), 'utf8')); }
      catch (e) { console.error(`✗ ${e.message}`); bad++; }
    }
  }
  if (bad) process.exit(1);
  console.log(`✓ dist-web verified: ${manifest.files.length} files, ${(manifest.totalBytes / 1048576).toFixed(2)} MiB, version ${manifest.version}`);
  process.exit(0);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
let files = 0, bytes = 0;
for (const f of ROOT_FILES) {
  const src = path.join(ROOT, f);
  if (!fs.existsSync(src)) { console.error(`✗ required web file missing: ${f}`); process.exit(1); }
  fs.copyFileSync(src, path.join(OUT, f)); files++; bytes += fs.statSync(src).size;
}
for (const d of DIRS) {
  const srcDir = path.join(ROOT, d);
  for (const rel of listFiles(srcDir)) {
    if (EXCLUDE_FILES.has(`${d}/${rel}`) || excluded(`${d}/${rel}`)) continue;
    const dest = path.join(OUT, d, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(srcDir, rel), dest); files++; bytes += fs.statSync(dest).size;
  }
}
if (!DEV_QA) {
  for (const rel of ['js/game.js', 'js/features.js']) {
    const dest = path.join(OUT, rel);
    const before = fs.statSync(dest).size;
    fs.writeFileSync(dest, stripBundleFile(rel, fs.readFileSync(dest, 'utf8')));
    assertFileParses(dest); // stripped bundle must still parse
    bytes += fs.statSync(dest).size - before;
  }
}
// Defence in depth: nothing server-side may ever enter the web bundle.
for (const rel of listFiles(OUT)) {
  if (/^(server|scripts|android|docs|tests|\.github)\//.test(rel) || rel === 'server.js' || rel === 'package.json'
      || EXCLUDE_FILES.has(rel) || excluded(rel) || (!INCLUDE_REALISM_DEV && (rel === 'realism.html' || rel === 'realism.css')) || /(^|\/)\./.test(rel) || /\.(env|key|pem|jks|keystore)$/.test(rel)) {
    console.error(`✗ forbidden file in web bundle: ${rel}`); process.exit(1);
  }
}
const manifest = {
  name: pkg.name, version: pkg.version, totalBytes: bytes, realismIncluded: INCLUDE_REALISM_DEV, qaStripped: !DEV_QA,
  files: listFiles(OUT).map(rel => ({ path: rel, bytes: fs.statSync(path.join(OUT, rel)).size, sha256: sha256(path.join(OUT, rel)) })),
};
fs.writeFileSync(path.join(OUT, 'build-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`✓ Web bundle: ${files} files, ${(bytes / 1048576).toFixed(2)} MiB, version ${pkg.version} -> dist-web/ (allowlist only; realism ${INCLUDE_REALISM_DEV ? 'DEV-ONLY included' : 'excluded pending provenance'}; QA gates ${DEV_QA ? 'RETAINED (dev-qa)' : 'stripped'})`);

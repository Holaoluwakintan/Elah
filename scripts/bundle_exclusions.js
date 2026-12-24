// Shared public-bundle exclusion rules for build_web.js + build_mobile.js.
// One list, both builders: the duplicated denylists drifted-risk flagged in
// docs/SECURITY-PRIVACY-AUDIT-2026-12-23.md (mobile's final scan only
// checked 8 named files; web scanned the whole tree). Guardrails: realism
// stays dev-only (provenance gate), public online stays hidden, QA gates
// are stripped by strip_qa.js — this module only decides what ships.
//
// Provenance gate: realism-only files have no complete per-file licence
// record (docs/REALISM-ASSET-PROVENANCE.md), so public bundles exclude the
// whole preview. build_web --include-realism-dev is the local-only opt-in;
// mobile never includes it.
const REALISM_EXCLUDE_PREFIXES = [
  'realism.html', 'realism.css',
  'js/realism.js', 'js/realism-gate.js', 'js/procedural-preview.js',
  'js/core/procedural-actor.js', 'js/dev-arena.js', 'js/moderation-dev.js',
  'dev-arena.html', 'character-compare.html', 'js/character-compare.js',
  'realism-replacement.html', 'moderation-dev.html', 'moderation-dev.css',
  'assets/procedural/', 'assets/cc0-prototypes/', 'assets/tex/',
  'assets/mh/', 'assets/models/', 'assets/real/', 'assets/realism-low/',
  'assets/realism-med/',
];
// Internal working files inside runtime dirs must never ship (Phase 10):
// the narrator recording script is production notes, not game content.
const EXCLUDE_FILES = new Set(['audio/narration/narrator_script.txt']);

const ALLOWED_EXTENSIONS = new Set(['.html','.css','.js','.json','.webmanifest','.svg','.jpg','.jpeg','.png','.webp','.mp3','.ogg','.wav','.glb','.hdr','.ico','.txt']);
// Case-insensitive + Windows trailing dot/space per segment: js/REALISM.js
// or "realism.js." must not slip past the provenance gate on any filesystem.
const norm = rel => String(rel).split('\\').join('/').replace(/^\.\//, '')
  .split('/').map(seg => seg.toLowerCase().replace(/[. ]+$/, '')).join('/');

// True when a source path must be kept out of the bundle being built.
function excluded(rel, { includeRealismDev = false } = {}) {
  const r = norm(rel);
  if (EXCLUDE_FILES.has(r)) return true;
  if (includeRealismDev) return false;
  return REALISM_EXCLUDE_PREFIXES.some(p => r === p || r.startsWith(p));
}

// Defence in depth for the finished bundle tree: nothing server-side,
// secret-shaped, hidden, or excluded may be present, however it got there
// (copy bug, future dir added to DIRS, stray file in a runtime dir).
function forbiddenInBundle(rel, { includeRealismDev = false } = {}) {
  const r = norm(rel);
  if (r === 'build-manifest.json') return false; // the bundle's own manifest
  const ext = (r.match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) return true;
  // Directory+extension allowlist (§49): a stray HTML/JS/JSON in the
  // wrong tree must not ship same-origin. HTML only known root pages,
  // JS only js/vendor/sw, JSON only manifests, text/icon only credits/root.
  const rootPages = new Set(['index.html','credits.html','realism.html','dev-arena.html','realism-replacement.html','moderation-dev.html','character-compare.html']);
  if (ext === '.html' && !rootPages.has(r)) return true;
  if (ext === '.js' && !(r === 'sw.js' || r.startsWith('js/') || r.startsWith('vendor/'))) return true;
  if (ext === '.json' && !(r === 'audio/narration/manifest.json')) return true;
  if (ext === '.txt' && r !== 'credits.txt') return true;
  if (ext === '.ico' && r !== 'favicon.ico') return true;
  if (ext === '.css' && !(r === 'style.css' || r === 'realism.css' || r === 'moderation-dev.css')) return true;
  if (ext === '.svg' && !(r === 'icon.svg' || r.startsWith('assets/'))) return true;
  if (ext === '.webmanifest' && r !== 'manifest.webmanifest') return true;
  if (/^(audio|assets)\/.*\.(html|json|txt)$/i.test(r) && r !== 'audio/narration/manifest.json') return true;
  if (/^(server|scripts|android|docs|tests|\.github)\//.test(r)) return true;
  if (r === 'server.js' || r === 'package.json' || r === 'package-lock.json') return true;
  if (/(^|\/)\./.test(r)) return true; // dotfiles/dot-dirs (.env, .git, ...)
  if (/\.(env|key|pem|p12|jks|keystore)$/i.test(r)) return true;
  if (/(^|\/)(google-services\.json|GoogleService-Info\.plist|local\.properties)$/.test(r)) return true;
  return excluded(r, { includeRealismDev });
}

// Shared preflight planner: validate the whole source tree BEFORE any
// output is touched, identically for web/mobile. Returns the copy list;
// throws a clean Error on symlink/special/missing. Excluded trees are
// counted with lstat only — never followed (broken/cycle links inside an
// excluded dir cannot crash or leak).
const fs = require('fs');
const path = require('path');
function planBundleSource({ root, rootFiles, dirs, isExcluded }) {
  const files = [];
  let excludedFiles = 0, excludedBytes = 0;
  const countExcluded = (p) => {
    let st; try { st = fs.lstatSync(p); } catch { return; }
    if (st.isDirectory()) for (const n of fs.readdirSync(p)) countExcluded(path.join(p, n));
    else if (st.isFile()) { excludedFiles++; excludedBytes += st.size; }
  };
  for (const f of rootFiles) {
    const src = path.join(root, f);
    let st; try { st = fs.lstatSync(src); } catch { throw new Error(`required bundle file missing: ${f}`); }
    if (st.isSymbolicLink()) throw new Error(`symlink in bundle source (refusing to follow): ${f}`);
    if (!st.isFile()) throw new Error(`special file in bundle source: ${f}`);
    files.push(f);
  }
  const walk = (dirAbs, relBase) => {
    for (const e of fs.readdirSync(dirAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const rel = `${relBase}/${e.name}`;
      const src = path.join(dirAbs, e.name);
      if (e.isSymbolicLink()) {
        if (isExcluded(rel) || isExcluded(rel + '/')) continue;
        throw new Error(`symlink in bundle source (refusing to follow): ${rel}`);
      }
      if (isExcluded(rel) || isExcluded(rel + '/')) { countExcluded(src); continue; }
      if (e.isDirectory()) walk(src, rel);
      else if (!e.isFile()) throw new Error(`special file in bundle source: ${rel}`);
      else files.push(rel);
    }
  };
  for (const d of dirs) {
    const srcDir = path.join(root, d);
    let st; try { st = fs.lstatSync(srcDir); } catch { throw new Error(`required bundle directory missing: ${d}`); }
    if (st.isSymbolicLink()) throw new Error(`symlink in bundle source (refusing to follow): ${d}`);
    if (!st.isDirectory()) throw new Error(`special file in bundle source: ${d}`);
    walk(srcDir, d);
  }
  return { files, excludedFiles, excludedBytes };
}
// Atomic output: build into a sibling temp dir, swap into place only on
// success — a failed build never destroys the previous good bundle.
function prepareTmpOut(out) {
  const tmp = `${out}.tmp-${process.pid}`;
  const clear = (p) => {
    let st; try { st = fs.lstatSync(p); } catch { return; }
    if (st.isSymbolicLink() || !st.isDirectory()) fs.unlinkSync(p);
    else fs.rmSync(p, { recursive: true, force: true });
  };
  clear(tmp); clear(`${out}.old-${process.pid}`);
  fs.mkdirSync(tmp, { recursive: true });
  return tmp;
}
function commitTmpOut(tmp, out) {
  const old = `${out}.old-${process.pid}`;
  let movedOld = false;
  try {
    try { fs.lstatSync(out); fs.renameSync(out, old); movedOld = true; } catch (e) { if (e.code !== 'ENOENT') throw e; }
    fs.renameSync(tmp, out);
  } catch (e) {
    if (movedOld) { try { fs.renameSync(old, out); } catch { /* keep old for operator */ } }
    throw e;
  }
  if (movedOld) {
    const st = fs.lstatSync(old);
    if (st.isSymbolicLink() || !st.isDirectory()) fs.unlinkSync(old);
    else fs.rmSync(old, { recursive: true, force: true });
  }
}
function discardTmpOut(tmp) {
  try {
    const st = fs.lstatSync(tmp);
    if (st.isSymbolicLink() || !st.isDirectory()) fs.unlinkSync(tmp);
    else fs.rmSync(tmp, { recursive: true, force: true });
  } catch { /* already gone */ }
}

module.exports = { REALISM_EXCLUDE_PREFIXES, EXCLUDE_FILES, ALLOWED_EXTENSIONS, excluded, forbiddenInBundle, planBundleSource, prepareTmpOut, commitTmpOut, discardTmpOut };

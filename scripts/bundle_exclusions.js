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
const norm = rel => String(rel).split('\\').join('/').replace(/^\.\//, '');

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
  if (/^(audio|assets)\/.*\.(html|json|txt)$/i.test(r) && r !== 'audio/narration/manifest.json') return true; // stray docs/data in runtime asset dirs (narration manifest is runtime data)
  if (/^(server|scripts|android|docs|tests|\.github)\//.test(r)) return true;
  if (r === 'server.js' || r === 'package.json' || r === 'package-lock.json') return true;
  if (/(^|\/)\./.test(r)) return true; // dotfiles/dot-dirs (.env, .git, ...)
  if (/\.(env|key|pem|p12|jks|keystore)$/i.test(r)) return true;
  if (/(^|\/)(google-services\.json|GoogleService-Info\.plist|local\.properties)$/.test(r)) return true;
  return excluded(r, { includeRealismDev });
}

module.exports = { REALISM_EXCLUDE_PREFIXES, EXCLUDE_FILES, ALLOWED_EXTENSIONS, excluded, forbiddenInBundle };

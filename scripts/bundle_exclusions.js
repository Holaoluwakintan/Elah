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
const REALISM_ONLY_PREFIXES = [
  'realism.html', 'realism.css', 'js/realism.js', 'js/realism-gate.js',
  'assets/tex/', 'assets/mh/', 'assets/models/', 'assets/real/',
  'assets/realism-low/', 'assets/realism-med/',
  // §90 vendor modules only realism imports (or nothing imports):
  // 49KB shipped in both public bundles for no public code path.
  'vendor/addons/libs/meshopt_decoder.module.js',
  'vendor/addons/loaders/RGBELoader.js',
  'vendor/addons/postprocessing/BokehPass.js',
  'vendor/addons/shaders/BokehShader.js',
  'vendor/addons/postprocessing/OutputPass.js',
  'vendor/addons/shaders/OutputShader.js',
];
const ALWAYS_EXCLUDE_PREFIXES = [
  'js/procedural-preview.js', 'js/core/procedural-actor.js',
  'js/dev-arena.js', 'js/moderation-dev.js', 'dev-arena.html', 'procedural-preview.html',
  'character-compare.html', 'js/character-compare.js',
  'realism-replacement.html', 'moderation-dev.html', 'moderation-dev.css',
  'assets/procedural/', 'assets/cc0-prototypes/',
];
const REALISM_EXCLUDE_PREFIXES = [...REALISM_ONLY_PREFIXES, ...ALWAYS_EXCLUDE_PREFIXES];
// Internal working files inside runtime dirs must never ship (Phase 10):
// the narrator recording script is production notes, not game content.
const EXCLUDE_FILES = new Set(['audio/narration/narrator_script.txt']);
// Required public shell: root pages/assets plus every boot-critical file
// the service worker precaches (sw.js PRECACHE + PRECACHE_OPTIONAL).
// A manifest that omits any of these is not a working bundle, however
// self-consistent its hashes are: build_web --check (and the builders'
// source plan) refuse it, and server.js verifyPublicBundle holds the
// identical list (duplicated there because the Docker runtime image
// ships server/ without scripts/; a parity test keeps them equal).
const REQUIRED_SHELL_FILES = Object.freeze([
  'index.html', 'style.css', 'credits.html', 'sw.js',
  'manifest.webmanifest', 'icon.svg', 'og.jpg',
  'js/pwa.js', 'js/features.js', 'js/game.js',
  'js/core/growth.js', 'js/core/growth2.js', 'js/core/biome-kit.js',
  'js/core/i18n.js', 'js/core/input.js', 'js/core/level-nav.js',
  'js/core/math.js', 'js/core/save.js', 'js/core/text.js',
  'js/core/timers.js',
  'js/data/config.js', 'js/data/feats.js', 'js/data/levels.js',
  'js/data/tables.js',
  'vendor/three.module.min.js',
  'vendor/addons/loaders/GLTFLoader.js',
  'vendor/addons/utils/SkeletonUtils.js',
  'vendor/addons/utils/BufferGeometryUtils.js',
  'vendor/addons/postprocessing/EffectComposer.js',
  'vendor/addons/postprocessing/RenderPass.js',
  'vendor/addons/postprocessing/ShaderPass.js',
  'vendor/addons/postprocessing/UnrealBloomPass.js',
  'vendor/addons/postprocessing/Pass.js',
  'vendor/addons/postprocessing/MaskPass.js',
  'vendor/addons/shaders/CopyShader.js',
  'vendor/addons/shaders/LuminosityHighPassShader.js',
  'assets/hero2.glb', 'assets/icon-192.png', 'assets/icon-512.png',
]);

const ALLOWED_EXTENSIONS = new Set(['.html','.css','.js','.json','.webmanifest','.svg','.jpg','.jpeg','.png','.webp','.mp3','.ogg','.wav','.glb','.hdr','.ico','.txt','.woff2']);
// Case-insensitive + Windows trailing dot/space per segment: js/REALISM.js
// or "realism.js." must not slip past the provenance gate on any filesystem.
const norm = rel => String(rel).split('\\').join('/').replace(/^\.\//, '')
  .split('/').map(seg => seg.toLowerCase().replace(/[. ]+$/, '')).join('/');

// True when a source path must be kept out of the bundle being built.
function excluded(rel, { includeRealismDev = false } = {}) {
  const r = norm(rel);
  if (EXCLUDE_FILES.has(r)) return true;
  if (ALWAYS_EXCLUDE_PREFIXES.some(p => { const q = p.toLowerCase(); return r === q || r.startsWith(q); })) return true; // §90 norm() lowercases; mixed-case vendor prefixes must still match
  if (includeRealismDev) return false;
  return REALISM_ONLY_PREFIXES.some(p => { const q = p.toLowerCase(); return r === q || r.startsWith(q); });
}

// Defence in depth for the finished bundle tree: nothing server-side,
// secret-shaped, hidden, or excluded may be present, however it got there
// (copy bug, future dir added to DIRS, stray file in a runtime dir).
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;
function unsafeBundlePath(rel) {
  // §70 builder/manifest parity: backslash, control chars and Windows
  // reserved segments are refused at planning, not only at --check.
  const raw = String(rel);
  if (raw.includes('\\') || /[\u0000-\u001f\u007f]/.test(raw)) return true;
  return raw.split('/').some(seg => /[. ]$/.test(seg) || WINDOWS_RESERVED.test(seg));
}
function forbiddenInBundle(rel, { includeRealismDev = false } = {}) {
  // §63 trailing dot/space segments collapse on Windows and evade the
  // .js QA scan (evil.js<space>); no legitimate bundle path has one.
  if (unsafeBundlePath(rel)) return true;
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
const crypto = require('crypto');
// §79 caps during enumeration: readdirSync loads a whole directory
// before any cap can fire, so a huge source/bundle directory forced
// unbounded memory/time. Iterate and refuse past the cap.
function readDirBounded(dir, cap, label) {
  const entries = [];
  const handle = fs.opendirSync(dir);
  try {
    let e;
    while ((e = handle.readSync()) !== null) {
      entries.push(e);
      if (entries.length > cap) throw new Error(`${label} too large (refusing)`);
    }
  } finally { handle.closeSync(); }
  return entries;
}
function planBundleSource({ root, rootFiles, dirs, isExcluded }) {
  const files = [];
  const fileSizes = new Map();
  let excludedFiles = 0, excludedBytes = 0, excludedSeen = 0; // §87 one shared enumeration budget: per-tree reset let excluded forests bypass the cap
  const countExcluded = (p) => {
    // §70 iterative + bounded: deep/unreadable excluded trees cannot
    // stack-overflow or crash the builder; counting is best-effort.
    const stack = [{ p, depth: 0 }];
    while (stack.length) {
      const { p: cur, depth } = stack.pop();
      if (++excludedSeen > 20000 || depth > 64) continue;
      let st; try { st = fs.lstatSync(cur); } catch { continue; }
      if (st.isDirectory()) {
        let handle; try { handle = fs.opendirSync(cur); } catch { continue; }
        try {
          let e;
          while ((e = handle.readSync()) !== null) {
            if (excludedSeen + stack.length > 20000) break; // §79 cap during enumeration
            stack.push({ p: path.join(cur, e.name), depth: depth + 1 });
          }
        } catch { /* best-effort counting */ } finally { try { handle.closeSync(); } catch {} }
      } else if (st.isFile()) { excludedFiles++; excludedBytes += st.size; }
    }
  };
  for (const f of rootFiles) {
    if (unsafeBundlePath(f)) throw new Error(`unsafe bundle source path (backslash/control/reserved/trailing dot/space, refusing): ${f}`); // §70
    const src = path.join(root, f);
    let st; try { st = fs.lstatSync(src); } catch { throw new Error(`required bundle file missing: ${f}`); }
    if (st.isSymbolicLink()) throw new Error(`symlink in bundle source (refusing to follow): ${f}`);
    if (!st.isFile()) throw new Error(`special file in bundle source: ${f}`);
    if (st.nlink > 1) throw new Error(`hardlinked file in bundle source (refusing outside content): ${f}`); // §67
    files.push(f); fileSizes.set(f, st.size);
  }
  let plannedBytes = [...fileSizes.values()].reduce((a, b) => a + b, 0), walkedEntries = 0;
  const addPlanned = (rel, size) => {
    files.push(rel); fileSizes.set(rel, size); plannedBytes += size;
    if (files.length > 2000) throw new Error('bundle file count exceeds 2000 cap');
    if (plannedBytes > 64 * 1024 * 1024) throw new Error('bundle size exceeds 64 MiB cap');
  };
  const walk = (dirAbs, relBase, depth = 0) => {
    if (depth > 32) throw new Error(`bundle source tree too deep (refusing): ${relBase}`); // §70 clean refusal, not stack exhaustion
    const entries = readDirBounded(dirAbs, 20000 - walkedEntries, 'bundle source tree');
    walkedEntries += entries.length;
    for (const e of entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const rel = `${relBase}/${e.name}`;
      if (unsafeBundlePath(rel)) throw new Error(`unsafe bundle source path (backslash/control/reserved/trailing dot/space, refusing): ${rel}`); // §63/§70
      const src = path.join(dirAbs, e.name);
      if (e.isSymbolicLink()) {
        if (isExcluded(rel) || isExcluded(rel + '/')) continue;
        throw new Error(`symlink in bundle source (refusing to follow): ${rel}`);
      }
      if (isExcluded(rel) || isExcluded(rel + '/')) { countExcluded(src); continue; }
      if (e.isDirectory()) walk(src, rel, depth + 1);
      else if (!e.isFile()) throw new Error(`special file in bundle source: ${rel}`);
      else { const st2=fs.lstatSync(src); if (st2.nlink > 1) throw new Error(`hardlinked file in bundle source (refusing outside content): ${rel}`); addPlanned(rel, st2.size); } // §67/§79 caps during walk
    }
  };
  for (const d of dirs) {
    const srcDir = path.join(root, d);
    let st; try { st = fs.lstatSync(srcDir); } catch { throw new Error(`required bundle directory missing: ${d}`); }
    if (st.isSymbolicLink()) throw new Error(`symlink in bundle source (refusing to follow): ${d}`);
    if (!st.isDirectory()) throw new Error(`special file in bundle source: ${d}`);
    walk(srcDir, d);
  }
  const seen = new Map();
  for (const rel of files) {
    if (rel.length > 200) throw new Error(`bundle path exceeds 200-char server cap: ${rel}`); // §64 builder/server parity
    const key = norm(rel.normalize('NFC'));
    if (seen.has(key)) throw new Error(`case/unicode-colliding bundle paths: ${seen.get(key)} and ${rel}`);
    seen.set(key, rel);
  }
  for (const rel of REQUIRED_SHELL_FILES) {
    if (fileSizes.has(rel) && fileSizes.get(rel) <= 0) throw new Error(`required shell file is empty: ${rel}`);
  }
  // §63 parity with server snapshot caps: never emit a verified bundle
  // the server then refuses (2000 files / 64 MiB).
  if (files.length > 2000) throw new Error(`bundle file count ${files.length} exceeds 2000 cap`);
  const totalBytes = [...fileSizes.values()].reduce((a,b)=>a+b,0);
  if (totalBytes > 64*1024*1024) throw new Error(`bundle size ${totalBytes} exceeds 64 MiB cap`);
  return { files, fileSizes, excludedFiles, excludedBytes };
}
// §76 plan->copy race: copyFileSync follows whatever the source path has
// become since planning (symlink swap = outside content in the bundle,
// larger file = over the size cap). Open no-follow, re-verify the planned
// identity (regular, single-link, exact planned size), copy bounded.
function copyPlannedFile(src, dest, expectedSize, rel) {
  const nofollow = fs.constants.O_NOFOLLOW || 0;
  let fd;
  try { fd = fs.openSync(src, fs.constants.O_RDONLY | nofollow | (fs.constants.O_NONBLOCK || 0)); } // §77 FIFO swap must refuse, not hang the builder
  catch (e) { throw new Error(`bundle source changed since planning (refusing): ${rel}`); }
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.nlink > 1 || st.size !== expectedSize)
      throw new Error(`bundle source changed since planning (refusing): ${rel}`);
    const out = fs.openSync(dest, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL, 0o644);
    try {
      const buf = Buffer.allocUnsafe(65536);
      let done = 0;
      while (done < expectedSize) {
        const n = fs.readSync(fd, buf, 0, Math.min(buf.length, expectedSize - done), done);
        if (n <= 0) throw new Error(`bundle source shrank during copy (refusing): ${rel}`);
        fs.writeSync(out, buf, 0, n); done += n;
      }
      if (fs.readSync(fd, buf, 0, 1, expectedSize) !== 0)
        throw new Error(`bundle source grew during copy (refusing): ${rel}`);
    } finally { fs.closeSync(out); }
  } finally { fs.closeSync(fd); }
}
// §80 strip/stamp/manifest writes must not follow a symlink swapped into
// TMP after copying: open no-follow + nonblock, verify regular/single-link
// on the fd, then truncate+write through that fd only.
function readRegularFileSync(file, rel = file, maxBytes = 64 * 1024 * 1024) {
  let fd;
  try { fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0)); }
  catch { throw new Error(`bundle temp file is not regular (refusing): ${rel}`); }
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.nlink > 1 || st.size > maxBytes) throw new Error(`bundle temp file is not regular (refusing): ${rel}`);
    const buf = Buffer.alloc(st.size); let done = 0;
    while (done < st.size) { const n = fs.readSync(fd, buf, done, st.size - done, done); if (n <= 0) throw new Error(`bundle temp file shrank (refusing): ${rel}`); done += n; }
    return buf;
  } finally { fs.closeSync(fd); }
}
function writeRegularFileSync(file, data, rel = file, { create = false } = {}) {
  const flags = fs.constants.O_WRONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0)
    | (create ? fs.constants.O_CREAT | fs.constants.O_EXCL : 0);
  let fd;
  try { fd = fs.openSync(file, flags, 0o644); }
  catch { throw new Error(`bundle temp file is not regular (refusing): ${rel}`); }
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.nlink > 1) throw new Error(`bundle temp file is not regular (refusing): ${rel}`);
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data));
    fs.ftruncateSync(fd, 0);
    let done = 0;
    while (done < buf.length) done += fs.writeSync(fd, buf, done, buf.length - done, done);
  } finally { fs.closeSync(fd); }
}
// Atomic output: build into a sibling temp dir, swap into place only on
// success — a failed build never destroys the previous good bundle.
function prepareTmpOut(out) {
  // §79: never build in a predictable sibling path. The old
  // `${out}.tmp-${pid}` name could be pre-planted (or swapped in after
  // the clear) as a symlink, and mkdir recursive + builder writes would
  // follow it outside the output tree. mkdtemp creates an unpredictable
  // directory exclusively; a pre-planted predictable name is untouched.
  const resolved = path.resolve(out);
  const parent = path.dirname(resolved);
  fs.mkdirSync(parent, { recursive: true });
  return fs.mkdtempSync(path.join(parent, `.${path.basename(resolved)}.tmp-`));
}
// §88 mkdtemp staging is 0700 and builder umask may be 077: a public
// bundle built by one user must still be readable by the serving user
// (nginx/systemd DynamicUser/Docker USER node), or verification fails
// closed with 503. Normalise through no-follow fds; dev-qa stays private.
function normalizeBundleModes(root) {
  assertRegularTree(root);
  const stack = [root]; let walked = 0;
  while (stack.length) {
    const dir = stack.pop();
    let fd;
    try { fd = fs.openSync(dir, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0)); }
    catch { throw new Error('bundle temp tree is not regular (refusing)'); }
    try {
      const st = fs.fstatSync(fd);
      if (!st.isDirectory()) throw new Error('bundle temp tree is not regular (refusing)');
      fs.fchmodSync(fd, 0o755);
    } finally { fs.closeSync(fd); }
    for (const e of readDirBounded(dir, 4000 - walked, 'bundle temp tree')) {
      walked++;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { stack.push(full); continue; }
      let ffd;
      try { ffd = fs.openSync(full, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0)); }
      catch { throw new Error('bundle temp tree is not regular (refusing)'); }
      try {
        const st = fs.fstatSync(ffd);
        if (!st.isFile() || st.nlink > 1) throw new Error('bundle temp tree is not regular (refusing)');
        fs.fchmodSync(ffd, 0o644);
      } finally { fs.closeSync(ffd); }
    }
  }
}
function commitTmpOut(tmp, out, { publicBundle = true } = {}) {
  const tmpStat = fs.lstatSync(tmp);
  if (tmpStat.isSymbolicLink() || !tmpStat.isDirectory())
    throw new Error('bundle temp output is not a real directory (refusing)');
  if (publicBundle) normalizeBundleModes(tmp);
  // Unpredictable aside path too: a pre-planted `${out}.old-${pid}`
  // symlink/empty dir must not be the rename target for the old bundle.
  let old;
  for (;;) {
    old = `${out}.old-${crypto.randomBytes(16).toString('hex')}`;
    try { fs.lstatSync(old); } catch (e) { if (e.code === 'ENOENT') break; throw e; }
  }
  let movedOld = false;
  try {
    try { fs.lstatSync(out); fs.renameSync(out, old); movedOld = true; } catch (e) { if (e.code !== 'ENOENT') throw e; }
    fs.renameSync(tmp, out);
  } catch (e) {
    if (movedOld) { try { fs.renameSync(old, out); } catch { /* keep old for operator */ } }
    throw e;
  }
  if (movedOld) {
    // §88 the new bundle is already swapped in: old-tree cleanup is
    // best-effort. A read-only previous bundle must not report a
    // successful build as failed; warn and name the leaked aside path.
    try {
      const st = fs.lstatSync(old);
      if (st.isSymbolicLink() || !st.isDirectory()) fs.unlinkSync(old);
      else fs.rmSync(old, { recursive: true, force: true });
    } catch (e) { console.warn(`warning: new bundle committed, but old bundle cleanup failed (${e.code || e.message}); remove ${old} manually`); }
  }
}
// §79 inner-swap guard: a copied file inside TMP replaced by a symlink
// before the manifest scan/commit must refuse, never ship or be followed
// for size/hash/QA. Bounded walk, lstat only.
function assertRegularTree(root) {
  let walked = 0;
  const stack = [{ dir: root, base: '', depth: 0 }];
  while (stack.length) {
    const { dir, base, depth } = stack.pop();
    if (depth > 32) throw new Error('bundle temp tree too deep (refusing)');
    const entries = readDirBounded(dir, 4000 - walked, 'bundle temp tree');
    walked += entries.length;
    for (const e of entries) {
      const rel = base ? `${base}/${e.name}` : e.name;
      const st = fs.lstatSync(path.join(dir, e.name));
      if (st.isSymbolicLink() || (!st.isDirectory() && !st.isFile()))
        throw new Error(`bundle temp tree is not regular (symlink/special): ${rel}`);
      if (st.isDirectory()) stack.push({ dir: path.join(dir, e.name), base: rel, depth: depth + 1 });
    }
  }
}
function discardTmpOut(tmp) {
  try {
    const st = fs.lstatSync(tmp);
    if (st.isSymbolicLink() || !st.isDirectory()) fs.unlinkSync(tmp);
    else fs.rmSync(tmp, { recursive: true, force: true });
  } catch { /* already gone */ }
}

// §69 bounded --check verification. The manifest is untrusted input:
// validate schema and caps before walking or reading the tree, reject
// extra/oversized actual files from lstat alone, then stream hashes.
// This mirrors server verifyPublicBundle so a bundle --check accepts is
// one the server accepts, and verifying a tampered artifact cannot OOM
// or read outside the bundle (mobile previously continued past unsafe
// paths into the hash/QA loop).
const MAX_BUNDLE_FILES = 2000;
const MAX_BUNDLE_BYTES = 64 * 1024 * 1024;
function validateBundleManifest(manifest, label = 'bundle') {
  const fail = msg => { throw new Error(msg); };
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) fail(`${label} manifest is not an object`);
  if (manifest.qaStripped !== true) fail(`${label} is not QA-stripped (dev-qa build?)`);
  if (manifest.realismIncluded === true) fail(`${label} includes realism dev files`);
  if (!Array.isArray(manifest.files) || !manifest.files.length || manifest.files.length > MAX_BUNDLE_FILES) {
    fail(`bundle exceeds server snapshot caps (2000 files / 64 MiB)`);
  }
  const seen = new Set(), seenNorm = new Set();
  let total = 0;
  for (const entry of manifest.files) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) fail('unsafe/duplicate manifest path: (invalid entry)');
    const rel = entry.path;
    const parts = typeof rel === 'string' ? rel.split('/') : [];
    const normKey = typeof rel === 'string' ? rel.normalize('NFC').toLowerCase() : '';
    if (typeof rel !== 'string' || !rel || rel.length > 200 || rel.startsWith('/') || rel.includes('\\') ||
        parts.some(part => !part || part === '.' || part === '..' || part.startsWith('.') || /[. ]$/.test(part)) ||
        seen.has(rel) || seenNorm.has(normKey)) {
      fail(`unsafe/duplicate manifest path: ${rel}`);
    }
    if (!Number.isSafeInteger(entry.bytes) || entry.bytes < 0 || !/^[a-f0-9]{64}$/.test(entry.sha256 || '')) {
      fail(`invalid manifest entry: ${rel}`);
    }
    if (forbiddenInBundle(rel)) fail(`forbidden file in bundle: ${rel}`);
    // §106 exact-case top segment/root file, server parity: JS/extra.js
    // passed --check then 503'd the whole bundle at serve time.
    { const top = parts[0];
      const rootFiles = new Set(['index.html','credits.html','credits.txt','style.css','sw.js','manifest.webmanifest','icon.svg','favicon.ico','og.jpg','build-manifest.json']);
      if (parts.length === 1 ? !rootFiles.has(top) : !['js','assets','audio','vendor'].includes(top)) fail(`forbidden file in bundle: ${rel}`); }
    seen.add(rel); seenNorm.add(normKey); total += entry.bytes;
    if (total > MAX_BUNDLE_BYTES) fail('bundle exceeds server snapshot caps (2000 files / 64 MiB)');
  }
  if (manifest.totalBytes !== total) fail('manifest totalBytes mismatch');
  if (!/^[a-f0-9]{12}$/.test(manifest.cacheHash || '')) fail('manifest cacheHash missing/malformed'); // §98/§99 SW verified-precache identity is mandatory: without it the SW refuses install/heal while verification reported success
  const byPath = new Map(manifest.files.map(f => [f.path, f]));
  for (const rel of REQUIRED_SHELL_FILES) {
    if (!byPath.has(rel)) fail(`required shell file missing from bundle: ${rel}`);
    if (!(byPath.get(rel).bytes > 0)) fail(`required shell file is empty: ${rel}`);
  }
  return { total, byPath };
}
function openRegularBounded(file, expectedBytes) {
  // §79 verified reads race swaps: no-follow + nonblock + fstat, so a
  // post-lstat swap to a symlink/FIFO/huge file refuses instead of
  // hanging or being read whole.
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0));
  const st = fs.fstatSync(fd);
  if (!st.isFile() || st.size !== expectedBytes) { fs.closeSync(fd); return null; }
  return fd;
}
function readFileBounded(file, expectedBytes) {
  let fd; try { fd = openRegularBounded(file, expectedBytes); } catch { return null; }
  if (fd === null) return null;
  try {
    const buf = Buffer.alloc(expectedBytes);
    let done = 0;
    while (done < expectedBytes) {
      const n = fs.readSync(fd, buf, done, expectedBytes - done, done);
      if (n <= 0) return null;
      done += n;
    }
    const extra = Buffer.alloc(1);
    return fs.readSync(fd, extra, 0, 1, expectedBytes) === 0 ? buf : null;
  } finally { fs.closeSync(fd); }
}
function hashFileBounded(file, expectedBytes) {
  const hash = crypto.createHash('sha256');
  let fd; try { fd = openRegularBounded(file, expectedBytes); } catch { return null; }
  if (fd === null) return null;
  try {
    const buf = Buffer.allocUnsafe(64 * 1024);
    let readTotal = 0, n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      readTotal += n;
      if (readTotal > expectedBytes) return null; // grew after lstat: refuse, never unbounded
      hash.update(buf.subarray(0, n));
    }
    return readTotal === expectedBytes ? hash.digest('hex') : null;
  } finally { fs.closeSync(fd); }
}
// §106 a shipped .glb is load-bearing: GLTFLoader fetches buffer/image
// uri fields, so an external (or relative) uri loads off-bundle even
// where CSP is dropped. Only embedded data: URIs may ship in a
// parseable GLB (unparseable bytes cannot make the loader fetch).
function glbHasExternalUri(data) {
  try {
    if (!Buffer.isBuffer(data) || data.length < 20 || data.toString('ascii', 0, 4) !== 'glTF') return false; // not a GLB: loader cannot fetch uris from it
    const jsonLen = data.readUInt32LE(12);
    if (data.toString('ascii', 16, 20) !== 'JSON' || 20 + jsonLen > data.length) return false;
    const doc = JSON.parse(data.toString('utf8', 20, 20 + jsonLen));
    let bad = false;
    const walk = (v, d) => { if (bad || !v || typeof v !== 'object' || d > 12) return;
      for (const [k, x] of Object.entries(v)) {
        if (k === 'uri' && typeof x === 'string' && !/^data:(?:image\/[a-z0-9.+-]+|application\/octet-stream)[;,]/i.test(x)) { bad = true; return; }
        walk(x, d + 1);
      } };
    walk(doc, 0);
    return bad;
  } catch { return false; }
}
function verifyBundleTree(out, manifest, { label = 'bundle', assertNoQa = null, verifySwCache = null } = {}) {
  const { total, byPath } = validateBundleManifest(manifest, label);
  const expected = [...byPath.keys()];
  const expectedDirs = [...new Set(expected.flatMap(rel => {
    const parts = rel.split('/').slice(0, -1);
    return parts.map((_, i) => parts.slice(0, i + 1).join('/'));
  }))].sort();
  const actual = [], dirs = [];
  let walked = 0;
  const stack = [{ dir: out, base: '', depth: 0 }];
  while (stack.length) {
    const { dir, base, depth } = stack.pop();
    if (depth > 32) throw new Error(`${label} tree too deep`);
    const entries = readDirBounded(dir, 4000 - walked, `${label} tree`)
      .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    walked += entries.length;
    for (const e of entries) {
      const rel = base ? `${base}/${e.name}` : e.name;
      const full = path.join(dir, e.name);
      const st = fs.lstatSync(full);
      if (st.isSymbolicLink() || (!st.isDirectory() && !st.isFile())) {
        throw new Error(`not a regular file (symlink/special/missing): ${rel}`);
      }
      if (st.isDirectory()) { dirs.push(rel); stack.push({ dir: full, base: rel, depth: depth + 1 }); continue; }
      if (rel === 'build-manifest.json') continue;
      const entry = byPath.get(rel);
      if (!entry) throw new Error(`${label} file list differs from manifest`);
      if (st.size !== entry.bytes) throw new Error(`size mismatch: ${rel}`);
      actual.push(rel);
    }
  }
  if (JSON.stringify(actual.sort()) !== JSON.stringify([...expected].sort())) {
    throw new Error(`${label} file list differs from manifest`);
  }
  if (JSON.stringify(dirs.sort()) !== JSON.stringify(expectedDirs)) {
    throw new Error(`${label} directory list differs from manifest`);
  }
  for (const entry of manifest.files) {
    const full = path.join(out, ...entry.path.split('/'));
    if (hashFileBounded(full, entry.bytes) !== entry.sha256) throw new Error(`hash mismatch: ${entry.path}`);
  }
  for (const entry of manifest.files) { // §106 GLB uri scan runs even without assertNoQa
    if (!/\.glb$/i.test(entry.path)) continue;
    const data = readFileBounded(path.join(out, ...entry.path.split('/')), entry.bytes);
    if (data === null || glbHasExternalUri(data)) throw new Error(`external GLB uri in bundle: ${entry.path}`);
  }
  if (assertNoQa) {
    for (const entry of manifest.files) {
      if (!/\.(?:js|html?|svg|css|webmanifest)$/i.test(entry.path)) continue; // §71 HTML; §80 SVG; §81 CSS/manifest
      const data = readFileBounded(path.join(out, ...entry.path.split('/')), entry.bytes);
      if (data === null) throw new Error(`hash mismatch: ${entry.path}`);
      assertNoQa(entry.path, data.toString('utf8'));
    }
  }
  if (verifySwCache && !verifySwCache(out, expected)) {
    throw new Error('sw.js cache hash does not match bundle content');
  }
  { // §98/§99 manifest identity must be this bundle's CACHE_BASE stamp
    const swText = readFileBounded(path.join(out, 'sw.js'), byPath.get('sw.js')?.bytes ?? 0)?.toString('utf8') || '';
    if (!new RegExp(`elah-${manifest.cacheHash}(?:-|['\"])`).test(swText)) throw new Error('manifest cacheHash does not match sw.js stamp');
  }
  return { total, files: manifest.files.length };
}

module.exports = { REALISM_EXCLUDE_PREFIXES, REALISM_ONLY_PREFIXES, ALWAYS_EXCLUDE_PREFIXES, EXCLUDE_FILES, ALLOWED_EXTENSIONS, REQUIRED_SHELL_FILES, excluded, forbiddenInBundle, unsafeBundlePath, planBundleSource, copyPlannedFile, validateBundleManifest, verifyBundleTree, glbHasExternalUri, prepareTmpOut, commitTmpOut, discardTmpOut, assertRegularTree, normalizeBundleModes, readRegularFileSync, writeRegularFileSync };

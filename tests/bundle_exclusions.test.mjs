// Shared public-bundle exclusion rules (scripts/bundle_exclusions.js):
// one list for build_web + build_mobile, full-tree final scan in both.
// Guardrails: realism dev-only, public online hidden, QA stripped —
// nothing here may let a realism/dev/server/secret file ship.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { excluded, forbiddenInBundle, REALISM_EXCLUDE_PREFIXES, REQUIRED_SHELL_FILES, planBundleSource, validateBundleManifest } =
  require('../scripts/bundle_exclusions.js');
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('realism/dev surfaces are excluded from public bundles', () => {
  for (const rel of ['realism.html', 'realism.css', 'js/realism.js',
    'js/realism-gate.js', 'js/dev-arena.js', 'dev-arena.html',
    'character-compare.html', 'js/character-compare.js',
    'moderation-dev.html', 'js/moderation-dev.js',
    'assets/cc0-prototypes/david-base.glb', 'assets/real/human.glb',
    'assets/realism-low/tex.png', 'assets/procedural/x.glb',
    'audio/narration/narrator_script.txt']) {
    assert.equal(excluded(rel), true, rel);
    assert.equal(forbiddenInBundle(rel), true, rel);
  }
  // Runtime game files ship.
  for (const rel of ['index.html', 'style.css', 'credits.html', 'sw.js',
    'js/game.js', 'js/features.js', 'js/core/i18n.js', 'assets/hero2.glb',
    'vendor/addons/postprocessing/EffectComposer.js', 'audio/music_x.ogg']) {
    assert.equal(excluded(rel), false, rel);
    assert.equal(forbiddenInBundle(rel), false, rel);
  }
});

test('include-realism-dev opt-in is web-local and never ships internals', () => {
  const dev = { includeRealismDev: true };
  assert.equal(excluded('realism.html', dev), false);
  assert.equal(forbiddenInBundle('js/realism.js', dev), false);
  // Even the dev bundle keeps production notes + secrets out.
  assert.equal(excluded('audio/narration/narrator_script.txt', dev), true);
  assert.equal(forbiddenInBundle('audio/narration/narrator_script.txt', dev), true);
  assert.equal(forbiddenInBundle('.env', dev), true);
  for (const rel of ['js/moderation-dev.js','js/dev-arena.js','js/character-compare.js','assets/procedural/x.glb','assets/cc0-prototypes/x.glb','moderation-dev.html']) {
    assert.equal(excluded(rel, dev), true, rel); assert.equal(forbiddenInBundle(rel, dev), true, rel);
  }
});

test('final scan catches server/secret/hidden files however they got in', () => {
  for (const rel of ['server.js', 'server/store.js', 'scripts/build_web.js',
    'docs/STATUS.md', 'tests/unit_core.mjs', 'android/app/build.gradle',
    'package.json', 'package-lock.json', '.env', 'js/.hidden.js',
    'assets/signing.keystore', 'cert.PEM', 'key.p12',
    'google-services.json', 'android/local.properties']) {
    assert.equal(forbiddenInBundle(rel), true, rel);
  }
  assert.equal(forbiddenInBundle('build-manifest.json'), false, 'own manifest');
  for (const rel of ['assets/stray.html','assets/data.json','audio/notes.txt','js/tool.mjs','assets/model.fbx']) assert.equal(forbiddenInBundle(rel), true, rel);
  assert.equal(forbiddenInBundle('assets/hero.glb'), false);
  // Windows-style separators cannot smuggle an excluded path past the scan.
  assert.equal(forbiddenInBundle('assets\\cc0-prototypes\\x.glb'), true);
  assert.equal(excluded('js\\realism.js'), true);
});

test('both builders use the shared module and scan the whole tree', () => {
  for (const f of ['scripts/build_web.js', 'scripts/build_mobile.js']) {
    const src = read(f);
    assert.match(src, /require\('\.\/bundle_exclusions\.js'\)/, f);
    assert.match(src, /forbiddenInBundle\(rel/, `${f} full-tree final scan`);
    assert.match(src, /assertNoQa\(rel/, `${f} asserts QA strip at build time`);
    // No re-duplicated denylist may creep back into a builder.
    assert.ok(!src.includes('cc0-prototypes'), `${f} must not duplicate the list`);
    assert.ok(!src.includes('narrator_script'), `${f} must not duplicate the list`);
  }
  assert.ok(REALISM_EXCLUDE_PREFIXES.includes('assets/cc0-prototypes/'));
  // Docker build context must admit the new shared module, or the image
  // build breaks while local builds pass.
  assert.match(read('Dockerfile'), /scripts\/bundle_exclusions\.js/);
  assert.match(read('.dockerignore'), /!scripts\/bundle_exclusions\.js/);
  assert.match(read('Dockerfile'), /scripts\/sw_cache\.js/);
  assert.match(read('.dockerignore'), /!scripts\/sw_cache\.js/);
  assert.match(read('.dockerignore'), /^assets\/cc0-prototypes$/m);
});

test('bundle builders refuse to follow symlinks out of the repo', () => {
  // §45: the refusal lives in the shared preflight planner so web and
  // mobile cannot drift; functional cases are in builder_symlinks.test.
  const shared = read('scripts/bundle_exclusions.js');
  assert.match(shared, /isSymbolicLink/);
  assert.match(shared, /symlink in bundle source/);
  for (const rel of ['scripts/build_web.js', 'scripts/build_mobile.js']) {
    assert.match(read(rel), /planBundleSource/, rel);
  }
});

test('§49 directory+extension allowlist: stray html/js/json/svg cannot ship', () => {
  for (const rel of ['js/evil.html','js/notes.txt','js/secret.json','vendor/config.json','assets/evil.js','audio/evil.js','assets/icon.ico','js/icon.svg','vendor/page.html'])
    assert.equal(forbiddenInBundle(rel), true, rel);
  for (const rel of ['index.html','credits.html','js/game.js','vendor/three.module.min.js','sw.js','audio/narration/manifest.json','icon.svg','assets/card.svg'])
    assert.equal(forbiddenInBundle(rel), false, rel);
});

test('required shell files all ship in the public bundle (none gated)', () => {
  assert.equal(new Set(REQUIRED_SHELL_FILES).size, REQUIRED_SHELL_FILES.length, 'no duplicates');
  for (const rel of REQUIRED_SHELL_FILES) {
    assert.equal(excluded(rel), false, rel);
    assert.equal(forbiddenInBundle(rel), false, rel);
  }
  for (const rel of ['index.html', 'style.css', 'sw.js', 'js/game.js', 'js/pwa.js',
    'vendor/three.module.min.js', 'assets/hero2.glb'])
    assert.ok(REQUIRED_SHELL_FILES.includes(rel), rel);
});

test('§67 hardlinked outside content refused by planner', t => {
  const os=require('node:os'), path=require('node:path');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'elah-hardlink-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.mkdirSync(path.join(dir,'assets')); fs.writeFileSync(path.join(dir,'index.html'),'x');
  const outside=path.join(dir,'outside.glb'); fs.writeFileSync(outside,'SECRET');
  try{fs.linkSync(outside,path.join(dir,'assets','alias.glb'));}catch{return;} // fs without hardlinks
  assert.throws(()=>planBundleSource({root:dir,rootFiles:['index.html'],dirs:['assets'],isExcluded:()=>false}),/hardlinked/);
});

test('§70 builder refuses backslash/control/reserved paths and deep trees cleanly', t => {
  for (const rel of ['js\\evil.js', 'js/evil\n.js', 'js/CON.js', 'js/aux.png', 'assets/com1.glb'])
    assert.equal(forbiddenInBundle(rel), true, rel);
  assert.equal(forbiddenInBundle('js/game.js'), false);
  const os = require('node:os'), path = require('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-deep-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'index.html'), 'x');
  let cur = path.join(dir, 'assets'); fs.mkdirSync(cur);
  for (let i = 0; i < 40; i++) { cur = path.join(cur, 'd' + i); fs.mkdirSync(cur); }
  fs.writeFileSync(path.join(cur, 'x.glb'), 'x');
  assert.throws(() => planBundleSource({ root: dir, rootFiles: ['index.html'], dirs: ['assets'], isExcluded: () => false }), /too deep/);
  // Deep excluded tree: counted iteratively, no crash, not planned.
  const plan = planBundleSource({ root: dir, rootFiles: ['index.html'], dirs: ['assets'], isExcluded: rel => rel.startsWith('assets/') });
  assert.deepEqual(plan.files, ['index.html']);
  assert.ok(plan.excludedFiles >= 1);
  // Reserved filename in source is refused at planning.
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-reserved-'));
  t.after(() => fs.rmSync(dir2, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir2, 'js')); fs.writeFileSync(path.join(dir2, 'index.html'), 'x');
  fs.writeFileSync(path.join(dir2, 'js', 'CON.js'), 'x');
  assert.throws(() => planBundleSource({ root: dir2, rootFiles: ['index.html'], dirs: ['js'], isExcluded: () => false }), /unsafe bundle source path/);
});

test('§87 excluded-tree counting shares one enumeration budget', t => {
  const os = require('node:os'), path = require('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-excl87-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'index.html'), 'x');
  fs.mkdirSync(path.join(dir, 'js'));
  for (let d = 0; d < 30; d++) {
    const sub = path.join(dir, 'js', 'moderation-dev.js' + d);
    fs.mkdirSync(sub);
    for (let i = 0; i < 100; i++) fs.writeFileSync(path.join(sub, 'f' + i + '.js'), 'x');
  }
  const plan = planBundleSource({ root: dir, rootFiles: ['index.html'], dirs: ['js'],
    isExcluded: rel => rel.startsWith('js/moderation-dev') });
  assert.deepEqual(plan.files, ['index.html']);
  assert.ok(plan.excludedFiles <= 20000, 'excluded count bounded by shared budget, got ' + plan.excludedFiles);
});

test('§99 manifest cacheHash is mandatory', () => {
  const files = REQUIRED_SHELL_FILES.map(path => ({ path, bytes: 1, sha256: 'a'.repeat(64) }));
  const base = { qaStripped: true, files, totalBytes: files.length };
  assert.throws(() => validateBundleManifest({ ...base }), /cacheHash/);
  assert.throws(() => validateBundleManifest({ ...base, cacheHash: 'xyz' }), /cacheHash/);
  assert.doesNotThrow(() => validateBundleManifest({ ...base, cacheHash: '0123456789ab' }));
});

test('§106 exact-case top segment and GLB uri scan', () => {
  const { glbHasExternalUri } = require('../scripts/bundle_exclusions.js');
  const files = [...REQUIRED_SHELL_FILES.map(path => ({ path, bytes: 1, sha256: 'a'.repeat(64) })),
    { path: 'JS/extra.js', bytes: 1, sha256: 'a'.repeat(64) }];
  assert.throws(() => validateBundleManifest({ qaStripped: true, files, totalBytes: files.length, cacheHash: '0123456789ab' }), /forbidden/);
  const glb = (doc) => { const j = Buffer.from(JSON.stringify(doc)); const pad = (4 - (j.length % 4)) % 4;
    const head = Buffer.alloc(20); head.write('glTF', 0, 'ascii'); head.writeUInt32LE(2, 4);
    head.writeUInt32LE(20 + j.length + pad, 8); head.writeUInt32LE(j.length + pad, 12); head.write('JSON', 16, 'ascii');
    return Buffer.concat([head, j, Buffer.alloc(pad, 0x20)]); };
  assert.equal(glbHasExternalUri(glb({ buffers: [{ uri: 'https://evil.example/b.bin' }] })), true);
  assert.equal(glbHasExternalUri(glb({ images: [{ uri: 'tex.png' }] })), true);
  assert.equal(glbHasExternalUri(glb({ buffers: [{ byteLength: 4 }], images: [{ uri: 'data:image/png;base64,AAAA' }] })), false);
  assert.equal(glbHasExternalUri(Buffer.from('not a glb')), false);
});

// Functional builder symlink tests: run the real web/mobile builders
// against minimal temp fixtures (ELAH_BUILD_ROOT/OUT temp-only override)
// and prove symlinks are refused, never followed, and outside content
// never reaches the bundle. Excluded-path symlinks are skipped, not
// shipped. Regex-only source checks live in bundle_exclusions.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { REQUIRED_SHELL_FILES } = createRequire(import.meta.url)('../scripts/bundle_exclusions.js');

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SECRET = 'OUTSIDE-SECRET-CONTENT';

const GAME_JS = [
  "const Q = new URLSearchParams(location.search);",
  "const BOT = Q.has('bot');",
  "const QA_SPEED = BOT ? Math.max(1, Math.min(4, +Q.get('qaSpeed') || 1)) : 1;",
  "const BOT_MENU = BOT && Q.has('botMenu');",
  "const QA_RENDER = BOT ? Math.max(1, Math.min(6, +Q.get('qaRender') || 1)) : 1;",
  "const HD = +(Q.get('hd') || 0);",
  "const qaLevel = () => null;",
  "const LQ = BOT ? Q.get('l') : null, LQO = qaLevel(LQ);",
  "const SHOT_X = Math.max(0.2, +(Q.get('shotx') || 1));   // QA only: ?shotx=4 holds each shot 4× longer for screenshots",
  "const baseUrl = location.origin + location.pathname + (new URLSearchParams(location.search).get('online') === '1' ? '?online=1' : ''); // preserve dev gate only, never QA params",
  'window.__elah = { qa: true };',
  '',
].join('\n');
const FEATURES_JS = [
  "const params = new URLSearchParams(location.search);",
  "const devOnline = params.get('online') === '1';",
  'export const FEATURES = Object.freeze({',
  '  online: devOnline,',
  '  multiplayer: devOnline,',
  '  leaderboard: devOnline,',
  "  proceduralArena: params.get('dev') === '1',",
  "  realismPreview: params.get('realism') === '1' &&",
  '    !(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()),',
  '});',
  '',
].join('\n');
const SW_JS = [
  "const CACHE = 'elah-__ELAH_CACHE_HASH__';",
  "const PRECACHE = [" + REQUIRED_SHELL_FILES.filter(r => r !== 'og.jpg' && r !== 'sw.js').map(r => `'./${r}'`).join(',') + "];", // §96 fixture precache covers required shell
  'const PRECACHE_OPTIONAL = [];',
  '',
].join('\n');

function makeFixture() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-builder-test-'));
  const root = path.join(base, 'root');
  const outside = path.join(base, 'outside');
  fs.mkdirSync(path.join(root, 'js'), { recursive: true });
  fs.mkdirSync(path.join(root, 'audio'), { recursive: true });
  fs.mkdirSync(path.join(root, 'assets'), { recursive: true });
  fs.mkdirSync(path.join(root, 'vendor'), { recursive: true });
  fs.mkdirSync(outside, { recursive: true });
  const w = (rel, body) => fs.writeFileSync(path.join(root, rel), body);
  w('package.json', JSON.stringify({ name: 'elah-fixture', version: '0.0.1' }));
  w('index.html', '<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'sha256-ysRZfogXlxawiIWfKBuUvk70uo71lbSjpW3k4AQhWl8=\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; media-src \'self\' blob:; font-src \'self\' data:; connect-src \'self\' blob:; worker-src \'self\'; object-src \'none\'; base-uri \'none\'; form-action \'self\'; frame-src \'none\'"><title>fixture</title>'); // §80 CSP meta pinned
  w('style.css', 'body{}');
  w('credits.html', '<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'sha256-ysRZfogXlxawiIWfKBuUvk70uo71lbSjpW3k4AQhWl8=\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; media-src \'self\' blob:; font-src \'self\' data:; connect-src \'self\' blob:; worker-src \'self\'; object-src \'none\'; base-uri \'none\'; form-action \'self\'; frame-src \'none\'">credits');
  w('sw.js', SW_JS);
  w('manifest.webmanifest', '{}');
  w('icon.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  w('og.jpg', 'jpeg-bytes');
  w('js/game.js', GAME_JS);
  w('js/features.js', FEATURES_JS);
  w('js/pwa.js', '// pwa');
  w('assets/hero2.glb', 'glb-bytes');
  // Full required shell (parity with server verification): every other
  // shell file gets a placeholder so the fixture is a working bundle.
  for (const rel of REQUIRED_SHELL_FILES) {
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) {
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, rel.endsWith('.js') ? '// fixture shell\n' : 'fixture-shell-bytes');
    }
  }
  fs.writeFileSync(path.join(outside, 'secret.js'), SECRET);
  fs.writeFileSync(path.join(outside, 'secret.css'), SECRET);
  return { base, root, outside, out: path.join(base, 'out') };
}

function runBuilder(script, fx, args = []) {
  return spawnSync(process.execPath, [path.join(REPO, 'scripts', script), ...args], {
    encoding: 'utf8',
    env: { ...process.env, ELAH_BUILD_ROOT: fx.root, ELAH_BUILD_OUT: fx.out },
  });
}
function bundleContains(fx, needle) {
  if (!fs.existsSync(fx.out)) return false;
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).some((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : fs.readFileSync(p, 'utf8').includes(needle);
  });
  return walk(fx.out);
}
const cleanup = (fx) => fs.rmSync(fx.base, { recursive: true, force: true });

for (const script of ['build_web.js', 'build_mobile.js']) {
  test(`${script}: clean fixture builds, QA stripped`, () => {
    const fx = makeFixture();
    try {
      const r = runBuilder(script, fx);
      assert.equal(r.status, 0, r.stderr + r.stdout);
      const game = fs.readFileSync(path.join(fx.out, 'js/game.js'), 'utf8');
      assert.match(game, /const BOT = false;/);
      assert.ok(!game.includes('window.__elah'));
      if (script === 'build_web.js') {
        const check = runBuilder(script, fx, ['--check']);
        assert.equal(check.status, 0, check.stderr + check.stdout);
      }
    } finally { cleanup(fx); }
  });

  test(`${script}: included file symlink refused, outside content absent`, () => {
    const fx = makeFixture();
    try {
      fs.symlinkSync(path.join(fx.outside, 'secret.js'), path.join(fx.root, 'js/evil.js'));
      const r = runBuilder(script, fx);
      assert.notEqual(r.status, 0);
      assert.match(r.stderr + r.stdout, /symlink/);
      assert.equal(bundleContains(fx, SECRET), false);
    } finally { cleanup(fx); }
  });

  test(`${script}: root file symlink refused`, () => {
    const fx = makeFixture();
    try {
      fs.rmSync(path.join(fx.root, 'style.css'));
      fs.symlinkSync(path.join(fx.outside, 'secret.css'), path.join(fx.root, 'style.css'));
      const r = runBuilder(script, fx);
      assert.notEqual(r.status, 0);
      assert.match(r.stderr + r.stdout, /symlink/);
      assert.equal(bundleContains(fx, SECRET), false);
    } finally { cleanup(fx); }
  });

  test(`${script}: nested directory symlink refused`, () => {
    const fx = makeFixture();
    try {
      fs.symlinkSync(fx.outside, path.join(fx.root, 'js/subdir'));
      const r = runBuilder(script, fx);
      assert.notEqual(r.status, 0);
      assert.match(r.stderr + r.stdout, /symlink/);
      assert.equal(bundleContains(fx, SECRET), false);
    } finally { cleanup(fx); }
  });

  test(`${script}: excluded-path symlink skipped, never shipped`, () => {
    const fx = makeFixture();
    try {
      fs.symlinkSync(path.join(fx.outside, 'secret.js'), path.join(fx.root, 'js/realism.js'));
      const r = runBuilder(script, fx);
      assert.equal(r.status, 0, r.stderr + r.stdout);
      assert.equal(fs.existsSync(path.join(fx.out, 'js/realism.js')), false);
      assert.equal(bundleContains(fx, SECRET), false);
    } finally { cleanup(fx); }
  });
}

test('builder override outside temp is refused before touching output', () => {
  const fx = makeFixture();
  try {
    const r = spawnSync(process.execPath, [path.join(REPO, 'scripts/build_web.js')], {
      encoding: 'utf8',
      env: { ...process.env, ELAH_BUILD_ROOT: REPO, ELAH_BUILD_OUT: fx.out },
    });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr + r.stdout, /override refused/);
    assert.equal(fs.existsSync(fx.out), false);
  } finally { cleanup(fx); }
});

for (const script of ['build_web.js', 'build_mobile.js']) {
  test(`${script}: failed build preserves previous good bundle`, () => {
    const fx = makeFixture();
    try {
      assert.equal(runBuilder(script, fx).status, 0);
      fs.writeFileSync(path.join(fx.out, 'previous-marker.txt'), 'keep-me');
      fs.symlinkSync(path.join(fx.outside, 'secret.js'), path.join(fx.root, 'js/evil.js'));
      assert.notEqual(runBuilder(script, fx).status, 0);
      assert.equal(fs.readFileSync(path.join(fx.out, 'previous-marker.txt'), 'utf8'), 'keep-me');
      assert.equal(bundleContains(fx, SECRET), false);
    } finally { cleanup(fx); }
  });

  test(`${script}: case-variant realism file never ships`, () => {
    const fx = makeFixture();
    try {
      fs.writeFileSync(path.join(fx.root, 'js/REALISM.js'), SECRET);
      const r = runBuilder(script, fx);
      assert.equal(r.status, 0, r.stderr + r.stdout);
      assert.equal(fs.existsSync(path.join(fx.out, 'js/REALISM.js')), false);
      assert.equal(bundleContains(fx, SECRET), false);
    } finally { cleanup(fx); }
  });

  test(`${script}: excluded dir symlink and broken links inside excluded tree are skipped`, () => {
    const fx = makeFixture();
    try {
      fs.symlinkSync(fx.outside, path.join(fx.root, 'assets/real'));
      fs.mkdirSync(path.join(fx.root, 'assets/tex'), { recursive: true });
      fs.symlinkSync(path.join(fx.root, 'assets/tex/nope.png'), path.join(fx.root, 'assets/tex/broken.png'));
      fs.symlinkSync(path.join(fx.root, 'assets/tex'), path.join(fx.root, 'assets/tex/cycle'));
      const r = runBuilder(script, fx);
      assert.equal(r.status, 0, r.stderr + r.stdout);
      assert.equal(bundleContains(fx, SECRET), false);
    } finally { cleanup(fx); }
  });

  test(`${script}: missing required file/dir fails cleanly`, () => {
    const fx = makeFixture();
    try {
      fs.rmSync(path.join(fx.root, 'credits.html'));
      const r = runBuilder(script, fx);
      assert.notEqual(r.status, 0);
      assert.match(r.stderr + r.stdout, /missing: credits\.html/);
      assert.equal(fs.existsSync(fx.out), false);
    } finally { cleanup(fx); }
  });
}

test('build_web --check: manifest symlink, extra empty dir and ../ entry fail', () => {
  const fx = makeFixture();
  try {
    assert.equal(runBuilder('build_web.js', fx).status, 0);
    fs.mkdirSync(path.join(fx.out, 'empty-extra'));
    assert.notEqual(runBuilder('build_web.js', fx, ['--check']).status, 0);
    fs.rmSync(path.join(fx.out, 'empty-extra'), { recursive: true });
    const manifestPath = path.join(fx.out, 'build-manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.files.push({ path: '../outside/secret.js', bytes: 1, sha256: 'x' });
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    const escape = runBuilder('build_web.js', fx, ['--check']);
    assert.notEqual(escape.status, 0);
    assert.match(escape.stderr + escape.stdout, /unsafe\/duplicate manifest path/);
    manifest.files.pop();
    fs.writeFileSync(path.join(fx.outside, 'manifest.json'), JSON.stringify(manifest));
    fs.rmSync(manifestPath);
    fs.symlinkSync(path.join(fx.outside, 'manifest.json'), manifestPath);
    assert.notEqual(runBuilder('build_web.js', fx, ['--check']).status, 0);
  } finally { cleanup(fx); }
});



test('§51 builder output through symlinked parent cannot escape temp or enter root', () => {
  for (const target of ['outside-temp', 'root']) {
    const fx = makeFixture();
    try {
      const link = path.join(fx.base, 'out-link');
      // outside-temp: symlink parent resolves to filesystem root, so the
      // real output is outside OS temp and must be refused before writes.
      fs.symlinkSync(target === 'root' ? fx.root : path.parse(os.tmpdir()).root, link, 'dir');
      const r = spawnSync(process.execPath, [path.join(REPO, 'scripts/build_web.js')], {
        encoding: 'utf8',
        env: { ...process.env, ELAH_BUILD_ROOT: fx.root, ELAH_BUILD_OUT: path.join(link, 'elah-bundle-out-must-not-exist') },
      });
      assert.notEqual(r.status, 0, target + ': ' + r.stdout + r.stderr);
      assert.match(r.stderr + r.stdout, /builder path override refused/);
      assert.equal(fs.existsSync(path.join(fx.root, 'elah-bundle-out-must-not-exist')), false);
    } finally { cleanup(fx); }
  }
});

test('builder ROOT inside OUT is refused before anything is deleted', () => {
  for (const script of ['build_web.js', 'build_mobile.js']) {
    const fx = makeFixture();
    try {
      // OUT is the ancestor of ROOT: commitTmpOut would rename OUT aside
      // and recursively delete the old tree, source included.
      fs.writeFileSync(path.join(fx.base, 'keep.txt'), 'keep-me');
      for (const out of [fx.base, fx.root]) {
        const r = spawnSync(process.execPath, [path.join(REPO, 'scripts', script)], {
          encoding: 'utf8',
          env: { ...process.env, ELAH_BUILD_ROOT: fx.root, ELAH_BUILD_OUT: out },
        });
        assert.notEqual(r.status, 0, script + ' out=' + out);
        assert.match(r.stderr + r.stdout, /builder path override refused/);
        assert.equal(fs.readFileSync(path.join(fx.base, 'keep.txt'), 'utf8'), 'keep-me');
        assert.ok(fs.existsSync(path.join(fx.root, 'index.html')), 'source tree intact');
        assert.ok(fs.existsSync(path.join(fx.root, 'js/game.js')), 'source tree intact');
      }
    } finally { cleanup(fx); }
  }
});

test('build_web --check: required shell omission fails even with a self-consistent manifest', () => {
  const fx = makeFixture();
  try {
    for (const rel of ['style.css', 'js/pwa.js', 'assets/hero2.glb', 'vendor/three.module.min.js']) {
      assert.equal(runBuilder('build_web.js', fx).status, 0);
      const manifestPath = path.join(fx.out, 'build-manifest.json');
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const entry = manifest.files.find(f => f.path === rel);
      assert.ok(entry, rel + ' in built bundle');
      manifest.files = manifest.files.filter(f => f.path !== rel);
      manifest.totalBytes -= entry.bytes;
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
      fs.rmSync(path.join(fx.out, rel));
      const check = runBuilder('build_web.js', fx, ['--check']);
      assert.notEqual(check.status, 0, rel);
      assert.match(check.stderr + check.stdout, new RegExp('required shell file missing from bundle: ' + rel.replace(/[/.]/g, '\\$&')));
    }
  } finally { cleanup(fx); }
});

test('builders refuse a source tree missing required shell files', () => {
  for (const script of ['build_web.js', 'build_mobile.js']) {
    const fx = makeFixture();
    try {
      fs.rmSync(path.join(fx.root, 'js/pwa.js'));
      const r = runBuilder(script, fx);
      assert.notEqual(r.status, 0, script);
      assert.match(r.stderr + r.stdout, /required shell file missing from bundle source: js\/pwa\.js/);
      assert.equal(fs.existsSync(fx.out), false, 'no shell-less bundle emitted');
    } finally { cleanup(fx); }
  }
});


test('§57 case-colliding bundle paths refused; mobile --check is read-only', () => {
  const fx = makeFixture();
  try {
    fs.writeFileSync(path.join(fx.root, 'js/GAME.js'), 'window.__elah = {};');
    for (const script of ['build_web.js', 'build_mobile.js']) {
      const r = runBuilder(script, fx);
      assert.notEqual(r.status, 0, script);
      assert.match(r.stderr + r.stdout, /case\/unicode-colliding bundle paths/);
    }
    fs.rmSync(path.join(fx.root, 'js/GAME.js'));
    assert.equal(runBuilder('build_mobile.js', fx).status, 0);
    assert.equal(runBuilder('build_mobile.js', fx, ['--check']).status, 0);
    const gamePath = path.join(fx.out, 'js/game.js');
    fs.appendFileSync(gamePath, '\n// tamper');
    const check = runBuilder('build_mobile.js', fx, ['--check']);
    assert.notEqual(check.status, 0);
    assert.match(fs.readFileSync(gamePath, 'utf8'), /tamper/, '--check must not rebuild over tamper');
    const unknown = runBuilder('build_mobile.js', fx, ['--bogus']);
    assert.notEqual(unknown.status, 0);
    assert.match(unknown.stderr + unknown.stdout, /unknown argument/);
  } finally { cleanup(fx); }
});

test('§58 web --check normalized collisions; uppercase .JS QA scan in both builders', () => {
  const crypto = createRequire(import.meta.url)('node:crypto');
  for (const script of ['build_web.js', 'build_mobile.js']) {
    const fx = makeFixture();
    try {
      assert.equal(runBuilder(script, fx).status, 0, script);
      // Add a case-colliding twin plus an uppercase QA file, with a
      // self-consistent manifest: --check must still refuse.
      const manifestPath = path.join(fx.out, 'build-manifest.json');
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      for (const [rel, body] of [['JS/GAME.JS', 'window.__elah = {};'], ['js/extra.JS', 'window.__elah = {};']]) {
        const abs = path.join(fx.out, rel);
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, body);
        manifest.files.push({ path: rel, bytes: Buffer.byteLength(body), sha256: crypto.createHash('sha256').update(body).digest('hex') });
        manifest.totalBytes += Buffer.byteLength(body);
      }
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
      const check = runBuilder(script, fx, ['--check']);
      assert.notEqual(check.status, 0, `${script} --check must refuse case-colliding/QA bundle`);
    } finally { cleanup(fx); }
  }
});

test('§59 builder --check refuses oversized manifest before reading it whole', () => {
  for (const script of ['build_web.js', 'build_mobile.js']) {
    const fx = makeFixture();
    try {
      assert.equal(runBuilder(script, fx).status, 0, script);
      fs.writeFileSync(path.join(fx.out, 'build-manifest.json'), Buffer.alloc(1024 * 1024 + 1, 32));
      const check = runBuilder(script, fx, ['--check']);
      assert.notEqual(check.status, 0, script);
      assert.match(check.stderr + check.stdout, /1 MiB manifest cap/, script);
    } finally { cleanup(fx); }
  }
});

test('§62 empty required shell file fails build and --check', () => {
  for (const script of ['build_web.js', 'build_mobile.js']) {
    const fx = makeFixture();
    try {
      fs.writeFileSync(path.join(fx.root, 'index.html'), '');
      const r = runBuilder(script, fx);
      assert.notEqual(r.status, 0, script);
      assert.match(r.stderr + r.stdout, /required shell file is empty: index\.html/, script);
    } finally { cleanup(fx); }
    const fx2 = makeFixture();
    try {
      assert.equal(runBuilder(script, fx2).status, 0, script);
      const manifestPath = path.join(fx2.out, 'build-manifest.json');
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const entry = manifest.files.find(f => f.path === 'index.html');
      manifest.totalBytes -= entry.bytes; entry.bytes = 0;
      entry.sha256 = createRequire(import.meta.url)('node:crypto').createHash('sha256').update('').digest('hex');
      fs.writeFileSync(path.join(fx2.out, 'index.html'), '');
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
      const check = runBuilder(script, fx2, ['--check']);
      assert.notEqual(check.status, 0, `${script} --check empty shell`);
      assert.match(check.stderr + check.stdout, /required shell file is empty: index\.html/, script);
    } finally { cleanup(fx2); }
  }
});

test('§63 trailing dot/space bundle paths refused; woff2 allowed; caps shared', () => {
  const bx = createRequire(import.meta.url)('../scripts/bundle_exclusions.js');
  assert.equal(bx.forbiddenInBundle('js/evil.js '), true);
  assert.equal(bx.forbiddenInBundle('js/evil.js.'), true);
  assert.equal(bx.forbiddenInBundle('js/evil .js'), false);
  assert.equal(bx.forbiddenInBundle('assets/font.woff2'), false);
  assert.equal(bx.forbiddenInBundle('procedural-preview.html'), true);
  for (const script of ['build_web.js','build_mobile.js']) {
    const fx = makeFixture();
    try {
      fs.writeFileSync(path.join(fx.root,'js','evil.js '), 'window.__elah={};');
      const r = runBuilder(script, fx);
      assert.notEqual(r.status, 0, script);
      assert.match(r.stderr + r.stdout, /trailing dot\/space/, script);
    } finally { cleanup(fx); }
  }
});

test('§64 bundle path length cap matches server; manifest size asserted at build', () => {
  for (const script of ['build_web.js','build_mobile.js']) {
    const fx = makeFixture();
    try {
      fs.writeFileSync(path.join(fx.root,'assets','a'.repeat(210)+'.png'), 'x');
      const r = runBuilder(script, fx);
      assert.notEqual(r.status, 0, script);
      assert.match(r.stderr + r.stdout, /200-char server cap/, script);
    } finally { cleanup(fx); }
  }
  for (const script of ['build_web.js','build_mobile.js']) {
    const src = fs.readFileSync(new URL('../scripts/'+script, import.meta.url), 'utf8');
    assert.match(src, /manifestText[\s\S]*1024 \* 1024/, script);
  }
});

test('§69 bundle --check caps/schema before reads; no outside-bundle read', () => {
  for (const script of ['build_web.js', 'build_mobile.js']) {
    const fx = makeFixture();
    try {
      assert.equal(runBuilder(script, fx).status, 0, script);
      const manifestPath = path.join(fx.out, 'build-manifest.json');
      const good = fs.readFileSync(manifestPath, 'utf8');
      const writeManifest = m => fs.writeFileSync(manifestPath, JSON.stringify(m));
      // Extra sparse file not in manifest: refused from lstat/list alone,
      // never read for the SW cache hash.
      const extra = path.join(fx.out, 'extra.bin');
      fs.writeFileSync(extra, ''); fs.truncateSync(extra, 512 * 1024 * 1024);
      let check = runBuilder(script, fx, ['--check']);
      assert.notEqual(check.status, 0, script);
      assert.match(check.stderr + check.stdout, /file list differs from manifest/, script);
      assert.doesNotMatch(check.stderr + check.stdout, /cache hash does not match/, script);
      fs.rmSync(extra);
      // Unsafe outside path: refused as unsafe, outside JS never scanned.
      fs.writeFileSync(path.join(fx.outside, 'secret.js'), 'window.__elah = {};');
      const escapeManifest = JSON.parse(good);
      const crypto = createRequire(import.meta.url)('node:crypto');
      const outsideBody = fs.readFileSync(path.join(fx.outside, 'secret.js'));
      escapeManifest.files.push({ path: '../outside/secret.js', bytes: outsideBody.length,
        sha256: crypto.createHash('sha256').update(outsideBody).digest('hex') });
      escapeManifest.totalBytes += outsideBody.length;
      writeManifest(escapeManifest);
      check = runBuilder(script, fx, ['--check']);
      assert.notEqual(check.status, 0, script);
      assert.match(check.stderr + check.stdout, /unsafe\/duplicate manifest path/, script);
      assert.doesNotMatch(check.stderr + check.stdout, /strip_qa|__elah/, script);
      // Schema/cap refusals are clean, no stack traces.
      for (const bad of [
        { qaStripped: true, totalBytes: 0, files: [null] },
        { qaStripped: true, totalBytes: 0, files: 'nope' },
        { qaStripped: true, totalBytes: 1, files: [{ path: 'js/' + 'a'.repeat(210) + '.js', bytes: 1, sha256: '0'.repeat(64) }] },
        { qaStripped: true, totalBytes: 64 * 1024 * 1024 + 1,
          files: [{ path: 'index.html', bytes: 64 * 1024 * 1024 + 1, sha256: '0'.repeat(64) }] },
      ]) {
        writeManifest(bad);
        check = runBuilder(script, fx, ['--check']);
        assert.notEqual(check.status, 0, script);
        assert.doesNotMatch(check.stderr + check.stdout, /TypeError|at Object|node:internal/, script);
      }
      fs.writeFileSync(manifestPath, good);
      assert.equal(runBuilder(script, fx, ['--check']).status, 0, script);
    } finally { cleanup(fx); }
  }
});

test('§79 builder temp paths are unpredictable and pre-planted PID symlinks are never followed', () => {
  const bx = createRequire(import.meta.url)('../scripts/bundle_exclusions.js');
  const fx = makeFixture();
  try {
    fs.writeFileSync(path.join(fx.outside, 'keep.txt'), 'keep-me');
    // Predictable names from the old scheme, pre-planted as symlinks.
    fs.symlinkSync(fx.outside, `${fx.out}.tmp-${process.pid}`, 'dir');
    fs.symlinkSync(fx.outside, `${fx.out}.old-${process.pid}`, 'dir');
    const tmp1 = bx.prepareTmpOut(fx.out);
    const tmp2 = bx.prepareTmpOut(fx.out);
    assert.notEqual(tmp1, tmp2, 'each build gets a fresh temp dir');
    assert.ok(!tmp1.includes(String(process.pid)), 'temp name carries no PID');
    assert.equal(fs.lstatSync(tmp1).isSymbolicLink(), false);
    fs.writeFileSync(path.join(tmp1, 'index.html'), 'new-bundle');
    assert.equal(fs.existsSync(path.join(fx.outside, 'index.html')), false,
      'builder writes never land through the pre-planted symlink');
    bx.discardTmpOut(tmp2);
    // Commit over an existing bundle: the old tree goes to an
    // unpredictable aside path, not the pre-planted predictable symlink.
    fs.mkdirSync(fx.out, { recursive: true });
    fs.writeFileSync(path.join(fx.out, 'previous.txt'), 'old-bundle');
    bx.commitTmpOut(tmp1, fx.out);
    assert.equal(fs.readFileSync(path.join(fx.out, 'index.html'), 'utf8'), 'new-bundle');
    assert.equal(fs.readFileSync(path.join(fx.outside, 'keep.txt'), 'utf8'), 'keep-me',
      'victim tree untouched by commit cleanup');
    assert.equal(fs.lstatSync(`${fx.out}.old-${process.pid}`).isSymbolicLink(), true,
      'pre-planted predictable path left alone');
    // Preview packaging stages in an mktemp dir, not a PID path.
    const preview = fs.readFileSync(new URL('../scripts/package_preview.sh', import.meta.url), 'utf8');
    assert.match(preview, /mktemp -d "\$OUT_DIR\/\.elah-preview-stage\.XXXXXX"/);
    assert.doesNotMatch(preview, /\$\$/);
    // Inner swap: a symlink inside the temp tree refuses final verify.
    const inner = bx.prepareTmpOut(fx.out);
    fs.symlinkSync(path.join(fx.outside, 'keep.txt'), path.join(inner, 'evil.js'));
    assert.throws(() => bx.assertRegularTree(inner), /not regular/);
    bx.discardTmpOut(inner);
  } finally { cleanup(fx); }
});

test('§82 package.json and preview inputs refuse symlinks', () => {
  for (const script of ['build_web.js','build_mobile.js']) {
    const fx = makeFixture();
    try {
      fs.writeFileSync(path.join(fx.outside,'pkg.json'), JSON.stringify({name:SECRET,version:'9.9.9'}));
      fs.rmSync(path.join(fx.root,'package.json'));
      fs.symlinkSync(path.join(fx.outside,'pkg.json'), path.join(fx.root,'package.json'));
      const r = runBuilder(script, fx);
      assert.notEqual(r.status, 0, script);
      assert.equal(bundleContains(fx, SECRET), false, script);
    } finally { cleanup(fx); }
  }
  const preview = fs.readFileSync(new URL('../scripts/package_preview.sh', import.meta.url), 'utf8');
  assert.match(preview, /copy_preview_inputs\.js/);
  assert.doesNotMatch(preview, /^cp /m);
  assert.match(preview, /zip -qry/);
  const helper = fs.readFileSync(new URL('../scripts/copy_preview_inputs.js', import.meta.url), 'utf8');
  assert.match(helper, /verifyBundleTree/);
  assert.match(helper, /readRegularFileSync/);
  assert.match(helper, /manifestBytes/, '§101 preview ships verified manifest bytes, not a re-read');
  assert.doesNotMatch(helper, /copyIn\(path\.join\(root, 'dist-web', 'build-manifest\.json'\)/);
  assert.match(helper, /realDir\(path\.join\(root, 'docs'\)/);
});

test('§88 public bundle modes readable by serving user; old cleanup best-effort', () => {
  const bx = createRequire(import.meta.url)('../scripts/bundle_exclusions.js');
  const fx = makeFixture();
  try {
    const tmp = bx.prepareTmpOut(fx.out);
    fs.mkdirSync(path.join(tmp, 'js'));
    fs.writeFileSync(path.join(tmp, 'index.html'), 'new');
    fs.writeFileSync(path.join(tmp, 'js', 'game.js'), 'game');
    fs.chmodSync(tmp, 0o700); fs.chmodSync(path.join(tmp, 'js'), 0o700);
    fs.chmodSync(path.join(tmp, 'index.html'), 0o600); fs.chmodSync(path.join(tmp, 'js', 'game.js'), 0o600);
    bx.commitTmpOut(tmp, fx.out);
    assert.equal(fs.statSync(fx.out).mode & 0o777, 0o755);
    assert.equal(fs.statSync(path.join(fx.out, 'js')).mode & 0o777, 0o755);
    assert.equal(fs.statSync(path.join(fx.out, 'index.html')).mode & 0o777, 0o644);
    assert.equal(fs.statSync(path.join(fx.out, 'js', 'game.js')).mode & 0o777, 0o644);
    // Dev-qa output stays private.
    const devTmp = bx.prepareTmpOut(fx.out);
    fs.writeFileSync(path.join(devTmp, 'index.html'), 'dev');
    bx.commitTmpOut(devTmp, fx.out, { publicBundle: false });
    assert.equal(fs.statSync(fx.out).mode & 0o777, 0o700);
    // Cleanup failure after swap warns, never fails the committed build.
    const tmp2 = bx.prepareTmpOut(fx.out);
    fs.writeFileSync(path.join(tmp2, 'index.html'), 'newer');
    const realRm = fs.rmSync; const warnings = []; const realWarn = console.warn;
    fs.rmSync = (p, opts) => { if (String(p).includes('.old-')) throw Object.assign(new Error('denied'), { code: 'EACCES' }); return realRm(p, opts); };
    console.warn = (...a) => warnings.push(a.join(' '));
    try { bx.commitTmpOut(tmp2, fx.out); } finally { fs.rmSync = realRm; console.warn = realWarn; }
    assert.equal(fs.readFileSync(path.join(fx.out, 'index.html'), 'utf8'), 'newer');
    assert.ok(warnings.some(w => /old bundle cleanup failed/.test(w)), warnings.join(' | '));
    for (const name of fs.readdirSync(path.dirname(fx.out))) {
      if (name.includes('.old-')) fs.rmSync(path.join(path.dirname(fx.out), name), { recursive: true, force: true });
    }
  } finally { cleanup(fx); }
});

// Public-bundle QA strip (delight guardrails: strict locking, public online
// hidden, realism dev-only). Source keeps the QA bot/hook for browser tests;
// the shipped web/mobile bundles must not: ?bot / ?qaSpeed / ?qaRender /
// ?botMenu / direct ?l=N level jump / window.__elah / ?online=1 /
// ?realism=1 / ?dev=1 are all inert after this transform. Builders accept
// --dev-qa to retain the source behaviour for local QA builds only.
'use strict';

const FORBIDDEN = [
  /Q\.has\('bot'\)/, /'qaSpeed'/, /'qaRender'/, /'botMenu'/, /window\.__elah/,
  /params\.get\('online'\)/, /params\.get\('realism'\)/, /params\.get\('dev'\)/,
  /Q\.get\('l'\)/, /Q\.get\('hd'\)/, /Q\.get\('shotx'\)/,
];

function replaceExact(src, from, to, label) {
  if (!src.includes(from)) throw new Error(`strip_qa: expected source not found (${label}): ${from.slice(0, 80)}`);
  return src.replace(from, to);
}

function stripGameJs(src) {
  let s = src;
  s = replaceExact(s, "const BOT = Q.has('bot');",
    'const BOT = false; // QA bot stripped from public bundle (scripts/strip_qa.js)', 'BOT');
  s = replaceExact(s, "const QA_SPEED = BOT ? Math.max(1, Math.min(4, +Q.get('qaSpeed') || 1)) : 1;",
    'const QA_SPEED = 1;', 'QA_SPEED');
  s = replaceExact(s, "const BOT_MENU = BOT && Q.has('botMenu');",
    'const BOT_MENU = false;', 'BOT_MENU');
  s = replaceExact(s, "const QA_RENDER = BOT ? Math.max(1, Math.min(6, +Q.get('qaRender') || 1)) : 1;",
    'const QA_RENDER = 1;', 'QA_RENDER');
  s = replaceExact(s, "const HD = +(Q.get('hd') || 0);", 'const HD = 0;', 'HD');
  s = replaceExact(s, "const LQ = BOT ? Q.get('l') : null, LQO = qaLevel(LQ);",
    'const LQ = null, LQO = qaLevel(LQ); // no direct level jump: strict locking', 'level jump');
  s = replaceExact(s, "const SHOT_X = Math.max(0.2, +(Q.get('shotx') || 1));",
    'const SHOT_X = 1;', 'SHOT_X');
  // window.__elah is one huge assignment line in source.
  const lines = s.split('\n');
  const idx = lines.findIndex((l) => l.startsWith('window.__elah = '));
  if (idx < 0) throw new Error('strip_qa: window.__elah assignment not found');
  lines[idx] = '// QA hook stripped from public bundle (scripts/strip_qa.js); source retains it for browser tests.';
  s = lines.join('\n');
  return s;
}

function stripFeaturesJs(src) {
  let s = src;
  s = replaceExact(s, "const devOnline = params.get('online') === '1';",
    'const devOnline = false; // public bundle: online stays hidden (scripts/strip_qa.js)', 'online');
  s = replaceExact(s, "proceduralArena: params.get('dev') === '1',",
    'proceduralArena: false,', 'dev arena');
  s = replaceExact(s, `realismPreview: params.get('realism') === '1' &&
    !(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()),`,
    'realismPreview: false, // public bundle excludes realism pending provenance', 'realism');
  return s;
}

function assertNoQa(label, src) {
  for (const re of FORBIDDEN) {
    if (re.test(src)) throw new Error(`strip_qa: forbidden QA pattern ${re} still present in ${label}`);
  }
}

function stripBundleFile(rel, src) {
  let out = src;
  if (rel === 'js/game.js') out = stripGameJs(src);
  else if (rel === 'js/features.js') out = stripFeaturesJs(src);
  else return src;
  assertNoQa(rel, out);
  return out;
}

module.exports = { stripGameJs, stripFeaturesJs, stripBundleFile, assertNoQa, FORBIDDEN };

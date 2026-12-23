import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import stripQa from '../scripts/strip_qa.js';

const game = readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
const features = readFileSync(new URL('../js/features.js', import.meta.url), 'utf8');

test('public game.js has no QA bot/hook/level-jump gates', () => {
  const out = stripQa.stripBundleFile('js/game.js', game);
  assert.match(out, /const BOT = false;/);
  assert.match(out, /const QA_SPEED = 1;/);
  assert.match(out, /const LQ = null/);
  assert.ok(!out.includes('window.__elah'));
  assert.ok(!out.includes("'qaSpeed'") && !out.includes("'botMenu'"));
});

test('public features.js keeps online/realism/dev hidden', () => {
  const out = stripQa.stripBundleFile('js/features.js', features);
  assert.match(out, /const devOnline = false;/);
  assert.match(out, /realismPreview: false,/);
  assert.match(out, /proceduralArena: false,/);
});

test('strip fails loudly if source drifts', () => {
  assert.throws(() => stripQa.stripGameJs('const BOT = true;'), /expected source not found/);
});

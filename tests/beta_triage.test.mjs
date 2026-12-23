import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReport, classify, redact, triage, formatRows } from '../scripts/beta_triage.js';

const SAMPLE = `ELAH WARRIOR beta report
version: 2.0.0-beta.1 · chapters: 36
level/world: 7/7 · phase: play · stage: breach · chapters done: 6/36
fps: 14 · quality: low · screen=800x360
errors: none captured
feedback: Game froze on the boss, had to kill the app. +234 801 234 5678 a@b.com`;

test('parses in-game report fields and redacts contact details', () => {
  const r = parseReport(SAMPLE);
  assert.equal(r.version, '2.0.0-beta.1');
  assert.equal(r.level, '7');
  assert.equal(r.stage, 'breach');
  assert.equal(r.fps, 14);
  assert.ok(!r.feedback.includes('@'));
  assert.ok(!/\d{4}/.test(r.feedback));
  assert.equal(redact('mail x@y.org'), 'mail [email redacted]');
});

test('classifies severity per triage handbook', () => {
  assert.deepEqual(classify(parseReport(SAMPLE)), { category: 'crash/softlock', severity: 'S0' });
  assert.equal(classify({ feedback: 'boss is impossible on touch', errors: '' }).severity, 'S1');
  assert.equal(classify({ feedback: 'love it, gave me chills', errors: '' }).severity, 'S3');
  assert.equal(classify({ feedback: 'something odd', errors: 'TypeError: x' }).severity, 'S1');
});

test('triage assigns IDs and flags duplicates by fingerprint', () => {
  const rows = triage([SAMPLE, SAMPLE], { wave: 2, start: 5 });
  assert.equal(rows[0].id, 'ELAH-B2-005');
  assert.equal(rows[1].status, 'duplicate');
  assert.equal(rows[1].duplicateOf, 'ELAH-B2-005');
  assert.match(formatRows(rows, 'md'), /ELAH-B2-005/);
  assert.match(formatRows(rows, 'csv'), /"crash\/softlock","S0"/);
  assert.equal(JSON.parse(formatRows(rows, 'json')).length, 2);
});

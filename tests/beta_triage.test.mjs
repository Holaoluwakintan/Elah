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

test('parses diagnostics v2 fields (date/wave/variant/boss/dpr/p95/settings/input)', () => {
  const r = parseReport(`ELAH WARRIOR beta report
version: 2.0.0-beta.1 · chapters: 36
date/time: 2026-12-23T20:00:00.000Z · wave: 7 · endless variant: valley · boss: captain
level/world: 1/1 · phase: play · stage: - · chapters done: 0/36
fps: 30 · quality: med · DPR: 2.00 · draw calls: 40 · tris: 1000
cpu update/render ms: 1.0/2.0 · frame median/p95/long/worst: 16/33/2/50ms · load ms: 900
device: touch=true cores=8 memoryGB=4 screen=800x360 standalone=true input=touch ua=Test
settings: difficulty=warrior lang=yo flashReduction=true
errors: none captured
feedback: captions too small`);
  assert.equal(r.endlessVariant, 'valley');
  assert.equal(r.boss, 'captain');
  assert.equal(r.dpr, '2.00');
  assert.equal(r.frameP95, '33');
  assert.match(r.settings, /flashReduction=true/);
  assert.equal(r.standalone, 'true');
  assert.equal(r.input, 'touch');
});

test('csv output guards formula injection', () => {
  const rows = triage([`ELAH WARRIOR beta report\nfeedback: =cmd|calc`], { wave: 1, start: 1 });
  assert.match(formatRows(rows, 'csv'), /"'=cmd/);
});

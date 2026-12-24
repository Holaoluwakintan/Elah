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

test('redact strips labelled secrets, tokens, invite codes and URL queries', () => {
  const out = redact('password: hunter2 token=abc123 room code: ELAH42 Bearer xyz.123 ' +
    'see https://example.com/join?code=ELAH42&x=1 mail a@b.com call +234 801 234 5678');
  for (const secret of ['hunter2', 'abc123', 'ELAH42', 'xyz.123', 'a@b.com', '801']) {
    assert.ok(!out.includes(secret), `leaked ${secret}: ${out}`);
  }
  assert.match(out, /example\.com\/join\?\[redacted\]/);
  // Diagnostics survive: ISO dates and short numbers are not phone numbers.
  assert.match(redact('date/time: 2026-12-23T20:00:00.000Z fps: 30'), /2026-12-23/);
  const r = parseReport('ELAH WARRIOR beta report\ndate/time: 2026-12-23T20:00:00.000Z · wave: 1\nfeedback: ok');
  assert.equal(r.dateTime, '2026-12-23T20:00:00.000Z');
});

test('negated defects do not page as S0; flashing-health reports do', () => {
  assert.notEqual(classify({ feedback: 'no crash, no lag, love it', errors: '' }).severity, 'S0');
  assert.equal(classify({ feedback: "didn't crash once, great", errors: '' }).severity, 'S3');
  assert.deepEqual(classify({ feedback: 'the flashes gave me a migraine', errors: '' }),
    { category: 'accessibility', severity: 'S0' });
  assert.equal(classify({ feedback: 'game froze, had to kill it', errors: '' }).severity, 'S0');
});

test('fingerprint is unicode-aware and blank reports do not false-dupe', () => {
  const yo1 = triage(['feedback: Ìmọ́lẹ̀ náà pọ̀ jù, kò ṣeé kà rárá ní ojú ìwé yìí'], {})[0];
  const yo2 = triage(['feedback: Ohùn orin náà dákẹ́ pátápátá ní ìpele kẹta'], {})[0];
  assert.notEqual(yo1.fingerprint, yo2.fingerprint);
  const blanks = triage([
    'version: 1\nerrors: TypeError: a\nfeedback: ',
    'version: 1\nerrors: RangeError: b\nfeedback: ',
  ], {});
  assert.equal(blanks[1].status, 'new');
});

test('triage/formatRows survive hostile and malformed input', () => {
  assert.deepEqual(triage('nope'), []);
  assert.deepEqual(triage(null), []);
  const rows = triage([null, 42, 'feedback: <script>alert(1)</script> | `tick`'], { wave: -3, start: 'x' });
  assert.equal(rows[0].id, 'ELAH-B1-001');
  const md = formatRows(rows, 'md');
  assert.ok(!md.includes('<script>'), md);
  assert.match(md, /&lt;script>/);
  assert.ok(!md.includes(' | `tick`'), md);
  // Oversized paste is capped, not hung on.
  const big = parseReport('feedback: ' + 'x'.repeat(500_000));
  assert.ok(big.feedback.length <= 200_000);
});

test('§49 redact invite fragments, challenge/group codes, cookies, phones', () => {
  const out = redact('https://elah.test/#coop=ABCD2345 ELAH1.abcDEF123 ELAHG1.xyz789 elah_session=abc.def X-ELAH-Admin: hunter2 call (0803) 123-4567');
  for (const leak of ['ABCD2345','abcDEF123','xyz789','abc.def','hunter2','0803']) assert.ok(!out.includes(leak), leak + ' leaked: ' + out);
});


test('§51 diagnostics report id survives redaction; game phase not boss phase', () => {
  const raw = [
    'ELAH WARRIOR beta report',
    'report id: 20261224-2058-AB12',
    'version: 2.0.0-beta.1 · level/world: 34 jerusalem · phase: play · stage: endurance',
    'boss: THE STONING · boss phase: 2',
    'feedback: boss bar missing',
  ].join('\n');
  const parsed = parseReport(raw);
  assert.equal(parsed.reportId, '20261224-2058-AB12');
  assert.equal(parsed.phase, 'play');
  assert.equal(parsed.level, '34');
  assert.ok(redact(raw).includes('20261224-2058-AB12'));
});


test('§52 structured beta choices set severity floor and dedupe identity', () => {
  const mk = (category, severity, feedback) => [
    'ELAH WARRIOR beta report',
    'report id: 20261224-2200-AB12',
    'version: 2.0.0-beta.1 · chapters: 36',
    'date/time: 2026-12-24T21:00:00.000Z · wave: 9 · endless variant: lions · boss: Goliath of Gath · boss phase: 2',
    `category: ${category} · severity: ${severity} · frequency: Every time`,
    'level/world: 1/elah · phase: play · stage: duel · chapters done: 0/36',
    'errors: none captured',
    `feedback: ${feedback}`,
  ].join('\n');
  for (const category of ['Crash/freeze', 'Save/progress', 'Softlock/stuck']) {
    assert.equal(classify(parseReport(mk(category, 'Blocks me', '(none written)'))).severity, 'S0', category);
  }
  assert.equal(classify(parseReport(mk('Crash/freeze', 'Blocks me', 'great game, love it'))).severity, 'S0');
  assert.equal(classify(parseReport(mk('Controls', 'Blocks me', 'please look'))).severity, 'S1');
  assert.equal(classify(parseReport(mk('Visual', 'Suggestion', 'great game, love it'))).severity, 'S3');
  const rows = triage([
    mk('Crash/freeze', 'Blocks me', '(none written)'),
    mk('Save/progress', 'Blocks me', '(none written)'),
    mk('Controls', 'Blocks me', '(none written)'),
  ], { wave: 3, start: 1 });
  assert.deepEqual(rows.map(r => r.status), ['new', 'new', 'new']);
  assert.equal(rows[0].boss, 'Goliath of Gath');
  assert.equal(rows[0].gameWave, '9');
  const md = formatRows(rows, 'md');
  for (const field of ['20261224-2200-AB12', 'Crash/freeze', 'Blocks me', 'Every time', 'Goliath of Gath']) {
    assert.ok(md.includes(field), `markdown missing ${field}`);
  }
  assert.ok(formatRows(rows, 'csv').includes('"Goliath of Gath"'));
});

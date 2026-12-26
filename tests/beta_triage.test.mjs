import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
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
  const mk = (category, severity, feedback, reportId = '20261224-2200-AB12') => [
    'ELAH WARRIOR beta report',
    `report id: ${reportId}`,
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
  // Distinct report ids: same id would dedupe first (edited resend), so
  // structured-identity distinctness is shown across different reports.
  const rows = triage([
    mk('Crash/freeze', 'Blocks me', '(none written)', '20261224-2200-AB12'),
    mk('Save/progress', 'Blocks me', '(none written)', '20261224-2201-CD34'),
    mk('Controls', 'Blocks me', '(none written)', '20261224-2202-EF56'),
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

test('classification table: praise, negation and context do not page as defects', () => {
  const praise = [
    'love the music, great story', 'hot soundtrack, amazing art',
    'screenshot attached, love it', 'village looks beautiful',
    'start screen art is amazing', 'touching story, gave me chills',
    'great touch controls', 'subtitles are clear and great',
    'contrast is great', 'colours are beautiful', 'frame rate is smooth',
    'fps counter is great', 'battery life is great',
    'slow motion effect is cool', 'damage numbers feel great',
    'boss fight is hard but fair, love it', 'impossible to put down',
    'too hard to put down, addictive', 'passwordless login is great',
    'password reset worked, thanks', 'collected tokens in the token shop, fun',
    'token of appreciation, thank you', 'no data leak, all good',
    'crash course level is fun', 'crashing waves look beautiful',
    'had to kill the boss twice, great fight', 'frozen lake level is beautiful',
    'fade to black screen transition is smooth', 'seizure warning is clear',
    'epilepsy warning is clear, great',
  ];
  for (const feedback of praise) {
    assert.deepEqual(classify({ feedback, errors: '' }),
      { category: 'suggestion', severity: 'S3' }, feedback);
  }
  const negated = [
    'no crash, no lag, love it', "didn't crash once, great",
    'never had a crash or a freeze', 'without any lag or stutter',
    "hasn't frozen at all", 'no longer freezes, thanks',
    "it doesn't lag anymore", "boss isn't impossible",
    'not too hard, just right', 'no problems with the buttons',
    "buttons aren't unresponsive", 'lag is gone now',
    'stopped crashing after update', 'crash-free and lag-free, amazing',
    'no migraine, no seizure, flashes fine', "didn't make me dizzy",
    'I have epilepsy and flash reduction works great, no seizure',
    'my save was not wiped', 'progress gone up a lot, love it',
    "subtitles aren't missing", "music isn't silent",
  ];
  for (const feedback of negated) {
    assert.equal(classify({ feedback, errors: '' }).severity, 'S3', feedback);
  }
  // Gameplay idiom, not a defect page (exact bucket is unclassified).
  assert.notEqual(classify({ feedback: 'I froze the enemy with the freeze ability', errors: '' }).severity, 'S0');
});

test('classification table: genuine defects keep category and severity', () => {
  const table = [
    ['game froze on the boss, had to kill the app', 'crash/softlock', 'S0'],
    ['black screen on launch', 'crash/softlock', 'S0'],
    ["won't load", 'crash/softlock', 'S0'],
    ['progress gone after update', 'crash/softlock', 'S0'],
    ['save wiped', 'crash/softlock', 'S0'],
    ['character stuck in the wall', 'crash/softlock', 'S0'],
    ['boss froze and stopped moving', 'crash/softlock', 'S0'],
    ['my email was leaked', 'security/privacy', 'S0'],
    ["someone else's save is showing", 'security/privacy', 'S0'],
    ['leaderboard is visible', 'security/privacy', 'S0'],
    ['asked me for my password', 'security/privacy', 'S0'],
    ['token was exposed in the link', 'security/privacy', 'S0'],
    ['flashes gave me a migraine', 'accessibility', 'S0'],
    ['had a seizure during the flashing', 'accessibility', 'S0'],
    ['made me vomit', 'accessibility', 'S0'],
    ['lag on the boss', 'performance', 'S1'],
    ['memory leak after an hour', 'performance', 'S1'],
    ['phone gets hot and battery drain is bad', 'performance', 'S1'],
    ['slow loading everywhere', 'performance', 'S1'],
    ['joystick drifts left', 'controls', 'S1'],
    ['button unresponsive', 'controls', 'S1'],
    ["can't move", 'controls', 'S1'],
    ['boss is impossible on touch', 'balance/difficulty', 'S1'],
    ['damage too high, one-shot me', 'balance/difficulty', 'S1'],
    ["can't read the text", 'accessibility', 'S1'],
    ['captions too small', 'accessibility', 'S1'],
    ['no subtitles', 'accessibility', 'S1'],
    ['screen flashes white', 'accessibility', 'S1'],
    ['no sound at all', 'audio', 'S2'],
    ['music stops in chapter 3', 'audio', 'S2'],
    ['music is too loud', 'audio', 'S2'],
    ['went silent after the cutscene', 'audio', 'S2'],
    ['texture glitch on the gate', 'visual', 'S2'],
    ['texture is blurry', 'visual', 'S2'],
    ['model clipping through the wall', 'visual', 'S2'],
    ['typo in the verse', 'story/text', 'S2'],
    ['yoruba translation wrong', 'story/text', 'S2'],
    ['please add a photo mode', 'suggestion', 'S3'],
    ['buttons', 'controls', 'S1'],
    ['music', 'audio', 'S2'],
    ['subtitles', 'accessibility', 'S1'],
    ['something odd', 'unclassified', 'S2'],
    // Mixed clauses: the defect clause wins over praise/negation clauses.
    ['love it but the button is unresponsive', 'controls', 'S1'],
    ['great music but it crashes', 'crash/softlock', 'S0'],
    ['no crash but the lag is bad', 'performance', 'S1'],
    ['not only laggy but it crashes', 'crash/softlock', 'S0'],
    ['no doubt it crashes every time', 'crash/softlock', 'S0'],
  ];
  for (const [feedback, category, severity] of table) {
    assert.deepEqual(classify({ feedback, errors: '' }), { category, severity }, feedback);
  }
});

test('feedback is classified separately from captured errors', () => {
  const table = [
    // Error words never lend a category to praise/defect feedback.
    ['love it, great music', 'TypeError: token is not defined at freeze (hot.js:1)', 'suggestion', 'S3'],
    ['music stops', 'Error: crash in lag handler', 'audio', 'S2'],
    // Generic captured errors are only the error-log fallback.
    ['something odd', 'TypeError: x', 'error-log', 'S1'],
    ['', 'TypeError: cannot read password of undefined', 'error-log', 'S1'],
    ['(none written)', 'RangeError: bad length', 'error-log', 'S1'],
    // Fatal captured errors escalate: the game did not run.
    ['love it', '2026-12-24T00:00:00.000Z boot L-/-: failed', 'crash/softlock', 'S0'],
    ['love it', 'webgl-context-lost L1/play: lost', 'crash/softlock', 'S0'],
    ['(none written)', 'fatal: out of memory', 'crash/softlock', 'S0'],
    // A restored context is not fatal.
    ['love it', 'webgl-context-lost L1/play: lost || webgl-context-restored L1/play: ok', 'suggestion', 'S3'],
    ['great', 'none captured', 'suggestion', 'S3'],
  ];
  for (const [feedback, errors, category, severity] of table) {
    assert.deepEqual(classify({ feedback, errors }), { category, severity },
      `${feedback} / ${errors}`);
  }
  // Structured report with no feedback line: diagnostics are not feedback.
  const boot = parseReport([
    'ELAH WARRIOR early boot report',
    'version: 2.0.0-beta.1',
    'date/time: 2026-12-24T22:00:00.000Z',
    'errors: 2026-12-24T22:00:00.000Z boot: token freeze lag',
  ].join('\n'));
  assert.equal(boot.feedback, '');
  assert.deepEqual(classify(boot), { category: 'crash/softlock', severity: 'S0' });
});

test('endless mode/variant/seed and date parse and output in all formats', () => {
  const report = [
    'ELAH WARRIOR beta report',
    'report id: 20261224-2308-AB12',
    'version: 2.0.0-beta.1 · chapters: 36',
    'date/time: 2026-12-24T22:08:49.000Z · local: 12/24/2026, 11:08:49 PM Africa/Lagos · wave: 9 · endless mode: daily · endless variant: lions · endless seed: elah-daily-2026-12-24 · boss: Goliath of Gath · boss phase: 2',
    'category: Controls · severity: Blocks me · frequency: Every time',
    'level/world: 1/elah · phase: play · stage: duel · chapters done: 0/36',
    'errors: none captured',
    'feedback: button unresponsive',
  ].join('\n');
  const parsed = parseReport(report);
  assert.equal(parsed.dateTime, '2026-12-24T22:08:49.000Z');
  assert.equal(parsed.localDateTime, '12/24/2026, 11:08:49 PM Africa/Lagos');
  assert.equal(parsed.endlessMode, 'daily');
  assert.equal(parsed.endlessVariant, 'lions');
  assert.equal(parsed.endlessSeed, 'elah-daily-2026-12-24');
  const rows = triage([report], { wave: 1, start: 1 });
  for (const field of ['dateTime', 'localDateTime', 'endlessMode', 'endlessVariant', 'endlessSeed']) {
    assert.equal(rows[0][field], parsed[field], field);
  }
  for (const format of ['md', 'csv']) {
    const out = formatRows(rows, format);
    for (const value of ['2026-12-24T22:08:49.000Z', '12/24/2026, 11:08:49 PM Africa/Lagos',
      'daily', 'lions', 'elah-daily-2026-12-24']) {
      assert.ok(out.includes(value), `${format} missing ${value}`);
    }
  }
  const json = JSON.parse(formatRows(rows, 'json'))[0];
  assert.equal(json.endlessSeed, 'elah-daily-2026-12-24');
  assert.equal(json.endlessMode, 'daily');

  // Date/seed/mode/variant in other shapes: locale date with spaces,
  // space-separated equals labels, generic labels, spaced challenge seed.
  const shapes = [
    ['date/time: 24 Dec 2026 23:08 WAT · wave: 3 · endless mode: weekly · endless variant: jericho · endless seed: elah-week-2966 · boss: -',
      '24 Dec 2026 23:08 WAT', '', 'weekly', 'jericho', 'elah-week-2966'],
    ['date/time: 2026-12-24 23:08:49 · local: 24/12/2026, 23:08:49 Africa/Lagos · wave: 3',
      '2026-12-24 23:08:49', '24/12/2026, 23:08:49 Africa/Lagos', '', '', ''],
    ['endless_mode=laststand endless_variant=valley endless_seed=laststand-1766610529000',
      '', '', 'laststand', 'valley', 'laststand-1766610529000'],
    ['mode: laststand · variant: Valley of Elah · seed: 1234567890123 · boss: -',
      '', '', 'laststand', 'Valley of Elah', '1234567890123'],
    ['endless mode: daily · endless variant: lions · endless seed: my custom seed 42 · boss: captain',
      '', '', 'daily', 'lions', 'my custom seed 42'],
  ];
  for (const [line, dateTime, localDateTime, mode, variant, seed] of shapes) {
    const r = parseReport(`ELAH WARRIOR beta report\n${line}\nfeedback: ok`);
    assert.equal(r.dateTime, dateTime, line);
    assert.equal(r.localDateTime, localDateTime, line);
    assert.equal(r.endlessMode, mode, line);
    assert.equal(r.endlessVariant, variant, line);
    assert.equal(r.endlessSeed, seed, line);
  }
});

test('labelled seed survives redaction; unlabelled lookalikes do not', () => {
  // Epoch/hex/numeric seeds look like phones/tokens but are public ids.
  assert.match(redact('endless seed: laststand-1766610529000 · boss: -'),
    /laststand-1766610529000/);
  assert.match(redact('seed: abcdef0123456789abcdef0123456789abcdef01'),
    /abcdef0123456789abcdef0123456789abcdef01/);
  assert.match(redact('endless seed: my custom seed 42 · boss: captain'),
    /my custom seed 42/);
  // The exception is label-scoped: bare numbers and real secrets still go.
  assert.ok(!redact('call 1766610529000').includes('1766610529000'));
  const mixed = redact('seed: elah-daily-2026-12-24 password: hunter2 token=abc123');
  assert.ok(mixed.includes('elah-daily-2026-12-24'), mixed);
  assert.ok(!mixed.includes('hunter2') && !mixed.includes('abc123'), mixed);
  // Dates are not phone numbers, labelled or not.
  assert.match(redact('call +234 801 234 5678 on 24-12-2026'), /24-12-2026/);
  assert.ok(!redact('call +234 801 234 5678 on 24-12-2026').includes('801'));
});

test('dedupe: report id first (edited resend), then full-feedback fingerprint', () => {
  const mk = (id, feedback) => [
    'ELAH WARRIOR beta report',
    `report id: ${id}`,
    'version: 2.0.0-beta.1',
    'category: Controls · severity: Blocks me · frequency: Once',
    'level/world: 1/elah · phase: play · stage: duel',
    'errors: none captured',
    `feedback: ${feedback}`,
  ].join('\n');
  const rows = triage([
    mk('20261224-2308-AB12', 'button unresponsive'),
    mk('20261224-2308-AB12', 'edited: actually the music stops'), // edit resend
    mk('20261224-2310-CD34', 'edited: actually the music stops'), // matches edit
    mk('20261224-2311-EF56', 'button unresponsive'), // fingerprint dupe
    mk('20261224-2312-GH78', 'joystick drifts left'),
  ], {});
  assert.deepEqual(rows.map((r) => [r.status, r.duplicateOf]), [
    ['new', ''],
    ['duplicate', 'ELAH-B1-001'],
    ['duplicate', 'ELAH-B1-001'],
    ['duplicate', 'ELAH-B1-001'],
    ['new', ''],
  ]);
  // Full feedback: same opening, different ending is not a duplicate;
  // identical words under case/punctuation changes are.
  const opening = 'the boss fight in the valley was going well until the second phase started and then';
  const full = triage([
    mk('20261224-2308-AAAA', `${opening} everything changed completely for me`),
    mk('20261224-2309-BBBB', `${opening} my save was wiped entirely`),
    mk('20261224-2310-CCCC', `${opening} everything changed completely for me!!!`.toUpperCase()),
  ], {});
  assert.deepEqual(full.map((r) => r.status), ['new', 'new', 'duplicate']);
  assert.equal(full[2].duplicateOf, 'ELAH-B1-001');
  assert.notEqual(full[0].fingerprint, full[1].fingerprint);
});

test('§56 blank structured choices parse empty and never create a false floor', () => {
  const blank = parseReport([
    'ELAH WARRIOR beta report',
    'version: 2.0.0-beta.1',
    'category:  · severity:  · frequency:  · expected/screenshot/network/save attached/contact: write in feedback if relevant',
    'errors: none captured',
    'feedback: I love it',
  ].join('\n'));
  assert.equal(blank.category, '');
  assert.equal(blank.playerSeverity, '');
  assert.equal(blank.frequency, '');
  assert.notEqual(classify(blank).severity, 'S0');
  const crashNoSeverity = parseReport([
    'ELAH WARRIOR beta report',
    'category: Crash/freeze · severity:  · frequency:  · expected/screenshot/network/save attached/contact: write in feedback if relevant',
    'errors: none captured',
    'feedback: I love it',
  ].join('\n'));
  assert.equal(crashNoSeverity.category, 'Crash/freeze');
  assert.equal(crashNoSeverity.playerSeverity, '');
  assert.notEqual(classify(crashNoSeverity).severity, 'S0');
});

test('§58 handbook S0 phrasing, prose-secret redaction, Blocks-me floor', () => {
  for (const feedback of [
    'great game but my save disappeared',
    'No crash but the save is gone',
    'it deleted my save',
    'my save file is corrupted',
    'progress disappeared after update',
    'locked chapter is playable',
    'multiplayer button is showing',
  ]) assert.equal(classify({ feedback, errors: '' }).severity, 'S0', feedback);
  for (const feedback of ['save did not disappear', 'multiplayer is not showing', 'my save was not wiped']) {
    assert.equal(classify({ feedback, errors: '' }).severity, 'S3', feedback);
  }
  const secret = 'my password is hunter2 and the invite code is ABCD1234, room code ZX99Q, my token is abc123secret';
  const rows = triage([secret], {});
  for (const out of [redact(secret), rows[0].summary, formatRows(rows, 'md'), formatRows(rows, 'csv')]) {
    for (const value of ['hunter2', 'ABCD1234', 'ZX99Q', 'abc123secret']) assert.ok(!out.includes(value), value);
  }
  assert.match(redact('password is wrong'), /password is wrong/);
  assert.match(redact('invite code screen is broken'), /invite code screen is broken/);
  for (const category of ['Visual', 'Audio', 'Story/text', 'Difficulty/balance', 'Other']) {
    const r = classify(parseReport(`ELAH WARRIOR beta report\ncategory: ${category} · severity: Blocks me · frequency: Once\nerrors: none captured\nfeedback: (none written)`));
    assert.ok(['S0', 'S1'].includes(r.severity), `${category} Blocks me -> ${r.severity}`);
  }
});

test('§59 ui stack parses into triage; CLI input is bounded while reading', t => {
  const report = [
    'ELAH WARRIOR beta report',
    'version: 2.0.0-beta.1 · chapters: 36',
    'level/world: 1/1 · phase: play · paused: true · stage: - · seq: - · chapters done: 0/36',
    'ui: blessing-screen>paused>settings',
    'errors: none captured',
    'feedback: stuck on a panel',
  ].join('\n');
  assert.equal(parseReport(report).ui, 'blessing-screen>paused>settings');
  const rows = triage([report], {});
  assert.equal(rows[0].ui, 'blessing-screen>paused>settings');
  assert.match(formatRows(rows, 'md'), /blessing-screen>paused>settings/);
  assert.match(formatRows(rows, 'csv'), /"blessing-screen>paused>settings"/);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-triage59-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const big = path.join(dir, 'big.txt');
  fs.writeFileSync(big, Buffer.alloc(10 * 1024 * 1024 + 1, 97));
  const script = new URL('../scripts/beta_triage.js', import.meta.url).pathname;
  const r = spawnSync(process.execPath, [script, big], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Report input too large/);
  const stdin = spawnSync(process.execPath, [script, '--stdin'], { input: Buffer.alloc(10 * 1024 * 1024 + 1, 97), encoding: 'utf8', maxBuffer: 1024 * 1024 });
  assert.equal(stdin.status, 2);
  assert.match(stdin.stderr, /Report input too large/);
});

test('§62 triage CLI runs from a path with spaces; bundle cap is total', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah triage 62-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const script = path.join(dir, 'beta triage.js');
  fs.copyFileSync(new URL('../scripts/beta_triage.js', import.meta.url), script);
  const report = path.join(dir, 'report.txt');
  fs.writeFileSync(report, 'ELAH WARRIOR beta report\nfeedback: stuck\n');
  const ok = spawnSync(process.execPath, [script, report], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /stuck/);
  const a = path.join(dir, 'a.txt'), b = path.join(dir, 'b.txt');
  fs.writeFileSync(a, Buffer.alloc(6 * 1024 * 1024, 97));
  fs.writeFileSync(b, Buffer.alloc(6 * 1024 * 1024, 98));
  const big = spawnSync(process.execPath, [script, a, b], { encoding: 'utf8' });
  assert.equal(big.status, 2);
  assert.match(big.stderr, /Report input too large/);
});

test('§64 triage Markdown cannot inject images or links from feedback', () => {
  const md = formatRows([{ summary: '![x](https://tracker.example/pixel.png) [click](https://evil.example)' }], 'md');
  assert.doesNotMatch(md, /(?<!\\)!\[x\]\(/);
  assert.doesNotMatch(md, /(?<!\\)\]\(https:/);
  assert.match(md, /tracker\.example/);
});

test('§67 structured S0 never downgraded; save/prose secrets redacted', () => {
  const mk=(c,s)=>classify(parseReport(`category: ${c} · severity: ${s}\nfeedback: (none written)`));
  for (const c of ['Crash/freeze','Softlock/stuck','Save/progress'])
    for (const s of ['Annoying','Minor','Suggestion']) assert.equal(mk(c,s).severity,'S0',`${c}/${s}`);
  const out=redact('save: eyJfdjoyLCJkb25lIjp7IjEiOnRydWV9fQ== password hunter2 invite: AB12CD token abcdefghij password is wrong');
  assert.ok(!out.includes('eyJfdjoy')&&!out.includes('hunter2')&&!out.includes('AB12CD')&&!out.includes('abcdefghij'),out);
  assert.match(out,/password is wrong/);
});

test('§86 boot reports parse build, screen, touch and S0', () => {
  const early = parseReport([
    'ELAH WARRIOR early boot report',
    'version: 2.0.0-beta.1',
    'page: / · screen: 390x844 · touch: true',
    'errors: 2026-12-25T12:00:00.000Z boot: Failed to fetch',
  ].join('\n'));
  assert.equal(early.screen, '390x844');
  assert.equal(early.touch, 'true');
  assert.deepEqual(classify(early), { category: 'crash/softlock', severity: 'S0' });

  const legacy = parseReport('ELAH 2.0.0-beta.1 boot error\n2026-12-25T12:00:00.000Z Failed to fetch');
  assert.equal(legacy.version, '2.0.0-beta.1');
  assert.match(legacy.errors, /^boot:/);
  assert.equal(legacy.feedback, '');
  assert.deepEqual(classify(legacy), { category: 'crash/softlock', severity: 'S0' });
});

test('§100 redact whole Authorization/Cookie header values', () => {
  const out = redact('Authorization: Basic dXNlcjpoaW50ZXIy\nCookie: a=1; b=supersecretvalue\nSet-Cookie: elah_session=abc123; HttpOnly\nfeedback: ok');
  for (const leak of ['dXNlcjpoaW50ZXIy', 'supersecretvalue', 'abc123']) assert.ok(!out.includes(leak), leak + ' leaked: ' + out);
  assert.match(out, /feedback: ok/);
  const long = redact('Authorization: Basic ' + 'A'.repeat(2100) + 'TAILSECRET123\nhttps://x.example/p?' + 'q'.repeat(2100) + 'URLTAIL456\nfeedback: ok');
  assert.ok(!long.includes('TAILSECRET123'), 'long header tail leaked');
  assert.ok(!long.includes('URLTAIL456'), 'long URL query tail leaked');
  assert.match(long, /feedback: ok/);
});

test('§104 redact quoted prose passwords, URL userinfo, phone after time:', () => {
  for (const [input, leak] of [
    ['my password is "hunter2secret"', 'hunter2secret'],
    ["my password is 'hunter2secret'", 'hunter2secret'],
    ['password is !hunter2secret', 'hunter2secret'],
    ['see https://user:hunter2secret@localhost/path', 'hunter2secret'],
    ['time: 0803 123 4567', '0803'],
  ]) assert.ok(!redact(input).includes(leak), input + ' leaked: ' + redact(input));
  assert.equal(redact('password is wrong'), 'password is wrong');
  assert.match(redact('date/time: 2026-12-26 01:30 WAT'), /2026-12-26/);
});

test('§105 redact seed/date label holds and prose secrets under old threshold', () => {
  for (const [input, leak] of [
    ['endless seed: token-abcdef123456', 'abcdef123456'],
    ['seed: password123', 'password123'],
    ['seed: 0803 123 4567', '0803'],
    ['time: call 0803 123 4567', '0803'],
    ['date: phone 08031234567', '08031234567'],
    ['my password is hunter', 'hunter'],
    ['password is correct horse battery staple', 'horse'],
    ['the code is ABCD1234', 'ABCD1234'],
    ['invite ABCD1234', 'ABCD1234'],
    ['token is abcdef', 'abcdef'],
  ]) assert.ok(!redact(input).includes(leak), input + ' leaked: ' + redact(input));
  assert.equal(redact('password is wrong'), 'password is wrong');
  assert.equal(redact('seed: 1234567890123'), 'seed: 1234567890123');
  assert.match(redact('date/time: 2026-12-26 08:30 WAT'), /2026-12-26/);
});

test('§108 seed label hold cannot preserve embedded phone or room code', () => {
  for (const [input, leak] of [
    ['endless seed: call 0803 123 4567', '0803'],
    ['endless seed: my room ABCD1234', 'ABCD1234'],
    ['seed: 08031234567', '08031234567'],
    ['seed: ABCD1234', 'ABCD1234'],
  ]) assert.ok(!redact(input).includes(leak), input + ' leaked: ' + redact(input));
  assert.equal(redact('seed: 1234567890123'), 'seed: 1234567890123');
  assert.match(redact('endless seed: elah-daily-2026-12-24 · boss: -'), /elah-daily-2026-12-24/);
  assert.match(redact('seed: abcdef0123456789abcdef0123456789abcdef01'), /abcdef0123456789/);
});

test('§109 seed hold cannot preserve lowercase room code or slash/underscore phone', () => {
  for (const [input, leak] of [
    ['seed: abcd1234', 'abcd1234'],
    ['seed: 0803/123/4567', '0803'],
    ['seed: 0803_123_4567', '0803'],
  ]) assert.ok(!redact(input).includes(leak), input + ' leaked: ' + redact(input));
  assert.equal(redact('seed: 1234567890123'), 'seed: 1234567890123');
  assert.match(redact('seed: laststand-1767225600000'), /laststand-1767225600000/);
});

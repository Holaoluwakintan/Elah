#!/usr/bin/env node
'use strict';
/*
 * Local filesystem moderation CLI. It never enables public online.
 * Require explicit opt-in so an accidental run cannot mutate records:
 *   ELAH_MODERATION_ADMIN=1 node scripts/moderation_admin.js list
 * Optional ELAH_DATA_DIR selects the same data dir as server.js.
 */
const path = require('path');
const { ModerationStore, cleanNote } = require('../server/moderation');
const { LeaderboardStore } = require('../server/store');
const { cleanDisplayName } = require('../server/security');

if (process.env.ELAH_MODERATION_ADMIN !== '1') {
  console.error('Refusing: set ELAH_MODERATION_ADMIN=1 for local moderation administration.');
  process.exit(2);
}
const dataDir = process.env.ELAH_DATA_DIR || path.join(__dirname, '..', '.elah-data');
const moderation = new ModerationStore(dataDir);
const store = new LeaderboardStore(dataDir);
if (!moderation.healthy || !store.healthy) {
  console.error('Moderation/leaderboard storage is corrupt; failing closed.');
  process.exit(1);
}
const [cmd, arg, ...rest] = process.argv.slice(2);
const note = cleanNote(rest.join(' '));
if (note === null) { console.error('Invalid note'); process.exit(2); }
function out(value) { console.log(JSON.stringify(value, null, 2)); }

try {
  if (cmd === 'list') {
    out({ ...moderation.snapshot(200), leaderboard: store.adminListScores(200) });
  } else if (cmd === 'resolve' || cmd === 'dismiss') {
    const report = moderation.setReportStatus(arg, cmd === 'resolve' ? 'resolved' : 'dismissed', note, Date.now());
    if (!report) throw new Error('report not found');
    moderation.recordAudit({ action: cmd === 'resolve' ? 'resolve_report' : 'dismiss_report', actor: 'local-cli', detail: `report ${report.id}` });
    out({ report });
  } else if (['mute', 'unmute', 'block', 'unblock'].includes(cmd)) {
    // Usage: mute <name> [minutes] [note...]. Name is one shell argument.
    const name = cleanDisplayName(arg, null);
    if (!name) throw new Error('invalid warrior name');
    let minutes = 0;
    let actionNote = note;
    if (rest.length && /^\d+$/.test(rest[0])) {
      minutes = Math.min(525600, Number(rest[0]));
      actionNote = cleanNote(rest.slice(1).join(' '));
    }
    const action = moderation.addAction({ action: cmd, targetName: name, minutes, note: actionNote, at: Date.now(), actor: 'local-cli' });
    moderation.recordAudit({ action: cmd, actor: 'local-cli', detail: `name ${name}` });
    out({ action });
  } else if (cmd === 'hide-score' || cmd === 'restore-score') {
    const score = store.setScoreHidden(arg, cmd === 'hide-score');
    if (!score) throw new Error('score not found');
    moderation.recordAudit({ action: cmd === 'hide-score' ? 'hide_score' : 'restore_score', actor: 'local-cli', detail: `score ${arg}` });
    out({ score });
  } else if (cmd === 'flag-score' || cmd === 'unflag-score') {
    const flag = moderation.setScoreFlag(arg, cmd === 'flag-score', note, Date.now());
    moderation.recordAudit({ action: cmd === 'flag-score' ? 'flag_score' : 'unflag_score', actor: 'local-cli', detail: `score ${arg}` });
    out(flag);
  } else {
    console.error('Usage: list | resolve <reportId> [note] | dismiss <reportId> [note] | mute|unmute|block|unblock <name> [minutes] [note] | hide-score|restore-score|flag-score|unflag-score <scoreId> [note]');
    process.exit(2);
  }
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

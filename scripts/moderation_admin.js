#!/usr/bin/env node
'use strict';
/*
 * Local filesystem moderation CLI. It never enables public online.
 * Require explicit opt-in so an accidental run cannot mutate records:
 *   ELAH_MODERATION_ADMIN=1 node scripts/moderation_admin.js list
 * Optional ELAH_DATA_DIR selects the same data dir as server.js.
 * Optional ELAH_IDEMPOTENCY_KEY makes a mutation safely retryable:
 * the same key + same command replays the stored result instead of
 * applying (and auditing) twice.
 *
 * The CLI takes the same instance lock as the server: while a server
 * process owns the data directory the CLI refuses to run (use the
 * loopback HTTP admin API instead), so CLI writes can never race or
 * silently diverge from the server's in-memory stores. Pending
 * hide/restore intents are reconciled under the lock before acting.
 */
const path = require('path');
const { ModerationStore, cleanNote } = require('../server/moderation');
const { LeaderboardStore } = require('../server/store');
const { InstanceLock } = require('../server/instance_lock');
const { executeAdminAction } = require('../server/admin_actions');
const { cleanDisplayName } = require('../server/security');

if (process.env.ELAH_MODERATION_ADMIN !== '1') {
  console.error('Refusing: set ELAH_MODERATION_ADMIN=1 for local moderation administration.');
  process.exit(2);
}
const dataDir = process.env.ELAH_DATA_DIR || path.join(__dirname, '..', '.elah-data');
const lock = new InstanceLock(dataDir);
if (!lock.acquire()) {
  console.error('Refusing: another ELAH instance owns ' + dataDir +
    ' (server running?). Use the loopback HTTP admin API, or stop the server first.');
  process.exit(1);
}

function out(value) { console.log(JSON.stringify(value, null, 2)); }

let exitCode = 0;
try {
  const moderation = new ModerationStore(dataDir);
  const store = new LeaderboardStore(dataDir);
  if (!moderation.healthy || !store.healthy) {
    console.error('Moderation/leaderboard storage is corrupt; failing closed.');
    exitCode = 1;
  } else {
    // Converge any hide/restore interrupted by a crash before acting.
    moderation.reconcileScoreVisibilityIntents(store);
    const [cmd, arg, ...rest] = process.argv.slice(2);
    const note = cleanNote(rest.join(' '));
    if (note === null) { console.error('Invalid note'); exitCode = 2; }
    else {
      const idempotencyKey = process.env.ELAH_IDEMPOTENCY_KEY || '';
      const act = (fields) => executeAdminAction({
        moderation, store, note, at: Date.now(), actor: 'local-cli', idempotencyKey, ...fields,
      }).body;
      if (cmd === 'list') {
        // list [level] [limit] [offset]: one page size/offset for
        // reports/actions/audit and the leaderboard, totals included
        // (same paging contract as GET /api/admin/moderation).
        const level = arg === undefined ? null : (/^\d+$/.test(arg) && +arg >= 1 && +arg <= 36 ? +arg : undefined);
        if (level === undefined) throw new Error('list level must be 1-36');
        if (rest.length > 2 || rest.some(v => !/^\d+$/.test(v))) throw new Error('list limit/offset must be non-negative integers');
        const limit = rest[0] === undefined ? 200 : Number(rest[0]);
        const offset = rest[1] === undefined ? 0 : Number(rest[1]);
        if (limit < 1 || limit > 1000 || offset > 100000) throw new Error('list limit must be 1-1000 and offset 0-100000');
        const snap = moderation.snapshot(limit, offset);
        const leaderboardTotal = store.adminCountScores(level);
        out({
          ...snap, leaderboardLevel: level, leaderboardLimit: limit,
          leaderboardOffset: offset, leaderboardTotal,
          totals: { ...snap.totals, leaderboard: leaderboardTotal },
          leaderboard: store.adminListScores(limit, level, offset).map(row => ({ ...row, flagged: Object.hasOwn(snap.scoreFlags, row.id) && !!snap.scoreFlags[row.id] })),
        });
      } else if (cmd === 'resolve' || cmd === 'dismiss') {
        out(act({ action: cmd === 'resolve' ? 'resolve_report' : 'dismiss_report', reportId: arg }));
      } else if (['mute-session', 'unmute-session', 'block-session', 'unblock-session'].includes(cmd)) {
        if (!/^[a-f0-9]{64}$/.test(arg || '')) throw new Error('session hash must be 64 hex chars');
        let minutes = 0;
        let actionNote = note;
        // §103 minutes only for mute/block: a leading numeric word in
        // an unmute/unblock note is note text, not a duration.
        if ((cmd === 'mute-session' || cmd === 'block-session') && rest.length && /^\d+$/.test(rest[0])) {
          minutes = Number(rest[0]); // §88 shared validation rejects >525600 instead of clamping
          actionNote = cleanNote(rest.slice(1).join(' '));
          if (actionNote === null) throw new Error('Invalid note');
        } else if (cmd === 'mute-session' || cmd === 'block-session') {
          throw new Error('minutes is required for mute/block; use 0 for permanent');
        }
        out(act({ action: cmd.replace('-session', ''), targetSessionHash: arg, minutes, note: actionNote }));
      } else if (['mute', 'unmute', 'block', 'unblock'].includes(cmd)) {
        // Usage: mute <name> <minutes> [note...] (0 = permanent, explicit).
        // Name is one shell argument.
        const name = cleanDisplayName(arg, null);
        if (!name) throw new Error('invalid warrior name');
        let minutes = 0;
        let actionNote = note;
        if ((cmd === 'mute' || cmd === 'block') && rest.length && /^\d+$/.test(rest[0])) {
          minutes = Number(rest[0]); // §88 shared validation rejects >525600 instead of clamping
          actionNote = cleanNote(rest.slice(1).join(' '));
          if (actionNote === null) throw new Error('Invalid note');
        } else if (cmd === 'mute' || cmd === 'block') {
          throw new Error('minutes is required for mute/block; use 0 for permanent');
        }
        out(act({ action: cmd, targetName: name, minutes, note: actionNote }));
      } else if (cmd === 'hide-score' || cmd === 'restore-score') {
        out(act({ action: cmd === 'hide-score' ? 'hide_score' : 'restore_score', scoreId: arg }));
      } else if (cmd === 'flag-score' || cmd === 'unflag-score') {
        out(act({ action: cmd === 'flag-score' ? 'flag_score' : 'unflag_score', scoreId: arg }));
      } else {
        console.error('Usage: list [level] [limit] [offset] | resolve <reportId> [note] | dismiss <reportId> [note] | mute|block <name> <minutes> [note] | unmute|unblock <name> [note] | mute-session|block-session <sha256> <minutes> [note] | unmute-session|unblock-session <sha256> [note] | hide-score|restore-score|flag-score|unflag-score <scoreId> [note]');
        exitCode = 2;
      }
    }
  }
} catch (e) {
  console.error(e.message);
  exitCode = 1;
} finally {
  lock.release();
}
process.exit(exitCode);

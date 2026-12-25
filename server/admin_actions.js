'use strict';
const crypto = require('crypto');
const { cleanDisplayName } = require('./security');

/*
 * One shared admin-mutation path for the HTTP admin API and the local
 * CLI, so both get identical atomicity: moderation mutation + audit +
 * idempotency record in a single persist (ModerationStore.adminMutate),
 * and leaderboard hide/restore via a durable pending intent reconciled
 * against the leaderboard file. Not-found targets never persist.
 * Callers validate transport concerns (auth, note shape)
 * and pass normalized fields; this module validates minutes and the target and
 * executes. Online stays hidden; this enables nothing by itself.
 */

function adminError(status, message) {
  return Object.assign(new Error(message), { status });
}
function fingerprintOf(fields) {
  return crypto.createHash('sha256').update(JSON.stringify(fields)).digest('hex');
}
function mapIdempotencyError(e) {
  // Closed-report refusal (409) and other status-carrying errors pass
  // through unchanged; idempotent replays never reach apply, so a
  // replay of the closing action still returns its stored result.
  if (e && e.code === 'REPORT_CLOSED') throw adminError(409, 'Report already closed');
  if (e && e.code === 'IDEMPOTENCY_CONFLICT') throw adminError(409, 'Idempotency key reused with a different request');
  if (e && e.code === 'BAD_IDEMPOTENCY_KEY') throw adminError(400, 'Invalid idempotency key');
  if (e && e.code === 'ADMIN_INTENTS_FULL') throw adminError(503, 'Too many pending admin intents');
  if (e && e.code === 'MODERATION_CAPACITY') throw adminError(503, 'Moderation action store at capacity');
  throw e;
}

function executeAdminAction({ moderation, store, action, reportId, scoreId, targetName, targetSessionHash, minutes, note = '', at = Date.now(), actor = 'local-admin', idempotencyKey = '' }) {
  if ((action === 'mute' || action === 'block') && minutes === undefined) {
    throw Object.assign(new Error('minutes is required for mute/block; use 0 for permanent'), { status: 400 }); // §66
  }
  if (['mute', 'unmute', 'block', 'unblock'].includes(action) && minutes !== undefined &&
      (!Number.isInteger(minutes) || minutes < 0 || minutes > 525600)) {
    throw adminError(400, 'minutes must be an integer 0-525600'); // §88 shared HTTP/CLI validation, no silent clamp
  }
  if (minutes === undefined) minutes = 0;
  try {
    if (action === 'resolve_report' || action === 'dismiss_report') {
      if (typeof reportId !== 'string' || !reportId) throw adminError(400, 'Invalid report');
      const fingerprint = fingerprintOf([action, reportId, note]);
      const out = moderation.adminMutate({
        action, actor, at, idempotencyKey, fingerprint, status: 200,
        apply: () => {
          const report = moderation._applyReportStatus(reportId, action === 'resolve_report' ? 'resolved' : 'dismissed', note, at);
          return report ? { result: { report: { ...report } }, detail: `report ${report.id}`, note } : null;
        },
      });
      if (!out) throw adminError(404, 'Report not found');
      return { status: out.status, body: out.result, replayed: !!out.replayed };
    }
    if (['mute', 'unmute', 'block', 'unblock'].includes(action)) {
      const name = (targetName === undefined || targetName === null || targetName === '') ? '' : cleanDisplayName(targetName, null);
      const hash = (targetSessionHash === undefined || targetSessionHash === null) ? '' : targetSessionHash;
      if (((targetName !== undefined && targetName !== null && targetName !== '') && !name) ||
          (hash && !/^[a-f0-9]{64}$/.test(hash)) || (!name && !hash)) {
        throw adminError(400, 'Invalid moderation target');
      }
      const effectiveMinutes = (action === 'unmute' || action === 'unblock') ? 0 : minutes;
      const fingerprint = fingerprintOf([action, name || '', hash || '', effectiveMinutes, note]);
      const out = moderation.adminMutate({
        action, actor, at, idempotencyKey, fingerprint, status: 201,
        apply: () => {
          const entry = moderation._applyAction({ action, targetName: name || '', targetSessionHash: hash || '', minutes: effectiveMinutes, note, at, actor });
          return {
            result: { action: { ...entry } },
            detail: name ? `name ${name}` : `session ${hash.slice(0, 12)}…`, note,
          };
        },
      });
      return { status: out.status, body: out.result, replayed: !!out.replayed };
    }
    if (action === 'hide_score' || action === 'restore_score') {
      if (typeof scoreId !== 'string' || !scoreId) throw adminError(400, 'Invalid score');
      const hidden = action === 'hide_score';
      const fingerprint = fingerprintOf([action, scoreId, note]);
      // A completed replay answers even if the score was since evicted;
      // a genuinely new hide/restore for a missing score persists nothing.
      const replay = moderation.peekIdempotency(idempotencyKey, fingerprint, at);
      if (replay) return { status: replay.status, body: replay.result, replayed: true };
      if (!store.getScore(scoreId)) throw adminError(404, 'Score not found');
      const begun = moderation.beginScoreVisibilityIntent({
        action, scoreId, hidden, actor, at, idempotencyKey, fingerprint, note,
      });
      if (begun.replayed) return { status: begun.status, body: begun.result, replayed: true };
      let score;
      try {
        score = store.setScoreHidden(scoreId, hidden);
      } catch (e) {
        // Known leaderboard failure: withdraw the intent so a later
        // reconcile does not roll forward a request the operator was
        // told failed. If the withdraw itself fails, the intent stays
        // pending and reconcile converges it (audited) on next start.
        try { moderation.abortScoreVisibilityIntent(begun.intent.id); } catch { /* left pending */ }
        throw e;
      }
      if (!score) { // evicted between the existence check and the write
        try { moderation.abortScoreVisibilityIntent(begun.intent.id); } catch { /* left pending */ }
        throw adminError(404, 'Score not found');
      }
      // If this persist fails, the intent remains pending and startup /
      // next-admin reconcile completes the audit exactly once.
      moderation.completeScoreVisibilityIntent(begun.intent.id, { score }, at);
      return { status: 200, body: { score }, replayed: false };
    }
    if (action === 'flag_score' || action === 'unflag_score') {
      if (typeof scoreId !== 'string' || !scoreId) throw adminError(400, 'Invalid score');
      const fingerprint = fingerprintOf([action, scoreId, note]);
      const replay = moderation.peekIdempotency(idempotencyKey, fingerprint, at);
      if (replay) return { status: replay.status, body: replay.result, replayed: true };
      const orphanFlag = action === 'unflag_score' && moderation.data && Object.hasOwn(moderation.data.scoreFlags, scoreId);
      if (!store.getScore(scoreId) && !orphanFlag) throw adminError(404, 'Score not found'); // orphan flag must stay removable (§64)
      const out = moderation.adminMutate({
        action, actor, at, idempotencyKey, fingerprint, status: 200,
        apply: () => ({
          result: moderation._applyScoreFlag(scoreId, action === 'flag_score', note, at),
          detail: `score ${scoreId}`, note,
        }),
      });
      return { status: out.status, body: out.result, replayed: !!out.replayed };
    }
    throw adminError(400, 'Unknown moderation action');
  } catch (e) {
    mapIdempotencyError(e);
  }
}

module.exports = { executeAdminAction, adminError };

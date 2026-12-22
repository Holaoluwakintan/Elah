// ELAH feature gates.
//
// Phase 0 decision (2026-12-22): single-player excellence first, online second.
// Multiplayer and the public leaderboard stay OFF by default until the
// Phase 7 security rebuild and Phase 8 multiplayer correctness gates pass.
//
// Developers may opt in locally with ?online=1 for testing. That flag must
// never be used as a public launch switch: Phase 7 rebuilt the server
// security foundation, but Phase 8 fairness, hosting/account ownership
// and moderation decisions still gate going public (docs/DECISIONS.md).
const params = new URLSearchParams(location.search);
const devOnline = params.get('online') === '1';

export const FEATURES = Object.freeze({
  online: devOnline,
  multiplayer: devOnline,
  leaderboard: devOnline,
  // Realism is an explicitly labelled optional preview, not a main mode,
  // until Phase 6 decides integration vs preview vs removal. Phase 6
  // decision (pending delight approval): web-only preview; the mobile
  // bundle excludes it consistently (scripts/build_mobile.js), so the
  // link is hidden inside the Capacitor native shell.
  realismPreview: !(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()),
});

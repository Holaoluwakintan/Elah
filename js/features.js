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
  // Realism is an explicitly labelled optional preview, not a main mode.
  // Per-file provenance is incomplete, so the public web/mobile bundles
  // exclude it. Local development may reveal the source preview with
  // ?realism=1; that flag is not a public launch switch.
  proceduralArena: params.get('dev') === '1',
  realismPreview: params.get('realism') === '1' &&
    !(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()),
});

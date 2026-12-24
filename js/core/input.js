// Pure input helpers (Phase 4 extraction from game.js).
// Game keys must be ignored while typing in a form field.
export const isTypingTarget = (e) => {
  const t = e && e.target;
  return !!(t && (t.isContentEditable || (t.closest && t.closest('input, textarea, select, [contenteditable]'))));
};
// Sprint toggle latch: sprint exists only in the escape, so presses
// elsewhere never flip/pre-arm it (stale latch clears). Turning ON needs
// already moving (>0.3, the sprint-engage magnitude); OFF always works.
// Hold mode ignores the latch. Tick: stop/hide/tire ends toggle sprint
// (caller does not tick while rolling, so sprint survives a roll).
export function nextSprintLatch(opts = {}) {
  const { mode, latch, active, moving } = opts || {};
  if (mode !== 'toggle' || !active || latch) return false;
  return !!moving;
}
export function sprintLatchAfterTick(latch, opts = {}) {
  const { moving, hiding, tired } = opts || {};
  return !!(latch && moving && !hiding && !tired);
}
// Buffered press queue: press() stamps an action, take() consumes it if it
// is still inside the buffer window. nowFn is injected for testability.
export function createPressQueue(nowFn, actions = ['attack', 'sling', 'dodge', 'parry', 'execute', 'interact']) {
  const q = {};
  for (const a of actions) q[a] = -9;
  return {
    q,
    press(k) { if (Object.hasOwn(q, k)) q[k] = nowFn(); },
    clear() { for (const a of actions) q[a] = -9; },
    take(k, win = 0.32) { const t = nowFn(); if (Object.hasOwn(q, k) && t >= q[k] && t - q[k] < win) { q[k] = -9; return true; } return false; },
  };
}

// Gyro yaw: choose the tilt axis for the current screen orientation,
// ignore hand tremor inside a deadzone, and cap the turn rate. Returns
// radians/second; caller multiplies by dt and sensitivity settings.
export function gyroYawRate({ beta = 0, gamma = 0, baseBeta = 0, baseGamma = 0, angle = 0 } = {}) {
  const a = ((Math.round(angle / 90) % 4) + 4) % 4;
  const raw = a === 1 ? -(beta - baseBeta) : a === 3 ? (beta - baseBeta) : a === 2 ? -(gamma - baseGamma) : (gamma - baseGamma);
  if (!Number.isFinite(raw)) return 0;
  const excess = Math.max(0, Math.min(20, Math.abs(raw) - 2.5));
  return Math.sign(raw) * excess * 0.12;
}

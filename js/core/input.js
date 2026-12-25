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
  // Wrap deltas across the sensor boundary: beta 179 vs base -179 is a
  // 2-degree tilt, not 358; gamma wraps at +-90 the same way.
  const wrap = (d, period) => { if (!Number.isFinite(d)) return d; d %= period; if (d > period / 2) d -= period; if (d < -period / 2) d += period; return d; };
  const dBeta = wrap(beta - baseBeta, 360), dGamma = wrap(gamma - baseGamma, 180);
  const raw = a === 1 ? -dBeta : a === 3 ? dBeta : a === 2 ? -dGamma : dGamma;
  if (!Number.isFinite(raw)) return 0;
  const excess = Math.max(0, Math.min(20, Math.abs(raw) - 2.5));
  return Math.sign(raw) * excess * 0.12;
}

// Active gamepad selection: first-connected is often an idle/virtual pad.
// Switch only on fresh activity (button edge or strong axis), prefer the
// standard mapping, and report switches so callers can seed button state
// (a held button on the new pad must not refire as a fresh press).
export function padActivity(pad, prevButtons = [], prevAxes = null) {
  if (!pad || !pad.connected) return 0;
  let score = 0;
  (pad.buttons || []).forEach((b, i) => {
    const down = !!(b && (typeof b === 'object' ? b.pressed : b > 0.5));
    if (down && !prevButtons[i]) score += 2;
  });
  // Axes steal only on a fresh crossing into strong deflection: a
  // resting/drifting second pad must never ping-pong control away.
  (pad.axes || []).forEach((a, i) => {
    const prev = prevAxes ? Math.abs(prevAxes[i] || 0) : 0;
    if (Math.abs(a || 0) > 0.55 && prev <= 0.55) score += 1;
  });
  return score;
}
export function selectActiveGamepad(pads, activeIndex = -1, prevByIndex = {}, prevAxesByIndex = {}) {
  const list = [...(pads || [])].map((pad, index) => ({ pad, index })).filter(x => x.pad && x.pad.connected);
  if (!list.length) return { pad: null, index: -1, switched: activeIndex !== -1 };
  const current = list.find(x => x.index === activeIndex);
  let best = null;
  for (const x of list) {
    const score = padActivity(x.pad, prevByIndex[x.index] || [], prevAxesByIndex[x.index] || null) + (x.pad.mapping === 'standard' ? 0.1 : 0);
    if (!best || score > best.score) best = { ...x, score };
  }
  // Fresh activity on another pad wins; otherwise keep the current pad
  // (held buttons/axes alone never steal), else best/first standard.
  if (best && best.index !== activeIndex && best.score >= 1) return { pad: best.pad, index: best.index, switched: true };
  if (current) return { pad: current.pad, index: current.index, switched: false };
  const pick = list.find(x => x.pad.mapping === 'standard') || list[0];
  return { pad: pick.pad, index: pick.index, switched: true };
}

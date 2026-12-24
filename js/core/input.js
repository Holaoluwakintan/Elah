// Pure input helpers (Phase 4 extraction from game.js).
// Game keys must be ignored while typing in a form field.
export const isTypingTarget = (e) => {
  const t = e && e.target;
  return !!(t && (t.isContentEditable || (t.closest && t.closest('input, textarea, select, [contenteditable]'))));
};
// Buffered press queue: press() stamps an action, take() consumes it if it
// is still inside the buffer window. nowFn is injected for testability.
export function createPressQueue(nowFn, actions = ['attack', 'sling', 'dodge', 'parry', 'execute']) {
  const q = {};
  for (const a of actions) q[a] = -9;
  return {
    q,
    press(k) { if (Object.hasOwn(q, k)) q[k] = nowFn(); },
    take(k, win = 0.32) { const t = nowFn(); if (Object.hasOwn(q, k) && t >= q[k] && t - q[k] < win) { q[k] = -9; return true; } return false; },
  };
}

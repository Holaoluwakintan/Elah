// Flow-scoped, pause-aware story timers (Phase 4 extraction from game.js).
// sleep/until/after do not advance while held (paused / tab hidden, as the
// caller defines it), and a flow bump cancels them: a stale callback from
// the previous run can never fire into the new one, and a cancelled sleep
// never resolves, so the abandoned flow stops where it is.
// Dependencies are injected so the semantics are unit-testable with a fake
// clock; defaults are the browser globals game.js used inline.
export function createFlowTimers({
  getFlow,
  isHeld,
  nowMs = () => performance.now(),
  schedule = (fn, ms) => setTimeout(fn, ms),
  interval = (fn, ms) => setInterval(fn, ms),
  clearIntervalFn = (id) => clearInterval(id),
}) {
  const sleep = (ms) => new Promise(r => {
    const flow = getFlow();
    let left = Math.max(0, ms), last = nowMs();
    const tick = () => {
      if (getFlow() !== flow) return; // cancelled: never resolves, flow stops here
      const t = nowMs();
      if (isHeld()) { last = t; schedule(tick, 100); return; }
      left -= t - last; last = t; // real elapsed time, so a busy main thread cannot stretch story timers
      if (left <= 0) r(); else schedule(tick, Math.min(left, 100));
    };
    tick();
  });
  const until = (fn) => new Promise(r => {
    const flow = getFlow();
    const t = interval(() => {
      if (getFlow() !== flow) { clearIntervalFn(t); return; }
      if (!isHeld() && fn()) { clearIntervalFn(t); r(); }
    }, 100);
  });
  const after = (ms, fn) => { const flow = getFlow(); sleep(ms).then(() => { if (getFlow() === flow) fn(); }); };
  return { sleep, until, after };
}

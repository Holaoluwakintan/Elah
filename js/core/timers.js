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
    let left = Number.isFinite(ms) ? Math.max(0, ms) : 0, last = nowMs(); // NaN/Infinity must not busy-loop or hang a flow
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
    let errors = 0;
    const t = interval(() => {
      if (getFlow() !== flow) { clearIntervalFn(t); return; }
      if (isHeld()) return;
      let ok = false;
      try { ok = !!fn(); errors = 0; } catch { errors += 1; }
      // Throwing predicate: give up after ~5s instead of softlocking.
      if (ok || errors >= 50) { clearIntervalFn(t); r(); }
    }, 100);
  });
  const after = (ms, fn) => { const flow = getFlow(); sleep(ms).then(() => { if (getFlow() === flow) fn(); }); };
  return { sleep, until, after };
}

// Bounded serial queue for toasts / sound captions / screen-reader
// announcements: items show one at a time for their full dwell instead
// of overwriting each other, identical repeats are deduped, and the
// waiting queue is capped (oldest waiting item dropped past the cap, so
// a burst can never grow memory or lag minutes behind the game).
// schedule/clearSchedule are injected for fake-clock unit tests.
export function createSerialQueue({ max = 4, schedule = (fn, ms) => setTimeout(fn, ms), clearSchedule = (id) => clearTimeout(id), onShow = () => {}, onHide = () => {} } = {}) {
  const cap = Math.max(0, Math.floor(Number.isFinite(max) ? max : 4));
  let queue = [], current = null, timer = null;
  const keyOf = (item) => (item && typeof item === 'object' && item.key != null ? String(item.key) : null);
  function pump() {
    if (current || !queue.length) return;
    current = queue.shift();
    onShow(current);
    const ms = Math.max(0, Number.isFinite(current.ms) ? current.ms : 0);
    timer = schedule(() => { timer = null; current = null; onHide(); pump(); }, ms);
  }
  return {
    push(item) {
      if (!item || typeof item !== 'object') return false;
      const k = keyOf(item);
      if (k != null && ((current && keyOf(current) === k) || queue.some((q) => keyOf(q) === k))) return false;
      while (queue.length >= cap && queue.length) queue.shift(); // bounded: drop oldest waiting, never the showing item
      if (cap === 0 && current) return false;
      queue.push(item);
      pump();
      return true;
    },
    clear() {
      queue = [];
      if (timer != null) { clearSchedule(timer); timer = null; }
      if (current) { current = null; onHide(); }
    },
    get size() { return queue.length + (current ? 1 : 0); },
    get pending() { return queue.length; },
    get showing() { return current; },
  };
}

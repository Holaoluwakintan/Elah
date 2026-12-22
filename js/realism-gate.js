// Realism preview lazy gate (extracted Phase 9 for CSP).
// Lazy gate (Phase 6): the heavy preview module/assets load only after an
// explicit start (or a QA flag), never merely by opening this page.
(() => {
  const qs = new URLSearchParams(location.search);
  const start = () => { const s = document.createElement('script'); s.type = 'module'; s.src = 'js/realism.js'; document.body.appendChild(s); };
  if (qs.has('start') || qs.has('auto') || qs.has('bot') || qs.has('inspect') || qs.get('view')) { start(); return; }
  let q = qs.get('q') || localStorage.getItem('elah-rt-q') || 'low';
  if (!['low', 'med', 'high'].includes(q)) q = 'low';
  const mark = () => document.querySelectorAll('#gate-q button').forEach(b => b.classList.toggle('sel', b.dataset.gateQ === q));
  document.querySelectorAll('#gate-q button').forEach(b => b.onclick = () => { q = b.dataset.gateQ; mark(); });
  mark();
  document.getElementById('start-preview').onclick = () => {
    const u = new URL(location.href); u.searchParams.set('q', q); u.searchParams.set('start', '1'); location.href = u.href;
  };
})();

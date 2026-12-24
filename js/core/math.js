// Pure math/noise helpers (Phase 4 extraction from game.js).
// Deterministic: terrain heights depend on these exact formulas.
export function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x, y) { return vnoise(x, y) * 0.6 + vnoise(x * 2.1 + 5.3, y * 2.1 + 1.7) * 0.28 + vnoise(x * 4.3 + 9.1, y * 4.3 + 3.3) * 0.12; }
// Modulo first: non-finite/huge angles must never hang the frame loop.
export const angDiff = (a, b) => { if (!Number.isFinite(a) || !Number.isFinite(b)) return 0; let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; return d; };
export const turnTo = (a, b, k) => Number.isFinite(a) ? a + angDiff(a, b) * Math.min(1, Math.max(0, Number.isFinite(k) ? k : 0)) : 0;
export const clamp = (v, lo, hi) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;
// Arena clamp: den is circular (r14 wall), so it clamps radially; every
// other arena is a rectangle {x0,x1,z0,z1}. Mutates and returns p.
export function clampArenaPoint(p, arena, world, m = 0) {
  if (!p || typeof p !== 'object') return p;
  if (!Number.isFinite(p.x)) p.x = 0; // NaN actor recovers to centre
  if (!Number.isFinite(p.z)) p.z = 0;
  if (world === 'den') { const r = Math.hypot(p.x, p.z), max = 13 - m; if (r > max && r > 0) { p.x *= max / r; p.z *= max / r; } return p; }
  if (!arena) return p;
  p.x = clamp(p.x, arena.x0 + m, arena.x1 - m); p.z = clamp(p.z, arena.z0 + m, arena.z1 - m); return p;
}

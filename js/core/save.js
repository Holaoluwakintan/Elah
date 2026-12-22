// Pure save/settings normalisation (Phase 4 extraction from game.js).
// No DOM, storage or game-state access here: callers own persistence, so
// these functions are unit-testable in Node and cannot drift with UI code.
export const SET_KEY = 'elah-settings';
export const SAVE_KEY = 'elah-save-v2';  // bump on incompatible schema changes
export const SAVE_KEY_V1 = 'elah-save-v1';  // kept for one-time migration only
export const UP0 = () => ({ staff: 0, sling: 0, bronze: 0, jaw: 0, spirit: 0, sword: 0, bow: 0, men: 0 });

// defaults: { shake, reducedMotion } booleans derived from the device by the caller.
export function normalizeSettings(raw, defaults = {}) {
  let s = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  const vol = (v, d) => (typeof v === 'number' && Number.isFinite(v)) ? Math.min(1, Math.max(0, v)) : d;
  const bool = (v, d) => typeof v === 'boolean' ? v : d;
  return {
    q: ['auto', 'low', 'med', 'high'].includes(s.q) ? s.q : 'auto',
    music: vol(s.music, 0.7), sfx: vol(s.sfx, 0.9),
    vib: bool(s.vib, true), narr: bool(s.narr, false), // recorded narration only; none ships yet, so default off
    auto: ['low', 'med', 'high'].includes(s.auto) ? s.auto : null,
    shake: bool(s.shake, !!defaults.shake), gyro: bool(s.gyro, false), subs: bool(s.subs, true),
    reducedMotion: bool(s.reducedMotion, !!defaults.reducedMotion),
    touchLayout: ['standard', 'large', 'left'].includes(s.touchLayout) ? s.touchLayout : 'standard',
  };
}

export function normalizeSave(raw) {
  // Any stored/imported save is untrusted: coerce every field to a safe shape so
  // malformed data can never crash isOpen()/winGame() or inject NaN stats.
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  const int = (v, d, min, max) => (typeof v === 'number' && Number.isFinite(v)) ? Math.min(max, Math.max(min, Math.floor(v))) : d;
  const boolMap = (v) => {
    const out = {};
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      // Filter before slicing: 64 junk keys must not evict later valid ones.
      for (const [k, val] of Object.entries(v)) { if (Object.keys(out).length >= 64) break; if (/^[a-zA-Z0-9_-]{1,32}$/.test(k) && val) out[k] = true; }
    }
    return out;
  };
  const strList = (v) => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string' && /^[a-z0-9_-]{1,32}$/.test(x)))].slice(0, 32) : [];
  const up = UP0();
  if (src.up && typeof src.up === 'object' && !Array.isArray(src.up)) {
    for (const k of Object.keys(up)) up[k] = int(src.up[k], 0, 0, k === 'bronze' ? 5 : 3); // panel caps; imported saves cannot exceed them
  }
  const unlocked = int(src.unlocked, 1, 1, 13);
  const open = boolMap(src.open);
  // Strict locking: no legacy shortcut opens later levels early. A level
  // opens only when the previous level in LEVEL_ORDER is finished (done).
  return {
    _v: 2,
    open,
    unlocked,
    coins: int(src.coins, 0, 0, 1000000),
    armour: int(src.armour, 0, 0, 1000000),
    up,
    done: boolMap(src.done),
    level: int(src.level, 1, 1, 12),
    highKills: int(src.highKills, 0, 0, 1000000),
    highWave: int(src.highWave, 0, 0, 100000),
    feats: boolMap(src.feats),
    activeHero: (typeof src.activeHero === 'string' && /^[a-z_]{1,24}$/.test(src.activeHero)) ? src.activeHero : 'david',
    covenants: strList(src.covenants),
    relics: strList(src.relics),
  };
}
export function migrateSaveV1toV2(v1, orderRuns = []) {
  const save = normalizeSave(v1);
  // A v1 save may record progress only as `unlocked` (display count) with
  // no `done` map. Strict locking reads `done`, so translate: every level
  // before the unlocked one counts as finished. Never invents progress
  // beyond what `unlocked` claims.
  if (orderRuns.length && Object.keys(save.done).length === 0 && save.unlocked > 1) {
    for (const run of orderRuns.slice(0, save.unlocked - 1)) save.done[run] = true;
  }
  return save;
}

// Save export/import text codec (base64 of UTF-8 JSON), unchanged format.
export function encodeSaveText(save) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(save))));
}
export function decodeSaveText(text) {
  return JSON.parse(decodeURIComponent(escape(atob(String(text).trim()))));
}

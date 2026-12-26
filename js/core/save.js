// Pure save/settings normalisation (Phase 4 extraction from game.js).
// No DOM, storage or game-state access here: callers own persistence, so
// these functions are unit-testable in Node and cannot drift with UI code.
export const SET_KEY = 'elah-settings';
export const SAVE_KEY = 'elah-save-v2';  // bump on incompatible schema changes
export const SAVE_KEY_V1 = 'elah-save-v1';  // kept for one-time migration only
export const UP0 = () => ({ staff: 0, sling: 0, bronze: 0, jaw: 0, spirit: 0, sword: 0, bow: 0, men: 0 });
// Fixed-function keys that can never be assigned: C (sling/hide alias),
// L (dodge alias), Enter (confirm/attack) and Escape (pause/cancel).
// WASD/QE used to be reserved; they are now the remappable movement/camera
// defaults below, so they swap like any other binding instead of stranding
// a swapped action on a key normalisation would later reject.
export const RESERVED_KEYS = Object.freeze(new Set(['KeyC','KeyL','Enter','Escape','ShiftLeft','ShiftRight','Tab','F9']));
// Movement/camera first so an existing save (no movement keys stored) keeps
// WASD + arrows and Q/E exactly as before. cameraRight and interact share
// KeyE by default, as they always have: E turns the camera in battle and
// interacts in the Adullam hub (phase-gated in game.js). That one shared
// pair is the only duplicate normalisation allows; remapping either action
// away from E simply diverges them.
export const DEFAULT_REMAP = Object.freeze({ forward:'KeyW', back:'KeyS', left:'KeyA', right:'KeyD', cameraLeft:'KeyQ', cameraRight:'KeyE', attack:'KeyJ', sling:'KeyK', dodge:'Space', parry:'KeyF', execute:'KeyX', interact:'KeyE', push:'KeyR', pause:'KeyP' });
// Standard-mapping gamepad button indices. D-pad (12-15) stays movement /
// menu navigation and is never assignable, so a remap cannot strand menus.
export const DEFAULT_PAD_REMAP = Object.freeze({ attack:0, dodge:1, sling:2, execute:3, parry:4, lock:5, push:6, pause:9 });
export const PAD_BUTTON_LABELS = Object.freeze(['A / ✕','B / ○','X / □','Y / △','LB / L1','RB / R1','LT / L2','RT / R2','Select / Share','Start / Options','L3','R3']);
export const DIFFICULTY = Object.freeze({ story:{taken:.62,dealt:1.18,label:'Story'}, warrior:{taken:1,dealt:1,label:'Warrior'}, mighty:{taken:1.38,dealt:.92,label:'Mighty'} });

// defaults: { shake, reducedMotion } booleans derived from the device by the caller.
// Swap-safe remap: assigning `code` to `action` displaces any other holder
// to the action's old code — except the shared cameraRight/interact pair,
// where a displaced holder must take a spare instead of creating a duplicate
// normalisation would silently "repair" to unrelated keys on reload.
// Invariant: normalizeSettings({remap: swapRemap(r,a,c)}).remap deep-equals it.
export function swapRemap(remap, action, code) {
  const out = { ...DEFAULT_REMAP, ...(remap || {}) };
  if (!(action in DEFAULT_REMAP) || typeof code !== 'string' || RESERVED_KEYS.has(code)) return out;
  const oldCode = out[action];
  if (oldCode === code) return out;
  const displaced = Object.keys(out).filter(a => a !== action && out[a] === code);
  out[action] = code;
  const used = new Set(Object.entries(out).filter(([a]) => !displaced.includes(a)).map(([, c]) => c));
  const spares = [oldCode, ...Object.values(DEFAULT_REMAP), 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'];
  for (const a of displaced) {
    const next = spares.find(c => !used.has(c)) || oldCode;
    out[a] = next; used.add(next);
  }
  return out;
}

export function normalizeSettings(raw, defaults = {}) {
  let s = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  const vol = (v, d) => (typeof v === 'number' && Number.isFinite(v)) ? Math.min(1, Math.max(0, v)) : d;
  const bool = (v, d) => typeof v === 'boolean' ? v : d;
  const remapSrc=(s.remap&&typeof s.remap==='object'&&!Array.isArray(s.remap))?s.remap:{};
  const remap={}; const used=new Set();
  // The shared cameraRight/interact default pair may hold one code between
  // them; every other duplicate is repaired to the action's fallback, then
  // to any still-unused default (then a spare digit key), so the result is
  // always a usable map with no two unrelated actions on one key.
  const sharedPair=(action,code)=>code===DEFAULT_REMAP.cameraRight&&(action==='cameraRight'||action==='interact')&&Object.entries(remap).every(([a,c])=>c!==code||a==='cameraRight'||a==='interact');
  for(const [action,fallback] of Object.entries(DEFAULT_REMAP)){let code=typeof remapSrc[action]==='string'&&/^(Key[A-Z]|Digit[0-9]|Space|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Semicolon|Comma|Period|Slash|BracketLeft|BracketRight|Quote|Backquote|Minus|Equal|Backslash|Numpad[0-9])$/.test(remapSrc[action])&&!RESERVED_KEYS.has(remapSrc[action])?remapSrc[action]:fallback; if(used.has(code)&&!sharedPair(action,code))code=fallback; if(used.has(code)&&!sharedPair(action,code))code=[...Object.values(DEFAULT_REMAP),'Digit1','Digit2','Digit3','Digit4','Digit5'].find(c=>!used.has(c))||fallback; remap[action]=code;used.add(code);}
  const padSrc=(s.padRemap&&typeof s.padRemap==='object'&&!Array.isArray(s.padRemap))?s.padRemap:{};
  const padRemap={}; const padUsed=new Set();
  for(const [action,fallback] of Object.entries(DEFAULT_PAD_REMAP)){let btn=(Number.isInteger(padSrc[action])&&padSrc[action]>=0&&padSrc[action]<=11)?padSrc[action]:fallback; if(padUsed.has(btn))btn=fallback; if(padUsed.has(btn))btn=Object.values(DEFAULT_PAD_REMAP).find(c=>!padUsed.has(c))??fallback; padRemap[action]=btn;padUsed.add(btn);}
  const out = {
    q: ['auto', 'low', 'med', 'high'].includes(s.q) ? s.q : 'auto',
    music: vol(s.music, 0.7), sfx: vol(s.sfx, 0.9),
    vib: bool(s.vib, true), narr: bool(s.narr, false), // recorded narration only; none ships yet, so default off
    auto: ['low', 'med', 'high'].includes(s.auto) ? s.auto : null,
    shake: bool(s.shake, !!defaults.shake), gyro: bool(s.gyro, false), subs: bool(s.subs, true),
    reducedMotion: bool(s.reducedMotion, !!defaults.reducedMotion),
    touchLayout: ['standard', 'large', 'left', 'left-large', 'one-right', 'one-left', 'one-right-large', 'one-left-large'].includes(s.touchLayout) ? s.touchLayout : 'standard',
    lang: ['en', 'yo'].includes(s.lang) ? s.lang : 'en', // Yoruba draft strings await delight review
    difficulty: ['story','warrior','mighty'].includes(s.difficulty)?s.difficulty:'warrior',
    cameraSens: (typeof s.cameraSens==='number'&&Number.isFinite(s.cameraSens))?Math.min(2,Math.max(.4,s.cameraSens)):1,
    subtitleSize: ['normal','large','xlarge'].includes(s.subtitleSize)?s.subtitleSize:'normal',
    highContrast: bool(s.highContrast,false), flashReduction: bool(s.flashReduction,!!defaults.reducedMotion), soundCaptions: bool(s.soundCaptions,false), remap, padRemap,
    hudScale: (typeof s.hudScale==='number'&&Number.isFinite(s.hudScale))?Math.min(1.5,Math.max(.8,s.hudScale)):1,
    invertY: bool(s.invertY,false), leftStickCamera: bool(s.leftStickCamera,false),
    flashWarningSeen: bool(s.flashWarningSeen,false), // first-run flashing-lights warning shown once, then persisted
    // Touch button opacity: 30% floor so controls can never vanish entirely.
    touchOpacity: (typeof s.touchOpacity==='number'&&Number.isFinite(s.touchOpacity))?Math.min(1,Math.max(.3,s.touchOpacity)):1,
    pushMode: ['hold','toggle'].includes(s.pushMode)?s.pushMode:'hold',
    sprintMode: ['hold','toggle'].includes(s.sprintMode)?s.sprintMode:'hold',
    gyroSens: (typeof s.gyroSens==='number'&&Number.isFinite(s.gyroSens))?Math.min(2,Math.max(.4,s.gyroSens)):1,
    // Text scaling beyond subtitles (menus/settings/panels/prompts).
    textScale: (typeof s.textScale==='number'&&Number.isFinite(s.textScale))?Math.min(1.4,Math.max(.9,s.textScale)):1,
    holdAttack: bool(s.holdAttack,false), // repeat attack while held (touch/key/pad)
    autoLock: bool(s.autoLock,false), // acquire/retarget lock-on automatically
    // First-run setup: existing users who already saw the flash warning
    // are not trapped in setup on upgrade; an explicit false (setup
    // interrupted) is respected and setup resumes next launch.
    setupDone: bool(s.setupDone, bool(s.flashWarningSeen,false)),
  };
  // Preserve bounded unknown fields: a newer build's settings (or an
  // older tab adopting then saving) must not silently destroy them.
  const future = typeof s._v === 'number' && s._v > 1;
  if (future) out._v = s._v;
  let unknownCount = 0, unknownBytes = 0; // §89 aggregate cap: many individually-valid fields must not bloat every settings write
  for (const [k,v] of Object.entries(s)) {
    if (k in out || k==='__proto__' || k==='constructor' || k==='prototype' || !/^[A-Za-z][A-Za-z0-9_-]{0,40}$/.test(k)) continue;
    // Future settings must round-trip verbatim through an older tab:
    // dropping _v/large unknown fields silently downgrades them.
    try { const j=JSON.stringify(v); const cap=future?65536:4096, totalCap=future?131072:16384;
      if (j && j.length<=cap && unknownCount<32 && unknownBytes+j.length<=totalCap) { out[k]=JSON.parse(j); unknownCount++; unknownBytes+=j.length; } } catch {}
  }
  return out;
}
export function classifySettingsRaw(raw) {
  if (raw == null || raw === '') return { kind:'absent', data:{} };
  let data; try { data=JSON.parse(raw); } catch { return { kind:'corrupt' }; }
  if (!data || typeof data!=='object' || Array.isArray(data)) return { kind:'corrupt', data };
  if (typeof data._v==='number' && data._v>1) return { kind:'future', data };
  return { kind:'ok', data };
}

export function normalizeSave(raw) {
  // Any stored/imported save is untrusted: coerce every field to a safe shape so
  // malformed data can never crash isOpen()/winGame() or inject NaN stats.
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  const int = (v, d, min, max) => (typeof v === 'number' && Number.isFinite(v)) ? Math.min(max, Math.max(min, Math.floor(v))) : d;
  const boolMap = (v, ok = () => true) => {
    const out = {};
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      // Filter before the cap: 64 junk keys must not evict later valid ones.
      for (const [k, val] of Object.entries(v)) { if (Object.keys(out).length >= 64) break; if (/^[a-zA-Z0-9_-]{1,32}$/.test(k) && k !== '__proto__' && ok(k) && val) out[k] = true; }
    }
    return out;
  };
  const strList = (v) => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string' && /^[a-z0-9_-]{1,32}$/.test(x)))].slice(0, 32) : [];
  const up = UP0();
  if (src.up && typeof src.up === 'object' && !Array.isArray(src.up)) {
    for (const k of Object.keys(up)) up[k] = int(src.up[k], 0, 0, k === 'bronze' ? 5 : 3); // panel caps; imported saves cannot exceed them
  }
  const unlocked = int(src.unlocked, 1, 1, 37);
  const open = boolMap(src.open);

  const cleanStr=(v,max)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/[<>\u202a-\u202e\u2066-\u2069]/g,'').replace(/\s+/g,' ').trim().slice(0,max).replace(/[\uD800-\uDBFF]$/,''):''; // §106 surrogate-safe cap
  const growthSrc=(src.growth&&typeof src.growth==='object'&&!Array.isArray(src.growth))?src.growth:{};
  const scoreMap=(v,keyOk=()=>true,max=100000000,sortDesc=false)=>{const out={};if(v&&typeof v==='object'&&!Array.isArray(v))for(const [k,val] of (sortDesc?Object.entries(v).sort((a,b)=>b[0]<a[0]?-1:1):Object.entries(v))){if(Object.keys(out).length>=90)break;if(/^[a-z0-9_-]{1,32}$/i.test(k)&&keyOk(k))out[k]=int(val,0,0,max)}return out};
  const growth={
    bestScore:int(growthSrc.bestScore,0,0,100000000),bestSeconds:int(growthSrc.bestSeconds,0,0,1000000),bestParries:int(growthSrc.bestParries,0,0,1000000),runs:int(growthSrc.runs,0,0,1000000),completedRuns:int(growthSrc.completedRuns,0,0,1000000),extractions:int(growthSrc.extractions,0,0,1000000),shares:Math.max(int(growthSrc.shares,0,0,1000000),Array.isArray(growthSrc.analytics)?growthSrc.analytics.slice(-100).filter(e=>e&&(e.type==='share_record'||e.type==='copy_challenge')).length:0), /* §92 durable share counter; migrate from retained analytics */
    dailyBest:scoreMap(growthSrc.dailyBest,k=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(k);if(!m)return false;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));return d.getUTCFullYear()===+m[1]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3]},100000000,true), // real calendar dates only; newest 90 kept
    variantBest:scoreMap(growthSrc.variantBest,k=>['laststand','adullam','valley','lions','jericho','dagon'].includes(k)),
    mastery:scoreMap(growthSrc.mastery,k=>k==='laststand'||(/^(?:[1-9]|[12]\d|3[0-6])$/.test(k)),3), // stars are 0-3 per chapter
    playerName:cleanStr(growthSrc.playerName,24),
    groupName:cleanStr(growthSrc.groupName,32),
    groupCode:typeof growthSrc.groupCode==='string'?growthSrc.groupCode.replace(/[^A-Z0-9-]/gi,'').slice(0,16).toUpperCase():'',
    groupScores:Array.isArray(growthSrc.groupScores)?[...growthSrc.groupScores.filter(r=>r&&cleanStr(r.name,24)).map(r=>({name:cleanStr(r.name,24),score:int(r.score,0,0,100000000),wave:int(r.wave,1,1,100000)})).reduce((m,r)=>{const p=m.get(r.name);m.set(r.name,p&&p.score>=r.score?p:r);return m},new Map()).values()].sort((a,b)=>b.score-a.score).slice(0,50):[],
    analytics:Array.isArray(growthSrc.analytics)?growthSrc.analytics.filter(e=>e&&typeof e.type==='string'&&/[a-z0-9_-]/i.test(e.type)).slice(-100).map(e=>({type:e.type.replace(/[^a-z0-9_-]/gi,'').slice(0,40),at:int(e.at,0,0,9999999999),data:(e.data&&typeof e.data==='object'&&!Array.isArray(e.data))?Object.fromEntries(Object.entries(e.data).filter(([k,v])=>/^[a-z0-9_-]{1,24}$/i.test(k)&&(typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v))||typeof v==='string')).slice(0,12).map(([k,v])=>[k,typeof v==='string'?cleanStr(v,64):v])): {}})):[],
  };
  // Strict locking: no legacy shortcut opens later levels early. A level
  // opens only when the previous level in LEVEL_ORDER is finished (done).
  const out = {
    _v: 2,
    open,
    unlocked,
    coins: int(src.coins, 0, 0, 1000000),
    armour: int(src.armour, 0, 0, 1000000),
    up,
    done: boolMap(src.done, k=>k==='adullam_forge'||/^(?:[1-9]|[12]\d|3[0-6])$/.test(k)),
    level: int(src.level, 1, 1, 36),
    highKills: int(src.highKills, 0, 0, 1000000),
    highWave: int(src.highWave, 0, 0, 100000),
    feats: boolMap(src.feats),
    activeHero: (typeof src.activeHero === 'string' && /^[a-z_]{1,24}$/.test(src.activeHero)) ? src.activeHero : 'david',
    covenants: strList(src.covenants),
    relics: strList(src.relics),
    growth,
  };
  // §71 preserve bounded unknown fields (top-level + growth) so an older
  // tab/build adopting then saving cannot destroy additive newer data.
  let unknownBytes=0; const preserve=(dst,srcObj)=>{let n=0;for(const[k,v]of Object.entries(srcObj)){if(n>=32)break;if(k in dst||['__proto__','constructor','prototype'].includes(k)||!/^[A-Za-z][A-Za-z0-9_-]{0,40}$/.test(k))continue;try{const j=JSON.stringify(v);if(j&&j.length<=4096&&unknownBytes+j.length<=16384){dst[k]=JSON.parse(j);n++;unknownBytes+=j.length;}}catch{}}}; // §90 aggregate cap shared top+growth, mirroring settings
  preserve(out,src); preserve(out.growth,growthSrc); return out;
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

// Classify a raw stored save without touching storage. Callers must not
// fall back to stale v1 when v2 exists but is corrupt/future, and must
// not rewrite a future save as v2 (unknown fields would be destroyed).
export function classifySaveRaw(raw) {
  if (raw == null || raw === '') return { kind: 'absent' };
  let data;
  try { data = JSON.parse(raw); } catch { return { kind: 'corrupt' }; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { kind: 'corrupt' };
  if (data._v === 2) return { kind: 'v2', data };
  if (typeof data._v === 'number' && data._v > 2) return { kind: 'future', data };
  return { kind: 'corrupt', data };
}

// Preserved-copy recovery (backup-before-import + quarantine slots).
// Future and unparseable blobs are export/delete only: restoring a future
// save would re-enter read-only and destroy current progress, and an
// unparseable blob has nothing safe to restore. Parseable pre-v2 objects
// with known progress fields are salvageable through the v1 migration.
export const SAVE_BACKUP_KEY = 'elah-save-v2-backup-before-import';
export const SAVE_PRESERVED_META_KEY = 'elah-save-v2-preserved-meta';
export function quarantineKey(i) {
  return i <= 1 ? 'elah-save-v2-quarantine' : `elah-save-v2-quarantine-${i}`;
}
const KNOWN_SAVE_FIELDS = ['done', 'level', 'coins', 'armour', 'up', 'open', 'highWave',
  'highKills', 'feats', 'growth', 'covenants', 'relics', 'unlocked'];
function knownSaveField(data, k) {
  const v = data[k];
  if (k === 'covenants' || k === 'relics') return Array.isArray(v);
  if (['done', 'up', 'open', 'feats', 'growth'].includes(k)) return !!v && typeof v === 'object' && !Array.isArray(v);
  return typeof v === 'number' && Number.isFinite(v);
}
export function summarizePreservedSave(raw, orderRuns = []) {
  const bytes = typeof raw === 'string'
    ? (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(raw).length : raw.length) : 0;
  const cls = classifySaveRaw(raw);
  if (cls.kind === 'absent') return { kind: 'absent', restorable: false, bytes };
  if (cls.kind === 'corrupt' && !cls.data) return { kind: 'unreadable', restorable: false, bytes };
  const data = cls.data;
  const known = KNOWN_SAVE_FIELDS.some(k => knownSaveField(data, k)); // §89 covenants/relics are arrays in the real shape
  if (cls.kind === 'future') {
    const s = normalizeSave(data);
    return { kind: 'future', restorable: false, version: data._v, bytes,
      doneCount: countDone(s), level: s.level, coins: s.coins, armour:s.armour, upgrades:Object.values(s.up).reduce((a,b)=>a+b,0), highWave:s.highWave };
  }
  if (cls.kind === 'v2') {
    const s = normalizeSave(data);
    return { kind: 'v2', restorable: true, version: 2, bytes,
      doneCount: countDone(s), level: s.level, coins: s.coins, armour:s.armour, upgrades:Object.values(s.up).reduce((a,b)=>a+b,0), highWave:s.highWave };
  }
  if (!known) return { kind: 'unreadable', restorable: false, bytes };
  const s = migrateSaveV1toV2(data, orderRuns);
  return { kind: 'salvageable', restorable: true, version: data._v ?? null, bytes,
    doneCount: countDone(s), level: s.level, coins: s.coins, armour:s.armour, upgrades:Object.values(s.up).reduce((a,b)=>a+b,0), highWave:s.highWave };
}
function countDone(save) {
  return Object.keys(save.done || {}).filter(k => save.done[k] && /^(?:[1-9]|[12]\d|3[0-6])$/.test(k)).length;
}
export function planRestore(raw, orderRuns = []) {
  const summary = summarizePreservedSave(raw, orderRuns);
  if (!summary.restorable) return { ok: false, reason: summary.kind, summary };
  const data = classifySaveRaw(raw).data;
  const save = summary.kind === 'v2' ? normalizeSave(data) : migrateSaveV1toV2(data, orderRuns);
  return { ok: true, save, summary };
}

export function planImport(data, current, orderRuns = []) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok:false, reason:'invalid' };
  if ('_v' in data && !(data._v === 1 || data._v === 2)) return { ok:false, reason:'version' };
  const typed = KNOWN_SAVE_FIELDS.filter(k => knownSaveField(data, k));
  // A real export carries the full shape; {_v:2} or {coins:"x"} must not
  // normalize into a fresh save and wipe progress on confirm.
  if (typed.length < 3) return { ok:false, reason:'thin' };
  const save = data._v === 2 ? normalizeSave(data) : migrateSaveV1toV2(data, orderRuns);
  const cur = normalizeSave(current || {});
  const summaryOf = s => ({ doneCount:countDone(s), level:s.level, coins:s.coins, armour:s.armour,
    upgrades:Object.values(s.up).reduce((a,b)=>a+b,0), highWave:s.highWave });
  const summary=summaryOf(save), currentSummary=summaryOf(cur);
  const downgrade = summary.doneCount < currentSummary.doneCount ||
    (summary.doneCount === currentSummary.doneCount && summary.coins + summary.armour < currentSummary.coins + currentSummary.armour);
  return { ok:true, save, summary, currentSummary, downgrade };
}

// Campaign economy checkpoint (§65): death-retry and pause-abandon must
// respawn the segment without retaining spoils/kills earned inside it.
// Economy is stored as a delta over the banked save so a cross-tab banked
// gain/purchase during the attempt is neither erased nor resurrected.
const _cpNum=(v,d=0)=>typeof v==='number'&&Number.isFinite(v)?v:d;
export function economyCheckpoint(state={},save={},key=''){
  const bonus=Math.max(0,_cpNum(state._joshuaBonus));
  return {key:String(key||''),coinDelta:_cpNum(state.coins)-bonus-_cpNum(save.coins),
    armourDelta:_cpNum(state.armour)-_cpNum(save.armour),up:{...UP0(),...(state.up||{})},
    kills:Math.max(0,_cpNum(state.kills)),parries:Math.max(0,_cpNum(state.parries)),
    covenant:state.covenant||null,relics:[...(state.relics||[])],joshuaBonus:bonus,
    joshuaCoins:!!state._joshuaCoins,jawKills:Math.max(0,_cpNum(state._jawKills)),
    chariotT:Math.max(0,_cpNum(state._chariotT)),brookStoneReady:!!state._brookStoneReady};
}
export function restoreEconomyCheckpoint(cp,save={}){
  if(!cp)return null;
  const up={...UP0(),...(save.up||{})};
  for(const k of Object.keys(cp.up||{}))up[k]=Math.max(up[k]||0,cp.up[k]||0);
  return {coins:Math.max(cp.joshuaBonus||0,_cpNum(save.coins)+_cpNum(cp.coinDelta)+(cp.joshuaBonus||0)),
    armour:Math.max(0,_cpNum(save.armour)+_cpNum(cp.armourDelta)),up,kills:cp.kills||0,
    parries:cp.parries||0,covenant:cp.covenant||null,relics:[...(cp.relics||[])],
    _joshuaBonus:cp.joshuaBonus||0,_joshuaCoins:!!cp.joshuaCoins,_jawKills:cp.jawKills||0,
    _chariotT:cp.chariotT||0,_brookStoneReady:!!cp.brookStoneReady};
}

// §97 cross-tab reconciliation. A stale tab whose storage-event task lost
// to queued input must not overwrite a newer whole save/settings object.
// baseline is what this tab last read or wrote; local changes relative to
// it are replayed onto the stored value instead of replacing it.
const _same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function mergeSave(localRaw, storedRaw, baselineRaw) {
  const local=normalizeSave(localRaw||{}), stored=normalizeSave(storedRaw||{}), base=normalizeSave(baselineRaw||{});
  const out={...stored};
  for (const k of ['done','open','feats']) { out[k]={...stored[k]}; for (const [key,v] of Object.entries(local[k])) if (v) out[k][key]=true; }
  out.unlocked=Math.max(local.unlocked,stored.unlocked);
  out.highKills=Math.max(local.highKills,stored.highKills);
  out.highWave=Math.max(local.highWave,stored.highWave);
  out.coins=Math.max(0,stored.coins+(local.coins-base.coins));
  out.armour=Math.max(0,stored.armour+(local.armour-base.armour));
  out.up={...stored.up}; for (const k of Object.keys(out.up)) out.up[k]=Math.max(local.up[k]||0,stored.up[k]||0);
  out.covenants=[...new Set([...stored.covenants,...local.covenants])];
  out.relics=[...new Set([...stored.relics,...local.relics])];
  if (local.level!==base.level) out.level=local.level;
  if (local.activeHero!==base.activeHero) out.activeHero=local.activeHero;
  const g={...stored.growth}, lg=local.growth, bg=base.growth;
  for (const k of ['bestScore','bestSeconds','bestParries']) g[k]=Math.max(lg[k],g[k]);
  for (const k of ['runs','completedRuns','extractions','shares']) g[k]=Math.max(0,g[k]+(lg[k]-bg[k]));
  for (const k of ['dailyBest','variantBest','mastery']) { g[k]={...g[k]}; for (const [key,v] of Object.entries(lg[k])) g[k][key]=Math.max(g[k][key]||0,v); }
  for (const k of ['playerName','groupName','groupCode']) if (lg[k]!==bg[k]) g[k]=lg[k];
  const scores=new Map(g.groupScores.map(r=>[r.name,r]));
  for (const r of lg.groupScores) { const p=scores.get(r.name); if (!p||r.score>p.score) scores.set(r.name,r); }
  g.groupScores=[...scores.values()];
  // Analytics: append only events this tab added since baseline
  // (multiset difference), so a second merge cannot double-count them.
  const baseCounts=new Map();
  for (const e of bg.analytics) { const j=JSON.stringify(e); baseCounts.set(j,(baseCounts.get(j)||0)+1); }
  const added=[];
  for (const e of lg.analytics) { const j=JSON.stringify(e); const n=baseCounts.get(j)||0; if (n>0) baseCounts.set(j,n-1); else added.push(e); }
  g.analytics=[...g.analytics,...added].slice(-100);
  out.growth=g;
  // Unknown additive fields: stored wins unless this tab changed them.
  const known=new Set(Object.keys(normalizeSave({})));
  for (const k of Object.keys(local)) if (!known.has(k)&&!_same(local[k],base[k])) out[k]=local[k];
  const knownG=new Set(Object.keys(normalizeSave({}).growth));
  for (const k of Object.keys(lg)) if (!knownG.has(k)&&!_same(lg[k],bg[k])) g[k]=lg[k];
  return normalizeSave(out);
}
export function mergeSettings(localRaw, storedRaw, baselineRaw, defaults={}) {
  const local=normalizeSettings(localRaw||{},defaults), stored=normalizeSettings(storedRaw||{},defaults), base=normalizeSettings(baselineRaw||{},defaults);
  const out={...stored};
  for (const k of Object.keys(local)) {
    if (k==='remap'||k==='padRemap') {
      out[k]={...stored[k]}; for (const a of Object.keys(local[k])) if (local[k][a]!==base[k][a]) out[k][a]=local[k][a];
      // §99 simultaneous conflicting remaps: per-action merge can
      // duplicate a code and normalisation then invents a fallback
      // binding neither tab chose. Keep the stored map whole instead
      // (cameraRight/interact share a code by design).
      // §101 only cameraRight/interact both on default KeyE may share;
      // interact duplicating any other action is a real conflict whose
      // normalisation silently dropped an explicit binding.
      const byCode={}; for (const [a,v] of Object.entries(out[k])) (byCode[v]??=[]).push(a);
      const conflict=Object.entries(byCode).some(([v,as])=>as.length>1&&!(v==='KeyE'&&as.length===2&&as.includes('cameraRight')&&as.includes('interact')));
      if (conflict) out[k]={...stored[k]};
    }
    else if (!_same(local[k],base[k])) out[k]=local[k];
  }
  return normalizeSettings(out,defaults);
}

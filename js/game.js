import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// Post-processing modules are dynamically imported in initComposer() only
// on Medium/High, so Low never downloads them (Phase 5).
import { LEVEL_ORDER, STORY_L1, STORY_L2, STORY_L3, STORY_L4, STORY_L5, STORY_L6, STORY_L7, STORY_L8, STORY_L9, STORY_L10, STORY_L11, STORY_L12, STORY } from './data/levels.js';
import { FEATS } from './data/feats.js';
// Multiplayer is hidden/disabled by default: load net.js only if the feature gate opens.
let NET={isMultiplayer:false,isCoop:false,isCoopEndless:false,isPvP:false,isHost:false,room:null,name:'David',playerId:null,on(){},leaveRoom(){},sendAttack(){},sendProjectile(){},sendSpirit(){},sendState(){},sendHitEnemy(){},sendHitBoss(){},sendHitPlayer(){}};
let netLoadPromise=null;
async function loadNet(){
  // Failed import clears the cache so the next attempt retries.
  if(!netLoadPromise)netLoadPromise=import('./net.js').then(m=>{NET=m.NET;return NET;})
    .catch(e=>{netLoadPromise=null;throw e;});
  return netLoadPromise;
}
import { FEATURES } from './features.js';
import { SET_KEY, SAVE_KEY, SAVE_KEY_V1, UP0, normalizeSettings, normalizeSave, swapRemap, DEFAULT_REMAP, DEFAULT_PAD_REMAP, PAD_BUTTON_LABELS, RESERVED_KEYS, DIFFICULTY, migrateSaveV1toV2, encodeSaveText, decodeSaveText, classifySaveRaw, SAVE_BACKUP_KEY, SAVE_PRESERVED_META_KEY, quarantineKey, summarizePreservedSave, planRestore, classifySettingsRaw, planImport, economyCheckpoint, restoreEconomyCheckpoint } from './core/save.js';
import { createLevelNav, WORLD_OF } from './core/level-nav.js';
import { hash, vnoise, fbm, angDiff, turnTo, clampArenaPoint, earliestCoverT } from './core/math.js';
import { stripTags, narrId } from './core/text.js';
import { isTypingTarget, createPressQueue, nextSprintLatch, sprintLatchAfterTick, gyroYawRate, selectActiveGamepad } from './core/input.js';
import { createFlowTimers, createSerialQueue } from './core/timers.js';
import { QP, PITH, PITD, ARENA_BY, MUSIC_CFG } from './data/config.js';
import { UPG1, UPG2, UPG7, UPG9, WAVES6, upgradeTableForRun, wavesForRun } from './data/tables.js';
import { BIOMES, biomeFor, chapterCardArt, motifFor, STRINGS, t as tr, nextGoal, masteryTitle } from './core/growth2.js';
let I18N=null,I18N_LOAD=null;
let _covenantRender=null,_relicRender=null,_upgradeRender=null,_recoveryRender=null,_graphicsLost=false,_recoverySpec=null,_hordeSummary=null,_winSummary=null; // §74 summary specs for cross-tab/language rerender
const i18n=(lang,key,params)=>I18N?I18N.translate(lang,key,params):key;
function ensureI18n(){
  // Failure clears the cache: later calls retry; no null recursion.
  if(!I18N_LOAD)I18N_LOAD=import('./core/i18n.js').then(m=>{I18N=m;applyLanguage();return m;})
    .catch(()=>{I18N_LOAD=null;return null;});
  return I18N_LOAD;
}
// tx(key, englishFallback, params): localized copy once the dictionary
// loads, byte-identical English before that / if the load fails. The
// fallback is the pre-existing surface copy, never a paraphrase.
const curLang=()=>SETTINGS.lang||'en';
const tx=(key,fallback,params)=>{if(!I18N)return fallback;const v=i18n(curLang(),key,params);return v===key?fallback:v;};
// Boss-pattern / growth-chapter copy: English data stays the fallback,
// Yorùbá DRAFT comes from boss.pattern.<id>.* / growth.<key>.* keys.
// Names, scripture, story prose and places are never routed through tx.
const patternName=pattern=>tx('boss.pattern.'+pattern.id+'.name',pattern.name);
const patternTell=pattern=>tx('boss.pattern.'+pattern.id+'.tell',pattern.tell);
const growthObjective=ch=>tx('growth.'+ch.key+'.objective',ch.objective);
const growthHazard=ch=>ch.hazard?tx('growth.'+ch.key+'.hazard',ch.hazard):'';
// Toast queue (bounded, deduped): a new toast waits its turn instead of
// overwriting the one on screen, so neither sighted nor screen-reader
// users lose a message to a burst. #toast is aria-live=polite/atomic;
// each queued item gets its full dwell (floor 1.2s) in the live region.
let toastT=0;
const toastQueue=createSerialQueue({max:4,
  onShow:item=>{const t=document.getElementById('toast');if(!t)return;if(item.html!=null)t.innerHTML=item.html;else t.textContent=item.text;t.classList.add('on');toastT=item.ms/1000;},
  onHide:()=>{const t=document.getElementById('toast');if(t)t.classList.remove('on');toastT=0;}});
function toast(html,ms=2600){toastQueue.push({key:'h:'+html,html:String(html),ms:Math.max(1200,Math.min(8000,ms||2600))});routeToastToSr(stripTags(String(html)));}
// User-supplied strings (names, chat) must never reach innerHTML (Phase 7).
function toastText(text,ms=2600){toastQueue.push({key:'t:'+text,text:String(text),ms:Math.max(1200,Math.min(8000,ms||2600))});routeToastToSr(String(text));}
// §77 #toast/#sound-caption are visual-only; the SR queues are the single
// announcement channel. Toast text routes there once, deferred a tick so an
// explicit assertive announce at the same site registers first and dedupes.
function routeToastToSr(text){const t=String(text||'').trim();if(!t)return;setTimeout(()=>{try{announceSrText(t);}catch(e){}},60);}
function clearToasts(){toastQueue.clear();}
import { blessingChoices, dailySeed, dateKey, endlessWavePlan, runScore, masteryStars, encodeChallenge, decodeChallenge, weeklyBoss, weeklyBossForWeek, seasonFor, sortGroupScores, analyticsEvent, BOOK2_CHAPTERS, BOOK3_CHAPTERS, GROWTH_CHAPTERS, growthChapter, ENDLESS_VARIANTS, endlessVariant, dailyVariant, seasonObjectives, cosmeticTitle, canonicalChallengeVariant, finishedChapterCount, chapterStages, BOSS_PROFILES, encodeGroup, decodeGroup, mergeGroupScores, analyticsFunnel, objectiveSpec, objectiveTick, bossPatternFor, effortProfile, perfSummary } from './core/growth.js';

// ------------------------------------------------------------------ setup
const Q = new URLSearchParams(location.search);
const BOT = Q.has('bot');
const QA_SPEED = BOT ? Math.max(1, Math.min(4, +Q.get('qaSpeed') || 1)) : 1; // documented QA-only uniform time scale; never active in normal play
const BOT_MENU = BOT && Q.has('botMenu'); // QA-only: bot fights, but boot stays on menu for visible endless clicks
const QA_RENDER = BOT ? Math.max(1, Math.min(6, +Q.get('qaRender') || 1)) : 1; // QA-only: render 1 of N frames under SwiftShader
const BUILD_VERSION='2.0.0-beta.1';
const DISPLAY_MODE_AT_BOOT=(()=>{try{if(matchMedia('(display-mode: fullscreen)').matches)return 'fullscreen';if(matchMedia('(display-mode: standalone)').matches||navigator.standalone===true)return 'standalone';}catch(e){}return 'browser';})();
const INSTALLED_AT_BOOT=DISPLAY_MODE_AT_BOOT!=='browser'; // §65 manifest prefers fullscreen; capture before element fullscreen
const ERROR_RING=(()=>{try{const a=JSON.parse(sessionStorage.getItem('elah-errors')||'[]');return Array.isArray(a)?a.slice(-20):[]}catch(e){return[]}})();
function captureLocalError(kind,err){try{const msg=String((err&&err.message)||err||'unknown').slice(0,300);const stack=String((err&&err.stack)||'').split('\n').slice(0,3).join(' | ').slice(0,500);let level=null,phase=null;try{level=LEVEL}catch(_){}try{phase=G.phase}catch(_){}ERROR_RING.push({at:new Date().toISOString(),kind,msg,stack,level,phase});while(ERROR_RING.length>20)ERROR_RING.shift();sessionStorage.setItem('elah-errors',JSON.stringify(ERROR_RING));}catch(e){}}
// Minimal report from values that exist before the renderer/game state:
// the WebGL-failure screen must still copy a useful report (§50).
function earlyBootReport(){return ['ELAH WARRIOR early boot report',`version: ${BUILD_VERSION}`,`date/time: ${new Date().toISOString()}`,`page: ${location.pathname} · screen: ${innerWidth}x${innerHeight} · touch: ${matchMedia('(pointer:coarse)').matches}`,`ua: ${navigator.userAgent}`,`errors: ${ERROR_RING.length?ERROR_RING.slice(-20).map(e=>`${e.at} ${e.kind}: ${e.msg}${e.stack?' | '+e.stack:''}`).join(' || '):'none captured'}`].join('\n');}
function bootReportText(){try{return betaDiagnostics()}catch(_){return earlyBootReport()}}
async function copyBootReport(btn,text){try{if(!navigator.clipboard||!navigator.clipboard.writeText)throw new Error('clipboard unavailable');await navigator.clipboard.writeText(text);btn.dataset.recoveryState='copied';btn.textContent=tx('recovery.reportCopied','REPORT COPIED ✓');}catch(_){if(isNativeShell()){btn.dataset.recoveryState='screenshot';btn.textContent=tx('recovery.copyBlockedScreenshot','COPY BLOCKED — SCREENSHOT THIS SCREEN');return;} /* §88 native blob download is a silent no-op, never claim downloaded */ btn.dataset.recoveryState='downloaded';btn.textContent=tx('recovery.copyBlockedDownloaded','COPY BLOCKED — REPORT DOWNLOADED');try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download='elah-error-report.txt';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);}catch(__){btn.dataset.recoveryState='screenshot';btn.textContent=tx('recovery.copyBlockedScreenshot','COPY BLOCKED — SCREENSHOT THIS SCREEN');}}}
// §66: graphics/boot recovery is the sole operable surface until reload.
// The latch holds simulation/story timers, traps keyboard/gamepad/Back,
// makes underlying UI inert, and relocalises in place without losing focus.
function showRecovery(spec){
  _graphicsLost=true;_recoverySpec=spec;
  document.getElementById('elah-boot-recovery')?.remove(); // §83 one recovery surface only
  const loading=document.getElementById('loading'),lt=document.getElementById('ltext');
  if(!loading||!lt)return;
  loading.setAttribute('role','alertdialog');loading.setAttribute('aria-modal','true');
  loading.setAttribute('aria-labelledby','recovery-message');loading.tabIndex=-1;
  loading.classList.add('show');loading.style.zIndex='4000';
  for(const el of document.body.children){
    if(el===loading||el.id==='toast'||el.id==='sr-announce'||el.id==='sr-alert'||el.tagName==='SCRIPT')continue;
    try{el.inert=true;}catch(_){}
  }
  const render=()=>{
    let msg=document.getElementById('recovery-message');
    let retry=document.getElementById('recovery-reload');
    let copy=document.getElementById('recovery-copy');
    if(!msg||!retry||!copy){
      lt.innerHTML='';
      msg=document.createElement('div');msg.id='recovery-message';
      retry=document.createElement('button');retry.id='recovery-reload';retry.className='gold';retry.onclick=()=>location.reload();
      copy=document.createElement('button');copy.id='recovery-copy';copy.className='ghost';
      copy.onclick=()=>copyBootReport(copy,spec.report());
      lt.append(msg,retry,copy);
    }
    msg.textContent=tx(spec.key,spec.fallback,spec.params);
    retry.textContent=tx(spec.retryKey||'recovery.reload',spec.retryFallback||'RELOAD GAME');
    const state=copy.dataset.recoveryState;
    copy.textContent=state==='copied'?tx('recovery.reportCopied','REPORT COPIED ✓')
      :state==='downloaded'?tx('recovery.copyBlockedDownloaded','COPY BLOCKED — REPORT DOWNLOADED')
      :state==='screenshot'?tx('recovery.copyBlockedScreenshot','COPY BLOCKED — SCREENSHOT THIS SCREEN')
      :tx('recovery.copyErrorReport','COPY ERROR REPORT');
  };
  _recoveryRender=render;render();
  if(!I18N)ensureI18n().then(()=>{if(_graphicsLost&&_recoverySpec===spec)render();});
  const retry=document.getElementById('recovery-reload');
  try{retry&&retry.focus({preventScroll:true});}catch(_){}
  const alert=document.getElementById('sr-alert');
  if(alert){const text=document.getElementById('recovery-message')?.textContent||'';alert.textContent='';requestAnimationFrame(()=>{alert.textContent=text;});}
  try{
    const installed=DISPLAY_MODE_AT_BOOT!=='browser'||!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());
    if(installed&&!history.state?.elahRecovery)history.pushState({elah:'back-sentinel',elahRecovery:true},'');
  }catch(_){}
}
document.addEventListener('keydown',e=>{
  if(!_graphicsLost)return;
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='Tab'){
    const items=[document.getElementById('recovery-reload'),document.getElementById('recovery-copy')].filter(Boolean);
    if(items.length){const i=items.indexOf(document.activeElement);const next=e.shiftKey?items[(i<=0?items.length:i)-1]:items[(i+1)%items.length];next.focus({preventScroll:true});}
    e.preventDefault();e.stopImmediatePropagation();return;
  }
  if(e.key==='Enter'||e.key===' '){e.stopImmediatePropagation();return;} // native activation only; no remap/gameplay handler underneath
  e.preventDefault();e.stopImmediatePropagation();
},true);
addEventListener('popstate',e=>{
  if(!_graphicsLost)return;
  e.stopImmediatePropagation();
  try{history.pushState({elah:'back-sentinel',elahRecovery:true},'');}catch(_){}
},true);
addEventListener('error',e=>captureLocalError('error',e.error||e.message));
addEventListener('unhandledrejection',e=>captureLocalError('unhandledrejection',e.reason));
// ---- settings (localStorage 'elah-settings'): graphics quality, music + sound volume, vibration
function detectQuality() {
  // a quick guess from the GPU name, memory and screen; the in-game frame-rate watch corrects it later
  try {
    const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
    if (!gl) return 'low';
    const ext = gl.getExtension('WEBGL_debug_renderer_info'); const r = ((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '').toLowerCase();
    const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4, touch = matchMedia('(pointer:coarse)').matches;
    if (/swiftshader|llvmpipe|software|mali-[t4]|mali-g31|mali-g51|mali-g52|powervr|adreno \(tm\) [345]\d\d|adreno 5|sgx|ge8320|ge8322|img/.test(r) || mem <= 3 || cores <= 4 && touch) return 'low';
    if (touch) { if (/apple|adreno \(tm\) (7|8)\d\d|adreno (7|8)|mali-g7[1-9]\d|mali-g6[1-9]\d|immortalis|xclipse/.test(r) && mem >= 6) return 'high'; return 'med'; }
    if (/intel.*(hd|uhd) graphics [2-6]\d\d\b|intel\(r\) hd/.test(r)) return 'med';
    return 'high';
  } catch (e) { return 'med'; }
}
const _prefersReduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let SETTINGS_BOOT_NOTICE=false; let SETTINGS_BOOT_UNPRESERVED=false; let SETTINGS_FUTURE=false; let SETTINGS_FUTURE_NOTICE=false; let _pendingAdoptedLevel=null; // §63 future settings read-only on write
function quarantineSettings(raw){try{if(!raw)return false;for(let i=1;i<=10;i++){const k='elah-settings-quarantine'+(i>1?'-'+i:'');const ex=localStorage.getItem(k);if(ex===raw)return true;if(!ex){localStorage.setItem(k,raw);return true;}}}catch(e){}return false;}
const _settingsBoot=(()=>{let raw=null;try{raw=localStorage.getItem(SET_KEY);}catch(e){}const c=classifySettingsRaw(raw);if(c.kind==='corrupt'){SETTINGS_BOOT_UNPRESERVED=!quarantineSettings(raw);SETTINGS_BOOT_NOTICE=true;return {};}if(c.kind==='future'){SETTINGS_FUTURE=true;SETTINGS_FUTURE_NOTICE=true;}return c.data||{};})();
const SETTINGS = normalizeSettings(_settingsBoot,
  { shake: !_prefersReduced, reducedMotion: _prefersReduced });
function applyAccessibilitySettings(){if(!document.body)return;document.body.classList.toggle('subs-off',!SETTINGS.subs);document.body.classList.toggle('subs-large',SETTINGS.subtitleSize==='large');document.body.classList.toggle('subs-xlarge',SETTINGS.subtitleSize==='xlarge');document.body.classList.toggle('high-contrast',!!SETTINGS.highContrast);document.body.classList.toggle('reduced-motion',SETTINGS.reducedMotion);document.body.classList.toggle('flash-reduction',!!SETTINGS.flashReduction);document.documentElement.style.setProperty('--hud-scale',String(SETTINGS.hudScale||1));document.documentElement.style.setProperty('--text-scale',String(SETTINGS.textScale||1));document.querySelectorAll('[data-build-version]').forEach(el=>el.textContent='ELAH WARRIOR v'+BUILD_VERSION);}
if (typeof document !== 'undefined' && document.body) applyAccessibilitySettings();
const difficultyProfile=()=>DIFFICULTY[SETTINGS.difficulty]||DIFFICULTY.warrior;
const reducedMotion = () => !!SETTINGS.reducedMotion;
function applyReducedMotion() {
  if (document.body) document.body.classList.toggle('reduced-motion', SETTINGS.reducedMotion);
  if (SETTINGS.reducedMotion && typeof G !== 'undefined') { G.shake = 0; G.flashV = Math.min(G.flashV || 0, 0.03); G.hitstop = Math.min(G.hitstop || 0, 0.03); }
}
const _storageWarned=new Set();let _storageBroken=false;function storageFailed(kind,err){_storageBroken=true;if(_storageWarned.has(kind))return;_storageWarned.add(kind);captureLocalError(kind,err);if(kind==='settings-storage'&&[..._storageWarned].some(k=>k.startsWith('save-')))return; /* §81 boot settings failure must not suppress the later save warning */ if(typeof syncSettingsBanner==='function')try{syncSettingsBanner()}catch(e){} const msg=()=>{try{const v=i18n(SETTINGS.lang||'en','storage.failed');return v==='storage.failed'?'This browser could not save progress. Export your save from Settings before closing.':v}catch(e){return 'This browser could not save progress. Export your save from Settings before closing.'}};toastText(msg(),6000);}
function saveSettings() { if (SETTINGS_FUTURE || (typeof SETTINGS._v==='number' && SETTINGS._v>1)) return false; try { localStorage.setItem(SET_KEY, JSON.stringify(SETTINGS)); _storageWarned.delete('settings-storage'); if(![..._storageWarned].some(k=>k.startsWith('save-')))_storageBroken=false; return true; } catch (e) { storageFailed('settings-storage',e); return false; } }
if (!SETTINGS.auto) { SETTINGS.auto = detectQuality(); if(!SETTINGS_BOOT_UNPRESERVED)saveSettings(); } // never overwrite an unpreserved corrupt blob just to persist auto quality (§62)
const QQ = Q.get('q');
let QUALITY = ['low', 'med', 'high'].includes(QQ) ? QQ : SETTINGS.q !== 'auto' ? SETTINGS.q : SETTINGS.auto;
const LOWQ = QUALITY === 'low';
const vibrate = (ms) => { if (!SETTINGS.vib) return; if (typeof GP !== 'undefined' && GP.rumble) GP.rumble(ms, 0.5, 0.85); if (navigator.vibrate && !BOT) try { navigator.vibrate(ms); } catch (e) { } };
const HD = +(Q.get('hd') || 0);
// ---- save system: versioned schema migration (v1 → v2); pure normalisation in js/core/save.js ----

let SAVE_READ_ONLY = false;
let SAVE_BOOT_NOTICE = false; // corrupt/future preserved this boot: tell the player once at menu
let SAVE_V1_BLOCKED = false; // corrupt/future v1 held this boot: a cross-tab v1 change re-evaluates by reload
function preservedMeta() { try { const m = JSON.parse(localStorage.getItem(SAVE_PRESERVED_META_KEY) || '{}'); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; } catch (e) { return {}; } }
// force: the slot's contents were just replaced (the reused backup slot),
// so its preserved date must move with it — a stale first-ever date would
// mislabel the undo copy in Recovery. Quarantine slots are write-once per
// distinct blob, so they keep their original date.
function notePreserved(key, force = false) {
  try {
    const m = preservedMeta();
    if (force || !m[key] || !Number.isFinite(m[key].at)) {
      m[key] = { at: Date.now() };
      localStorage.setItem(SAVE_PRESERVED_META_KEY, JSON.stringify(m));
      const back = preservedMeta()[key];
      return !!(back && Number.isFinite(back.at));
    }
    return true;
  } catch (e) { return false; }
}
function quarantineSave(raw) {
  // Preserve every distinct corrupt/future blob, not just the first:
  // base slot, then -2, -3, ... Identical raw already kept counts as done.
  if (!raw) return false;
  try {
    for (let i = 1; i <= 20; i++) {
      const key = quarantineKey(i);
      const existing = localStorage.getItem(key);
      if (existing === raw) { notePreserved(key); return true; }
      if (!existing) { localStorage.setItem(key, raw); notePreserved(key, true); return true; }
    }
  } catch (e) { return false; }
  return false;
}
function loadSave() {
  let raw = null;
  try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { SAVE_READ_ONLY = true; return normalizeSave({}); }
  const classified = classifySaveRaw(raw);
  if (classified.kind === 'v2') return normalizeSave(classified.data);
  if (classified.kind === 'future') {
    // Play a normalised copy read-only; never rewrite the future blob
    // as v2 and destroy unknown fields (PWA update overlap safety).
    quarantineSave(raw);
    SAVE_READ_ONLY = true; SAVE_BOOT_NOTICE = true;
    return normalizeSave(classified.data);
  }
  if (classified.kind === 'corrupt') {
    // v2 exists but is unreadable: quarantine it and start fresh. Never
    // resurrect stale v1 progress over a newer corrupt v2.
    const kept = quarantineSave(raw); SAVE_BOOT_NOTICE = true;
    const fresh = normalizeSave({});
    if (!kept) { SAVE_READ_ONLY = true; return fresh; }
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(fresh)); } catch (e) { SAVE_READ_ONLY = true; }
    return fresh;
  }
  // v2 absent: one-time v1 migration, then delete v1 after a verified
  // v2 write. A corrupt or future blob sitting in the v1 slot gets the
  // same protection as one in the v2 slot — quarantine it verbatim and
  // never delete or rewrite it as an empty migration.
  let rawV1 = null;
  try { rawV1 = localStorage.getItem(SAVE_KEY_V1); } catch (e) { SAVE_READ_ONLY = true; SAVE_V1_BLOCKED = true; return normalizeSave({}); }
  if (rawV1 != null && rawV1 !== '') {
    const summary = summarizePreservedSave(rawV1, LEVEL_ORDER.map(l => l.run));
    if (summary.kind === 'future') {
      // Newer-version progress under the old key: play a normalised copy
      // read-only, keep the blob itself untouched for that version.
      quarantineSave(rawV1);
      SAVE_READ_ONLY = true; SAVE_BOOT_NOTICE = true; SAVE_V1_BLOCKED = true;
      return normalizeSave(classifySaveRaw(rawV1).data);
    }
    if (!summary.restorable) {
      // Unreadable / no known progress fields: quarantine verbatim. Only
      // start a writable fresh v2 once the copy is safely kept, and even
      // then leave the v1 blob itself in place untouched.
      const kept = quarantineSave(rawV1); SAVE_BOOT_NOTICE = true; SAVE_V1_BLOCKED = true;
      const fresh = normalizeSave({});
      if (!kept) { SAVE_READ_ONLY = true; return fresh; }
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(fresh)); } catch (e) { SAVE_READ_ONLY = true; }
      return fresh;
    }
    // Salvageable v1 (or a v2-shaped blob under the old key): migrate.
    const migrated = summary.kind === 'v2'
      ? normalizeSave(classifySaveRaw(rawV1).data)
      : migrateSaveV1toV2(classifySaveRaw(rawV1).data, LEVEL_ORDER.map(l => l.run));
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(migrated));
      // Delete v1 only after the v2 readback classifies as v2.
      if (classifySaveRaw(localStorage.getItem(SAVE_KEY)).kind === 'v2') localStorage.removeItem(SAVE_KEY_V1);
    } catch (e) { /* keep v1 for a later retry */ }
    return migrated;
  }
  const migrated = migrateSaveV1toV2({}, LEVEL_ORDER.map(l => l.run));
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(migrated)); } catch (e) { /* first writeSave retries */ }
  return migrated;
}
let SAVE = loadSave();
let _persistState='unknown',_persistAsked=false;
function requestPersistentStorage(){if(_persistAsked)return;_persistAsked=true;try{const st=navigator.storage;if(!st||!st.persist){_persistState='unsupported';return}st.persisted?.().then(p=>{if(p){_persistState='persisted';return}return st.persist().then(ok=>{_persistState=ok?'persisted':'denied'})}).catch(()=>{_persistState='denied'})}catch(e){_persistState='unsupported'}}
let _saveReloadPending=false; // §67 import/restore latch: old in-memory state must not overwrite imported save
function writeSave() { if (_saveReloadPending) return false; if (SAVE_READ_ONLY) { storageFailed('save-read-only', new Error('future/corrupt save preserved read-only')); return false; } try { SAVE._v = 2; localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); _storageWarned.delete('save-storage'); _storageWarned.delete('save-read-only'); if(!_storageWarned.has('settings-storage'))_storageBroken=false; requestPersistentStorage(); return true; } catch (e) { storageFailed('save-storage',e); return false; } }
// Cross-tab: adopt other tabs' save/settings so stale tabs never clobber/resurrect.
addEventListener('storage',e=>{try{
  if(e.key===null||e.key==='elah-erase-epoch'){location.reload();return;} // clear()/erase-all in another tab: no stale resurrection
  if(e.key===SAVE_KEY){
    const prev=SAVE;
    if(e.newValue){const c=classifySaveRaw(e.newValue);if(c.kind!=='v2'){location.reload();return;}SAVE=normalizeSave(c.data);}
    else SAVE=normalizeSave({});
    SAVE_READ_ONLY=false; SAVE_V1_BLOCKED=false;
    // Adopt the other tab's banked progress, but a routine write there
    // must not erase this tab's unbanked mid-run earnings or purchases.
    // Import/restore/erase reload other tabs via the epoch below, so
    // preserving the live delta here cannot resurrect replaced progress.
    if(typeof G!=='undefined'){
      if(['play','adullam','upgrade','cine'].includes(G.phase)){
        const bonus=G._joshuaBonus||0;
        G.coins=Math.max(bonus,SAVE.coins+bonus+((G.coins-bonus)-(prev.coins||0)));
        G.armour=Math.max(0,SAVE.armour+(G.armour-(prev.armour||0)));
        const up={...SAVE.up};for(const k of Object.keys(G.up||{}))up[k]=Math.max(up[k]||0,G.up[k]||0);G.up=up;
      }else{G.coins=SAVE.coins+(G._joshuaBonus||0);G.armour=SAVE.armour;G.up={...SAVE.up};}
    }
    if(typeof LEVEL!=='undefined'&&typeof G!=='undefined'){
      const adopted=(ORD(SAVE.level)&&isOpen(SAVE.level)?SAVE.level:1);
      if(G.phase==='title'){
        if(adopted!==LEVEL||WORLD!==WORLD_OF(adopted)){LEVEL=adopted;const ae=document.activeElement,aid=ae&&ae.id;clearBiomeOverlay();buildWorld(WORLD_OF(LEVEL));makeHero();setLevelUI();if(aid&&document.activeElement===document.body){const n=document.getElementById(aid);if(n)n.focus({preventScroll:true});}}
        else if(typeof updateHeroArmorVisuals==='function')updateHeroArmorVisuals();
      } else { _pendingAdoptedLevel=adopted; if(typeof updateHeroArmorVisuals==='function')updateHeroArmorVisuals(); }
    }
    if(typeof G!=='undefined'&&G.phase==='title'&&typeof renderTitle==='function')renderTitle();
    if(typeof renderMenu==='function')renderMenu(); else if(typeof renderGrowthSummary==='function')renderGrowthSummary();
    if(typeof renderRecovery==='function')renderRecovery();
    if(typeof updateRelicHUD==='function')updateRelicHUD();
    if(_upgradeRender&&document.querySelector('#upgrade.show'))_upgradeRender(); // §66 purse/cards/aria follow cross-tab economy
    if(typeof renderFeats==='function'&&document.querySelector('#feats-modal.show'))renderFeats(); // §74 open panels follow adopted save
    if(typeof renderLiveOps==='function'&&document.querySelector('#liveops-modal.show'))renderLiveOps(); // §74 stale group inputs cannot overwrite newer tab data
  }
  else if(e.key===SAVE_BACKUP_KEY||e.key===SAVE_PRESERVED_META_KEY||(e.key&&e.key.startsWith(SAVE_KEY+'-quarantine'))){ if(typeof renderRecovery==='function')renderRecovery(); }
  else if(e.key===SAVE_KEY_V1){
    // Only a tab held read-only/fresh by a corrupt/future v1 needs to
    // re-evaluate when another tab changes that blob; a migrated tab
    // ignores the legacy key entirely.
    if(SAVE_V1_BLOCKED)location.reload();
  }
  else if(e.key==='elah-mute'){ if(typeof adoptMuteSetting==='function')adoptMuteSetting(e.newValue); }
  else if(e.key==='elah-beta-draft'){ if(typeof adoptBetaDraft==='function')adoptBetaDraft(e.newValue); }
  else if(e.key===SET_KEY){
    const cls=classifySettingsRaw(e.newValue);if(cls.kind==='corrupt'){const kept=quarantineSettings(e.newValue);const msg=kept?tx('settings.settingsCrossTabNotice','Another tab wrote settings that could not be read. A copy was preserved and your current settings are still in use.'):tx('settings.settingsCrossTabUnpreservedNotice','Another tab wrote settings that could not be read, and a copy could not be preserved. Your current settings are still in use.');toastText(msg,6000);announceSrText(msg,true);return;}
    const parsed=cls.data||{}; const wasFuture=SETTINGS_FUTURE; SETTINGS_FUTURE = cls.kind==='future'; if(SETTINGS_FUTURE&&!wasFuture){const msg=tx('settings.settingsFutureNotice','These settings came from a newer version of ELAH. Changes here apply only until you close the game and will not be saved.');toastText(msg,7000);announceSrText(msg,true);}
    const prev={...SETTINGS};
    {const next=normalizeSettings(parsed,{shake:!_prefersReduced,reducedMotion:_prefersReduced});for(const k of Object.keys(SETTINGS))if(!Object.hasOwn(next,k))delete SETTINGS[k];Object.assign(SETTINGS,next);} // removed future fields must not resurrect (§62)
    applyAccessibilitySettings();
    // Language first and guarded: if boot failed partway (WebGL), later
    // consts are still in TDZ and their side effects must not stop the
    // labels — or the recovery buttons applyLanguage now preserves.
    try{applyReducedMotion();}catch(_){}
    try{if(typeof applyLanguage==='function')applyLanguage();}catch(_){}
    try{if(typeof applyCrossTabSettingsSideEffects==='function')applyCrossTabSettingsSideEffects(prev);}catch(_){}
    try{if(typeof renderSettings==='function'&&document.querySelector('#settings.show'))renderSettings();}catch(_){}
  }
}catch(_){}});

// ── Save export/import utilities ──────────────────────────────
async function exportSave() {
  try {
    // §65 classify before downloading: a future/unreadable blob must not
    // wear a normal restorable-save filename or success toast, and an
    // inaccessible stored save must not export fresh in-memory progress.
    let raw = null, readFailed = false;
    if (SAVE_READ_ONLY) {
      try {
        raw = localStorage.getItem(SAVE_KEY);
        if ((!raw || classifySaveRaw(raw).kind === 'absent') && SAVE_V1_BLOCKED) raw = localStorage.getItem(SAVE_KEY_V1);
      } catch (e) { readFailed = true; raw = null; }
      if (readFailed || !raw || classifySaveRaw(raw).kind === 'absent') {
        toastText(tx('settings.saveExportUnavailable','Save export failed: the stored save could not be read.'), 5000); return;
      }
    }
    const cls = raw ? classifySaveRaw(raw) : null;
    const exportData = cls && cls.data ? cls.data : SAVE;
    const plan = cls && cls.data ? planImport(cls.data, SAVE, LEVEL_ORDER.map(l => l.run)) : { ok: true };
    let body, filename, message;
    const done = Object.keys(exportData.done || {}).filter(k => exportData.done[k] && /^(?:[1-9]|[12]\d|3[0-6])$/.test(k)).length;
    const d=new Date(),localDate=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    if (cls && cls.kind === 'future') {
      body = encodeSaveText(cls.data); filename = 'elah-save-future-version-export-only.txt';
      message = tx('settings.saveExportFuture','Future-version save exported for safekeeping. This version cannot restore it.');
    } else if (cls && !plan.ok) {
      body = raw; filename = 'elah-save-quarantine-raw.txt';
      message = tx('settings.saveExportRaw','Unreadable save exported as raw quarantine text. This version cannot restore it.');
    } else {
      body = cls && cls.data ? encodeSaveText(cls.data) : encodeSaveText(SAVE);
      filename = `elah-save-${localDate}-L${(typeof NUM==='function'&&NUM(exportData.level||1))||exportData.level||1}-${done}of36.txt`;
      message = '✅ '+tx('settings.saveExported','Save exported! Keep elah-warrior-save.txt safe.').replace('elah-warrior-save.txt',filename);
    }
    if(isNativeShell()){try{await navigator.clipboard.writeText(body);toastText(tx('settings.saveCopiedNative','Save copied. Paste it somewhere safe; use Import and paste it back to restore.'),6000);}catch(e){toastText(tx('settings.saveCopyNativeFailed','Save could not be copied in the app. Try Export again, or export from the web version.'),6000);}return;}
    const blob = new Blob([body], { type: 'text/plain' });
    const url  = URL.createObjectURL(blob);
    const a    = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    toastText(message, 5000);
  } catch (e) { toastText(tx('toast.exportFailed','Export failed: '+e.message,{error:e.message}), 3000); }
}

// Snapshot the current raw save verbatim (future blobs keep unknown
// fields) into the backup slot and verify the readback. Returns the raw
// snapshot, or null when it could not be kept — callers must abort rather
// than replace progress without an undo copy.
function restoreBackupSlot(prev) {
  try {
    if (prev.backup == null) localStorage.removeItem(SAVE_BACKUP_KEY);
    else localStorage.setItem(SAVE_BACKUP_KEY, prev.backup);
    if (prev.meta == null) localStorage.removeItem(SAVE_PRESERVED_META_KEY);
    else localStorage.setItem(SAVE_PRESERVED_META_KEY, prev.meta);
  } catch (e) {}
}
function snapshotCurrentRaw() {
  const prev = { backup: null, meta: null };
  try {
    prev.backup = localStorage.getItem(SAVE_BACKUP_KEY);
    prev.meta = localStorage.getItem(SAVE_PRESERVED_META_KEY);
    let raw = localStorage.getItem(SAVE_KEY);
    if (raw == null) raw = JSON.stringify(SAVE);
    localStorage.setItem(SAVE_BACKUP_KEY, raw);
    if (localStorage.getItem(SAVE_BACKUP_KEY) !== raw) { restoreBackupSlot(prev); return null; }
    // The backup slot is reused: force its preserved date to this
    // snapshot, and abort the transaction if that metadata cannot be
    // kept truthful (Recovery would misdate the undo copy). A failed
    // snapshot must not destroy the backup that was already there.
    if (!notePreserved(SAVE_BACKUP_KEY, true)) { restoreBackupSlot(prev); return null; }
    return { raw, prev };
  } catch (e) { restoreBackupSlot(prev); return null; }
}
// Replace the stored save only after a verified raw snapshot; verify the
// new write classifies v2 with the expected summary, else roll back to
// the snapshot and leave in-memory SAVE / SAVE_READ_ONLY untouched.
function replaceSaveTransaction(nextSave) {
  const snap = snapshotCurrentRaw();
  if (snap == null) return false;
  const snapshot = snap.raw;
  const want = summarizePreservedSave(JSON.stringify(nextSave), LEVEL_ORDER.map(l => l.run));
  try {
    const raw = JSON.stringify({ ...nextSave, _v: 2 });
    localStorage.setItem(SAVE_KEY, raw);
    const got = summarizePreservedSave(localStorage.getItem(SAVE_KEY), LEVEL_ORDER.map(l => l.run));
    if (got.kind !== 'v2' || got.doneCount !== want.doneCount || got.level !== want.level || got.coins !== want.coins) throw new Error('verify');
  } catch (e) {
    try { localStorage.setItem(SAVE_KEY, snapshot); } catch (_) {}
    restoreBackupSlot(snap.prev);
    return false;
  }
  SAVE = normalizeSave(nextSave); SAVE_READ_ONLY = false;
  try { localStorage.setItem('elah-erase-epoch', String(Date.now()) + '-' + Math.random()); } catch (_) {}
  if (typeof renderRecovery === 'function') renderRecovery();
  return true;
}
async function importSaveText(text) { await ensureI18n();
  try {
    if (typeof text !== 'string' || !text.trim()) throw new Error('No save text provided');
    if (text.length > 262144) throw new Error('save text too large');
    const data = decodeSaveText(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid save');
    const plan=planImport(data,SAVE,LEVEL_ORDER.map(l=>l.run));
    if(!plan.ok)throw new Error(plan.reason==='version'?'That save is from a newer version of ELAH':'That is not an ELAH save');
    const fmt=x=>`${x.doneCount}/36 chapters · level ${(typeof NUM==='function'&&NUM(x.level))||x.level} · ${x.coins} coins · ${x.armour} armour · ${x.upgrades} upgrades · wave ${x.highWave}`;
    const warning=(plan.downgrade?tx('settings.importDowngradeWarning',' Warning: the imported save has less progress than your current save.'):'')+(SAVE_READ_ONLY?tx('settings.importReadOnlyWarning',' Warning: your current save is read-only, so the backup copy cannot be restored in this version. Export it first if you may need it.'):'');
    const rawBefore=(()=>{try{return localStorage.getItem(SAVE_KEY);}catch(e){return null;}})();
    if (!(await confirmDialog({titleKey:'settings.importSave',titleFallback:'IMPORT',textKey:'settings.importSummaryConfirm',textFallback:`Current: ${fmt(plan.currentSummary)}. Imported: ${fmt(plan.summary)}.${warning} Importing replaces your current progress on this device. Continue?`,textParams:{current:fmt(plan.currentSummary),incoming:fmt(plan.summary),warning},okKey:'settings.importSave',okFallback:'IMPORT'}))) { toastText(tx('settings.importCancelled','Import cancelled — progress unchanged'), 3000); return false; }
    const rawAfter=(()=>{try{return localStorage.getItem(SAVE_KEY);}catch(e){return null;}})();
    if(rawAfter!==rawBefore){toastText('❌ '+tx('settings.restoreFailed','Restore failed — your current progress was kept unchanged.'),5000);return false;}
    const next=plan.save;
    if (!replaceSaveTransaction(next)) { toastText('❌ '+tx('settings.restoreFailed','Restore failed — your current progress was kept unchanged.'), 5000); return false; }
    _saveReloadPending=true; clearGameplayInput(); toastText('✅ '+tx('settings.saveImported','Save imported! Reloading…'), 2000);
    setTimeout(() => location.reload(), 900);
    return true;
  } catch (e) { toastText(tx('toast.importFailed','❌ Import failed: '+e.message,{error:e.message}), 4000); return false; }
}
// ---- preserved-save recovery UI (Settings) ----
function preservedCopies() {
  const meta = preservedMeta(), out = [];
  const add = (key, slot) => { let raw = null; try { raw = localStorage.getItem(key); } catch (e) {} if (raw == null) return;
    out.push({ key, slot, raw, at: meta[key] && Number.isFinite(meta[key].at) ? meta[key].at : null,
      summary: summarizePreservedSave(raw, LEVEL_ORDER.map(l => l.run)) }); };
  add(SAVE_BACKUP_KEY, 0);
  for (let i = 1; i <= 20; i++) add(quarantineKey(i), i);
  return out;
}
function preserveFocus(fn) {
  const a = document.activeElement;
  const sel = a && a.id ? '#' + CSS.escape(a.id)
    : a && a.dataset && a.dataset.remap ? `[data-remap="${a.dataset.remap}"]`
    : a && a.dataset && a.dataset.padRemap ? `[data-pad-remap="${a.dataset.padRemap}"]`
    : a && a.dataset && a.dataset.recKey ? `[data-rec-key="${a.dataset.recKey}"][data-rec-action="${a.dataset.recAction}"]` : null;
  fn();
  if (sel && (!a.isConnected || document.activeElement === document.body)) {
    const next = document.querySelector(sel); if (next) next.focus({ preventScroll: true });
  }
}
let _recoverySig = '';
function recoverySummaryText(entry) {
  const s = entry.summary;
  const label = entry.slot === 0 ? tx('settings.preservedBackup', 'Backup before import/restore')
    : tx('settings.preservedQuarantine', 'Preserved copy ' + entry.slot, { slot: entry.slot });
  const displayLevel = (typeof NUM==='function' && NUM(s.level)) || s.level;
  const detail = s.kind === 'future' ? tx('settings.preservedFuture', 'from a newer game version — export only, cannot restore here')
    : s.kind === 'unreadable' ? tx('settings.preservedUnreadable', 'unreadable — export or delete only')
    : tx('settings.preservedSummary', `${s.doneCount}/36 chapters · level ${displayLevel} · ${s.coins} coins`, { done: s.doneCount, level: displayLevel, coins: s.coins })
      + (s.kind === 'salvageable' ? ' · ' + tx('settings.preservedSalvageable', 'older format — can be restored') : '');
  const date = entry.at ? new Date(entry.at).toLocaleDateString() : tx('settings.preservedDateUnknown', 'date unknown');
  return `${label} — ${detail} · ${date}`;
}
function renderRecovery() {
  const box = document.getElementById('save-recovery-box'), list = document.getElementById('save-recovery-list');
  if (!box || !list) return;
  const entries = preservedCopies();
  const sig = JSON.stringify([entries.map(e => [e.key, e.raw, e.at]), SAVE_READ_ONLY, curLang(), !!I18N]);
  if (sig === _recoverySig) return;
  _recoverySig = sig;
  box.hidden = !entries.length && !SAVE_READ_ONLY;
  const ro = document.getElementById('save-recovery-readonly'); if (ro) ro.hidden = !SAVE_READ_ONLY;
  preserveFocus(() => {
    list.replaceChildren();
    for (const entry of entries) {
      const li = document.createElement('li');
      const text = recoverySummaryText(entry);
      const div = document.createElement('div'); div.className = 'rec-summary'; div.textContent = text; li.appendChild(div);
      const actions = document.createElement('div'); actions.className = 'beta-actions';
      const mk = (action, key, fallback, fn) => { const b = document.createElement('button'); b.type = 'button';
        b.textContent = tx(key, fallback); b.dataset.recKey = entry.key; b.dataset.recAction = action;
        b.setAttribute('aria-label', b.textContent + ': ' + text); b.onclick = () => fn(entry); actions.appendChild(b); };
      if (entry.summary.restorable) mk('restore', 'settings.restoreCopy', 'RESTORE', restorePreserved);
      mk('export', 'settings.exportCopy', 'EXPORT COPY', exportPreserved);
      mk('delete', 'settings.deleteCopy', 'DELETE', deletePreserved);
      li.appendChild(actions); list.appendChild(li);
    }
  });
}
async function restorePreserved(entry) {
  await ensureI18n();
  let raw = null; try { raw = localStorage.getItem(entry.key); } catch (e) {}
  const plan = planRestore(raw, LEVEL_ORDER.map(l => l.run));
  if (!plan.ok) { renderRecovery(); toastText(tx('settings.restoreFailed', 'Restore failed — your current progress was kept unchanged.'), 5000); return; }
  const summary = recoverySummaryText({ ...entry, raw, summary: plan.summary });
  const currentBefore = (() => { try { return localStorage.getItem(SAVE_KEY); } catch (e) { return null; } })(); // §77 confirm must cover the save it overwrites too
  if (!(await confirmDialog({ titleKey: 'settings.recoveryTitle', titleFallback: 'RECOVER PRESERVED SAVES',
    textKey: 'settings.restoreConfirm', textFallback: `Restore this copy (${summary})? Your current progress becomes the backup copy, so you can undo by restoring that. The preserved copy itself is kept.`,
    textParams: { summary }, okKey: 'settings.restoreCopy', okFallback: 'RESTORE' }))) return;
  // Re-read after the confirm: another tab may have changed the slot.
  // Identity must match the confirmed copy byte for byte.
  const confirmedRaw = raw;
  try { raw = localStorage.getItem(entry.key); } catch (e) { raw = null; }
  const currentAfter = (() => { try { return localStorage.getItem(SAVE_KEY); } catch (e) { return null; } })();
  if (raw !== confirmedRaw || currentAfter !== currentBefore) { // §77 another tab banked progress (or changed the copy) during the confirm: abort, keep both saves and the old undo copy
    toastText(tx('settings.restoreFailed', 'Restore failed — your current progress was kept unchanged.'), 5000);
    _recoverySig = ''; renderRecovery(); return;
  }
  const fresh = planRestore(raw, LEVEL_ORDER.map(l => l.run));
  if (!fresh.ok || !replaceSaveTransaction(fresh.save)) {
    toastText(tx('settings.restoreFailed', 'Restore failed — your current progress was kept unchanged.'), 5000);
    if (typeof announceSrText === 'function') announceSrText(tx('settings.restoreFailed', 'Restore failed — your current progress was kept unchanged.'), true);
    renderRecovery(); return;
  }
  _saveReloadPending=true; clearGameplayInput(); toastText('✅ ' + tx('settings.restoreDone', 'Save restored! Reloading…'), 2000);
  setTimeout(() => location.reload(), 900);
}
async function exportPreserved(entry) {
  const raw = entry.raw; // §77 export the exact copy shown/clicked, not whatever the slot holds now
  const cls = classifySaveRaw(raw);
  const plan = cls.data ? planImport(cls.data, SAVE, LEVEL_ORDER.map(l => l.run)) : { ok: false };
  let body, filename, message;
  if (cls.kind === 'future') {
    body = encodeSaveText(cls.data); filename = 'elah-preserved-save-future-version-export-only.txt';
    message = tx('settings.saveExportFuture','Future-version save exported for safekeeping. This version cannot restore it.');
  } else if (!plan.ok) {
    body = raw; filename = 'elah-preserved-save-quarantine-raw.txt';
    message = tx('settings.saveExportRaw','Unreadable save exported as raw quarantine text. This version cannot restore it.');
  } else {
    body = encodeSaveText(cls.data); filename = 'elah-preserved-save.txt';
    message = '✅ ' + tx('settings.copyExported', 'Preserved copy exported — keep the file safe.');
  }
  if (isNativeShell()) { /* §88 preserved copy may be the only safekeeping route: copy for real, toast only on success */
    try { await navigator.clipboard.writeText(body); toastText(tx('settings.saveCopiedNative','Save copied. Paste it somewhere safe; use Import and paste it back to restore.'), 6000); }
    catch (e) { toastText(tx('settings.saveCopyNativeFailed','Save could not be copied in the app. Try Export again, or export from the web version.'), 6000); }
    return;
  }
  const blob = new Blob([body], { type: 'text/plain' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: filename });
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toastText(message, 5000);
}

async function deletePreserved(entry) {
  await ensureI18n();
  // Delete only the exact copy confirmed below.
  let raw = null; try { raw = localStorage.getItem(entry.key); } catch (e) {}
  if (raw == null) { renderRecovery(); return; }
  const summary = recoverySummaryText({ ...entry, raw, summary: summarizePreservedSave(raw, LEVEL_ORDER.map(l => l.run)) });
  if (!(await confirmDialog({ titleKey: 'settings.deleteCopy', titleFallback: 'DELETE',
    textKey: 'settings.deleteConfirm', textFallback: `Delete this preserved copy (${summary})? This cannot be undone.`,
    textParams: { summary }, okKey: 'settings.deleteCopy', okFallback: 'DELETE' }))) return;
  let nowRaw = null; try { nowRaw = localStorage.getItem(entry.key); } catch (e) {}
  if (nowRaw !== raw) { _recoverySig = ''; renderRecovery(); toastText(tx('settings.restoreFailed', 'Restore failed — your current progress was kept unchanged.'), 5000); return; }
  try { // §77 meta first: a quota failure aborts with copy+date intact instead of leaving a stale date for a future copy in this slot
    const m = preservedMeta(); delete m[entry.key]; localStorage.setItem(SAVE_PRESERVED_META_KEY, JSON.stringify(m));
    localStorage.removeItem(entry.key);
  } catch (e) {}
  let gone = false; try { gone = localStorage.getItem(entry.key) == null; } catch (e) {} // §75 verify before claiming success
  _recoverySig = ''; renderRecovery();
  toastText(gone ? tx('settings.deletedCopy', 'Preserved copy deleted.') : tx('settings.restoreFailed', 'Restore failed — your current progress was kept unchanged.'), gone ? 3000 : 5000);
  const summaryEl = document.getElementById('save-recovery-summary');
  const next = document.querySelector('#save-recovery-list button') ||
    (summaryEl && summaryEl.offsetParent !== null ? summaryEl : null) ||
    document.querySelector('#settings button:not([disabled])');
  if (next && document.getElementById('settings')?.classList.contains('show')) next.focus({ preventScroll: true });
}
function importSave() {
  const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.txt' });
  inp.onchange = (ev) => {
    const file = ev.target.files[0]; if (!file) return;
    if (file.size > 262144) { toastText(tx('toast.importTooLarge','❌ Import failed: save file too large'), 4000); return; }
    const reader = new FileReader();
    reader.onload = (re) => importSaveText(String(re.result || ''));
    reader.onerror = () => toastText(tx('toast.importUnreadable','❌ Import failed: could not read that file'), 4000);
    reader.readAsText(file);
  };
  document.body.appendChild(inp); inp.click(); document.body.removeChild(inp);
}
// =====================================================================================================
// STORY & LEVEL ORDER: everything Michael may want to change lives in this block.
//  · LEVEL_ORDER is the order on the title screen and the order levels unlock. Move a line to reorder.
//    run = which built level it plays (1 = David: Elah to Adullam, 2 = Samson, 3 = Abram). soon = a "coming soon" card.
//  · STORY_L1 holds Level 1's sequences: the opening cinematic shots (seconds, words, verse), the counsel card,
//    the jubilation, the escape tuning and the cave card. Every verse is KJV, word for word.
// =====================================================================================================
// Level and Story Data extracted to ./data/levels.js
const NAV = createLevelNav(LEVEL_ORDER);
const { PLAYABLE, ORD, NUM, NEXT_RUN, PREV, qaLevel } = NAV;
const isOpen = (run) => NAV.isOpen(SAVE.done, run);
const LQ = BOT ? Q.get('l') : null, LQO = qaLevel(LQ);
let LEVEL = LQO ? LQO.run : (BOT ? 1 : (ORD(SAVE.level) && isOpen(SAVE.level) ? SAVE.level : 1));
const $ = (id) => document.getElementById(id);
let isTouch = matchMedia('(pointer:coarse)').matches; // §70 hybrid laptops: fine primary pointer is mouse-first, not touch-first
const canvas = $('c');
let renderer; try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); } catch (e) { captureLocalError('webgl-create-failed', e); showRecovery({key:'recovery.graphicsUnavailable',fallback:'Graphics could not start on this device (WebGL unavailable). Your progress save is kept in this browser. Try reloading, or copy an error report for support.',report:()=>bootReportText()}); throw e; }
let DPR = Math.min(window.devicePixelRatio || 1, QP[QUALITY].dpr);
renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.info.autoReset = false;
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();captureLocalError('webgl-context-lost',new Error('WebGL context lost'));showRecovery({key:'recovery.graphicsInterrupted',fallback:'Graphics were interrupted on this device. Your progress save is kept in this browser; reload to continue.',report:()=>bootReportText()});try{if(typeof clearGameplayInput==='function')clearGameplayInput();}catch(_){}try{if((G.phase==='play'||G.phase==='adullam')&&!G.paused)togglePause(true);}catch(_){}}); // §66 recovery modal latch; battle cannot resume unseen
canvas.addEventListener('webglcontextrestored',()=>{captureLocalError('webgl-context-restored',new Error('WebGL context restored; reload recommended'));});
renderer.shadowMap.enabled = QP[QUALITY].shadow > 0;
renderer.shadowMap.type = QUALITY === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;

const scene = new THREE.Scene();
let W = new THREE.Group(); scene.add(W); let WORLD = '';
const COL = []; // circle colliders {x,z,r}
const FOG = new THREE.Color(0xd2a983);
scene.fog = new THREE.Fog(FOG, 55, 280);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.2, 600);
camera.position.set(0, 6, 14);
// post: Medium = cinematic grade (ACES, split-tone, contrast, vignette, grain) in one pass; High adds bloom and 4x MSAA.
// Low renders straight to the screen (no extra passes) and keeps the CSS vignette.
let POST = QP[QUALITY].post && !Q.has('nopost'), BLOOM = QP[QUALITY].bloom && !Q.has('nobloom'), composer = null, bloomPass = null, gradePass = null, ShaderPass = null, _gradeName = 'def', _composerLoading = false;
const BLM = { base: 0.36, cur: 0.36, target: 0.36 };
function bloomPulse(str = 1.4, dur = 0.6) { const cap = SETTINGS.flashReduction ? BLM.base + 0.08 : str; BLM.target = Math.max(BLM.target, Math.min(str, cap)); BLM._decay = dur; }
function updateBloom(dt) {
  if (SETTINGS.flashReduction) { BLM.target=Math.min(BLM.target,BLM.base+0.08); BLM.cur=Math.min(BLM.cur,BLM.base+0.08); } // §65 enabling mid-pulse clamps existing bloom
  if (!bloomPass) return;
  BLM.target = Math.max(BLM.base, BLM.target - dt * (1 / (BLM._decay || 0.6)));
  BLM.cur += (BLM.target - BLM.cur) * Math.min(1, dt * 8);
  bloomPass.threshold = THREE.MathUtils.lerp(0.8, 0.5, (BLM.cur - BLM.base) / (1.6 - BLM.base));
  bloomPass.strength = BLM.cur;
}
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uExp: { value: 1 }, uTime: { value: 0 }, uVig: { value: 0.32 }, uGrain: { value: 0.035 }, uSat: { value: 1.08 }, uCon: { value: 1.08 },
    uShadow: { value: new THREE.Vector3(0.94, 0.99, 1.06) }, uHigh: { value: new THREE.Vector3(1.05, 1.0, 0.93) }, uFlash: { value: 0 }, uChroma: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uExp, uTime, uVig, uGrain, uSat, uCon, uFlash, uChroma; uniform vec3 uShadow, uHigh; varying vec2 vUv;
  vec3 rrt(vec3 v){ vec3 a = v*(v+0.0245786)-0.000090537; vec3 b = v*(0.983729*v+0.4329510)+0.238081; return a/b; }
  vec3 aces(vec3 c){ const mat3 I = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777); const mat3 O = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
    c *= uExp/0.6; c = I*c; c = rrt(c); c = O*c; return clamp(c,0.0,1.0); }
  vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(0.41666))-0.055, step(0.0031308, c)); }
  void main(){
    vec2 cOff = (vUv - 0.5) * uChroma * 0.012;
    vec3 c = toSRGB(aces(vec3(texture2D(tDiffuse, vUv + cOff).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - cOff).b)));
    float l = dot(c, vec3(0.2126,0.7152,0.0722));
    c = mix(c*uShadow, c*uHigh, smoothstep(0.05, 0.85, l));
    c = (c - 0.5)*uCon + 0.5;
    l = dot(c, vec3(0.2126,0.7152,0.0722)); c = mix(vec3(l), c, uSat);
    vec2 d = vUv - 0.5; float v = smoothstep(0.85, 0.2, length(d*vec2(1.25,1.0))); c *= mix(1.0 - uVig, 1.0, v);
    float n = fract(sin(dot(vUv*vec2(1217.3,973.1) + uTime, vec2(12.9898,78.233)))*43758.5453); c += (n - 0.5)*uGrain;
    c += uFlash*vec3(1.0,0.92,0.8);
    gl_FragColor = vec4(clamp(c,0.0,1.0), 1.0);
  }`,
};
async function initComposer() {
  if (!POST || composer || _composerLoading) return;
  _composerLoading = true;
  try {
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, shaderPassMod] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('three/addons/postprocessing/ShaderPass.js'),
    ]);
    ShaderPass = shaderPassMod.ShaderPass;
    if (!POST || composer) return; // adaptive quality may have turned post off while loading
    const gl2 = renderer.capabilities.isWebGL2;
    const rt = new THREE.WebGLRenderTarget(innerWidth * DPR, innerHeight * DPR, { type: THREE.HalfFloatType, samples: QUALITY === 'high' && gl2 ? 4 : 0 });
    const c = new EffectComposer(renderer, rt); c.setPixelRatio(DPR); c.setSize(innerWidth, innerHeight);
    c.addPass(new RenderPass(scene, camera));
    if (BLOOM) { bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.36, 0.55, 0.8); c.addPass(bloomPass); }
    gradePass = new ShaderPass(GradeShader); c.addPass(gradePass);
    composer = c;
    setGrade(_gradeName);
    document.body.classList.add('post');
    if (AU.ctx) initGodRay();
  } catch (e) { console.warn('post off', e); POST = BLOOM = false; composer = null; }
  finally { _composerLoading = false; }
}
initComposer();
// ---- God Ray pass (radial light shaft blur toward sun position on screen)
const GodRayShader = {
  uniforms: { tDiffuse: { value: null }, uSunPos: { value: new THREE.Vector2(0.65, 0.72) }, uIntensity: { value: 0 }, uDecay: { value: 0.96 }, uDensity: { value: 0.8 }, uWeight: { value: 0.4 }, uSamples: { value: 60 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSunPos; uniform float uIntensity, uDecay, uDensity, uWeight; varying vec2 vUv;
  void main() {
    if (uIntensity < 0.004) { gl_FragColor = texture2D(tDiffuse, vUv); return; }
    vec2 tc = vUv; vec2 delta = (tc - uSunPos) * (1.0 / 60.0) * uDensity;
    float ill = 1.0; vec3 col = vec3(0.0);
    for (int i = 0; i < 60; i++) { tc -= delta; col += texture2D(tDiffuse, tc).rgb * ill * uWeight; ill *= uDecay; }
    gl_FragColor = texture2D(tDiffuse, vUv) + vec4(col * uIntensity, 0.0);
  }`
};
let godRayPass = null;
function initGodRay() {
  if (!composer || !POST || godRayPass || !ShaderPass) return;
  try {
    godRayPass = new ShaderPass(GodRayShader);
    // Insert before gradePass (second-to-last)
    composer.passes.splice(composer.passes.length - 1, 0, godRayPass);
  } catch(e) { console.warn('godray off', e); }
}
// GodRay state
const GR = { intensity: 0, target: 0, sunScreen: new THREE.Vector3() };
function godRayPulse(v) { const cap=SETTINGS.flashReduction?0.03:v; GR.target = Math.max(GR.target, Math.min(v,cap)); if(SETTINGS.flashReduction)GR.target=Math.min(GR.target,cap); }
function updateGodRay(dt) {
  if (!godRayPass) return;
  GR.target = Math.max(0, GR.target - dt * 1.2);
  GR.intensity += (GR.target - GR.intensity) * Math.min(1, dt * 6);
  godRayPass.uniforms.uIntensity.value = GR.intensity;
  // Project sun direction to screen space
  const sv = SUN_DIR.clone().multiplyScalar(-1);
  sv.project(camera);
  godRayPass.uniforms.uSunPos.value.set(sv.x * 0.5 + 0.5, sv.y * 0.5 + 0.5);
}
document.body.dataset.q = QUALITY;

const SUN_DIR = new THREE.Vector3(-0.55, 0.42, -0.72).normalize();
const hemi = new THREE.HemisphereLight(0xffe8cc, 0x4a3826, 0.72);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd9ae, 2.75);
const heroFill = new THREE.PointLight(0xfff0dd, 0, 9, 2); scene.add(heroFill); // premium slice: soft face/rim fill, follows hero in Valley/Last Stand
sun.castShadow = QP[QUALITY].shadow > 0;
sun.shadow.mapSize.set(QP[QUALITY].shadow || 512, QP[QUALITY].shadow || 512);
const sc = sun.shadow.camera; sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 80;
sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

let _resizeRenderPending=false,_lastDeviceDpr=window.devicePixelRatio||1;
function onResize() {
  // Recompute DPR for the current display/zoom, preserving any
  // adaptive-quality reduction as a fraction of the capped value.
  const cap=QP[QUALITY].dpr, ratio=DPR/Math.min(_lastDeviceDpr,cap);
  _lastDeviceDpr=window.devicePixelRatio||1;
  DPR=Math.max(0.5,Math.min(_lastDeviceDpr,cap)*ratio);
  renderer.setPixelRatio(DPR);
  renderer.setSize(innerWidth, innerHeight, false);
  _resizeRenderPending=true; // paused frame loop redraws once (buffer was cleared)
  if (composer) { composer.setPixelRatio(DPR); composer.setSize(innerWidth, innerHeight); }
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1.2 ? 68 : 55;
  camera.updateProjectionMatrix();
}
addEventListener('resize', onResize); onResize();

// ------------------------------------------------------------------ noise / terrain
// hash/vnoise/fbm: js/core/math.js (deterministic terrain noise)
const brookZ = (x) => 5 + Math.sin(x * 0.07) * 3;
let HGT = null;
function hgt(x, z) { return HGT(x, z); }
function hgtElah(x, z) {
  const zz = z + fbm(x * 0.02, 3.1) * 6;
  const az = Math.abs(zz);
  let h = Math.max(0, az - 17);
  h = h * h * 0.028 + h * 0.3;
  h += fbm(x * 0.045, z * 0.045) * 1.5 + fbm(x * 0.16, z * 0.16) * 0.28;
  if (az > 24) h = 3.5 + (h - 3.5) * 0.42;
  // Camp shelf (1 Sam 17:2-3): the raw slope past |z|~40 rises ~0.9/m, so a
  // horizontal tent/host footprint could never sit on it (downhill base edge
  // floated metres clear). Blend both hills to a broad, gently rising bench
  // where the camps and hosts stand; arena/brook (|z|<26) are untouched.
  if (az > 26) {
    const shelf = 5.65 + (az - 30) * 0.22 + fbm(x * 0.045, z * 0.045) * 0.35;
    const kin = Math.min(1, (az - 26) / 8), kout = Math.min(1, Math.max(0, (az - 76) / 55)); // wide run-out: no cliff wall behind the camps
    const k = (kin * kin * (3 - 2 * kin)) * (1 - kout * kout * (3 - 2 * kout)) * 0.94;
    h = h * (1 - k) + shelf * k;
  }
  const bz = z - brookZ(x);
  h -= Math.exp(-bz * bz * 0.5) * 0.55;
  return h;
}
const ARENA = { x0: -30, x1: 30, z0: -16, z1: 17 };
// PITH/PITD/ARENA_BY: js/data/config.js

// ------------------------------------------------------------------ sky (also used for env map)
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { uWarm: { value: 1 }, uStars: { value: 0 }, uSun: { value: SUN_DIR }, uZen: { value: new THREE.Vector3(0.26, 0.42, 0.68) }, uHor: { value: new THREE.Vector3(0.98, 0.74, 0.50) }, uLow: { value: new THREE.Vector3(0.85, 0.66, 0.48) }, uSunC: { value: new THREE.Vector3(1.0, 0.62, 0.28) }, uTime: { value: 0 }, uCloud: { value: 1 } },
  vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
  fragmentShader: `varying vec3 vDir; uniform vec3 uSun, uZen, uHor, uLow, uSunC; uniform float uWarm, uStars, uTime, uCloud;
  float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hsh(i),hsh(i+vec2(1.0,0.0)),f.x), mix(hsh(i+vec2(0.0,1.0)),hsh(i+vec2(1.0,1.0)),f.x), f.y); }
  float fb(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < ${QP[QUALITY].sky ? 5 : 3}; i++) { s += a*vn(p); p = p*2.03 + 1.7; a *= 0.5; } return s; }
  void main(){ vec3 d = normalize(vDir); float h = clamp(d.y,0.0,1.0);
    vec3 zen = uZen; vec3 hor = uHor; vec3 low = uLow;
    vec3 col = mix(hor, zen, pow(h,0.55)); if(d.y<0.0) col = mix(hor, low, clamp(-d.y*4.0,0.0,1.0));
    float s = max(dot(d, uSun),0.0);
    col += uSunC*pow(s,8.0)*0.55 + mix(vec3(0.5,0.6,0.8),vec3(1.0,0.85,0.6),uWarm)*pow(s,64.0)*1.2 + mix(vec3(0.86,0.9,1.0),vec3(1.0,0.95,0.85),uWarm)*smoothstep(0.9993,0.9997,s)*6.0;
    if (uStars > 0.0) { vec3 q = floor(d*420.0); float hh = fract(sin(dot(q, vec3(12.9898,78.233,45.164)))*43758.5453); vec3 fq = fract(d*420.0)-0.5;
      col += vec3(0.85,0.9,1.0)*step(0.9965,hh)*smoothstep(0.5,0.05,length(fq))*uStars*(0.55+0.45*fract(hh*977.0))*smoothstep(0.02,0.3,d.y)*(1.0-smoothstep(0.985,0.9995,s)); }
    // soft cloud bands
    float c = sin(d.x*9.0+d.z*4.0)*sin(d.z*7.0-d.x*2.0); col = mix(col, col*1.08+vec3(0.05,0.03,0.02), smoothstep(0.3,0.9,c)*smoothstep(0.05,0.3,h)*(1.0-h)*0.3);
    // drifting cumulus: lit edges toward the sun, darker bellies, thinning toward the zenith and the horizon
    if (d.y > 0.0 && uCloud > 0.0) { vec2 cuv = d.xz/(d.y+0.16)*1.25 + vec2(uTime*0.006, uTime*0.0022);
      float n = fb(cuv); float cl = smoothstep(0.5, 0.82, n)*smoothstep(0.0, 0.22, d.y)*(1.0-smoothstep(0.75,1.0,d.y))*uCloud;
      float body = fb(cuv*2.1 + 4.0);
      vec3 base = mix(hor*0.55 + vec3(0.04), vec3(1.0,0.96,0.9), 0.35 + 0.5*uWarm);
      vec3 cc = base*(0.62 + 0.45*body) + uSunC*pow(s,3.0)*0.9*(1.0-body*0.5);
      col = mix(col, cc, cl*0.82); }
    gl_FragColor = vec4(col,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 12), skyMat);
sky.renderOrder = -10; sky.frustumCulled = false;
scene.add(sky);
function makeEnv() {
  const pm = new THREE.PMREMGenerator(renderer);
  const m = skyMat.clone(); const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), m));
  const old = scene.environment; scene.environment = pm.fromScene(es, 0.04).texture; if (old) old.dispose();
  pm.dispose(); m.dispose();
}

// ------------------------------------------------------------------ terrain
function buildTerrain() {
  const size = 340, seg = LOWQ ? 90 : 120;
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  const c = new THREE.Color(), dry = new THREE.Color(0.62, 0.52, 0.33), green = new THREE.Color(0.34, 0.43, 0.21), rock = new THREE.Color(0.5, 0.45, 0.4), dirt = new THREE.Color(0.56, 0.44, 0.31);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    // denser near center: squash outer
    const y = hgt(x, z); pos.setY(i, y);
    const sl = Math.abs(hgt(x + 1, z) - y) + Math.abs(hgt(x, z + 1) - y);
    const bz = z - brookZ(x);
    c.copy(dry).lerp(green, Math.exp(-bz * bz * 0.06) * 0.85);
    c.lerp(rock, THREE.MathUtils.smoothstep(sl, 0.55, 1.3));
    const n = fbm(x * 0.3, z * 0.3);
    c.lerp(dirt, THREE.MathUtils.clamp(n * 0.8, 0, 0.5));
    c.multiplyScalar(0.9 + hash(x, z) * 0.14);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const dc = document.createElement('canvas'); dc.width = dc.height = 128; const dx = dc.getContext('2d'); const id = dx.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) { const x = i % 128, y = (i / 128) | 0; const v = 232 + 26 * (0.55 * vnoise(x / 6, y / 6) + 0.45 * (hash(x, y) * 2 - 1)); id.data.set([v, v * 0.98, v * 0.94, 255], i * 4); }
  dx.putImageData(id, 0, 0); for (let i = 0; i < 26; i++) { const g0 = 120 + rng() * 60; dx.fillStyle = `rgba(${g0},${g0 * 0.92},${g0 * 0.8},0.35)`; dx.beginPath(); dx.ellipse(rng() * 128, rng() * 128, 0.8 + rng() * 1.4, 0.6 + rng() * 1.0, rng() * 3, 0, 7); dx.fill(); }
  const dtex = new THREE.CanvasTexture(dc); dtex.wrapS = dtex.wrapT = THREE.RepeatWrapping; dtex.repeat.set(110, 110); dtex.colorSpace = THREE.SRGBColorSpace; dtex.anisotropy = 4;
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, map: dtex }));
  m.receiveShadow = true;
  W.add(m);
  // brook ribbon
  const pts = [], idx = [], N = 220;
  for (let i = 0; i <= N; i++) {
    const x = -170 + (340 * i) / N, zc = brookZ(x), y = Math.min(hgt(x, zc - 0.5), hgt(x, zc), hgt(x, zc + 0.5)) + 0.22;
    pts.push(x, y, zc - 0.9, x, y, zc + 0.9);
    if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); wg.setIndex(idx); wg.computeVertexNormals();
  const water = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: 0x386a72, emissive: 0x0a242a, roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.9 }));
  W.add(water);
  // far mountains ring
  const mg = new THREE.CylinderGeometry(260, 260, 1, 96, 1, true);
  const mp = mg.attributes.position;
  for (let i = 0; i < mp.count; i++) { const x = mp.getX(i), z = mp.getZ(i), a = Math.atan2(z, x); if (mp.getY(i) > 0) mp.setY(i, 28 + Math.abs(fbm(a * 3, 1.3)) * 55 + vnoise(a * 18, 2) * 6); else mp.setY(i, -5); }
  mg.computeVertexNormals();
  const mtn = new THREE.Mesh(mg, new THREE.MeshLambertMaterial({ color: 0x9a7a5e, side: THREE.BackSide }));
  W.add(mtn);
}

// ------------------------------------------------------------------ props (instanced)
let RS = 1234567; const rng = () => ((RS = (RS * 16807) % 2147483647) / 2147483647);
function scatter(geo, mat, count, place, shadow = false) {
  const im = new THREE.InstancedMesh(geo, mat, count); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  let n = 0;
  for (let i = 0; i < count * 6 && n < count; i++) { const r = place(); if (!r) continue; p.set(r.x, r.y, r.z); e.set(r.rx || 0, r.ry || 0, r.rz || 0); q.setFromEuler(e); s.setScalar(r.s); if (r.sy) s.y *= r.sy; m4.compose(p, q, s); im.setMatrixAt(n++, m4); }
  im.count = n; im.castShadow = shadow; im.receiveShadow = false; im.instanceMatrix.needsUpdate = true; W.add(im); return im;
}
// Lowest ground under a footprint of radius r: props on a slope are seated
// from here (plus a buried skirt) so no downhill edge floats clear of earth.
function groundMin(x, z, r) { let m = hgt(x, z); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; m = Math.min(m, hgt(x + Math.cos(a) * r, z + Math.sin(a) * r)); } return m; }
function vcol(geo, color) { const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; }
function buildProps() {
  const lam = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const lamSmooth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0, envMapIntensity: 0.32 });
  // rocks
const rockG = vcol(new THREE.DodecahedronGeometry(1, 1), 0x84735c);
  scatter(rockG, lamSmooth, 170, () => { const x = (rng() - 0.5) * 220, z = (rng() - 0.5) * 160; const inA = x > ARENA.x0 - 12 && x < ARENA.x1 + 12 && z > ARENA.z0 - 10 && z < ARENA.z1 + 10; const s = inA ? 0.12 + rng() * 0.28 : 0.4 + rng() * 2.2; if (s > 0.22) COL.push({ x, z, r: s * 0.85 }); return { x, y: hgt(x, z) + s * 0.02, z, s, sy: 0.5 + rng() * 0.35, ry: rng() * 6, rx: rng() * 0.5 }; }, true);
  addBoulders([[-17, -7, 1.0], [18, -5, 0.9], [-22, 9, 1.2], [23, 11, 1.0], [-10, 13, 0.7], [12, -12, 0.8]], 0x9b8b78);
  // smooth stones by the brook
  const stoneG = vcol(new THREE.IcosahedronGeometry(1, 1), 0xbfb49c);
  scatter(stoneG, new THREE.MeshLambertMaterial({ vertexColors: true }), 60, () => { const x = (rng() - 0.5) * 70, z = brookZ(x) + (rng() - 0.5) * 2.6; const s = 0.06 + rng() * 0.12; return { x, y: hgt(x, z) + s * 0.3, z, s, sy: 0.6 }; });
  // Brook edge dressing: reeds and darker wet-bank stones make the water
  // read as a lived-in valley floor rather than a flat ribbon.
  const reedG = mergeGeometries([0, 1, 2, 3, 4, 5].map(i => vcol(new THREE.ConeGeometry(0.018, 0.62, 4).translate((i - 2.5) * 0.035, 0.31, (i % 2) * 0.04).rotateZ((i - 2.5) * 0.09), i % 2 ? 0x5f7438 : 0x718047).toNonIndexed()));
  scatter(reedG, lamSmooth, LOWQ ? 90 : 180, () => { const x = (rng() - 0.5) * 96, side = rng() < 0.5 ? -1 : 1, z = brookZ(x) + side * (1.05 + rng() * 0.75); return { x, y: hgt(x, z) - 0.03, z, s: 0.75 + rng() * 0.65, ry: rng() * 6 }; });
  const wetStoneG = vcol(new THREE.IcosahedronGeometry(1, 1), 0x6f6252);
  scatter(wetStoneG, lamSmooth, LOWQ ? 50 : 110, () => { const x = (rng() - 0.5) * 104, side = rng() < 0.5 ? -1 : 1, z = brookZ(x) + side * (0.95 + rng() * 0.55), s = 0.08 + rng() * 0.2; return { x, y: hgt(x, z) + s * 0.18, z, s, sy: 0.48 + rng() * 0.25, ry: rng() * 6 }; });
  // olive / terebinth trees ("the valley of the terebinth")
  const trunk = vcol(new THREE.CylinderGeometry(0.13, 0.27, 1.8, 8).translate(0, 0.9, 0), 0x5b4128);
  const branchL = vcol(new THREE.CylinderGeometry(0.05, 0.09, 1.05, 6).rotateZ(0.72).translate(-0.34, 1.82, 0), 0x5b4128);
  const branchR = vcol(new THREE.CylinderGeometry(0.045, 0.085, 1.0, 6).rotateZ(-0.66).rotateX(0.18).translate(0.34, 1.86, 0.08), 0x63482c);
  const can1 = vcol(new THREE.IcosahedronGeometry(1.18, 1).scale(1.28, 0.62, 1.18).translate(0, 2.32, 0), 0x66743a);
  const can2 = vcol(new THREE.IcosahedronGeometry(0.82, 1).scale(1.18, 0.58, 1.05).translate(0.68, 2.62, 0.3), 0x76824a);
  const can3 = vcol(new THREE.IcosahedronGeometry(0.68, 1).scale(1.12, 0.55, 1.02).translate(-0.72, 2.52, -0.24), 0x5d6d38);
  const can4 = vcol(new THREE.IcosahedronGeometry(0.55, 1).scale(1.05, 0.5, 0.95).translate(0.08, 2.78, -0.42), 0x707c42);
  const treeG = mergeGeometries([trunk, branchL, branchR, can1, can2, can3, can4].map(g => g.index ? g.toNonIndexed() : g));
  scatter(treeG, lamSmooth, 70, () => { const x = (rng() - 0.5) * 240, z = (rng() - 0.5) * 150; if (x > ARENA.x0 - 3 && x < ARENA.x1 + 3 && z > ARENA.z0 - 3 && z < ARENA.z1 + 3) return null; return { x, y: groundMin(x, z, 0.35) - 0.12, z, s: 0.8 + rng() * 0.9, ry: rng() * 6 }; }, true);
  // dry grass tufts
  const bush = mergeGeometries([vcol(new THREE.IcosahedronGeometry(0.42, 1).scale(1, 0.72, 1).translate(0,0.16,0), 0x68703a).toNonIndexed(), vcol(new THREE.IcosahedronGeometry(0.3, 1).scale(1, 0.68, 1).translate(0.3,0.12,0.12), 0x757c40).toNonIndexed(), vcol(new THREE.IcosahedronGeometry(0.26, 1).scale(1, 0.66, 1).translate(-0.3,0.1,-0.08), 0x5f6a36).toNonIndexed()]);
  scatter(bush, lamSmooth, LOWQ ? 120 : 260, () => { const x = (rng() - 0.5) * 140, z = (rng() - 0.5) * 80; const inA = x > ARENA.x0 && x < ARENA.x1 && z > ARENA.z0 && z < ARENA.z1; const s = (inA ? 0.32 : 0.45) + rng() * 0.55; return { x, y: hgt(x, z) - 0.03, z, s, ry: rng() * 6 }; });
  const blade = vcol(mergeGeometries([0, 1, 2, 3, 4].map(i => new THREE.PlaneGeometry(0.022, 0.3).translate(0, 0.15, 0).rotateZ((i - 2) * 0.18).rotateY(i * 1.26))), 0xbfa968);
  scatter(blade, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x2e2410 }), LOWQ ? 400 : 1000, () => { const x = (rng() - 0.5) * 90, z = (rng() - 0.5) * 60; return { x, y: hgt(x, z) - 0.02, z, s: 0.55 + rng() * 0.55, ry: rng() * 6 }; });
  // tents: Israel (south hill) and Philistia (north hill)
  const tentGeo=()=>{const g=new THREE.ConeGeometry(2.2,2.6,9,3).translate(0,1.3,0),pp=g.attributes.position;for(let i=0;i<pp.count;i++){const y=pp.getY(i),a=Math.atan2(pp.getZ(i),pp.getX(i)),k=1+Math.sin(a*9)*.018*(1-y/2.6);pp.setX(i,pp.getX(i)*k);pp.setZ(i,pp.getZ(i)*k);}g.computeVertexNormals();return g;};
  const tentDoor=()=>vcol(new THREE.ConeGeometry(.52,1.25,3).scale(1,1,.28).translate(0,.62,2.02),0x3a2a1c);
  const tentPole=()=>vcol(new THREE.CylinderGeometry(.035,.035,.55,6).translate(0,2.78,0),0x4a3420);
  // Buried skirt + trampled-earth apron: the visible cone meets ground all
  // round even where the bench still falls away downhill.
  const tentSkirt = (c) => vcol(new THREE.CylinderGeometry(2.18, 2.42, 1.5, 9, 1, true).translate(0, -0.72, 0), c);
  const tentApron = () => vcol(new THREE.CircleGeometry(2.75, 18).rotateX(-Math.PI / 2).translate(0, -0.04, 0), 0x6e5638);
  const tentG = mergeGeometries([vcol(tentGeo(), 0xc4ab82).toNonIndexed(), tentSkirt(0xa8906a).toNonIndexed(), tentApron().toNonIndexed(), tentDoor().toNonIndexed(), tentPole().toNonIndexed()]);
  const tentP = mergeGeometries([vcol(tentGeo(), 0x84402e).toNonIndexed(), tentSkirt(0x6e3424).toNonIndexed(), tentApron().toNonIndexed(), tentDoor().toNonIndexed(), tentPole().toNonIndexed()]);
  scatter(tentG, lamSmooth, 26, () => { const x = (rng() - 0.5) * 80, z = 42 + rng() * 22, s = 0.8 + rng() * 0.5; return { x, y: groundMin(x, z, 2.3 * s) + 0.32, z, s, ry: rng() * 6 }; });
  scatter(tentP, lamSmooth, 30, () => { const x = (rng() - 0.5) * 80, z = -40 - rng() * 22, s = 0.8 + rng() * 0.6; return { x, y: groundMin(x, z, 2.3 * s) + 0.32, z, s, ry: rng() * 6 }; });
  // banners
  const pole = vcol(new THREE.CylinderGeometry(0.05, 0.05, 5, 4).translate(0, 2.5, 0), 0x3b2a1a);
  const flagR = vcol(new THREE.PlaneGeometry(1.6, 1).translate(0.8, 4.3, 0), 0xa3271c);
  const flagB = vcol(new THREE.PlaneGeometry(1.6, 1).translate(0.8, 4.3, 0), 0x2b4f8a);
  const banP = mergeGeometries([pole.toNonIndexed(), flagR.toNonIndexed()]), banI = mergeGeometries([pole.toNonIndexed(), flagB.toNonIndexed()]);
  const lamD = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  scatter(banP, lamD, 9, () => { const x = -36 + rng() * 72, z = -36 - rng() * 10; return { x, y: groundMin(x, z, 0.3) - 0.15, z, s: 1, ry: 0.3 }; });
  scatter(banI, lamD, 7, () => { const x = -36 + rng() * 72, z = 38 + rng() * 10; return { x, y: groundMin(x, z, 0.3) - 0.15, z, s: 1, ry: 0.3 }; });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // THE HOSTS OF ISRAEL AND PHILISTIA (1 Samuel 17:1–3)
  // Cohorts of thousands standing in rank on the mountain ridges with raised spears
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Soldier silhouette mesh: helmet, head, body, shield, spear
  const solHelm = new THREE.CylinderGeometry(0.12, 0.12, 0.12, 5).translate(0, 1.75, 0);
  const solHead = new THREE.SphereGeometry(0.105, 6, 5).scale(0.92, 1.08, 0.98).translate(0, 1.62, 0);
  const solBody = new THREE.CylinderGeometry(0.18, 0.14, 0.7, 5).translate(0, 1.25, 0);
  const solRobe = new THREE.CylinderGeometry(0.145, 0.19, 0.95, 5).translate(0, 0.47, 0); // tunic to the ground: no floating hosts
  const solSpear = new THREE.CylinderGeometry(0.02, 0.02, 3.2, 4).rotateZ(0.12).translate(0.25, 1.8, 0);
  const solShield = new THREE.CylinderGeometry(0.24, 0.24, 0.05, 6).rotateX(Math.PI / 2).translate(-0.25, 1.3, 0.12);
  const soldierGeo = mergeGeometries([solHelm.toNonIndexed(), solHead.toNonIndexed(), solBody.toNonIndexed(), solRobe.toNonIndexed(), solSpear.toNonIndexed(), solShield.toNonIndexed()]);

  // Philistine Army on North Ridge (Z: -48 to -78) — Red tunics & bronze shields
  const philArmyMat = new THREE.MeshStandardMaterial({ color: 0x822a1c, roughness: 0.86, metalness: 0.14, envMapIntensity: 0.35 });
  const philCount = LOWQ ? 120 : 360;
  scatter(soldierGeo, philArmyMat, philCount, () => {
    const x = (rng() - 0.5) * 160;
    const z = -46 - rng() * 32;
    return { x, y: groundMin(x, z, 0.22) - 0.04, z, s: 0.9 + rng() * 0.25, ry: Math.PI + (rng() - 0.5) * 0.4 };
  });

  // Israelite Army on South Ridge (Z: +44 to +74) — Blue tunics & iron spears
  const isrArmyMat = new THREE.MeshStandardMaterial({ color: 0x244272, roughness: 0.86, metalness: 0.14, envMapIntensity: 0.35 });
  const isrCount = LOWQ ? 120 : 360;
  scatter(soldierGeo, isrArmyMat, isrCount, () => {
    const x = (rng() - 0.5) * 160;
    const z = 44 + rng() * 30;
    return { x, y: groundMin(x, z, 0.22) - 0.04, z, s: 0.9 + rng() * 0.25, ry: (rng() - 0.5) * 0.4 };
  });

  // Fluttering war banners along both ridge crests
  const bannerPole = new THREE.CylinderGeometry(0.055, 0.065, 5.5, 5).translate(0, 2.75, 0);
  const bannerClothP = (()=>{const g=new THREE.PlaneGeometry(1.3,1.9,8,6),pp=g.attributes.position;for(let i=0;i<pp.count;i++){const x=pp.getX(i),y=pp.getY(i);pp.setZ(i,Math.sin((x+.8)*4.2+y*.7)*.09*((x+.8)/1.6));}g.computeVertexNormals();return g.rotateY(-Math.PI/2).translate(0,3.8,.8);})();
  const bannerP = mergeGeometries([bannerPole.toNonIndexed(), bannerClothP.toNonIndexed()]);
  const banPMat = new THREE.MeshStandardMaterial({ color: 0x9e2014, side: THREE.DoubleSide, roughness: 0.9 });
  scatter(bannerP, banPMat, LOWQ ? 12 : 28, () => {
    const x = (rng() - 0.5) * 150;
    const z = -48 - rng() * 24;
    return { x, y: groundMin(x, z, 0.3) - 0.18, z, s: 1.1 + rng() * 0.3, ry: rng() * 0.6 };
  });

  const banIMat = new THREE.MeshStandardMaterial({ color: 0x1f448e, side: THREE.DoubleSide, roughness: 0.9 });
  scatter(bannerP, banIMat, LOWQ ? 12 : 28, () => {
    const x = (rng() - 0.5) * 150;
    const z = 46 + rng() * 22;
    return { x, y: groundMin(x, z, 0.3) - 0.18, z, s: 1.1 + rng() * 0.3, ry: Math.PI + rng() * 0.6 };
  });

  // Premium slice layering: distant birds + brook glints (instanced, one draw each)
  const birdG=mergeGeometries([new THREE.ConeGeometry(.08,.55,3).rotateZ(Math.PI/2).translate(-.28,0,0).toNonIndexed(),new THREE.ConeGeometry(.08,.55,3).rotateZ(-Math.PI/2).translate(.28,0,0).toNonIndexed()]);
  scatter(birdG,new THREE.MeshBasicMaterial({color:0x2c2118,transparent:true,opacity:.72}),LOWQ?18:42,()=>{const x=(rng()-.5)*170,z=-55-rng()*55;return{x,y:24+rng()*18,z,s:.8+rng()*1.3,ry:rng()*6}});
  const glintG=new THREE.PlaneGeometry(.55,.08).rotateX(-Math.PI/2);
  scatter(glintG,new THREE.MeshBasicMaterial({color:0xffe8b0,transparent:true,opacity:.5,blending:THREE.AdditiveBlending,depthWrite:false}),LOWQ?24:64,()=>{const x=(rng()-.5)*76;return{x,y:hgt(x,brookZ(x))+.08,z:brookZ(x)+(rng()-.5)*1.8,s:.7+rng()*1.5,ry:rng()*6}});
}

// dust motes
let dust;
// ---- Floating embers (for fire worlds: carmel, belly, temple)
let embers = null, EMBER_ON = false;
function buildEmbers() {
  if (embers) { scene.remove(embers); embers.geometry.dispose(); embers.material.dispose(); embers = null; }
  const N = 180;
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i*3]   = (Math.random()-0.5)*20; pos[i*3+1] = Math.random()*8; pos[i*3+2] = (Math.random()-0.5)*20;
    vel[i*3]   = (Math.random()-0.5)*0.4; vel[i*3+1] = 0.3+Math.random()*0.6; vel[i*3+2] = (Math.random()-0.5)*0.4;
    life[i] = Math.random();
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
  g.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const cx = cv.getContext('2d'); const grd = cx.createRadialGradient(16,16,0,16,16,14);
  grd.addColorStop(0,'rgba(255,220,120,1)'); grd.addColorStop(0.4,'rgba(255,120,20,0.7)'); grd.addColorStop(1,'rgba(255,60,0,0)');
  cx.fillStyle = grd; cx.beginPath(); cx.arc(16,16,14,0,Math.PI*2); cx.fill();
  embers = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.18, map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: false, color: 0xff8830 }));
  embers.frustumCulled = false; scene.add(embers);
}
function updateEmbers(dt) {
  if (!embers || !EMBER_ON) return;
  embers.position.set(Math.round(P.pos.x/18)*18, 0, Math.round(P.pos.z/18)*18);
  const pos = embers.geometry.attributes.position, vel = embers.geometry.attributes.aVel;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    x += vel.getX(i)*dt*2; y += vel.getY(i)*dt*2; z += vel.getZ(i)*dt*2;
    if (y > 12 || Math.random() < dt*0.3) {
      x = (Math.random()-0.5)*20; y = 0.1; z = (Math.random()-0.5)*20;
      vel.setXYZ(i, (Math.random()-0.5)*0.4, 0.3+Math.random()*0.6, (Math.random()-0.5)*0.4);
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
}
function setEmbers(on) { EMBER_ON = on; if (!embers && on) buildEmbers(); if (embers) embers.visible = on; }
function buildDust() {
  const n = LOWQ ? 180 : 360, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([(rng() - 0.5) * 50, rng() * 8, (rng() - 0.5) * 50], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,240,210,1)'); gr.addColorStop(1, 'rgba(255,240,210,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  dust = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.14, map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd9a0 }));
  dust.frustumCulled = false; scene.add(dust);
}


// ------------------------------------------------------------------ worlds (Level 1: Elah · Level 2: Lehi + the temple of Dagon)
function addBoulders(list, color) {
  const g = vcol(new THREE.DodecahedronGeometry(1, 1), color); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 + vnoise(p.getX(i) * 3 + 7, p.getZ(i) * 3 + p.getY(i) * 2) * 0.16; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
  g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  scatter(g, m, list.length, (() => { let i = 0; return () => { const [x, z, s] = list[i++]; COL.push({ x, z, r: s * 1.0, top: hgt(x, z) + s }); return { x, y: hgt(x, z) + s * 0.25, z, s, sy: 0.75, ry: i * 1.7, rx: 0.2 }; }; })(), true);
}
let DETAIL = null;
function detailTex() {
  if (DETAIL) return DETAIL;
  const dc = document.createElement('canvas'); dc.width = dc.height = 128; const dx = dc.getContext('2d'); const id = dx.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) { const x = i % 128, y = (i / 128) | 0; const v = 232 + 26 * (0.55 * vnoise(x / 6, y / 6) + 0.45 * (hash(x, y) * 2 - 1)); id.data.set([v, v * 0.98, v * 0.94, 255], i * 4); }
  dx.putImageData(id, 0, 0);
  DETAIL = new THREE.CanvasTexture(dc); DETAIL.wrapS = DETAIL.wrapT = THREE.RepeatWrapping; DETAIL.repeat.set(110, 110); DETAIL.colorSpace = THREE.SRGBColorSpace; DETAIL.anisotropy = 4;
  return DETAIL;
}
function buildGround(colorAt, mtnColor) {
  const size = 340, seg = LOWQ ? 90 : 120;
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = hgt(x, z); pos.setY(i, y);
    const sl = Math.abs(hgt(x + 1, z) - y) + Math.abs(hgt(x, z + 1) - y);
    colorAt(x, z, y, sl, c); c.multiplyScalar(0.9 + hash(x, z) * 0.14); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, map: detailTex() })); m.receiveShadow = true; W.add(m);
  const mg = new THREE.CylinderGeometry(260, 260, 1, 96, 1, true); const mp = mg.attributes.position;
  for (let i = 0; i < mp.count; i++) { const x = mp.getX(i), z = mp.getZ(i), a = Math.atan2(z, x); if (mp.getY(i) > 0) mp.setY(i, 24 + Math.abs(fbm(a * 3 + 4, 2.3)) * 60 + vnoise(a * 18, 5) * 6); else mp.setY(i, -5); }
  mg.computeVertexNormals(); W.add(new THREE.Mesh(mg, new THREE.MeshLambertMaterial({ color: mtnColor, side: THREE.BackSide })));
}
// fire sprites (campfires, braziers, torches): additive, flicker in updateWorld
const FIRES = []; let FIRETEX = null;
function fireTex() {
  if (FIRETEX) return FIRETEX;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 92, 2, 32, 80, 60); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(0.25, 'rgba(255,200,90,.95)'); g.addColorStop(0.55, 'rgba(255,110,30,.55)'); g.addColorStop(1, 'rgba(160,30,0,0)');
  x.fillStyle = g; x.beginPath(); x.moveTo(32, 2); x.bezierCurveTo(60, 50, 62, 120, 32, 126); x.bezierCurveTo(2, 120, 4, 50, 32, 2); x.fill();
  FIRETEX = new THREE.CanvasTexture(c); return FIRETEX;
}
function addFire(x, y, z, s = 1) {
  // phase 2: every fire in the world is drawn by two batched billboard meshes (flames, glows) instead of two sprites each
  FIRES.push({ x, y, z, s, ph: Math.random() * 10 });
}
const FB = { w: null, fl: null, gl: null, cap: 0 }, _fR = new THREE.Vector3(), _fU = new THREE.Vector3();
function fireBatch() {
  if (FB.w === W && FB.cap >= FIRES.length && FB.fl) return;
  for (const m of [FB.fl, FB.gl]) if (m) { if (m.parent) m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); }
  const cap = Math.max(16, FIRES.length + 8);
  const mk = (tex, col) => {
    const g = new THREE.BufferGeometry(), uv = new Float32Array(cap * 8), idx = [];
    for (let i = 0; i < cap; i++) { uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8); const b = i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 12), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cap * 12), 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, color: col, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = 3; W.add(m); return m;
  };
  FB.fl = mk(fireTex(), 0xffd0a0); FB.gl = mk(FX.flashTex, 0xff8a3a); FB.w = W; FB.cap = cap;
}
function quadAt(P, C, n, x, y, z, w, h, cx, cy, c) {
  const o = n * 12; for (let k = 0; k < 4; k++) { const u = (k === 1 || k === 2 ? 1 : 0) - cx, v = (k >= 2 ? 1 : 0) - cy; P[o + k * 3] = x + _fR.x * u * w + _fU.x * v * h; P[o + k * 3 + 1] = y + _fR.y * u * w + _fU.y * v * h; P[o + k * 3 + 2] = z + _fR.z * u * w + _fU.z * v * h; C[o + k * 3] = C[o + k * 3 + 1] = C[o + k * 3 + 2] = c; }
}
function updateFires(t) {
  if (!FIRES.length) { if (FB.fl) FB.fl.visible = FB.gl.visible = false; return; }
  fireBatch(); FB.fl.visible = FB.gl.visible = true;
  _fR.setFromMatrixColumn(camera.matrixWorld, 0); _fU.setFromMatrixColumn(camera.matrixWorld, 1);
  const gf = FB.fl.geometry, gg = FB.gl.geometry, PF = gf.attributes.position.array, CF = gf.attributes.color.array, PG = gg.attributes.position.array, CG = gg.attributes.color.array;
  let n = 0;
  for (const f of FIRES) {
    if (n >= FB.cap) break; const k = 0.85 + Math.sin(t * 13 + f.ph) * 0.08 + Math.sin(t * 23 + f.ph * 2) * 0.06;
    quadAt(PF, CF, n, f.x, f.y, f.z, 0.8 * f.s * (2 - k), 1.5 * f.s * k, 0.5, 0.05, 1);
    quadAt(PG, CG, n, f.x, f.y + 0.5 * f.s, f.z, 3.2 * f.s, 3.2 * f.s, 0.5, 0.5, 0.35 + 0.15 * k); n++;
  }
  for (const g of [gf, gg]) { g.setDrawRange(0, n * 6); g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; }
}
function hgtLehi(x, z) {
  const r = Math.hypot(x * 0.85, z);
  let h = Math.max(0, r - 24); h = h * h * 0.03 + h * 0.35;
  h += fbm(x * 0.04 + 11, z * 0.04 + 7) * 1.8 + fbm(x * 0.15, z * 0.15) * 0.3;
  const rx = x - 44, rz = z + 34; h += Math.exp(-(rx * rx + rz * rz) / 300) * 16; // the rock (Etam) to the north-east
  return h;
}
function buildLehi() {
  const ochre = new THREE.Color(0.6, 0.48, 0.34), dry = new THREE.Color(0.62, 0.56, 0.36), burnt = new THREE.Color(0.15, 0.11, 0.09), rockC = new THREE.Color(0.5, 0.38, 0.33), dirt = new THREE.Color(0.52, 0.34, 0.22);
  const SS = THREE.MathUtils.smoothstep, CL = THREE.MathUtils.clamp;
  const burnAt = (x, z) => SS(fbm(x * 0.025 + 20, z * 0.025 + 4), 0.02, 0.28) * SS(Math.hypot(x * 0.85, z), 27, 36);
  buildGround((x, z, y, sl, c) => {
    c.copy(ochre).lerp(dry, CL(fbm(x * 0.05 + 3, z * 0.05) * 0.8 + 0.3, 0, 1) * 0.6);
    c.lerp(burnt, burnAt(x, z) * 0.85); c.lerp(rockC, SS(sl, 0.6, 1.4)); c.lerp(dirt, CL(fbm(x * 0.3, z * 0.3) * 0.8, 0, 0.45));
  }, 0x6e4a52);
  const lam = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const inArena = (x, z, m = 0) => x > ARENA.x0 - m && x < ARENA.x1 + m && z > ARENA.z0 - m && z < ARENA.z1 + m;
  // rocks
  const rockG = vcol(new THREE.DodecahedronGeometry(1, 0), 0x8f6f5e);
  scatter(rockG, lam, 150, () => { const x = (rng() - 0.5) * 220, z = (rng() - 0.5) * 170; const inA = inArena(x, z, 10); const s = inA ? 0.1 + rng() * 0.22 : 0.5 + rng() * 2.6; return { x, y: hgt(x, z) + s * 0.2, z, s, sy: 0.55 + rng() * 0.4, ry: rng() * 6, rx: rng() }; }, true);
  addBoulders([[-15, -8, 1.1], [16, -10, 0.9], [-19, 9, 1.2], [18, 10, 1.0], [-6, 13, 0.7], [9, -15, 0.75]], 0x8f6f5e);
  // dead and olive trees
  const trunk = vcol(new THREE.CylinderGeometry(0.1, 0.2, 2.0, 5).translate(0, 1, 0), 0x3e2a1c);
  const br = vcol(new THREE.CylinderGeometry(0.04, 0.08, 1.3, 4).translate(0, 0.65, 0).rotateZ(0.7).translate(0, 1.5, 0), 0x3e2a1c);
  const br2 = vcol(new THREE.CylinderGeometry(0.04, 0.07, 1.1, 4).translate(0, 0.55, 0).rotateZ(-0.8).translate(0, 1.2, 0), 0x3e2a1c);
  const deadG = mergeGeometries([trunk, br, br2].map(g => g.index ? g.toNonIndexed() : g));
  scatter(deadG, lam, 40, () => { const x = (rng() - 0.5) * 200, z = (rng() - 0.5) * 150; if (inArena(x, z, 4)) return null; return { x, y: hgt(x, z) - 0.1, z, s: 0.8 + rng() * 0.8, ry: rng() * 6 }; }, true);
  const can = vcol(new THREE.IcosahedronGeometry(1.2, 0).scale(1.2, 0.7, 1.2).translate(0, 2.3, 0), 0x55603a);
  const oliveG = mergeGeometries([trunk.clone(), can].map(g => g.index ? g.toNonIndexed() : g));
  scatter(oliveG, lam, 30, () => { const x = (rng() - 0.5) * 220, z = 30 + rng() * 60; return { x, y: hgt(x, z) - 0.1, z, s: 0.8 + rng() * 0.7, ry: rng() * 6 }; }, true);
  // the shocks of corn: burnt ones in the black fields, standing ones elsewhere (Judges 15:5)
  const shock = new THREE.ConeGeometry(0.45, 1.3, 6).translate(0, 0.6, 0);
  scatter(vcol(shock.clone(), 0x2a1f17), lam, 90, () => { const x = (rng() - 0.5) * 180, z = (rng() - 0.5) * 150; if (burnAt(x, z) < 0.5 || inArena(x, z, 3)) return null; return { x, y: hgt(x, z) - 0.15, z, s: 0.7 + rng() * 0.6, sy: 0.6 + rng() * 0.5, ry: rng() * 6, rz: (rng() - 0.5) * 0.4 }; });
  scatter(vcol(shock.clone(), 0xc9a04a), lam, 70, () => { const x = (rng() - 0.5) * 180, z = (rng() - 0.5) * 150; if (burnAt(x, z) > 0.2 || inArena(x, z, 5)) return null; return { x, y: hgt(x, z) - 0.1, z, s: 0.7 + rng() * 0.5, ry: rng() * 6 }; });
  // dry grass
  const blade = vcol(mergeGeometries([0, 1, 2].map(i => new THREE.PlaneGeometry(0.05, 0.42).translate(0, 0.21, 0).rotateZ((i - 1) * 0.35).rotateY(i * 2.1))), 0xc8a060);
  scatter(blade, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x4a2a10 }), LOWQ ? 350 : 800, () => { const x = (rng() - 0.5) * 90, z = (rng() - 0.5) * 70; if (burnAt(x, z) > 0.4) return null; return { x, y: hgt(x, z) - 0.02, z, s: 0.7 + rng() * 0.9, ry: rng() * 6 }; });
  // the Philistine camp to the north: striped tents, pavilions, banners, campfires
  const tentA = vcol(new THREE.ConeGeometry(2.2, 2.8, 8).translate(0, 1.4, 0), 0x8f2a20), tentB = vcol(new THREE.ConeGeometry(2.0, 2.5, 8).translate(0, 1.25, 0), 0xd2bf96);
  scatter(tentA, lam, 22, () => { const x = (rng() - 0.5) * 90, z = -34 - rng() * 26; return { x, y: hgt(x, z) - 0.2, z, s: 0.8 + rng() * 0.5, ry: rng() * 6 }; }, true);
  scatter(tentB, lam, 18, () => { const x = (rng() - 0.5) * 90, z = -36 - rng() * 26; return { x, y: hgt(x, z) - 0.2, z, s: 0.8 + rng() * 0.5, ry: rng() * 6 }; }, true);
  const pav = vcol(new THREE.CylinderGeometry(1.6, 1.6, 6, 3).rotateZ(Math.PI / 2).rotateX(Math.PI / 6).translate(0, 1.1, 0), 0x6a2a3a);
  scatter(pav, lam, 6, () => { const x = -30 + rng() * 60, z = -40 - rng() * 12; return { x, y: hgt(x, z), z, s: 1, ry: rng() * 0.6 - 0.3 }; }, true);
  const pole = vcol(new THREE.CylinderGeometry(0.05, 0.05, 5, 4).translate(0, 2.5, 0), 0x3b2a1a);
  const flagR = vcol(new THREE.PlaneGeometry(1.6, 1).translate(0.8, 4.3, 0), 0xa3271c);
  scatter(mergeGeometries([pole.toNonIndexed(), flagR.toNonIndexed()]), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 12, () => { const x = -40 + rng() * 80, z = -30 - rng() * 14; return { x, y: hgt(x, z), z, s: 1, ry: 0.3 }; });
  const ringG = vcol(new THREE.DodecahedronGeometry(0.18, 0), 0x5a4a40), logG = vcol(new THREE.CylinderGeometry(0.07, 0.07, 1.0, 5).rotateZ(Math.PI / 2), 0x2a1a10);
  const fires = [[-14, -32, 1.2], [10, -35, 1.3], [-30, -40, 1.0], [30, -42, 1.1], [0, -48, 1.4], [-22, -52, 1], [24, -27, 1.0], [-27, 22, 0.9]];
  for (const [fx, fz, s] of fires) {
    const y = hgt(fx, fz); addFire(fx, y + 0.1, fz, s);
    scatter(ringG, lam, 8, (() => { let k = 0; return () => { const a = (k++ / 8) * Math.PI * 2; return { x: fx + Math.cos(a) * 0.7 * s, y: y + 0.05, z: fz + Math.sin(a) * 0.7 * s, s, ry: a }; }; })());
    scatter(logG, lam, 3, (() => { let k = 0; return () => ({ x: fx, y: y + 0.1, z: fz, s, ry: (k++) * 2.1 }); })());
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // THE HOST OF THE PHILISTINES AT LEHI (Judges 15:9–14) — GoT Cinematic Ring
  // "Then the Philistines went up, and pitched in Judah, and spread themselves in Lehi."
  // Three arcs of four hundred men encircle the arena on every side.
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  {
    const lhHelm   = new THREE.CylinderGeometry(0.11, 0.13, 0.11, 6).translate(0, 1.74, 0);
    const lhBody   = new THREE.CylinderGeometry(0.17, 0.13, 0.68, 6).translate(0, 1.26, 0);
    const lhSpear  = new THREE.CylinderGeometry(0.025, 0.02, 2.8, 4).rotateZ(0.14).translate(0.22, 1.9, 0);
    const lhShield = new THREE.CylinderGeometry(0.28, 0.28, 0.06, 7).rotateX(Math.PI / 2).translate(-0.26, 1.28, 0.14);
    const lhGeo    = mergeGeometries([lhHelm.toNonIndexed(), lhBody.toNonIndexed(), lhSpear.toNonIndexed(), lhShield.toNonIndexed()]);
    const lhMat    = new THREE.MeshStandardMaterial({ color: 0x7a3818, roughness: 0.72, metalness: 0.52 });
    const COUNT    = LOWQ ? 140 : 420;
    const lhInst   = new THREE.InstancedMesh(lhGeo, lhMat, COUNT);
    lhInst.castShadow = false; lhInst.frustumCulled = false;
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3();
    let iIdx = 0;
    const placeLehi = (x, z, faceYaw, s) => {
      if (iIdx >= COUNT) return;
      const y = hgt(x, z) - 0.05;
      qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), faceYaw);
      sc.setScalar(s);
      m4.compose(new THREE.Vector3(x, y, z), qt, sc);
      lhInst.setMatrixAt(iIdx++, m4);
    };
    for (let row = 0; row < 2; row++) {
      const r0 = 36 + row * 2.8, nS = LOWQ ? 20 : 60;
      for (let i = 0; i < nS; i++) { const t = (i / (nS - 1)) - 0.5; const x = t * 130, z = r0 + Math.abs(t) * 6 + rng() * 2 - 1; placeLehi(x, z, 0, 0.88 + rng() * 0.24); }
    }
    for (let row = 0; row < 2; row++) {
      const r0 = 36 + row * 2.8, nE = LOWQ ? 15 : 42;
      for (let i = 0; i < nE; i++) { const t = (i / (nE - 1)) - 0.5; const x = r0 + Math.abs(t) * 6 + rng() * 2 - 1, z = t * 90; placeLehi(x, z, -Math.PI * 0.5, 0.88 + rng() * 0.24); }
    }
    for (let row = 0; row < 2; row++) {
      const r0 = 36 + row * 2.8, nW = LOWQ ? 15 : 42;
      for (let i = 0; i < nW; i++) { const t = (i / (nW - 1)) - 0.5; const x = -(r0 + Math.abs(t) * 6 + rng() * 2 - 1), z = t * 90; placeLehi(x, z, Math.PI * 0.5, 0.88 + rng() * 0.24); }
    }
    for (let row = 0; row < 2; row++) {
      const r0 = 44 + row * 2.6, nN = LOWQ ? 20 : 50;
      for (let i = 0; i < nN; i++) { const t = (i / (nN - 1)) - 0.5; const x = t * 110, z = -(r0 + Math.abs(t) * 5 + rng() * 2 - 1); placeLehi(x, z, Math.PI, 0.88 + rng() * 0.24); }
    }
    lhInst.count = iIdx; lhInst.instanceMatrix.needsUpdate = true; W.add(lhInst);
    const lhPole   = new THREE.CylinderGeometry(0.045, 0.055, 5.0, 5).translate(0, 2.5, 0);
    const lhFlag   = new THREE.PlaneGeometry(1.5, 2.2).rotateY(-Math.PI * 0.5).translate(0, 3.7, 0.75);
    const lhBanG   = mergeGeometries([lhPole.toNonIndexed(), lhFlag.toNonIndexed()]);
    const lhBanMat = new THREE.MeshStandardMaterial({ color: 0x8e1a10, side: THREE.DoubleSide, roughness: 0.9 });
    scatter(lhBanG, lhBanMat, LOWQ ? 10 : 24, () => { const a = rng() * Math.PI * 2, r = 36 + rng() * 10, x = Math.cos(a) * r * 1.2, z = Math.sin(a) * r; return { x, y: hgt(x, z), z, s: 1.0 + rng() * 0.3, ry: a + Math.PI }; });
    const lhSun = new THREE.PointLight(0xff8c30, LOWQ ? 0 : 55, 180, 1.4); lhSun.position.set(18, 48, -22); W.add(lhSun);
    const heapGeo  = new THREE.SphereGeometry(0.42, 5, 3).scale(1.4, 0.18, 1.1);
    const heapMat  = new THREE.MeshLambertMaterial({ color: 0xe8d8b8, flatShading: true });
    const HEAP_MAX = LOWQ ? 20 : 50;
    const heapMesh = new THREE.InstancedMesh(heapGeo, heapMat, HEAP_MAX);
    heapMesh.frustumCulled = false; heapMesh.count = 0; W.add(heapMesh);
    LEHI_HORDE = { sun: lhSun, t: 0, heapMesh, heapIdx: 0, HEAP_MAX };
  }
}
// ---- updateLehi: shimmer + heap-pile spawn hook
function updateLehi(dt) {
  const H = LEHI_HORDE; if (!H) return; H.t += dt; const t = H.t;
  if (H.sun) H.sun.intensity = 55 + Math.sin(t * 2.1) * 8 + Math.sin(t * 5.7) * 4; // heat shimmer
}
// Called by hurtEnemy when WORLD==='lehi' and enemy is killed — spawn a heap
function onLehiKill(e) {
  const H = LEHI_HORDE; if (!H) return;
  const idx = H.heapIdx % H.HEAP_MAX; H.heapIdx++; H.heapMesh.count = Math.min(H.heapIdx, H.HEAP_MAX);
  const m4 = new THREE.Matrix4(); const ry = Math.random() * Math.PI * 2;
  m4.makeRotationY(ry); m4.setPosition(e.pos.x + (Math.random() - 0.5) * 0.6, hgt(e.pos.x, e.pos.z) + 0.05, e.pos.z + (Math.random() - 0.5) * 0.6);
  H.heapMesh.setMatrixAt(idx, m4); H.heapMesh.instanceMatrix.needsUpdate = true;
}

// ---- the temple of Dagon (Gaza): a flat hall, colonnades, a roof full of people, two middle pillars
let TEMPLE = null;
function tileTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#cdb795'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = 180 + Math.random() * 40; x.fillStyle = `rgb(${v},${v * 0.9},${v * 0.74})`; x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60); }
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(80,60,40,${Math.random() * 0.12})`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 30); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function crackTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d'); x.clearRect(0, 0, 256, 512);
  const seg = (x0, y0, a, len, w, depth) => { let px = x0, py = y0; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); for (let i = 0; i < len; i++) { a += (Math.random() - 0.5) * 0.9; px += Math.cos(a) * 9; py += Math.sin(a) * 9; x.lineTo(px, py); if (depth > 0 && Math.random() < 0.12) seg(px, py, a + (Math.random() - 0.5) * 2, len * 0.4 | 0, w * 0.6, depth - 1); } x.stroke(); };
  x.strokeStyle = 'rgba(20,12,6,0.95)'; x.lineCap = 'round'; x.lineJoin = 'round';
  for (let k = 0; k < 5; k++) seg(30 + Math.random() * 200, 200 + Math.random() * 120, Math.random() * 6, 28, 3.2, 2);
  x.strokeStyle = 'rgba(255,190,110,0.35)'; for (let k = 0; k < 3; k++) seg(60 + Math.random() * 140, 240 + Math.random() * 60, Math.random() * 6, 14, 1.2, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function debris(p, n, spread = 1, up = 3, sz = 1) {
  const T = TEMPLE; if (!T || !T.deb) return;
  for (let i = 0; i < n; i++) { const d = T.debs[T.debI = (T.debI + 1) % T.debs.length]; d.life = 7 + Math.random() * 3; d.p.set(p.x + (Math.random() - 0.5) * spread, p.y + (Math.random() - 0.5) * 0.4, p.z + (Math.random() - 0.5) * spread * 0.5);
    d.v.set((Math.random() - 0.5) * 5, up * (0.3 + Math.random()), (Math.random() - 0.2) * 4); d.r.set(Math.random() * 6, Math.random() * 6, 0); d.w.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, 0); d.s = (0.12 + Math.random() * Math.random() * 0.55) * sz; }
}
function dustRing(p, n = 10, speed = 4.5, size = 3.5) { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.random() * 0.4; puff(new THREE.Vector3(p.x + Math.cos(a) * 0.8, 0.6 + Math.random() * 0.6, p.z + Math.sin(a) * 0.8), size * (0.8 + Math.random() * 0.5), 2.6 + Math.random() * 1.4, new THREE.Vector3(Math.cos(a) * speed, 0.35 + Math.random() * 0.5, Math.sin(a) * speed), DUSTC[(Math.random() * 3) | 0]); } }
const DUSTC = [0xa48c6c, 0xbfa682, 0x8e7658];
function buildTemple() {
  const T = TEMPLE = { falling: [], pillars: [], crowd: null, crowdN: 0, statue: null, light: null, spot: new THREE.Vector3(0, 0, -2.5), t: 0 };
  const stone = new THREE.MeshStandardMaterial({ color: 0xcdb48c, roughness: 0.85 }), stoneD = new THREE.MeshStandardMaterial({ color: 0x8a7258, roughness: 0.9 });
  const red = new THREE.MeshStandardMaterial({ color: 0x8a2018, roughness: 0.9, side: THREE.DoubleSide });
  const box = (w, h, d, x, y, z, m, shadow = true) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = shadow; b.receiveShadow = true; W.add(b); return b; };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tileTex() })); floor.receiveShadow = true; W.add(floor);
  const H = 6.6;
  // back wall, dais, side walls with doors
  box(30, 11, 1, 0, 5.5, -17, stoneD); box(14, 0.7, 6, 0, 0.35, -13.6, stoneD); box(12, 0.35, 1.2, 0, 0.17, -10.2, stoneD);
  for (const sx of [-1, 1]) { box(1, 11, 13.5, sx * 13.2, 5.5, -10, stoneD); box(1, 11, 9, sx * 13.2, 5.5, 8.5, stoneD); box(1, 3.6, 4.5, sx * 13.2, 9.2, 1.75, stoneD); }
  // colonnades
  const colG = mergeGeometries([new THREE.CylinderGeometry(0.4, 0.46, H - 0.6, 12).translate(0, H / 2, 0).toNonIndexed(), new THREE.BoxGeometry(1.1, 0.35, 1.1).translate(0, 0.17, 0).toNonIndexed(), new THREE.BoxGeometry(1.1, 0.35, 1.1).translate(0, H - 0.17, 0).toNonIndexed()]);
  const colM = new THREE.InstancedMesh(colG, stone, 14); let k = 0; const m4 = new THREE.Matrix4();
  for (const sx of [-1, 1]) for (const z of [-14, -10, -6, -2, 2, 6, 10]) { m4.makeTranslation(sx * 9.4, 0, z); colM.setMatrixAt(k++, m4); }
  colM.castShadow = true; colM.receiveShadow = true; W.add(colM); T.cols = colM; T.colBase = [];
  for (const sx of [-1, 1]) for (const z of [-14, -10, -6, -2, 2, 6, 10]) T.colBase.push({ x: sx * 9.4, z, sx, delay: 0.6 + Math.abs(z + 2) * 0.05 + Math.random() * 0.25, dir: (Math.random() - 0.5) * 0.8 });
  // debris: chunks of stone that rain down and bounce
  const DN = LOWQ ? 90 : 200; T.deb = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), stone, DN); T.deb.castShadow = false; T.deb.frustumCulled = false;
  T.debs = Array.from({ length: DN }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), s: 0.2 })); T.debI = 0;
  for (let i = 0; i < DN; i++) T.deb.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); W.add(T.deb);
  T.sideFall = [];
  for (const sx of [-1, 1]) for (let q = 0; q < 4; q++) { const z = -15.5 + q * 7; const dl = 0.7 + Math.abs(z + 2) * 0.05 + Math.random() * 0.15;
    T.falling.push({ m: box(1.0, 0.7, 6.9, sx * 9.4, H + 0.35, z + 0.5, stone), v: new THREE.Vector3(-sx * 0.8, 0, 0), w: new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, -sx * 0.9), delay: dl + 0.05, done: false });
    T.falling.push({ m: box(3.6, 0.6, 6.9, sx * 11.2, H + 0.95, z, stoneD), v: new THREE.Vector3(-sx * 1.6, 0, 0), w: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0, -sx * 1.1), delay: dl, done: false });
    T.sideFall.push({ sx, z0: z - 3.5, z1: z + 3.5, delay: dl }); }
  // hanging banners of Philistia between the columns
  for (const sx of [-1, 1]) for (const z of [-12, -8, 0, 4, 8]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 3.2), red); b.position.set(sx * 9.4, H - 1.9, z); b.rotation.y = Math.PI / 2; W.add(b); }
  // the two middle pillars (crack and fall) and the roof they bear (falls)
  for (const sx of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(sx * 1.15, 0, -2.5); W.add(g); const drums = [];
    for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.37, (H - 0.6) / 4 - 0.02, 12), stone); d.position.y = 0.3 + (i + 0.5) * (H - 0.6) / 4; d.castShadow = true; d.receiveShadow = true; g.add(d); drums.push(d); }
    const b0 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.3, 0.95), stoneD); b0.position.y = 0.15; g.add(b0);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.3, 0.95), stoneD); cap.position.y = H - 0.15; g.add(cap); drums.push(cap);
    const crack = new THREE.Mesh(new THREE.CylinderGeometry(0.385, 0.385, H - 0.7, 14, 1, true).translate(0, H / 2, 0), new THREE.MeshBasicMaterial({ map: crackTex(), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    crack.rotation.y = sx * 1.3; g.add(crack);
    T.pillars.push({ g, drums, sx, crack }); COL.push({ x: sx * 1.15, z: -2.5, r: 0.36, top: hgt(sx*1.15,-2.5)+6 });
  }
  const fall = (mesh, delay, spin = 1) => T.falling.push({ m: mesh, v: new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.3) * 2), w: new THREE.Vector3((Math.random() - 0.5) * spin, 0, (Math.random() - 0.5) * spin), delay, done: false });
  T.lintel = [];
  for (const sx of [-1, 1]) { const m = box(3.15, 0.7, 1.0, sx * 1.575, H + 0.35, -2.5, stone); T.falling.push({ m, v: new THREE.Vector3(sx * 0.6, 1.5, 0.8), w: new THREE.Vector3(0.3, 0, sx * 1.6), delay: 0.3, done: false, crowd: true }); T.lintel.push(m); }
  for (const sx of [-1, 1]) fall(box(6.3, 0.7, 1.0, sx * 6.3, H + 0.35, -2.5, stone), 0.55, 0.8);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) fall(box(5.6, 0.7, 4.4, -5.8 + i * 5.8, H + 1.05, -4.9 - j * 4.4, stoneD), 0.3 + j * 0.2 + Math.random() * 0.15, 1.2);
  // the people on the roof (Judges 16:27) — instanced, they cheer until the end
  const pg = mergeGeometries([new THREE.CylinderGeometry(0.15, 0.2, 0.75, 6).translate(0, 0.38, 0).toNonIndexed(), new THREE.SphereGeometry(0.12, 6, 4).translate(0, 0.86, 0).toNonIndexed()]);
  const pm = new THREE.MeshLambertMaterial(); const N = 150; const crowd = new THREE.InstancedMesh(pg, pm, N); const cc = new THREE.Color(); const cols = [0x8e2c22, 0xd8c39a, 0x3b2a5a, 0x6b5a2c, 0xc9a25a, 0x2a3a5a, 0x7a4a2a];
  T.crowdBase = [];
  for (let i = 0; i < N; i++) {
    let x, y, z; if (i < 60) { x = -8.2 + (i % 30) * 0.56 + Math.random() * 0.2; z = -2.15 - Math.floor(i / 30) * 0.6; y = H + 1.4; } else { const sx = i % 2 ? 1 : -1; const q = (i - 60) >> 1; x = sx * (9.9 + (q % 3) * 0.7); z = -14 + Math.floor(q / 3) * 1.6 + Math.random() * 0.3; y = H + 1.25; }
    T.crowdBase.push([x, y, z, Math.random() * 6, { f: false, p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), land: false, lie: 0 }]); m4.makeTranslation(x, y, z); crowd.setMatrixAt(i, m4); crowd.setColorAt(i, cc.set(cols[i % cols.length]).multiplyScalar(0.8 + Math.random() * 0.4));
  }
  W.add(crowd); T.crowd = crowd; T.crowdN = N;
  // Dagon (the idol on the dais): a crowned figure with a fish's tail
  const st = new THREE.Group(); st.position.set(0, 0.7, -13.8); W.add(st);
  const gm = new THREE.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.45, metalness: 0.6 });
  const part = (geo, x, y, z, m = gm) => { const p = new THREE.Mesh(geo, m); p.position.set(x, y, z); p.castShadow = true; st.add(p); return p; };
  part(new THREE.BoxGeometry(2.4, 1.0, 2.0), 0, 0.5, 0, stoneD);
  part(new THREE.CylinderGeometry(0.7, 0.95, 2.6, 10), 0, 2.3, 0); part(new THREE.SphereGeometry(0.55, 12, 8), 0, 4.0, 0); part(new THREE.CylinderGeometry(0.42, 0.62, 1.1, 10), 0, 4.85, 0);
  for (const sx of [-1, 1]) { const a = part(new THREE.BoxGeometry(0.35, 1.7, 0.35), sx * 0.95, 2.6, 0.2); a.rotation.z = sx * 0.25; a.rotation.x = -0.5; }
  for (let i = 0; i < 6; i++) { const t = part(new THREE.ConeGeometry(0.62 - i * 0.08, 0.7, 8), 0, 1.0 + i * 0.05, -0.6 - i * 0.45); t.rotation.x = -1.3 - i * 0.12; }
  T.statue = st;
  // braziers and the hall light
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.2, 0.4, 10), MAT.bronze), leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.0, 6), MAT.bronze);
  for (const [x, z] of [[-3.4, -1.6], [3.4, -1.6], [-4.6, -10.6], [4.6, -10.6], [-7.5, 7], [7.5, 7]]) { const b = bowl.clone(); b.position.set(x, 1.2, z); const l = leg.clone(); l.position.set(x, 0.5, z); W.add(b, l); addFire(x, 1.35, z, 0.9); COL.push({ x, z, r: 0.42 }); }
  T.light = new THREE.PointLight(0xff9a50, 30, 26, 1.6); T.light.position.set(0, 3.2, -4); W.add(T.light);
  // the spot between the pillars
  T.ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  T.ring.position.set(0, 0.03, -2.5); W.add(T.ring);
}

// ---- Level 3 world: the camp of the four kings at Dan, by night (Genesis 14:14–15)
let LEHI_HORDE = null, ADULLAM = null, DAN = null, JERICHO = null, MOREH = null, DEN = null, CARMEL = null, BELLY = null, HEZEKIAH = null;
function hgtDan(x, z) {
  const r = Math.hypot(x * 0.9, z + 2);
  let h = Math.max(0, r - 27); h = h * h * 0.026 + h * 0.3;
  h += fbm(x * 0.04 + 31, z * 0.04 + 17) * 1.3 + fbm(x * 0.17, z * 0.17) * 0.22;
  h += Math.exp(-((z + 75) * (z + 75)) / 500) * 9 * (0.7 + 0.3 * Math.sin(x * 0.05));
  return h;
}
function tentGeo(r, h, c1, c2, seg = 8) {
  const g = new THREE.ConeGeometry(r, h, seg, 1, true).toNonIndexed().translate(0, h / 2, 0); const n = g.attributes.position.count, col = new Float32Array(n * 3);
  const a = new THREE.Color(c1), b = new THREE.Color(c2);
  for (let i = 0; i < n; i++) { const tri = Math.floor(i / 3), c = (tri % 2) ? a : b; col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (g.attributes.uv) g.deleteAttribute('uv');
  const pole = vcol(new THREE.CylinderGeometry(0.05, 0.06, h + 0.5, 5).translate(0, (h + 0.5) / 2, 0), 0x2a1c12); if (pole.attributes.uv) pole.deleteAttribute('uv');
  const skirt = vcol(new THREE.CylinderGeometry(r * 1.01, r * 1.03, 0.5, seg, 1, true).translate(0, 0.25, 0), c1); if (skirt.attributes.uv) skirt.deleteAttribute('uv');
  ['normal'].forEach(k => { pole.deleteAttribute(k); skirt.deleteAttribute(k); g.deleteAttribute(k); });
  const m = mergeGeometries([g, NI(pole), NI(skirt)]); m.computeVertexNormals(); return m;
}
// ---- Level 1, sequence 4: the wilderness wadi on the way to the cave of Adullam (1 Samuel 22:1)
const CAVE_Z = -150;
const WILD_PX = (z) => Math.sin(z * 0.032) * 9 + Math.sin(z * 0.013 + 1.3) * 5;   // the centre line of the wadi
const WILD_HALF = 11.5;                                                          // how far from the centre line you can run
let WILD = null;
function hgtWild(x, z) {
  const d = Math.abs(x - WILD_PX(z));
  let h = fbm(x * 0.05, z * 0.05) * 1.0 + fbm(x * 0.18, z * 0.18) * 0.22 - z * 0.025;
  const w = Math.max(0, d - 10); h += 16 * (1 - Math.exp(-w / 7)) + w * 0.32 + fbm(x * 0.07 + 5, z * 0.07) * Math.min(w, 14) * 0.35;
  const e = Math.max(0, CAVE_Z - 3 - z); h += e * e * 0.5 + e * 1.4;
  const b = Math.max(0, z - 21); h += b * b * 0.08 + b * 0.5;
  return h;
}
function buildWild() {
  const SS = THREE.MathUtils.smoothstep, CL = THREE.MathUtils.clamp;
  const sand = new THREE.Color(0.7, 0.58, 0.42), scrub = new THREE.Color(0.47, 0.45, 0.27), lime = new THREE.Color(0.78, 0.72, 0.62), dark = new THREE.Color(0.5, 0.42, 0.34);
  buildGround((x, z, y, sl, c) => {
    c.copy(sand).lerp(scrub, CL(fbm(x * 0.07 + 3, z * 0.07) * 0.9 + 0.3, 0, 1) * 0.55);
    c.lerp(lime, SS(sl, 0.5, 1.6)); c.lerp(dark, SS(sl, 2.2, 4) * 0.5);
  }, 0x9a8466);
  const lam = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  // boulders along the wadi: the places to hide (each one also blocks)
  const rocks = [];
  for (let z = 6, k = 0; z > CAVE_Z + 10; z -= 4.6 + rng() * 2.4, k++) {
    const side = k % 2 ? 1 : -1, off = side * (3.2 + rng() * 5), s = 0.95 + rng() * 0.55;
    rocks.push([WILD_PX(z) + off, z, s]);
  }
  addBoulders(rocks, 0xb4a68e);
  // loose rocks, scrub and broom bushes, a few terebinths on the banks
  const rockG = vcol(new THREE.DodecahedronGeometry(1, 0), 0xa8997f);
  scatter(rockG, lam, 240, () => { const z = CAVE_Z - 6 + rng() * 180, x = WILD_PX(z) + (rng() - 0.5) * 56; const d = Math.abs(x - WILD_PX(z)); const s = d < WILD_HALF ? 0.1 + rng() * 0.22 : 0.5 + rng() * 1.3; return { x, y: hgt(x, z) - s * 0.25, z, s, sy: 0.55 + rng() * 0.4, ry: rng() * 6, rx: rng() }; }, true);
  const bush = vcol(new THREE.DodecahedronGeometry(0.5, 0).scale(1, 0.6, 1), 0x6e6a34);
  scatter(bush, lam, LOWQ ? 120 : 240, () => { const z = CAVE_Z + rng() * 175, x = WILD_PX(z) + (rng() - 0.5) * 50; return { x, y: hgt(x, z) + 0.05, z, s: 0.5 + rng() * 0.9, ry: rng() * 6 }; });
  const trunk = vcol(new THREE.CylinderGeometry(0.12, 0.22, 1.8, 5).translate(0, 0.9, 0), 0x5b4128);
  const can = vcol(new THREE.IcosahedronGeometry(1.2, 0).scale(1.2, 0.72, 1.2).translate(0, 2.2, 0), 0x6a7238);
  scatter(mergeGeometries([trunk, can].map(NI)), lam, 40, () => { const z = CAVE_Z + rng() * 175, side = rng() < 0.5 ? -1 : 1, x = WILD_PX(z) + side * (13 + rng() * 22); return { x, y: hgt(x, z) - 0.1, z, s: 0.8 + rng() * 0.7, ry: rng() * 6 }; }, true);
  // the cave of Adullam: a dark mouth in the cliff, a rock arch, two torches and a pale beam you can see from far off
  const cx = WILD_PX(CAVE_Z), cz = CAVE_Z - 1.6, cy = hgt(cx, CAVE_Z + 1);
  const cave = new THREE.Group(); cave.position.set(cx, cy, cz); W.add(cave);
  const black = new THREE.MeshBasicMaterial({ color: 0x050302 });
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(2.3, 20, 0, Math.PI).scale(1.15, 1.25, 1), black); mouth.position.set(0, -0.05, 0.25); cave.add(mouth);
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 7, 16, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1.15, 1.25, 1), new THREE.MeshBasicMaterial({ color: 0x0a0604, side: THREE.BackSide })); tunnel.position.set(0, 0, -3.2); cave.add(tunnel);
  const archG = vcol(new THREE.DodecahedronGeometry(1, 1), 0x9c8e78);
  scatter(archG, lam, 15, (() => { let i = 0; return () => { const a = (i++ / 14) * Math.PI; return { x: cx + Math.cos(a) * 3.15, y: cy + Math.sin(a) * 3.0 - 0.3, z: cz + 0.4, s: 0.75 + rng() * 0.35, ry: rng() * 6, rx: rng() }; }; })(), true);
  for (const sx of [-1, 1]) { const tx = cx + sx * 3.9, tz = cz + 1.6, ty = hgt(tx, tz); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 2.2, 5).translate(0, 1.1, 0), MAT.wood); p.position.set(tx, ty, tz); W.add(p); addFire(tx, ty + 2.15, tz, 0.5); COL.push({ x: tx, z: tz, r: 0.2 }); }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 46, 16, 1, true).translate(0, 23, 0), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  beam.position.set(cx, cy, cz + 1.5); W.add(beam);
  WILD = { rocks: rocks.map(([x, z, s]) => ({ x, z, s })), cave: new THREE.Vector3(cx, cy, cz + 1.2), beam, t: 0 };
  WILD.light = new THREE.PointLight(0xffa860, 30, 18, 2); WILD.light.position.set(cx, cy + 2.4, cz + 2.4); W.add(WILD.light);
}
function buildDan() {
  const grass = new THREE.Color(0.19, 0.21, 0.14), dirt = new THREE.Color(0.25, 0.2, 0.15), worn = new THREE.Color(0.18, 0.14, 0.11), rockC = new THREE.Color(0.3, 0.28, 0.27);
  const SS = THREE.MathUtils.smoothstep, CL = THREE.MathUtils.clamp;
  buildGround((x, z, y, sl, c) => {
    c.copy(grass).lerp(dirt, CL(fbm(x * 0.06 + 2, z * 0.06) * 0.9 + 0.35, 0, 1) * 0.7);
    c.lerp(worn, (1 - SS(Math.hypot(x, z + 6), 8, 24)) * 0.6); c.lerp(rockC, SS(sl, 0.6, 1.4));
  }, 0x1c2232);
  const lam = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const inArena = (x, z, m = 0) => x > ARENA.x0 - m && x < ARENA.x1 + m && z > ARENA.z0 - m && z < ARENA.z1 + m;
  // rocks and terebinths
  const rockG = vcol(new THREE.DodecahedronGeometry(1, 0), 0x7d7670);
  scatter(rockG, lam, 120, () => { const x = (rng() - 0.5) * 220, z = (rng() - 0.5) * 180; const inA = inArena(x, z, 6); const s = inA ? 0.1 + rng() * 0.2 : 0.5 + rng() * 2.2; return { x, y: hgt(x, z) + s * 0.2, z, s, sy: 0.55 + rng() * 0.4, ry: rng() * 6, rx: rng() }; }, true);
  addBoulders([[-21, 12, 1.1], [21, 11, 0.9], [-22, -19, 1.0], [22, -18, 1.1]], 0x7d7670);
  const trunk = vcol(new THREE.CylinderGeometry(0.12, 0.22, 1.9, 5).translate(0, 0.95, 0), 0x3a2a1c);
  const can = vcol(new THREE.IcosahedronGeometry(1.3, 0).scale(1.25, 0.72, 1.25).translate(0, 2.4, 0), 0x3a4a2a);
  scatter(mergeGeometries([trunk, can].map(NI)), lam, 36, () => { const x = (rng() - 0.5) * 200, z = (rng() - 0.5) * 170; if (inArena(x, z, 5)) return null; return { x, y: hgt(x, z) - 0.1, z, s: 0.9 + rng() * 0.8, ry: rng() * 6 }; }, true);
  // the tents of the eastern host (woven wool: dark goat-hair, dyed madder red, ochre and indigo)
  const pal = [[0x2a2420, 0x6a2a22], [0x2c2622, 0x8a6a3a], [0x241f1c, 0x2e3a5a], [0x3a2e26, 0x7a3a2a]];
  const tents = [[-17, -12, 2.4, 2.8, 0], [16, -14, 2.6, 3.0, 1], [-20, 3, 2.1, 2.5, 2], [19.5, 2, 2.3, 2.7, 3], [-9, -19.5, 2.0, 2.4, 1], [10, -19, 2.2, 2.6, 0]];
  for (const [x, z, r, h, k] of tents) { const m = new THREE.Mesh(tentGeo(r, h, ...pal[k]), lam); m.position.set(x, hgt(x, z) - 0.05, z); m.rotation.y = x * 0.37; m.castShadow = true; m.receiveShadow = true; W.add(m); COL.push({ x, z, r: r * 0.92 }); }
  for (let k = 0; k < 4; k++) scatter(tentGeo(2.3, 2.7, ...pal[k], 7), lam, 9, () => { const a = rng() * Math.PI * 2, d = 32 + rng() * 34; const x = Math.cos(a) * d * 1.1, z = Math.sin(a) * d - 8; if (z > 10 && Math.abs(x) < 30) return null; return { x, y: hgt(x, z) - 0.1, z, s: 0.8 + rng() * 0.6, ry: rng() * 6 }; }, true);
  // the king's pavilion (Chedorlaomer, king of Elam), north of the fighting ground, with its braziers and banner
  { const x = 0, z = -31; const m = new THREE.Mesh(tentGeo(4.8, 5.6, 0x3a1a4a, 0xb08a3a, 10), lam); m.position.set(x, hgt(x, z) - 0.1, z); m.castShadow = true; W.add(m);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4, 5), MAT.wood); pole.position.set(x + 4, hgt(x + 4, z + 4) + 2, z + 4); W.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8).translate(0.7, 0, 0), new THREE.MeshLambertMaterial({ color: 0x5a1a3a, side: THREE.DoubleSide })); flag.position.set(x + 4.05, hgt(x + 4, z + 4) + 3.5, z + 4); W.add(flag);
    for (const sx of [-1, 1]) { const bx = x + sx * 3.6, bz = z + 5.2, by = hgt(bx, bz); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.12, 1.1, 8).translate(0, 0.55, 0), MAT.bronze); st.position.set(bx, by, bz); W.add(st); addFire(bx, by + 1.05, bz, 0.75); } }
  // campfires in stone rings, and torches on poles between the tents
  const ringG = vcol(new THREE.DodecahedronGeometry(0.2, 0), 0x6a6460);
  const fires = [[0, -4, 1.25], [-11, -7, 0.9], [11, -6, 0.95], [-4, -15, 0.8], [6, 5, 0.75]];
  for (const [x, z, s] of fires) { const y = hgt(x, z); scatter(ringG, lam, 9, (() => { let i = 0; return () => { const a = i++ / 9 * Math.PI * 2; return { x: x + Math.cos(a) * 0.62 * s, y: y + 0.05, z: z + Math.sin(a) * 0.62 * s, s: 0.9 + rng() * 0.5, ry: a, sy: 0.7 }; }; })()); addFire(x, y + 0.05, z, s); COL.push({ x, z, r: 0.7 * s });
    const logs = new THREE.Mesh(mergeGeometries([0, 1, 2].map(i => new THREE.CylinderGeometry(0.06, 0.07, 0.9 * s, 5).rotateZ(Math.PI / 2).rotateY(i * 1.05).translate(0, 0.08, 0).toNonIndexed())), new THREE.MeshLambertMaterial({ color: 0x2a1a10, emissive: 0x3a1004 })); logs.position.set(x, y, z); W.add(logs); }
  const torches = [[-6, -10], [6, -11], [-14, -1], [14, -2], [-3, -24], [3, -24], [-23, -9], [23, -8]];
  for (const [x, z] of torches) { const y = hgt(x, z); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 2.2, 5).translate(0, 1.1, 0), MAT.wood); p.position.set(x, y, z); W.add(p); addFire(x, y + 2.15, z, 0.42); COL.push({ x, z, r: 0.15 }); }
  // the spoil of Sodom and Gomorrah heaped by the pavilion: jars, sacks, chests
  const jarG = vcol(new THREE.LatheGeometry([[0, 0], [0.16, 0.02], [0.24, 0.2], [0.22, 0.42], [0.1, 0.55], [0.11, 0.66], [0, 0.66]].map(([a, b]) => new THREE.Vector2(a, b)), 9), 0x9a5a34);
  const sackG = vcol(new THREE.SphereGeometry(0.32, 8, 6).scale(1, 0.8, 0.9).translate(0, 0.25, 0), 0x8a7650);
  const chestG = vcol(new THREE.BoxGeometry(0.7, 0.42, 0.45).translate(0, 0.21, 0), 0x5a3a20);
  for (const [g, n] of [[jarG, 14], [sackG, 12], [chestG, 5]]) scatter(g, lam, n, () => { const sx = rng() < 0.5 ? -1 : 1; const x = sx * (4 + rng() * 4.5), z = -18.8 - rng() * 2.5; return { x, y: hgt(x, z), z, s: 0.85 + rng() * 0.4, ry: rng() * 6 }; }, true);
  // light: moonlight from the sun light; firelight from the central fire, the pavilion, and the torch carried with Abram
  DAN = { t: 0 };
  DAN.fireL = new THREE.PointLight(0xff9448, 90, 34, 2); DAN.fireL.position.set(0, hgt(0, -4) + 1.4, -4); W.add(DAN.fireL);
  if (!LOWQ) { DAN.kingL = new THREE.PointLight(0xff8a3a, 45, 26, 2); DAN.kingL.position.set(0, hgt(0, -24) + 1.6, -24); W.add(DAN.kingL); }
  DAN.torch = new THREE.PointLight(0xffa860, 26, 15, 2); W.add(DAN.torch);
  // captives' stakes (Lot and the people of Sodom)
  DAN.stakes = [[6.5, -15.5], [-15.5, -6], [15.5, -2.5]];
  for (const [x, z] of DAN.stakes) { const y = hgt(x, z); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.7, 6).translate(0, 0.85, 0), MAT.wood); p.position.set(x, y, z - 0.45); p.castShadow = true; W.add(p); }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // HOSTS OF THE FOUR EASTERN KINGS AT DAN (Genesis 14:1–12) — GoT Night Raid
  // "Abram…divided himself against them, he and his servants, by night"
  // 300 silhouette soldiers ring the camp; 5 burning supply wagons light the dark.
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  {
    // Soldier silhouette: tall eastern helmet, robed body, curved sword, tall shield
    const dHelm  = new THREE.CylinderGeometry(0.1, 0.12, 0.18, 7).translate(0, 1.82, 0);
    const dBody  = new THREE.CylinderGeometry(0.16, 0.13, 0.78, 7).translate(0, 1.28, 0);
    const dShld  = new THREE.BoxGeometry(0.08, 0.72, 0.42).translate(-0.26, 1.3, 0.1);
    const dSword = new THREE.CylinderGeometry(0.015, 0.02, 0.9, 4).rotateZ(0.3).translate(0.26, 1.55, 0.05);
    const dGeo   = mergeGeometries([dHelm.toNonIndexed(), dBody.toNonIndexed(), dShld.toNonIndexed(), dSword.toNonIndexed()]);
    // Dark silhouette — only the firelight touches them
    const dMat   = new THREE.MeshStandardMaterial({ color: 0x2a1e14, roughness: 0.9, metalness: 0.3 });

    const COUNT  = LOWQ ? 100 : 300;
    const dInst  = new THREE.InstancedMesh(dGeo, dMat, COUNT);
    dInst.castShadow = false; dInst.frustumCulled = false;
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3();
    let iIdx = 0;
    const placeD = (x, z, ry, s) => {
      if (iIdx >= COUNT) return;
      qt.setFromAxisAngle(new THREE.Vector3(0,1,0), ry); sc.setScalar(s);
      m4.compose(new THREE.Vector3(x, hgt(x,z) - 0.05, z), qt, sc);
      dInst.setMatrixAt(iIdx++, m4);
    };

    // North arc (behind the king's pavilion): z = -38 to -60
    for (let row = 0; row < 2; row++) {
      const r0 = 36 + row * 2.8, n = LOWQ ? 16 : 48;
      for (let i = 0; i < n; i++) { const t = (i/(n-1))-0.5; placeD(t*100, -(r0+Math.abs(t)*5+rng()*1.5-0.75), Math.PI, 0.9+rng()*0.2); }
    }
    // East arc: x = +34 to +58
    for (let row = 0; row < 2; row++) {
      const r0 = 32 + row * 2.8, n = LOWQ ? 12 : 36;
      for (let i = 0; i < n; i++) { const t = (i/(n-1))-0.5; placeD(r0+Math.abs(t)*5+rng()*1.5, t*80, -Math.PI*0.5, 0.9+rng()*0.2); }
    }
    // West arc: x = -34 to -58
    for (let row = 0; row < 2; row++) {
      const r0 = 32 + row * 2.8, n = LOWQ ? 12 : 36;
      for (let i = 0; i < n; i++) { const t = (i/(n-1))-0.5; placeD(-(r0+Math.abs(t)*5+rng()*1.5), t*80, Math.PI*0.5, 0.9+rng()*0.2); }
    }
    // South arc (behind Abram's start): z = +30 to +55
    for (let row = 0; row < 2; row++) {
      const r0 = 32 + row * 2.8, n = LOWQ ? 12 : 36;
      for (let i = 0; i < n; i++) { const t = (i/(n-1))-0.5; placeD(t*80, r0+Math.abs(t)*4+rng()*1.5, 0, 0.9+rng()*0.2); }
    }
    dInst.count = iIdx; dInst.instanceMatrix.needsUpdate = true; W.add(dInst);

    // ── Burning supply wagons of the eastern kings ──────────────────────────
    // Simple: two axles (box), four wheels (torus), a burning wooden bed
    const lam2 = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const wagonPositions = [[-18, -44], [14, -48], [0, -55], [-28, -38], [26, -36]];
    for (const [wx, wz] of wagonPositions) {
      const wy = hgt(wx, wz);
      // wagon bed (burning)
      const bed = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.22, 0.95), new THREE.MeshStandardMaterial({ color: 0x1a1008, emissive: 0x8a3010, roughness: 0.9 }));
      bed.position.set(wx, wy + 0.72, wz); bed.castShadow = true; W.add(bed);
      // wheels
      const whlM = new THREE.MeshStandardMaterial({ color: 0x3a2810, roughness: 0.9 });
      for (const [sx, sz] of [[-0.72, 0.5], [-0.72, -0.5], [0.72, 0.5], [0.72, -0.5]]) {
        const wh = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 5, 10).rotateY(Math.PI/2), whlM);
        wh.position.set(wx + sx, wy + 0.4, wz + sz); W.add(wh);
      }
      // fire on wagon
      addFire(wx, wy + 0.84, wz, 0.9 + Math.random() * 0.4);
      // smoke column
      for (let p = 0; p < 3; p++) puff && puff(new THREE.Vector3(wx + (Math.random()-0.5), wy + 1.4 + p * 0.5, wz + (Math.random()-0.5)), 1.4, 2.0, new THREE.Vector3(0.1, 1.2, 0), 0x1a1612);
    }

    // ── Eastern-host camp lights: amber glow rings around the perimeter ──────
    if (!LOWQ) {
      for (const [lx, lz] of [[-24, -48], [22, -50], [-38, -20], [38, -16], [0, -58]]) {
        const pl = new THREE.PointLight(0xff8030, 20, 32, 2); pl.position.set(lx, hgt(lx, lz) + 1.5, lz); W.add(pl);
      }
    }

    DAN.gotArmy = dInst;
  }
}
function updateDan(dt) {
  const D = DAN; if (!D) return; D.t += dt; const t = D.t;
  D.fireL.intensity = 90 + Math.sin(t * 11) * 12 + Math.sin(t * 23.7) * 8;
  if (D.kingL) D.kingL.intensity = 45 + Math.sin(t * 9.3 + 1) * 7;
  if (P) { D.torch.position.set(P.pos.x + Math.sin(P.yaw + 1.2) * 0.9, P.pos.y + 2.5, P.pos.z + Math.cos(P.yaw + 1.2) * 0.9); D.torch.intensity = 26 + Math.sin(t * 13) * 3 + Math.sin(t * 29) * 2; }
}
const ENV = {
  adullam: { fog: 0x140c06, near: 6, far: 55, hemi: [0xffb060, 0x1a0e06, 0.95], sun: [0xffc880, 2.0], dir: [0.1, 0.85, -0.3], zen: [0.06, 0.08, 0.14], hor: [0.35, 0.24, 0.16], low: [0.18, 0.12, 0.08], sunC: [1.0, 0.5, 0.2], exp: 1.15, dust: 0xff9040, warm: 1, stars: 0, cloud: 0.1 },
  elah: { fog: 0xc7ab8a, near: 34, far: 235, hemi: [0xf2e4cc, 0x4a3826, 0.92], sun: [0xffe3c0, 3.95], dir: [-0.58, 0.34, -0.74], zen: [0.22, 0.38, 0.64], hor: [0.96, 0.76, 0.54], low: [0.80, 0.62, 0.44], sunC: [1.0, 0.72, 0.42], exp: 1.09, dust: 0xf2e2c4, warm: 1, cloud: 0.8 },
  lehi: { fog: 0xa88078, near: 50, far: 250, hemi: [0xb4b0dc, 0x6a4a30, 1.25], sun: [0xffae74, 3.4], dir: [0.62, 0.24, -0.75], zen: [0.16, 0.2, 0.42], hor: [1.0, 0.56, 0.36], low: [0.52, 0.38, 0.4], sunC: [1.0, 0.45, 0.2], exp: 1.22, dust: 0xffb070 },
  dan: { fog: 0x111a2e, near: 16, far: 125, hemi: [0x6a80bc, 0x2a1e16, 0.55], sun: [0xb4c6f0, 1.25], dir: [0.3, 0.42, -0.86], zen: [0.012, 0.02, 0.055], hor: [0.07, 0.1, 0.19], low: [0.035, 0.035, 0.05], sunC: [0.22, 0.28, 0.45], exp: 1.08, dust: 0xffa060, warm: 0, stars: 1.4 },
  moreh: { fog: 0x06090f, near: 14, far: 120, hemi: [0x405a84, 0x160e0a, 0.45], sun: [0x9ab0dc, 1.1], dir: [0.25, 0.5, -0.82], zen: [0.008, 0.014, 0.038], hor: [0.04, 0.06, 0.12], low: [0.02, 0.02, 0.03], sunC: [0.18, 0.22, 0.38], exp: 1.15, dust: 0xff9030, warm: 0, stars: 2.6, cloud: 0.15 },
  wild: { fog: 0xcf9c70, near: 34, far: 185, hemi: [0xffd8a8, 0x5a3a22, 0.82], sun: [0xffb070, 3.3], dir: [-0.6, 0.27, 0.75], zen: [0.3, 0.4, 0.64], hor: [1.0, 0.68, 0.44], low: [0.84, 0.6, 0.44], sunC: [1.0, 0.56, 0.25], exp: 1.07, dust: 0xffc890 },
  moab: { fog: 0xb8b4bc, near: 40, far: 210, hemi: [0xdfe6f6, 0x5a4a3a, 0.95], sun: [0xffe0bc, 2.7], dir: [-0.5, 0.34, -0.78], zen: [0.32, 0.42, 0.6], hor: [0.86, 0.8, 0.78], low: [0.68, 0.64, 0.62], sunC: [1.0, 0.78, 0.55], exp: 1.05, dust: 0xffffff },
  pit: { fog: 0xc6ccd8, near: 18, far: 110, hemi: [0xe2eaff, 0x5a5450, 1.15], sun: [0xe8eeff, 1.7], dir: [0.35, 0.72, -0.5], zen: [0.5, 0.55, 0.65], hor: [0.8, 0.83, 0.88], low: [0.68, 0.7, 0.74], sunC: [0.9, 0.9, 0.95], exp: 1.0, dust: 0xffffff },
  beth: { fog: 0xd8b88a, near: 44, far: 230, hemi: [0xffe8c0, 0x5a4428, 0.95], sun: [0xffcf8a, 3.3], dir: [0.5, 0.36, 0.78], zen: [0.24, 0.42, 0.7], hor: [0.96, 0.8, 0.58], low: [0.82, 0.7, 0.52], sunC: [1.0, 0.7, 0.36], exp: 1.05, dust: 0xffe2a8 },
  kishon: { fog: 0x8898a8, near: 28, far: 160, hemi: [0xb4c0d0, 0x2a3028, 0.85], sun: [0xb0c4dc, 1.1], dir: [-0.3, 0.6, 0.75], zen: [0.14, 0.18, 0.28], hor: [0.4, 0.46, 0.52], low: [0.26, 0.28, 0.32], sunC: [0.5, 0.58, 0.68], exp: 1.0, dust: 0xb8ccdd }, // GoT storm Kishon
  storm: { fog: 0x5e666e, near: 22, far: 140, hemi: [0xb4c0d4, 0x3a3a34, 1.0], sun: [0xc8d4e8, 1.2], dir: [-0.4, 0.6, 0.7], zen: [0.18, 0.21, 0.26], hor: [0.4, 0.43, 0.48], low: [0.3, 0.32, 0.35], sunC: [0.5, 0.55, 0.6], exp: 1.0, dust: 0xc8d8ff },
  temple: { fog: 0x4a3226, near: 22, far: 90, hemi: [0xffd2a0, 0x3a2618, 1.05], sun: [0xffb070, 2.6], dir: [0.3, 0.42, 0.86], zen: [0.15, 0.17, 0.36], hor: [1.0, 0.5, 0.3], low: [0.5, 0.3, 0.26], sunC: [1.0, 0.42, 0.18], exp: 1.12, dust: 0xffc890 },
  jericho: { fog: 0xd89e68, near: 36, far: 210, hemi: [0xffe4b8, 0x58341e, 1.05], sun: [0xffc66e, 3.8], dir: [-0.4, 0.45, -0.8], zen: [0.22, 0.38, 0.65], hor: [0.98, 0.72, 0.44], low: [0.82, 0.60, 0.40], sunC: [1.0, 0.65, 0.25], exp: 1.12, dust: 0xffd290 },
};
// colour grade per world: shadow tint, highlight tint, saturation, contrast, vignette
const GRADE = {
  adullam: { sh: [0.92, 0.96, 1.12], hi: [1.14, 1.02, 0.84], sat: 1.15, con: 1.12, vig: 0.45 },
  def: { sh: [0.95, 0.99, 1.06], hi: [1.06, 1.0, 0.92], sat: 1.1, con: 1.08, vig: 0.34 },
  dan: { sh: [0.82, 0.90, 1.18], hi: [1.05, 0.96, 0.82], sat: 0.95, con: 1.18, vig: 0.52 }, // Deep midnight GoT Dan
  moreh: { sh: [0.78, 0.86, 1.22], hi: [1.18, 0.95, 0.75], sat: 1.15, con: 1.26, vig: 0.54 }, // Torchlight Nocturne Moreh
  pit: { sh: [0.88, 0.94, 1.14], hi: [0.98, 0.98, 1.06], sat: 0.88, con: 1.16, vig: 0.52 }, // Frozen GoT Pit
  moab: { sh: [0.94, 0.98, 1.08], hi: [1.03, 1.0, 0.96], sat: 1.02, con: 1.07, vig: 0.32 },
  storm: { sh: [0.92, 0.98, 1.08], hi: [1.0, 1.0, 1.0], sat: 0.92, con: 1.12, vig: 0.42 },
  temple: { sh: [0.92, 0.95, 1.06], hi: [1.1, 0.98, 0.86], sat: 1.08, con: 1.1, vig: 0.42 },
  jericho: { sh: [0.84, 0.92, 1.12], hi: [1.22, 1.04, 0.78], sat: 1.24, con: 1.20, vig: 0.45 }, // Crimson GoT Jericho
  elah:    { sh: [0.92, 0.97, 1.08], hi: [1.08, 1.02, 0.94],  sat: 1.08, con: 1.10, vig: 0.36 }, // neutral cinematic Valley grade: skin/cloth keep their own colour
  lehi:    { sh: [0.86, 0.91, 1.08], hi: [1.18, 1.00, 0.76],  sat: 1.22, con: 1.18, vig: 0.42 }, // Scorched GoT Lehi
  wild:    { sh: [0.93, 0.98, 1.06], hi: [1.07, 1.0, 0.91],  sat: 1.10, con: 1.09, vig: 0.32 },
  beth:    { sh: [0.86, 0.92, 1.10], hi: [1.16, 1.02, 0.82], sat: 1.20, con: 1.18, vig: 0.42 }, // Golden Wheat GoT Pas-dammim
  kishon:  { sh: [0.84, 0.90, 1.08], hi: [0.96, 0.98, 1.08],  sat: 0.88, con: 1.22, vig: 0.48 }, // Stormy GoT Kishon
};
function setGrade(name) { _gradeName = name; if (!gradePass) return; const g = GRADE[name] || GRADE.def, u = gradePass.uniforms; u.uShadow.value.set(...g.sh); u.uHigh.value.set(...g.hi); u.uSat.value = g.sat; u.uCon.value = g.con; u.uVig.value = g.vig; }
function setEnv(name) {
  const E = ENV[name]; setGrade(name);
  scene.fog.color.set(E.fog); scene.fog.near = E.near; scene.fog.far = E.far; FOG.set(E.fog);
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2]; sun.color.set(E.sun[0]); sun.intensity = E.sun[1];
  SUN_DIR.set(...E.dir).normalize(); const u = skyMat.uniforms; u.uZen.value.set(...E.zen); u.uHor.value.set(...E.hor); u.uLow.value.set(...E.low); u.uSunC.value.set(...E.sunC); u.uWarm.value = E.warm ?? 1; u.uStars.value = E.stars ?? 0; u.uCloud.value = E.cloud ?? (name === 'dan' || name === 'pit' ? 0.35 : name === 'storm' ? 1.6 : name === 'temple' ? 0.6 : 1);
  RIM.value.set(E.rim || (E.warm === 0 ? 0x3a4a78 : E.sun[0])).multiplyScalar(E.rim ? 1 : E.warm === 0 ? 1 : 0.3);
  renderer.toneMappingExposure = E.exp; if (dust) dust.material.color.set(E.dust);
  setEmbers(name === 'carmel' || name === 'belly' || name === 'temple' || name === 'lehi');
  makeEnv();
}
function buildWorld(name, force = false) {
  if (WORLD === name && !force) return;
  clearBiomeOverlay();
  scene.remove(W); const sharedTex = new Set([DETAIL, FIRETEX, SCALE_TEX, _BM && _BM.map].filter(Boolean));
  W.traverse(o => { if (o.isInstancedMesh && o.dispose) o.dispose(); if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { for (const k of ['map','normalMap','roughnessMap','metalnessMap','emissiveMap','alphaMap','aoMap','bumpMap']) if (m[k] && m[k].isTexture && !sharedTex.has(m[k])) m[k].dispose(); m.dispose(); }); } });
  W = new THREE.Group(); scene.add(W); COL.length = 0; FIRES.length = 0; ADULLAM = null; {const hp=$('hub-prompt'); if(hp && name!=='adullam'){hp.classList.add('hidden');hp.onclick=null;}} SNOW = null; KISHON = null; TEMPLE = null; DAN = null; WILD = null; JERICHO = null; MOREH = null; DEN = null; CARMEL = null; BELLY = null; HEZEKIAH = null; LEHI_HORDE = null; WORLD = name; musicMode(name);
  Object.assign(ARENA, ARENA_BY[name]); HGT = name === 'elah' ? hgtElah : name === 'lehi' ? hgtLehi : name === 'dan' ? hgtDan : name === 'wild' ? hgtWild : name === 'moab' ? hgtMoab : name === 'pit' ? hgtPit : name === 'kishon' ? hgtKishon : name === 'beth' ? hgtBeth : name === 'moreh' ? hgtMoreh : name === 'jericho' ? hgtJericho : name === 'den' ? hgtDen : name === 'carmel' ? hgtCarmel : name === 'belly' ? hgtBelly : name === 'adullam' ? hgtAdullam : name === 'jerusalem' ? hgtJerusalem : () => 0;
  RS = name === 'elah' ? 1234567 : name === 'lehi' ? 7654321 : name === 'dan' ? 3141592 : name === 'wild' ? 2718281 : 424242;
  setEnv(name);
  if (name === 'adullam') buildAdullam(); else if (name === 'elah') { buildTerrain(); buildProps(); } else if (name === 'lehi') buildLehi(); else if (name === 'dan') buildDan(); else if (name === 'wild') buildWild(); else if (name === 'moab') buildMoab(); else if (name === 'pit') buildPit(); else if (name === 'kishon') buildKishon(); else if (name === 'beth') buildBeth(); else if (name === 'jericho') buildJericho(); else if (name === 'moreh') buildMoreh(); else if (name === 'den') buildDen(); else if (name === 'carmel') buildCarmel(); else if (name === 'belly') buildBelly(); else if (name === 'jerusalem') buildJerusalem(); else buildTemple();
  LOG('world', { name });
}
const coverTop = c => c.top !== undefined ? c.top : hgt(c.x, c.z) + Math.min(2.6, Math.max(0, (c.r - 0.25) * 2.2));
const projectileCoverT = (a, b) => earliestCoverT(a, b, COL, coverTop);
const hasLineOfSight = (a, b) => projectileCoverT(a, b) === null;
const meleeBlocked=(a,b)=>{const t=earliestCoverT({x:a.pos.x,y:a.pos.y+1.25,z:a.pos.z},{x:b.pos.x,y:b.pos.y+1.25,z:b.pos.z},COL,coverTop);return t!==null&&t>0.08&&t<0.92;};
function collide(p, r) { let hit = false; for (const c of COL) { const dx = p.x - c.x, dz = p.z - c.z, R = r + c.r, d2 = dx * dx + dz * dz; if (d2 < R * R) { const d = Math.sqrt(d2) || 0.001; p.x = c.x + dx / d * R; p.z = c.z + dz / d * R; hit = true; } } return hit; }
function updateWorld(dt) {
  const t = now();
  if(heroFill){const on=P&&P.obj.visible&&G.phase==='play';heroFill.intensity=on?(LOWQ?1.1:2.2):0;if(on){const fx=camera.position.x-P.pos.x,fz=camera.position.z-P.pos.z,fl=Math.hypot(fx,fz)||1;heroFill.position.set(P.pos.x+fx/fl*2.3-Math.cos(P.yaw)*.55,P.pos.y+2.05,P.pos.z+fz/fl*2.3+Math.sin(P.yaw)*.55);} if(typeof BOOK2_OVERLAY!=='undefined'&&BOOK2_OVERLAY&&BOOK2_OVERLAY.parent===W&&BOOK2_OVERLAY.userData.update)BOOK2_OVERLAY.userData.update(BOOK2_OVERLAY,now(),dt,reducedMotion());}
  updateFires(t);
  { G.terrainSlow = (G.isEndless && G.waveModifier === 'Dust storm') ? 0.85 : 1;
    const hz = (typeof BOOK2_OVERLAY !== 'undefined' && BOOK2_OVERLAY && BOOK2_OVERLAY.parent===W && BOOK2_OVERLAY.userData.hazardZones) || [];
    let inHeat=false;
    if (G.phase === 'play' && P && P.state !== 'dead') for (const z of hz) {
      const inside=z.hw!==undefined ? (Math.abs(P.pos.x-z.x)<=z.hw&&Math.abs(P.pos.z-z.z)<=z.hl) : Math.hypot(P.pos.x-z.x,P.pos.z-z.z)<z.r;
      if (inside) {
        if (z.type === 'water') G.terrainSlow = 0.62;
        if (z.type === 'glory') { G.spirit=Math.min(100,(G.spirit||0)+dt*4); if(!G._gloryTold){G._gloryTold=true;toastText(I18N?i18n(SETTINGS.lang||'en','hazard.glory'):'Glory channel: Spirit rises while you stand in the light.',2600);} }
        if (z.type === 'heat') { inHeat=true; G._heatT = (G._heatT || 0) + dt; if (!G._heatTold) { G._heatTold = true; toastText(I18N?i18n(SETTINGS.lang||'en','hazard.heat'):'Furnace heat! Move out of the glowing channel.',2600); soundCaption('caption.incomingAttack'); }
          if (G._heatT > 1) { G._heatT = 0; damagePlayer(3, P.pos.clone().add(new THREE.Vector3(0, 0, 1)), { environment: true }); } }
      }
    }
    if(!inHeat){G._heatT=Math.max(0,(G._heatT||0)-dt*2);if(G._heatT===0)G._heatTold=false;}
  }
  if (LEHI_HORDE) updateLehi(dt);
  if (ADULLAM) updateAdullam(dt);
  // Pillar 3: Dynamic Skirmish & Vanguard Patrol AI
  if (!G.isEndless && WORLD === 'elah' && LEVEL === 1 && G.phase === 'play' && G.stage !== 'escape' && !G.boss && G.wave >= 1 && G.wave <= 3 && (G._skirmishCount || 0) < 2) {
    if (!window._skirmishT) window._skirmishT = 0;
    window._skirmishT += dt;
    // Every 8-12 seconds, check if active enemies are low; dispatch a skirmish flanking scout
    if (window._skirmishT > 10) {
      window._skirmishT = 0;
      const aliveEnemies = G.enemies.filter(e => e.alive);
      if (aliveEnemies.length > 0 && aliveEnemies.length <= 2 && P) {
        // Flank from left or right ridge
        const side = Math.random() < 0.5 ? -1 : 1;
        const scout = spawnEnemy('phil', side * (ARENA.x1 - 3), ARENA.z0 + 2, 0.4);
        G._skirmishCount = (G._skirmishCount || 0) + 1; // capped: cannot delay/farm a wave forever
        if (scout) {
          scout.speed *= 1.15;
          dmgText(scout.pos.clone().setY(scout.pos.y + 2), 'VANGUARD PATROL', 'crit');
          SFX.horn && SFX.horn();
        }
      }
    }
  }
  if (DAN) updateDan(dt);
  if (SNOW) updateSnow(dt);
  if (KISHON && KISHON.rain && KISHON.rain.visible) updatePrecip(KISHON.rain, dt);
  if (KISHON && KISHON.lightning) {
    KISHON.lightningT -= dt;
    if (KISHON.lightningT <= 0) {
      // Flash: 3-beat lightning bolt
      KISHON.lightning.intensity = SETTINGS.flashReduction ? 12 : 180 + Math.random() * 80;
      if (!SETTINGS.flashReduction) bloomPulse(2.0, 0.12);
      KISHON.lightningT = 2.5 + Math.random() * 5;
      setTimeout(() => { if (KISHON && KISHON.lightning) KISHON.lightning.intensity = 0; }, 80);
      setTimeout(() => {
        if (KISHON && KISHON.lightning) {
          KISHON.lightning.intensity = SETTINGS.flashReduction ? 8 : 120;
          setTimeout(() => { if (KISHON && KISHON.lightning) KISHON.lightning.intensity = 0; }, 55);
        }
      }, 200);
    }
  }
  if (MOREH) updateMoreh(dt);
  if (DEN) updateDen(dt);
  if (CARMEL) updateCarmel(dt);
  if (BELLY) updateBelly(dt);
  if (HEZEKIAH) updateJerusalem(dt);
  if (JERICHO) updateJericho(dt);
  if (WILD) { WILD.t += dt; WILD.light.intensity = 30 + Math.sin(t * 11) * 4 + Math.sin(t * 23) * 3; WILD.beam.material.opacity = 0.13 + 0.05 * Math.sin(t * 1.7); }
  const T = TEMPLE; if (!T) return; T.t += dt;
  if (T.light) T.light.intensity = 26 + Math.sin(t * 9) * 3 + Math.sin(t * 17) * 2;
  if (T.ring) { T.ring.visible = !!(G.fin && !G.fin.collapsing && P && P.state !== 'push'); T.ring.material.opacity = 0.35 + 0.3 * Math.sin(t * 5); }
  const prog = G.fin ? G.fin.prog : 0;
  if (!T.collapse) {
    // cheering crowd (bob); pillars strain and lean as the push grows
    const m4 = _m4; for (let i = 0; i < T.crowdN; i++) { const b = T.crowdBase[i]; const j = Math.max(0, Math.sin(t * (5 + prog * 6) + b[3])) * (0.12 + prog * 0.1); m4.makeTranslation(b[0], b[1] + j, b[2]); T.crowd.setMatrixAt(i, m4); }
    T.crowd.instanceMatrix.needsUpdate = true;
    const strain = P && P.state === 'push' ? prog : prog * 0.4;
    for (const p of T.pillars) { p.crack.material.opacity += ((G.fin ? G.fin.cracks / 3 : 0) * 0.95 - p.crack.material.opacity) * Math.min(1, dt * 3); p.g.rotation.z = p.sx * -prog * 0.07 + (Math.random() - 0.5) * strain * 0.012; p.drums.forEach((d, i) => { d.position.x = (i % 2 ? 1 : -1) * prog * 0.04 * p.sx; }); }
    return;
  }
  // collapse: the pillars snap, the lintel breaks, the roof and the people on it come down, the colonnades topple, dust fills the hall
  const C = T.collapse; C.t += dt; const H = 6.6;
  for (const p of T.pillars) {
    if (C.t < 0.28) { p.g.rotation.z = THREE.MathUtils.lerp(p.g.rotation.z, -p.sx * 0.22, Math.min(1, dt * 6)); p.crack.material.opacity = 1; }
    else if (!p.snapped) { p.snapped = true; p.crack.visible = false; const wp = new THREE.Vector3(p.sx * 1.4, 3.2, -2.5); debris(wp, 26, 0.8, 5, 0.8); for (let i = 0; i < 4; i++) puff(wp.clone().setY(1.5 + i * 1.3), 2.6, 2.2); flashAt(wp, 3.5, 0.25, 0xffe2b0); }
    p.drums.forEach((d, i) => {
      if (C.t < 0.28 || i === 0) { if (i === 0 && C.t > 0.28) d.rotation.z = THREE.MathUtils.lerp(d.rotation.z, p.sx * 0.15, dt * 3); return; }
      const u = d.userData; if (!u.v) { u.v = new THREE.Vector3(p.sx * (1.6 + Math.random() * 2.4 + i * 0.4), 1 + Math.random() * 2, (Math.random() - 0.35) * 3); u.w = new THREE.Vector3((Math.random() - 0.5) * 5, 0, p.sx * -(2 + Math.random() * 3)); u.hits = 0; }
      if (u.rest) return; u.v.y -= 18 * dt; d.position.addScaledVector(u.v, dt); d.rotation.x += u.w.x * dt; d.rotation.z += u.w.z * dt;
      const gy = 0.34; if (d.position.y < gy) { d.position.y = gy; u.hits++; if (u.hits === 1) { const wp = d.getWorldPosition(new THREE.Vector3()); dustRing(wp, 6, 3, 2.4); debris(wp, 8, 0.6, 3, 0.6); SFX.thud(); shake(1.0); } u.v.set(u.v.x * 0.4, Math.abs(u.v.y) * 0.25, u.v.z * 0.4); u.w.multiplyScalar(0.4); if (u.hits > 3) u.rest = true; }
    });
  }
  for (const f of T.falling) {
    if (f.done || C.t < f.delay) continue;
    if (!f.started) { f.started = true; debris(f.m.position.clone().setY(f.m.position.y - 0.3), 8, 3, 0.5, 0.8); }
    f.v.y -= 18 * dt; f.m.position.addScaledVector(f.v, dt); f.m.rotation.x += f.w.x * dt; f.m.rotation.z += f.w.z * dt;
    if (f.m.position.y < 0.5) { f.m.position.y = 0.5; if (!f.hit) { f.hit = true; f.v.set(f.v.x * 0.3, Math.abs(f.v.y) * 0.12, f.v.z * 0.3); f.w.multiplyScalar(0.25); shake(1.3); dustRing(f.m.position, LOWQ ? 5 : 8, 5, 4.6); debris(f.m.position, 14, 3, 6, 1); if (C.t - (C.lastSlam || -9) > 0.14) { C.lastSlam = C.t; SFX.slam(); } } else { f.done = true; f.m.rotation.x *= 0.5; f.m.rotation.z *= 0.5; } }
  }
  // the colonnades topple inward
  if (T.cols) { const m4 = _m4; let k = 0; for (const c of T.colBase) { const a = C.t > c.delay ? Math.min(1.42, (C.t - c.delay) ** 2 * 1.3) : 0; _e.set(c.dir * a * 0.3, 0, c.sx * a); _q.setFromEuler(_e); _s.setScalar(1); m4.compose(tmpV.set(c.x, 0, c.z), _q, _s); T.cols.setMatrixAt(k++, m4); if (a >= 1.42 && !c.down) { c.down = true; const tp = new THREE.Vector3(c.x - c.sx * 5, 0.5, c.z); dustRing(tp, 5, 3, 3); debris(tp, 6, 2, 3, 0.8); } } T.cols.instanceMatrix.needsUpdate = true; }
  if (T.statue) { T.statue.rotation.x = Math.min(Math.PI / 2.1, Math.max(0, C.t - 0.9) ** 2 * 0.8); if (T.statue.rotation.x > 1.4 && !C.idol) { C.idol = true; dustRing(new THREE.Vector3(0, 0.5, -10), 10, 4, 4); SFX.thud(); shake(1.2); } }
  // the people on the roof fall with it (Judges 16:30); they tumble and lie still under the dust
  { const m4 = _m4; for (let i = 0; i < T.crowdN; i++) { const b = T.crowdBase[i], c = b[4];
      if (!c.f) {
        if (c.delay === undefined) { if (i < 60) c.delay = (Math.abs(b[0]) < 3.15 ? 0.32 : 0.56) + Math.random() * 0.1; else { const sx = Math.sign(b[0]); const sf = T.sideFall.find(q => q.sx === sx && b[2] >= q.z0 && b[2] < q.z1); c.delay = (sf ? sf.delay : 1.4) + Math.random() * 0.1; } }
        if (C.t > c.delay) { c.f = true; const sx = Math.sign(b[0]); if (i < 60) c.v.set((Math.random() - 0.5) * 2 + sx * 0.6, 1 + Math.random() * 2, 1.2 + Math.random() * 2.5); else c.v.set(-sx * (1.2 + Math.random() * 2.2), 0.8 + Math.random() * 1.5, (Math.random() - 0.5) * 1.5); c.w.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 9); }
        else { const j = Math.max(0, Math.sin(T.t * 14 + b[3])) * 0.08; m4.makeTranslation(b[0], b[1] + j, b[2]); T.crowd.setMatrixAt(i, m4); continue; }
      }
      if (!c.land) { c.v.y -= 16 * dt; c.p.addScaledVector(c.v, dt); c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt; if (c.p.y < 0.16) { c.p.y = 0.16; c.land = true; c.lx = Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2; } }
      else { c.r.x += (c.lx - c.r.x) * Math.min(1, dt * 8); c.r.z *= 1 - Math.min(1, dt * 8); }
      _q.setFromEuler(c.r); _s.setScalar(1); m4.compose(c.p, _q, _s); T.crowd.setMatrixAt(i, m4);
    } T.crowd.instanceMatrix.needsUpdate = true; }
  // debris chunks
  if (T.deb) { const m4 = _m4; let any = false; for (let i = 0; i < T.debs.length; i++) { const d = T.debs[i]; if (d.life <= 0) continue; any = true; d.life -= dt;
      const r = d.s * 0.5; if (!d.rest) { d.v.y -= 18 * dt; d.p.addScaledVector(d.v, dt); d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; if (d.p.y < r) { d.p.y = r; d.v.set(d.v.x * 0.45, Math.abs(d.v.y) * 0.3, d.v.z * 0.45); d.w.multiplyScalar(0.5); if (Math.abs(d.v.y) < 0.4) d.rest = true; } }
      _e.set(d.r.x, d.r.y, 0); _q.setFromEuler(_e); _s.setScalar(d.life > 0 ? d.s : 0); m4.compose(d.p, _q, _s); T.deb.setMatrixAt(i, m4); }
    if (any) T.deb.instanceMatrix.needsUpdate = true; }
  // stones raining from the ceiling, dust rolling, light flooding in, fog thickening
  C.rainT = (C.rainT || 0) - dt; if (C.t > 0.3 && C.t < 3.6 && C.rainT <= 0) { C.rainT = LOWQ ? 0.08 : 0.04; const dp = T.debs[T.debI = (T.debI + 1) % T.debs.length]; dp.life = 6; dp.rest = false; dp.p.set((Math.random() - 0.5) * 18, H + 0.4, -1 - Math.random() * 14); dp.v.set((Math.random() - 0.5), -2, (Math.random() - 0.5)); dp.s = 0.1 + Math.random() * 0.35; dp.w.set(Math.random() * 8, Math.random() * 8, 0); }
  C.puffT -= dt; if (C.puffT <= 0 && C.t < 7) { C.puffT = LOWQ ? 0.14 : 0.075; const lowd = C.t > 1.2; puff(new THREE.Vector3((Math.random() - 0.5) * 20, lowd ? 0.5 + Math.random() * 2.5 : 1 + Math.random() * 6, -1 - Math.random() * 13 + (lowd ? Math.min(8, (C.t - 1.2) * 3) : 0)), (lowd ? 5 + C.t * 1.4 : 3.5) + Math.random() * 4, 3.2, new THREE.Vector3((Math.random() - 0.5) * 1.5, 0.3, 0.6 + Math.random() * 1.6), DUSTC[(Math.random() * 3) | 0]); }
  if (T.light) T.light.intensity = C.t < 2 ? 18 + Math.random() * 30 : Math.max(4, 30 - C.t * 4);
  const k = THREE.MathUtils.smoothstep(C.t, 0.8, 3.2); hemi.intensity = THREE.MathUtils.lerp(ENV.temple.hemi[2], 1.9, k); sun.intensity = THREE.MathUtils.lerp(ENV.temple.sun[1], 4.2, k);
  const fk = THREE.MathUtils.smoothstep(C.t, 0.8, 3.6); scene.fog.near = THREE.MathUtils.lerp(ENV.temple.near, 1.5, fk); scene.fog.far = THREE.MathUtils.lerp(ENV.temple.far, 24, fk); scene.fog.color.lerpColors(_fogA.set(ENV.temple.fog), _fogB.set(0xb39c7c), fk);
}
const _fogA = new THREE.Color(), _fogB = new THREE.Color();
// big soft dust puffs (collapse, Spirit shockwave)
const PUFFS = [];
function buildPuffs() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.5, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 26; i++) { const r = 3 + Math.random() * 7, a = Math.random() * 6.28, d = 12 + Math.random() * 18; const gg = x.createRadialGradient(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, 0, 32 + Math.cos(a) * d, 32 + Math.sin(a) * d, r); gg.addColorStop(0, 'rgba(0,0,0,.5)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gg; x.fillRect(0, 0, 64, 64); } x.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(c);
  for (let i = 0; i < (LOWQ ? 45 : 80); i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, color: 0xcdb898, opacity: 0 })); s.visible = false; scene.add(s); PUFFS.push({ s, life: 0, max: 1, size: 1, v: new THREE.Vector3() }); }
}
let puffI = 0;
function puff(p, size = 2, life = 1.2, v, col = 0xcdb898) { const q = PUFFS[puffI = (puffI + 1) % PUFFS.length]; q.s.material.color.set(col); q.s.position.copy(p); q.size = size; q.life = q.max = life; q.v.copy(v || new THREE.Vector3((Math.random() - 0.5), 0.6, (Math.random() - 0.5))); q.s.visible = true; q.s.material.rotation = Math.random() * 6; }
function updatePuffs(dt) { for (const q of PUFFS) { if (q.life <= 0) continue; q.life -= dt; const k = q.life / q.max; q.s.position.addScaledVector(q.v, dt); q.s.scale.setScalar(q.size * (1.6 - k * 0.8)); q.s.material.opacity = Math.min(1, k * 1.5) * 0.75; if (q.life <= 0) q.s.visible = false; } }

// ------------------------------------------------------------------ painted character material
// rim light shared by every character: picked from the world's sun (warm by day, moonlight at night)
const RIM = { value: new THREE.Color(0.32, 0.24, 0.16) };
const PAINT = `
vec3 p = vBind; float ax = abs(p.x); float isMetal = 0.0; float clothK = 0.0;
float nz = fract(sin(dot(floor(p*140.0), vec3(12.9898,78.233,37.719)))*43758.5453);
vec3 skinC = diffuseColor.rgb * uSkin; vec3 col = skinC;
bool arm = ax > 0.185 && p.y > 1.2 && p.y < 1.56;
if (arm) {
  if (ax < uSleeve) col = uTunic;
  if (uArmor > 0.5 && ax > 0.56 && ax < 0.72) { col = uMetal; isMetal = 1.0; }
} else {
  if (p.y > 0.86 && p.y < uNeck && !(p.y > 1.47 && ax < 0.075 && p.z > -0.02) && !(p.y > 1.5 && ax < 0.085)) col = uTunic;
  if (p.y > uSkirt && p.y <= 0.86) col = uTunic;
  if (p.y > 0.86 && p.y < 0.94) col = uTrim;
  if (uArmor > 0.5 && p.y > 0.95 && p.y < 1.47) { float row = floor(p.y*17.0); float sx = fract(p.x*12.0 + row*0.5); float sy = fract(p.y*17.0); float s = smoothstep(0.0,0.4,sy)*(1.0-0.45*abs(sx-0.5)); float seam = smoothstep(0.06,0.0,sy); col = uMetal*(0.80+0.30*s-0.16*seam); isMetal = 1.0; }
  if (uGreaves > 0.5 && p.y > 0.12 && p.y < 0.52) { col = uMetal*(0.9+0.2*nz); isMetal = 1.0; }
  if (p.y < 0.085) col = uShoe;
  if (uSash > 0.0 && p.y > 0.94 && p.y < 1.5 && abs(p.y - 1.62 + p.x*1.1) < uSash ) col = uTrim;
}
if (uAge > 0.0 && col == skinC && p.y > 1.6 && p.y < 1.78 && p.z > 0.055) {
  // age: forehead lines, bags and creases under the eyes, nose-to-mouth folds, crow's feet, hollow cheeks
  float k = 0.0;
  float fs = fract((p.y - 1.727) / 0.0155); if (p.y > 1.727 && p.y < 1.774) k = max(k, smoothstep(0.11, 0.0, abs(fs - 0.5)) * (1.0 - smoothstep(0.02, 0.05, ax)) * 0.34);
  float e = pow((ax - 0.033) / 0.019, 2.0) + pow((p.y - 1.683) / 0.0065, 2.0); if (e < 1.0) k = max(k, (1.0 - e) * 0.3);
  if (abs(p.y - 1.6755 + (ax - 0.033) * 0.12) < 0.0012 && abs(ax - 0.033) < 0.017) k = max(k, 0.45);
  vec2 a2 = vec2(0.021, 1.646), b2 = vec2(0.035, 1.604), q2 = vec2(ax, p.y); float h2 = clamp(dot(q2 - a2, b2 - a2) / dot(b2 - a2, b2 - a2), 0.0, 1.0); float dl = length(q2 - a2 - (b2 - a2) * h2); k = max(k, smoothstep(0.0028, 0.0, dl) * 0.6);
  if (ax > 0.056 && ax < 0.074 && p.y > 1.688 && p.y < 1.714) { float cf = fract((p.y - 1.688 + (ax - 0.056) * 0.6 * sign(p.y - 1.70)) / 0.0075); k = max(k, smoothstep(0.12, 0.0, abs(cf - 0.5)) * 0.22); }
  if (ax > 0.042 && ax < 0.062 && p.y > 1.628 && p.y < 1.648) k = max(k, 0.12 * (1.0 - abs(p.y - 1.638) / 0.01));
  col *= 1.0 - k * uAge;
}
bool skinHere = col == skinC;
if (skinHere && p.y > 1.55 && p.y < 1.75 && p.z > 0.0) {
  // face pass: eye sockets for depth, warmer lips, a shaved-beard shadow on the jaw and upper lip (heroes and soldiers)
  float sock = (1.0 - smoothstep(0.0, 1.0, pow((ax - 0.034) / 0.03, 2.0) + pow((p.y - 1.697) / 0.017, 2.0))) * smoothstep(0.05, 0.08, p.z);
  col *= 1.0 - (0.16 * (1.0 - 0.45 * uYouth) + 0.07 * uRugged) * sock;
  float cheek = (1.0 - smoothstep(0.0, 1.0, pow((ax - 0.045) / 0.026, 2.0) + pow((p.y - 1.652) / 0.02, 2.0))) * smoothstep(0.045, 0.075, p.z);
  col = mix(col, col * vec3(1.05, 0.88, 0.82), (0.28 + 0.08 * uYouth) * cheek);
  float lip = (1.0 - smoothstep(0.012, 0.026, ax)) * smoothstep(1.612, 1.618, p.y) * (1.0 - smoothstep(1.628, 1.636, p.y)) * smoothstep(0.07, 0.085, p.z);
  col = mix(col, col * vec3(1.02, 0.72, 0.68), 0.55 * lip);
  float stub = smoothstep(1.553, 1.578, p.y) * (1.0 - smoothstep(1.642, 1.658, p.y)) * smoothstep(-0.01, 0.035, p.z) * (1.0 - lip) * (1.0 - smoothstep(0.075, 0.095, ax));
  stub *= 1.0 - (1.0 - smoothstep(1.632, 1.64, p.y)) * smoothstep(1.6, 1.61, p.y) * (1.0 - smoothstep(0.03, 0.05, ax)) * smoothstep(0.06, 0.08, p.z) * 0.6;
  float sn = fract(sin(dot(floor(p*900.0), vec3(12.9898,78.233,37.719)))*43758.5453);
  col = mix(col, mix(col, uHair, 0.55) * 0.8, uStub * stub * (0.65 + 0.35 * sn));
}
if (skinHere && uYouth > 0.0) col = mix(col, col * vec3(1.05, 0.98, 0.93), 0.6 * uYouth);
if (skinHere && uRugged > 0.0) {
  // weathered skin, scalp stubble, original scars (no copied marking)
  float mot = fract(sin(dot(floor(p * 160.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float mot2 = fract(sin(dot(floor(p * 38.0 + 7.3), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  col *= (0.93 + 0.09 * mot2 + 0.05 * mot) * uRugged + (1.0 - uRugged);
  float front = smoothstep(0.055, 0.085, p.z) * (1.0 - smoothstep(1.76, 1.82, p.y));
  float scalp = smoothstep(1.735, 1.79, p.y) * (1.0 - front);
  col = mix(col, col * 0.7, scalp * 0.5 * uRugged * (0.6 + 0.4 * mot));
  vec2 q2 = vec2(p.x, p.y);
  vec2 a1 = vec2(-0.036, 1.686), b1 = vec2(-0.06, 1.65);
  float h1 = clamp(dot(q2 - a1, b1 - a1) / dot(b1 - a1, b1 - a1), 0.0, 1.0);
  float scar1 = smoothstep(0.0024, 0.0009, length(q2 - a1 - (b1 - a1) * h1)) * smoothstep(0.05, 0.075, p.z);
  vec2 a2 = vec2(0.028, 1.728), b2 = vec2(0.045, 1.706);
  float h2 = clamp(dot(q2 - a2, b2 - a2) / dot(b2 - a2, b2 - a2), 0.0, 1.0);
  float scar2 = smoothstep(0.002, 0.0008, length(q2 - a2 - (b2 - a2) * h2)) * smoothstep(0.055, 0.08, p.z);
  col = mix(col, col * vec3(1.22, 0.94, 0.86), max(scar1, scar2) * 0.85 * uRugged);
}
if (!skinHere) {
  clothK = 1.0; float weave = 0.5 + 0.5*sin(p.x*420.0)*sin(p.y*420.0); col *= 0.92 + 0.08*nz + 0.035*weave*(1.0-0.55*uYouth); if (uYouth > 0.0 && p.y > 0.9 && isMetal < 0.5) { float drape = 0.5 + 0.5*sin(atan(p.x, p.z + 0.02) * 7.0 + p.y * 2.0); col *= 0.95 + 0.07 * drape * uYouth; }
  if (isMetal < 0.5) {
    // woven cloth: soft large-scale mottling, darker folds running down the skirt, dust at the hem
    float m1 = fract(sin(dot(floor(p*22.0), vec3(12.9898,78.233,37.719)))*43758.5453), m2 = fract(sin(dot(floor(p*9.0 + 3.1), vec3(12.9898,78.233,37.719)))*43758.5453);
    col *= 0.9 + 0.08*m1 + 0.06*m2;
    if (p.y < 0.86 && p.y > uSkirt) { float fold = 0.5 + 0.5*sin(atan(p.x, p.z + 0.02) * 9.0 + p.y * 3.0); col *= 0.86 + 0.16 * fold; col = mix(col, col * vec3(0.78, 0.7, 0.6), smoothstep(uSkirt + 0.12, uSkirt, p.y) * 0.5); }
  } else {
    // armour: worn bright edges and darker hollows
    col *= 0.92 + 0.16 * smoothstep(0.4, 1.0, nz);
  }
}
diffuseColor.rgb = col;
`;

// ------------------------------------------------------------------ faces (phase 2): sculpted shape per character, blinking lids, brows and jaw that move
// All in the vertex shader of the one body draw (plus the eyes and brows draws each character already had): no new draw calls.
const FACEU = { body: { value: new THREE.Matrix3() }, eyes: { value: new THREE.Matrix3() }, brows: { value: new THREE.Matrix3() } };
const FACE_GLSL = `
uniform mat3 uB2L; uniform vec4 uFaceA, uFaceB, uExpr;
vec3 faceDelta(vec3 p, float jawW) {
  vec3 d = vec3(0.0);
  float ax = abs(p.x), sx = p.x < 0.0 ? -1.0 : 1.0;
  float head = smoothstep(1.548, 1.575, p.y) * (1.0 - smoothstep(0.11, 0.15, ax));
  if (head < 0.001) return d;
  float front = smoothstep(-0.03, 0.04, p.z);
  float lower = (1.0 - smoothstep(1.615, 1.668, p.y)) * head;
  // shape: jaw width, chin, nose, brow ridge, cheekbones
  d.x += p.x * uFaceA.x * lower * smoothstep(-0.05, 0.02, p.z);
  vec3 cq = p - vec3(0.0, 1.588, 0.08); float wc = exp(-dot(cq, cq) / 0.0006) * head;
  d.y -= uFaceA.y * 0.010 * wc; d.z += uFaceA.y * 0.007 * wc; d.x += p.x * uFaceA.y * 0.15 * wc;
  vec3 nq = p - vec3(0.0, 1.655, 0.1); float wn = exp(-dot(nq, nq) / 0.00035) * head;
  d += (p - vec3(0.0, 1.66, 0.085)) * uFaceA.z * 0.35 * wn;
  float browBand = smoothstep(0.07, 0.05, ax) * smoothstep(1.706, 1.716, p.y) * (1.0 - smoothstep(1.735, 1.752, p.y)) * smoothstep(0.055, 0.08, p.z);
  d.z += uFaceA.w * 0.0045 * browBand * head;
  vec3 kq = vec3(ax - 0.052, p.y - 1.667, p.z - 0.072); float wk = exp(-dot(kq, kq) / 0.0005) * head;
  d += vec3(sx * 0.5, 0.15, 1.0) * uFaceB.x * 0.0045 * wk;
  // youth (David) / rugged (Goliath) morphs, original characters
  float youth = uFaceB.y, rugged = uFaceB.z;
  float hm = smoothstep(1.545, 1.60, p.y) * (1.0 - smoothstep(0.13, 0.17, ax));
  d += (p - vec3(0.0, 1.585, 0.0)) * 0.135 * youth * hm;
  d += vec3(sx * 0.6, -0.1, 0.8) * 0.0075 * youth * wk;
  d.x -= p.x * 0.05 * youth * lower;
  d.y += 0.010 * youth * wc; d.z -= 0.005 * youth * wc;
  d -= (p - vec3(0.0, 1.658, 0.088)) * 0.28 * youth * wn;
  vec3 eq = vec3(ax - 0.0338, p.y - 1.6985, p.z - 0.082); float we = exp(-dot(eq, eq) / 0.00045) * head;
  d += vec3(sx * (ax - 0.0338), p.y - 1.6985, (p.z - 0.082) * 0.4) * 0.36 * youth * we;
  d.z -= 0.0035 * youth * browBand * head; d.y += 0.004 * youth * browBand * head - (p.y - 1.718) * 0.62 * youth * browBand;
  float fh = smoothstep(1.72, 1.78, p.y) * smoothstep(0.03, 0.07, p.z) * (1.0 - smoothstep(0.05, 0.09, ax));
  d.z += 0.004 * youth * fh * head;
  d.x += 0.0035 * rugged * wn; d.z += 0.002 * rugged * browBand * head;
  d.x += p.x * 0.05 * rugged * lower;
  // expression: jaw (open), brows (+ anger / - pain), mouth corners (wide, smile/frown)
  d.y -= uExpr.x * 0.016 * jawW; d.z -= uExpr.x * 0.004 * jawW;
  float inner = 1.0 - smoothstep(0.012, 0.05, ax);
  float bm = browBand * (1.0 - smoothstep(0.075, 0.09, ax));
  float ang = max(uExpr.y, 0.0), pain = max(-uExpr.y, 0.0);
  d.y += (-ang * (0.0075 * inner + 0.0015) + pain * 0.0065 * inner) * bm * head;
  d.x -= sx * ang * 0.0022 * inner * bm * head; d.z += ang * 0.0018 * inner * bm * head;
  vec2 mq = vec2(ax - 0.026, p.y - 1.6235); float wm = exp(-dot(mq, mq) / 0.00012) * smoothstep(0.05, 0.075, p.z) * head;
  d.x += sx * uExpr.z * 0.0035 * wm; d.y += uExpr.w * 0.0035 * wm; d.z -= abs(uExpr.z) * 0.0015 * wm;
  return d;
}
`;
const BUILD_GLSL = `
uniform float uBuild;
vec3 buildDelta(vec3 p) {
  if (uBuild == 0.0) return vec3(0.0);
  float ax = abs(p.x);
  float arm = smoothstep(0.17, 0.24, ax) * smoothstep(1.24, 1.3, p.y);
  float torso = (1.0 - arm) * smoothstep(0.98, 1.1, p.y) * (1.0 - smoothstep(1.5, 1.58, p.y));
  vec3 d = vec3(0.0);
  d.y -= (p.y - 1.432) * uBuild * arm; d.z -= (p.z + 0.072) * uBuild * arm;
  d.x -= p.x * uBuild * 0.85 * torso; d.z -= (p.z + 0.01) * uBuild * 0.8 * torso;
  return d;
}
`;
function faceVS(vs, withBuild) {
  return 'attribute vec3 aBind;\n' + (withBuild ? 'attribute float aJaw;\n' + BUILD_GLSL : '') + FACE_GLSL + vs.replace('#include <skinning_vertex>',
    '#ifdef USE_SKINNING\n vec3 fD = faceDelta(aBind, ' + (withBuild ? 'aJaw' : '0.0') + ')' + (withBuild ? ' + buildDelta(aBind)' : '') + ';\n transformed += uB2L * fD;\n#endif\n#include <skinning_vertex>');
}
function setupFaceRig() {
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  BASE.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const key = o.name === 'SuperHero_Male' ? 'body' : o.name === 'Eyes' ? 'eyes' : o.name === 'Eyebrows' ? 'brows' : null; if (!key) return;
    const pa = o.geometry.attributes.position, v = new THREE.Vector3();
    let bind = o.geometry.attributes.aBind;
    if (!bind) { const out = new Float32Array(pa.count * 3); for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); out.set([v.x, v.y, v.z], i * 3); } bind = new THREE.BufferAttribute(out, 3); o.geometry.setAttribute('aBind', bind); }
    // the linear map from bind-space offsets to this mesh's (quantised) local space, through the head bone at rest
    const hb = o.skeleton.bones.findIndex(b => b.name === 'Head');
    const bm = new THREE.Matrix4().multiplyMatrices(o.skeleton.bones[hb].matrixWorld, o.skeleton.boneInverses[hb]);
    const M = new THREE.Matrix4().copy(o.matrixWorld).multiply(o.bindMatrixInverse).multiply(bm).multiply(o.bindMatrix);
    FACEU[key].value.setFromMatrix4(M).invert();
    if (key === 'body') {
      // which side of the lips each vertex is on (the lips share positions along the seam, so the triangles decide)
      const n = pa.count, jaw = new Float32Array(n), idx = o.geometry.index.array, acc = new Float32Array(n), cnt = new Float32Array(n);
      const lineY = (x) => 1.6221 + Math.min(Math.abs(x), 0.013) * 0.125;
      for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; const cy = (bind.getY(a) + bind.getY(b) + bind.getY(c)) / 3, cx = (bind.getX(a) + bind.getX(b) + bind.getX(c)) / 3; const s = cy < lineY(cx) ? 1 : 0; acc[a] += s; acc[b] += s; acc[c] += s; cnt[a]++; cnt[b]++; cnt[c]++; }
      for (let i = 0; i < n; i++) {
        const x = Math.abs(bind.getX(i)), y = bind.getY(i), z = bind.getZ(i); if (z < -0.01 || y < 1.54 || y > 1.64 || x > 0.075) continue;
        const ly = lineY(x), side = y < ly - 0.0005 ? 1 : y > ly + 0.0005 ? 0 : (cnt[i] ? (acc[i] / cnt[i] > 0.5 ? 1 : 0) : 0);
        jaw[i] = side * (1 - ss(0.032, 0.066, x)) * ss(1.552, 1.585, y) * ss(-0.01, 0.04, z);
      }
      o.geometry.setAttribute('aJaw', new THREE.BufferAttribute(jaw, 1));
    }
  });
}
// per-character face shapes; soldiers get a seeded variation so a line of them stops looking like clones
const FACES = {
  david: [-0.10, -0.3, -0.25, -0.85, 0.6], abram: [0.04, 0.2, 0.3, 0.6, -0.2], benaiah: [0.1, 0.45, 0.15, 0.9, 0.3], samson: [0.12, 0.35, 0.2, 0.8, 0.35],
  davidking: [0.03, 0.15, 0.05, 0.4, 0.2], barak: [0.06, -0.1, 0.35, 0.5, 0.1], eleazar: [0.08, 0.3, -0.1, 0.6, 0.2], shammah: [0.1, 0.1, 0.3, 0.7, 0], adino: [0.12, 0.5, 0.2, 0.9, 0.3],
  deborah: [-0.10, -0.2, -0.25, -0.55, 0.6], jael: [-0.1, -0.2, -0.25, -0.6, 0.5], woman: [-0.12, -0.25, -0.3, -0.7, 0.5], woman2: [-0.11, -0.3, -0.25, -0.7, 0.4], woman3: [-0.12, -0.2, -0.35, -0.7, 0.5], esther: [-0.14, -0.3, -0.35, -0.85, 0.45],
  moses: [0.0, 0.1, 0.4, 0.7, -0.3], melch: [0.0, 0.0, 0.25, 0.4, 0], saul: [0.05, 0.3, 0.35, 0.6, 0.1], goliath: [0.20, 0.85, 0.45, 1.45, 0.3], ched: [0.12, 0.4, 0.3, 1.0, 0.3], sisera: [0.1, 0.35, 0.3, 0.9, 0.3],
  egypt: [0.08, 0.2, 0.3, 0.6, 0.5], lionman: [0.16, 0.5, 0.4, 1.2, 0.5], angel: [-0.05, -0.1, -0.15, -0.3, 0.3], lot: [0.02, 0.0, 0.2, 0.3, 0],
};
const BUILD = { david: 0.29, goliath: -0.12, woman: 0.1, deborah: 0.13, jael: 0.1, woman2: 0.1, woman3: 0.1, esther: 0.15 };
function faceMat(src, key, actor, eyes) {
  const m = src.clone(); m.userData.u = actor.fu;
  m.onBeforeCompile = (sh) => {
    if (src.onBeforeCompile && !eyes) src.onBeforeCompile(sh);
    Object.assign(sh.uniforms, actor.fu, { uB2L: FACEU[key] });
    sh.vertexShader = faceVS(sh.vertexShader, false);
    if (eyes) {
      sh.vertexShader = 'varying vec3 vEB;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vEB = aBind;');
      sh.fragmentShader = 'varying vec3 vEB;\nuniform vec2 uLid; uniform vec3 uLidC;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
 { float u = (abs(vEB.x) - 0.0338) / 0.0152, v = (vEB.y - 1.6985) / 0.0150;
   float up = 1.0 - 2.05 * uLid.x - 0.32 * u * u * (1.0 - uLid.x), lo = -1.0 + 1.25 * uLid.y + 0.3 * u * u;
   float lidU = smoothstep(up - 0.05, up + 0.03, v), lidL = smoothstep(lo + 0.05, lo - 0.03, v);
   float lash = (1.0 - smoothstep(0.0, 0.16, abs(v - up))) * (1.0 - lidU * 0.5);
   float shade = 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.45, up - v));
   diffuseColor.rgb *= shade;
   diffuseColor.rgb = mix(diffuseColor.rgb, uLidC, max(lidU, lidL));
   diffuseColor.rgb *= 1.0 - 0.8 * lash; }`);
    }
  };
  m.customProgramCacheKey = () => (src.customProgramCacheKey ? src.customProgramCacheKey() : '') + (eyes ? '-eyes-f2' : '-brows-f2');
  return m;
}
function faceSetup(actor, look, isEnemy) {
  const f = FACES[look]; let seed = 0; for (const ch of look) seed = (seed * 31 + ch.charCodeAt(0)) % 9973; seed = (seed + (Actor.n || 0) * 7919) % 9973;
  const r = (k) => (((seed * (k + 3) * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const v = f || [0.06 * r(1), 0.35 * r(2), 0.3 * r(3), 0.55 + 0.35 * r(4), 0.3 * r(5)];
  actor.fu = {
    uFaceA: { value: new THREE.Vector4(v[0], v[1], v[2], v[3]) }, uFaceB: { value: new THREE.Vector4(v[4], LOOKS[look].youth || 0, LOOKS[look].rugged || 0, 0) }, uExpr: { value: new THREE.Vector4() },
    uLid: { value: new THREE.Vector2(0.14, 0.04) }, uLidC: { value: new THREE.Color(LOOKS[look].skin).multiplyScalar(0.82) }, uBuild: { value: BUILD[look] || 0 },
  };
  actor.face = { bt: 0.5 + Math.random() * 3, blink: 0, e: new THREE.Vector4(), lu: 0.14, ll: 0.04, base: look === 'david' ? -0.08 : isEnemy ? 0.35 : 0.12 };
}
const ANGRY_ST = new Set(['attack', 'charge', 'chargeWind', 'slamWind', 'sling', 'spirit', 'push', 'aim', 'grab']), PAIN_ST = new Set(['hit', 'reel', 'stun', 'stunned', 'dazed', 'swept']);
const ANGRY_CL = new Set(['Sword_Attack', 'Punch_Cross', 'Spell_Simple_Shoot', 'Push_Loop']);
const _eT = new THREE.Vector4();
function faceUpdate(a, dt) {
  const F = a.face; if (!F || !a.fu) return;
  F.bt -= dt; if (F.bt < 0 && F.blink <= 0) { F.blink = 0.17; F.bt = 1.6 + Math.random() * 3.6; }
  let blink = 0; if (F.blink > 0) { F.blink -= dt; const k = 1 - Math.max(0, F.blink) / 0.17; blink = k < 0.4 ? k / 0.4 : 1 - (k - 0.4) / 0.6; }
  const cn = a.curName, st = a.state; let lu = 0.14, ll = 0.04;
  if (a._fx) { const x = a._fx; a.fu.uExpr.value.set(x[0], x[1], x[2], x[3]); a.fu.uLid.value.set(x[4], x[5]); return; }
  if (st === 'dead' || st === 'down' || cn === 'Death01') { _eT.set(0.35, 0, 0, -0.3); lu = 0.92; ll = 0.3; }
  else if (a.flash > 0.3 || PAIN_ST.has(st) || cn === 'Hit_Chest' || cn === 'Hit_Head') { _eT.set(0.6, -1, 0.9, -0.7); lu = 0.52; ll = 0.38; }
  else if (ANGRY_ST.has(st) || ANGRY_CL.has(cn)) { _eT.set(0.38, 1, 0.7, -0.5); lu = 0.36; ll = 0.3; }
  else if (cn === 'Idle_Talking_Loop') { const t = now(); _eT.set(0.18 + 0.16 * Math.max(0, Math.sin(t * 9.5) * Math.sin(t * 3.1)), 0.1, 0.1, 0.1); }
  else if (cn === 'Sprint_Loop' || cn === 'Jog_Fwd_Loop') { _eT.set(0.16, F.base, 0.2, -0.1); lu = 0.2; }
  else { _eT.set(0, F.base, 0, a.look === 'david' ? 0.45 : a.look === 'deborah' ? 0.5 : a.look === 'esther' ? 0.22 : a.kind === 'angel' || /woman|jael/.test(a.look) ? 0.35 : 0); lu = 0.14 + F.base * 0.3; }
  const k = Math.min(1, dt * 14); F.e.lerp(_eT, k); F.lu += (lu - F.lu) * k; F.ll += (ll - F.ll) * k;
  a.fu.uExpr.value.copy(F.e); a.fu.uLid.value.set(Math.max(F.lu, blink), F.ll);
}

const MOUTH_GLSL = `
{ vec3 q = vBind; float ax = abs(q.x); float zf = 0.0912 - 22.0 * ax * ax;
  float md = (1.0 - smoothstep(0.025, 0.032, ax)) * smoothstep(1.600, 1.606, q.y) * (1.0 - smoothstep(1.634, 1.640, q.y)) * smoothstep(zf - 0.004, zf - 0.010, q.z);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.035, 0.03), md * 0.93); }
`;
function paintMat(L) {
  const B = BODY_MAT;
  const m = new THREE.MeshStandardMaterial({ map: B.map, normalMap: B.normalMap, normalScale: B.normalScale.clone().multiplyScalar(0.95), roughnessMap: B.roughnessMap, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.46 });
  const u = {
    uSkin: { value: new THREE.Color(L.skin).multiply(SKIN_REF_INV) }, uTunic: { value: new THREE.Color(L.tunic) }, uTrim: { value: new THREE.Color(L.trim) },
    uHair: { value: new THREE.Color(L.hair) }, uMetal: { value: new THREE.Color(L.metal || 0xb07a3a) }, uShoe: { value: new THREE.Color(L.shoe || 0x4a321c) },
    uSkirt: { value: L.skirt ?? 0.55 }, uSleeve: { value: L.sleeve ?? 0.0 }, uArmor: { value: L.armor ? 1 : 0 }, uGreaves: { value: L.greaves ? 1 : 0 },
    uRimC: RIM, uYouth: { value: L.youth || 0 }, uRugged: { value: L.rugged || 0 }, uBeard: { value: L.beard ? 1 : 0 }, uNeck: { value: L.neck ?? 1.545 }, uSash: { value: L.sash || 0 }, uFlash: { value: 0 }, uGlow: { value: L.glow || 0 }, uAge: { value: L.age || 0 }, uStub: { value: L.stub ?? 0.55 },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    if (m.userData.fu) Object.assign(sh.uniforms, m.userData.fu, { uB2L: FACEU.body });
    sh.vertexShader = 'varying vec3 vBind;\n' + (m.userData.fu ? faceVS(sh.vertexShader, true) : 'attribute vec3 aBind;\n' + sh.vertexShader).replace('#include <begin_vertex>', '#include <begin_vertex>\n vBind = aBind;');
    sh.fragmentShader = 'varying vec3 vBind;\nuniform vec3 uSkin,uTunic,uTrim,uHair,uMetal,uShoe,uRimC;\nuniform float uSkirt,uSleeve,uArmor,uGreaves,uBeard,uNeck,uSash,uFlash,uGlow,uAge,uStub,uYouth,uRugged;\n' +
      sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + PAINT + MOUTH_GLSL)
        .replace('#include <normal_fragment_maps>', 'vec3 nBefore = normal;\n#include <normal_fragment_maps>\n normal = normalize(mix(normal, nBefore, clothK * 0.8));')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor * 0.82, 0.95, clothK); roughnessFactor = mix(roughnessFactor, 0.31, isMetal); roughnessFactor = mix(roughnessFactor, 0.4, uRugged * (skinHere ? 0.55 : 0.0)); roughnessFactor = mix(roughnessFactor, 0.6, uYouth * (skinHere ? 0.4 : 0.0));')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.9, isMetal);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uFlash*vec3(1.0,0.45,0.3) + uGlow*diffuseColor.rgb;\n float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0); totalEmissiveRadiance += uRimC * rimF * (0.55 - 0.25*isMetal) + uRimC * 0.12 * isMetal;');
  };
  m.customProgramCacheKey = () => m.userData.fu ? 'paint-v8f' : 'paint-v8';
  return m;
}
const LOOKS = {
  david: { hairStyle: 'SimpleParted', youth: 1, skin: 0xb2764e, tunic: 0xcdb287, trim: 0x96582f, hair: 0x4a2c18, curls: 26, eye: 0x4a3018, shoe: 0x5a3a1e, skirt: 0.58, sleeve: 0.38, cloak: 0x7d5a3c, stub: 0.03 },
  phil: { hairStyle: 'Buzzed', beardS: 0.9, skin: 0xb27a52, tunic: 0x8e2c22, trim: 0xd9b56a, hair: 0x1c130c, beardLen: 0.6, metal: 0xb4823e, skirt: 0.52, sleeve: 0.32, greaves: true },
  captain: { hairStyle: 'Buzzed', beardS: 1.1, skin: 0xa8704a, tunic: 0x3b2a5a, trim: 0xe0c070, hair: 0x15100a, beardLen: 1, cloak: 0x4a2a6a, metal: 0xc0904a, skirt: 0.52, sleeve: 0.3, armor: true, greaves: true },
  goliath: { hairStyle: 'None', rugged: 1, age: 0.85, beardS: 1.44, skin: 0x8a5636, tunic: 0x5e2a1c, trim: 0xc99a4e, hair: 0x1d130c, beardC: 0x3a281c, beardLen: 1.35, cloak: 0x57150e, metal: 0x9a6c34, skirt: 0.5, sleeve: 0.34, armor: true, greaves: true, stub: 0.8 },
  moses: { hairStyle: 'Long', beardS: 2.1, skin: 0xb98260, tunic: 0x6d5a8a, trim: 0x8a6a3a, hair: 0xe9e4da, beardLen: 2.4, curls: 10, shoe: 0x4a321c, skirt: 0.06, sleeve: 0.8 },
  samson: { hairStyle: 'Long', beardS: 1.25, skin: 0xb07448, tunic: 0x5e3f24, trim: 0xc9a25a, hair: 0x140c06, beardLen: 1.5, shoe: 0x4a321c, skirt: 0.62, sleeve: 0.0, beard: true, sash: 0.035 },
  archer: { hairStyle: 'Buzzed', beardS: 0.85, skin: 0xb07a50, tunic: 0x6b5a2c, trim: 0xd9b56a, hair: 0x1c130c, beardLen: 0.5, metal: 0xb4823e, skirt: 0.52, sleeve: 0.3 },
  shield: { hairStyle: 'Buzzed', beardS: 1.0, skin: 0xa06a46, tunic: 0x2a3a5a, trim: 0xe0c070, hair: 0x15100a, beardLen: 0.8, cloak: 0x1e2a48, metal: 0xc0904a, skirt: 0.52, sleeve: 0.3, armor: true, greaves: true },
  // Level 3 (Genesis 14): Abram is older, black hair and beard with grey through it; his trained servants; the captives; the host of the four kings; Chedorlaomer; Melchizedek
  abram: { hairStyle: 'Long', beardS: 1.8, age: 1, skin: 0x9c6646, tunic: 0x2b3a6a, trim: 0xc9a25a, hair: 0x1b1714, beardC: 0x86827c, grey: 0x77726c, cloak: 0x5a3a22, shoe: 0x4a321c, skirt: 0.36, sleeve: 0.46, neck: 1.66, gear: 'abram' },
  servant: { hairStyle: 'SimpleParted', beardS: 1.0, skin: 0xa87048, tunic: 0xb49a70, trim: 0x6a4226, hair: 0x15100b, shoe: 0x4a321c, skirt: 0.55, sleeve: 0.3, gear: 'servant' },
  lot: { hairStyle: 'SimpleParted', beardS: 1.15, skin: 0xb07a52, tunic: 0x8a3226, trim: 0xd9b56a, hair: 0x16110c, shoe: 0x4a321c, skirt: 0.24, sleeve: 0.6, neck: 1.66, gear: 'captive' },
  runner: { hairStyle: 'SimpleParted', beardS: 0.8, skin: 0xa87050, tunic: 0x7a6a4a, trim: 0x4a3a28, hair: 0x18120c, shoe: 0x4a321c, skirt: 0.3, sleeve: 0.3, gear: 'runner' },
  captive: { hairStyle: 'Buzzed', beardS: 0.9, skin: 0xa87050, tunic: 0x8a7a5a, trim: 0x5a4a32, hair: 0x18120c, shoe: 0x4a321c, skirt: 0.3, sleeve: 0.5, gear: 'captive' },
  e_phil: { hairStyle: 'Buzzed', beardS: 1.05, skin: 0x9e6a46, tunic: 0x6a2236, trim: 0xd0b060, hair: 0x120d09, metal: 0xa87838, skirt: 0.42, sleeve: 0.4, cap: 0x2e2622, gear: 'phil' },
  e_archer: { hairStyle: 'Buzzed', beardS: 0.95, skin: 0xa06c48, tunic: 0x22505a, trim: 0xe0c070, hair: 0x120d09, metal: 0xa87838, skirt: 0.36, sleeve: 0.45, cap: 0x4a2e3a, gear: 'archer' },
  e_shield: { hairStyle: 'Buzzed', beardS: 1.1, skin: 0x966240, tunic: 0x3a2a1a, trim: 0xd0a050, hair: 0x100b08, cloak: 0x2a1a30, metal: 0xb08a4a, skirt: 0.5, sleeve: 0.3, armor: true, greaves: true, gear: 'shield' },
  e_captain: { hairStyle: 'Buzzed', beardS: 1.25, skin: 0x9a6644, tunic: 0x4a1a2a, trim: 0xe0c070, hair: 0x0f0a07, cloak: 0x2a0a18, metal: 0xc0904a, skirt: 0.45, sleeve: 0.3, armor: true, greaves: true, cap: 0x8a6a2a, gear: 'captain' },
  ched: { hairStyle: 'Buzzed', beardS: 1.6, skin: 0x8e5e3e, tunic: 0x3a1a4a, trim: 0xe0b850, hair: 0x0e0a07, cloak: 0x5a1430, metal: 0xc8a050, skirt: 0.36, sleeve: 0.4, armor: true, greaves: true, gear: 'ched' },
  melch: { hairStyle: 'Long', beardS: 1.5, skin: 0xa87050, tunic: 0xf0e6d0, trim: 0xd8b050, hair: 0x1a1612, beardC: 0x3a3632, shoe: 0x6a4a2a, skirt: 0.05, sleeve: 0.85, gear: 'melch' },
  // Level 1 story: King Saul, Saul's soldiers (Israelite armour: blue and undyed wool, leather caps, round leather shields), the women who sang (1 Sam 18:6–7)
  saul: { hairStyle: 'Long', beardS: 1.35, skin: 0xae7652, tunic: 0x22407a, trim: 0xe0b850, hair: 0x15100b, cloak: 0x6a1428, metal: 0xc49448, shoe: 0x4a321c, skirt: 0.36, sleeve: 0.4, armor: true, greaves: true, gear: 'saul' },
  isr: { hairStyle: 'Buzzed', beardS: 1.0, skin: 0xae7650, tunic: 0x2a4a80, trim: 0xe8dcc0, hair: 0x15100b, metal: 0x9a7a4a, skirt: 0.48, sleeve: 0.3, cap: 0x6a4a2a, gear: 'isr' },
  isr2: { hairStyle: 'Buzzed', beardS: 1.15, skin: 0xa26c48, tunic: 0xd8cbb0, trim: 0x2a4a80, hair: 0x120d09, metal: 0x9a7a4a, skirt: 0.48, sleeve: 0.3, cap: 0x2a3a5a, gear: 'isr' },
  // Benaiah (2 Sam 23:20–23): black hair and beard, bronze over a red tunic; the soldiers of Moab (ochre and black); the two lionlike men (tawny skins, wild hair); the Egyptian (linen, a striped headcloth)
  benaiah: { hairStyle: 'SimpleParted', beardS: 1.3, skin: 0xa26a44, tunic: 0x7a2418, trim: 0xd6a650, hair: 0x110b07, beardC: 0x140e09, cloak: 0x3a2a1c, metal: 0xb88a48, shoe: 0x4a321c, skirt: 0.46, sleeve: 0.3, gear: 'benaiah' },
  m_phil: { hairStyle: 'Buzzed', beardS: 1.1, skin: 0xa06a44, tunic: 0x9a6a22, trim: 0x2a2018, hair: 0x120d09, metal: 0x9a7a4a, skirt: 0.46, sleeve: 0.36, cap: 0x3a2a1a, gear: 'phil' },
  m_archer: { hairStyle: 'Buzzed', beardS: 1.0, skin: 0xa26c46, tunic: 0x5a4a22, trim: 0xc0a060, hair: 0x120d09, metal: 0x9a7a4a, skirt: 0.4, sleeve: 0.4, cap: 0x6a3a1a, gear: 'archer' },
  m_captain: { hairStyle: 'Buzzed', beardS: 1.3, skin: 0x9a6442, tunic: 0x6a3a12, trim: 0xe0b860, hair: 0x0f0a07, cloak: 0x2a1a0e, metal: 0xb08a4a, skirt: 0.45, sleeve: 0.3, armor: true, greaves: true, cap: 0x5a3a1a, gear: 'captain' },
  m_shield: { hairStyle: 'Buzzed', beardS: 1.1, skin: 0x966240, tunic: 0x4a3a1a, trim: 0xc8a050, hair: 0x100b08, cloak: 0x3a2a12, metal: 0xb08a4a, skirt: 0.5, sleeve: 0.3, armor: true, greaves: true, gear: 'shield' },
  lionman: { hairStyle: 'Long', beardS: 1.9, skin: 0x8e5a38, tunic: 0x5a3414, trim: 0xc89a48, hair: 0x2a1a0c, beardC: 0x2e1c0e, cloak: 0xb27a34, cap: 0x9a6a2e, metal: 0xa88040, skirt: 0.5, sleeve: 0.2, armor: true, greaves: true, gear: 'captain' },
  egypt: { hairStyle: 'Buzzed', skin: 0x6a3f26, tunic: 0xece4cf, trim: 0xd8b050, hair: 0x0c0806, shoe: 0x6a4a2a, skirt: 0.5, sleeve: 0.08, gear: 'egypt' },
  // Deborah and Barak (Judges 4–5): Barak in bronze over Israel's blue; Deborah; Jael; Sisera and the host of Canaan (dark blue and red, iron); Barak's men
  // David the mighty man (2 Sam 23): grown, black hair and a full black beard, crimson and a blue cloak; his three mighty men
  davidking: { hairStyle: 'SimpleParted', beardS: 1.4, skin: 0xb98058, tunic: 0x7a1e28, trim: 0xd8b050, hair: 0x0e0906, beardC: 0x100a07, cloak: 0x24366a, metal: 0xc09450, shoe: 0x4a321c, skirt: 0.46, sleeve: 0.3, gear: 'barak' },
  adino: { hairStyle: 'Buzzed', beardS: 1.5, skin: 0x9e6644, tunic: 0x5a4a2a, trim: 0xc8a050, hair: 0x120c08, beardC: 0x150f0a, metal: 0x9a7a4a, cap: 0x4a3a22, skirt: 0.46, sleeve: 0.3, gear: 'isr' },
  eleazar: { hairStyle: 'SimpleParted', beardS: 1.3, skin: 0xa86e48, tunic: 0x2a5a4a, trim: 0xd8c08a, hair: 0x140e09, beardC: 0x1a120c, cloak: 0x4a2a1a, metal: 0xb08a4a, shoe: 0x4a321c, skirt: 0.46, sleeve: 0.3, gear: 'barak' },
  shammah: { hairStyle: 'Long', beardS: 1.6, skin: 0x9a6442, tunic: 0x6a4a1a, trim: 0xd0b060, hair: 0x18110b, beardC: 0x1c140d, cloak: 0x2a4a2a, metal: 0xa88040, shoe: 0x4a321c, skirt: 0.46, sleeve: 0.3, gear: 'barak' },
  barak: { hairStyle: 'SimpleParted', beardS: 1.25, skin: 0xa66c46, tunic: 0x2a4a80, trim: 0xe0c070, hair: 0x120c08, beardC: 0x140e09, cloak: 0x6a1a1a, metal: 0xb48a48, shoe: 0x4a321c, skirt: 0.46, sleeve: 0.3, gear: 'barak' },
  deborah: { hairStyle: 'Long', skin: 0xa8704c, tunic: 0x8a4a2e, trim: 0xc89858, neck: 1.60, hair: 0x1c110a, veil: 0xe3d3ae, cloak: 0xa86a34, shoe: 0x5a3a1e, skirt: 0.04, sleeve: 0.85, gear: 'woman', stub: 0 },
  jael: { hairStyle: 'Long', skin: 0xa06a46, tunic: 0x6a4a2a, trim: 0xc8a060, hair: 0x100a06, veil: 0x3a2a1e, shoe: 0x5a3a1e, skirt: 0.04, sleeve: 0.85, gear: 'woman' },
  canaan: { hairStyle: 'Buzzed', beardS: 1.1, skin: 0xa06a44, tunic: 0x1e2a4a, trim: 0xc03a2a, hair: 0x100b08, metal: 0x8a8e94, skirt: 0.44, sleeve: 0.36, cap: 0x2a2a30, gear: 'phil' },
  k_phil: { hairStyle: 'Buzzed', beardS: 1.1, skin: 0xa06a44, tunic: 0x1e2a4a, trim: 0xc03a2a, hair: 0x100b08, metal: 0x8a8e94, skirt: 0.44, sleeve: 0.36, cap: 0x2a2a30, gear: 'phil' },
  k_archer: { hairStyle: 'Buzzed', beardS: 1.0, skin: 0xa26c46, tunic: 0x3a1a1a, trim: 0xc8a060, hair: 0x120d09, metal: 0x8a8e94, skirt: 0.4, sleeve: 0.4, cap: 0x1e2a4a, gear: 'archer' },
  k_captain: { hairStyle: 'Buzzed', beardS: 1.3, skin: 0x9a6442, tunic: 0x1a1a3a, trim: 0xd04030, hair: 0x0f0a07, cloak: 0x6a1414, metal: 0x9a9ea6, skirt: 0.45, sleeve: 0.3, armor: true, greaves: true, cap: 0x2a2a34, gear: 'captain' },
  k_shield: { hairStyle: 'Buzzed', beardS: 1.1, skin: 0x966240, tunic: 0x2a2a3a, trim: 0xc8a050, hair: 0x100b08, cloak: 0x3a1418, metal: 0x9a9ea6, skirt: 0.5, sleeve: 0.3, armor: true, greaves: true, gear: 'shield' },
  sisera: { hairStyle: 'Long', beardS: 1.5, skin: 0x9a6442, tunic: 0x1a1a3a, trim: 0xd8b050, hair: 0x0e0a07, cloak: 0x8a1a1a, metal: 0xa0a4aa, skirt: 0.4, sleeve: 0.3, armor: true, greaves: true, cap: 0x3a3a44, gear: 'captain' },
  isr_ally: { hairStyle: 'Buzzed', beardS: 1.0, skin: 0xae7650, tunic: 0x2a4a80, trim: 0xe8dcc0, hair: 0x15100b, metal: 0x9a7a4a, skirt: 0.48, sleeve: 0.3, cap: 0x6a4a2a, gear: 'isr' },
  woman: { hairStyle: 'Long', skin: 0xb27a54, tunic: 0xb0342a, trim: 0xe8c060, hair: 0x120c08, veil: 0xe8dcc4, shoe: 0x5a3a1e, skirt: 0.04, sleeve: 0.85, gear: 'woman' },
  woman2: { hairStyle: 'Long', skin: 0xa86e4a, tunic: 0x2a5a8a, trim: 0xf0e0b0, hair: 0x140d08, veil: 0xd8b860, shoe: 0x5a3a1e, skirt: 0.04, sleeve: 0.85, gear: 'woman' },
  woman3: { hairStyle: 'Long', skin: 0xba825a, tunic: 0xd8a040, trim: 0x7a2a20, hair: 0x100a06, veil: 0x8a2a40, shoe: 0x5a3a1e, skirt: 0.04, sleeve: 0.85, gear: 'woman' },
  angel: { hairStyle: 'SimpleParted', skin: 0xfff4e0, tunic: 0xfffaf0, trim: 0xffe39a, hair: 0xfff0c0, curls: 18, eye: 0x6a5a3a, shoe: 0xfff4e0, skirt: 0.04, sleeve: 0.9, glow: 0.9 },
  joshua: { hairStyle: 'SimpleParted', beardS: 1.25, skin: 0xb47850, tunic: 0x1f3c64, trim: 0xe2ba58, hair: 0x18120c, cloak: 0x7c2020, metal: 0xd4a84e, shoe: 0x4a321c, skirt: 0.44, sleeve: 0.35, armor: true, greaves: true, aura: 0.7, gear: 'joshua' },
  gideon: { hairStyle: 'SimpleParted', beardS: 1.2, skin: 0xb47c52, tunic: 0x364832, trim: 0xd4a850, hair: 0x18110b, cloak: 0x242e22, shoe: 0x4a321c, skirt: 0.46, sleeve: 0.35, armor: true, greaves: true, aura: 0.55, gear: 'gideon' },
  mid_king: { hairStyle: 'Buzzed', beardS: 1.45, skin: 0x905838, tunic: 0x5a1838, trim: 0xe0b850, hair: 0x100b08, cloak: 0x3c1228, metal: 0xc89848, skirt: 0.42, sleeve: 0.35, armor: true, greaves: true, gear: 'ched' },
  caleb: { hairStyle: 'Long', beardS: 1.7, age: 1, skin: 0xa87048, tunic: 0x4a5a3a, trim: 0xd8b050, hair: 0x8a8478, beardC: 0x9a9488, cloak: 0x3a2a1a, metal: 0xb08a4a, skirt: 0.46, sleeve: 0.3, armor: true, greaves: true, gear: 'joshua' },
  jonathan: { hairStyle: 'SimpleParted', beardS: 1.0, skin: 0xb07850, tunic: 0x2a4a7a, trim: 0xe0c070, hair: 0x181008, cloak: 0x6a1a2a, metal: 0xc09a4a, skirt: 0.46, sleeve: 0.3, armor: true, greaves: true, gear: 'barak' },
  jehoshaphat: { hairStyle: 'Long', beardS: 1.4, skin: 0xa8744c, tunic: 0x3a2a6a, trim: 0xe8c860, hair: 0x1a120c, cloak: 0x5a1a3a, metal: 0xc8a050, skirt: 0.4, sleeve: 0.5, armor: true, greaves: true, gear: 'saul' },
  elisha: { hairStyle: 'Long', beardS: 1.35, skin: 0xa8744c, tunic: 0x3a4a6a, trim: 0xd8b050, hair: 0x241a12, beardC: 0x2a2018, cloak: 0x24365a, shoe: 0x4a321c, skirt: 0.08, sleeve: 0.8, gear: 'melch' },
  esther: { hairStyle: 'Long', skin: 0xb9825e, tunic: 0x6e1a42, trim: 0xd8a848, neck: 1.58, hair: 0x140c08, veil: 0x4a1e52, cloak: 0x4a1e52, metal: 0xe8c060, shoe: 0x5a3a1e, skirt: 0.03, sleeve: 0.85, gear: 'woman', stub: 0 },
  nehemiah: { hairStyle: 'SimpleParted', beardS: 1.2, skin: 0xa26a44, tunic: 0x4a5a3a, trim: 0xd8b050, hair: 0x181008, beardC: 0x1c120a, cloak: 0x5a3a22, metal: 0xb08a4a, skirt: 0.46, sleeve: 0.35, armor: true, greaves: true, gear: 'barak' },
  ezekiel: { hairStyle: 'Long', beardS: 1.6, skin: 0x9c6646, tunic: 0xd8cbb0, trim: 0x6a4a2a, hair: 0x2a2018, beardC: 0x3a2c20, cloak: 0x7a6a4a, shoe: 0x4a321c, skirt: 0.06, sleeve: 0.8, gear: 'melch' },
  peter: { hairStyle: 'SimpleParted', beardS: 1.45, skin: 0xb07a52, tunic: 0x5a4a2a, trim: 0xc8a050, hair: 0x3a2c20, beardC: 0x4a3828, cloak: 0x3a4a5a, shoe: 0x4a321c, skirt: 0.4, sleeve: 0.45, gear: 'servant' },
  paul: { hairStyle: 'Buzzed', beardS: 1.15, age: 1, skin: 0xa8704a, tunic: 0x6a5a3a, trim: 0xd8c090, hair: 0x6a6258, beardC: 0x7a7268, cloak: 0x4a3a5a, shoe: 0x4a321c, skirt: 0.36, sleeve: 0.55, gear: 'servant' },
  stephen: { hairStyle: 'SimpleParted', beardS: 0.9, skin: 0xb9825e, tunic: 0xe8dcc0, trim: 0xd8b050, hair: 0x1c120a, beardC: 0x241810, shoe: 0x5a3a1e, skirt: 0.2, sleeve: 0.65, gear: 'servant' },
  john: { hairStyle: 'Long', beardS: 1.8, age: 1, skin: 0xa8744c, tunic: 0xe8e0cc, trim: 0xc8a050, hair: 0xd8d0c0, beardC: 0xe0d8c8, cloak: 0x8a7a5a, shoe: 0x4a321c, skirt: 0.05, sleeve: 0.85, gear: 'melch' },
  j_king: { hairStyle: 'Buzzed', beardS: 1.5, skin: 0x8e5836, tunic: 0x4a1820, trim: 0xe8c060, hair: 0x0c0806, cloak: 0x3a1018, metal: 0xd09c48, skirt: 0.4, sleeve: 0.35, armor: true, greaves: true, gear: 'ched' },
};

// ------------------------------------------------------------------ weapon / gear meshes
const MAT = {
  wood: new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.9 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0x9c7136, roughness: 0.48, metalness: 0.9, envMapIntensity: 0.65 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x8a8a8f, roughness: 0.35, metalness: 0.9 }),
  leather: new THREE.MeshStandardMaterial({ color: 0x6a4226, roughness: 0.95 }),
  reed: new THREE.MeshStandardMaterial({ color: 0xc79a6a, roughness: 0.9 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xe0dace, roughness: 0.6 }),
  bow: new THREE.MeshStandardMaterial({ color: 0x9a6a3a, roughness: 0.7 }),
  bone: new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.55 }),
  rope: new THREE.MeshStandardMaterial({ color: 0xb59a6a, roughness: 1 }),
  hair: new THREE.MeshStandardMaterial({ color: 0x140c06, roughness: 0.75 }),
  wing: new THREE.MeshBasicMaterial({ color: 0xfff6dc, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
};
function G_tentpeg() {
  // Kenite forged iron tent spike (Judges 4:21)
  const spike = new THREE.CylinderGeometry(0.012, 0.032, 0.68, 6).rotateX(Math.PI / 2).translate(0, 0, 0.22).toNonIndexed();
  const point = new THREE.ConeGeometry(0.032, 0.18, 6).rotateX(Math.PI / 2).translate(0, 0, 0.65).toNonIndexed();
  const head = new THREE.CylinderGeometry(0.048, 0.042, 0.06, 8).rotateX(Math.PI / 2).translate(0, 0, -0.14).toNonIndexed();
  return mergeGeometries([spike, point, head]);
}
function G_hammer() {
  // The workman's hammer (Judges 5:26)
  const handle = new THREE.CylinderGeometry(0.02, 0.024, 0.52, 6).rotateX(Math.PI / 2).translate(0, 0, 0.12).toNonIndexed();
  const mallet = new THREE.BoxGeometry(0.12, 0.12, 0.22).translate(0, 0.02, 0.38).toNonIndexed();
  return mergeGeometries([handle, mallet]);
}
function G_staff(len = 1.75) { return new THREE.CylinderGeometry(0.022, 0.03, len, 6).rotateX(Math.PI / 2).translate(0, 0, len * 0.22); }
function G_spear(len = 2.3, r = 0.025, head = 0.28) {
  const sh = new THREE.CylinderGeometry(r, r * 1.2, len, 6).rotateX(Math.PI / 2).translate(0, 0, len * 0.3).toNonIndexed();
  const hd = new THREE.ConeGeometry(r * 3, head, 6).rotateX(Math.PI / 2).translate(0, 0, len * 0.8 + head / 2).toNonIndexed();
  return [sh, hd];
}
function G_crown() {
  const parts = [new THREE.CylinderGeometry(0.118, 0.112, 0.055, 12, 1, true).toNonIndexed()];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2; const f = new THREE.BoxGeometry(0.022, 0.17, 0.006).translate(0, 0.085, 0);
    f.rotateX(-0.22); f.rotateY(-a + Math.PI / 2); f.translate(Math.cos(a) * 0.112, 0.02, Math.sin(a) * 0.112); parts.push(f.toNonIndexed());
  }
  return mergeGeometries(parts);
}
let RN0 = 9; const rnd0 = () => ((RN0 = (RN0 * 16807) % 2147483647) / 2147483647);
function G_cap() {
  // a rounded felt cap with a band (eastern soldiers)
  return merged([new THREE.SphereGeometry(0.122, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(0.98, 1.18, 1.1).translate(0, 1.742, -0.014), new THREE.TorusGeometry(0.118, 0.012, 4, 18).rotateX(Math.PI / 2).scale(0.98, 1, 1.1).translate(0, 1.752, -0.014)]);
}
function G_helmet() {
  // helmet seated above the brow line (origin ~1.755): face stays readable
  const dome = new THREE.SphereGeometry(0.132, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(1, 1.06, 1.1).translate(0, 0.015, -0.008).toNonIndexed();
  const band = new THREE.TorusGeometry(0.13, 0.011, 5, 20).rotateX(Math.PI / 2).scale(1, 1, 1.1).translate(0, 0.012, -0.008).toNonIndexed();
  const crest = new THREE.BoxGeometry(0.024, 0.055, 0.24).translate(0, 0.155, -0.015).toNonIndexed();
  const cheekL = new THREE.BoxGeometry(0.016, 0.11, 0.075).translate(0.118, -0.055, 0.03).toNonIndexed();
  const cheekR = cheekL.clone().translate(-0.236, 0, 0);
  return mergeGeometries([dome, band, crest, cheekL, cheekR]);
}
function G_shield(r = 0.34) { return mergeGeometries([new THREE.CylinderGeometry(r, r, 0.035, 16).toNonIndexed(), new THREE.SphereGeometry(r * 0.22, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.017, 0).toNonIndexed()]); }
function G_jaw() {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.2, -0.07, 0.46, 0.0); s.lineTo(0.5, 0.06); s.lineTo(0.47, 0.1);
  for (let i = 0; i < 6; i++) { const x = 0.44 - i * 0.055; s.lineTo(x, 0.085 + (i % 2) * 0.02); s.lineTo(x - 0.03, 0.06); }
  s.quadraticCurveTo(0.1, 0.05, 0.06, 0.16); s.lineTo(0.0, 0.18); s.lineTo(-0.04, 0.08); s.lineTo(0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false, curveSegments: 4 }); g.translate(0.02, -0.06, -0.0175); g.rotateY(-Math.PI / 2); return g;
}
function G_bow() {
  const arc = new THREE.TorusGeometry(0.5, 0.026, 5, 16, Math.PI * 0.9).rotateZ(Math.PI * 1.05).rotateX(-Math.PI / 2).translate(0, 0, -0.5).toNonIndexed();
  const str = new THREE.CylinderGeometry(0.005, 0.005, 0.98, 3).rotateZ(Math.PI / 2).translate(0, 0, -0.42).toNonIndexed();
  return mergeGeometries([arc, str]);
}
function G_sword() { return mergeGeometries([new THREE.BoxGeometry(0.05, 0.012, 0.62).translate(0, 0, 0.38).toNonIndexed(), new THREE.BoxGeometry(0.2, 0.03, 0.03).translate(0, 0, 0.07).toNonIndexed()]); }
function G_wing(side) {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.3, 0.35, 0.9, 0.75, 1.25, 0.95); s.bezierCurveTo(1.05, 0.55, 1.0, 0.3, 0.85, -0.05);
  s.lineTo(0.75, -0.25); s.lineTo(0.6, -0.12); s.lineTo(0.48, -0.4); s.lineTo(0.35, -0.2); s.lineTo(0.2, -0.45); s.lineTo(0.05, -0.12); s.lineTo(0, 0);
  const g = new THREE.ShapeGeometry(s, 6); g.scale(side, 1, 1); g.rotateY(side * 0.5); return g;
}

// ------------------------------------------------------------------ character factory
let BASE = null, CLIPS = {};
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
// the Universal Base Characters rig uses UE-style bone names; the gear code was written against the old Rigify names
const BONE_ALIAS = { 'DEF-head': 'Head', 'DEF-handR': 'hand_r', 'DEF-handL': 'hand_l', 'DEF-hips': 'pelvis', 'DEF-spine003': 'spine_03', 'DEF-forearmL': 'lowerarm_l', 'DEF-forearmR': 'lowerarm_r', 'DEF-upper_armL': 'upperarm_l', 'DEF-upper_armR': 'upperarm_r' };
let BODY_MAT = null, HAIR_MAT = {}; const SKIN_REF_INV = (() => { const c = new THREE.Color(0xa97250); return new THREE.Color(1 / c.r, 1 / c.g, 1 / c.b); })();
function findBone(root, name) { const n = BONE_ALIAS[name] || name; let b = null; root.traverse(o => { if (o.name === n && (o.isBone || !b)) b = o; }); return b; }
const HMC = {};
function hairMat(src, hex, glow, style) { const k = src.uuid + hex + (glow ? 'g' : '') + (style || ''); if (!HMC[k]) { const m = src.clone(); const c = new THREE.Color(hex); m.color.setRGB(Math.min(1.15, c.r / 0.26), Math.min(1.15, c.g / 0.26), Math.min(1.15, c.b / 0.26)); m.roughness = style === 'curls' || style === 'longcurls' ? 0.82 : style === 'beard' ? 0.9 : style === 'sleek' ? 0.42 : 0.64; m.envMapIntensity = style === 'sleek' ? 0.7 : style ? 0.38 : 0.55; m.side = THREE.DoubleSide; if (glow) { m.emissive = new THREE.Color(0x6a5a30); }
    // styled hair: smooth continuous waves on the sculpted mesh (local
    // -1..1), no overlays/blocky cells — fine curls, beard strand grooves,
    // Deborah long curls, Esther sleek sheen.
    const VERT = {
      curls: 'float cw = 0.5 + 0.5 * sin(position.x * 26.0 + sin(position.y * 19.0) * 2.2 + position.z * 14.0); float cw2 = 0.5 + 0.5 * sin(position.y * 34.0 - position.x * 17.0); transformed += normal * (0.025 + 0.075 * cw + 0.03 * cw2); float fringe = smoothstep(0.15, 0.5, position.z) * (1.0 - smoothstep(0.0, 0.35, position.y)); transformed.y -= 0.11 * fringe * (0.6 + 0.5 * cw); transformed.z += 0.04 * fringe;',
      beard: 'float groove = 0.5 + 0.5 * sin(position.x * 52.0 + position.y * 7.0 + sin(position.y * 13.0) * 1.6); float tip = 1.0 - smoothstep(-0.95, -0.25, position.y); transformed -= normal * groove * 0.055; transformed.y -= tip * (0.03 + 0.075 * groove); transformed.x *= 1.0 - 0.10 * tip * groove;',
      longcurls: 'float lw = 0.5 + 0.5 * sin(position.x * 20.0 + position.y * 15.0 + sin(position.z * 12.0) * 2.0); float lw2 = 0.5 + 0.5 * sin(position.y * 27.0 - position.x * 13.0); transformed += normal * (0.03 + 0.08 * lw + 0.035 * lw2);',
      sleek: 'float sw = 0.5 + 0.5 * sin(position.x * 9.0 + position.y * 4.0); transformed += normal * (0.008 + 0.014 * sw);',
    };
    const FRAG = {
      curls: 'float cc = h21f(floor(vHairP * 30.0)); float cc2 = h21f(floor(vHairP * 58.0) + 2.3); float ring = 0.5 + 0.5 * sin(vHairP.x * 64.0 + vHairP.y * 44.0 + cc * 6.0); diffuseColor.rgb *= 0.86 + 0.2 * cc + 0.08 * cc2 + 0.07 * ring; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.28, 1.04, 0.8), 0.35 * cc);',
      beard: 'float bc = h21f(floor(vec3(vHairP.x * 46.0, vHairP.y * 7.0, vHairP.z * 20.0))); float strand = 0.5 + 0.5 * sin(vHairP.x * 118.0 + vHairP.y * 16.0 + bc * 7.0); float groove = 0.5 + 0.5 * sin(vHairP.x * 52.0 + vHairP.y * 7.0); diffuseColor.rgb *= 0.72 + 0.34 * strand + 0.14 * bc - 0.16 * groove; float grey = step(0.955, h21f(floor(vec3(vHairP.x * 60.0, vHairP.y * 9.0, 3.1)) + 5.1)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.44, 0.42), grey * 0.28);',
      longcurls: 'float lc = h21f(floor(vHairP * 26.0)); float lring = 0.5 + 0.5 * sin(vHairP.x * 52.0 + vHairP.y * 38.0 + lc * 6.0); diffuseColor.rgb *= 0.84 + 0.22 * lc + 0.1 * lring; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.3, 1.02, 0.78), 0.32 * lc);',
      sleek: 'float sheen = 0.5 + 0.5 * sin(vHairP.x * 72.0 + vHairP.y * 10.0); float band = smoothstep(0.25, 0.9, vHairP.y) * (0.5 + 0.5 * sin(vHairP.x * 18.0)); diffuseColor.rgb *= 0.9 + 0.1 * sheen + 0.22 * band;',
    };
    m.onBeforeCompile = (sh) => { sh.uniforms.uRimC = RIM;
      if (style && VERT[style]) {
        sh.vertexShader = 'varying vec3 vHairP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHairP = position;\n ' + VERT[style]);
        sh.fragmentShader = 'varying vec3 vHairP;\nfloat h21f(vec3 q){return fract(sin(dot(q,vec3(12.9898,78.233,37.719)))*43758.5453);}\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n ' + FRAG[style]);
      }
      sh.fragmentShader = 'uniform vec3 uRimC;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uRimC * 0.3 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5);'); };
    m.customProgramCacheKey = () => 'hair-' + (style || 'rim');
    HMC[k] = m; } return HMC[k]; }
function attach(root, boneName, geo, mat, worldPos, opts = {}) {
  const bone = findBone(root, boneName); const m = new THREE.Mesh(geo, mat); m.castShadow = !!opts.shadow;
  m.position.copy(worldPos); if (opts.rot) m.rotation.copy(opts.rot); root.add(m); root.updateMatrixWorld(true); bone.attach(m); return m;
}

// ------------------------------------------------------------------ faces, hair and armour built as geometry on the head and body bones
const MCACHE = {};
function smat(color, rough = 0.7, metal = 0, extra = {}) { const k = color + '|' + rough + '|' + metal + '|' + (extra.key || ''); if (!MCACHE[k]) { const o = Object.assign({ color, roughness: rough, metalness: metal, envMapIntensity: metal > 0.5 ? 0.85 : 0.42 }, extra); delete o.key; MCACHE[k] = new THREE.MeshStandardMaterial(o); } return MCACHE[k]; }
const NI = (g) => (g.index ? g.toNonIndexed() : g);
function merged(list) { const g = mergeGeometries(list.map(NI)); g.computeVertexNormals(); return g; }
const ell = (r, sx, sy, sz, x, y, z, ws = 10, hs = 8) => new THREE.SphereGeometry(r, ws, hs).scale(sx, sy, sz).translate(x, y, z);
function tint(g, hex) { g = NI(g); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g; }

// ------------------------------------------------------------------ phase 2: helmets and headdresses per army (one vertex-coloured mesh per head, so one draw call)
function armyOf(look) {
  if (/^e_/.test(look)) return 'elam'; if (/^m_/.test(look)) return 'moab'; if (/^k_|canaan|sisera/.test(look)) return 'canaan';
  if (/^isr|adino/.test(look)) return 'isr'; if (/^(phil|archer|captain|shield|goliath)$/.test(look)) return 'phil'; return null;
}
const HGC = {};
function lathe(pts, seg = 14) { return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); }
function G_headgear(army, kind, L) {
  const k = army + '|' + kind + '|' + (L.cap || 0) + '|' + (L.metal || 0); if (HGC[k]) return HGC[k];
  const P = [], y0 = 1.712, zc = -0.014, sz = 1.1;
  const at = (g) => g.scale(1, 1, sz).translate(0, y0, zc);
  if (army === 'phil') {
    // the Philistine feathered headdress of the Medinet Habu reliefs: a bronze band with studs and a crown of upright feathers, and a chin strap
    const bronze = L.metal || 0xb4823e;
    P.push(tint(at(new THREE.CylinderGeometry(0.126, 0.122, 0.05, 18, 1, true).translate(0, 0.032, 0)), bronze));
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; P.push(tint(new THREE.SphereGeometry(0.0085, 5, 4).translate(Math.cos(a) * 0.127, y0 + 0.032, zc + Math.sin(a) * 0.127 * sz), 0xe8c070)); }
    const n = kind === 'captain' ? 22 : 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, len = kind === 'captain' ? 0.19 : 0.16;
      const f = new THREE.ConeGeometry(0.017, len, 4).scale(1, 1, 0.28).translate(0, len / 2, 0); f.rotateX(-0.2); f.rotateY(-a + Math.PI / 2);
      f.translate(Math.cos(a) * 0.118, y0 + 0.052, zc + Math.sin(a) * 0.118 * sz); P.push(tint(f, i % 2 ? 0xe9e1cc : kind === 'captain' ? 0xc24a32 : 0xd8c8a4));
    }
    for (const s of [-1, 1]) P.push(tint(new THREE.BoxGeometry(0.008, 0.12, 0.014).rotateZ(s * 0.12).translate(s * 0.108, y0 - 0.055, 0.01), 0x5a3a1e));
  } else if (army === 'moab') {
    // Moab: a tall pointed bronze helmet over an ochre headcloth
    P.push(tint(at(lathe([[0.129, -0.005], [0.131, 0.05], [0.118, 0.12], [0.085, 0.185], [0.04, 0.235], [0.01, 0.262], [0, 0.265]])), L.metal || 0x9a7a4a));
    P.push(tint(at(new THREE.CylinderGeometry(0.136, 0.134, 0.035, 18, 1, true).translate(0, 0.005, 0)), 0xc8962e));
    P.push(tint(new THREE.BoxGeometry(0.2, 0.13, 0.012).translate(0, y0 - 0.06, zc - 0.142), 0xb8862a));
  } else if (army === 'canaan') {
    // Canaan (Jabin's host, men of iron chariots): a rounded iron helmet with a knob and a flared neck guard
    const iron = 0x80848c;
    P.push(tint(at(lathe([[0.13, -0.005], [0.133, 0.06], [0.122, 0.12], [0.092, 0.168], [0.045, 0.198], [0.0, 0.205]])), iron));
    P.push(tint(new THREE.SphereGeometry(0.018, 6, 4).translate(0, y0 + 0.215, zc), 0xc03a2a));
    P.push(tint(at(new THREE.CylinderGeometry(0.133, 0.16, 0.08, 14, 1, true, Math.PI * 0.55, Math.PI * 0.9).translate(0, -0.035, 0)), iron));
    P.push(tint(at(new THREE.CylinderGeometry(0.135, 0.135, 0.016, 18, 1, true).translate(0, 0.0, 0)), 0xb08a4a));
  } else if (army === 'isr') {
    // Israel: a leather helmet with a bronze rim and leather cheek pieces
    const lea = L.cap || 0x6a4a2a;
    P.push(tint(at(new THREE.SphereGeometry(0.13, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 1.08, 1)), lea));
    P.push(tint(at(new THREE.TorusGeometry(0.13, 0.008, 4, 18).rotateX(Math.PI / 2).translate(0, 0.002, 0)), 0xb08a4a));
    P.push(tint(at(new THREE.TorusGeometry(0.0, 0.007, 3, 4)), 0xb08a4a));
    for (const s of [-1, 1]) P.push(tint(new THREE.BoxGeometry(0.014, 0.085, 0.07).rotateZ(s * 0.1).translate(s * 0.122, y0 - 0.045, 0.01), lea));
    P.push(tint(new THREE.BoxGeometry(0.012, 0.012, 0.22).translate(0, y0 + 0.14, zc), 0xb08a4a));
  } else if (army === 'elam') {
    // the host of the four kings (Elam): their felt cap with a gold fillet and two ribbons down the back
    P.push(tint(G_cap(), L.cap || 0x2e2622));
    P.push(tint(new THREE.TorusGeometry(0.121, 0.009, 4, 18).rotateX(Math.PI / 2).scale(0.98, 1, 1.1).translate(0, 1.752, -0.014), 0xe0b850));
    for (const s of [-1, 1]) P.push(tint(new THREE.BoxGeometry(0.026, 0.2, 0.005).rotateZ(s * 0.08).rotateX(-0.12).translate(s * 0.03, 1.66, -0.15), 0xd8a848));
  } else return null;
  const g = merged(P); HGC[k] = g; return g;
}
const HG_MAT = () => smat(0xffffff, 0.48, 0.35, { vertexColors: true, key: 'hg' });
function headgear(root, look, L, kind) {
  if (look === 'lionman') return false;
  const army = armyOf(look); if (!army) return false;
  const g = G_headgear(army, kind, L); if (!g) return false;
  attach(root, 'DEF-head', g, HG_MAT(), new THREE.Vector3(), { shadow: true }); return true;
}
// bronze scale armour for the Philistine heavies (a small canvas pattern, shared)
let SCALE_TEX = null;
function scaleTex() {
  if (SCALE_TEX) return SCALE_TEX; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#b4b4b4'; x.fillRect(0, 0, 128, 128);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let r = -1; r < 5; r++) for (let q = -1; q < 5; q++) {
    const cx = q * 32 + (r % 2 ? 16 : 0), cy = r * 26, tone = 196 + Math.floor(rnd() * 26);
    const g = x.createLinearGradient(cx, cy - 8, cx, cy + 20);
    g.addColorStop(0, `rgb(${tone + 18},${tone + 18},${tone + 18})`); g.addColorStop(0.72, `rgb(${tone},${tone},${tone})`); g.addColorStop(1, `rgb(${tone - 42},${tone - 42},${tone - 42})`);
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 19, 0, Math.PI); x.lineTo(cx - 19, cy - 9); x.closePath(); x.fill();
    x.strokeStyle = 'rgba(52,40,26,.45)'; x.lineWidth = 1.4; x.beginPath(); x.arc(cx, cy, 19, 0.12, Math.PI - 0.12); x.stroke();
    x.strokeStyle = 'rgba(255,244,220,.20)'; x.lineWidth = 1; x.beginPath(); x.moveTo(cx - 12 + rnd() * 8, cy + 3 + rnd() * 9); x.lineTo(cx - 2 + rnd() * 12, cy + 1 + rnd() * 7); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4.5, 1.5); t.colorSpace = THREE.SRGBColorSpace; SCALE_TEX = t; return t;
}
function stripeTex(cols, rep) { const c = document.createElement('canvas'); c.width = 4; c.height = 8 * cols.length; const x = c.getContext('2d'); cols.forEach((s, i) => { x.fillStyle = s; x.fillRect(0, i * 8, 4, 8); }); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, rep); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t; }
function scaleMat(hex) { return smat(hex, 0.47, 0.78, { map: scaleTex(), key: 'scale' }); }

function armourKit(root, kind, L, rnd, look) {
  const bronze = MAT.bronze, leather = MAT.leather, army = armyOf(look || '');
  const metal = army === 'phil' || army === 'canaan' || army === 'moab' ? scaleMat(L.metal || 0xb4823e) : smat(L.metal || 0xb4823e, 0.32, 0.85, { key: 'arm' });
  const heavy = kind === 'goliath' || kind === 'captain' || kind === 'shield' || kind === 'ched' || kind === 'saul' || kind === 'benaiah' || kind === 'barak';
  if (kind === 'phil' || kind === 'archer' || kind === 'servant' || kind === 'isr' || heavy) {
    // banded corslet over the tunic (Philistine warriors of the Medinet Habu reliefs wear horizontal bands)
    const bands = []; for (let i = 0; i < 5; i++) bands.push(new THREE.CylinderGeometry(0.168 - i * 0.004, 0.172 - i * 0.004, 0.06, 16, 1, true).scale(1, 1, 0.88).translate(0, 1.04 + i * 0.075, -0.012));
    attach(root, 'DEF-spine003', merged(bands), heavy ? metal : leather, new THREE.Vector3(), { shadow: true });
    // shoulder guards
    const pr = kind === 'goliath' ? 0.108 : 0.085, px = kind === 'goliath' ? 0.23 : 0.215;
    attach(root, 'DEF-upper_armL', new THREE.SphereGeometry(pr, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1.1, 0.7, 1.05).rotateZ(-0.35).translate(px, 1.47, -0.03), heavy ? metal : leather, new THREE.Vector3(), { shadow: true });
    attach(root, 'DEF-upper_armR', new THREE.SphereGeometry(pr, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1.1, 0.7, 1.05).rotateZ(0.35).translate(-px, 1.47, -0.03), heavy ? metal : leather, new THREE.Vector3(), { shadow: true });
  }
  if (heavy) {
    // bronze breastplate with a raised boss, and a cloak hanging from the shoulders
    attach(root, 'DEF-spine003', merged([new THREE.CylinderGeometry(kind === 'goliath' ? 0.198 : 0.178, kind === 'goliath' ? 0.188 : 0.17, 0.3, 18, 1, true, -1.15, 2.3).scale(1, 1, 0.92).translate(0, 1.29, -0.004), ell(0.04, 1, 1, 0.4, 0, 1.3, kind === 'goliath' ? 0.175 : 0.155)]), metal, new THREE.Vector3(), { shadow: true });
    const cloakC = L.cloak || 0x5a1a14;
    const cl = new THREE.CylinderGeometry(0.19, 0.3, kind === 'goliath' || kind === 'ched' || kind === 'saul' ? 0.95 : 0.8, 20, 4, true, Math.PI - 1.35, 2.7);
    const p = cl.attributes.position; for (let i = 0; i < p.count; i++) { const yy = p.getY(i), xx = p.getX(i), zz = p.getZ(i), aa = Math.atan2(zz, xx), ff = THREE.MathUtils.clamp(0.5 - yy / (kind === 'goliath' || kind === 'ched' || kind === 'saul' ? 0.95 : 0.8), 0, 1), fo = 1 + Math.sin(aa * 9) * 0.05 * ff; p.setX(i, xx * fo); p.setZ(i, zz * fo - 0.03 - (0.4 - yy) * 0.06); if (ff > 0.98) p.setY(i, yy + Math.sin(aa * 7) * 0.025); } cl.computeVertexNormals();
    cl.translate(0, 1.45 - (kind === 'goliath' || kind === 'ched' || kind === 'saul' ? 0.475 : 0.4), 0);
    attach(root, 'DEF-spine003', cl, smat(cloakC, 0.95, 0, { side: THREE.DoubleSide, key: 'cloak' }), new THREE.Vector3(), { shadow: true });
    // bracers
    attach(root, 'DEF-forearmL', new THREE.CylinderGeometry(0.042, 0.04, 0.12, 10, 1, true).rotateZ(Math.PI / 2).translate(0.62, 1.45, -0.02), metal, new THREE.Vector3());
    attach(root, 'DEF-forearmR', new THREE.CylinderGeometry(0.042, 0.04, 0.12, 10, 1, true).rotateZ(Math.PI / 2).translate(-0.62, 1.45, -0.02), metal, new THREE.Vector3());
  }
  if (kind === 'goliath') {
    // 1 Sam 17:6: "a target of brass between his shoulders" (a bronze javelin slung across the back)
    attach(root, 'DEF-spine003', merged([new THREE.CylinderGeometry(0.018, 0.018, 1.1, 8).rotateZ(0.85).translate(0, 1.25, -0.2), new THREE.ConeGeometry(0.034, 0.16, 8).rotateZ(0.85).translate(-0.47, 1.68, -0.2)]), bronze, new THREE.Vector3(), { shadow: true });
    // horsehair crest on the helmet
    attach(root, 'DEF-head', new THREE.BoxGeometry(0.026, 0.07, 0.25).translate(0, 1.925, -0.03), smat(0x7a1a10, 1), new THREE.Vector3(), { shadow: true });
  }
  if (kind === 'samson') {
    attach(root, 'DEF-forearmL', new THREE.CylinderGeometry(0.044, 0.042, 0.1, 10, 1, true).rotateZ(Math.PI / 2).translate(0.6, 1.45, -0.02), bronze, new THREE.Vector3());
    attach(root, 'DEF-forearmR', new THREE.CylinderGeometry(0.044, 0.042, 0.1, 10, 1, true).rotateZ(Math.PI / 2).translate(-0.6, 1.45, -0.02), bronze, new THREE.Vector3());
  }
  if (kind === 'abram') {
    // a travelling cloak over the shoulders, a quiver on the back, bronze bracers
    const cl = new THREE.CylinderGeometry(0.19, 0.3, 0.9, 20, 4, true, Math.PI - 1.4, 2.8); const p = cl.attributes.position; for (let i = 0; i < p.count; i++) { const yy = p.getY(i), xx = p.getX(i), zz = p.getZ(i), aa = Math.atan2(zz, xx), ff = THREE.MathUtils.clamp(0.5 - yy / 0.9, 0, 1), fo = 1 + Math.sin(aa * 9) * 0.05 * ff; p.setX(i, xx * fo); p.setZ(i, zz * fo - 0.03 - (0.45 - yy) * 0.06); if (ff > 0.98) p.setY(i, yy + Math.sin(aa * 7) * 0.025); } cl.computeVertexNormals();
    cl.translate(0, 1.0, 0); attach(root, 'DEF-spine003', cl, smat(L.cloak, 0.95, 0, { side: THREE.DoubleSide, key: 'cloak' }), new THREE.Vector3(), { shadow: true });
    attach(root, 'DEF-spine003', merged([new THREE.CylinderGeometry(0.04, 0.034, 0.42, 8).rotateZ(-0.35).translate(0.07, 1.2, -0.19), new THREE.CylinderGeometry(0.005, 0.005, 0.14, 3).rotateZ(-0.35).translate(0.15, 1.43, -0.19)]), leather, new THREE.Vector3(), { shadow: true });
    for (const s of ['L', 'R']) attach(root, 'DEF-forearm' + s, new THREE.CylinderGeometry(0.044, 0.042, 0.1, 10, 1, true).rotateZ(Math.PI / 2).translate((s === 'L' ? 1 : -1) * 0.6, 1.45, -0.02), bronze, new THREE.Vector3());
  }
  if (kind === 'ched' || kind === 'saul') {
    // the king of Elam (and King Saul): a tall gold crown and a royal cloak over bronze
    const pts = [new THREE.CylinderGeometry(0.118, 0.112, 0.13, 16, 1, true).translate(0, 1.83, -0.012)];
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; pts.push(new THREE.ConeGeometry(0.022, 0.09, 4).translate(Math.cos(a) * 0.112, 1.94, Math.sin(a) * 0.112 - 0.012)); }
    attach(root, 'DEF-head', merged(pts), smat(0xe8b848, 0.25, 1.0, { key: 'gold' }), new THREE.Vector3(), { shadow: true });
  }
  if (kind === 'egypt') {
    // the Egyptian: a broad collar of gold and blue, a striped linen headcloth with lappets, gold armlets
    attach(root, 'DEF-spine003', new THREE.CylinderGeometry(0.12, 0.245, 0.1, 18, 1, true).translate(0, 1.5, -0.005), smat(0xffffff, 0.4, 0.55, { side: THREE.DoubleSide, map: stripeTex(['#e8b848', '#1f4f9e', '#e8b848', '#b8402e', '#e8b848', '#2f7a6a'], 1), key: 'collar2' }), new THREE.Vector3(), { shadow: true });
    attach(root, 'DEF-spine003', new THREE.CylinderGeometry(0.205, 0.25, 0.035, 18, 1, true).translate(0, 1.45, -0.005), smat(0xe8b848, 0.25, 1.0, { side: THREE.DoubleSide, key: 'gold2' }), new THREE.Vector3());
    const cloth = smat(0xffffff, 0.8, 0, { side: THREE.DoubleSide, map: stripeTex(['#2a4f9a', '#e8cc78'], 7), key: 'nemes2' }), band = smat(0x2a5aa8, 0.7, 0, { key: 'nemesb' });
    attach(root, 'DEF-head', merged([new THREE.SphereGeometry(0.128, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1.05, 1.08, 1.12).translate(0, 1.72, -0.02), new THREE.BoxGeometry(0.07, 0.24, 0.02).translate(0.105, 1.6, 0.04), new THREE.BoxGeometry(0.07, 0.24, 0.02).translate(-0.105, 1.6, 0.04), new THREE.CylinderGeometry(0.06, 0.1, 0.22, 8, 1, true).translate(0, 1.6, -0.1)]), cloth, new THREE.Vector3(), { shadow: true });
    attach(root, 'DEF-head', new THREE.TorusGeometry(0.128, 0.01, 4, 18).rotateX(Math.PI / 2).scale(1.05, 1, 1.12).translate(0, 1.745, -0.02), band, new THREE.Vector3());
    for (const s of ['L', 'R']) attach(root, 'DEF-upper_arm' + s, new THREE.CylinderGeometry(0.05, 0.05, 0.05, 10, 1, true).rotateZ(Math.PI / 2).translate((s === 'L' ? 1 : -1) * 0.36, 1.45, -0.02), smat(0xe8b848, 0.25, 1.0, { key: 'gold' }), new THREE.Vector3());
  }
  if (kind === 'woman' && look === 'deborah') {
    // Deborah, translated: curly silhouette visible, woven headband,
    // warm layered shawl. No felt/glasses/phone.
    attach(root, 'DEF-head', new THREE.TorusGeometry(0.104, 0.009, 6, 22).rotateX(Math.PI / 2 - 0.10).scale(0.98, 1, 1.08).translate(0, 1.758, -0.012), smat(0xa8542c, 0.92, 0, { key: 'deb-band' }), new THREE.Vector3(), { shadow: true });
    attach(root, 'DEF-head', new THREE.TorusGeometry(0.105, 0.004, 4, 22).rotateX(Math.PI / 2 - 0.10).scale(0.98, 1, 1.08).translate(0, 1.747, -0.012), smat(0xc89858, 0.6, 0.35, { key: 'deb-band-trim' }), new THREE.Vector3());
    const shawl = new THREE.CylinderGeometry(0.185, 0.30, 0.52, 22, 3, true, Math.PI - 1.95, 3.9);
    { const pp = shawl.attributes.position; for (let i = 0; i < pp.count; i++) { const yy = pp.getY(i), xx = pp.getX(i), zz = pp.getZ(i), aa = Math.atan2(zz, xx), ff = THREE.MathUtils.clamp(0.5 - yy / 0.52, 0, 1), fo = 1 + Math.sin(aa * 10) * 0.045 * ff; pp.setX(i, xx * fo); pp.setZ(i, zz * fo - 0.02 - ff * 0.035); if (ff > 0.97) pp.setY(i, yy + Math.sin(aa * 8) * 0.02); } shawl.computeVertexNormals(); }
    shawl.translate(0, 1.27, -0.01);
    attach(root, 'DEF-spine003', shawl, smat(L.veil || 0xe3d3ae, 0.96, 0, { side: THREE.DoubleSide, key: 'deb-shawl' }), new THREE.Vector3(), { shadow: true });
    attach(root, 'DEF-spine003', new THREE.TorusGeometry(0.20, 0.010, 5, 24).rotateX(Math.PI / 2).scale(1, 1, 0.86).translate(0, 1.045, -0.005), smat(0xc46a34, 0.9, 0, { key: 'deb-waist' }), new THREE.Vector3());
  } else if (kind === 'woman' && look === 'esther') {
    // Esther, translated: sleek hair, low gold circlet, layered mantle,
    // gold collar/jewellery. No modern fashion/veil cap/weapon.
    const gold = smat(0xc89840, 0.5, 0.85, { key: 'est-gold' });
    attach(root, 'DEF-head', merged([new THREE.CylinderGeometry(0.112, 0.110, 0.026, 22, 1, true).translate(0, 1.778, -0.012), ...Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - 0.5) * 2.4; return new THREE.ConeGeometry(0.008, 0.024, 5).translate(Math.sin(a) * 0.117, 1.800, Math.cos(a) * 0.117 - 0.012); })]), gold, new THREE.Vector3(), { shadow: true });
    attach(root, 'DEF-head', new THREE.SphereGeometry(0.013, 8, 6).scale(1, 1.35, 0.6).translate(0, 1.778, 0.112), smat(0x7a1e3a, 0.25, 0.2, { key: 'est-gem' }), new THREE.Vector3());
    for (const sx of [-1, 1]) attach(root, 'DEF-head', merged([new THREE.SphereGeometry(0.009, 6, 5).translate(sx * 0.092, 1.678, 0.005), new THREE.ConeGeometry(0.008, 0.032, 6).rotateX(Math.PI).translate(sx * 0.092, 1.652, 0.005)]), gold, new THREE.Vector3());
    attach(root, 'DEF-spine003', new THREE.CylinderGeometry(0.098, 0.15, 0.065, 22, 1, true).scale(1, 1, 0.88).translate(0, 1.50, -0.005), gold, new THREE.Vector3(), { shadow: true });
    const mantle = new THREE.CylinderGeometry(0.20, 0.345, 0.86, 24, 4, true, Math.PI - 1.8, 3.6);
    { const pp = mantle.attributes.position; for (let i = 0; i < pp.count; i++) { const yy = pp.getY(i), xx = pp.getX(i), zz = pp.getZ(i), aa = Math.atan2(zz, xx), ff = THREE.MathUtils.clamp(0.5 - yy / 0.86, 0, 1), fo = 1 + Math.sin(aa * 9) * 0.05 * ff; pp.setX(i, xx * fo); pp.setZ(i, zz * fo - 0.025 - ff * 0.05); if (ff > 0.97) pp.setY(i, yy + Math.sin(aa * 7) * 0.024); } mantle.computeVertexNormals(); }
    mantle.translate(0, 1.06, -0.01);
    attach(root, 'DEF-spine003', mantle, smat(L.veil || 0x4a1e52, 0.94, 0, { side: THREE.DoubleSide, key: 'est-mantle' }), new THREE.Vector3(), { shadow: true });
  } else if (kind === 'woman') {
    // a head covering over the long hair
    attach(root, 'DEF-head', new THREE.SphereGeometry(0.135, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(1.02, 1.12, 1.12).translate(0, 1.71, -0.03), smat(L.veil || 0xe8dcc4, 0.95, 0, { side: THREE.DoubleSide, key: 'veil' }), new THREE.Vector3(), { shadow: true });
    attach(root, 'DEF-spine003', new THREE.CylinderGeometry(0.15, 0.26, 0.55, 12, 1, true, Math.PI - 1.2, 2.4).translate(0, 1.32, -0.03), smat(L.veil || 0xe8dcc4, 0.95, 0, { side: THREE.DoubleSide, key: 'veil' }), new THREE.Vector3(), { shadow: true });
  }
  if (kind === 'captive') {
    // bound: rope about the arms and body
    for (const y of [1.12, 1.26]) attach(root, 'DEF-spine003', new THREE.TorusGeometry(0.205, 0.018, 4, 18).rotateX(Math.PI / 2).scale(1, 1, 0.85).translate(0, y, -0.01), MAT.rope, new THREE.Vector3());
  }
  if (kind === 'david') {
    // a sheepskin over one shoulder, and the shepherd's bag strap
    attach(root, 'DEF-spine003', new THREE.CylinderGeometry(0.175, 0.18, 0.11, 14, 1, true).rotateZ(0.6).scale(1, 1, 0.9).translate(0, 1.3, -0.01), smat(0xe8dcc4, 1), new THREE.Vector3(), { shadow: true });
  }
}

// ------------------------------------------------------------------ phase 2: batch each character's rigid gear (armour, belts, caps, helmets, guards…) into at most three skinned,
// vertex-coloured meshes on the character's own skeleton (metal / half-metal / cloth), so a soldier costs a handful of draw calls instead of a dozen, and the shadow pass shrinks with it
const _mgM = new THREE.Matrix4(), _mgB = new THREE.Matrix4();
function mergeGear(a) {
  if (a.kind === 'angel') return;
  let body = null; a.root.traverse(o => { if (o.isSkinnedMesh && o.name === 'SuperHero_Male') body = o; }); if (!body) return;
  const keep = new Set();
  for (const v of Object.values(a)) { if (v && v.isObject3D) keep.add(v); else if (Array.isArray(v)) v.forEach(x => { if (x && x.isObject3D) keep.add(x); else if (x && x.m && x.m.isObject3D) keep.add(x.m); else if (Array.isArray(x)) x.forEach(y => y && y.isObject3D && keep.add(y)); }); }
  const sk = body.skeleton, idx = new Map(sk.bones.map((b, i) => [b, i])), invBind = body.bindMatrix.clone().invert();
  const B = [[], [], []], MB = new Map();
  a.root.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || keep.has(o) || !o.parent || !idx.has(o.parent) || o.children.length || !o.visible) return;
    const m = o.material; if (!m || Array.isArray(m) || m.type !== 'MeshStandardMaterial' || m.alphaMap || m.normalMap || m.transparent || m.hasOwnProperty('onBeforeCompile') || m.emissiveIntensity * (m.emissive.r + m.emissive.g + m.emissive.b) > 0.01) return;
    const g0 = o.geometry; if (!g0 || !g0.attributes.position || g0.morphAttributes.position) return;
    if (m.map) { if (!g0.attributes.uv) return; let e = MB.get(m); if (!e) MB.set(m, e = []); e.push(o); return; }
    B[m.metalness >= 0.6 ? 0 : m.metalness >= 0.2 ? 1 : 2].push(o);
  });
  const FINISH = [[0.33, 0.85], [0.45, 0.4], [0.85, 0]];
  const jobs = B.map((list, k) => [list, k, null]); for (const [m, list] of MB) jobs.push([list, 'm', m]);
  jobs.forEach(([list, k, mapMat]) => {
    if (list.length < 2) return;
    const geos = list.map(o => {
      const bi = idx.get(o.parent); o.updateMatrix();
      _mgB.copy(sk.boneInverses[bi]).invert(); _mgM.multiplyMatrices(invBind, _mgB).multiply(o.matrix);
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.morphAttributes = {};
      for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'color' && !(mapMat && n === 'uv')) g.deleteAttribute(n);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(_mgM);
      const cnt = g.attributes.position.count;
      if (mapMat) { if (g.attributes.color) g.deleteAttribute('color'); }
      else { const c = o.material.color, col = new Float32Array(cnt * 3), ca = o.material.vertexColors && g.attributes.color;
      for (let i = 0; i < cnt; i++) col.set(ca ? [ca.getX(i) * c.r, ca.getY(i) * c.g, ca.getZ(i) * c.b] : [c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
      const si = new Uint16Array(cnt * 4), sw = new Float32Array(cnt * 4); for (let i = 0; i < cnt; i++) { si[i * 4] = bi; sw[i * 4] = 1; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      return g;
    });
    const mg = mergeGeometries(geos); if (!mg) return;
    const mat = mapMat || smat(0xffffff, FINISH[k][0], FINISH[k][1], { vertexColors: true, side: THREE.DoubleSide, key: 'mgs' });
    const mesh = new THREE.SkinnedMesh(mg, mat); mesh.name = 'gear' + k; mesh.castShadow = list.some(o => o.castShadow); mesh.frustumCulled = false;
    body.parent.add(mesh); mesh.bind(sk, body.bindMatrix);
    for (const o of list) o.parent.remove(o);
  });
}

// Actor teardown: removing from the scene does not free GPU buffers.
// Dispose only per-actor geometry/material/skeleton resources; shared
// BASE, MAT, smat/hair caches, headgear, blob and tell resources stay.
let _sharedActorGeo=null,_sharedActorMat=null;
function disposeOwned(root){
  if(!root)return;
  if(!_sharedActorGeo){_sharedActorGeo=new Set();_sharedActorMat=new Set();
    if(typeof BASE!=='undefined'&&BASE)BASE.traverse(o=>{if(o.geometry)_sharedActorGeo.add(o.geometry);for(const m of[].concat(o.material||[]))_sharedActorMat.add(m);});}
  for(const m of Object.values(typeof MAT!=='undefined'?MAT:{}))_sharedActorMat.add(m);
  for(const m of Object.values(typeof MCACHE!=='undefined'?MCACHE:{}))_sharedActorMat.add(m);
  for(const m of Object.values(typeof HMC!=='undefined'?HMC:{}))_sharedActorMat.add(m);
  for(const g of Object.values(typeof HGC!=='undefined'?HGC:{}))_sharedActorGeo.add(g);
  if(typeof _BG!=='undefined'&&_BG)_sharedActorGeo.add(_BG);
  if(typeof _BM!=='undefined'&&_BM)_sharedActorMat.add(_BM);
  if(typeof TELL_GEO!=='undefined')for(const g of TELL_GEO)if(g)_sharedActorGeo.add(g);
  if(typeof LIONMAT!=='undefined')for(const m of Object.values(LIONMAT))_sharedActorMat.add(m);
  const seenG=new Set(),seenM=new Set(),seenS=new Set();
  root.traverse(o=>{
    if(o.isInstancedMesh&&o.dispose)o.dispose();
    if(o.geometry&&!o.isSprite&&!_sharedActorGeo.has(o.geometry)&&!seenG.has(o.geometry)){seenG.add(o.geometry);o.geometry.dispose();}
    for(const m of[].concat(o.material||[]))if(m&&!_sharedActorMat.has(m)&&!seenM.has(m)){seenM.add(m);m.dispose();}
    if(o.isSkinnedMesh&&o.skeleton&&!seenS.has(o.skeleton)){seenS.add(o.skeleton);o.skeleton.dispose();}
  });
  if(root.parent)root.parent.remove(root);else scene.remove(root);
}
class Actor {
  constructor(kind, scale = 1, look) {
    this.kind = kind; this.look = look || kind; this.hp = this.maxHp = 100; // never hp-less (NaN = immortal)
    const root = SkeletonUtils.clone(BASE);
    root.updateMatrixWorld(true);
    const L0base = LOOKS[this.look], hairs = {};
    const vSeed=((Actor.n=(Actor.n||0)+1)*2654435761>>>0); const vr=k=>(((vSeed>>>(k*5))&31)/31-.5);
    const jitter=(hex,h,l)=>{const c=new THREE.Color(hex);c.offsetHSL(h*vr(1),.025*vr(2),l*vr(3));return c.getHex()};
    const L0={...L0base,skin:jitter(L0base.skin,.012,.045),tunic:jitter(L0base.tunic,.025,.055),hair:jitter(L0base.hair,.01,.035),trim:jitter(L0base.trim,.02,.04)};
    this.variation={seed:vSeed,build:1+vr(4)*.09,height:1+vr(5)*.035,beard:1+vr(6)*.26,accessory:vSeed%3,face:1+vr(2)*.06,locks:2+(vSeed%3),cloak:vSeed%4===0};
    if (/^(david|goliath|deborah|esther)$/.test(this.look)) Object.assign(this.variation, { build: 1, height: 1, beard: 1, accessory: -1, face: 1, cloak: false });
    this.mat = paintMat(L0);
    faceSetup(this, this.look, /^(e_|m_|k_)|phil|archer|captain|shield|goliath|ched|egypt|canaan|sisera|lionman/.test(this.look)); this.mat.userData.fu = this.fu;
    if (L0.stub === undefined && (/woman|deborah|jael|esther|angel|captive/.test(this.look) || kind === 'angel')) this.mat.userData.u.uStub.value = 0; else if (L0.stub === undefined && this.look === 'david') this.mat.userData.u.uStub.value = 0.22;
    kind = L0.gear || kind; // gear and costume follow the look; this.kind drives the AI
    root.traverse(o => {
      if (!o.isMesh) return; o.frustumCulled = false;
      if (o.name === 'SuperHero_Male') { o.material = this.mat; o.castShadow = true; }
      else if (o.name === 'Eyebrows' && (HD & 4)) { o.visible = false; }
      else if (o.name === 'Eyebrows') { o.material = faceMat(hairMat(o.material, L0.hair, kind === 'angel'), 'brows', this, false); o.material.color.multiplyScalar(L0.youth ? 0.62 : L0.rugged ? 1.12 : /^(deborah|esther|woman)/.test(this.look) ? 0.72 : 1.05); o.material.roughness = 0.95; }
      else if (o.name === 'Eyes') { o.material = faceMat(o.material, 'eyes', this, true); if('roughness' in o.material)o.material.roughness=.16; if('envMapIntensity' in o.material)o.material.envMapIntensity=1.35; }
      else if (/^HAIR_/.test(o.name)) hairs[o.name.slice(5)] = o;
    });
    // gear, placed in world space at bind (T) pose then parented to bones
    const hR = findBone(root, 'DEF-handR'), hL = findBone(root, 'DEF-handL'), head = findBone(root, 'DEF-head');
    const hRp = hR.getWorldPosition(new THREE.Vector3()), hLp = hL.getWorldPosition(new THREE.Vector3()), hp = head.getWorldPosition(new THREE.Vector3());
    const grip = hRp.clone().add(new THREE.Vector3(Math.sign(hRp.x) * 0.06, -0.01, 0.02));
    this.handR = hR; this.head = head; this.hips = findBone(root, 'DEF-hips');
    // modelled hair and beard (Quaternius Universal Base Characters), tinted per character and carried on the head bone
    for (const [nm, h] of Object.entries(hairs)) {
      const keep = nm === L0.hairStyle || (nm === 'Buzzed' && L0.hairStyle === 'Long') || (nm === 'Beard' && L0.beardS);
      if (!keep || (HD & 2 && nm === 'Long') || (HD & 8 && nm === 'Buzzed')) { h.parent.remove(h); continue; }
      const hairStyle = nm === 'Beard' && L0.rugged ? 'beard' : L0.youth && nm === L0.hairStyle ? 'curls' : this.look === 'deborah' && nm === 'Long' ? 'longcurls' : this.look === 'esther' && nm === 'Long' ? 'sleek' : null;
      h.material = hairMat(h.material, nm === 'Beard' && L0.beardC ? L0.beardC : L0.hair, kind === 'angel', hairStyle); h.castShadow = true;
      if (L0.youth && nm === L0.hairStyle) { h.scale.x *= 1.24; h.scale.y *= 1.13; h.scale.z *= 1.23; h.position.y -= 0.002; h.position.z += 0.012; }
      if (this.look === 'deborah' && nm === 'Long') { h.scale.x *= 1.18; h.scale.y *= 1.05; h.scale.z *= 1.14; }
      if (this.look === 'esther' && nm === 'Long') { h.scale.x *= 0.93; h.scale.y *= 1.03; h.scale.z *= 0.95; h.position.z -= 0.006; }
      if (nm === 'Beard' && L0.beardS !== 1) { const s = L0.beardS*this.variation.beard; h.scale.y *= s; h.scale.z *= 1 + (s - 1) * 0.22; if (L0.rugged) h.scale.x *= 1.14; h.position.y -= 0.055 * (s - 1); h.position.z += 0.008 * (s - 1); }
      head.attach(h);
    }
    if (kind === 'david' || kind === 'benaiah') {
      this.weapon = attach(root, 'DEF-handR', G_staff(1.7), MAT.wood, grip, { shadow: true });
      attach(root, 'DEF-hips', new THREE.SphereGeometry(0.075, 8, 6).scale(1, 1.2, 0.7), MAT.leather, new THREE.Vector3(0.17, 0.9, 0.05));
      this.stoneInHand = attach(root, 'DEF-handL', new THREE.SphereGeometry(0.035, 6, 4), MAT.stone, hLp.clone().add(new THREE.Vector3(0.05, -0.03, 0.03)));
    } else if (kind === 'phil' || kind === 'captain') {
      this.weapon = attach(root, 'DEF-handR', mergeGeometries(G_spear(kind === 'captain' ? 1.3 : 2.2, 0.022, kind === 'captain' ? 0.6 : 0.26)), kind === 'captain' ? MAT.iron : MAT.wood, grip, { shadow: true });
      if (!headgear(root, this.look, L0, kind)) { if (L0.cap) attach(root, 'DEF-head', G_cap(), smat(L0.cap, 0.9, 0, { key: 'cap' }), new THREE.Vector3(), { shadow: true }); else attach(root, 'DEF-head', G_crown(), MAT.reed, new THREE.Vector3(0, 1.765, -0.01)); }
      attach(root, 'DEF-handL', G_shield(0.3), MAT.bronze, hLp.clone().add(new THREE.Vector3(-0.12 * Math.sign(hLp.x), 0.07, 0)), { shadow: true });
    } else if (kind === 'egypt') {
      // "a spear like a weaver's beam" (1 Chr 11:23)
      this.weapon = attach(root, 'DEF-handR', mergeGeometries(G_spear(3.2, 0.055, 0.5)), MAT.wood, grip, { shadow: true });
    } else if (kind === 'goliath') {
      { const [shaft, head] = G_spear(1.5, 0.022, 0.22); this.weapon = attach(root, 'DEF-handR', shaft, MAT.wood, grip, { shadow: true }); attach(root, 'DEF-handR', head, smat(0x7a6a55, 0.45, 0.85, { key: 'gol-spearhead' }), grip, { shadow: true }); } // at 2.25x boss scale: ~3.4 m spear, not a log
      attach(root, 'DEF-head', merged([G_helmet(), ...Array.from({ length: 9 }, (_, i) => { const a = (i - 4) * 0.2; return new THREE.ConeGeometry(0.014, 0.1, 4).scale(1, 1, 0.3).translate(0, 0.05, 0).rotateX(-0.25 + a * 0.4).translate(0, 0.165, -0.02 + a * 0.05); })]), MAT.bronze, new THREE.Vector3(0, 1.755, -0.005));
      attach(root, 'DEF-handL', G_shield(0.33), MAT.bronze, hLp.clone().add(new THREE.Vector3(-0.15 * Math.sign(hLp.x), 0.07, 0)), { shadow: true });
} else if (kind === 'samson') {
      this.weapon = attach(root, 'DEF-handR', G_jaw(), MAT.bone, grip, { shadow: true }); this.weapon.visible = false;
      // the seven locks of his head (Judges 16:13)
      this.locks = [];
      for (let i = 0; i < 7; i++) {
        const a = (i / 6 - 0.5) * 2.5, len = 0.4 + (i % 2) * 0.08 + (3 - Math.abs(i - 3)) * 0.03;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.012, len, 5).translate(0, -len / 2, 0), MAT.hair); m.castShadow = true;
        m.position.set(Math.sin(a) * 0.1, 1.72, -Math.cos(a) * 0.085); m.rotation.set(0.32 * Math.cos(a), 0, 0.4 * Math.sin(a));
        root.add(m); root.updateMatrixWorld(true); head.attach(m); this.locks.push({ m, rx: m.rotation.x, rz: m.rotation.z, ph: i * 1.3 }); if (HD & 1) m.visible = false;
      }
      // the two new cords (Judges 15:13)
      this.cords = [1.12, 1.27, 1.42].map(y => attach(root, 'DEF-spine003', new THREE.TorusGeometry(0.31, 0.024, 4, 18).rotateX(Math.PI / 2), MAT.rope, new THREE.Vector3(0, y, 0.0)));
      this.cords.forEach(c => c.visible = false);
      this.armBones = ['DEF-upper_armL', 'DEF-upper_armR', 'DEF-forearmL', 'DEF-forearmR'].map(n => { const b = findBone(root, n); return b ? [b, b.quaternion.clone()] : null; }).filter(Boolean);
      this.poseW = 0; this.poseT = 0;
    } else if (kind === 'archer') {
      this.weapon = attach(root, 'DEF-handL', G_bow(), MAT.bow, hLp.clone().add(new THREE.Vector3(-0.04 * Math.sign(hLp.x), 0, 0.02)), { shadow: true });
      if (!headgear(root, this.look, L0, kind)) { if (L0.cap) attach(root, 'DEF-head', G_cap(), smat(L0.cap, 0.9, 0, { key: 'cap' }), new THREE.Vector3(), { shadow: true }); else attach(root, 'DEF-head', G_crown(), MAT.reed, new THREE.Vector3(0, 1.765, -0.01)); }
    } else if (kind === 'shield') {
      this.weapon = attach(root, 'DEF-handR', G_sword(), MAT.iron, grip, { shadow: true });
      if (!headgear(root, this.look, L0, kind)) attach(root, 'DEF-head', G_helmet(), MAT.bronze, new THREE.Vector3(0, 1.755, -0.005));
      this.shieldMesh = attach(root, 'DEF-spine003', mergeGeometries([new THREE.BoxGeometry(0.62, 0.98, 0.05).toNonIndexed(), new THREE.SphereGeometry(0.09, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(0, 0.05, 0.02).toNonIndexed()]).rotateY(0.3), MAT.bronze, new THREE.Vector3(Math.sign(hLp.x) * 0.2, 1.08, 0.3), { shadow: true }); // tower shield carried before the body
    } else if (kind === 'gideon') {
      this.weapon = attach(root, 'DEF-handR', G_sword().scale(1.15, 1.15, 1.25), MAT.iron, grip, { shadow: true });
      const tp = hLp.clone().add(new THREE.Vector3(-0.02 * Math.sign(hLp.x), 0, 0.02));
      attach(root, 'DEF-handL', new THREE.CylinderGeometry(0.022, 0.03, 0.62, 5).rotateX(Math.PI / 2 - 0.75).translate(0, 0.12, 0.18), MAT.wood, tp);
      const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd0a0 }));
      fl.center.set(0.5, 0.1); fl.scale.set(0.28, 0.52, 1); fl.position.copy(tp).add(new THREE.Vector3(0, 0.34, 0.41)); root.add(fl); root.updateMatrixWorld(true); hL.attach(fl); this.flame = fl;
      // The earthenware pitcher slung on the hip
      attach(root, 'DEF-hips', new THREE.CylinderGeometry(0.12, 0.14, 0.28, 8).translate(-0.18, 0.9, 0), MAT.stone, new THREE.Vector3(), { shadow: true });
    } else if (kind === 'joshua') {
      this.weapon = attach(root, 'DEF-handR', G_sword().scale(1.22, 1.22, 1.3), MAT.iron, grip, { shadow: true });
      attach(root, 'DEF-spine003', G_bow().rotateY(Math.PI / 2).rotateZ(0.5).translate(-0.02, 1.32, -0.18), MAT.bow, new THREE.Vector3(), { shadow: true });
      attach(root, 'DEF-hips', new THREE.TorusGeometry(0.11, 0.026, 6, 16, Math.PI * 0.85).rotateZ(0.6).translate(0.18, 0.95, 0.08), MAT.bone, new THREE.Vector3(), { shadow: true });
    } else if (kind === 'abram' || kind === 'barak') {
      this.weapon = attach(root, 'DEF-handR', G_sword().scale(1.15, 1.15, 1.25), MAT.iron, grip, { shadow: true });
      // the bow slung across the back
      attach(root, 'DEF-spine003', G_bow().rotateY(Math.PI / 2).rotateZ(0.5).translate(-0.02, 1.32, -0.18), MAT.bow, new THREE.Vector3(), { shadow: true });
    } else if (kind === 'servant') {
      this.weapon = attach(root, 'DEF-handR', rnd0() < 0.5 ? G_sword() : mergeGeometries(G_spear(1.9, 0.02, 0.24)), rnd0() < 0.5 ? MAT.iron : MAT.wood, grip, { shadow: true });
      // a torch in the other hand (the night attack)
      const tp = hLp.clone().add(new THREE.Vector3(-0.02 * Math.sign(hLp.x), 0, 0.02));
      attach(root, 'DEF-handL', new THREE.CylinderGeometry(0.022, 0.03, 0.62, 5).rotateX(Math.PI / 2 - 0.75).translate(0, 0.12, 0.18), MAT.wood, tp);
      const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd0a0 }));
      fl.center.set(0.5, 0.1); fl.scale.set(0.24, 0.46, 1); fl.position.copy(tp).add(new THREE.Vector3(0, 0.34, 0.41)); root.add(fl); root.updateMatrixWorld(true); hL.attach(fl); this.flame = fl;
    } else if (kind === 'ched') {
      this.weapon = attach(root, 'DEF-handR', G_sword().scale(1.5, 1.5, 1.7), MAT.iron, grip, { shadow: true });
      attach(root, 'DEF-handL', G_shield(0.34), MAT.bronze, hLp.clone().add(new THREE.Vector3(-0.13 * Math.sign(hLp.x), 0.07, 0)), { shadow: true });
    } else if (kind === 'isr') {
      // Saul's men: spear, leather cap, round leather shield (Israel's colours, not the Philistines' red and bronze)
      this.weapon = attach(root, 'DEF-handR', mergeGeometries(G_spear(2.1, 0.022, 0.26)), MAT.wood, grip, { shadow: true });
      if (!headgear(root, this.look, L0, kind)) attach(root, 'DEF-head', G_cap(), smat(L0.cap, 0.9, 0, { key: 'cap' }), new THREE.Vector3(), { shadow: true });
      attach(root, 'DEF-handL', G_shield(0.27), MAT.leather, hLp.clone().add(new THREE.Vector3(-0.12 * Math.sign(hLp.x), 0.07, 0)), { shadow: true });
    } else if (kind === 'saul') {
      // the javelin in Saul's hand (1 Sam 18:10)
      this.weapon = attach(root, 'DEF-handR', mergeGeometries(G_spear(2.0, 0.02, 0.3)), MAT.iron, grip, { shadow: true });
    } else if (kind === 'woman' && !/^(deborah|esther)$/.test(this.look)) {
      // a tabret (1 Sam 18:6)
      attach(root, 'DEF-handL', merged([new THREE.CylinderGeometry(0.13, 0.13, 0.04, 16, 1, true).rotateZ(Math.PI / 2), new THREE.CircleGeometry(0.128, 16).rotateY(Math.PI / 2).translate(0.02, 0, 0)]), smat(0xc8a070, 0.8, 0, { side: THREE.DoubleSide, key: 'tabret' }), hLp.clone().add(new THREE.Vector3(-0.05 * Math.sign(hLp.x), 0.02, 0.05)));
    } else if (kind === 'melch') {
      // bread and wine (Genesis 14:18)
      this.weapon = attach(root, 'DEF-handR', merged([new THREE.CylinderGeometry(0.045, 0.03, 0.08, 10).translate(0, 0.05, 0.05), new THREE.CylinderGeometry(0.008, 0.008, 0.06, 5).translate(0, 0, 0.05)]), smat(0xd8b050, 0.3, 1, { key: 'gold' }), grip);
      attach(root, 'DEF-handL', new THREE.SphereGeometry(0.09, 10, 6).scale(1, 0.55, 1), smat(0xc8955a, 0.9), hLp.clone().add(new THREE.Vector3(0, 0.03, 0.05)));
    } else if (kind === 'moses') {
      const g = mergeGeometries([new THREE.CylinderGeometry(0.025, 0.03, 2.0, 6).rotateX(Math.PI / 2).translate(0, 0, 0.25).toNonIndexed(), new THREE.TorusGeometry(0.08, 0.02, 4, 8, Math.PI).rotateY(Math.PI / 2).translate(0, 0.08, 1.25).toNonIndexed()]);
      this.weapon = attach(root, 'DEF-handR', g, MAT.wood, grip);
    } else if (kind === 'angel') {
      const sp = findBone(root, 'DEF-spine003'); const sp0 = sp.getWorldPosition(new THREE.Vector3());
      attach(root, 'DEF-spine003', G_wing(1), MAT.wing, sp0.clone().add(new THREE.Vector3(0.05, 0.05, -0.12)));
      attach(root, 'DEF-spine003', G_wing(-1), MAT.wing, sp0.clone().add(new THREE.Vector3(-0.05, 0.05, -0.12)));
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 4, 20), new THREE.MeshBasicMaterial({ color: 0xffe9a0 }));
      halo.rotation.x = Math.PI / 2; halo.position.set(0, 1.95, -0.02); root.add(halo); root.updateMatrixWorld(true); head.attach(halo);
    } else if (kind === 'elijah') {
      this.weapon = attach(root, 'DEF-handR', G_staff(1.85), MAT.wood, grip, { shadow: true });
    } else if (kind === 'daniel') {
      // Daniel in prayer (unarmed, hands free)
    } else if (kind === 'hezekiah') {
      this.weapon = attach(root, 'DEF-handR', G_sword().scale(1.2, 1.2, 1.28), MAT.iron, grip, { shadow: true });
      attach(root, 'DEF-handL', G_shield(0.32), MAT.bronze, hLp.clone().add(new THREE.Vector3(-0.13 * Math.sign(hLp.x), 0.07, 0)), { shadow: true });
      attach(root, 'DEF-spine003', G_bow().rotateY(Math.PI / 2).rotateZ(0.5).translate(-0.02, 1.32, -0.18), MAT.bow, new THREE.Vector3(), { shadow: true });
    } else if (kind === 'rabshakeh') {
      this.weapon = attach(root, 'DEF-handR', mergeGeometries(G_spear(2.3, 0.024, 0.32)), MAT.iron, grip, { shadow: true });
      attach(root, 'DEF-handL', G_shield(0.34), MAT.iron, hLp.clone().add(new THREE.Vector3(-0.14 * Math.sign(hLp.x), 0.07, 0)), { shadow: true });
    } else if (kind === 'jonah') {
      this.weapon = attach(root, 'DEF-handR', G_jaw().scale(1.05, 1.05, 1.05), MAT.bone, grip, { shadow: true });
    } else if (kind === 'jael') {
      // Jael: Tent Peg in right hand, Workman's Hammer in left hand (Judges 5:26)
      this.weapon = attach(root, 'DEF-handR', G_tentpeg(), MAT.iron, grip, { shadow: true });
      attach(root, 'DEF-handL', G_hammer(), MAT.wood, hLp.clone().add(new THREE.Vector3(-0.06 * Math.sign(hLp.x), 0.02, 0.02)), { shadow: true });
      // The lordly dish of milk on the hip (Judges 5:25)
      const dish = new THREE.CylinderGeometry(0.11, 0.06, 0.07, 10).translate(-0.16, 0.95, 0.04);
      attach(root, 'DEF-hips', dish, smat(0xd8b860, 0.4, 0.8, { key: 'dish' }), new THREE.Vector3(), { shadow: true });
    }
    // cloth skirt / robe (gives each character a costume silhouette) and beards
    const L = L0;
    const SK = { samson: [0.17, 0.28, 0.4, 0.98], archer: [0.17, 0.27, 0.44, 0.98], shield: [0.17, 0.28, 0.46, 0.98], david: [0.17, 0.27, 0.42, 0.98], phil: [0.17, 0.27, 0.44, 0.98], captain: [0.17, 0.28, 0.46, 0.98], goliath: [0.18, 0.3, 0.5, 0.98], moses: [0.17, 0.4, 0.9, 1.0], angel: [0.17, 0.42, 0.95, 1.0], abram: [0.17, 0.3, 0.56, 0.98], servant: [0.17, 0.27, 0.42, 0.98], captive: [0.17, 0.3, 0.6, 0.98], runner: [0.17, 0.28, 0.5, 0.98], ched: [0.18, 0.3, 0.56, 0.98], melch: [0.17, 0.42, 0.95, 1.0], saul: [0.18, 0.3, 0.56, 0.98], isr: [0.17, 0.27, 0.44, 0.98], woman: [0.17, 0.4, 0.92, 1.0], benaiah: [0.17, 0.28, 0.46, 0.98], barak: [0.17, 0.28, 0.46, 0.98], egypt: [0.18, 0.28, 0.5, 0.98], joshua: [0.17, 0.28, 0.46, 0.98], gideon: [0.17, 0.28, 0.46, 0.98], elijah: [0.17, 0.38, 0.88, 1.0], daniel: [0.17, 0.38, 0.88, 1.0], hezekiah: [0.17, 0.28, 0.46, 0.98], rabshakeh: [0.18, 0.28, 0.5, 0.98], jonah: [0.17, 0.28, 0.44, 0.98] }[kind];
    if (SK) {
      const [rt, rb, h, top] = SK; const cm = new THREE.MeshStandardMaterial({ color: L.tunic, roughness: 0.94, vertexColors: true, side: THREE.DoubleSide, emissive: kind === 'angel' ? 0xfff2d0 : 0x000000, emissiveIntensity: kind === 'angel' ? 0.7 : 0 });
      const robe = kind === 'moses' || kind === 'angel' || kind === 'melch' || kind === 'woman' || kind === 'elijah' || kind === 'daniel'; const rbx = robe ? rb * 0.9 : rb * 1.04, hx = h;
      const sg = new THREE.CylinderGeometry(rt, rbx, hx, 28, 6, true).scale(1, 1, 0.84).translate(0, top - hx / 2, 0.0);
      // Eased cloth profile, not a cone: radius stays near the waist/hip line
      // and only flares toward the hem; folds deepen as the cloth falls.
      { const p = sg.attributes.position, scol = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),fall=THREE.MathUtils.clamp((top-y)/hx,0,1),lin=rt+(rbx-rt)*fall,ease=(rt+(rbx-rt)*Math.pow(fall,1.55))/lin,fold=(1+Math.sin(a*11+fall*1.7)*0.06*fall+Math.sin(a*5+1.3)*0.025*fall)*ease; p.setX(i,x*fold); p.setZ(i,z*fold); if (y < top - hx + 0.01) p.setY(i, y + Math.sin(a * 7) * 0.03); const sh = (0.8 + 0.2 * (0.5 + 0.5 * Math.sin(a * 11 + fall * 1.7))) * (1 - 0.16 * Math.pow(fall, 3)); scol.set([sh, sh * (1 - 0.05 * fall), sh * (1 - 0.1 * fall)], i * 3); } sg.setAttribute('color', new THREE.BufferAttribute(scol, 3)); sg.computeVertexNormals(); }
      cm.envMapIntensity = 0.38;
      const sk = attach(root, 'DEF-hips', sg, cm, new THREE.Vector3(0, 0, 0.0), { shadow: true }); this.skirt = sk;
      attach(root, 'DEF-hips', new THREE.TorusGeometry(rbx*0.99, 0.011, 5, 28).rotateX(Math.PI/2).scale(1,1,0.84).translate(0, top-hx+0.012, 0), smat(L.trim,0.82,0,{key:'hem-trim'}), new THREE.Vector3());
      const belt = attach(root, 'DEF-hips', new THREE.CylinderGeometry(rt + 0.012, rt + 0.014, 0.06, 24, 1, true).translate(0, top - 0.02, 0), new THREE.MeshStandardMaterial({ color: L.trim, roughness: 0.78, side: THREE.DoubleSide, envMapIntensity:0.4 }), new THREE.Vector3());
    }
    { if(this.variation.accessory===0&&!/woman|deborah|jael|esther|angel/.test(this.look))attach(root,'DEF-head',new THREE.TorusGeometry(.122,.014,5,18).rotateX(Math.PI/2).scale(.98,1,1.08),smat(L0.trim,.72,0,{key:'headband'}),new THREE.Vector3(0,1.765,-.012),{shadow:true});
      else if(this.variation.accessory===1)attach(root,'DEF-hips',new THREE.TorusGeometry(.188,.011,5,24).rotateX(Math.PI/2).scale(1,1,.84),smat(L0.trim,.86,0,{key:'sash'}),new THREE.Vector3(0,1.0,0),{shadow:true}); }
    { // premium pass: shoulder mantle / arm bands / hero signature props (procedural, original)
    if(this.variation.accessory===2)attach(root,'DEF-spine003',new THREE.CylinderGeometry(.21,.27,.3,18,2,true,Math.PI-1.25,2.5).scale(1,1,.88).translate(0,1.38,-.02),smat(L0.cloak||L0.trim,.94,0,{key:'mantle',side:THREE.DoubleSide}),new THREE.Vector3(),{shadow:true});
    if(/captain|shield|goliath|ched/.test(kind)||this.variation.accessory===2){for(const bn of ['DEF-upper_armL','DEF-upper_armR']){const b=findBone(root,bn);if(b){const bp=b.getWorldPosition(new THREE.Vector3());attach(root,bn,new THREE.TorusGeometry(.085,.018,5,14).rotateX(Math.PI/2),smat(L0.metal||0xc0904a,.38,.85,{key:'armband'}),bp.clone().add(new THREE.Vector3(0,-.06,0)));}}}
    const look=this.look;
    if(look==='esther'){const sceptre=merged([new THREE.CylinderGeometry(.011,.014,.68,8).rotateX(Math.PI/2-0.42).translate(0,.10,.22),new THREE.SphereGeometry(.046,12,9).translate(0,0,.66),new THREE.SphereGeometry(.018,8,6).translate(0,0,.73),new THREE.SphereGeometry(.016,8,6).translate(0,0,-.11)]);this.weapon=attach(root,'DEF-handR',sceptre,smat(0xd8a848,.35,.9,{key:'gold'}),grip,{shadow:true});} // golden sceptre (Esther 4:11), not a spear
    else if(look==='nehemiah'){attach(root,'DEF-handL',new THREE.BoxGeometry(.2,.03,.14).translate(0,0,.18),MAT.iron,hLp.clone().add(new THREE.Vector3(-.04*Math.sign(hLp.x),0,.02)),{shadow:true});}
    else if(/paul|ezekiel|john/.test(look)){attach(root,'DEF-handL',new THREE.CylinderGeometry(.055,.055,.42,9).rotateZ(Math.PI/2),smat(0xe8dcc0,.9,0,{key:'scroll'}),hLp.clone().add(new THREE.Vector3(-.05*Math.sign(hLp.x),.02,.04)),{shadow:true});}
    else if(look==='peter'){attach(root,'DEF-hips',new THREE.TorusGeometry(.07,.014,5,14).translate(.2,.92,.06),smat(0xd8b860,.35,.85,{key:'keys'}),new THREE.Vector3());}
    else if(look==='stephen'){attach(root,'DEF-handL',new THREE.ConeGeometry(.09,.62,6).rotateX(-.7),smat(0x3e8a4c,.85,0,{key:'palm'}),hLp.clone().add(new THREE.Vector3(-.04*Math.sign(hLp.x),.12,.06)),{shadow:true});}
    else if(look==='elisha'){const mg=new THREE.CylinderGeometry(.23,.33,.72,20,4,true),mp=mg.attributes.position;for(let i=0;i<mp.count;i++){const yy=mp.getY(i),xx=mp.getX(i),zz=mp.getZ(i),aa=Math.atan2(zz,xx),ff=THREE.MathUtils.clamp(.5-yy/.72,0,1),fo=(1+Math.sin(aa*9)*.05*ff)*((.23+.1*Math.pow(ff,1.55))/(.23+.1*ff));mp.setX(i,xx*fo);mp.setZ(i,zz*fo*.88);if(ff>.98)mp.setY(i,yy+Math.sin(aa*7)*.025);}mg.computeVertexNormals();mg.translate(0,1.18,-.03);attach(root,'DEF-spine003',mg,smat(0x24365a,.95,0,{key:'mantle2',side:THREE.DoubleSide}),new THREE.Vector3(),{shadow:true});}
    else if(look==='caleb'){this.weapon=attach(root,'DEF-handR',G_staff(1.85),MAT.wood,grip,{shadow:true});}
    else if(look==='jonathan'){attach(root,'DEF-spine003',G_bow().rotateY(Math.PI/2).rotateZ(.5).translate(-.02,1.32,-.18),MAT.bow,new THREE.Vector3(),{shadow:true});}
    else if(look==='jehoshaphat'){attach(root,'DEF-handL',new THREE.TorusGeometry(.24,.03,5,14,Math.PI*1.25),smat(0xd8b860,.35,.85,{key:'harp'}),hLp.clone().add(new THREE.Vector3(-.06*Math.sign(hLp.x),.08,.08)),{shadow:true});}
  }

    { // costume layers on sculpted base only
      const metalM=smat(L0.metal||0xc0904a,.34,.85,{key:'armour-detail'}), clothM=smat(new THREE.Color(L0.cloak||L0.trim).multiplyScalar(1.3).getHex(),.96,0,{key:'cloth-detail',side:THREE.DoubleSide,vertexColors:true}), leatherM=smat(0x6b4a2a,.9,0,{key:'pouch'});
      const sash=new THREE.CylinderGeometry(.205,.215,.072,28,1,true); sash.scale(1,1,.86); sash.rotateZ(.52); sash.translate(0,1.28,.006);
      attach(root,'DEF-spine003',sash,smat(L0.trim,.94,0,{key:'woven-sash',side:THREE.DoubleSide}),new THREE.Vector3(),{shadow:true});
      const strap=new THREE.CylinderGeometry(.21,.218,.028,28,1,true); strap.scale(1,1,.87); strap.rotateZ(-.52); strap.translate(0,1.285,.008);
      attach(root,'DEF-spine003',strap,leatherM,new THREE.Vector3(),{shadow:true});
      attach(root,'DEF-spine003',new THREE.TorusGeometry(.021,.005,5,14).translate(0,1.28,.198),metalM,new THREE.Vector3());
      if(this.variation.cloak||/david|moses|elijah|elisha|esther|deborah/.test(this.look)){
        const cg=new THREE.PlaneGeometry(.34,.68,10,8),cp=cg.attributes.position,ccol=new Float32Array(cp.count*3);
        for(let i=0;i<cp.count;i++){const x=cp.getX(i),y=cp.getY(i),fall=(.34-y)/.68,u=Math.abs(x)/.17;cp.setZ(i,-u*u*.07+Math.sin(x*30)*.032*fall-fall*fall*.1);cp.setX(i,x*(.5+.46*Math.sin(Math.min(1,fall*1.12)*Math.PI*.62)));cp.setY(i,y-Math.abs(x)*.34*(1-fall)+u*u*.09*Math.pow(fall,3));const sh=.72+.28*(.5+.5*Math.sin(x*30+1.2))*(0.35+0.65*fall);ccol.set([sh,sh,sh],i*3);}
        cg.setAttribute('color',new THREE.BufferAttribute(ccol,3)); cg.computeVertexNormals(); cg.rotateX(-.07); cg.translate(0,1.09,-.21);
        attach(root,'DEF-spine003',cg,clothM,new THREE.Vector3(),{shadow:true});
      }
      for(const sx of[-1,1])attach(root,'DEF-hips',new THREE.SphereGeometry(.075,10,7).scale(.82,1.05,.55),leatherM,new THREE.Vector3(sx*.19,.94,.07),{shadow:true});
      if(this.weapon){const tm=new THREE.MeshBasicMaterial({color:/angel|esther|david/.test(this.look)?0xffd98a:0xffb070,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
        this.trail=attach(root,'DEF-handR',new THREE.PlaneGeometry(.16,1.25).translate(0,.55,0),tm,grip.clone().add(new THREE.Vector3(0,.08,0)));this.trail.renderOrder=6;}
    }
  { let seed = (kind.length * 9301 + (Actor.n = (Actor.n || 0) + 1) * 49297) % 233280; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280; armourKit(root, kind, L, rnd, this.look); }
    this.obj = new THREE.Group(); this.obj.add(root); root.scale.setScalar(scale); if (kind === 'samson') root.scale.set(scale * 1.1, scale, scale * 1.08); if (kind === 'david') root.scale.set(scale * 0.93, scale * 0.975, scale * 0.93); if (kind === 'woman') root.scale.set(scale * 0.92, scale, scale * 0.93); if (this.look === 'esther') root.scale.set(scale * 0.90, scale * 1.02, scale * 0.91); if (this.look === 'deborah') root.scale.set(scale * 0.94, scale * 0.99, scale * 0.94); if (kind === 'benaiah' || kind === 'barak') root.scale.set(scale * 1.04, scale, scale * 1.03); if (kind === 'joshua') root.scale.set(scale * 1.08, scale * 1.04, scale * 1.06); if (kind === 'gideon') root.scale.set(scale * 1.04, scale * 1.02, scale * 1.03); root.scale.x*=this.variation.build;root.scale.z*=this.variation.build;root.scale.y*=this.variation.height; if(kind==='archer')root.scale.x*=.94; if(kind==='shield')root.scale.x*=1.09; if(kind==='captain')root.scale.y*=1.035; if(kind==='goliath'){root.scale.x*=1.17;root.scale.z*=1.10;}this.scale = scale; this.root = root; this.baseScale=root.scale.clone(); this.lifePhase=Math.random()*Math.PI*2;
    scene.add(this.obj);
    { const b = new THREE.Mesh(blobGeo(), blobMat()); b.position.y = 0.035; b.scale.setScalar(scale); b.renderOrder = 2; this.obj.add(b); this.blob = b; }
    this.mixer = new THREE.AnimationMixer(root);
    this.actions = {}; this.cur = null; this.curName = '';
    this.pos = this.obj.position; this.yaw = 0; this.vel = new THREE.Vector3();
    this.state = 'idle'; this.st = 0; this.flash = 0; this.alive = true; this.maxPoise = (kind === 'joshua') ? 140 : (kind === 'captain' || kind === 'shield') ? 80 : 50; this.poise = this.maxPoise; this.stagger = 0;
    if (!Q.has('nomerge')) mergeGear(this); this.obj.userData.actor = true;
  }
  act(name) {
    let a = this.actions[name];
    if (!a) { const clip = CLIPS[name]; if (!clip) { console.warn('missing clip', name); return null; } a = this.mixer.clipAction(clip); this.actions[name] = a; }
    return a;
  }
  play(name, { fade = null, loop = true, ts = 1, restart = false } = {}) { if(fade===null)fade=/Attack|Punch|Hit|Death|Dodge|Roll/.test(name)?0.08:/Jog|Sprint|Walk/.test(name)?0.26:/Idle|Talking/.test(name)?0.34:0.2;
    if (this.curName === name && !restart) { if (this.cur) this.cur.timeScale = ts; return this.cur; }
    const a = this.act(name); if (!a) return null;
    a.reset(); a.timeScale = ts; a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.enabled = true;
    if (this.cur && this.cur !== a) { a.crossFadeFrom(this.cur, fade, false); }
    a.play(); this.cur = a; this.curName = name; return a;
  }
  dur(name) { return CLIPS[name] ? CLIPS[name].duration : 1; }
  update(dt) {
    this.mixer.update(dt);
    if(this.head&&!reducedMotion()){const t=now()+this.lifePhase;const pain=/Hit|Death/.test(this.curName||'')||this.state==='hit'||this.state==='dead';this.head.rotation.y+=pain?0:Math.sin(t*.43)*.025;this.head.rotation.x+=pain?.08:Math.sin(t*.31)*.012;this.root.rotation.x=pain?-.035:0;}
    if(this.baseScale&&!reducedMotion()){const idle=/Idle/.test(this.curName||'');const t=now()+this.lifePhase;const breath=idle?Math.sin(t*1.55)*0.006:Math.sin(t*2.4)*0.002;this.root.scale.set(this.baseScale.x*(1-breath*.45),this.baseScale.y*(1+breath),this.baseScale.z*(1-breath*.45));this.root.rotation.z=idle?Math.sin(t*.62)*0.008:0;if(this.skirt)this.skirt.rotation.x=Math.sin(t*2.1)*0.018;}
    if (this.armBones) { this.poseW += (this.poseT - this.poseW) * Math.min(1, dt * 7); if (this.poseW > 0.01) for (const [b, q] of this.armBones) b.quaternion.slerp(q, this.poseW); }
    if (this.locks) { const t = now(); for (const L of this.locks) { L.m.rotation.x = L.rx + Math.sin(t * 3.1 + L.ph) * 0.07; L.m.rotation.z = L.rz + Math.sin(t * 2.3 + L.ph) * 0.05; } }
    this.obj.rotation.y = this.yaw;
    faceUpdate(this, dt);
    if (this.flash > 0) { this.flash = Math.max(0, this.flash - dt * 5); }
    if(this.impactT>0){this.impactT=Math.max(0,this.impactT-dt*5);const k=this.impactT*(reducedMotion()?.35:1);this.root.rotation.x=-.09*k;this.root.scale.y=this.baseScale.y*(1-.045*k);}
    if(this.trail){const swinging=/Attack|Sword|Punch/.test(this.curName||'')&&this.alive;this.trail.material.opacity+=(((swinging&&!reducedMotion())?.34:0)-this.trail.material.opacity)*Math.min(1,dt*18);this.trail.rotation.z=Math.sin(now()*22+this.lifePhase)*.5;}
    this.mat.userData.u.uFlash.value = this.flash*(SETTINGS.flashReduction?0.2:1); // §65 central flash cap
  }
  headPos(out) { return this.head.getWorldPosition(out).add(tmpV2.set(0, 0.12 * this.scale, 0)); }
  handPos(out) { return this.handR.getWorldPosition(out); }
  remove() { if(this._disposed)return; this._disposed=true; if(this.mixer){this.mixer.stopAllAction();this.mixer.uncacheRoot(this.root);} disposeOwned(this.obj); disposeOwned(this.bar); disposeOwned(this.marker); this.bar=null; this.marker=null; }
}

// ------------------------------------------------------------------ effects
const FX = {};
// soft contact shadow under every character: the only shadow on Low, a darker contact patch under the real shadow on Medium/High
let _BG = null, _BM = null;
function blobGeo() { return _BG || (_BG = new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2)); }
function blobMat() {
  if (_BM) return _BM;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.45, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (_BM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: QP[QUALITY].shadow ? 0.38 : 0.7, polygonOffset: true, polygonOffsetFactor: -3, fog: false }));
}
function buildFX() {
  // blood droplets (instanced)
  const N = 140;
  FX.drop = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.045), new THREE.MeshBasicMaterial({ color: 0x7a0c08 }), N);
  FX.drop.frustumCulled = false; FX.drop.count = N; scene.add(FX.drop);
  FX.drops = Array.from({ length: N }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 1 }));
  FX.dropI = 0;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < N; i++) FX.drop.setMatrixAt(i, zero);
  // ground splats
  const splatTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = 'rgba(70,4,3,1)'; for (let i = 0; i < 12; i++) { x.beginPath(); x.arc(32 + (Math.random() - 0.5) * 34, 32 + (Math.random() - 0.5) * 34, 2 + Math.random() * 7, 0, 7); x.fill(); } return new THREE.CanvasTexture(c); })();
  FX.splats = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: splatTex, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2 })); m.visible = false; scene.add(m); return { m, life: 0 }; });
  FX.splatI = 0;
  // sparks / flashes
  const flashTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,220,150,.8)'); g.addColorStop(1, 'rgba(255,160,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  FX.flashTex = flashTex;
  FX.flashes = Array.from({ length: 10 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.visible = false; scene.add(s); return { s, life: 0, max: 0.2, size: 1 }; });
  FX.flashI = 0;
  // shockwave ring (Goliath slam telegraph)
  FX.ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  FX.ring.visible = false; scene.add(FX.ring);
  FX.ringFill = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3a1a, transparent: true, opacity: 0, depthWrite: false }));
  FX.ringFill.visible = false; scene.add(FX.ringFill);
FX.slamRings=[]; FX.slamRingFor=b=>{let r=FX.slamRings.find(x=>x.owner===b);if(!r){r=FX.slamRings.find(x=>!x.owner)||(()=>{const ring=new THREE.Mesh(FX.ring.geometry,FX.ring.material.clone()),fill=new THREE.Mesh(FX.ringFill.geometry,FX.ringFill.material.clone());ring.visible=fill.visible=false;scene.add(ring,fill);const o={ring,fill,owner:null};FX.slamRings.push(o);return o;})();r.owner=b;}return r;};
FX.hideSlamRing=b=>{const r=FX.slamRings.find(x=>x.owner===b);if(r){r.ring.visible=r.fill.visible=false;r.owner=null;}};
  // light pillar for angel
  FX.pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.6, 60, 16, 1, true).translate(0, 30, 0), new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
FX.pillar.visible = false; scene.add(FX.pillar);
  // Spirit shockwave ring (Samson)
  FX.sring = new THREE.Mesh(new THREE.RingGeometry(0.7, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  FX.sring.visible = false; scene.add(FX.sring); FX.sringT = 0;
}
function blood(p, dir, n = 14, power = 1) {
  for (let i = 0; i < n; i++) {
    const d = FX.drops[FX.dropI = (FX.dropI + 1) % FX.drops.length];
    d.life = 0.6 + Math.random() * 0.5; d.p.copy(p);
    d.v.set(dir.x * 2.5 + (Math.random() - 0.5) * 3, 1.5 + Math.random() * 2.8, dir.z * 2.5 + (Math.random() - 0.5) * 3).multiplyScalar(power);
    d.s = i % 4 === 0 ? 1.6 + Math.random() * 1.0 : 0.5 + Math.random() * 1.1;
  }
  if (n > 0) puff(p.clone().addScaledVector(dir, 0.2), 0.55 + power * 0.25, 0.35, new THREE.Vector3(dir.x * 1.5, 0.4, dir.z * 1.5), 0x8a0c08);
  const s = FX.splats[FX.splatI = (FX.splatI + 1) % FX.splats.length];
  const x = p.x + dir.x * 0.8, z = p.z + dir.z * 0.8; s.m.position.set(x, hgt(x, z) + 0.03, z); s.m.scale.setScalar(0.35 + Math.random() * 0.35 * power); s.m.rotation.y = Math.random() * 6; s.m.visible = true; s.life = 10;
}
function flashAt(p, size = 1, max = 0.18, color = 0xffffff) {
  const calm=SETTINGS.flashReduction; if (reducedMotion()) { size *= 0.45; max *= 0.6; } if(calm){size=Math.min(size*.35,.9);max=Math.min(max*.55,.16);}
  const f = FX.flashes[FX.flashI = (FX.flashI + 1) % FX.flashes.length];
  f.s.position.copy(p); f.s.visible = true; f.life = max; f.max = max; f.size = size; f.opacity = calm ? .22 : 1; f.s.material.color.set(color);
  if (!calm && size >= 0.6) sparks(p, Math.round(5 + size * 5), Math.min(1.6, 0.6 + size * 0.5));
  if (size >= 1.4) G.flashV = Math.max(G.flashV || 0, Math.min(reducedMotion() ? 0.03 : 0.12, size * 0.04));
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
// hit sparks: one Points draw for all of them, each spark fading on its own life
function buildSparks() {
  const N = 160, g = new THREE.BufferGeometry(); FX.spk = Array.from({ length: N }, () => ({ life: 0, max: 1, p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3() })); FX.spkI = 0;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('aLife', new THREE.BufferAttribute(new Float32Array(N), 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx: { value: renderer.getPixelRatio() * innerHeight * 0.5 }, uC: { value: new THREE.Color(1.0, 0.72, 0.32) } },
    vertexShader: `attribute float aLife; varying float vL; uniform float uPx; void main(){ vL = aLife; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = aLife > 0.0 ? (0.05 + 0.07*aLife)*uPx/-mv.z : 0.0; }`,
    fragmentShader: `varying float vL; uniform vec3 uC; void main(){ vec2 d = gl_PointCoord-0.5; float a = smoothstep(0.5,0.0,length(d)); gl_FragColor = vec4(uC*(1.6+vL)*a*vL, a*vL); }` });
  FX.spkPts = new THREE.Points(g, m); FX.spkPts.frustumCulled = false; scene.add(FX.spkPts);
}
function sparks(p, n = 8, power = 1, normalDir = null) {
  if (SETTINGS.flashReduction) return; // §65 direct hit/parry sparks obey Reduce Flashes
  if (!FX.spk) return; if (LOWQ) n = Math.ceil(n / 2);
  for (let i = 0; i < n; i++) {
    const s = FX.spk[FX.spkI = (FX.spkI + 1) % FX.spk.length];
    s.max = s.life = 0.22 + Math.random() * 0.38;
    s.p.copy(p);
    if (normalDir) {
      // Fan out violently along the tangent deflection arc
      const spread = 0.8;
      const vx = normalDir.x * 4.5 + (Math.random() - 0.5) * 7 * spread;
      const vy = 1.5 + Math.random() * 5.5;
      const vz = normalDir.z * 4.5 + (Math.random() - 0.5) * 7 * spread;
      s.v.set(vx, vy, vz).multiplyScalar(power);
    } else {
      s.v.set((Math.random() - 0.5) * 8, 1 + Math.random() * 6, (Math.random() - 0.5) * 8).multiplyScalar(power);
    }
  }
  FX.spkOn = 1;
}
function updateSparks(dt) {
  if (!FX.spkOn) return; const pa = FX.spkPts.geometry.attributes.position, la = FX.spkPts.geometry.attributes.aLife; let any = false;
  for (let i = 0; i < FX.spk.length; i++) { const s = FX.spk[i]; if (s.life > 0) { any = true; s.life -= dt; s.v.y -= 16 * dt; s.v.multiplyScalar(1 - dt * 2); s.p.addScaledVector(s.v, dt); } pa.setXYZ(i, s.p.x, s.p.y, s.p.z); la.setX(i, Math.max(0, s.life / s.max)); }
  pa.needsUpdate = la.needsUpdate = true; FX.spkPts.material.uniforms.uPx.value = renderer.getPixelRatio() * innerHeight * 0.5 / Math.tan(camera.fov * Math.PI / 360); if (!any) FX.spkOn = 0;
}
function updateFX(dt) {
  updateSparks(dt);
  let any = false;
  for (let i = 0; i < FX.drops.length; i++) {
    const d = FX.drops[i]; if (d.life <= 0) continue; any = true;
    d.life -= dt; d.v.y -= 14 * dt; d.p.addScaledVector(d.v, dt);
    const gy = hgt(d.p.x, d.p.z); if (d.p.y < gy) { d.p.y = gy; d.v.set(0, 0, 0); }
    const k = d.life > 0 ? d.s : 0; _s.setScalar(k); _e.set(d.life * 9, d.life * 7, 0); _q.setFromEuler(_e); _m4.compose(d.p, _q, _s); FX.drop.setMatrixAt(i, _m4);
  }
  if (any || FX._dirty) { FX.drop.instanceMatrix.needsUpdate = true; FX._dirty = any; }
  for (const s of FX.splats) { if (s.life > 0) { s.life -= dt; s.m.material.opacity = Math.min(0.7, s.life / 3); if (s.life <= 0) s.m.visible = false; } }
  if (FX.sring.visible) { FX.sringT += dt; const k = FX.sringT / 0.55; FX.sring.scale.setScalar(0.5 + k * 8.5); FX.sring.material.opacity = Math.max(0, 1 - k) * 0.9; if (k >= 1) FX.sring.visible = false; }
  for (const f of FX.flashes) { if (f.life > 0) { f.life -= dt; const k = f.life / f.max; f.s.material.opacity = k * (f.opacity ?? 1); f.s.scale.setScalar(f.size * (1.4 - k * 0.6)); if (f.life <= 0) f.s.visible = false; } }
}

// ------------------------------------------------------------------ projectiles (sling stones)
const stones = [];
let ARROW_G = null, STONE_G = null;
function stoneLook() { const bow = LEVEL === 3 || LEVEL >= 5; for (const s of stones) { s.m.geometry = bow ? ARROW_G : STONE_G; s.m.material = bow ? MAT.wood : MAT.stone; } }
function buildStones() { STONE_G = new THREE.IcosahedronGeometry(0.07, 0); for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(STONE_G, MAT.stone); m.visible = false; scene.add(m); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.0, 0.05, 1.2, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.6), new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); m.add(t); stones.push({ m, v: new THREE.Vector3(), life: 0, dmg: 0, hostile: false }); } }

// ------------------------------------------------------------------ arrows (Philistine archers, Level 2)
const arrows = [];
function buildArrows() {
  const g = mergeGeometries([new THREE.CylinderGeometry(0.012, 0.012, 0.75, 4).rotateX(Math.PI / 2).toNonIndexed(), new THREE.ConeGeometry(0.03, 0.1, 4).rotateX(Math.PI / 2).translate(0, 0, 0.42).toNonIndexed(), new THREE.BoxGeometry(0.07, 0.005, 0.12).translate(0, 0, -0.32).toNonIndexed()]); ARROW_G = g;
  for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(g, MAT.wood); m.visible = false; scene.add(m); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.0, 0.04, 1.6, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.9), new THREE.MeshBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })); m.add(t); arrows.push({ m, v: new THREE.Vector3(), life: 0, dmg: 0 }); }
}
function fireArrow(e, T = P) {
  const a = arrows.find(a => a.life <= 0); if (!a) return;
  const from = e.handPos(new THREE.Vector3()); from.y = Math.max(from.y, e.pos.y + 1.35);
  const aim = T.pos.clone().setY(T.pos.y + 1.1); const tt = from.distanceTo(aim) / 21; if (T === P) aim.addScaledVector(P.mv || tmpV.set(0, 0, 0), tt * 0.6);
  if (!hasLineOfSight(from, aim)) return;
  a.v.copy(aim).sub(from).normalize().multiplyScalar(21); a.v.y += tt * 0.9; a.m.position.copy(from); a.m.lookAt(from.clone().add(a.v)); a.m.visible = true; a.life = 1.8; a.dmg = e.dmg; a.netSeq = a.netProjectileId = a.netOwnerId = null;
  SFX.bow(); LOG('arrow');
}
function updateArrows(dt) {
  for (const a of arrows) {
    if (a.life <= 0) continue; a.life -= dt; const p = a.m.position;
    const nSub = Math.max(1, Math.ceil(a.v.length() * dt / 0.3)), sdt = dt / nSub; let done = a.life <= 0;
    for (let k = 0; k < nSub && !done; k++) {
    const prev = tmpV2.copy(p);
    // Net arrows are visual-only; server terminal event ends them.
    const isNet = !!(a.netSeq || a.netProjectileId || a.netOwnerId);
    if (isNet) { p.addScaledVector(a.v, sdt); a.v.y -= 2 * sdt; }
    else { a.v.y -= 1.8 * sdt; p.addScaledVector(a.v, sdt); }
    done = !isNet && (p.y < hgt(p.x, p.z) || projectileCoverT(prev, p) !== null);
    if (!done && !isNet && P.state !== 'dead') { const dx = p.x - P.pos.x, dz = p.z - P.pos.z; if (dx * dx + dz * dz < 0.42 * 0.42 && p.y > P.pos.y + 0.2 && p.y < P.pos.y + 1.9) { damagePlayer(a.dmg, p.clone().sub(a.v.clone().setY(0).normalize())); done = true; } }
    if (!done && !isNet) for (const al of ALLIES) { if (al.down) continue; const dx = p.x - al.pos.x, dz = p.z - al.pos.z; if (dx * dx + dz * dz < 0.42 * 0.42 && p.y > al.pos.y + 0.2 && p.y < al.pos.y + 1.9) { hurtAlly(al, a.dmg * 0.8, p.clone().sub(a.v.clone().setY(0).normalize())); done = true; break; } }
    }
    a.m.lookAt(tmpV.copy(p).add(a.v));
    if (done) { a.life = 0; a.m.visible = false; a.netSeq = a.netProjectileId = a.netOwnerId = null; }
  }
}
// ------------------------------------------------------------------ spoils
const spoils = [];
function buildSpoils() {
  const coinG = new THREE.CylinderGeometry(0.14, 0.14, 0.03, 12).rotateX(Math.PI / 2);
  const coinM = new THREE.MeshStandardMaterial({ color: 0xf0c050, metalness: 1, roughness: 0.25, emissive: 0x5a3a00, emissiveIntensity: 0.6 });
  const armG = G_helmet().scale(1.6, 1.6, 1.6);
  for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(coinG, coinM); m.visible = false; scene.add(m); spoils.push({ m, type: 'coin', live: false }); }
  for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(armG, MAT.bronze); m.visible = false; scene.add(m); spoils.push({ m, type: 'armour', live: false }); }
}
function dropSpoil(type, p) {
  const s = spoils.find(s => !s.live && s.type === type);
  if (!s) {
    // Pool full: merge the value into a live spoil, never delete it.
    const live = spoils.find(x => x.live && x.type === type);
    if (live) { live.count = (live.count || 1) + 1; return; }
    if (type === 'coin') G.coins++; else G.armour++;
    return;
  }
  s.live = true; s.count = 1; s.m.visible = true; s.t = 0; s.p = p.clone(); s.v = new THREE.Vector3((Math.random() - 0.5) * 3, 4 + Math.random() * 2, (Math.random() - 0.5) * 3); s.m.position.copy(p); s.grounded = false;
}

// ------------------------------------------------------------------ health bars (3D)
function makeBar(w = 0.9, color = 0xd8392a) {
  const g = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.06, 0.13), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthTest: false }));
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.08).translate(w / 2, 0, 0), new THREE.MeshBasicMaterial({ color, depthTest: false }));
  fg.position.x = -w / 2; fg.position.z = 0.001; bg.renderOrder = 20; fg.renderOrder = 21; g.add(bg, fg); g.userData.fg = fg; g.visible = false; scene.add(g); return g;
}

// ------------------------------------------------------------------ damage numbers (DOM, pooled)
const dmgPool = []; const dmgLayer = $('dmg-layer');
for (let i = 0; i < 14; i++) { const d = document.createElement('div'); d.className = 'dmg'; d.style.opacity = 0; dmgLayer.appendChild(d); dmgPool.push({ el: d, life: 0, p: new THREE.Vector3() }); }
let dmgI = 0;
function dmgText(p, text, cls = '') { const d = dmgPool[dmgI = (dmgI + 1) % dmgPool.length]; d.el.textContent = text; d.el.className = 'dmg ' + cls; d.life = 0.9; d.p.copy(p); d.dx = (Math.random() - 0.5) * 30; }
const _pv = new THREE.Vector3();
function updateDmg(dt) {
  for (const d of dmgPool) {
    if (d.life <= 0) continue; d.life -= dt; d.p.y += dt * 1.2;
    _pv.copy(d.p).project(camera);
    if (_pv.z > 1) { d.el.style.opacity = 0; continue; }
    const x = (_pv.x * 0.5 + 0.5) * innerWidth + d.dx * (1 - d.life), y = (-_pv.y * 0.5 + 0.5) * innerHeight;
    d.el.style.transform = `translate(${x | 0}px,${y | 0}px) translate(-50%,-50%) scale(${1 + Math.max(0, d.life - 0.7) * 2})`;
    d.el.style.opacity = Math.min(1, d.life * 2.5);
  }
}

// ------------------------------------------------------------------ audio (synthesised, no files)
const AU = { ctx: null, on: (() => { try { return localStorage.getItem('elah-mute') !== '1'; } catch (e) { return true; } })(), master: null };
function audioInit() {
  if (AU.ctx) { if ((AU.ctx.state === 'suspended' || AU.ctx.state === 'interrupted')) AU.ctx.resume().catch(() => {}); return; }
  if (BOT && !Q.has('sound')) return; try { AU.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  const c = AU.ctx; AU.master = c.createGain(); AU.master.gain.value = 0.6 * SETTINGS.sfx; AU.master.connect(c.destination);
  AU.musicOut = c.createGain(); AU.musicOut.gain.value = SETTINGS.music; AU.musicOut.connect(c.destination); ensureNarrationManifest(); if (window.requestIdleCallback) requestIdleCallback(loadSamples, { timeout: 2000 }); else setTimeout(loadSamples, 800);
  const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; AU.noise = buf;
  // ambient wind
  const w = c.createBufferSource(); w.buffer = buf; w.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 400; f.Q.value = 0.6; const g = c.createGain(); g.gain.value = AU.on ? 0.05 : 0;
  w.connect(f); f.connect(g); g.connect(AU.master); w.start(); AU.wind = { f, g };
  if (!Q.has('nomusic')) musicStart();
  initGodRay();
}

// ------------------------------------------------------------------ battle music (generated live in the browser: war drums, low strings, a drone; no files, no voices)
const MUSIC = { bus: null, timer: null, step: 0, next: 0, mode: '', want: 'elah', inten: 0 };
// MUSIC_CFG: js/data/config.js
function musicMode(m) { MUSIC.want = m; if (MUSIC.bus) MUSIC.mode = m; }
function musicStart() {
  if (!AU.ctx || MUSIC.bus) return; const c = AU.ctx;
  MUSIC.bus = c.createGain(); MUSIC.bus.gain.value = 0; MUSIC.bus.connect(AU.musicOut && AU.musicOut.context === c ? AU.musicOut : AU.master);
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4; comp.connect(MUSIC.bus); MUSIC.in = comp;
  // a long dark reverb tail made from decaying noise
  const len = c.sampleRate * 2.2, ir = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  const rv = c.createConvolver(); rv.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.32; rv.connect(rg); rg.connect(comp); MUSIC.rv = rv;
  MUSIC.mode = MUSIC.want; MUSIC.step = 0; MUSIC.next = c.currentTime + 0.1;
  MUSIC.bus.gain.setTargetAtTime(AU.on ? 0.58 : 0, c.currentTime, 1.2);
  MUSIC.timer = setInterval(musicTick, 90);
}
async function musicRenderTest(sec = 12, mode = 'elah', inten = 0.8) {
  const keep = { ctx: AU.ctx, master: AU.master, noise: AU.noise, bus: MUSIC.bus, inn: MUSIC.in, rv: MUSIC.rv, timer: MUSIC.timer, next: MUSIC.next, step: MUSIC.step, mode: MUSIC.mode, inten: MUSIC.inten, on: AU.on };
  const off = new OfflineAudioContext(2, 44100 * sec, 44100); AU.ctx = off; AU.on = true; AU.master = off.createGain(); AU.master.gain.value = 0.6; AU.master.connect(off.destination);
  const nb = off.createBuffer(1, off.sampleRate * 2, off.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; AU.noise = nb;
  MUSIC.bus = null; MUSIC.want = mode; musicStart(); clearInterval(MUSIC.timer); MUSIC.bus.gain.cancelScheduledValues(0); MUSIC.bus.gain.value = 0.58; MUSIC.inten = inten;
  const cfg = MUSIC_CFG[mode]; musicSchedule(cfg, 60 / cfg.bpm / 4, sec - 0.7);
  const buf = await off.startRendering();
  Object.assign(AU, { ctx: keep.ctx, master: keep.master, noise: keep.noise, on: keep.on }); Object.assign(MUSIC, { bus: keep.bus, in: keep.inn, rv: keep.rv, timer: keep.timer, next: keep.next, step: keep.step, mode: keep.mode, inten: keep.inten });
  const L = buf.getChannelData(0), R = buf.getChannelData(1), pcm = new Int16Array(L.length * 2); for (let i = 0; i < L.length; i++) { pcm[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
  let bin = ''; const u8 = new Uint8Array(pcm.buffer); for (let i = 0; i < u8.length; i += 32768) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(bin);
}
function musicMute(on) { if (MUSIC.bus) MUSIC.bus.gain.setTargetAtTime(on ? 0.58 : 0, AU.ctx.currentTime, 0.15); }
function mOut(node, wet = 0.3) { node.connect(MUSIC.in); if (wet > 0) { const g = AU.ctx.createGain(); g.gain.value = wet; node.connect(g); g.connect(MUSIC.rv); } }
function mDrum(t, f = 1, v = 1) { // taiko-like war drum
  const c = AU.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(120 * f, t); o.frequency.exponentialRampToValueAtTime(44 * f, t + 0.32);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.85 * v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + 0.62); o.connect(g); mOut(g, 0.35); o.start(t); o.stop(t + 0.66);
  const o2 = c.createOscillator(), g2 = c.createGain(); o2.type = 'triangle'; o2.frequency.setValueAtTime(230 * f, t); o2.frequency.exponentialRampToValueAtTime(110 * f, t + 0.18); // the skin's knock, so it carries on phone speakers
  g2.gain.setValueAtTime(0.0001, t); g2.gain.linearRampToValueAtTime(0.38 * v, t + 0.004); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.25); o2.connect(g2); mOut(g2, 0.3); o2.start(t); o2.stop(t + 0.27);
  const s = c.createBufferSource(); s.buffer = AU.noise; const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 420 * f; const ng = c.createGain(); ng.gain.setValueAtTime(0.5 * v, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  s.connect(fl); fl.connect(ng); mOut(ng, 0.25); s.start(t, Math.random()); s.stop(t + 0.14);
}
function mRim(t, v = 1) { // frame drum / hand clap
  const c = AU.ctx, s = c.createBufferSource(); s.buffer = AU.noise; const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 1900; fl.Q.value = 1.4;
  const g = c.createGain(); g.gain.setValueAtTime(0.32 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09); s.connect(fl); fl.connect(g); mOut(g, 0.4); s.start(t, Math.random()); s.stop(t + 0.1);
}
// Plucked Kinnor (Ancient 10-string Lyre of David) synthesizer
function mKinnor(t, f, v = 1) {
  if (!AU.ctx || !AU.on) return;
  const c = AU.ctx;
  // Fundamental plucked string with natural metallic decay
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(0.45 * v, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
  o.connect(g); mOut(g, 0.45);
  o.start(t); o.stop(t + 1.7);

  // High sympathetic harmonic ring
  const h = c.createOscillator(), hg = c.createGain();
  h.type = 'sine';
  h.frequency.setValueAtTime(f * 2.76, t);
  hg.gain.setValueAtTime(0.18 * v, t);
  hg.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
  h.connect(hg); mOut(hg, 0.5);
  h.start(t); h.stop(t + 0.95);
}

function mString(t, f, dur, v = 1, cut = 900) { // bowed low string: two detuned saws through a swelling low-pass
  const c = AU.ctx, g = c.createGain(), fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 2; fl.frequency.setValueAtTime(cut * 0.4, t); fl.frequency.linearRampToValueAtTime(cut, t + Math.min(0.12, dur * 0.4));
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.13 * v, t + 0.03); g.gain.setValueAtTime(0.13 * v, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  for (const d of [-7, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(fl); o.start(t); o.stop(t + dur + 0.02); }
  fl.connect(g); mOut(g, 0.3);
}
function mPad(t, f, dur, v = 1) { // slow swell under each bar (root, fifth, octave)
  const c = AU.ctx, g = c.createGain(), fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 520;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06 * v, t + dur * 0.45); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  for (const r of [1, 1.5, 2]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * r; o.detune.value = (Math.random() - 0.5) * 14; o.connect(fl); o.start(t); o.stop(t + dur + 0.05); }
  fl.connect(g); mOut(g, 0.55);
}
function musicTick() {
  if (!AU.ctx || !MUSIC.bus || document.hidden) return; const c = AU.ctx;
  const cfg = MUSIC_CFG[MUSIC.mode] || MUSIC_CFG.elah; const st = 60 / cfg.bpm / 4;
  // intensity: calmer in menus and story cards, fuller in fights, fullest for Goliath and the pillars
  const fight = G.phase === 'play' && (G.stage === 'escape' || (G.enemies && G.enemies.some(e => e.alive && e.obj.visible)) || G.boss || G.fin);
  MUSIC.inten += ((fight ? (G.boss || G.fin ? 1 : 0.7) : 0.25) - MUSIC.inten) * 0.05;
  if (trackTick()) { motifTick(c); MUSIC.next = c.currentTime + 0.05; return; }   // recorded score + original chapter motif layer
  if (MUSIC.next < c.currentTime - 0.5) MUSIC.next = c.currentTime + 0.05;
  musicSchedule(cfg, st, c.currentTime + 0.3);
}
// ---- recorded score (CC0, see credits): one loop per level and one for the menu, streamed, cross-faded; the synth score is the fallback
const TRACK = { el: null, g: null, cur: '', failed: {} };
function trackTick() {
  if (Q.has('nosong')) return false;
  const MUSIC_BY_RUN = { 1:'l1', 2:'l2', 3:'l3', 4:'l4', 5:'l5', 6:'l6', 7:'l1', 8:'l2', 9:'l4', 10:'l3', 11:'l6', 12:'l5', 13:'l3', 14:'l5', 15:'l3', 16:'l1', 17:'l2', 18:'l6', 19:'l4', 20:'l2', 21:'l1', 22:'l6', 23:'l2', 24:'l5', 25:'l4', 26:'l6', 27:'l1', 28:'l3', 29:'l5', 30:'l2', 31:'l4', 32:'l5', 33:'l2', 34:'l6', 35:'l3', 36:'l6' }; const c = AU.ctx, want = (G.phase === 'title' || G.phase === 'loading') ? 'menu' : (MUSIC_BY_RUN[LEVEL] || 'l1');
  if (TRACK.failed[want]) { if (TRACK.g) TRACK.g.gain.setTargetAtTime(0, c.currentTime, 0.3); MUSIC.bus.gain.setTargetAtTime(AU.on ? 0.58 : 0, c.currentTime, 0.4); return false; }
  if (TRACK.cur !== want) {
    if (TRACK.el) { const oel = TRACK.el, og = TRACK.g; oel.dataset.dead = '1'; og.gain.setTargetAtTime(0, c.currentTime, 0.45); setTimeout(() => { try { oel.pause(); oel.removeAttribute('src'); oel.load(); } catch (e) { } }, 2500); }
    const el = new Audio(); el.loop = true; el.preload = 'metadata'; el.crossOrigin = 'anonymous'; el.src = 'audio/music_' + want + '.mp3';
    const g = c.createGain(); g.gain.value = 0; try { c.createMediaElementSource(el).connect(g); g.connect(AU.musicOut); } catch (e) { TRACK.failed[want] = true; return false; }
    el.addEventListener('error', () => { if (el.dataset.dead) return; TRACK.failed[want] = true; LOG('track_fail', { want }); });
    el.play().catch(() => { });
    Object.assign(TRACK, { el, g, cur: want }); LOG('track', { want });
  }
  if (TRACK.el.paused && AU.on && !G.paused) TRACK.el.play().catch(() => { });
  const target = !AU.on ? 0 : want === 'menu' ? 0.9 : G.paused ? 0.25 : 0.5 + 0.4 * MUSIC.inten;
  TRACK.g.gain.setTargetAtTime(target, c.currentTime, 0.5);
  MUSIC.bus.gain.setTargetAtTime(0, c.currentTime, 0.3);
  return true;
}
// ---- recorded hit sounds (Kenney Impact Sounds + RPG Audio, CC0), layered over the synth
const SMP = { buf: {}, list: { hit: ['hit1', 'hit2', 'hit3'], metal: ['metal1', 'metal2'], wood: ['wood1'], coin: ['coin'], draw: ['draw'] } };
function loadSamples() {
  const c = AU.ctx; for (const names of Object.values(SMP.list)) for (const n of names) fetch('audio/sfx_' + n + '.mp3').then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(d => { SMP.buf[n] = d; }).catch(() => { });
}
function smp(kind, vol = 1, rate = 1) {
  if (!AU.ctx || !AU.on) return false; const names = SMP.list[kind].filter(n => SMP.buf[n]); if (!names.length) return false;
  const s = AU.ctx.createBufferSource(); s.buffer = SMP.buf[names[(Math.random() * names.length) | 0]]; s.playbackRate.value = rate * (0.92 + Math.random() * 0.16);
  const g = AU.ctx.createGain(); g.gain.value = vol; s.connect(g); g.connect(AU.master); s.start(); return true;
}

// Original WebAudio motif per chapter (all 36), layered quietly under the
// existing licensed/CC0 recorded track (never replaces it at full volume).
let _motifNext=0,_motifStep=0;
function motifTick(c){
  if(LEVEL<13||G.phase!=='play'||!AU.on||G.paused)return;
  const m=motifFor(LEVEL);if(!m)return;
  if(_motifNext<c.currentTime)_motifNext=c.currentTime+0.08;
  const beat=60/m.bpm;
  while(_motifNext<c.currentTime+0.35){
    const step=m.scale[_motifStep%m.scale.length],f=m.root*Math.pow(2,step/12)*2;
    if(_motifStep%2===0)mKinnor(_motifNext,f,0.16+MUSIC.inten*0.12);
    if(_motifStep%8===0)mPad(_motifNext,m.root,beat*8,0.35);
    if(_motifStep%4===2)mRim(_motifNext,0.22+MUSIC.inten*0.2);
    if(_motifStep%16===0)mString(_motifNext,m.root/2,beat*8,0.32,520);
    if(_motifStep%8===4)mKinnor(_motifNext,m.root*Math.pow(2,7/12)*2,0.1+MUSIC.inten*0.08);
    if(MUSIC.inten>0.72&&_motifStep%16===12)mDrum(_motifNext,1.25,0.42);
    _motifStep++;_motifNext+=beat/2;
  }
  if(MUSIC.bus)MUSIC.bus.gain.setTargetAtTime(0.34,c.currentTime,0.4);
}
function bossPatternTrigger(e,phase){
  const pattern=e.bossPattern;if(!pattern)return;const action=phase===2?pattern.phase2:pattern.phase3;
  const spawn=(kind,x,z,delay=0)=>{let zz=Math.max(ARENA.z0+1,Math.min(ARENA.z1-1,WORLD==='jericho'?Math.max(z,-24):z));let xx=LEVEL===32?Math.max(-9.5,Math.min(9.5,x)):Math.max(ARENA.x0+1,Math.min(ARENA.x1-1,x));const pt=clampArenaPoint({x:xx,z:zz},ARENA,WORLD,0.3);xx=pt.x;zz=WORLD==='temple'?Math.max(zz,-8.5):pt.z;const a=spawnEnemy(kind,xx,zz,delay);a.objectiveAdd=true;if(G.isEndless){let scale=1+((G.hordeWave||1)-1)*.08;if(G.waveModifier==='Armoured host')scale*=1.25;a.hp=a.maxHp=Math.round(a.maxHp*scale);a.dmg=Math.round((a.dmg||14)*(1+((G.hordeWave||1)-1)*.04));if(G.waveModifier==='Swift host')a.speed*=1.18;if(G.waveModifier==='Dust storm')a.speed*=.9;}return a;};
  if(action==='adds'){for(let i=0;i<(e.growthBoss?.adds||2);i++)spawn(i%2?'archer':'phil',e.pos.x+(i?5:-5),e.pos.z-4,i*.35);}
  else if(action==='shields'){spawn('shield',e.pos.x-3.2,e.pos.z-2);spawn('shield',e.pos.x+3.2,e.pos.z-2,.25);}
  else if(action==='archers'){spawn('archer',e.pos.x-10,e.pos.z-7);spawn('archer',e.pos.x+10,e.pos.z-7,.3);if(phase===3)spawn('archer',e.pos.x,e.pos.z-12,.55);}
  else if(action==='charger'){e.speed*=1.22;e.dmg*=1.08;e.atkCd=Math.min(e.atkCd||1,.25);e.vel.addScaledVector(tmpV.copy(P.pos).sub(e.pos).setY(0).normalize(),5.5);}
  else if(action==='duelist'){e.atkCd=Math.min(e.atkCd||1,.2);e.speed*=1.1;}
  else if(action==='zealot'){e.speed*=1.16;e.dmg*=1.14;}
  toastText(`${patternName(pattern)}: ${patternTell(pattern)}`,2600);effortVoice('boss',phase===3?1:.8);
  LOG('boss_pattern',{pattern:pattern.id,action,phase,level:LEVEL});
}
function bossPhase(e,phase,name){
  if(!e||e._phaseShown>=phase)return; if(phase===3&&(e._phaseShown||1)<2)bossPhase(e,2,name); // burst cannot skip phase 2 pattern/multipliers (§64)
  e._phaseShown=phase;e.speed=(e.speed||3)*(phase===2?1.07:1.12);e.dmg=(e.dmg||10)*(phase===2?1.08:1.14);e._phaseSpeedMult=(e._phaseSpeedMult||1)*(phase===2?1.07:1.12);e._phaseDmgMult=(e._phaseDmgMult||1)*(phase===2?1.08:1.14);bossPatternTrigger(e,phase); // §66 generic bosses read multipliers in updateBoss
  SFX.horn&&SFX.horn();shake(reducedMotion()?.1:.4);flashAt(e.pos.clone().setY(e.pos.y+2.3),3.6,.55,phase===2?0xffd98a:0xff7a40);
  toast(`<b>${tx('boss.phase',(name||e.kind||'BOSS').toUpperCase()+' · PHASE '+phase,{name:(name||e.kind||'BOSS').toUpperCase(),phase})}</b><br><i>${phase===2?tx('boss.phase2Tell','He presses harder — watch the tell.'):tx('boss.phase3Tell','Final fury — dodge, parry, finish him.')}</i>`,3200);
  LOG('boss_phase',{kind:e.kind,phase}); announceSr('announce.bossPhase',{name:name||e.kind||'Boss',phase},true); soundCaption('caption.bossPhase',{name:name||e.kind||'Boss',phase}); soundCaption('caption.horn');
}
function bossIntro(e,name){
  if(!e)return; $('bname').textContent=String(name||e.bossName||e.kind||'BOSS').toUpperCase(); $('boss-wrap').classList.remove('hidden','house'); const bb=$('boss-badge'); if(bb){bb.textContent=tx('boss.phaseArmoured',`👑 PHASE 1 · ARMOURED [${Math.round(e.hp)}/${e.maxHp}]`,{hp:Math.round(e.hp),max:e.maxHp});bb.className='boss-badge';} lastHud='';SFX.horn&&SFX.horn();shake(reducedMotion()?0.12:0.45);
  announceSr('announce.bossIntro',{name},true); soundCaption('caption.horn'); soundCaption('caption.bossTell',{name}); promptKey('objective.bossIncoming',{name},name+' approaches — watch the tell, dodge or parry!'); toast(`<b>⚔ ${name.toUpperCase()}</b><br><i>${tx('boss.introTell','Watch the dashed ring close — dodge or parry the committed strike.')}</i>`,3400);
  flashAt(e.pos.clone().setY(e.pos.y+2.2),3.2,0.5,0xffd98a);
  if(!reducedMotion()){const hp=e.headPos(new THREE.Vector3());G.cine={pos:new THREE.Vector3(e.pos.x+2.6,e.pos.y+2.1,e.pos.z+5.2),look:hp,snap:false};after(1500,()=>{if(G.phase==='play')G.cine=null;});}
}
function musicSchedule(cfg, st, until) {
  while (MUSIC.next < until) {
    const t = MUSIC.next, s = MUSIC.step % 16, bar = Math.floor(MUSIC.step / 16) % 8, I = MUSIC.inten;
    const f0 = cfg.root * Math.pow(2, cfg.roots[bar] / 12);
    if (s === 0) mPad(t, f0, st * 16, 0.6 + I * 0.5);
    // Lyre of David (Kinnor) melodic voice
    if (s === 0 || s === 6 || s === 12) {
      const lyrePitch = f0 * (s === 0 ? 2 : s === 6 ? 3 : 2.5);
      mKinnor(t, lyrePitch, 0.6 + (1 - Math.min(1, I)) * 0.4);
    }
    if (s === 0 || s === 6 || s === 8 || (s === 11 && I > 0.5) || (s === 14 && bar % 2 === 1)) mDrum(t, s === 0 ? 0.9 : 1, (s === 0 ? 1 : 0.75) * (0.45 + I * 0.55));
    if (I > 0.55 && (s === 3 || s === 13) && bar % 4 === 3) mDrum(t, 1.35, 0.5);
    if (s === 4 || s === 12) mRim(t, 0.4 + I * 0.6); else if (I > 0.75 && s % 2 === 1 && Math.random() < 0.35) mRim(t, 0.25);
    if (cfg.night && s === 0 && bar % 2 === 0) mString(t, f0 * 8 * Math.pow(2, (bar % 4 ? 7 : 3) / 12), st * 14, 0.22, 2600);
    if (cfg.night && I > 0.5 && (s === 2 || s === 10) && Math.random() < 0.5) mDrum(t, 1.6, 0.25);
    if (I > 0.35 && s % 2 === 0) { const pat = cfg.night ? [0, 3, 0, 1, 0, 7, 5, 1] : [0, 0, 12, 0, 1, 0, 7, 0]; const n = pat[(s / 2) % 8]; mString(t, f0 * Math.pow(2, n / 12), st * 1.8, (n === 0 ? 0.85 : 1) * (0.5 + I * 0.6), 650 + I * 900); }
    if (I > 0.8 && s === 8 && bar % 2 === 0) mString(t, f0 * 2 * Math.pow(2, 7 / 12), st * 7, 0.55, 1400);
    MUSIC.step++; MUSIC.next += st;
  }
}

function tone(type, f0, f1, dur, vol = 0.3, delay = 0) {
  if (!AU.ctx || !AU.on) return; const c = AU.ctx, t = c.currentTime + delay; const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(AU.master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, f0, f1, vol = 0.3, type = 'bandpass', q = 1, delay = 0) {
  if (!AU.ctx || !AU.on) return; const c = AU.ctx, t = c.currentTime + delay; const s = c.createBufferSource(); s.buffer = AU.noise; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(g); g.connect(AU.master); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
// Original procedural effort-voice layer: filtered saw + breath noise.
// It suggests exertion without pretending to be recorded speech/narration.
let _effortAt=0,_effortSeed=0;
function effortVoice(kind='swing',intensity=.6){
  if(!AU.ctx||!AU.on||G.paused)return;const nowMs=performance.now();if(nowMs-_effortAt<170)return;_effortAt=nowMs;
  const p=effortProfile(kind,intensity,++_effortSeed),c=AU.ctx,t=c.currentTime;
  const o=c.createOscillator(),f=c.createBiquadFilter(),g=c.createGain();
  o.type='sawtooth';o.frequency.setValueAtTime(p.f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(35,p.f1),t+p.duration);
  f.type='bandpass';f.frequency.setValueAtTime(p.formant,t);f.frequency.exponentialRampToValueAtTime(p.formant*.72,t+p.duration);f.Q.value=2.4;
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(p.gain,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+p.duration);
  o.connect(f);f.connect(g);g.connect(AU.master);o.start(t);o.stop(t+p.duration+.03);
  noise(p.duration*.8,p.formant*1.7,p.formant*.8,p.breath,'bandpass',1.1);
  LOG('effort_voice',{kind,intensity:+intensity.toFixed(2)});
}
const SFX = {
  effort: effortVoice,
  swing: () => { noise(0.22, 1800, 500, 0.25, 'bandpass', 1.2); effortVoice('swing',.55); },
  swoosh: () => noise(0.18, 2200, 800, 0.2, 'bandpass', 1.5),
  parry: () => {
    effortVoice('parry',.75);
    tone('square', 1400, 1150, 0.28, 0.2);
    tone('triangle', 2200, 1900, 0.35, 0.16);
    noise(0.14, 6000, 3000, 0.3, 'highpass');
    [1046, 1318].forEach((f, i) => tone('sine', f, f, 0.5, 0.09, i * 0.05));
  },
  shatter: () => {
    noise(0.4, 7000, 1200, 0.45, 'highpass');
    tone('sawtooth', 320, 90, 0.35, 0.15);
  },
  execute: () => {
    effortVoice('execute',.95);
    tone('sawtooth', 80, 40, 1.2, 0.3);
    noise(0.6, 1200, 100, 0.5, 'lowpass');
    [523, 784, 1046].forEach((f, i) => tone('sine', f, f, 0.8, 0.1, i * 0.08));
  },
  hit: () => { const s = smp('hit', 0.9); tone('sine', 140, 50, 0.18, s ? 0.3 : 0.55); noise(0.12, 900, 200, s ? 0.15 : 0.35, 'lowpass', 0.8); },
  clang: () => { if (smp('metal', 0.8)) return; tone('square', 820, 760, 0.25, 0.08); tone('triangle', 1240, 1180, 0.4, 0.12); noise(0.08, 4000, 2500, 0.15, 'highpass'); },
  sling: () => { noise(0.35, 300, 2400, 0.22, 'bandpass', 3); tone('sine', 300, 900, 0.25, 0.05); },
  coin: () => { if (smp('coin', 0.7)) return; tone('triangle', 1320, 1320, 0.12, 0.12); tone('triangle', 1980, 1980, 0.2, 0.1, 0.06); },
  hurt: () => { effortVoice('hurt',.8); tone('sawtooth', 220, 110, 0.25, 0.12); noise(0.15, 600, 200, 0.3, 'lowpass'); },
  roar: () => { tone('sawtooth', 95, 55, 1.2, 0.22); tone('sawtooth', 71, 45, 1.3, 0.18); noise(1.0, 500, 150, 0.25, 'lowpass'); },
  slam: () => { tone('sine', 70, 28, 0.7, 0.8); noise(0.6, 400, 60, 0.6, 'lowpass'); },
  angel: () => { [523, 659, 784, 1046].forEach((f, i) => tone('sine', f, f, 1.6, 0.09, i * 0.12)); },
  win: () => { [392, 523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.9, 0.12, i * 0.16)); },
  dodge: () => { noise(0.25, 600, 200, 0.18, 'bandpass', 0.7); effortVoice('dodge',.45); },
  buy: () => { tone('triangle', 660, 660, 0.1, 0.12); tone('triangle', 990, 990, 0.25, 0.12, 0.08); },
  spirit: () => { tone('sine', 55, 30, 1.4, 0.7); noise(1.2, 300, 60, 0.5, 'lowpass'); [392, 494, 587, 784].forEach((f, i) => tone('triangle', f, f * 1.01, 1.3, 0.07, 0.05 + i * 0.05)); },
  bow: () => { tone('triangle', 180, 120, 0.12, 0.12); noise(0.25, 2500, 900, 0.12, 'bandpass', 4, 0.03); },
  rumble: () => { noise(2.0, 160, 40, 0.5, 'lowpass', 0.7); tone('sine', 45, 30, 1.8, 0.4); },
  collapse: () => {
    // the crack: a sharp split, then a sub-bass rumble that swells for seconds, with stone grinding on top
    noise(0.35, 6000, 1500, 0.7, 'highpass', 0.7); tone('square', 90, 30, 0.5, 0.25); noise(0.5, 2500, 300, 0.5, 'bandpass', 1.5, 0.05);
    if (!AU.ctx || !AU.on) return; const c = AU.ctx, t = c.currentTime;
    const sub = c.createOscillator(), sub2 = c.createOscillator(), g = c.createGain(); sub.type = 'sine'; sub2.type = 'triangle';
    sub.frequency.setValueAtTime(42, t); sub.frequency.exponentialRampToValueAtTime(24, t + 7); sub2.frequency.setValueAtTime(31, t); sub2.frequency.exponentialRampToValueAtTime(19, t + 7);
    g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.8); g.gain.setValueAtTime(0.9, t + 4.5); g.gain.exponentialRampToValueAtTime(0.001, t + 8);
    sub.connect(g); sub2.connect(g); g.connect(AU.master); sub.start(t); sub2.start(t); sub.stop(t + 8.1); sub2.stop(t + 8.1);
    noise(7.5, 260, 35, 1.0, 'lowpass', 0.6); noise(5, 1400, 200, 0.22, 'bandpass', 0.6, 0.3);
    [0.3, 0.75, 1.1, 1.6, 2.1, 2.7, 3.3, 4.0].forEach((d, i) => { noise(0.9, 700, 60, 0.75 - i * 0.05, 'lowpass', 0.9, d); tone('sine', 65, 25, 0.9, 0.6 - i * 0.04, d); });
    SFX.shout();
  },
  thud: () => { smp('wood', 0.6, 0.7); tone('sine', 80, 30, 0.5, 0.5); noise(0.4, 500, 60, 0.4, 'lowpass', 0.8); },
  shout: () => { for (let i = 0; i < 6; i++) noise(0.7 + Math.random() * 0.4, 500 + Math.random() * 400, 300, 0.07, 'bandpass', 3, i * 0.08); },
  burn: () => { noise(0.9, 3000, 600, 0.3, 'highpass', 0.5); tone('sawtooth', 120, 400, 0.5, 0.06); },
  horn: () => { tone('sawtooth', 220, 220, 1.0, 0.07); tone('sawtooth', 330, 330, 1.0, 0.05, 0.05); },
  shofar: () => {
    tone('sawtooth', 174.6, 174.6, 2.8, 0.25);
    tone('sawtooth', 261.6, 261.6, 2.7, 0.18, 0.08);
    tone('sine', 87.3, 87.3, 3.2, 0.35);
    noise(2.5, 450, 180, 0.18, 'bandpass', 1.8);
  },
  // ── AAA Visceral Kinesthetic Synthesizers ──
  boneCrunch: () => {
    if (!AU.ctx || !AU.on) return;
    const c = AU.ctx, t = c.currentTime;
    // 35Hz Sub-bass punch (chest-thumping physical impact)
    const sub = c.createOscillator(), sg = c.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(75, t);
    sub.frequency.exponentialRampToValueAtTime(32, t + 0.14);
    sg.gain.setValueAtTime(0.7, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    sub.connect(sg); sg.connect(AU.master);
    sub.start(t); sub.stop(t + 0.24);

    // Bone fracture crackle
    noise(0.08, 1800, 350, 0.5, 'bandpass', 2.5);
    noise(0.12, 600, 120, 0.65, 'lowpass', 1.2, 0.02);
  },
  heavyDeflect: () => {
    if (!AU.ctx || !AU.on) return;
    const c = AU.ctx, t = c.currentTime;
    // High-tensile bronze clang
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1450, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.45);
    g.gain.setValueAtTime(0.8, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(g); g.connect(AU.master);
    osc.start(t); osc.stop(t + 0.52);

    // Sub-harmonic body reverberation
    tone('sine', 95, 40, 0.3, 0.55);
    noise(0.15, 3200, 800, 0.35, 'highpass', 1.0);
  },
  fleshGore: () => {
    noise(0.18, 480, 90, 0.5, 'lowpass', 1.6);
    smp('hit', 0.8, 0.85);
  }
};

// ------------------------------------------------------------------ game state
const G = { flowId: 0, captives: [], divided: false, phase: 'loading', covenant: null, shrineCovenant: null, relics: [], wave: 0, coins: 0, armour: 0, kills: 0, t0: 0, angelUsed: false, up: UP0(), spirit: 0, fin: null, stage: null, jawItem: null, slow: 1, slowT: 0, hitstop: 0, shake: 0, paused: false, cine: null, boss: null, extraBosses: [], enemies: [], log: [], fpsLog: [] };
const LOG = (type, data = {}) => { G.log.push({ t: +(performance.now() / 1000).toFixed(2), type, ...data }); if (G.log.length > 400) G.log.shift(); };
let P, MOSES, ANGEL, MELCH;
const CAM = { yaw: 0, pitch: 0.33, pitchOff: 0, dist: 6.9, tgt: new THREE.Vector3(), lastDrag: -10, pos: new THREE.Vector3(0, 6, 14) };
const dagonSamson = () => !!(G.isEndless && G.endlessVariant === 'dagon'); // §78 endless hero loadouts, not David's (LEVEL is forced to 1 in endless)
const jerichoJoshua = () => !!(G.isEndless && G.endlessVariant === 'jericho');
const lionsDaniel = () => !!(G.isEndless && G.endlessVariant === 'lions'); // §79 Daniel loadout, not David's
let STATS = () => dagonSamson()
  ? ({ maxHp: 120 + 30 * G.up.bronze, staff: 30 * (1 + 0.3 * (G.up.jaw || 0)), sling: 0, slingCd: 1, spiritGain: 1 + 0.3 * (G.up.spirit || 0), wave: 48 * (1 + 0.3 * (G.up.spirit || 0)) })
  : jerichoJoshua()
  ? ({ maxHp: 135 + 30 * G.up.bronze, staff: 29 * (1 + 0.3 * (G.up.sword || 0)), sling: 26 * (1 + 0.4 * (G.up.bow || 0)), slingCd: Math.max(0.4, 0.85 - 0.14 * (G.up.bow || 0)), spiritGain: 0.8, wave: 44, ally: 13 * (1 + 0.3 * (G.up.men || 0)), allyHp: 120 * (1 + 0.3 * (G.up.men || 0)) })
  : lionsDaniel()
  ? ({ maxHp: 100 + 30 * G.up.bronze, staff: 18, sling: 0, slingCd: 1, spiritGain: 1.2, wave: 35 })
  : LEVEL === 11
  ? ({ maxHp: 150 + 30 * G.up.bronze, staff: 32 * (1 + 0.3 * (G.up.sword || 0)), sling: 28 * (1 + 0.4 * (G.up.bow || 0)), slingCd: Math.max(0.4, 0.75 - 0.1 * (G.up.bow || 0)), spiritGain: 1.15, wave: 55, ally: 16 * (1 + 0.3 * (G.up.men || 0)), allyHp: 160 * (1 + 0.3 * (G.up.men || 0)) })
  : LEVEL === 12
  ? ({ maxHp: 120 + 30 * G.up.bronze, staff: 28 * (1 + 0.3 * (G.up.staff || 0)), sling: 0, slingCd: 1, spiritGain: 1.3, wave: 45 })
  : LEVEL === 10
  ? ({ maxHp: 130 + 30 * G.up.bronze, staff: 30 * (1 + 0.3 * (G.up.staff || 0)), sling: 25, slingCd: 0.85, spiritGain: 1.1, wave: 55 })
  : LEVEL === 9
  ? ({ maxHp: 100 + 30 * G.up.bronze, staff: 18, sling: 0, slingCd: 1, spiritGain: 1.2, wave: 35 })
  : LEVEL === 8
  ? ({ maxHp: 130 + 30 * G.up.bronze, staff: 28 * (1 + 0.3 * G.up.sword), sling: 25 * (1 + 0.4 * G.up.bow), slingCd: Math.max(0.4, 0.85 - 0.14 * G.up.bow), spiritGain: 0.85, wave: 42, ally: 12 * (1 + 0.3 * G.up.men), allyHp: 110 * (1 + 0.3 * G.up.men) })
  : LEVEL === 7
  ? ({ maxHp: 135 + 30 * G.up.bronze, staff: 29 * (1 + 0.3 * G.up.sword), sling: 26 * (1 + 0.4 * G.up.bow), slingCd: Math.max(0.4, 0.85 - 0.14 * G.up.bow), spiritGain: 0.8, wave: 44, ally: 13 * (1 + 0.3 * G.up.men), allyHp: 120 * (1 + 0.3 * G.up.men) })
  : LEVEL === 6
  ? ({ maxHp: 160 + 30 * G.up.bronze, staff: 32 * (1 + 0.3 * G.up.sword), sling: 28 * (1 + 0.4 * G.up.bow), slingCd: Math.max(0.4, 0.85 - 0.14 * G.up.bow), ally: 16 * (1 + 0.3 * G.up.men), allyHp: 170 * (1 + 0.3 * G.up.men), spiritGain: 0.9, wave: 50 })
  : LEVEL === 5
  ? ({ maxHp: 140 + 30 * G.up.bronze, staff: 30 * (1 + 0.3 * G.up.sword), sling: 27 * (1 + 0.4 * G.up.bow), slingCd: Math.max(0.4, 0.85 - 0.14 * G.up.bow), ally: 14 * (1 + 0.3 * G.up.men), allyHp: 130 * (1 + 0.3 * G.up.men), spiritGain: 0.75, wave: 42 })
  : LEVEL === 4
  ? ({ maxHp: 130 + 30 * G.up.bronze, staff: 30 * (1 + 0.3 * G.up.staff), sling: 24 * (1 + 0.4 * G.up.sling), slingCd: Math.max(0.45, 0.9 - 0.15 * G.up.sling), spiritGain: 0.8, wave: 45 })
  : LEVEL === 3
  ? ({ maxHp: 110 + 30 * G.up.bronze, staff: 27 * (1 + 0.3 * G.up.sword), sling: 26 * (1 + 0.4 * G.up.bow), slingCd: Math.max(0.4, 0.85 - 0.14 * G.up.bow), ally: 13 * (1 + 0.3 * G.up.men), allyHp: 120 * (1 + 0.3 * G.up.men), spiritGain: 0.75, wave: 40 })
  : LEVEL === 2
  ? ({ maxHp: 120 + 30 * G.up.bronze, staff: 30 * (1 + 0.3 * G.up.jaw) * (P && P.hasJaw === false ? 0.5 : 1), sling: 0, slingCd: 1, spiritGain: 1 + 0.3 * G.up.spirit, wave: 48 * (1 + 0.3 * G.up.spirit), push: (1 / 13) * (1 + 0.15 * G.up.spirit) })
  : ({ maxHp: 100 + 30 * G.up.bronze, staff: 24 * (1 + 0.3 * G.up.staff), sling: 30 * (1 + 0.4 * G.up.sling), slingCd: Math.max(0.45, 0.95 - 0.17 * G.up.sling), spiritGain: 0.7, wave: 38 });

// ------------------------------------------------------------------ input
const IN = { x: 0, y: 0, kx: 0, ky: 0, q: null, keys: {}, push: false, pushLatch: false, sprintLatch: false, attackTouch: false, attackPad: false, attackZone: false };
// Keys pressed/held while a dialog is open stay suppressed until keyup.
const _suppressedKeys = new Set();
const isOneHandLayout = (tl = SETTINGS.touchLayout) => typeof tl === 'string' && tl.startsWith('one-');
const attackHeld = () => !!(IN.attackTouch || IN.attackPad || IN.attackZone || IN.keys[SETTINGS.remap.attack] || IN.keys.Enter);
let _holdAttackWas = false, _holdAttackArmed = false;
const holdAttackValid = () => !!SETTINGS.holdAttack && G.phase === 'play' && !G.paused && !G.cine && !G.nonCombat && G.stage !== 'escape' && !!P && !P.bound && !['dead','push','spirit','execute','cine','hit','bound'].includes(P.state) && !(typeof anyDialogOpen === 'function' && anyDialogOpen());
function tickHoldAttack() { const physical = attackHeld(); if (!SETTINGS.holdAttack || !physical) { _holdAttackWas = false; _holdAttackArmed = false; return; } if (!_holdAttackWas) { _holdAttackWas = true; _holdAttackArmed = holdAttackValid(); return; } if (!holdAttackValid()) _holdAttackArmed = false; }
const takeAttack = (windowSec) => take('attack', windowSec) || (_holdAttackArmed && attackHeld() && holdAttackValid());
// Declared early: diagnostics/QA read it before the gyro section runs.
let GYRO = { active: false, listening: false, permission: 'unknown', pending: false, beta: 0, gamma: 0, baseBeta: null, baseGamma: null, smoothRate: 0, retryArmed: false };
// Last input kind drives menu focus (P1-6): keyboard/gamepad players get
// PLAY focused when the menu shows; touch/mouse players get no focus ring.
let _lastInputKind = '';
addEventListener('keydown', () => { _lastInputKind = 'keyboard'; document.body.classList.remove('pad-nav'); }, true);
addEventListener('pointerdown', (e) => { _lastInputKind = e.pointerType || 'pointer'; document.body.classList.remove('pad-nav'); if(e.pointerType==='touch'&&!isTouch){isTouch=true;if((G.phase==='play'||G.phase==='adullam')&&$('touch'))$('touch').classList.remove('hidden');if(typeof renderTitle==='function'&&$('title')?.classList.contains('show'))renderTitle();} }, true); // §70 first real touch on a hybrid device enables touch UI
// Push/sprint hold-vs-toggle (Settings): toggle flips a latch, hold uses
// the physical press. Sprint latch is escape+moving gated (core/input.js).
const pushHeld = () => (SETTINGS.pushMode === 'toggle' ? IN.pushLatch : (IN.push || IN.pushPad || !!IN.keys[SETTINGS.remap.push])) || (BOT && BOTI.push);
function syncLatchVisuals() { const bp = $('b-push'), ba = $('b-attack'); if (bp) { bp.classList.toggle('latched', SETTINGS.pushMode === 'toggle' && IN.pushLatch); if (SETTINGS.pushMode === 'toggle') bp.setAttribute('aria-pressed', String(IN.pushLatch)); else bp.removeAttribute('aria-pressed'); } if (ba) { ba.classList.toggle('latched', SETTINGS.sprintMode === 'toggle' && IN.sprintLatch); if (SETTINGS.sprintMode === 'toggle' && typeof G !== 'undefined' && G.stage === 'escape') ba.setAttribute('aria-pressed', String(IN.sprintLatch)); else ba.removeAttribute('aria-pressed'); } }
function flipPushLatch() { if (SETTINGS.pushMode !== 'toggle') return; IN.pushLatch = !IN.pushLatch; syncLatchVisuals(); }
function flipSprintLatch() { IN.sprintLatch = nextSprintLatch({ mode: SETTINGS.sprintMode, latch: IN.sprintLatch, active: typeof G !== 'undefined' && G.phase === 'play' && !G.paused && G.stage === 'escape', moving: Math.hypot(IN.x + IN.kx, IN.y + IN.ky) > 0.3 }); syncLatchVisuals(); }
function clearSprintLatch() { if (IN.sprintLatch) { IN.sprintLatch = false; syncLatchVisuals(); } }
function clearLatches() { IN.pushLatch = false; IN.sprintLatch = false; syncLatchVisuals(); }
// Facilitator session summary (P1-12): this page-load only, never sent.
const SESSION = { t0: Date.now(), tried: new Set(), won: new Set(), attempts: 0, deaths: 0, endless: 0 };
const now = () => performance.now() / 1000;
const _pressQ = createPressQueue(now); IN.q = _pressQ.q;
function press(k) { _pressQ.press(k); if (!BOT) audioInit(); }
const take = _pressQ.take;

function applyTouchLayout() {
  const t = $('touch');
  if (!t) return;
  const tl = SETTINGS.touchLayout || 'standard';
  t.classList.toggle('touch-large', tl === 'large' || tl === 'left-large');
  t.classList.toggle('touch-left', tl === 'left' || tl === 'left-large' || tl === 'one-left' || tl === 'one-left-large');
  // One-hand: stick + every combat button cluster under one thumb (CSS arc).
  t.classList.toggle('touch-one', isOneHandLayout(tl));
  t.classList.toggle('touch-one-large', tl === 'one-right-large' || tl === 'one-left-large');
  // Opacity applies to the touch controls only (buttons + stick via CSS var),
  // never the HUD; clamped again here so a hand-edited setting cannot hide them.
  t.style.setProperty('--touch-opacity', String(Math.min(1, Math.max(.3, SETTINGS.touchOpacity ?? 1))));
  const stick = $('stick');
  if (stick) { stick.style.right = 'auto'; stick.style.left = (tl === 'left' || tl === 'left-large' || tl === 'one-right' || tl === 'one-right-large') ? 'calc(100% - 110px)' : '110px'; stick.style.top = 'calc(100% - 110px)'; }
}

// ── FPS Monitor HUD toggle (F9) ─────────────────────────────
document.addEventListener('keydown', (e) => {
  if (isTypingTarget(e)) return;
  if (e.code === 'F9') {
    const hud = document.getElementById('fps-hud');
    if (!hud) return;
    const on = hud.style.display === 'none' || hud.style.display === '';
    hud.style.display = on ? 'block' : 'none';
    if (on) AQE.renderHud();
  }
});

function setupInput() {
  const stick = $('stick'), knob = $('knob'), zone = $('stick-zone'); let sid = null, cx = 0, cy = 0, sDown = 0, sMoved = false; const R = 52;
  const cap = (el, id) => { try { el.setPointerCapture(id); } catch (e) { /* synthetic/inactive pointer */ } };
  const homeStick = () => { stick.style.right = 'auto'; stick.style.left = (SETTINGS.touchLayout === 'left' || SETTINGS.touchLayout === 'left-large' || SETTINGS.touchLayout === 'one-right' || SETTINGS.touchLayout === 'one-right-large') ? 'calc(100% - 110px)' : '110px'; stick.style.top = 'calc(100% - 110px)'; knob.style.transform = ''; stick.classList.remove('active'); };
  zone.addEventListener('pointerdown', (e) => { if (e.pointerType==='mouse'||sid !== null) return; /* §70 mouse click/drag stays canvas attack/camera */ sid = e.pointerId; cap(zone, sid); cx = e.clientX; cy = e.clientY; sDown = performance.now(); sMoved = false; if (isOneHandLayout()) IN.attackZone = true; stick.style.left = cx + 'px'; stick.style.top = cy + 'px'; stick.classList.add('active'); audioInit(); e.preventDefault(); });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId !== sid) return; let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); if (d > 12) { sMoved = true; IN.attackZone = false; } if (d > R) { dx *= R / d; dy *= R / d; } knob.style.transform = `translate(${dx}px,${dy}px)`; IN.x = dx / R; IN.y = dy / R; });
  const endStick = (click) => (e) => { if (e.pointerId !== sid) return; const tap = click && isOneHandLayout() && !sMoved && performance.now() - sDown < 300 && G.phase === 'play' && !SETTINGS.holdAttack; sid = null; IN.x = IN.y = 0; IN.attackZone = false; homeStick(); if (tap) press('attack'); };
  zone.addEventListener('pointerup', endStick(true)); zone.addEventListener('pointercancel', endStick(false)); zone.addEventListener('lostpointercapture', endStick(false));
  // Combat buttons track every holding finger (P1-8): one finger lifting
  // or sliding off must not cancel another finger's hold (sprint/push),
  // and a press on a button never becomes a camera drag.
  const held = new Map();
  const holdBtn = (id, onDown, sync) => {
    const b = $(id), ids = new Set(); held.set(id, ids);
    const release = (e) => { if (!ids.delete(e.pointerId)) return; if (!ids.size) b.classList.remove('down'); if (sync) sync(ids.size > 0); };
    b.addEventListener('pointerdown', (e) => { if (e.pointerType==='mouse'||ids.has(e.pointerId)) return; /* §70 touch buttons ignore mouse */ ids.add(e.pointerId); cap(b, e.pointerId); b.classList.add('down'); onDown(ids.size); if (sync) sync(true); e.preventDefault(); e.stopPropagation(); });
    // Switch/voice/keyboard activation arrives as a detail-0 click with
    // no pointerdown (§59); real pointer taps have detail>0 and already
    // fired above, so they must not double-fire here.
    b.addEventListener('click', (e) => { if (e.detail !== 0) return; onDown(1); if (sync) { sync(true); after(180, () => { if (!ids.size) sync(false); }); } e.preventDefault(); e.stopPropagation(); });
    b.addEventListener('pointerup', release); b.addEventListener('pointercancel', release); b.addEventListener('lostpointercapture', release);
  };
  for (const [id, k] of [['b-attack', 'attack'], ['b-sling', 'sling'], ['b-dodge', 'dodge'], ['b-parry', 'parry'], ['b-exec', 'execute']])
    holdBtn(id, (fingers) => { press(k); if (id === 'b-attack' && fingers === 1) flipSprintLatch(); }, id === 'b-attack' ? (v) => { IN.sprintBtn = v; IN.attackTouch = v; } : null);
  const bLock = $('b-lock'); if (bLock) { bLock.addEventListener('pointerdown', (e) => { if(e.pointerType==='mouse')return; toggleLockOn(); e.preventDefault(); e.stopPropagation(); }); bLock.addEventListener('click', (e) => { if (e.detail !== 0) return; toggleLockOn(); e.preventDefault(); e.stopPropagation(); }); }
  $('story').addEventListener('pointerdown', (e) => { if (G.skipStory && !portraitCoverMq.matches) G.skipStory(); e.preventDefault(); }); // §79
  $('story').addEventListener('click', (e) => { if (e.detail === 0 && G.skipStory && !portraitCoverMq.matches) G.skipStory(); }); // keyboard Enter/Space on the skip button; §79 portrait gate
  holdBtn('b-push', (fingers) => { audioInit(); if (fingers === 1) flipPushLatch(); }, (v) => { IN.push = v; });
  // Camera drag (touch on empty screen / mouse on canvas): the first
  // canvas finger owns it until release/cancel; a second finger, the
  // stick or a combat button never steals or resets it.
  let did = null, lx = 0, sx = 0, dragging = false, downBtn = 0;
  canvas.addEventListener('pointerdown', (e) => { if (did !== null || (e.pointerType === 'mouse' && e.button === 1)) return; did = e.pointerId; lx = sx = e.clientX; dragging = false; downBtn = e.button; cap(canvas, did); audioInit(); });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerId !== did) return; const dx = e.clientX - lx; lx = e.clientX; if (!dragging && Math.abs(e.clientX - sx) <= 6) return; CAM.yaw -= (dragging ? dx : e.clientX - sx) * 0.006 * SETTINGS.cameraSens; dragging = true; CAM.lastDrag = now(); });
  const endDrag = (click) => (e) => { if (e.pointerId !== did) return; did = null; if (!click || dragging || (G.phase !== 'play' && G.phase !== 'adullam')) return; if (e.pointerType === 'mouse') press(downBtn === 2 && G.phase === 'play' ? 'sling' : 'attack'); else if (isOneHandLayout()) press('attack'); }; // §74 mouse swings in the hub too
  canvas.addEventListener('pointerup', endDrag(true));
  canvas.addEventListener('pointercancel', endDrag(false));
  canvas.addEventListener('lostpointercapture', endDrag(false));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // Blur/backgrounding can swallow pointerup: never leave stuck inputs.
  const resetTouch = () => { _suppressedKeys.clear(); sid = null; did = null; /* §70 missed keyup outside page must not eat next press */ IN.x = IN.y = 0; IN.push = false; IN.sprintBtn = false; IN.attackTouch = false; IN.attackPad = false; IN.attackZone = false; clearLatches(); IN.keys = {}; held.forEach((ids) => ids.clear()); document.querySelectorAll('#touch .down').forEach((b) => b.classList.remove('down')); homeStick(); };
  addEventListener('blur', resetTouch);
  document.addEventListener('visibilitychange', () => { if (document.hidden) resetTouch(); });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) { IN.keys[e.code]=false; return; } // §67 browser shortcuts are not gameplay
    if (isTypingTarget(e)) return; // typing a name/chat/room code must not attack/dodge/pause
    if (!_graphicsLost && G.skipStory && !portraitCoverMq.matches && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') && !(typeof anyDialogOpen === 'function' && anyDialogOpen())) { _suppressedKeys.add(e.code); G.skipStory(); e.preventDefault(); return; } // §79 never skip unseen under rotate cover
    // Dialog owns keyboard: Enter/Space activate buttons, never attack.
    if (!e.repeat && G.paused && e.code === SETTINGS.remap.pause && typeof topDialogEl === 'function' && topDialogEl() && topDialogEl().id === 'paused') { _suppressedKeys.add(e.code); e.preventDefault(); togglePause(false); return; }
    // Focused HUD buttons (pause/mute) keep native Enter/Space
    // activation: the click arrives with detail 0 and focus stays on
    // the button, instead of Enter attacking / Space dodging and the
    // keydown preventDefault cancelling the button. Held Enter must
    // not toggle repeatedly; Space still activates once on keyup.
    const ae = document.activeElement;
    if ((e.code === 'Enter' || e.code === 'Space') && ae && (ae.id === 'btn-pause' || ae.id === 'btn-mute' || ae.id === 'hub-prompt') && !$('hud').classList.contains('hidden')) {
      _suppressedKeys.add(e.code); IN.keys[e.code] = false;
      if (e.repeat && e.code === 'Enter') e.preventDefault();
      return;
    }
    if (typeof anyUiScreenOpen === 'function' && anyUiScreenOpen()) { _suppressedKeys.add(e.code); return; }
    if (_suppressedKeys.has(e.code)) return;
    IN.keys[e.code] = true; audioInit();
    if (e.repeat) return;
    const remap=SETTINGS.remap;
    if (e.code === remap.attack || e.code === 'Enter') { if(e.code==='Enter'&&(G.phase==='play'||G.phase==='adullam')&&!G.paused)e.preventDefault(); press('attack'); if (e.code === remap.attack && G.phase === 'play' && !G.paused) flipSprintLatch(); }
    if (e.code === remap.push && G.phase === 'play' && !G.paused) flipPushLatch();
    if (e.code === remap.sling || e.code === 'KeyC') press('sling');
    if (e.code === remap.parry) press('parry');
    if (e.code === remap.interact && G.phase === 'adullam') press('interact'); // hub interact
    if (e.code === remap.execute) press('execute');
    if (e.code === 'Tab' && G.phase === 'play' && !G.paused) { e.preventDefault(); toggleLockOn(); } // Tab stays free for menu/dialog keyboard navigation outside play
    if (e.code === remap.dodge || (e.code === 'ShiftLeft' && G.stage !== 'escape') || e.code === 'KeyL') { press('dodge'); e.preventDefault(); }
    if (e.code === 'Escape' || e.code === remap.pause) togglePause();
  });
  addEventListener('keyup', (e) => { IN.keys[e.code] = false; _suppressedKeys.delete(e.code); });
}
// ============================================================
// CONSOLE GAMEPAD / CONTROLLER SUPPORT (HTML5 Gamepad API)
// ============================================================
const GP = {
  lastButtons: {}, prevByIndex:{}, prevAxesByIndex:{}, activeIndex:-1,
  connected: false,
  rumble: (dur = 100, weak = 0.5, strong = 0.85) => {
    try {
      const gps = navigator.getGamepads ? navigator.getGamepads() : [];
      const gp = gps[GP.activeIndex] && gps[GP.activeIndex].connected ? gps[GP.activeIndex] : [...gps].find(x=>x&&x.connected);
      for (const gp of [gp].filter(Boolean)) {
        if (gp && gp.vibrationActuator && gp.vibrationActuator.playEffect) {
          gp.vibrationActuator.playEffect('dual-rumble', {
            startDelay: 0,
            duration: Math.min(600, dur),
            weakMagnitude: weak,
            strongMagnitude: strong
          }).catch(() => {});
        }
      }
    } catch (e) {}
  }
};

// Set while Settings › Gamepad Controls waits for a button press; the next
// fresh press (buttons 0-11 only, never D-pad) is captured in pollGamepad.
let padRemapListening = null;
window.addEventListener('gamepadconnected', (e) => {
  GP.connected = true; _lastInputKind = 'gamepad'; document.body.classList.add('pad-nav');
  const name = (e.gamepad.id || 'CONTROLLER').replace(/\(.*\)/, '').trim().toUpperCase();
  toastText(tx('toast.controllerReady',`🎮 ${name.slice(0,24)} READY`,{name:name.slice(0,24)}), 3500); announceSr('announce.controllerConnected');
  SFX.shofar && SFX.shofar();
  if ($('settings')?.classList.contains('show')) renderSettings(); // §73 vibration availability follows the pad
});
window.addEventListener('gamepaddisconnected', (e) => {
  const remaining = navigator.getGamepads ? [...navigator.getGamepads()].some(g => g && g.connected) : false;
  const wasActive = e.gamepad && e.gamepad.index===GP.activeIndex;
  GP.connected = remaining; if(wasActive){GP.activeIndex=-1;GP.lastButtons={};} delete GP.prevByIndex[e.gamepad?e.gamepad.index:-1]; delete GP.prevAxesByIndex[e.gamepad?e.gamepad.index:-1]; IN.kx=0; IN.ky=0; IN.pushPad=false; IN.attackPad=false;
  if (!remaining && padRemapListening) { const action = padRemapListening; padRemapListening = null; renderPadRemap(action); }
  const wasPlaying=(wasActive||!remaining)&&typeof G!=='undefined'&&(G.phase==='play'||G.phase==='adullam')&&!G.paused;
  if(wasPlaying)togglePause(true);
  if ($('settings')?.classList.contains('show')) { const vibFocused=document.activeElement===$('set-vib'); renderSettings(); if(vibFocused&&$('set-vib').disabled)$('set-done').focus({preventScroll:true}); } // §73 no stale enabled vibration row / lost focus
  toastText(tx(wasPlaying?'toast.controllerDisconnectedPaused':'toast.controllerDisconnected',wasPlaying?'🎮 CONTROLLER DISCONNECTED — PAUSED':'🎮 CONTROLLER DISCONNECTED'), 3500); announceSr('announce.controllerDisconnected',{},true);
});

function pollGamepad(dt = 1 / 60) {
  const gps = navigator.getGamepads ? navigator.getGamepads() : [];
  const sel=selectActiveGamepad(gps,GP.activeIndex,GP.prevByIndex,GP.prevAxesByIndex);
  GP.connected=!!sel.pad;
  if (!sel.pad) { GP.activeIndex=-1; return; }
  const gp=sel.pad;
  if(sel.switched){GP.activeIndex=sel.index;GP.lastButtons={};(gp.buttons||[]).forEach((b,i)=>GP.lastButtons[i]=!!(b&&(typeof b==='object'?b.pressed:b>0.5)));IN.kx=0;IN.ky=0;IN.pushPad=false;IN.attackPad=false;}
  [...gps].forEach((g,i)=>{if(g){GP.prevByIndex[i]=(g.buttons||[]).map(b=>!!(b&&(typeof b==='object'?b.pressed:b>0.5)));GP.prevAxesByIndex[i]=[...(g.axes||[])];}});
  if (gp.buttons.some(b => b && (typeof b === 'object' ? b.pressed : b > 0.5)) || gp.axes.some(a => Math.abs(a || 0) > 0.55)) { _lastInputKind = 'gamepad'; document.body.classList.add('pad-nav'); }

  const deadzone = 0.18;
  const ax0 = gp.axes[0] || 0, ax1 = gp.axes[1] || 0;

  // Remap capture (Settings › Gamepad Controls): consume the next fresh
  // button press as the new binding, swapping with any action that held
  // it (same rule as keyboard remap). Menus/gameplay see nothing of it.
  if (padRemapListening) {
    const top = typeof topUiScreen === 'function' ? topUiScreen() : null;
    if (top && top.id !== 'settings') { const a=padRemapListening; padRemapListening=null; try{renderPadRemap(a);}catch(e){} }
    else {
    for (let idx = 12; idx <= 15; idx++) { const b=gp.buttons[idx]; const down=!!(b&&(typeof b==='object'?b.pressed:b>0.5)); const was=GP.lastButtons[idx]; GP.lastButtons[idx]=down; if(down&&!was){const a=padRemapListening;padRemapListening=null;renderPadRemap(a);IN.kx=0;IN.ky=0;IN.pushPad=false;IN.attackPad=false;return;} }
    for (let idx = 0; idx <= 11; idx++) {
      const b = gp.buttons[idx];
      const down = !!(b && (typeof b === 'object' ? b.pressed : b > 0.5));
      const was = GP.lastButtons[idx];
      GP.lastButtons[idx] = down;
      if (down && !was) {
        const action = padRemapListening;
        const other = Object.keys(SETTINGS.padRemap).find(a => a !== action && SETTINGS.padRemap[a] === idx);
        if (other) SETTINGS.padRemap[other] = SETTINGS.padRemap[action];
        SETTINGS.padRemap[action] = idx;
        padRemapListening = null;
        saveSettings(); renderPadRemap(action); // rebuilt grid: focus returns to the remapped control
        toastText(tx('settings.remapDone',action.toUpperCase() + ' is now ' + PAD_BUTTON_LABELS[idx],{action:curLang()==='yo'&&I18N?i18n('yo',{attack:'action.staff',sling:'action.sling',dodge:'action.dodge',parry:'action.parry',execute:'action.execute',lock:'action.lockOn',push:'action.pushPillars',pause:'action.pause'}[action]):action.toUpperCase(),key:PAD_BUTTON_LABELS[idx]}), 1800);
        break;
      }
    }
    IN.kx = 0; IN.ky = 0; IN.pushPad = false; IN.attackPad = false;
    return;
    }
  }

  // Sticks: left moves / right looks by default; Left-Stick Camera swaps
  // them (southpaw). Menu navigation below always uses the left stick.
  const swapSticks = !!SETTINGS.leftStickCamera;
  const moveX = swapSticks ? (gp.axes[2] || 0) : ax0;
  const moveY = swapSticks ? (gp.axes[3] || 0) : ax1;
  if (Math.hypot(moveX, moveY) > deadzone) {
    IN.kx = moveX;
    IN.ky = moveY;
  }
  const rx = swapSticks ? ax0 : (gp.axes[2] || 0);
  const ry = swapSticks ? ax1 : (gp.axes[3] || 0);

  // D-Pad navigation
  if (gp.buttons[14] && gp.buttons[14].pressed) IN.kx = -1;
  if (gp.buttons[15] && gp.buttons[15].pressed) IN.kx = 1;
  if (gp.buttons[12] && gp.buttons[12].pressed) IN.ky = -1;
  if (gp.buttons[13] && gp.buttons[13].pressed) IN.ky = 1;

  const isPress = (idx) => {
    const b = gp.buttons[idx];
    const down = b && (typeof b === 'object' ? b.pressed : b > 0.5);
    const was = GP.lastButtons[idx];
    GP.lastButtons[idx] = down;
    return down && !was;
  };

  // Menu/dialog navigation: any visible screen (or pause) takes the
  // controller. D-pad/left stick move focus spatially, A confirms the
  // focused control, B goes back where a back action exists, Start
  // pauses/resumes. Gameplay buttons never leak through a dialog.
  const ui = topUiScreen();
  if (ui || G.paused || (G.phase !== 'play' && G.phase !== 'adullam')) {
    IN.kx = 0; IN.ky = 0; IN.pushPad = false; IN.attackPad = false;
    // Consume every pad button while UI owns it (no leak on close).
    const uiPressed = {}; for (let idx = 0; idx <= 15; idx++) uiPressed[idx] = isPress(idx);
    const root = ui || $('paused');
    if (typeof portraitCoverMq !== 'undefined' && portraitCoverMq.matches && !['paused','settings','confirm-dialog','loading'].includes(root.id)) return; // §70 covered dialog/menu is not gamepad-operable unseen
    const items = visibleFocusables(root);
    if (['menu','title'].includes(root.id)) for (const banner of document.querySelectorAll('.pwa-banner:not(.hidden)')) if (!banner.inert) items.push(...visibleFocusables(banner)); // §73 gamepad can install/update/dismiss
    const moveFocus = (dx, dy) => {
      if (!items.length) return;
      const cur = items.includes(document.activeElement) ? document.activeElement : null;
      if (!cur) { /* §84 pad move from a title-focused long panel enters its controls */ if ((root.id === 'liveops-modal' || root.id === 'feats-modal') && items[0]) focusVisible(items[0]); else focusFirstIn(root); return; }
      const r = cur.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      let best = null, bestScore = Infinity;
      for (const el of items) {
        if (el === cur) continue;
        const q = el.getBoundingClientRect(), qx = q.x + q.width / 2, qy = q.y + q.height / 2;
        const along = (qx - cx) * dx + (qy - cy) * dy;
        if (along <= 4) continue;
        const across = Math.abs((qx - cx) * dy - (qy - cy) * dx);
        const score = along + across * 2.2;
        if (score < bestScore) { bestScore = score; best = el; }
      }
      if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    };
    let dx = 0, dy = 0;
    if (uiPressed[14]) dx = -1; else if (uiPressed[15]) dx = 1;
    else if (uiPressed[12]) dy = -1; else if (uiPressed[13]) dy = 1;
    const sx = Math.abs(ax0) > 0.55 ? Math.sign(ax0) : 0, sy = Math.abs((gp.axes[1] || 0)) > 0.55 ? Math.sign((gp.axes[1] || 0)) : 0;
    const stickDir = Math.abs(ax0) >= Math.abs((gp.axes[1] || 0)) ? [sx, 0] : [0, sy];
    const tNow = performance.now();
    if (!dx && !dy && (stickDir[0] || stickDir[1])) {
      const key = stickDir.join(',');
      if (GP.navKey !== key || tNow - (GP.navT || 0) > 240) { dx = stickDir[0]; dy = stickDir[1]; GP.navKey = key; GP.navT = tNow; }
    } else if (!stickDir[0] && !stickDir[1]) GP.navKey = '';
    const focusedControl = items.includes(document.activeElement) ? document.activeElement : null;
    if (dx && focusedControl && focusedControl.matches('input[type="range"],select')) {
      if (focusedControl.tagName === 'SELECT') {
        const next = Math.max(0, Math.min(focusedControl.options.length - 1, focusedControl.selectedIndex + dx));
        if (next !== focusedControl.selectedIndex) { focusedControl.selectedIndex = next; focusedControl.dispatchEvent(new Event('input', { bubbles: true })); focusedControl.dispatchEvent(new Event('change', { bubbles: true })); }
      } else {
        const step = Number(focusedControl.step) || 1, min = Number(focusedControl.min), max = Number(focusedControl.max);
        const next = Math.max(Number.isFinite(min) ? min : -Infinity, Math.min(Number.isFinite(max) ? max : Infinity, Number(focusedControl.value) + dx * step));
        if (next !== Number(focusedControl.value)) { focusedControl.value = String(next); focusedControl.dispatchEvent(new Event('input', { bubbles: true })); focusedControl.dispatchEvent(new Event('change', { bubbles: true })); }
      }
      dx = 0;
    }
    if (dx || dy) moveFocus(dx, dy);
    if (root.id === 'paused' && SETTINGS.padRemap.pause !== 0 && SETTINGS.padRemap.pause !== 1 && uiPressed[SETTINGS.padRemap.pause]) { togglePause(false); return; }
    if (uiPressed[0]) {
      audioInit();
      if (!_graphicsLost && G.skipStory && !portraitCoverMq.matches) G.skipStory(); // §79 portrait-covered story cannot be skipped unseen
      else { const cur = items.includes(document.activeElement) ? document.activeElement : null; if (cur) cur.click(); else if (ui && (root.id === 'liveops-modal' || root.id === 'feats-modal') && items[0]) focusVisible(items[0]); else if (ui) focusFirstIn(root); }
    }
    if (uiPressed[1]) {
      if (!_graphicsLost && G.skipStory && !portraitCoverMq.matches) { G.skipStory(); return; } // §79 portrait-covered story cannot be skipped unseen
      const banner = document.activeElement?.closest?.('.pwa-banner:not(.hidden)');
      if (banner && items.includes(document.activeElement)) { banner.querySelector('[id$="-dismiss-btn"]')?.click(); return; } // §73 B dismisses the banner, not the screen behind it
      const back = { settings: (typeof settingsSetup !== 'undefined' && settingsSetup) ? null : 'set-done', 'feats-modal': 'feats-close', 'liveops-modal': 'lo-close', paused: 'btn-resume', title: 'btn-back', 'confirm-dialog': 'confirm-cancel', card: null, 'lb-modal': 'lb-close', 'mp-modal': 'mp-btn-close' }[root.id];
      if (back && $(back)) $(back).click();
    }
    if (uiPressed[8] || uiPressed[9]) { if ((G.paused && root.id === 'paused') || ((G.phase === 'play' || G.phase === 'adullam') && !(typeof anyDialogOpen === 'function' && anyDialogOpen()))) togglePause(); }
    return;
  }

  // Camera look (gameplay only; menus above never rotate the camera).
  // Y offsets the auto pitch: push down to look down, up to look up,
  // flipped by Settings › Invert Camera Y.
  if (Math.abs(rx) > deadzone) {
    CAM.yaw -= rx * 2.7 * SETTINGS.cameraSens * dt; // delta-time: same turn speed at any refresh rate
  }
  if (Math.abs(ry) > deadzone) {
    CAM.pitchOff = Math.max(-0.35, Math.min(0.45, (CAM.pitchOff || 0) + (SETTINGS.invertY ? -ry : ry) * 1.6 * SETTINGS.cameraSens * dt));
  }

  // Remappable actions (Settings › Gamepad Controls). RT/L3/R3/Select keep
  // their long-standing extra actions as aliases, but only while no action
  // is assigned to that button, so a remap always wins over an alias.
  const padMap = SETTINGS.padRemap;
  const assigned = new Set(Object.values(padMap));
  const pressed = {};
  for (let idx = 0; idx <= 11; idx++) pressed[idx] = isPress(idx);
  const padAct = (action, alias) => pressed[padMap[action]] || (alias !== undefined && !assigned.has(alias) && pressed[alias]);

  { const ab = gp.buttons[padMap.attack]; IN.attackPad = !!(ab && (typeof ab === 'object' ? (ab.pressed || ab.value > 0.4) : ab > 0.4)); }
  if (padAct('attack')) { audioInit(); const nearDummy = G.phase === 'adullam' && typeof ADULLAM !== 'undefined' && ADULLAM.dummy && P && ADULLAM.dummy.pos.distanceTo(P.pos) < 3.5; press(G.phase === 'adullam' && !nearDummy ? 'interact' : 'attack'); if (G.phase === 'play') flipSprintLatch(); } // §74 pad swings at the dummy, interacts elsewhere
  if (padAct('dodge', 10)) { press('dodge'); }
  if (padAct('sling', 7)) { press('sling'); }
  // Execute if vulnerable, else Spirit special (unchanged pairing).
  if (padAct('execute')) {
    if (typeof tryExecute === 'function' && tryExecute()) {
      // executed!
    } else if (G.phase === 'play' && G.stage !== 'escape' && typeof trySpirit === 'function') { // §78 escape Execute must not spend Spirit on hunters targets() cannot hit
      trySpirit(); // §74 never spend Spirit on a hub Execute press
    }
  }
  if (padAct('parry')) { press('parry'); }
  if (padAct('lock', 11)) { toggleLockOn && toggleLockOn(); }
  // Push is held, not pressed: analogue triggers count past 0.4 travel,
  // digital buttons count while down.
  const pushBtn = gp.buttons[padMap.push];
  IN.pushPad = !!(pushBtn && (typeof pushBtn === 'object' ? (pushBtn.pressed || pushBtn.value > 0.4) : pushBtn > 0.4));
  if (pressed[padMap.push]) flipPushLatch(); // fresh press only; hold mode ignores the latch
  if (padAct('pause', 8)) togglePause();
}

function readKeys(dt = 1 / 60) {
  const typing = isTypingTarget({ target: document.activeElement });
  const k = typing ? {} : IN.keys;
  const remap = SETTINGS.remap, assigned = new Set(Object.values(remap));
  // Arrows remain a fixed movement alias (existing saves keep them) unless
  // the player assigned that arrow to another action, when the remap wins.
  const arrow = (code) => k[code] && !assigned.has(code);
  IN.kx = (k[remap.right] || arrow('ArrowRight') ? 1 : 0) - (k[remap.left] || arrow('ArrowLeft') ? 1 : 0);
  IN.ky = (k[remap.back] || arrow('ArrowDown') ? 1 : 0) - (k[remap.forward] || arrow('ArrowUp') ? 1 : 0);
  if (k[remap.cameraLeft]) CAM.yaw += 1.8 * SETTINGS.cameraSens * dt;
  // Shared default E: in the hub it interacts instead of turning the camera.
  // Once cameraRight is remapped away from interact, it turns everywhere.
  if (k[remap.cameraRight] && !(G.phase === 'adullam' && remap.cameraRight === remap.interact)) CAM.yaw -= 1.8 * SETTINGS.cameraSens * dt; // delta-time camera
  pollGamepad(dt);
}

// ------------------------------------------------------------------ helpers
// angDiff/turnTo/clampArenaPoint: js/core/math.js
function clampArena(p, m = 0) { clampArenaPoint(p, ARENA, WORLD, m); }
function ground(a) { a.pos.y = hgt(a.pos.x, a.pos.z); }
function shake(v) { if (SETTINGS.shake && !reducedMotion()) G.shake = Math.max(G.shake, v); }
// ---- Lightning strike (Kishon storm, Carmel fire from heaven)
const LTN = { active: false, t: 0, next: 4 + Math.random()*6 };
function lightningStrike() {
  if (!gradePass) return;
  LTN.active = true; LTN.t = 0;
  gradePass.uniforms.uFlash.value = SETTINGS.flashReduction ? 0.06 : reducedMotion() ? 0.15 : 0.6;
  shake(0.4); SFX.shofar && SFX.shofar();
  if (bloomPass) { BLM.target = Math.max(BLM.target, SETTINGS.flashReduction ? BLM.base + 0.08 : reducedMotion() ? 1.1 : 1.8); BLM._decay = 0.3; }
  if (!SETTINGS.flashReduction) godRayPulse(0.18);
}
function updateLightning(dt) {
  if (WORLD !== 'kishon' || !G.storm) return;
  LTN.next -= dt;
  if (LTN.next <= 0) { lightningStrike(); LTN.next = 3 + Math.random()*8; }
  if (LTN.active) { LTN.t += dt; if (LTN.t > 0.25) LTN.active = false; }
}
// combo counter: hits landed within 1.8 s of each other; every 5th a beat of hit-stop and a gold flash
function comboHit() {
  const t = now(); G.combo = t - (G.comboT || 0) < 1.8 ? (G.combo || 0) + 1 : 1; G.comboT = t; G.maxCombo=Math.max(G.maxCombo||0,G.combo);
  if (G.combo < 2) return; const el = $('combo'); el.firstChild.textContent = '×' + G.combo; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop', 'on');
  if (G.combo % 5 === 0) { G.hitstop = Math.max(G.hitstop, reducedMotion() ? 0.015 : 0.06); G.flashV = reducedMotion() ? 0.02 : 0.08; el.classList.add('gold'); setTimeout(() => el.classList.remove('gold'), 500); announceSrText(tx('hud.combo','COMBO ×'+G.combo,{count:G.combo})); soundCaption('caption.combo',{count:G.combo}); }
}
function hitstop(t, dir = null) {
  haptic && haptic('hit');
  if (reducedMotion()) t *= 0.25;
  G.hitstop = Math.max(G.hitstop, t);
  if (t >= 0.06 && !reducedMotion()) {
    G.kick = Math.max(G.kick || 0, Math.min(1.4, t * 8.5));
    vibrate(Math.round(15 + t * 140));
    // Trigger chromatic aberration distortion punch on post-processing shader
    if (gradePass && gradePass.uniforms.uChroma) {
      gradePass.uniforms.uChroma.value = Math.min(1.4, Math.max(gradePass.uniforms.uChroma.value || 0, t * 4.5));
    }
    // Directional camera displacement vector
    if (dir && CAM) {
      CAM.kickX = (dir.x || 0) * 0.18;
      CAM.kickZ = (dir.z || 0) * 0.18;
    }
  }
}
const flashEl = $('flash');
function hurtFlash() { if(SETTINGS.flashReduction){flashEl.style.opacity=0;return;} flashEl.style.opacity = reducedMotion() ? 0.35 : 1; setTimeout(() => flashEl.style.opacity = 0, reducedMotion() ? 70 : 120); }
// Screen-reader gameplay announcements (polite status + assertive alert).
// Independent of visual captions: SR users get pause/wave/boss/objective
// events even when sound captions are off. Queued (bounded, deduped) so
// back-to-back events — victory then level-unlocked — both speak instead
// of the second overwriting the first in the live region.
const srQueues={
  polite:createSerialQueue({max:4,onShow:item=>{const el=$('sr-announce');if(!el)return;el.textContent='';requestAnimationFrame(()=>{el.textContent=item.text;});}}),
  assertive:createSerialQueue({max:4,onShow:item=>{const el=$('sr-alert');if(!el)return;el.textContent='';requestAnimationFrame(()=>{el.textContent=item.text;});}}),
};
const _srRecent=new Map(); // §77 cross-queue dedupe: same text via toast+announce/caption speaks once
function announceSrText(text,assertive=false){if(!text)return;const t=String(text).trim();if(!t)return;const nowMs=Date.now();for(const [k,at] of _srRecent)if(nowMs-at>4000)_srRecent.delete(k);if(_srRecent.has(t))return;_srRecent.set(t,nowMs);srQueues[assertive?'assertive':'polite'].push({key:'t:'+t,text:t,ms:Math.min(6000,Math.max(1400,t.length*55))});}
function announceSr(key,params={},assertive=false,fallback){if(!I18N){ensureI18n().then(m=>{if(m)announceSr(key,params,assertive,fallback);else announceSrText(fallback||key,assertive);});return;}announceSrText(tx(key,fallback||key,params),assertive);}
// Sound captions, likewise queued: a boss tell followed by an incoming
// attack shows both, in order, instead of the second erasing the first.
const captionQueue=createSerialQueue({max:3,
  onShow:item=>{const el=$('sound-caption');if(!el)return;el.textContent=item.text;el.classList.add('on');},
  onHide:()=>{const el=$('sound-caption');if(el)el.classList.remove('on');}});
function soundCaption(key,params={},ms=2200){if(!SETTINGS.soundCaptions)return;if(!I18N){ensureI18n().then(m=>{if(m)soundCaption(key,params,ms);});return;}const text=tx(key,key,params);captionQueue.push({key:'c:'+key+JSON.stringify(params),text,ms:Math.max(1200,Math.min(4500,ms||2200))});}
// prompts wait while a "SEQUENCE n" title card is on screen (they shared the same spot); the latest text shows when the card fades.
// Templated prompt/objective keys (promptKey + tx) replace the old
// word-swap localization, which mangled Yorùbá word order; prompts
// without a dictionary key stay English rather than half-translated.
let promptWant = '', promptHeld = false, _promptSpec = null;
let _lastAnnouncedPrompt='',_lastPromptAnnounceAt=0;function prompt(text,urgent=false,silent=false,keepSpec=false) { if(!keepSpec)_promptSpec=null; promptWant = text || ''; const norm=text?text.replace(/[0-9]+(?:\.[0-9]+)?%?/g,'#'):''; if(text&&urgent&&!silent){_lastAnnouncedPrompt=norm;_lastPromptAnnounceAt=Date.now();announceSrText(text,true);}else if(text&&!silent&&norm!==_lastAnnouncedPrompt&&Date.now()-_lastPromptAnnounceAt>4000){_lastAnnouncedPrompt=norm;_lastPromptAnnounceAt=Date.now();announceSr('announce.objective',{objective:text});} if(!text)_lastAnnouncedPrompt=''; const p = $('prompt'); if (text && G.seqOn) { promptHeld = true; p.classList.remove('on'); return; } promptHeld = false; if (text) { p.textContent = text; p.classList.add('on'); } else p.classList.remove('on'); }
function promptKey(key,params={},fallback='',urgent=false){const spec={key,params,fallback,urgent};_promptSpec=spec;const text=tx(key,fallback,params);prompt(text,urgent,false,true);if(!I18N)ensureI18n().then(()=>{if(I18N&&_promptSpec===spec)prompt(tx(key,fallback,params),urgent,true,true);});}
function seqBannerDone() { if (!G.seqOn) return; G.seqOn = false; $('seq')?.classList.remove('on'); clearTimeout(G.seqT); if (promptHeld && promptWant) prompt(promptWant); promptHeld = false; }
// Dialog semantics + focus management: modal screens trap Tab, take
// focus on open and restore it on close. Menu/title are navigation
// surfaces for gamepad/keyboard focus but are not aria-modal dialogs.
const DIALOG_IDS = ['settings', 'card', 'liveops-modal', 'feats-modal', 'upgrade', 'covenant-screen', 'relic-screen', 'blessing-screen', 'horde-over-screen', 'win', 'lose', 'paused', 'confirm-dialog'];
// Leaderboard / multiplayer dialogs toggle 'hidden' instead of .screen.show,
// so show() never sees them; open/closeHiddenDialog give them the same
// focus take/trap/restore treatment. Both stay gated off by default
// (FEATURES.leaderboard / FEATURES.multiplayer) — this changes no gating.
const HIDDEN_DIALOG_IDS = ['lb-modal', 'mp-modal'];
const _focusReturn = {};
// Open-order dialog stack (topmost = opened last, not z-tie winner).
const _dialogStack = [];
const _dialogVisible=id=>{const el=$(id);if(!el)return false;
  return HIDDEN_DIALOG_IDS.includes(id)?!el.classList.contains('hidden'):el.classList.contains('show');};
function anyDialogOpen(){return _graphicsLost||[...DIALOG_IDS,...HIDDEN_DIALOG_IDS].some(_dialogVisible);}
function anyUiScreenOpen(){return anyDialogOpen()||!!document.querySelector('.screen.show');}
function topDialogEl(){
  if(_graphicsLost)return $('loading'); // §66 recovery outranks every dialog beneath it
  for(let i=_dialogStack.length-1;i>=0;i--)if(_dialogVisible(_dialogStack[i]))return $(_dialogStack[i]);
  return [...HIDDEN_DIALOG_IDS,...DIALOG_IDS].map(id=>$(id)).find(el=>el&&_dialogVisible(el.id))||null;
}
// Panels holding SP simulation+input (MP is server-simulated; win/lose/
// paused have their own handling).
const MODAL_HOLD_IDS=['settings','card','liveops-modal','feats-modal','upgrade','covenant-screen','relic-screen','blessing-screen','confirm-dialog'];
function modalHoldOpen(){
  if(_graphicsLost)return true; // §66 frozen in every phase until reload
  if(typeof NET!=='undefined'&&NET&&NET.isMultiplayer)return false;
  return ['play','adullam','upgrade'].includes(G.phase)&&MODAL_HOLD_IDS.some(_dialogVisible);
}
function clearGameplayInput(){
  for(const code of Object.keys(IN.keys))if(IN.keys[code])_suppressedKeys.add(code);
  IN.keys={};IN.x=IN.y=IN.kx=IN.ky=0;IN.push=IN.attackTouch=IN.attackPad=IN.attackZone=IN.sprintBtn=false;
  _holdAttackWas=_holdAttackArmed=false;
  if(typeof _pressQ!=='undefined')_pressQ.clear();
  clearLatches();
}
function visibleFocusables(root) {
  if (!root) return [];
  return [...root.querySelectorAll('button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])')]
    .filter(el => { if (el.disabled || el.offsetParent === null || getComputedStyle(el).visibility === 'hidden') return false; /* §81 closed <details> children keep layout in Chromium but are not focusable: Tab stuck on summary */ const closed = el.closest('details:not([open])'); if (closed && el.tagName !== 'SUMMARY') return false; return !el.checkVisibility || el.checkVisibility({ checkVisibilityCSS: true }); });
}
function topUiScreen() {
  const top = topDialogEl();
  if (top) return top;
  const screens = [...document.querySelectorAll('.screen.show')];
  if (!screens.length) return null;
  return screens.sort((a, b) => ((parseInt(getComputedStyle(a).zIndex) || 0) - (parseInt(getComputedStyle(b).zIndex) || 0)) || (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)).pop();
}
function focusVisible(el){if(!el||!el.focus)return;if(el.closest&&el.closest('[inert]')&&typeof portraitCoverMq!=='undefined'&&portraitCoverMq.matches){_portraitFocusEl=el;const r=$('rotate');if(r&&r.focus)r.focus({preventScroll:true});return;}el.focus({preventScroll:true});if(el!==canvas&&el.scrollIntoView)el.scrollIntoView({block:'nearest',inline:'nearest'});} /* §82 inert restore target: rotate holds focus, landscape restores */
function focusFirstIn(root) {
  const items = visibleFocusables(root);
  // Settings/Upgrade open at the top, not on DONE/NEXT WAVE (first gold).
  const target = (root.id === 'settings' || root.id === 'upgrade') ? (items[0] || root)
    : (root.id === 'liveops-modal' || root.id === 'feats-modal') ? root /* §84 long panels open at the title, not scrolled to the bottom gold close */
    : root.id === 'paused' && $('btn-resume')?.disabled ? (items.find(el => el.id === 'btn-psettings') || items.find(el => el.id === 'btn-pause-report') || root) // §80 portrait: never land on RETURN TO ADULLAM
    : items.find(el => el.classList.contains('gold')) || items[0] || root;
  if (target === root) { root.scrollTop = 0; const box = root.querySelector('.lo-box'); if (box) box.scrollTop = 0; root.focus({ preventScroll: true }); return target; }
  focusVisible(target);
  return target;
}
// §67 modal inert: topmost dialog only; everything else top-level inert
// (toast/sr live regions stay live). Restores prior inert on change.
let _inertSaved=null,_portraitCoverReady=false;
function syncDialogInert(){
  const top=typeof topDialogEl==='function'?topDialogEl():null;
  if(_inertSaved){for(const [el,v] of _inertSaved)el.inert=v;_inertSaved=null;if(_portraitCoverReady)syncPortraitCover();} // §69 portrait state, not stale saved inert, wins after restore
  if(!top)return;
  _inertSaved=new Map();
  for(const el of document.body.children){
    if(el===top||el.contains(top)||top.contains(el))continue;
    if(['toast','sr-announce','sr-alert','sound-caption','rotate'].includes(el.id))continue; // §72 rotate prompt stays live above a covered dialog
    _inertSaved.set(el,!!el.inert); el.inert=true;
  }
}
function show(id, on = true) {
  const el = $(id); if (!el) return;
  const was = el.classList.contains('show');
  el.classList.toggle('show', on);
  if (id === 'menu' && on && !was && (_lastInputKind === 'keyboard' || _lastInputKind === 'gamepad')) {
    // A dialog closing back to the menu restores its opener itself;
    // don't steal focus to PLAY first or the restore check misses.
    const returning = DIALOG_IDS.some(d => { const de = $(d); return de && de.classList.contains('show') && _focusReturn[d] && el.contains(_focusReturn[d]); });
    if (!returning) { const play = $('btn-play'); if (play) play.focus({ preventScroll: true }); }
  }
  if (on && !was && (id === 'title' || DIALOG_IDS.includes(id)) && typeof armBackSentinel === 'function') armBackSentinel(); // §75 menu Back must not strand the next dialog
  if (!DIALOG_IDS.includes(id)) return;
  if (on && !was) {
    if (!_dialogStack.includes(id)) _dialogStack.push(id);
    clearGameplayInput(); syncDialogInert(); if(_portraitCoverReady)syncPortraitCover(); // §72 dialog opening under portrait cover is inert at once
    _focusReturn[id] = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    if(el.inert){const r=$('rotate'); if(r&&r.focus)r.focus({preventScroll:true});}else focusFirstIn(el);
  } else if (!on && was) {
    const si = _dialogStack.indexOf(id); if (si >= 0) _dialogStack.splice(si, 1); syncDialogInert();
    const back = _focusReturn[id];
    delete _focusReturn[id];
    const top = topDialogEl();
    if (top) {
      // Another dialog is still open: focus stays inside it (the
      // opener if it lives there, else its first control).
      if (back && back.isConnected && top.contains(back) && back.offsetParent !== null) focusVisible(back);
      else if (!top.contains(document.activeElement)) focusFirstIn(top);
    } else if (back && back.isConnected && back.offsetParent !== null && !el.contains(back)) {
      focusVisible(back);
    } else {
      const screen = topUiScreen();
      if (screen && screen !== el) focusFirstIn(screen);
      else if ($('hud') && !$('hud').classList.contains('hidden') && canvas) canvas.focus({ preventScroll: true });
    }
  }
}
// Open/close a 'hidden'-toggled dialog with focus management mirroring
// show(): remember the opener, focus the first/primary control, and on
// close restore focus to the opener (callers re-show the menu first so
// the opener is visible again). restore=false for transitions into
// gameplay, where focus should not bounce back to a menu button.
function openHiddenDialog(id) {
  const el = $(id); if (!el) return;
  const was = !el.classList.contains('hidden');
  el.classList.remove('hidden');
  if (!was && typeof armBackSentinel === 'function') armBackSentinel(); // §75
  if (!was) {
    if (!_dialogStack.includes(id)) _dialogStack.push(id);
    clearGameplayInput(); syncDialogInert(); if(_portraitCoverReady)syncPortraitCover(); // §72 covered dialog inert at once
    _focusReturn[id] = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    if(el.inert){const r=$('rotate'); if(r&&r.focus)r.focus({preventScroll:true});}else focusFirstIn(el);
  }
}
function closeHiddenDialog(id, restore = true) {
  const el = $(id); if (!el) return;
  const was = !el.classList.contains('hidden');
  const hadFocus = el.contains(document.activeElement);
  el.classList.add('hidden');
  const si = _dialogStack.indexOf(id); if (si >= 0) _dialogStack.splice(si, 1); syncDialogInert();
  const back = _focusReturn[id];
  delete _focusReturn[id];
  if (!was || !restore || !hadFocus) return;
  const top = topDialogEl();
  if (top) {
    if (back && back.isConnected && top.contains(back) && back.offsetParent !== null) focusVisible(back);
    else focusFirstIn(top);
  } else if (back && back.isConnected && back.offsetParent !== null && !el.contains(back)) focusVisible(back);
  else { const screen = topUiScreen(); if (screen) focusFirstIn(screen); }
}
// In-game accessible confirm dialog (replaces the native confirm for
// reset/import/erase and the first-run flash warning): alertdialog
// semantics via #confirm-dialog, focus trapped by the shared keydown
// handler below, Escape = cancel, focus restored to the opener by
// show(). The safe choice (cancel/continue) takes initial focus, never
// the destructive one. Shows immediately with English fallback copy,
// then re-localizes in place if the dictionary was still loading.
let _confirmResolve=null, _confirmToken=null, _confirmRender=null;
function confirmDialog({titleKey,titleFallback,titleParams,textKey,textFallback,textParams,okKey,okFallback,okParams,cancelKey='dialog.cancel',cancelFallback='Cancel',initialFocus='cancel'}){
  if(_confirmResolve)return Promise.resolve(false);
  const token={}; _confirmToken=token; try{remapListening=null;}catch(e){} try{padRemapListening=null;}catch(e){} try{if(typeof renderRemap==='function')renderRemap();if(typeof renderPadRemap==='function')renderPadRemap();}catch(e){}
  const render=()=>{const t=$('confirm-title'),x=$('confirm-text'),ok=$('confirm-ok'),ca=$('confirm-cancel');if(t)t.textContent=tx(titleKey,titleFallback,titleParams);if(x)x.textContent=tx(textKey,textFallback,textParams);if(ok)ok.textContent=tx(okKey,okFallback,okParams);if(ca)ca.textContent=tx(cancelKey,cancelFallback);};
  _confirmRender=render;render();show('confirm-dialog',true);
  const initialBtn=$(initialFocus==='ok'?'confirm-ok':'confirm-cancel');if(initialBtn)focusVisible(initialBtn); // §70 flash warning defaults to protection; destructive confirms keep Cancel
  if(!I18N)ensureI18n().then(()=>{if(_confirmToken===token)render();});
  return new Promise(res=>{_confirmResolve=res;const openedAt=performance.now();const tapThrough=e=>!!(e&&e.detail>0&&performance.now()-openedAt<300);const finish=v=>{if(_confirmToken!==token)return;_confirmToken=null;_confirmResolve=null;_confirmRender=null;const ok=$('confirm-ok'),ca=$('confirm-cancel');if(ok)ok.onclick=null;if(ca)ca.onclick=null;show('confirm-dialog',false);res(v);};$('confirm-ok').onclick=e=>{if(!tapThrough(e))finish(true);};$('confirm-cancel').onclick=e=>{if(!tapThrough(e))finish(false);};}); /* §86 destructive confirm gets the §85 double-tap guard; keyboard/pad/BOT detail=0 exempt */
}
// First-run flashing-lights warning: shown once, persisted in settings
// (flashWarningSeen), offers Reduce Flashes before any gameplay flash.
// QA bot runs skip it without marking it seen, so browser harnesses are
// not blocked and a human on the same profile still gets the warning.
async function maybeFlashWarning(){
  if(BOT)return;
  if(!SETTINGS.flashWarningSeen){
    const reduce=await confirmDialog({titleKey:'a11y.flashWarningTitle',titleFallback:'Flashing lights warning',textKey:'a11y.flashWarning',textFallback:'ELAH contains bright flashes and fast-moving light that may affect people who are sensitive to flashing light. You can turn on Reduce Flashes now, or change it later in Settings.',okKey:'a11y.flashReduction',okFallback:'Reduce Flashes',cancelKey:'menu.continue',cancelFallback:'CONTINUE',initialFocus:'ok'});
    SETTINGS.flashWarningSeen=true;
    if(reduce){SETTINGS.flashReduction=true;applyAccessibilitySettings();}
    saveSettings();
  }
  // First-run setup reuses Settings (language/difficulty/text/controls);
  // DONE marks it complete. Existing users default setupDone=true.
  if(!SETTINGS.setupDone && !SETTINGS_FUTURE && typeof openSettings==='function') openSettings('menu',true); // future setup completion cannot persist (§64)
  if(SETTINGS_FUTURE_NOTICE){SETTINGS_FUTURE_NOTICE=false;const msg=tx('settings.settingsFutureNotice','These settings came from a newer version of ELAH. Changes here apply only until you close the game and will not be saved.');toastText(msg,7000);announceSrText(msg,true);} if(SETTINGS_BOOT_NOTICE){SETTINGS_BOOT_NOTICE=false;const msg=SETTINGS_BOOT_UNPRESERVED?tx('settings.settingsUnpreservedNotice','Your saved settings could not be read and a copy could not be preserved, so safe defaults are in use. The unreadable copy remains until you change Settings.'):tx('settings.settingsPreservedNotice','Your saved settings could not be read, so a copy was preserved and safe defaults are in use. Check Settings before playing.');toastText(msg,7000);announceSrText(msg,true);} if(SAVE_BOOT_NOTICE){SAVE_BOOT_NOTICE=false;const msg=tx('settings.recoveryNotice','A preserved save copy needs attention — open Settings, then Recover Preserved Saves.');toastText(msg,7000);announceSrText(msg,true);}
}
document.addEventListener('keydown', (e) => {
  const top = topDialogEl();
  if (!top) return;
  if (typeof portraitCoverMq !== 'undefined' && portraitCoverMq.matches && !['paused','settings','confirm-dialog','loading'].includes(top.id)) { e.preventDefault(); e.stopPropagation(); return; } // §70 covered dialog is inert to keyboard too
  if (e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); return; }
  if (e.key === 'Tab') {
    const items = visibleFocusables(top);
    if (!items.length) { e.preventDefault(); focusVisible(top); return; }
    const i = items.indexOf(document.activeElement);
    const next = e.shiftKey ? items[(i <= 0 ? items.length : i) - 1] : items[(i + 1) % items.length];
    e.preventDefault(); e.stopPropagation(); focusVisible(next);
  } else if (e.key === 'Escape') {
    // Escape belongs to the topmost dialog alone: close it if it has a
    // close action, otherwise swallow it — never stack pause over a
    // blessing/covenant/card choice, never close two layers at once.
    e.preventDefault(); e.stopPropagation();
    const close = { settings: (typeof settingsSetup !== 'undefined' && settingsSetup) ? null : 'set-done', 'feats-modal': 'feats-close', 'liveops-modal': 'lo-close', paused: 'btn-resume', 'lb-modal': 'lb-close', 'mp-modal': 'mp-btn-close', 'confirm-dialog': 'confirm-cancel' }[top.id];
    if (close && $(close)) $(close).click();
  }
}, true);

// ------------------------------------------------------------------ player
function damagePlayer(dmg, from, opts = {}) {
  dmg*=difficultyProfile().taken;
  if (NET && NET.isMultiplayer) return; // Phase 8: server player_damaged owns HP/death
  haptic && haptic('damage');
  if (P.state === 'dead' || G.phase !== 'play') return;
  if (!opts.environment && P.state === 'dodge' && P.st < 0.5) { dmgText(P.headPos(tmpV), 'DODGED', 'heal'); if ((LEVEL === 9 || lionsDaniel()) && G.nonCombat) gainSpirit(8); /* §84 Daniel prayer is earned by evading a lion, not dodge-spamming anywhere */ return; }
  if (P.bound || P.state === 'spirit' || (G.fin && G.fin.collapsing)) return;
  if (!opts.environment && P.state === 'parry' && P.st <= (P.parryWindow || 0.24)) { handlePerfectParry(from); return; } // furnace heat is not a strike: no perfect-parry rewards (§59)
  if (!opts.environment && P.state === 'parry' && G.covenant === 'shield') dmg *= 0.7; // Shield of Faith: late block still turns 30% of the blow
  if (P.state === 'push' && G.fin) { G.fin.prog = Math.max(0, G.fin.prog - 0.03); P.poseT = 0; LOG('torn'); if (!G.fin.tornTold) { G.fin.tornTold = true; toast('They tear you from the pillars! <b>Fight them off</b>, then take hold again.', 3000); } }
  if (G.angel && G.angel.t < 3.2) return;
  P.hp -= dmg; LOG('player_hit', { dmg, hp: Math.round(P.hp) }); if(P.hp>0&&P.hp<=STATS().maxHp*.25&&now()-(G._lowHpAnnounce||0)>20){G._lowHpAnnounce=now();announceSr('announce.lowHealth',{},true);soundCaption('caption.lowHealth');} SFX.hurt(); vibrate(dmg > 20 ? 90 : 45);
  if (gradePass && gradePass.uniforms.uChroma && !reducedMotion()) gradePass.uniforms.uChroma.value = Math.min(1, (dmg / 25)); hurtFlash(); shake(0.35); P.flash = 1;
  const dir = tmpV.copy(P.pos).sub(from).setY(0).normalize(); blood(P.headPos(new THREE.Vector3()).setY(P.pos.y + 1.2), dir, 10, 0.8);
  P.vel.addScaledVector(dir, 6);
  dmgText(P.headPos(new THREE.Vector3()), '-' + Math.round(dmg));
  const st = STATS();
  if (P.hp <= st.maxHp * 0.25 && !G.angelUsed && P.hp > -999) { if (P.hp < 1) P.hp = 1; startAngel(); return; }
  if (P.hp <= 0) { G.deaths=(G.deaths||0)+1; SESSION.deaths++; P.hp = 0; P.state = 'dead'; P.st = 0; P.play('Death01', { loop: false, fade: 0.1 }); LOG('player_dead'); announceSr('announce.defeat',{},true); const deathSeq=G.deathSeq=(G.deathSeq||0)+1; after(2200, () => { if (P.state === 'dead' && G.deathSeq===deathSeq && G.phase!=='won' && G.phase!=='lost') { G.phase = 'lost'; if(G.isEndless)return; $('lverse').innerHTML = LEVEL === 1 && G.stage === 'escape' ? '“…and David fled, and escaped that night.”<span>1 Samuel 19:10 (KJV) · Rise and run again</span>' : LEVEL === 6 ? '“For by thee I have run through a troop; and by my God have I leaped over a wall.”<span>Psalm 18:29 (KJV)</span>' : LEVEL === 5 ? '“…is not the LORD gone out before thee?”<span>Judges 4:14 (KJV)</span>' : LEVEL === 4 ? '“Be strong and of a good courage, fear not, nor be afraid of them: for the LORD thy God, he it is that doth go with thee…”<span>Deuteronomy 31:6 (KJV)</span>' : LEVEL === 9 ? '“When thou passest through the waters, I will be with thee.”<span>Isaiah 43:2 (KJV)</span>' : LEVEL === 8 ? '“The LORD is my light and my salvation; whom shall I fear?”<span>Psalm 27:1 (KJV)</span>' : LEVEL === 7 ? '“Be strong and of a good courage; be not afraid…for the LORD thy God is with thee whithersoever thou goest.”<span>Joshua 1:9 (KJV)</span>' : LEVEL === 3 ? '“But thou, O LORD, art a shield for me; my glory, and the lifter up of mine head.”<span>Psalm 3:3 (KJV)</span>' : LEVEL === 2 ? '“Not by might, nor by power, but by my spirit, saith the LORD of hosts.”<span>Zechariah 4:6 (KJV)</span>' : '“The LORD that delivered me out of the paw of the lion, and out of the paw of the bear, he will deliver me out of the hand of this Philistine.”<span>1 Samuel 17:37 (KJV)</span>'; show('lose'); } }); return; }
  if (!P._rage && (P.state !== 'attack' || dmg > 20)) { P.state = 'hit'; P.st = 0; P.play('Hit_Chest', { loop: false, ts: 1.4, restart: true, fade: 0.08 }); }
}
function inputVec() {
  let ix = IN.x + IN.kx, iy = IN.y + IN.ky; if (BOT) { ix = BOTI.x; iy = BOTI.y; }
  const m = Math.min(1, Math.hypot(ix, iy)); if (m < 0.12) return { x: 0, z: 0, m: 0 };
  const n = Math.hypot(ix, iy); ix /= n; iy /= n;
  const fx = -Math.sin(CAM.yaw), fz = -Math.cos(CAM.yaw), rx = Math.cos(CAM.yaw), rz = -Math.sin(CAM.yaw);
  return { x: rx * ix - fx * iy, z: rz * ix - fz * iy, m };
}
const isTargetable = e => !!e && e.alive && !e.gone && !e.escaped && e.state !== 'spawn' && e.obj && e.obj.visible;
const isLockable = e => isTargetable(e) && e.state !== 'intro' && e.state !== 'flee' && !e.fleeing;
function targets() { const t = G.enemies.filter(isTargetable); const bosses = [G.boss, ...(G.extraBosses || [])]; for (const b of bosses) if (isTargetable(b) && b.state !== 'intro' && !t.includes(b)) t.push(b); return t; }
function pickTarget(maxD = 30, cone = 1.4, requireLos = false) {
  const visible = e => !requireLos || hasLineOfSight(tmpV.set(P.pos.x, P.pos.y + 1.3, P.pos.z), tmpV2.set(e.pos.x, e.pos.y + 1.25, e.pos.z));
  if (typeof LOCKED_TARGET !== 'undefined' && isLockable(LOCKED_TARGET) && LOCKED_TARGET.pos.distanceTo(P.pos) <= maxD && visible(LOCKED_TARGET)) return LOCKED_TARGET;
  const fwd = P.yaw; let best = null, bs = 1e9;
  for (const e of targets()) { const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d > maxD || !visible(e)) continue; const a = Math.abs(angDiff(fwd, Math.atan2(dx, dz))); const s = d * (1 + a * 1.5) + (a > cone ? 40 : 0); if (s < bs) { bs = s; best = e; } }
  return best;
}
function startAttack() { if(G.nonCombat){const daniel=LEVEL===9||(G.isEndless&&G.endlessVariant==='lions');toastText(daniel?tx('toast.nonCombatDaniel','Daniel trusts God without striking back — dodge, parry, endure.'):tx('toast.nonCombatStephen','Stephen witnesses without striking back — dodge, parry, endure.'),1800);return;}
  const tg = pickTarget(4.5, 1.6); if (tg) P.yaw = Math.atan2(tg.pos.x - P.pos.x, tg.pos.z - P.pos.z);
  else if (G.phase === 'adullam' && typeof ADULLAM !== 'undefined' && ADULLAM.dummy && ADULLAM.dummy.pos.distanceTo(P.pos) < 4.5) P.yaw = Math.atan2(ADULLAM.dummy.pos.x - P.pos.x, ADULLAM.dummy.pos.z - P.pos.z); // §74 training combos face the dummy
  P.combo = (P.state === 'attack' ? (P.combo + 1) % 3 : 0);
  P.state = 'attack'; P.st = 0; P.hitDone = false;
  const clip = P.combo === 1 ? 'Punch_Cross' : 'Sword_Attack'; const ts = P.combo === 1 ? 1.5 : 1.7;
  P.atkDur = P.dur(clip) / ts; P.hitT = P.atkDur * (P.combo === 1 ? 0.38 : 0.42);
  P.play(clip, { loop: false, ts, restart: true, fade: 0.06 }); P.vel.add(new THREE.Vector3(Math.sin(P.yaw),0,Math.cos(P.yaw)).multiplyScalar(P.combo===2?2.2:1.35)); SFX.swing();
}
function staffHit() {
  const strong = P.combo === 2;
  // Multiplayer: intent only. Local contact must not consume the
  // counter-crit, grant spirit, hitstop or shake — the server verdict
  // (enemy_damaged/boss_damaged) is the feedback, or clients diverge.
  if (NET && NET.isMultiplayer) { handleMultiplayerMelee(strong); return; }
  const st = STATS(); const fwd = P.yaw; let hits = 0;
  // §74 Adullam training dummy: dedicated target path (never in
  // G.enemies, so no kills/spoils/wave counts). Hits build combo and
  // poise damage; posture break opens the execution window.
  if (G.phase === 'adullam' && typeof ADULLAM !== 'undefined' && ADULLAM.dummy && ADULLAM.dummy.alive) {
    const d = ADULLAM.dummy, dx = d.pos.x - P.pos.x, dz = d.pos.z - P.pos.z, dist = Math.hypot(dx, dz);
    if (dist <= 2.65 && (Math.abs(angDiff(fwd, Math.atan2(dx, dz))) <= 1.35 || dist <= 0.9)) {
      hits++;
      const critMult = P.counterCrit ? P.counterCrit : 1.0;
      if (P.counterCrit) P.counterCrit = null;
      const dmg = st.staff * (strong ? 1.5 : 1) * critMult;
      comboHit();
      dmgText(d.headPos(new THREE.Vector3()), String(Math.round(dmg)), strong || critMult > 1 ? 'crit' : '');
      flashAt(d.pos.clone().setY(1.5), 1.4, 0.18, 0xffd700);
      SFX.clang && SFX.clang();
      if (!d.vulnerable) {
        d.poise = Math.max(0, (d.poise ?? d.maxPoise) - (strong ? 40 : 25) * critMult);
        if (d.poise <= 0) triggerPostureBreak(d);
      }
    }
  }
  for (const e of targets()) {
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz); const reach = 2.25 + (e.radius || 0.4);
    if (d > reach) continue; if (Math.abs(angDiff(fwd, Math.atan2(dx, dz))) > 1.35 && d > 0.9) continue; if (meleeBlocked(P,e)) continue;
    hits++;
    const critMult = (P.counterCrit ? P.counterCrit : 1.0);
    if (P.counterCrit) P.counterCrit = null;
    const isCrit = strong || critMult > 1.0;
    const ephod = st._ephod && (e.isBoss || e.growthBoss || e.kind === 'captain' || e.kind === 'shield' || e.lionman) ? 1.3 : 1; // §72 champions count, as the relic promises
    const dmg = st.staff * (strong ? 1.5 : 1) * (0.9 + Math.random() * 0.2) * critMult * ephod;
    hurtEnemy(e, dmg, new THREE.Vector3(dx, 0, dz).normalize(), 'staff', isCrit); // §87 counter-crit keeps crit poise/feedback/flinch, not only doubled damage
  }
  if (hits) { hitstop(strong ? 0.09 : 0.055); shake(strong ? 0.25 : 0.14); if (G.phase === 'play') gainSpirit(6 * hits); } // §74 dummy hits train combo/poise, not Spirit farming
}
function startSling() { if(LEVEL===2||G.phase!=='play')return false; if(G.nonCombat||STATS().sling<=0){trySpirit();return false;} // Samson/Jonah/Daniel have no ranged weapon: a zero-damage shot still broke shields and controlled enemies (§68); Spirit feedback, never a silent dead press
  if (P.slingCd > 0) return false;
  const tg = (G.boss && G.boss.alive && bossWindow(G.boss)) ? G.boss : pickTarget(32, 1.9, true); if (tg) P.yaw = Math.atan2(tg.pos.x - P.pos.x, tg.pos.z - P.pos.z);
  P.slingTarget = tg; P.state = 'sling'; P.st = 0; P.released = false;
  const ts = 1.9; P.atkDur = P.dur('Spell_Simple_Shoot') / ts; P.relT = P.atkDur * 0.3; P.play('Spell_Simple_Shoot', { loop: false, ts, restart: true, fade: 0.08 });
  P.slingCd = STATS().slingCd; return true;
}
function releaseStone() {
  const s = stones.find(s => s.life <= 0); if (!s) return;
  const from = P.handPos(new THREE.Vector3()); from.y = Math.max(from.y, P.pos.y + 1.3);
  let aim;
  const tg = P.slingTarget;
  if (tg && tg.alive) { aim = tg.isBoss ? tg.headPos(new THREE.Vector3()) : tg.pos.clone().setY(tg.pos.y + 1.25 * tg.scale); const tt = from.distanceTo(aim) / 36; aim.addScaledVector(tg.vel, tt * 0.8); }
  else aim = from.clone().add(new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw)).multiplyScalar(20));
  s.hostile = false; s.v.copy(aim).sub(from).normalize().multiplyScalar(36); s.m.position.copy(from); s.m.lookAt(aim); s.m.visible = true; s.life = 1.4; s.dmg = cvOnSling(STATS().sling);
  s.netSeq = s.netProjectileId = s.netOwnerId = null;
  if (NET && NET.isMultiplayer) {
    const kind = (LEVEL === 3 || LEVEL >= 5) ? 'arrow' : 'stone';
    // Tag the optimistic visual; server terminal event reconciles it.
    s.netSeq = NET.sendProjectile(kind, s.v.clone().normalize());
    s.netOwnerId = NET.playerId;
  }
  if (LEVEL === 3 || LEVEL >= 5) SFX.bow(); else SFX.sling(); LOG('sling');
}
function updateStones(dt) {
  for (const s of stones) {
    if (s.life <= 0) continue; s.life -= dt;
    // sub-steps so a fast stone can't skip past a head on a slow (low-fps) phone
    const nSub = Math.max(1, Math.ceil(s.v.length() * dt / 0.3)), sdt = dt / nSub; let done = false;
    for (let k = 0; k < nSub && !done; k++) {
    const prev = tmpV2.copy(s.m.position); s.m.position.addScaledVector(s.v, sdt); s.v.y -= 2 * sdt;
    const p = s.m.position;
    // Net stones (own optimistic + peers') are visual-only: they end on
    // the server terminal event, never on local boss/enemy/player contact
    // (a local boss-head hit used to chip/kill the server Goliath).
    const isNet = !!(s.netSeq || s.netProjectileId || s.netOwnerId);
    done = s.life <= 0 || (!isNet && (p.y < hgt(p.x, p.z) || projectileCoverT(prev, p) !== null));
    if (!done && !isNet && s.hostile) {
      // Enemy-thrown stone (Goliath phase 2): hits the player/allies, never enemies.
      if (P.state !== 'dead') { const dx = p.x - P.pos.x, dz = p.z - P.pos.z; if (dx * dx + dz * dz < 0.5 * 0.5 && p.y > P.pos.y + 0.2 && p.y < P.pos.y + 1.9) { damagePlayer(s.dmg, p.clone().sub(s.v.clone().setY(0).normalize())); done = true; } }
      if (!done) for (const al of ALLIES) { if (al.down) continue; const dx = p.x - al.pos.x, dz = p.z - al.pos.z; if (dx * dx + dz * dz < 0.5 * 0.5 && p.y > al.pos.y + 0.2 && p.y < al.pos.y + 1.9) { hurtAlly(al, s.dmg * 0.8, p.clone().sub(s.v.clone().setY(0).normalize())); done = true; break; } }
    }
    if (!done && !isNet && !s.hostile) for (const e of targets()) {
      if (e.isBoss) {
        const hp = e.headPos(tmpV); if (p.distanceTo(hp) < 0.75) { bossHeadHit(e, s); done = true; break; }
        // Body cylinder must end below the head: at +3.8 it covered
        // Goliath's forehead (head ~+3.76) and intercepted aimed stones
        // as body chip before the head sphere could register.
        const bx = p.x - e.pos.x, bz = p.z - e.pos.z; if (bx * bx + bz * bz < 0.75 * 0.75 && p.y > e.pos.y && p.y < e.pos.y + 1.45 * e.scale) { hurtEnemy(e, LEVEL >= 3 ? s.dmg : 6, s.v.clone().setY(0).normalize(), 'sling'); if (LEVEL !== 3) SFX.clang(); flashAt(p.clone(), 0.8, 0.15); done = true; break; }
      } else {
        const bx = p.x - e.pos.x, bz = p.z - e.pos.z; if (bx * bx + bz * bz < 0.5 * 0.5 && p.y > e.pos.y + 0.2 && p.y < e.pos.y + 2.0) {
          const head = p.y > e.pos.y + 1.55 * e.scale; hurtEnemy(e, s.dmg * (head ? 1.6 : 1), s.v.clone().setY(0).normalize(), 'sling', head); done = true; break;
        }
      }
    }
    }
    if (done) { s.life = 0; s.m.visible = false; s.netSeq = s.netProjectileId = s.netOwnerId = null; }
  }
}
function updatePlayer(dt) {
  const p = P, st = STATS(); p.st += dt; p.slingCd = Math.max(0, (p.slingCd || 0) - dt); const ox = p.pos.x, oz = p.pos.z;
  if (p.state !== 'push' && !p.keepPose) p.poseT = 0;
  if (G.phase === 'play' && !p.bound) gainSpirit((LEVEL === 2 || dagonSamson() ? 1.5 : 0.8) * dt);
  const iv = ((G.phase === 'play' || G.phase === 'adullam') && p.state !== 'cine' && !G.cine) ? inputVec() : { x: 0, z: 0, m: 0 };
  p.vel.multiplyScalar(Math.pow(0.002, dt));
  const canAct = (G.phase === 'play' || G.phase === 'adullam') && !G.cine; const canCombat = G.phase === 'play' && !G.cine;
  switch (p.state) {
    case 'idle': case 'move': {
      if (G.stage === 'escape' && ESC) { escapeControl(p, iv, dt, canAct); break; }
      if ((canCombat || G.phase === 'adullam') && take('execute')) {
        IN.q.execute = -9;
        if (typeof tryExecute === 'function' && tryExecute()) break;
      }
      // Samson finale: HOLD PUSH (R / touch button) alone must take hold.
      // Previously startPush was only reachable via a sling press while
      // already holding push, so the advertised control did nothing and
      // the finale could stall indefinitely (reproduced 2026-12-22).
      if (canCombat && LEVEL === 2 && G.fin && !G.fin.collapsing && pushHeld() && nearSpot()) { startPush(); break; }
      if (canAct && take('parry', 0.35)) { startParry(); break; }
      if (canAct && take('dodge', 0.35)) { startDodge(iv); break; }
      if (canAct && takeAttack(0.35)) { startAttack(); break; }
      if (G.phase === 'adullam' && P.look === 'jael' && take('sling', 0.35)) { trySpirit(); break; } /* §81 hub milk input */
      if (canCombat && take('sling', 0.35)) {
        if (G.nonCombat) { trySpirit(); break; }
        if (G.spirit >= spiritCost() && trySpirit()) break;
        if (LEVEL === 2 && G.fin && !G.fin.collapsing && pushHeld() && nearSpot()) { startPush(); break; }
        if (LEVEL !== 2 && p.slingCd <= 0) { startSling(); break; }
      }
      const sp = (iv.m > 0.7 ? 6.0 : 2.4 + 3.6 * iv.m) * (p._rage ? 1.4 : 1) * (G.terrainSlow || 1);
      if (iv.m > 0) { p.pos.x += iv.x * sp * dt; p.pos.z += iv.z * sp * dt; p.yaw = turnTo(p.yaw, Math.atan2(iv.x, iv.z), dt * 12); p.play(iv.m > 0.7 ? 'Jog_Fwd_Loop' : 'Walk_Loop', { ts: iv.m > 0.7 ? 1.05 : 0.8 + iv.m * 0.6 }); p.state = 'move'; }
      else { p.play('Idle_Loop'); p.state = 'idle'; }
      break;
    }
    case 'attack': {
      if (iv.m > 0) { p.pos.x += iv.x * 1.2 * dt; p.pos.z += iv.z * 1.2 * dt; }
      if (p.st < p.hitT) { p.pos.x += Math.sin(p.yaw) * 2.0 * dt; p.pos.z += Math.cos(p.yaw) * 2.0 * dt; }
      if (!p.hitDone && p.st >= p.hitT) { p.hitDone = true; staffHit(); }
      // Action cancellation / buffering during attack recovery
      if (p.st > p.atkDur * 0.52) {
        if (take('parry', 0.35)) { startParry(); break; }
        if (take('dodge', 0.35)) { startDodge(iv); break; }
        if (takeAttack(0.45)) { startAttack(); break; }
      }
      if (p.st >= p.atkDur) { p.state = 'idle'; p.combo = 0; }
      break;
    }
    case 'sling': {
      if (!p.released && p.st >= p.relT) { p.released = true; releaseStone(); }
      if (p.st > p.relT + 0.05 && take('dodge', 0.35)) { startDodge(iv); break; }
      if (p.st >= p.atkDur) p.state = 'idle';
      break;
    }
    case 'dodge': {
      const k = p.st < 0.55 ? 1 : Math.max(0, 1 - (p.st - 0.55) * 4);
      p.pos.x += p.dodgeDir.x * 9.5 * k * dt; p.pos.z += p.dodgeDir.z * 9.5 * k * dt;
      // Buffer attack or parry directly out of dodge recovery
      if (p.st >= p.atkDur * 0.7) {
        if (take('parry', 0.35)) { startParry(); break; }
        if (takeAttack(0.35)) { startAttack(); break; }
        if (canCombat && take('sling', 0.35)) { if (G.nonCombat) { trySpirit(); break; } if (G.spirit >= spiritCost() && trySpirit()) break; if (LEVEL === 2 && G.fin && !G.fin.collapsing && pushHeld() && nearSpot()) { startPush(); break; } if (LEVEL !== 2 && p.slingCd <= 0) { startSling(); break; } } // §74 no Spirit leak from dodge buffer in the hub
      }
      if (p.st >= p.atkDur) p.state = 'idle';
      break;
    }
    case 'parry': {
      if (p.st >= p.atkDur * 0.6) {
        if (takeAttack(0.35)) { startAttack(); break; }
        if (take('dodge', 0.35)) { startDodge(iv); break; }
      }
      if (p.st >= p.atkDur) p.state = 'idle';
      break;
    }
    case 'execute': {
      // Handled in async triggerExecution()
      break;
    }
    case 'hit': if (p.st > 0.38) p.state = 'idle'; break;
    case 'dead': break;
    case 'cine': p.play(p.cineAnim || 'Idle_Loop'); break;
    case 'bound': p.play('Idle_Loop', { ts: 0.6 }); if (canAct && take('sling')) trySpirit(); break;
    case 'spirit': {
      if (!p.blasted && p.st >= p.relT) { p.blasted = true; spiritBlast(); }
      if (p.st >= p.atkDur) { if (p.heave && pushHeld() && nearSpot()) startPush(); else p.state = 'idle'; }
      break;
    }
    case 'push': {
      const T = TEMPLE; if (!G.fin || G.fin.collapsing || !T) break;
      if (!pushHeld()) { p.state = 'idle'; break; }
      if (canAct && take('dodge')) { startDodge(iv); break; }
      if (canAct && take('sling') && trySpirit()) break;
      p.pos.x += (T.spot.x - p.pos.x) * Math.min(1, dt * 8); p.pos.z += (T.spot.z - p.pos.z) * Math.min(1, dt * 8); p.yaw = turnTo(p.yaw, Math.PI, dt * 10);
      p.play('Sword_Idle', { ts: 0.5 }); p.poseT = 1;
      G.fin.prog = Math.min(1, G.fin.prog + st.push * dt);
      if (Math.random() < dt * 3) shake(0.08 + G.fin.prog * 0.15);
      if (Math.random() < dt * 4) puff(new THREE.Vector3(p.pos.x + (Math.random() < 0.5 ? -1.15 : 1.15), 6.0, p.pos.z), 0.8, 1.4, new THREE.Vector3(0, -1.6, 0));
      break;
    }
  }
  p.pos.addScaledVector(p.vel, dt);
  clampArena(p.pos, 0.5); collide(p.pos, 0.35); ground(p);
  if (dt > 0) (p.mv || (p.mv = new THREE.Vector3())).set((p.pos.x - ox) / dt, 0, (p.pos.z - oz) / dt);
  // body collision with enemies
  for (const e of targets()) { const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = Math.hypot(dx, dz), r = 0.55 + (e.radius || 0.4); if (d < r && d > 0.001) { p.pos.x += dx / d * (r - d) * 0.6; p.pos.z += dz / d * (r - d) * 0.6; } }
  clampArena(p.pos, 0.5); collide(p.pos, 0.35); clampArena(p.pos, 0.5); ground(p); // §67 body push must not shove player through cover
  if (p.stoneInHand) p.stoneInHand.visible = p.slingCd <= 0 || p.state === 'sling' && !p.released;
  if (G.jawItem) { const J = G.jawItem; J.t += dt; J.gl.material.opacity = 0.55 + 0.4 * Math.sin(J.t * 6); if (Math.hypot(p.pos.x - J.m.position.x, p.pos.z - J.m.position.z) < 1.2 && G.phase === 'play' && !p.bound) pickJaw(); }
  p.update(dt);
  for (const a of ALLIES) { if (a.rallyBuff > 0) a.rallyBuff -= dt; }
}
function startDodge(iv) {
  haptic && haptic('dodge');
  const p = P; p.state = 'dodge'; p.st = 0; const ts = 1.55; p.atkDur = p.dur('Roll') / ts;
  if (iv.m > 0) { p.dodgeDir = new THREE.Vector3(iv.x, 0, iv.z).normalize(); p.yaw = Math.atan2(iv.x, iv.z); } else p.dodgeDir = new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
  if (iv.m === 0) p.yaw += Math.PI;
  p.play('Roll', { loop: false, ts, restart: true, fade: 0.06 }); SFX.dodge(); LOG('dodge');
}


// ------------------------------------------------------------------ Samson: Spirit, cords, jawbone, pillars
function spiritCost() { return G.covenant === 'elijah' ? 85 : 100; } // Mantle of Elijah: spirit abilities cost 15% less
function spendSpirit() { const c = spiritCost(); if (G.spirit < c) return false; G.spirit -= c; cvOnSpirit(); return true; }
function gainSpirit(v) { if (!P || P.bound) return; const was = G.spirit; G.spirit = Math.min(100, G.spirit + v * STATS().spiritGain); if (was < spiritCost() && G.spirit >= spiritCost()) { SFX.buy(); dmgText(P.headPos(new THREE.Vector3()), tx('hud.spiritReady','SPIRIT READY'), 'heal'); LOG('spirit_ready'); soundCaption('caption.spiritReady'); announceSr('announce.spiritReady'); } }
function tryJaelMilk() {
  const hubTraining = G.phase === 'adullam'; /* §81 Jael only playable in hub: advertised milk must work there (free training, dummy sleeps) */
  if (!hubTraining && G.spirit < spiritCost()) {
    if (now() - (G.spNag || 0) > 1.5) {
      G.spNag = now();
      dmgText(P.headPos(new THREE.Vector3()), 'MILK OF SLEEP ' + Math.floor(G.spirit) + '%', '');
    }
    return false;
  }
  if (!hubTraining) spendSpirit();
  P.state = 'spirit'; P.st = 0;
  const ts = 1.4;
  P.atkDur = P.dur('Jump_Start') / ts;
  P.play('Jump_Start', { loop: false, ts, restart: true, fade: 0.06 });

  // Fragrant cloud of slumber
  bloomPulse(1.8, 1.0);
  SFX.angel && SFX.angel();
  flashAt(P.pos.clone().setY(P.pos.y + 1.2), 4.5, 0.8, 0xfff0c0);
  puff(P.pos.clone().setY(P.pos.y + 0.6), 3.5, 1.2, new THREE.Vector3(0, 1.2, 0));

  toast('“He asked water, and she gave him milk; she brought forth butter in a lordly dish.”<br><i>JUDGES 5:25 (KJV) · MILK OF SLEEP</i>', 4200);

  // Put nearby enemies into deep slumber / posture break
  const foes = targets().filter(e => e.alive && !e.isBoss && !e.growthBoss && e.pos.distanceTo(P.pos) < 14); if (hubTraining && typeof ADULLAM !== 'undefined' && ADULLAM && ADULLAM.dummy && ADULLAM.dummy.alive && ADULLAM.dummy.pos.distanceTo(P.pos) < 14) foes.push(ADULLAM.dummy);
  for (const e of foes) {
    triggerPostureBreak(e);
    dmgText(e.headPos(new THREE.Vector3()), 'ASLEEP · VULNERABLE', 'heal');
  }

  return true;
}

function trySpirit() {
  if (!P || P.hp <= 0 || P.state === 'dead' || G.cine) return false; /* §81 gamepad Spirit parity: no hitstun/attack/parry/sling cancel, no cinema */ if (!['idle','move','bound','push'].includes(P.state) && !(P.state==='dodge' && P.st >= (P.atkDur||0)*0.7)) return false; if (G.phase === 'adullam') return P.look === 'jael' ? tryJaelMilk() : false; if (G.phase !== 'play') return false;
  if ((LEVEL===9 || (G.isEndless && G.endlessVariant==='lions')) && G.nonCombat) { /* §78 Lions' Den Daniel gets his prayer, not the generic one (spiritBlast branch was unreachable) */ if (G.spirit < spiritCost()) { toastText(tx('toast.prayerGathering','Prayer is gathering — endure a little longer.'),1600); return false; } spendSpirit(); spiritDanielPrayer(); return true; }
  if (G.nonCombat) { if (G.spirit < spiritCost()) { toastText(tx('toast.prayerGathering','Prayer is gathering — endure a little longer.'),1600); return false; } spendSpirit(); P.hp=Math.min(STATS().maxHp,P.hp+18); if(G.objective)G.objective.composure=Math.min(100,(G.objective.composure||60)+35); for(const a of arrows)if(a.life>0&&a.m.position.distanceTo(P.pos)<9){a.life=0;a.m.visible=false;} flashAt(P.pos.clone().setY(P.pos.y+1.2),3.2,.5,0xffe9a8); effortVoice('rally',.35); toastText(tx('toast.prayerRestored','Prayer: composure restored, arrows turned aside.'),2200); LOG('noncombat_prayer',{level:LEVEL}); return true; }
  if (P && P.look === 'jael') return tryJaelMilk();
  if (G.spirit < spiritCost()) { if (now() - (G.spNag || 0) > 1.5) { G.spNag = now(); dmgText(P.headPos(new THREE.Vector3()), tx('hud.spiritPercent','SPIRIT ' + Math.floor(G.spirit) + '%',{percent:Math.floor(G.spirit)}), ''); } return false; }
  spendSpirit();
  const p = P; p.heave = p.state === 'push'; p.state = 'spirit'; p.st = 0; p.blasted = false; p.poseT = 0;
  const ts = 1.6; p.atkDur = p.dur('Jump_Start') / ts; p.relT = p.atkDur * 0.5; p.play('Jump_Start', { loop: false, ts, restart: true, fade: 0.06 });
  flashAt(p.pos.clone().setY(p.pos.y + 1.2), 3, 0.5, 0xffd36a); SFX.spirit(); return true;
}
function spiritBlast() {
  if (NET && NET.isMultiplayer) { NET.sendSpirit(); flashAt(P.pos.clone().setY(P.pos.y + 1.0), 7, 0.45, 0xffe08a); shake(0.5); return; }
  if (LEVEL === 11) spiritHezekiahAngel();
  else if (LEVEL === 12) spiritJonahPrayer();
  else if (LEVEL === 10) spiritElijahFire();
  else if (G.isEndless && P.look === 'samson') samsonSpiritBlast();
  else if (G.isEndless && P.look === 'joshua') spiritJoshuaShofar();
  else if (G.isEndless && P.look === 'daniel') spiritDanielPrayer();
  else if (LEVEL === 1) spiritDavidRicochet();
  else if (LEVEL === 2) samsonSpiritBlast();
  else if (LEVEL === 3) spiritAbramRally();
  else if (LEVEL === 4) spiritBenaiahSeize();
  else if (LEVEL === 5) spiritBarakStorm();
  else if (LEVEL === 6) spiritMightyCharge();
  else if (LEVEL === 7) spiritJoshuaShofar();
  else if (LEVEL === 8) spiritGideonBlaze();
  else if (LEVEL === 9) spiritDanielPrayer();
  else samsonSpiritBlast();
}
function samsonSpiritBlast() {
  const st = STATS(); LOG('spirit', { heave: !!P.heave, bound: !!P.bound });
  shake(0.9); hitstop(0.06); G.slow = 0.4; G.slowT = 0.45;
  FX.sring.visible = true; FX.sringT = 0; FX.sring.position.set(P.pos.x, P.pos.y + 0.08, P.pos.z);
  flashAt(P.pos.clone().setY(P.pos.y + 1.0), 7, 0.45, 0xffe08a);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; puff(P.pos.clone().add(new THREE.Vector3(Math.cos(a) * 1.5, 0.4, Math.sin(a) * 1.5)), 1.8, 1.0, new THREE.Vector3(Math.cos(a) * 7, 0.6, Math.sin(a) * 7)); }
  if (P.bound) breakBonds();
  const R = 8.5;
  for (const e of targets()) {
    if (!e.alive || !e.obj.visible) continue; const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d > R) continue;
    const dir = new THREE.Vector3(dx, 0, dz).normalize(); if (e.shieldHp > 0) breakShield(e);
    hurtEnemy(e, st.wave * (1 - d / R * 0.45), dir, 'spirit', true); if(!e.isBoss&&!e.growthBoss)e.vel.addScaledVector(dir, 15 * (1 - d / R * 0.5));
    if (e.alive && !e.isBoss && !e.growthBoss) { releaseAttackToken(e); e.state = 'hit'; e.st = 0; e.stun = 1.9; e.play('Hit_Chest', { loop: false, restart: true, ts: 0.8 }); }
  }
  for (const a of arrows) if (a.life > 0 && a.m.position.distanceTo(P.pos) < R) { a.life = 0; a.m.visible = false; }
  if (P.heave && G.fin && !G.fin.collapsing) { G.fin.prog = Math.min(1, G.fin.prog + 0.2); dmgText(P.pos.clone().setY(P.pos.y + 2.4), 'MIGHTY HEAVE', 'crit'); SFX.rumble(); }
  // GoT extra: bone-fracture ground crack — secondary shockwave at half-radius
  if (WORLD === 'lehi' && (LEVEL === 2 || dagonSamson())) { // §78 growth David in Ziklag (lehi world) must not trigger Samson's HEAPS ring
    const R2 = 5; G.slow = Math.max(G.slow || 0, 0.25); G.slowT = Math.max(G.slowT || 0, 0.6);
    for (const e of targets()) {
      if (!e.alive || !e.obj.visible) continue;
      const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz);
      if (d > R2 && d <= 14) { // outer ring — throw enemies to ground
        const dir2 = new THREE.Vector3(dx, 0, dz).normalize();
        if(e.isBoss||e.growthBoss){hurtEnemy(e,st.wave*0.5,dir2,'spirit',true);continue;} e.vel.addScaledVector(dir2, 9 * (1 - d / 14 * 0.5));
        if (e.alive) { e.state = 'hit'; e.st = 0; e.stun = Math.max(e.stun || 0, 2.4); e.play('Hit_Chest', { loop: false, restart: true, ts: 0.7 }); }
      }
    }
    dmgText(P.pos.clone().setY(P.pos.y + 2.6), 'HEAPS UPON HEAPS', 'crit');
    bloomPulse(1.6, 0.8);
  }
}
function spiritDavidRicochet() {
  const st = STATS(); LOG('spirit', { hero: 'david' });
  shake(0.5); hitstop(0.04); G.slow = 0.5; G.slowT = 0.35;
  flashAt(P.pos.clone().setY(P.pos.y + 1.2), 5, 0.4, 0xffd700);
  dmgText(P.headPos(new THREE.Vector3()), 'DIVINE STONE', 'crit'); SFX.spirit();
  const hit = new Set(); let cur = P.pos.clone(); const R = 14;
  for (let bounce = 0; bounce < 5; bounce++) {
    let best = null, bd = R;
    for (const e of targets()) { if (!e.alive || !e.obj.visible || hit.has(e)) continue; const d = cur.distanceTo(e.pos); if (d < bd) { bd = d; best = e; } }
    if (!best) break; hit.add(best);
    const dmg = st.sling * 1.3 * (1 - bounce * 0.1);
    const dir = new THREE.Vector3(best.pos.x - cur.x, 0, best.pos.z - cur.z).normalize();
    hurtEnemy(best, dmg, dir, 'spirit', true);
    flashAt(best.pos.clone().setY(best.pos.y + 1.0), 2.5, 0.25, 0xffd700);
    if (best.alive && !best.isBoss && !best.growthBoss) { best.state = 'hit'; best.st = 0; best.stun = 1.2; best.play('Hit_Chest', { loop: false, restart: true, ts: 0.9 }); }
    cur = best.pos.clone();
  }
}
function spiritAbramRally() {
  LOG('spirit', { hero: 'abram' });
  shake(0.4); G.slow = 0.6; G.slowT = 0.3;
  flashAt(P.pos.clone().setY(P.pos.y + 1.5), 8, 0.5, 0xffd36a);
  dmgText(P.headPos(new THREE.Vector3()), 'RALLY THE SERVANTS', 'crit'); SFX.spirit(); SFX.shout();
  FX.sring.visible = true; FX.sringT = 0; FX.sring.position.set(P.pos.x, P.pos.y + 0.08, P.pos.z);
  for (const a of ALLIES) { if (a.down) continue; a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.4); flashAt(a.pos.clone().setY(a.pos.y + 1.0), 2, 0.3, 0xffd36a); a.rallyBuff = 8.0; }
  const st = STATS(); P.hp = Math.min(st.maxHp, P.hp + st.maxHp * 0.2); dmgText(P.pos.clone().setY(P.pos.y + 0.5), '+HEAL', 'heal');
  const R = 6; for (const e of targets()) { if (!e.alive || !e.obj.visible) continue; const d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z); if (d > R) continue; if(e.isBoss||e.growthBoss){hurtEnemy(e,STATS().staff*0.6,new THREE.Vector3(e.pos.x-P.pos.x,0,e.pos.z-P.pos.z).normalize(),'spirit',true);continue;} e.stun = Math.max(e.stun || 0, 1.0); releaseAttackToken(e); e.state = 'hit'; e.st = 0; if (e.play) e.play('Hit_Chest', { loop: false, restart: true, ts: 0.9 }); }
}
function spiritBenaiahSeize() {
  const st = STATS(); LOG('spirit', { hero: 'benaiah' });
  shake(0.7); hitstop(0.08); G.slow = 0.35; G.slowT = 0.4;
  flashAt(P.pos.clone().setY(P.pos.y + 1.2), 6, 0.4, 0xff9a40);
  dmgText(P.headPos(new THREE.Vector3()), 'SPEAR SEIZE', 'crit'); SFX.spirit(); SFX.clang();
  let best = null, bd = 10; const all = targets();
  for (const e of all) { if (!e.alive || !e.obj.visible || meleeBlocked(P,e)) continue; const d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z); if (d < bd) { bd = d; best = e; } } // §67 seize needs line of sight
  if (best) {
    const dmg = st.staff * 3.0; const dir = new THREE.Vector3(best.pos.x - P.pos.x, 0, best.pos.z - P.pos.z).normalize();
    P.pos.x = best.pos.x - dir.x * 1.5; P.pos.z = best.pos.z - dir.z * 1.5; collide(P.pos,0.35); clampArena(P.pos,0.5); ground(P); P.yaw = Math.atan2(dir.x, dir.z);
    hurtEnemy(best, dmg, dir, 'spirit', true); flashAt(best.pos.clone().setY(best.pos.y + 1.0), 4, 0.3, 0xff9a40);
    if (best.shieldHp > 0) breakShield(best);
    if (best.alive && !best.isBoss && !best.growthBoss) { best.state = 'hit'; best.st = 0; best.stun = 2.0; best.play('Hit_Chest', { loop: false, restart: true, ts: 0.7 }); }
  }
}
function spiritBarakStorm() {
  const st = STATS(); LOG('spirit', { hero: 'barak' });
  shake(1.0); hitstop(0.06); G.slow = 0.3; G.slowT = 0.5; SFX.spirit();
  dmgText(P.headPos(new THREE.Vector3()), 'STORM OF KISHON', 'crit');
  let cx = 0, cz = 0, count = 0;
  for (const e of targets()) { if (!e.alive || !e.obj.visible) continue; cx += e.pos.x; cz += e.pos.z; count++; }
  if (count > 0) { cx /= count; cz /= count; } else { cx = P.pos.x; cz = P.pos.z - 5; }
  flashAt(new THREE.Vector3(cx, 6, cz), 12, 0.6, 0xeeeeff); flashAt(new THREE.Vector3(cx, 1, cz), 8, 0.4, 0xaaccff); hurtFlash();
  const R = 9;
  for (const e of targets()) {
    if (!e.alive || !e.obj.visible) continue; const dx = e.pos.x - cx, dz = e.pos.z - cz, d = Math.hypot(dx, dz); if (d > R) continue;
    const dmg = st.wave * 1.2 * (1 - d / R * 0.3); const dir = new THREE.Vector3(dx, 0, dz).normalize();
    hurtEnemy(e, dmg, dir, 'spirit', true); if(!e.isBoss&&!e.growthBoss)e.vel.addScaledVector(dir, 10 * (1 - d / R * 0.5));
    if (e.alive && !e.isBoss && !e.growthBoss) { e.state = 'hit'; e.st = 0; e.stun = 2.5; e.play('Hit_Chest', { loop: false, restart: true, ts: 0.7 }); }
  }
  for (const a of arrows) if (a.life > 0 && a.m.position.distanceTo(new THREE.Vector3(cx, 0, cz)) < R) { a.life = 0; a.m.visible = false; }
}
function spiritMightyCharge() {
  LOG('spirit', { hero: 'mighty_men' });
  shake(0.6); G.slow = 0.5; G.slowT = 0.3;
  flashAt(P.pos.clone().setY(P.pos.y + 1.5), 6, 0.5, 0xffd700);
  dmgText(P.headPos(new THREE.Vector3()), 'MIGHTY CHARGE', 'crit'); SFX.spirit(); SFX.shout();
  for (const a of ALLIES) { if (a.down) continue; flashAt(a.pos.clone().setY(a.pos.y + 1.0), 3, 0.4, 0xffd700); a.rallyBuff = 6.0; a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.3); }
  const st = STATS(); const R = 7;
  for (const e of targets()) {
    if (!e.alive || !e.obj.visible) continue; const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d > R) continue;
    const dir = new THREE.Vector3(dx, 0, dz).normalize(); hurtEnemy(e, st.staff * 1.5, dir, 'spirit', true); if(!e.isBoss&&!e.growthBoss)e.vel.addScaledVector(dir, 8);
    if (e.alive && !e.isBoss && !e.growthBoss) { e.state = 'hit'; e.st = 0; e.stun = 1.5; }
  }
}
function spiritJoshuaShofar() {
  LOG('spirit', { hero: 'joshua' });
  shake(0.8); hitstop(0.05); G.slow = 0.4; G.slowT = 0.4; SFX.shofar(); SFX.spirit();
  dmgText(P.headPos(new THREE.Vector3()), 'SHOFAR BLAST', 'crit');
  FX.sring.visible = true; FX.sringT = 0; FX.sring.position.set(P.pos.x, P.pos.y + 0.08, P.pos.z);
  flashAt(P.pos.clone().setY(P.pos.y + 1.0), 10, 0.5, 0xffd36a);
  const R = 12;
  for (const e of targets()) {
    if (!e.alive || !e.obj.visible) continue; const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d > R) continue;
    const dir = new THREE.Vector3(dx, 0, dz).normalize(); if(e.isBoss||e.growthBoss){hurtEnemy(e,STATS().staff*0.8,dir,'spirit',true);continue;} e.poise = 0; e.stagger = 3.0; e.stun = 3.0; e.vel.addScaledVector(dir, 6 * (1 - d / R * 0.5));
    if (e.alive) { e.state = 'hit'; e.st = 0; e.play('Hit_Chest', { loop: false, restart: true, ts: 0.6 }); }
  }
  for (const a of arrows) if (a.life > 0 && a.m.position.distanceTo(P.pos) < R) { a.life = 0; a.m.visible = false; }
}
function spiritGideonBlaze() {
  LOG('spirit', { hero: 'gideon' });
  shake(0.6); G.slow = 0.5; G.slowT = 0.35; SFX.spirit(); SFX.burn();
  dmgText(P.headPos(new THREE.Vector3()), 'TORCH BLAZE', 'crit');
  flashAt(P.pos.clone().setY(P.pos.y + 1.5), 12, 0.6, 0xff6a00); hurtFlash();
  const R = 10; const st = STATS();
  for (const e of targets()) {
    if (!e.alive || !e.obj.visible) continue; const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d > R) continue;
    const dir = new THREE.Vector3(dx, 0, dz).normalize(); if(!e.isBoss&&!e.growthBoss){e.stun = 4.0; e.vel.addScaledVector(dir, 12 * (1 - d / R * 0.4)); if (e.alive) { releaseAttackToken(e); e.state = 'hit'; e.st = 0; e.play('Hit_Chest', { loop: false, restart: true, ts: 0.5 }); }}
    hurtEnemy(e, st.staff * 0.8, dir, 'spirit', false);
  }
}
function spiritDanielPrayer() {
  LOG('spirit', { hero: 'daniel' });
  shake(0.3); G.slow = 0.6; G.slowT = 0.3; SFX.spirit(); SFX.angel();
  dmgText(P.headPos(new THREE.Vector3()), 'PRAYER OF FAITH', 'crit');
  flashAt(P.pos.clone().setY(P.pos.y + 2.0), 10, 0.8, 0xffffff);
  FX.sring.visible = true; FX.sringT = 0; FX.sring.position.set(P.pos.x, P.pos.y + 0.08, P.pos.z);
  const R = 10;
  for (const e of targets()) {
    if (!e.alive || !e.obj.visible) continue; const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d > R) continue;
    if(e.isBoss||e.growthBoss){hurtEnemy(e,STATS().staff*0.6,new THREE.Vector3(dx,0,dz).normalize(),'spirit',true);continue;} e.stun = 4.5; const dir = new THREE.Vector3(dx, 0, dz).normalize(); e.vel.addScaledVector(dir, 14 * (1 - d / R * 0.3));
    if (e.alive) { releaseAttackToken(e); e.state = 'hit'; e.st = 0; }
  }
  const st = STATS(); P.hp = Math.min(st.maxHp, P.hp + st.maxHp * 0.3); dmgText(P.pos.clone().setY(P.pos.y + 0.5), '+HEAL', 'heal');
}
function breakBonds() {
  const p = P; p.bound = false;
  for (const c of p.cords) { const w = c.getWorldPosition(new THREE.Vector3()); flashAt(w, 1.6, 0.6, 0xff9a40); for (let i = 0; i < 3; i++) puff(w.clone(), 0.6, 0.8, new THREE.Vector3((Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2)); c.visible = false; }
  SFX.burn(); prompt(''); spawnJaw(); LOG('bonds_broken');
  toast('“…and the Spirit of the LORD came mightily upon him, and the cords that were upon his arms became as flax that was burnt with fire…”<i>JUDGES 15:14 (KJV)</i>', 4600);
}
function spawnJaw() {
  const m = new THREE.Mesh(G_jaw(), MAT.bone); m.scale.setScalar(1.7); const x = P.pos.x + 2.2, z = P.pos.z - 1.6;
  m.position.set(x, hgt(x, z) + 0.1, z); m.rotation.set(0, 0.6, Math.PI / 2); m.castShadow = true; scene.add(m);
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: FX.flashTex, color: 0xffe08a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.setScalar(1.8); gl.position.copy(m.position).setY(m.position.y + 0.25); scene.add(gl);
  G.jawItem = { m, gl, t: 0 }; after(1600, () => { if (G.jawItem) promptKey('prompt.takeJawbone',{},'TAKE UP THE JAWBONE'); });
}
function pickJaw() {
  const J = G.jawItem; scene.remove(J.m); scene.remove(J.gl); J.m.geometry.dispose(); J.gl.material.dispose(); G.jawItem = null;
  P.hasJaw = true; P.weapon.visible = true; SFX.buy(); prompt(''); flashAt(P.handPos(new THREE.Vector3()), 2, 0.4, 0xfff0c0); LOG('jawbone');
  toast('“And he found a new jawbone of an ass, and put forth his hand, and took it…”<i>JUDGES 15:15 (KJV)</i>', 3800);
}
function nearSpot() { return !!TEMPLE && Math.hypot(P.pos.x - TEMPLE.spot.x, P.pos.z - TEMPLE.spot.z) < 0.95; }
function startPush() {
  P.state = 'push'; P.st = 0; P.poseT = 1; prompt(''); LOG('push');
  if (!G.fin.gripTold) { G.fin.gripTold = true; toast('“And Samson took hold of the two middle pillars upon which the house stood…”<i>JUDGES 16:29 (KJV)</i>', 3800); }
}
function breakShield(e) {
  e.shieldHp = 0; if (e.shieldMesh) { const w = e.shieldMesh.getWorldPosition(new THREE.Vector3()); e.shieldMesh.visible = false; flashAt(w, 1.8, 0.3, 0xffd890); puff(w, 1.0, 0.7); }
  SFX.clang(); dmgText(e.pos.clone().setY(e.pos.y + 2.4), 'SHIELD BROKEN', 'crit'); LOG('shield_break'); dropSpoil('armour', e.pos.clone().setY(e.pos.y + 1));
}

// ------------------------------------------------------------------ Philistines
let attackers = 0;
function releaseAttackToken(e) { if (e && e.attacking) { attackers = Math.max(0, attackers - 1); e.attacking = false; } }
// Shape+motion cues, not hue alone: dashed shrinking ring=melee windup
// (parry as it closes), 3/4 arc turning=archer aim, square ring=vulnerable.
const TELL_GEO=[];function tellGeo(k){if(!TELL_GEO[k]){const g=new THREE.RingGeometry(.62,.78,k>1?4:28,1,0,k===1?4.71:6.29).rotateX(-Math.PI/2);if(!k){const a=g.index.array,b=[];for(let i=0;i<a.length;i+=12)b.push(...a.slice(i,i+6));g.setIndex(b);}TELL_GEO[k]=g;}return TELL_GEO[k];}
function spawnEnemy(kind, x, z, delay = 0) {
  const LM = kind === 'lionman', ak = LM ? 'captain' : kind;   // the two lionlike men of Moab fight like captains, bigger and tougher
  const e = new Actor(ak, LM ? STORY_L4.lionman.scale : kind === 'captain' || kind === 'shield' ? 1.07 : 0.98 + Math.random() * 0.06, LM ? 'lionman' : LEVEL === 3 ? 'e_' + kind : LEVEL === 4 ? 'm_' + kind : LEVEL === 5 ? 'k_' + kind : undefined);
  e.pos.set(x, hgt(x, z), z); e.yaw = Math.atan2(-x, 6 - z);
  const B = { phil: [66, 11, 2.7], captain: [130, 17, 3.1], archer: [50, 9, 2.9], shield: [150, 18, 2.5] }[kind] || [66, 11, 2.7];
  const L2 = LEVEL === 2, L3 = LEVEL === 3, L4 = LEVEL >= 4, w3 = G.wave >= 3 ? 1.15 : 1;
  const HD3 = LEVEL === 6 ? STORY_L6.hard : LEVEL === 5 ? STORY_L5.hard : L4 ? STORY_L4.hard : STORY_L3.hard; e.maxHp = e.hp = B[0] * (L2 ? STORY_L2.hard.hp : L3 || L4 ? HD3.hp : 1); e.dmg = B[1] * (L2 ? STORY_L2.hard.dmg : L3 || L4 ? HD3.dmg : 1) * w3; e.speed = B[2] + Math.random() * 0.4 + (L2 ? STORY_L2.hard.speed : L3 || L4 ? HD3.speed : 0);
  if (LM) { const S = STORY_L4.lionman; e.maxHp = e.hp = S.hp; e.dmg = S.dmg; e.speed = S.speed; e.lionman = true; e.radius = 0.5; }
  if (kind === 'shield') e.shieldHp = 3;
  if (LEVEL === 6 && G.horde) { e.maxHp = e.hp = e.maxHp * STORY_L6.horde.hp; }
  e.radius = LM ? 0.5 : 0.4; e.atkCd = 1 + Math.random() * 1.5; e.state = 'spawn'; e.st = -delay; e.obj.visible = delay <= 0; e.bar = makeBar(LM ? 1.1 : 0.8, { captain: 0xe0a030, shield: 0x6a9ae8, lionman: 0xff7a20 }[kind] || 0xd8392a);
  e.strafe = Math.random() < 0.5 ? 1 : -1; e.play('Walk_Loop', { ts: 0.9 });
  e.tell=new THREE.Mesh(tellGeo(kind==='archer'?1:0),new THREE.MeshBasicMaterial({color:kind==='archer'?0xffb03a:0xff3a22,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}));e.tell.position.y=0.06;e.obj.add(e.tell);
  G.enemies.push(e); return e;
}
function hurtEnemy(e, dmg, dir, src, crit = false, from = P) {
  if(from===P&&!G.nonCombat)dmg*=difficultyProfile().dealt;
  if (NET && NET.isMultiplayer && NET.isCoop) return; // Phase 8: server owns enemy/boss HP
  if (!e.alive) return;
  if (e.isBoss) return hurtBoss(e, dmg, dir, src);
  if (e.shieldHp > 0 && src !== 'spirit' && e.state !== 'hit') {
    const toP = Math.atan2(from.pos.x - e.pos.x, from.pos.z - e.pos.z);
    if (Math.abs(angDiff(e.yaw, toP)) < 1.2) {
      e.shieldHp--; e.hp = Math.max(1, e.hp - dmg * 0.12); SFX.clang(); const sp = e.pos.clone().setY(e.pos.y + 1.2).addScaledVector(dir, -0.5); flashAt(sp, 1.1, 0.15, 0xffe0a0); dmgText(sp.setY(sp.y + 0.8), 'BLOCK', ''); e.vel.addScaledVector(dir, 2.5); LOG('blocked');
      if (e.shieldHp <= 0) breakShield(e); else if (!G.blockTold && from === P) { G.blockTold = true; toast(LEVEL === 3 ? tx('toast.shieldBearersBlock','Shield bearers block from the front. <b>Strike their side</b> while your servants hold their eyes.') : tx('toast.shieldCaptainsBlock','Shield captains block from the front. <b>Strike their side</b>, or loose the <b>SPIRIT</b> to shatter shields.'), 3600); }
      return;
    }
  }
  e.hp -= dmg; e.flash = 1; e.impactT = crit ? 1 : 0.65; if((e.growthBoss||e.bossPattern)&&e.hp>0){const f=e.hp/e.maxHp; if(f<=0.34)bossPhase(e,3,e.bossName||e.kind); else if(f<=0.67)bossPhase(e,2,e.bossName||e.kind);} LOG('enemy_hit', { src, dmg: Math.round(dmg), hp: Math.round(e.hp), kind: e.kind }); if (from === P) comboHit();
  const poiseDmg = (e.growthBoss && src === 'spirit') ? 0 : (src === 'staff' ? 35 : src === 'sling' ? 25 : src === 'spirit' ? 100 : 22) * (crit ? 1.8 : 1.0); // §70 Spirit damages champions, never hard-locks them
  e.poise = Math.max(0, (e.poise ?? e.maxPoise) - poiseDmg);
  if (e.poise <= 0 && e.stagger <= 0 && e.alive) {
    e.stagger = 1.6; e.poise = e.maxPoise; releaseAttackToken(e); SFX.clang(); hitstop(0.12); shake(0.35);
    dmgText(e.pos.clone().setY(e.pos.y + 2.2), 'STAGGERED!', 'crit');
    e.state = 'hit'; e.st = 0; e.play('Hit_Chest', { loop: false, ts: 0.6, restart: true, fade: 0.05 });
  }
  const hp = e.pos.clone().setY(e.pos.y + 1.3); blood(hp, dir, crit ? 28 : 16, crit ? 1.4 : 1.0); flashAt(hp, crit ? 2.2 : 1.4, crit ? 0.22 : 0.15, 0xfff0d0); flashAt(hp.clone().addScaledVector(dir, 0.15), crit ? 1.2 : 0.8, 0.09, 0xff7a40); SFX.hit();
  // AAA Visceral impact feedback
  if (crit) {
    SFX.boneCrunch && SFX.boneCrunch();
    hitstop(0.15, dir); // 150ms micro-freeze frame
    shake(0.42);
    sparks(hp, 14, 1.3, dir);
  } else {
    hitstop(0.065, dir); // 65ms standard crisp hitstop
    shake(0.18);
    sparks(hp, 6, 0.9, dir);
  }
  dmgText(hp.setY(hp.y + 0.6), Math.round(dmg) + (crit ? '!' : ''), crit ? 'crit' : '');
  if(!(e.growthBoss&&src==='spirit'))e.vel.addScaledVector(dir, src === 'sling' ? 4 : 5.5);
  if (e.hp <= 0) { killEnemy(e); return; }
  if (e.state === 'attack' && e.st > e.hitT * 0.45 && !crit) return; // committed swing: no flinch
  if (e.kind === 'captain' && src === 'staff' && !crit && Math.random() < 0.5) return;
  if (e.state === 'attack') { releaseAttackToken(e); }
  e.state = 'hit'; e.st = 0; e.play(Math.random() < 0.5 ? 'Hit_Chest' : 'Hit_Head', { loop: false, ts: 1.3, restart: true, fade: 0.06 });
}
function killEnemy(e, opts = {}) {
  if(!e||!e.alive)return;
  const wasGrowthBoss=!!e.growthBoss; e.alive = false; e.stagger = 0; if(wasGrowthBoss){G.growthBossRef=null;$('boss-wrap').classList.add('hidden');for(const o of G.enemies)if(o!==e&&o.alive){o.state='flee';o.fleeing=true;o.routed=true;o.fleeX=o.pos.x*0.6;o.fleeZ=(WORLD==='den'||WORLD==='temple')?Math.max(ARENA.z0+1,o.pos.z-6):Math.max(ARENA.z0-16,o.pos.z-30);o.fleeT=0;o.st=0;releaseAttackToken(o);}toastText(tx('toast.championFalls','The champion falls — his host routs!'),2600);LOG('growth_boss_rout',{level:LEVEL});} e.state = 'dead'; e.st = 0;
  // Server deaths reconcile the corpse only: kills/spirit/covenant/
  // relic/spoils are server-owned in co-op, never local economy.
  if (!opts.server) { G.kills++; cvOnKill(e); gainSpirit(10); if (WORLD === 'lehi') onLehiKill(e); }
  else e.dropped = true;
  releaseAttackToken(e);
  e.play('Death01', { loop: false, ts: 1.1, fade: 0.1, restart: true }); e.bar.visible = false; if(e.tell)e.tell.material.opacity=0; LOG('enemy_dead', { kind: e.kind });
  if (!opts.server && !NET.isMultiplayer && !G.boss && G.enemies.every(x => !x.alive || x.routed) && captivesLeft() === 0 && LEVEL !== 6) finisher(e, false);
}
function killServerEnemy(e) { if (e && e.alive) { e.hp = 0; killEnemy(e, { server: true }); } }
function killServerBoss() {
  const b = G.boss; if (!b || !b.alive) return;
  b.hp = 0; b.alive = false; b.state = 'dead'; b.st = 0;
  if (b.marker) b.marker.visible = false;
  $('boss-wrap').classList.add('hidden');
  b.play('Death01', { loop: false, ts: 0.8, fade: 0.1, restart: true });
  toast(tx('toast.championFallen','⚡ THE CHAMPION HAS FALLEN!'), 3500);
  LOG('server_boss_dead');
}
const sepV = new THREE.Vector3();
function updateEnemy(e, dt) {
  if (e.alive && !(e.state === 'spawn' && e.st < 0)) e.obj.visible = true; // effects may force delayed spawns into hit/chase
  if (e.state !== 'attack') releaseAttackToken(e); // token safety net: no path can leak a slot
  if (attackers < 0) attackers = 0;
  if (e.stagger > 0) { e.stagger -= dt / ((G.relics || []).includes('ten_strings') ? 1.2 : 1); e.st += dt; e.atkCd -= dt; if (e.stagger > 0) { e.update(dt); return; } } // §70 stagger/stun concurrent (max, not sum); Ten-Stringed Harp: stagger lasts 20% longer
  if (e.poise < e.maxPoise) { e.poise = Math.min(e.maxPoise, e.poise + dt * 18); }
  e.st += dt; e.atkCd -= dt; e.vel.multiplyScalar(Math.pow(0.003, dt));
  let T = P;
  if (ALLIES.length && e.alive) {
    e.foeT = (e.foeT || 0) - dt;
    if (e.foeT <= 0 || !e.foe || e.foe.down) { e.foeT = 1.1 + Math.random() * 0.6; let best = P, bd = P.pos.distanceTo(e.pos) * (P.state === 'dead' ? 99 : 1); for (const a of ALLIES) { if (a.down || a.benched) continue; const d = a.pos.distanceTo(e.pos) * (G.objective?.type==='protect' ? 1/objectiveSpec('protect').allyBias : 1.7); if (d < bd) { bd = d; best = a; } } e.foe = best; }
    T = e.foe || P;
  }
  const dx = T.pos.x - e.pos.x, dz = T.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 0.001, face = Math.atan2(dx, dz);
  const targetDown = (T === P && P.state === 'dead') || G.phase !== 'play';
  const tok = T !== P || e.attacking;
  switch (e.state) {
    case 'spawn': {
      if (e.st < 0) { e.obj.visible = false; return; } e.obj.visible = true;
      e.pos.x += Math.sin(e.yaw) * 3.2 * dt; e.pos.z += Math.cos(e.yaw) * 3.2 * dt; e.play('Jog_Fwd_Loop', { ts: 0.95 });
      e.yaw = turnTo(e.yaw, face, dt * 1.5);
      if (e.st > 1.2 && e.pos.z > ARENA.z0 + 1 && e.pos.x > ARENA.x0 + 1 && e.pos.x < ARENA.x1 - 1) e.state = 'chase';
      break;
    }
    case 'chase': {
      if (e.raid && d > 5) { const R_ = e.raid, rx = R_.x - e.pos.x, rz = R_.z - e.pos.z, rd = Math.hypot(rx, rz) || 0.001; e.yaw = turnTo(e.yaw, Math.atan2(rx, rz), dt * 6); if (rd > 1.5) { e.pos.x += rx / rd * e.speed * dt; e.pos.z += rz / rd * e.speed * dt; e.play('Jog_Fwd_Loop', { ts: 0.95 }); } else e.play('Sword_Idle'); break; }
      if (e.kind === 'archer') { archerAI(e, dt, d, dx, dz, face, targetDown); break; }
      e.yaw = turnTo(e.yaw, face, dt * 6);
      const MAXA = (G.wave >= 3 ? 4 : G.wave >= 2 ? 3 : 2) + (LEVEL === 2 ? STORY_L2.hard.attackers : LEVEL === 3 ? STORY_L3.hard.attackers : LEVEL === 4 ? STORY_L4.hard.attackers : LEVEL === 5 ? STORY_L5.hard.attackers : LEVEL === 6 ? STORY_L6.hard.attackers : 0); const want = P.bound ? 4.2 : (tok || attackers < MAXA) ? 1.6 : 3.6;
      sepV.set(0, 0, 0);
      for (const o of G.enemies) { if (o === e || !o.alive) continue; const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z, od2 = ox*ox + oz*oz; if (od2 < 1.96 && od2 > 0.0001) { const od = Math.sqrt(od2); sepV.x += ox / od * (1.4 - od); sepV.z += oz / od * (1.4 - od); } }
      let mv = 0;
      if (!targetDown && d > want + 0.3) { mv = d > 6 ? 1 : 0.7; e.pos.x += (dx / d) * e.speed * mv * dt; e.pos.z += (dz / d) * e.speed * mv * dt; }
      else if (!targetDown && d < want - 0.5) { e.pos.x -= (dx / d) * 1.5 * dt; e.pos.z -= (dz / d) * 1.5 * dt; mv = 0.3; }
      else if (!(tok || attackers < MAXA)) { e.pos.x += (dz / d) * e.strafe * 1.4 * dt; e.pos.z += (-dx / d) * e.strafe * 1.4 * dt; mv = 0.4; }
      e.pos.x += sepV.x * 3 * dt; e.pos.z += sepV.z * 3 * dt;
      e.play(mv > 0.8 ? 'Jog_Fwd_Loop' : mv > 0 ? 'Walk_Loop' : 'Sword_Idle', { ts: mv > 0.8 ? 0.95 : 1 });
      if (!targetDown && !P.bound && d < 2.1 && e.atkCd <= 0 && (tok || attackers < MAXA)) {
        if (!e.attacking && T === P) { attackers++; e.attacking = true; }
        e.state = 'attack'; e.st = 0; e.hitDone = false; const ts = e.kind === 'captain' ? 1.0 : 0.85; e.atkDur = e.dur('Sword_Attack') / ts; e.hitT = e.atkDur * 0.5;
        e.play('Sword_Attack', { loop: false, ts, restart: true, fade: 0.12 });
        flashAt(e.handPos(new THREE.Vector3()), 0.5, 0.35, 0xff6040);
      }
      break;
    }
    case 'attack': {
      if (e.st < e.hitT * 0.8) e.yaw = turnTo(e.yaw, face, dt * 4);
      if (!e.hitDone && e.st >= e.hitT) { e.hitDone = true; SFX.swing(); if (d < 2.4 && Math.abs(angDiff(e.yaw, face)) < 1.1 && !meleeBlocked(e,T)) { if (T === P) damagePlayer(e.dmg, e.pos); else hurtAlly(T, e.dmg * 0.8, e.pos); } }
      if (e.st >= e.atkDur) { e.state = 'chase'; e.atkCd = 0.7 + Math.random() * 1.0; releaseAttackToken(e); }
      break;
    }
    case 'hit': if (e.st > (e.stun || 0.5)) { e.state = e.fleeing ? 'flee' : 'chase'; e.stun = 0; } break;
    case 'flee': {
      // the rout: they run north toward Hobah (Genesis 14:15)
      e.fleeT=(e.fleeT||0)+dt; const targetZ=e.fleeZ??Math.max(ARENA.z0-16,e.pos.z-30); const fx = e.fleeX - e.pos.x, fz = targetZ - e.pos.z, fd = Math.hypot(fx, fz) || 1;
      e.yaw = turnTo(e.yaw, Math.atan2(fx, fz), dt * 5); e.pos.x += fx / fd * e.speed * 1.55 * dt; e.pos.z += fz / fd * e.speed * 1.55 * dt; e.play('Sprint_Loop', { ts: 0.85 });
      if (e.pos.z <= targetZ + 1 || e.fleeT > ((WORLD==='den'||WORLD==='temple')?2.5:7)) { e.alive = false; e.escaped = true; e.gone = true; e.remove(); scene.remove(e.bar); LOG('enemy_escaped'); return; }
      e.pos.addScaledVector(e.vel, dt); collide(e.pos, 0.35); ground(e); e.update(dt);
      e.bar.visible = e.obj.visible; if (e.bar.visible) { e.bar.position.set(e.pos.x, e.pos.y + 2.25 * e.scale, e.pos.z); e.bar.quaternion.copy(camera.quaternion); e.bar.userData.fg.scale.x = Math.max(0.001, e.hp / e.maxHp); }
      return;
    }
    case 'aim': { e.yaw = turnTo(e.yaw, face, dt * 5); if (!e.fired && e.st >= e.relT) { e.fired = true; if (!targetDown) fireArrow(e, T); } if (e.st >= e.aimDur) { e.state = 'chase'; e.atkCd = 2.0 + Math.random() * 1.6; } break; }
    case 'dead': {
      if (G.phase === 'play' && e.st > 0.7 && !e.dropped) { e.dropped = true; const big = e.kind === 'captain' || e.kind === 'shield'; const base = big ? 5 : 3; const n = (G.relics || []).includes('samuels_oil') ? base + Math.round(base * 0.4) : base; const p = e.pos.clone().setY(e.pos.y + 1); for (let i = 0; i < n; i++) dropSpoil('coin', p); if (big || Math.random() < 0.55 || G.wave === 1 && G.kills === 1) dropSpoil('armour', p); }
      if (e.st > 3.5) e.pos.y -= dt * 0.6; if (e.st > 5) { e.remove(); scene.remove(e.bar); e.gone = true; }
      e.update(dt); return;
    }
  }
  e.pos.addScaledVector(e.vel, dt);
  if (e.state !== 'spawn') { clampArena(e.pos, 0.3); collide(e.pos, 0.35); }
  ground(e); e.update(dt);
  // bar
  e.bar.visible = e.alive && e.obj.visible; if (e.bar.visible) { e.bar.position.set(e.pos.x, e.pos.y + 2.25 * e.scale, e.pos.z); e.bar.quaternion.copy(camera.quaternion); e.bar.userData.fg.scale.x = Math.max(0.001, e.hp / e.maxHp); }
  if(e.tell){const winding=e.state==='attack'&&e.st<e.hitT,aiming=e.state==='aim',vuln=!!e.vulnerable,calm=reducedMotion()||SETTINGS.flashReduction,k=winding?e.st/Math.max(.01,e.hitT):0;e.tell.geometry=tellGeo(vuln?2:aiming?1:0);e.tell.material.opacity=vuln?.85:winding?.35+.55*k:aiming?.55:Math.max(0,e.tell.material.opacity-dt*4);e.tell.scale.setScalar(vuln?1.45+(calm?0:.18*Math.sin(now()*6)):winding?1.25-.35*k:1);e.tell.rotation.y=calm?.78:(aiming||vuln)?now()*(vuln?1.2:.8):0;}
}

function archerAI(e, dt, d, dx, dz, face, targetDown) {
  e.yaw = turnTo(e.yaw, face, dt * 6); let mv = 0;
  if (!targetDown && d < 6.5) { e.pos.x -= dx / d * 2.4 * dt; e.pos.z -= dz / d * 2.4 * dt; mv = 0.7; }
  else if (d > 13) { e.pos.x += dx / d * e.speed * dt; e.pos.z += dz / d * e.speed * dt; mv = 1; }
  else { e.pos.x += (dz / d) * e.strafe * 1.2 * dt; e.pos.z += (-dx / d) * e.strafe * 1.2 * dt; mv = 0.4; if (Math.random() < dt * 0.3) e.strafe *= -1; }
  e.play(mv > 0.8 ? 'Jog_Fwd_Loop' : mv > 0 ? 'Walk_Loop' : 'Idle_Loop', { ts: mv > 0.8 ? 0.95 : 1 });
  if (!targetDown && !P.bound && e.atkCd <= 0 && d < 22 && G.phase === 'play') {
    e.state = 'aim'; e.st = 0; e.fired = false; const ts = 0.55; e.aimDur = e.dur('Spell_Simple_Shoot') / ts + 0.25; e.relT = e.aimDur * 0.62;
    e.play('Spell_Simple_Shoot', { loop: false, ts, restart: true, fade: 0.12 }); flashAt(e.handPos(new THREE.Vector3()), 0.6, 0.6, 0xff7040);
  }
}


// ------------------------------------------------------------------ Level 3: Abram's trained servants (Genesis 14:14) and the captives
const ALLIES = [];
const SERVANT_TUNICS = [0xb49a70, 0x8a6a48, 0x9a8a6a, 0x6a5a40, 0xa0805a];
function spawnAllies(n) {
  clearAllies(); const st = STATS();
  for (let i = 0; i < n; i++) {
    const M6 = LEVEL === 6 ? STORY_L6.men[i % 3] : null; const a = new Actor('servant', M6 ? 1.0 : 0.95 + (i % 3) * 0.03, M6 ? M6.look : LEVEL === 5 ? 'isr_ally' : undefined); a.isAlly = true; if (M6) { a.name = M6.name; a.mult = M6.dmg; } a.slot = i; if(G.isEndless){a.name=['ELEAZAR','SHAMMAH','ADINO'][i%3];a.mult=[1.25,1.25,1.35][i%3];} a.maxHp = a.hp = st.allyHp || 140; a.atkCd = Math.random(); a.down = false;
    if (!M6) a.mat.userData.u.uTunic.value.set(SERVANT_TUNICS[i % SERVANT_TUNICS.length]);
    a.pos.set(P.pos.x + (i - (n - 1) / 2) * 1.5, 0, P.pos.z + 2.2 + (i % 2) * 0.8); ground(a); a.yaw = Math.PI; a.state = 'follow'; a.st = 0; a.play('Idle_Loop');
    a.bar = makeBar(0.6, 0x6ad07a); ALLIES.push(a);
  }
}
function clearAllies() { for (const a of ALLIES) { a.remove(); scene.remove(a.bar); } ALLIES.length = 0; }
function allySlot(a) {
  // beside Abram on both flanks (never between him and the camera); after Genesis 14:15 ("he divided himself against them") they spread wider
  const i = a.slot, f = P.yaw, fx = Math.sin(f), fz = Math.cos(f), rx = Math.cos(f), rz = -Math.sin(f);
  const side = i % 2 ? 1 : -1, rank = Math.floor(i / 2), w = (G.divided ? 4.4 : 1.9) + rank * 1.5, b = (G.divided ? -0.4 : 0.2) + rank * 0.9;
  return new THREE.Vector3(P.pos.x + rx * side * w - fx * b, 0, P.pos.z + rz * side * w - fz * b);
}
function hurtAlly(a, dmg, from) {
  if (a.down || G.phase !== 'play') return;
  a.hp -= dmg; a.flash = 1; const dir = tmpV.copy(a.pos).sub(from).setY(0).normalize();
  blood(a.pos.clone().setY(a.pos.y + 1.2), dir, 8, 0.7); a.vel.addScaledVector(dir, 4); LOG('ally_hit', { i: a.slot, hp: Math.round(a.hp) });
  if (a.hp <= 0) { a.hp = 0; a.down = true; a.state = 'down'; a.st = 0; a.play('Death01', { loop: false, fade: 0.1, restart: true }); a.bar.visible = false; if (a.flame) a.flame.visible = false; dmgText(a.pos.clone().setY(a.pos.y + 2), (a.name || 'SERVANT') + ' DOWN', ''); LOG('ally_down', { i: a.slot }); return; }
  if (a.state !== 'attack') { a.state = 'hit'; a.st = 0; a.play('Hit_Chest', { loop: false, ts: 1.4, restart: true, fade: 0.06 }); }
}
function updateAlly(a, dt) {
  a.st += dt; a.atkCd -= dt; a.vel.multiplyScalar(Math.pow(0.003, dt));
  if (a.benched) { // the people fled (2 Sam 23:9): this man falls back to the hold until the next battle
    const bx = a.benchX - a.pos.x, bz = 14 - a.pos.z, bd = Math.hypot(bx, bz); if (bd > 0.8) { a.pos.x += bx / bd * 5 * dt; a.pos.z += bz / bd * 5 * dt; a.yaw = turnTo(a.yaw, Math.atan2(bx, bz), dt * 8); a.play('Jog_Fwd_Loop'); } else { a.yaw = turnTo(a.yaw, Math.PI, dt * 3); a.play('Idle_Loop'); }
    a.bar.visible = false; clampArena(a.pos, 0.4); collide(a.pos, 0.35); ground(a); a.update(dt); return;
  }
  if (a.flame) { const k = 0.85 + Math.sin(now() * 14 + a.slot) * 0.1; a.flame.scale.set(0.24 * (2 - k), 0.46 * k, 1); }
  if (a.state === 'down') { if (a.st > 9 && G.phase === 'play') { a.down = false; a.state = 'follow'; a.hp = a.maxHp * 0.5; a.play('Idle_Loop', { fade: 0.5 }); if (a.flame) a.flame.visible = true; dmgText(a.pos.clone().setY(a.pos.y + 2), 'BACK ON HIS FEET', 'heal'); LOG('ally_up', { i: a.slot }); } ground(a); a.update(dt); return; }
  const live = G.phase === 'play' && !G.cine;
  let tg = null, td = 1e9;
  if (live && !G.nonCombat) for (const e of targets()) { if (!isLockable(e) || (e.state === 'spawn' && e.st < 0.6)) continue; const d = e.pos.distanceTo(a.pos) + e.pos.distanceTo(P.pos) * 0.35 - (e.foe === a ? 2 : 0); if (d < td && e.pos.distanceTo(P.pos) < 16) { td = d; tg = e; } }
  switch (a.state) {
    case 'hit': if (a.st > 0.4) a.state = 'follow'; break;
    case 'attack': {
      if (a.tg && a.tg.alive && a.st < a.hitT) a.yaw = turnTo(a.yaw, Math.atan2(a.tg.pos.x - a.pos.x, a.tg.pos.z - a.pos.z), dt * 6);
      if (!a.hitDone && a.st >= a.hitT) { a.hitDone = true; SFX.swing(); const e = a.tg; if (e && e.alive && e.pos.distanceTo(a.pos) < 2.4 && !meleeBlocked(a,e)) hurtEnemy(e, (STATS().ally||14) * (a.mult || 1) * ((a.rallyBuff||0)>0?1.35:1) * (0.85 + Math.random() * 0.3), e.pos.clone().sub(a.pos).setY(0).normalize(), 'ally', false, a); }
      if (a.st >= a.atkDur) { a.state = 'follow'; a.atkCd = (0.6 + Math.random() * 0.7) * ((a.rallyBuff||0)>0?0.65:1); }
      break;
    }
    default: {
      let goal, mv = 0;
      if (tg) { const dx = tg.pos.x - a.pos.x, dz = tg.pos.z - a.pos.z, d = Math.hypot(dx, dz);
        if (d > 1.6) { goal = tg.pos; } else { a.yaw = turnTo(a.yaw, Math.atan2(dx, dz), dt * 8); if (a.atkCd <= 0) { a.state = 'attack'; a.st = 0; a.hitDone = false; a.tg = tg; const ts = 0.95; a.atkDur = a.dur('Sword_Attack') / ts; a.hitT = a.atkDur * 0.48; a.play('Sword_Attack', { loop: false, ts, restart: true, fade: 0.1 }); break; } a.play('Sword_Idle'); }
      } else goal = allySlot(a);
      if (goal) { const dx = goal.x - a.pos.x, dz = goal.z - a.pos.z, d = Math.hypot(dx, dz); if (d > (tg ? 1.4 : 0.9)) { mv = d > 4 ? 1 : 0.55; const sp = (tg ? 4.6 : 5.6) * mv; a.pos.x += dx / d * sp * dt; a.pos.z += dz / d * sp * dt; a.yaw = turnTo(a.yaw, Math.atan2(dx, dz), dt * 8); }
        else if (!tg) a.yaw = turnTo(a.yaw, P.yaw, dt * 3); }
      if (!tg || mv) a.play(mv > 0.8 ? 'Jog_Fwd_Loop' : mv > 0 ? 'Walk_Loop' : (live ? 'Sword_Idle' : 'Idle_Loop'), { ts: mv > 0.8 ? 1.0 : 1 });
    }
  }
  // keep apart from each other, from Abram and from the enemy
  for (const o of ALLIES) { if (o === a) continue; const ox = a.pos.x - o.pos.x, oz = a.pos.z - o.pos.z, od = Math.hypot(ox, oz); if (od < 1.1 && od > 0.01) { a.pos.x += ox / od * (1.1 - od) * 0.5; a.pos.z += oz / od * (1.1 - od) * 0.5; } }
  { const ox = a.pos.x - P.pos.x, oz = a.pos.z - P.pos.z, od = Math.hypot(ox, oz); if (od < 1.0 && od > 0.01) { a.pos.x += ox / od * (1.0 - od) * 0.6; a.pos.z += oz / od * (1.0 - od) * 0.6; } }
  for (const e of targets()) { const ox = a.pos.x - e.pos.x, oz = a.pos.z - e.pos.z, od = Math.hypot(ox, oz), r = 0.75 + (e.radius || 0.4) * 0.5; if (od < r && od > 0.01) { a.pos.x += ox / od * (r - od) * 0.6; a.pos.z += oz / od * (r - od) * 0.6; } }
  a.pos.addScaledVector(a.vel, dt); clampArena(a.pos, 0.4); collide(a.pos, 0.35); ground(a); a.update(dt);
  a.bar.visible = a.hp < a.maxHp && G.phase === 'play'; if (a.bar.visible) { a.bar.position.set(a.pos.x, a.pos.y + 2.15, a.pos.z); a.bar.quaternion.copy(camera.quaternion); a.bar.userData.fg.scale.x = Math.max(0.001, a.hp / a.maxHp); }
}
// captives: stand by one to cut the cords (Lot is among them, Genesis 14:12)
function spawnCaptives() {
  clearCaptives(); const names = ['LOT', 'A MAN OF SODOM', 'A MAN OF SODOM'];
  DAN.stakes.forEach(([x, z], i) => {
    const a = new Actor('captive', 0.97, i === 0 ? 'lot' : 'captive'); a.pos.set(x, 0, z); ground(a); a.yaw = Math.atan2(-x, 8 - z); a.play('Crouch_Idle_Loop');
    const ropes = []; a.root.traverse(o => { if (o.material === MAT.rope) ropes.push(o); });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.42, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    const fill = new THREE.Mesh(new THREE.CircleGeometry(1.25, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc040, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
    const y = hgt(x, z) + 0.06; ring.position.set(x, y, z); fill.position.set(x, y + 0.01, z); fill.scale.setScalar(0.001); scene.add(ring, fill);
    const mk = new THREE.Sprite(new THREE.SpriteMaterial({ map: FX.flashTex, color: 0xffd060, transparent: true, depthTest: false, blending: THREE.AdditiveBlending })); mk.scale.setScalar(0.9); mk.renderOrder = 30; mk.position.set(x, y + 2.2, z); scene.add(mk);
    G.captives.push({ a, ropes, ring, fill, mk, name: names[i], prog: 0, freed: false, t: 0 });
  });
  LOG('captives', { n: G.captives.length });
}
function clearCaptives() { for (const c of G.captives || []) { c.a.remove(); disposeOwned(c.ring); disposeOwned(c.fill); disposeOwned(c.mk); } G.captives = []; }
function captivesLeft() { return (G.captives || []).filter(c => !c.freed).length; }
function updateCaptives(dt) {
  const C = G.captives; if (!C || !C.length) return; let near = null;
  for (const c of C) {
    c.t += dt;
    if (!c.freed) {
      const d = Math.hypot(P.pos.x - c.a.pos.x, P.pos.z - c.a.pos.z);
      const inR = d < 1.45 && G.phase === 'play' && P.state !== 'dead' && !G.cine;
      c.prog = inR ? Math.min(1, c.prog + dt / 1.3) : Math.max(0, c.prog - dt * 0.4); if (inR) near = c;
      c.fill.scale.setScalar(Math.max(0.001, c.prog)); c.ring.material.opacity = 0.45 + 0.3 * Math.sin(c.t * 5); c.mk.material.opacity = 0.55 + 0.4 * Math.sin(c.t * 6);
      if (c.prog >= 1) freeCaptive(c);
    } else if (c.leave) {
      // walk back toward Abram's people, behind the line, and wait there
      const gx = c.home.x, gz = c.home.z, dx = gx - c.a.pos.x, dz = gz - c.a.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.4) { c.a.pos.x += dx / d * 3.2 * dt; c.a.pos.z += dz / d * 3.2 * dt; c.a.yaw = turnTo(c.a.yaw, Math.atan2(dx, dz), dt * 6); c.a.play('Jog_Fwd_Loop', { ts: 0.9 }); }
      else { c.leave = false; c.a.yaw = Math.PI; c.a.play('Idle_Loop'); }
    }
    ground(c.a); c.a.update(dt);
  }
  if (near && !G.freeTold) { G.freeTold = true; }
  if (near) prompt(tx('prompt.cuttingCords','CUTTING '+near.name+'’S CORDS…',{name:near.name})); else if (G.capPrompt) prompt('');
  G.capPrompt = !!near;
}
function freeCaptive(c) {
  c.freed = true; c.ropes.forEach(r => r.visible = false); scene.remove(c.ring, c.fill, c.mk);
  const w = c.a.pos.clone().setY(c.a.pos.y + 1.1); flashAt(w, 2.4, 0.5, 0xffe0a0); for (let i = 0; i < 3; i++) puff(w.clone(), 0.6, 0.8, new THREE.Vector3((Math.random() - 0.5) * 2, 1.4, (Math.random() - 0.5) * 2));
  SFX.buy(); SFX.burn(); prompt(''); G.capPrompt = false; dmgText(c.a.pos.clone().setY(c.a.pos.y + 2.3), c.name === 'LOT' ? 'LOT IS FREE!' : 'SET FREE', 'heal');
  c.a.play('Idle_Talking_Loop', { fade: 0.3 }); c.home = new THREE.Vector3(-7 + G.captives.indexOf(c) * 2.2, 0, 15.5);
  after(1200, () => { if (c.freed) c.leave = true; });
  const left = captivesLeft(); LOG('captive_freed', { name: c.name, left });
  $('wave').textContent = seqTag() + (left ? `FREE THE CAPTIVES · ${3 - left} / 3` : 'THE CAPTIVES ARE FREE');
  if (c.name === 'LOT') toast('<b>Lot is free.</b> Your brother’s son, taken from Sodom, stands up from the cords.', 3000);
  else if (!left) toast('<b>All the captives are free.</b> Finish the guard.', 2600);
}

// ------------------------------------------------------------------ spoils update
function updateSpoils(dt) {
  if (G.phase !== 'play') return; // results/menu never collect post-finish spoils
  for (const s of spoils) {
    if (!s.live) continue; s.t += dt; const m = s.m;
    if (!s.grounded) { s.v.y -= 16 * dt; m.position.addScaledVector(s.v, dt); const gy = hgt(m.position.x, m.position.z) + 0.25; if (m.position.y < gy && s.v.y < 0) { m.position.y = gy; s.grounded = true; } }
    m.rotation.y += dt * 3; if (s.grounded) m.position.y = hgt(m.position.x, m.position.z) + 0.3 + Math.sin(s.t * 4) * 0.06;
    const dx = P.pos.x - m.position.x, dz = P.pos.z - m.position.z, d = Math.hypot(dx, dz);
    if (s.t > 0.6 && P.state !== 'dead' && (d < 3.2 || s.t > 7)) { const k = Math.min(1, dt * (s.t > 7 ? 6 : 10)); m.position.x += dx * k; m.position.z += dz * k; m.position.y += (P.pos.y + 1 - m.position.y) * k; }
    if (s.t > 0.6 && d < 0.6 && P.state !== 'dead') {
      s.live = false; m.visible = false;
      const n = Math.max(1, s.count || 1); s.count = 0;
      if (s.type === 'coin') { G.coins += n; SFX.coin(); if (n > 1) dmgText(P.pos.clone().setY(P.pos.y + 2.2), '+' + n, 'coin'); } else { G.armour += n; SFX.buy(); dmgText(P.pos.clone().setY(P.pos.y + 2.2), '+' + n + ' bronze', 'coin'); }
      LOG('spoil', { type: s.type });
    }
  }
}

// ------------------------------------------------------------------ Goliath
function spawnGoliath() {
  const b = new Actor('goliath', 2.25); b.isBoss = true; b.radius = 1.0;
  b.pos.set(0, 0, -27); ground(b); b.yaw = 0; b.maxHp = b.hp = 360; b.state = 'intro'; b.st = 0; b.chargeCd = 3; b.atkCd = 1.5;
  // Phase 2 flags
  b.phase2 = false; b.stoneCaught = false; b.stoneHolding = false; b.stoneThrowCd = 0; b.berserking = false;
  b.play('Walk_Loop', { ts: 0.7 }); G.boss = b;

  // ── Rage aura point light (hidden until phase 2) ──────────
  b.rageLight = new THREE.PointLight(0xff2200, 0, 7);
  b.rageLight.position.set(0, 2.0, 0);
  b.obj.add(b.rageLight);

  // head marker (shows when the head is open)
  b.marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: FX.flashTex, color: 0xffd060, transparent: true, depthTest: false, blending: THREE.AdditiveBlending }));
  b.marker.scale.setScalar(1.3); b.marker.renderOrder = 30; b.marker.visible = false; scene.add(b.marker);
  return b;
}
function spawnKing() {
  // Chedorlaomer king of Elam (Genesis 14:1, 9, 17)
  const b = new Actor('goliath', 1.3, 'ched'); b.isBoss = true; b.radius = 0.75;
  b.pos.set(0, 0, -27); ground(b); b.yaw = 0; b.maxHp = b.hp = Math.round(860 * STORY_L3.hard.kingHp); b.state = 'intro'; b.st = 0; b.chargeCd = 3.5; b.atkCd = 1.5;
  b.play('Walk_Loop', { ts: 0.8 }); G.boss = b;
  b.marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: FX.flashTex, color: 0xffd060, transparent: true, depthTest: false, blending: THREE.AdditiveBlending }));
  b.marker.scale.setScalar(1.0); b.marker.renderOrder = 30; b.marker.visible = false; scene.add(b.marker);
  return b;
}
function bossWindow(b) { return b.state === 'stunned' || b.state === 'dazed'; }
function hurtBoss(b, dmg, dir, src) {
  if (!b.alive) return;
  if (b.serverBoss || (NET && NET.isMultiplayer && NET.isCoop)) return; // server owns boss HP
  if (LEVEL === 4) {
    // the lion and the Egyptian: open after a pounce, a slam or a charge into the wall; the Egyptian's own spear hits much harder
    const open = bossWindow(b) || b.state === 'reel', sp = P.hasSpear ? 1.8 : 1, k = (open ? (b.openK || 1.3) : 0.3) * sp, v = dmg * k; b.hp -= v; b.flash = open ? 1 : 0.6;
    const hp = b.headPos(new THREE.Vector3());
    if (open) { blood(hp, dir, 18, 1.2); flashAt(hp, 2.0, 0.22, 0xfff0d0); SFX.hit(); hitstop(0.08); shake(0.3); } else { SFX.clang(); flashAt(hp.clone().addScaledVector(dir, -0.4), 1.2, 0.15, 0xffe0a0); }
    dmgText(hp.setY(hp.y + 0.9), Math.round(v) + (open ? '!' : ''), open ? 'crit' : '');
    if (!open && !b.clangTold) { b.clangTold = true; toast(b.isLion ? 'The lion is too quick. <b>Dodge its pounce</b>, then strike while it is open.' : 'His spear keeps you off. <b>Dodge his sweep and his charge</b>, then strike when he stumbles.', 3500); }
    LOG('boss_hit', { src, dmg: Math.round(v), hp: Math.round(b.hp), open });
    if (b.isEgypt && !b.disarmed && b.hp <= b.maxHp * STORY_L4.egypt.disarmAt) { b.hp = Math.max(b.hp, 1); disarmEgyptian(b); return; }
    if (b.hp <= 0) { b.hp = 0; killBoss(b); }
    return;
  }
  if (LEVEL === 3) {
    const open = bossWindow(b) || b.state === 'reel', k = open ? 1.5 : 0.35, v = dmg * k; b.hp -= v; b.flash = open ? 1 : 0.6;
    const hp = b.pos.clone().setY(b.pos.y + 1.7);
    if (open) { blood(hp, dir, 18, 1.2); flashAt(hp, 2.0, 0.22, 0xfff0d0); SFX.hit(); hitstop(0.08); shake(0.3); } else { SFX.clang(); flashAt(hp.clone().addScaledVector(dir, -0.4), 1.2, 0.15, 0xffe0a0); }
    dmgText(hp.setY(hp.y + 1.3), Math.round(v) + (open ? '!' : ''), open ? 'crit' : '');
    if (!open && !b.clangTold) { b.clangTold = true; toast('His bronze turns the blow. <b>Dodge his cleave and his charge</b>, then strike when he stumbles.', 3500); }
    LOG('boss_hit', { src, dmg: Math.round(v), hp: Math.round(b.hp), open });
    if (b.hp <= 0) { b.hp = 0; killBoss(b); }
    return;
  }
  if (LEVEL !== 1) {
    // Generic later-level bosses (Jericho king, Zebah/Zalmunna, Rabshakeh): full kill path.
    // The 30 HP floor below is Goliath-only (he falls to the forehead stone, 1 Samuel 17).
    const open = bossWindow(b) || b.state === 'reel', v = dmg * (open ? 1.4 : 1); b.hp -= v; b.flash = open ? 1 : 0.6; b.impactT=0.8; if(b.hp>0){const f=b.hp/b.maxHp; if(f<=0.34)bossPhase(b,3,b.kind); else if(f<=0.67)bossPhase(b,2,b.kind);}
    const hp = b.pos.clone().setY(b.pos.y + 2.2);
    SFX.hit(); flashAt(hp, open ? 2.0 : 1.3, 0.18, 0xfff0d0); dmgText(hp.clone().setY(hp.y + 0.7), Math.round(v) + (open ? '!' : ''), open ? 'crit' : '');
    LOG('boss_hit', { src, dmg: Math.round(v), hp: Math.round(b.hp), open });
    if (b.hp <= 0) { b.hp = 0; killBoss(b); }
    return;
  }
  const chip = src === 'staff' ? 4 : dmg; b.hp = Math.max(b.hp > 30 ? 30 : b.hp, b.hp - chip); b.flash = 0.6;
  SFX.clang(); flashAt(b.pos.clone().setY(b.pos.y + 2.4), 1.2, 0.15, 0xffe0a0); dmgText(b.pos.clone().setY(b.pos.y + 4.2), Math.round(chip));
  if (!G.boss.clangTold) { G.boss.clangTold = true; toast('His coat of mail turns the blow. <b>Strike his forehead with the sling</b> when he stumbles.', 3500); }
  LOG('boss_chip', { src, hp: Math.round(b.hp) });
}
function bossHeadHit(b, s) {
  if (b.serverBoss || (NET && NET.isMultiplayer && NET.isCoop)) return;
  if (LEVEL !== 1) return hurtBoss(b, s.dmg * difficultyProfile().dealt * (LEVEL === 4 ? 0.45 : LEVEL === 3 ? 1.4 : 1.2), s.v.clone().setY(0).normalize(), 'sling'); // §73 head hits use dealt scaling
  const p = b.headPos(new THREE.Vector3()); const open = bossWindow(b);

  // ── Phase 2: Goliath CATCHES the stone! ────────────────
  // Catch is a once-per-phase-2 beat: stoneCaught stays true after the
  // throw (stoneHolding tracks the held stone), otherwise every forehead
  // stone in a window is caught and, with the 30 HP body floor, Goliath
  // can never die in phase 2.
  if (LEVEL === 1 && b.phase2 && !b.stoneCaught) {
    b.stoneCaught = true; b.stoneHolding = true;
    b.stoneThrowCd = 2.2;
    SFX.clang && SFX.clang();
    flashAt(p, 3.5, 0.4, 0xff4400);
    shake(0.5); hitstop(0.1);
    bloomPulse(1.2, 0.5);
    dmgText(p.clone().setY(p.y + 0.8), 'CAUGHT!', 'crit');
    b.state = 'stalk'; b.st = 0;
    after(400, () => {
      toast('"Is thy God a God of hills only? I shall return thy stone!"<i>Goliath — Phase 2</i>', 4000);
      promptKey('prompt.holdsStone',{},'HE HOLDS THE STONE — DODGE OR STRIKE WITH YOUR STAFF!');
    });
    b.play('Idle_Talking_Loop', { ts: 0.5, fade: 0.2 });
    LOG('boss_phase2_catch');
    return;
  }

  if (!open) { SFX.clang(); flashAt(p, 1.4, 0.2, 0xffe6a0); b.hp = Math.max(30, b.hp - 6); dmgText(p, 'CLANG', ''); toast('“…an helmet of brass upon his head…” Wait until he stumbles!<i>1 SAMUEL 17:5</i>', 2600); LOG('boss_head_blocked'); return; }
  const dmg = 60 + 15 * G.up.sling; b.hp -= dmg; b.flash = 1; LOG('boss_head', { dmg, hp: Math.round(b.hp) });
  SFX.hit(); SFX.clang(); blood(p, s.v.clone().setY(0).normalize(), 22, 1.3); flashAt(p, 2.2, 0.25); dmgText(p, Math.round(dmg) + '!', 'crit'); hitstop(0.12); shake(0.5);
  if (b.hp <= 0) { b.hp = 0; killBoss(b); return; }
  b.state = 'reel'; b.st = 0; b.play('Hit_Head', { loop: false, ts: 0.8, restart: true, fade: 0.08 }); prompt('');
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// GAME OF THRONES CINEMATIC EXECUTION FOR GOLIATH (1 Samuel 17:49–51)
// Dramatic low-angle camera, slow-motion hit, weapon drop, and victory roar
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function cinematicGoliathDefeat(b) {
  SFX.shatter && SFX.shatter();
  SFX.roar();
  shake(1.2);
  hitstop(0.24); // 240ms massive freeze frame on forehead impact
  bloomPulse(2.0, 1.8);
  godRayPulse(0.35);

  const head = b.headPos(new THREE.Vector3());
  flashAt(head, 4.0, 0.45, 0xffe880);
  puff(head, 2.5, 0.6, new THREE.Vector3(0, 1.2, 0));
  blood(head, new THREE.Vector3(0, 0.5, -1), 40, 2.2);

  // Time dilation: ultra slow-mo as the giant falls forward
  G.slow = 0.15;
  G.slowT = 2.4;

  // Cinematic dynamic camera framing: drop low looking up at the falling titan
  G.phase = 'cine';
  document.body.classList.add('cine');
  const camPos = new THREE.Vector3(head.x + 3.2, P.pos.y + 0.6, head.z + 4.8);
  G.cine = {
    pos: camPos,
    look: head.clone().setY(P.pos.y + 1.2),
    snap: false
  };

  // Sound the battle horns of Israel across the valley
  after(1200, () => {
    SFX.shofar && SFX.shofar();
    SFX.shout && SFX.shout();
    toast('“THE STONE SUNK INTO HIS FOREHEAD · AND HE FELL UPON HIS FACE TO THE EARTH”<br><i>1 SAMUEL 17:49 (KJV)</i>', 5000);
  });

  after(4800, () => {
    G.cine = null;
    document.body.classList.remove('cine');
    if (G.phase === 'lost' || P.state === 'dead') return; /* §81 */
    G.phase = 'play';
    afterGoliath();
  });
}

function killBoss(b) {
  if (b.serverBoss) { killServerBoss(); return; }
  b.alive = false; b.state = 'dead'; b.st = 0; LOG('boss_dead'); prompt(''); if (b.marker) b.marker.visible = false; finisher(b, true);
  if (LEVEL === 4) {
    b.play('Death01', { loop: false, ts: 0.8, fade: 0.1, restart: true }); G.slow = 0.3; G.slowT = 1.6; shake(0.8);
    blood(b.headPos(new THREE.Vector3()), new THREE.Vector3(0, 0, -1), 26, 1.4); flashAt(b.headPos(new THREE.Vector3()), 3, 0.3, 0xffe0b0);
    if (b.isLion) {
      SFX.roar(); after(1200, () => { toast('“…also he went down and slew a lion in a pit in a snowy day.”<i>1 CHRONICLES 11:22 (KJV)</i>', 3800); });
      after(4400, async () => { if (G.phase === 'lost' || P.state === 'dead') return; await upgradePanel('FACE THE EGYPTIAN'); if (G.phase === 'lost' || P.state === 'dead') return; egyptFight(); }); /* §81 */
    } else {
      after(1200, () => { toast('“…and plucked the spear out of the Egyptian’s hand, and slew him with his own spear.”<i>2 SAMUEL 23:21 (KJV)</i>', 4000); });
      after(4600, () => { if (G.phase !== 'lost' && P.state !== 'dead') endingL4(); });
    }
    return;
  }
  if (LEVEL === 3) {
    b.play('Death01', { loop: false, ts: 0.8, fade: 0.1, restart: true }); SFX.roar(); G.slow = 0.3; G.slowT = 1.6; shake(0.8);
    blood(b.pos.clone().setY(b.pos.y + 1.6), new THREE.Vector3(0, 0, -1), 26, 1.4); flashAt(b.pos.clone().setY(b.pos.y + 1.6), 3, 0.3, 0xffe0b0);
    after(1200, () => { toast('“…the slaughter of Chedorlaomer, and of the kings that were with him…”<i>GENESIS 14:17 (KJV)</i>', 3800); });
    after(4200, () => { if (G.phase !== 'lost' && P.state !== 'dead') chaseToHobah(); });
    return;
  }
  if (LEVEL !== 1) {
    // Later-level boss death: the level flow polling b.alive advances the story.
    b.play('Death01', { loop: false, ts: 0.8, fade: 0.1, restart: true }); G.slow = 0.3; G.slowT = 1.2; shake(0.8);
    blood(b.pos.clone().setY(b.pos.y + 1.6), new THREE.Vector3(0, 0, -1), 24, 1.3); flashAt(b.pos.clone().setY(b.pos.y + 1.6), 3, 0.3, 0xffe0b0);
    return;
  }
  b.play('Hit_Head', { loop: false, ts: 0.5, restart: true, fade: 0.08 }); b.faceDown = true; b.landed = false;
  // Phase 2 finale — extra divine light burst on the killing stone
  if (b.phase2) {
    const head = b.headPos(new THREE.Vector3());
    flashAt(head, 8.0, 0.8, 0xffffff);
    bloomPulse(3.0, 2.0);
    godRayPulse && godRayPulse(0.6);
    after(800, () => toast('"David prevailed over the Philistine with a sling and with a stone… and THE BATTLE IS THE LORD\'S"<br><i>1 SAMUEL 17:50, 47</i>', 6000));
  }
  cinematicGoliathDefeat(b);
}
function updateBoss(b, dt) {
  b.st += dt; b.vel.multiplyScalar(Math.pow(0.01, dt));
  const dx = P.pos.x - b.pos.x, dz = P.pos.z - b.pos.z, d = Math.hypot(dx, dz), face = Math.atan2(dx, dz);
  const pd = P.state === 'dead'; const MEL = LEVEL !== 1; // melee boss behaviour for every boss except Goliath
  switch (b.state) {
    case 'idle': b.state = 'stalk'; b.st = 0; b.play('Walk_Loop', { ts: 0.8 }); break;
    case 'intro': b.pos.z += 2.7 * dt; b.play('Walk_Loop', { ts: 0.85 }); if (b.pos.z > -14) { b.pos.z = -14; b.play('Idle_Loop'); } break;
    case 'stalk': {
      b.yaw = turnTo(b.yaw, face, dt * 2.2); b.chargeCd -= dt; b.atkCd -= dt; b.stalkT = (b.stalkT || 0) + dt;
      if (!pd && d > (MEL ? 2.6 : 3.6)) { const sp = (b.isLion ? 3.0 : MEL ? 2.3 : 1.9) * (b._phaseSpeedMult || 1); b.pos.x += dx / d * sp * dt; b.pos.z += dz / d * sp * dt; b.play('Walk_Loop', { ts: 0.75 }); } else b.play('Sword_Idle');
      if (pd) break;
      if (d < (b.slamOff ? b.slamOff + 1.7 : MEL ? 3.8 : 5.2) && b.atkCd <= 0) { b.stalkT = 0; b.state = 'slamWind'; b.st = 0; const sts = b.isLion ? 1.05 : MEL ? 0.62 : 0.5; b.play('Sword_Attack', { loop: false, ts: sts, restart: true, fade: 0.2 }); b.slamDur = b.dur('Sword_Attack') / sts; b.slamT = b.slamDur * 0.5; SFX.roar(); LOG('boss_slam_wind'); }
      else if ((d > 7.5 || (b.stalkT > 4 && d > 4.5)) && b.chargeCd <= 0) { b.stalkT = 0; b.state = 'chargeWind'; b.st = 0; b.play('Idle_Talking_Loop', { fade: 0.2 }); SFX.roar(); promptKey('prompt.heCharges',{},'HE CHARGES — DODGE!',true); LOG('boss_charge_wind'); }
      break;
    }
    case 'slamWind': {
      if (b.st < b.slamT * 0.7) b.yaw = turnTo(b.yaw, face, dt * 2.5);
      const L3 = MEL, RR = b.slamR || (L3 ? 2.6 : 3.3);
      const c = b.pos.clone().add(new THREE.Vector3(Math.sin(b.yaw), 0, Math.cos(b.yaw)).multiplyScalar(b.slamOff || (L3 ? 1.8 : 2.6)));
      c.y = hgt(c.x, c.z) + 0.06; b.slamC = c;
      const k = Math.min(1, b.st / b.slamT);
      const sr=FX.slamRingFor(b); sr.ring.visible=sr.fill.visible=true;
      sr.ring.position.copy(c); sr.fill.position.copy(c).setY(c.y+0.01);
      sr.ring.scale.setScalar(RR); sr.fill.scale.setScalar(RR*k);
      sr.ring.material.opacity=0.95; sr.ring.material.color.setHex(0xff2200);
      sr.fill.material.opacity=0.35+0.35*k; sr.fill.material.color.setHex(0xdd1100);
      if (b.st >= b.slamT) {
        FX.hideSlamRing(b); SFX.slam(); shake(1.0); dustRing(c, 24, 7.5, 6.5); if (gradePass && gradePass.uniforms.uChroma) gradePass.uniforms.uChroma.value = 0.8; flashAt(c.clone().setY(c.y + 0.4), 5, 0.35, 0xffc890);
        for (let i = 0; i < 3; i++) blood(c.clone(), new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5), 0, 0);
        const slamDmg=(b.isLion ? 28 : L3 ? 30 : 34) * (b._phaseDmgMult || 1); const pdx = P.pos.x - c.x, pdz = P.pos.z - c.z; if (Math.hypot(pdx, pdz) < RR) damagePlayer(slamDmg, c); if (b.isLion) { b.pos.x = c.x; b.pos.z = c.z; } if (L3) for (const a of ALLIES) if (!a.down && Math.hypot(a.pos.x - c.x, a.pos.z - c.z) < RR) hurtAlly(a, slamDmg, c);
        b.state = 'stunned'; b.st = 0; b.play('Idle_Loop', { ts: 0.35, fade: 0.4 }); if(b.isLion)promptKey('prompt.strikeNow',{},'NOW — STRIKE!',true);else if(MEL)promptKey('prompt.strikeHim',{},'NOW — STRIKE HIM!',true);else promptKey('prompt.slingForeheadNow',{},'NOW — SLING HIS FOREHEAD!',true); LOG('boss_window', { why: 'slam' }); b.atkCd = 2.2 / (b._phaseSpeedMult || 1);
      }
      break;
    }
    case 'stunned': if (b.st > 2.6 * (b.winK || 1)) { b.state = 'stalk'; prompt(''); } break;
    case 'chargeWind': {
      b.yaw = turnTo(b.yaw, face, dt * 5);
      if (b.st > 0.95) { b.state = 'charge'; b.st = 0; b.cdir = new THREE.Vector3(Math.sin(b.yaw), 0, Math.cos(b.yaw)); b.play('Sprint_Loop', { ts: 0.8, fade: 0.1 }); b.hitP = false; prompt(''); }
      break;
    }
    case 'charge': {
      b.pos.addScaledVector(b.cdir, (MEL ? 10.5 : 12) * dt); shake(0.12);
      if (!b.hitP && Math.hypot(P.pos.x - b.pos.x, P.pos.z - b.pos.z) < 1.7) { b.hitP = true; damagePlayer(25 * (b._phaseDmgMult || 1), b.pos); P.vel.addScaledVector(b.cdir, 10); }
      const out = b.pos.x < ARENA.x0 + 1.5 || b.pos.x > ARENA.x1 - 1.5 || b.pos.z < ARENA.z0 + 1.5 || b.pos.z > ARENA.z1 - 1.5 || collide(b.pos, 0.9);
      if (b.st > 1.5 || out) { b.state = 'dazed'; b.st = 0; b.chargeCd = (4.6 + Math.random() * 2) / (b._phaseSpeedMult || 1); SFX.slam(); shake(0.5); flashAt(b.pos.clone().setY(b.pos.y + 1), 3, 0.3, 0xffd6a0); b.play('Hit_Head', { loop: false, ts: 0.5, restart: true, fade: 0.1 }); if(!b.isLion&&!MEL)promptKey('prompt.slingForehead',{},'HE STUMBLES — SLING HIS FOREHEAD!',true);else if(b.isLion)promptKey('prompt.dazedStrike',{},'IT IS DAZED — STRIKE!',true);else promptKey('prompt.stumblesStrikeHim',{},'HE STUMBLES — STRIKE HIM!',true); LOG('boss_window', { why: 'charge' }); }
      break;
    }
    case 'dazed': if (b.st > 1.1 && b.curName !== 'Idle_Loop') b.play('Idle_Loop', { ts: 0.35, fade: 0.4 }); if (b.st > 2.9 * (b.winK || 1)) { b.state = 'stalk'; prompt(''); } break;
    case 'reel': if (b.st > 1.0) { b.state = 'stalk'; b.atkCd = 0.6; b.chargeCd = Math.min(b.chargeCd, 1.5); } break;
    case 'dead': break;
  }
  if (b.state !== 'charge' && b.state !== 'intro') { clampArena(b.pos, 1); if (b.alive) collide(b.pos, 0.9); }
  if (b.alive && !b.summoned && (LEVEL === 1 || LEVEL === 3) && b.hp < b.maxHp * 0.5 && b.state !== 'intro') { b.summoned = true; if (LEVEL === 3) { spawnEnemy('phil', -26, -14, 0); spawnEnemy('phil', 26, -12, 0.8); spawnEnemy('archer', 0, -27, 1.4); SFX.horn(); toast('<b>The king’s guard rushes to his side!</b> Your servants meet them.', 2600); } else { spawnEnemy('phil', -34, -6, 0); spawnEnemy('phil', 34, -4, 0.8); SFX.horn(); toast('<b>The Philistines rush to aid their champion!</b>', 2600); } LOG('boss_summon'); }

  // ── Phase 2: Trigger at 35% HP (Level 1 Goliath only) ───
  if (LEVEL === 1 && b.alive && !b.phase2 && b.hp < b.maxHp * 0.35 && b.state !== 'intro') {
    b.phase2 = true; b.stoneCaught = false; b.stoneHolding = false; b.berserking = true;
    if (b.rageLight) b.rageLight.intensity = 2.8;
    // Only standard materials have an emissive uniform; adding .emissive to a
    // MeshBasicMaterial (marker/shadow/gear) makes three's refreshMaterialUniforms
    // read uniforms.emissive.value of undefined and throw every frame.
    b.obj.traverse(c => { if (c.material && c.material.isMeshStandardMaterial) { c.material.emissive = new THREE.Color(0.4, 0.0, 0.0); c.material.emissiveIntensity = 0.6; } });
    b.chargeCd = Math.min(b.chargeCd, 1.0); b.atkCd = Math.min(b.atkCd, 0.5); b.winK = 0.65;
    shake(1.4); bloomPulse(2.2, 1.2); godRayPulse && godRayPulse(0.3);
    if (gradePass && gradePass.uniforms.uChroma) gradePass.uniforms.uChroma.value = 1.2;
    SFX.roar && SFX.roar(); SFX.shatter && SFX.shatter();
    flashAt(b.pos.clone().setY(b.pos.y + 2), 6.0, 0.6, 0xff2200);
    after(500, () => { toast('"Thou art but a youth! Come to me, and I will give thy flesh unto the fowls of the air AND the beasts of the field!"<br><i>Goliath PHASE 2 — ENRAGED</i>', 4500); promptKey('prompt.enragedDodgeThrows',{name:'GOLIATH'},'GOLIATH IS ENRAGED — DODGE HIS THROW!'); });
    LOG('boss_phase2_start');
  }

  // ── Phase 2: Rage aura + stone throw countdown ───────────
  if (LEVEL === 1 && b.phase2 && b.alive) {
    if (b.rageLight) b.rageLight.intensity = 2.0 + Math.sin(now() * 8) * 1.2;
    if (b.stoneHolding && b.stoneThrowCd > 0) {
      b.stoneThrowCd -= dt;
      if (b.stoneThrowCd <= 0) {
        b.stoneHolding = false;
        const throwPos = b.pos.clone().setY(b.pos.y + 2.2);
        const throwDir = P.pos.clone().setY(P.pos.y + 1.1).sub(throwPos).normalize();
        const st = stones && stones.find(s => s.life <= 0);
        if (!st) { b.stoneHolding = true; b.stoneThrowCd = 0.5; } // §70 pool busy: retry shortly; no false HURLED, retry not overwritten
        else {
          st.hostile = true; st.m.position.copy(throwPos); st.netSeq = st.netProjectileId = st.netOwnerId = null; st.m.lookAt(throwPos.clone().add(throwDir)); st.v.copy(throwDir).multiplyScalar(28); st.life = 2.0; st.dmg = 45; st.m.visible = true;
          SFX.sling && SFX.sling(); SFX.roar && SFX.roar();
          flashAt(throwPos, 2.5, 0.3, 0xff6600);
          dmgText(throwPos.clone().setY(throwPos.y + 0.5), 'HURLED!', 'crit');
          promptKey('prompt.dodgeNow',{},'INCOMING — DODGE!',true);soundCaption('caption.incomingAttack');
          LOG('boss_stone_throw');
        }
      }
    }
  }

  if (b.state === 'dead' && b.faceDown && LEVEL !== 3) { const k = Math.min(1, b.st / 1.05); b.root.rotation.x = (k * k) * (Math.PI / 2 - 0.08); if (k >= 1 && !b.landed) { b.landed = true; SFX.slam(); shake(0.9); for (let i = 0; i < 6; i++) puff(b.pos.clone().add(new THREE.Vector3(Math.sin(b.yaw) * (1.5 + i * 0.6), 0.3, Math.cos(b.yaw) * (1.5 + i * 0.6))), 2.5, 1.6); } }
  ground(b); b.update(dt);
  const open = b.alive && bossWindow(b); b.marker.visible = open; if (open) { b.headPos(b.marker.position); b.marker.material.opacity = 0.55 + 0.45 * Math.sin(now() * 10); }
}

// ------------------------------------------------------------------ angel rescue
function syncAngelIcon(){const el=$('angel-ico');if(!el)return;el.classList.toggle('used',!!G.angelUsed);el.setAttribute('aria-label',G.angelUsed?tx('hud.angelUsed','Angel rescue used'):tx('hud.angelReady','Angel rescue ready'));}
function startAngel() {
  G.angelUsed = true; syncAngelIcon(); LOG('angel');
  const a = ANGEL; a.obj.visible = true; G.angelOff = new THREE.Vector3(Math.cos(CAM.yaw) * 1.3 + Math.sin(CAM.yaw) * 1.2, 0, -Math.sin(CAM.yaw) * 1.3 + Math.cos(CAM.yaw) * 1.2); a.pos.set(P.pos.x + G.angelOff.x, P.pos.y + 5, P.pos.z + G.angelOff.z); a.yaw = P.yaw + Math.PI; a.play('Spell_Simple_Shoot', { loop: true, ts: 0.4 });
  G.angel = { t: 0, healed: false }; SFX.angel(); soundCaption('caption.angelRescue'); announceSr('announce.angelRescue',{},true); FX.pillar.visible = true; FX.pillar.position.set(P.pos.x, P.pos.y - 1, P.pos.z);
  toast(LEVEL === 3 ? '“…Fear not, Abram: I am thy shield, and thy exceeding great reward.”<i>GENESIS 15:1 (KJV) · ANGEL RESCUE</i>' : LEVEL === 2 ? '“But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles…”<i>ISAIAH 40:31 (KJV) · ANGEL RESCUE</i>' : '“For he shall give his angels charge over thee, to keep thee in all thy ways.”<i>PSALM 91:11 (KJV) · ANGEL RESCUE</i>', 4200);
  G.slow = 0.45; G.slowT = 1.2;
}
function updateAngel(dt) {
  const A = G.angel; if (!A) return; A.t += dt; const a = ANGEL;
  const ty = P.pos.y + 0.9; a.pos.x += (P.pos.x + G.angelOff.x - a.pos.x) * dt * 3; a.pos.z += (P.pos.z + G.angelOff.z - a.pos.z) * dt * 3;
  if (A.t < 3) a.pos.y += (ty - a.pos.y) * Math.min(1, dt * 5); else a.pos.y += dt * 6;
  a.yaw = turnTo(a.yaw, Math.atan2(P.pos.x - a.pos.x, P.pos.z - a.pos.z), dt * 4);
  FX.pillar.material.opacity = Math.max(0, Math.min(0.35, A.t * 0.4, (4.2 - A.t) * 0.3)); FX.pillar.position.set(P.pos.x, P.pos.y - 1, P.pos.z);
  a.mat.userData.u.uGlow.value = 0.8 + Math.sin(A.t * 6) * 0.15;
  if (!A.healed && A.t > 1.1) {
    A.healed = true; const st = STATS(); const gain = st.maxHp - P.hp; P.hp = st.maxHp; dmgText(P.pos.clone().setY(P.pos.y + 2.3), '+' + Math.round(gain), 'heal'); flashAt(P.pos.clone().setY(P.pos.y + 1.2), 6, 0.6, 0xfff0c0); SFX.win();
    for (const e of G.enemies) if (e.alive && !e.growthBoss) { const dir = e.pos.clone().sub(P.pos).setY(0).normalize(); e.vel.addScaledVector(dir, 12); e.state = 'hit'; e.st = 0; e.stun = 2.2; e.play('Hit_Chest', { loop: false, restart: true }); releaseAttackToken(e); }
    { let dazed=false; for (const b of [G.boss, ...(G.extraBosses || [])]) if (b && b.alive && b.state !== 'intro') { b.vel.addScaledVector(b.pos.clone().sub(P.pos).setY(0).normalize(), 6); b.state = 'dazed'; b.st = 0; b.play('Hit_Head', { loop: false, ts: 0.5, restart: true }); dazed=true; } if(dazed){ if(LEVEL===3)promptKey('prompt.stumblesStrikeHim',{},'HE STUMBLES — STRIKE HIM!',true);else promptKey('prompt.slingForehead',{},'HE STUMBLES — SLING HIS FOREHEAD!',true); } } /* §78 Zalmunna (extra boss) dazes too, not only Zebah */
    if (P.state === 'hit' || P.state === 'dead') P.state = 'idle';
    for (const a of ALLIES) if (a.down) a.st = 99;
    if (ESC && G.stage === 'escape') for (const h of ESC.hunters) if (h.pos.distanceTo(P.pos) < 16) { h.state = 'stun'; h.st = 0; h.stun = 3.2; h.vel.addScaledVector(h.pos.clone().sub(P.pos).setY(0).normalize(), 9); h.play('Hit_Head', { loop: false, restart: true }); }
  }
  a.update(dt);
  if (A.t > 4.4) { a.obj.visible = false; FX.pillar.visible = false; G.angel = null; }
}

// ------------------------------------------------------------------ UI: cards, upgrades, flow

// ------------------------------------------------------------------ phase 2: the narrator. A story card plays audio/narration/<id>.mp3 when that file is listed in
// audio/narration/manifest.json and Settings › Narrator is on. No voices ship yet: Michael records his own from narrator_script.txt.
// RE-ENABLE when recordings land: flip this flag; toggle/manifest/playback return, stored preference preserved.
const NARRATOR_RECORDINGS_AVAILABLE = false;
const NARR = { files: new Set(), el: null, cur: '', last: '', manifestLoaded: false };
function ensureNarrationManifest() { if (!NARRATOR_RECORDINGS_AVAILABLE || NARR.manifestLoaded || !SETTINGS.narr) return; NARR.manifestLoaded = true; fetch('audio/narration/manifest.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : { files: [] }).then(j => { (j.files || []).forEach(f => NARR.files.add(String(f).replace(/\.mp3$/, ''))); }).catch(() => { }); }
// stripTags/narrId: js/core/text.js

// Recorded narration ducks whichever music path is live (recorded score
// first, generated score otherwise); narrStop() restores it. This helper
// must stay defined while narrPlay/narrStop call it — removing it with the
// synthetic-voice code softlocked every story card (Phase 10 audit).
function duckMusic(on) {
  if (!AU.ctx) return;
  if (TRACK.g && TRACK.g.gain) {
    if (on && !TRACK.duck) {
      TRACK.duck = TRACK.g.gain.value || 1;
      TRACK.g.gain.setTargetAtTime(TRACK.duck * 0.25, AU.ctx.currentTime, 0.2);
    } else if (!on && TRACK.duck) {
      TRACK.g.gain.setTargetAtTime(TRACK.duck, AU.ctx.currentTime, 0.4);
      TRACK.duck = 0;
    }
  } else if (MUSIC.bus && MUSIC.bus.gain) {
    if (on && !MUSIC.duck) {
      MUSIC.duck = MUSIC.bus.gain.value || 0.58;
      MUSIC.bus.gain.setTargetAtTime(MUSIC.duck * 0.25, AU.ctx.currentTime, 0.2);
    } else if (!on && MUSIC.duck) {
      MUSIC.bus.gain.setTargetAtTime(MUSIC.duck, AU.ctx.currentTime, 0.4);
      MUSIC.duck = 0;
    }
  }
}

function narrStop() {
  if (NARR.el) {
    try { NARR.el.pause(); } catch(e){}
    NARR.el = null;
  }
  NARR.cur = '';
  duckMusic(false);
}

function narrPlay(who, text, verse) {
  const id = narrId(who, text, verse);
  NARR.last = id;
  if (!NARRATOR_RECORDINGS_AVAILABLE || !SETTINGS.narr || BOT) return;
  ensureNarrationManifest();
  if (NARR.files.has(id)) {
    narrStop();
    const a = new Audio('audio/narration/' + id + '.mp3');
    a.volume = Math.min(1, 0.4 + SETTINGS.sfx * 0.6);
    NARR.el = a; NARR.cur = id;
    duckMusic(true);
    a.onended = () => { if (NARR.el === a) narrStop(); };
    a.play().catch(() => {});
  }
  // No synthetic-voice fallback: credits promise recorded narration only.
  // Cards without a recording are silent until Michael records them.
}
let _cardRender=null;
function card({ who, text = '', verse = '', ref = '', tips = '', btn = 'CONTINUE', btn2 = '' }) {
  const flow = G.flowId || 0;
  return new Promise((res) => {
    $('card-who').textContent = who; $('card-text').innerHTML = text; $('card-verse').innerHTML = verse; $('card-tips').innerHTML = tips;
    $('card-verse').style.display = verse ? '' : 'none'; $('card-ref').style.display = ref ? '' : 'none';
    const render=()=>{$('card-ref').textContent = ref ? tx('story.verseRef',ref,{ref}) : ''; $('card-btn').textContent = btn==='CONTINUE' ? tx('menu.continue','CONTINUE') : btn==='BACK' ? tx('level.back','BACK') : btn; const b2=$('card-btn2'); if(b2&&btn2)b2.textContent = btn2==='SKIP' ? tx('menu.skip','SKIP') : btn2;}; _cardRender=render; render(); show('card'); const b2 = $('card-btn2'); b2.style.display = btn2 ? '' : 'none'; if(!btn2)b2.textContent='';
    const story = !/^(COMING SOON|LEVEL |ÌPELE )/.test(who); if (story) narrPlay(who, text, verse);
    const done = (v = true) => { if ((G.flowId || 0) !== flow) return; _cardRender=null; show('card', false); $('card-btn').onclick = null; b2.onclick = null; try { if (story) narrStop(); } finally { res(v); } };
    const openedAt=performance.now(); const tapThrough=e=>!!(e&&e.detail>0&&performance.now()-openedAt<300); /* §87 story cards share panel tap-through guard */
    $('card-btn').onclick = e => { if(tapThrough(e))return; audioInit(); done(true); }; b2.onclick = e => { if(!tapThrough(e))done(false); };
    if (BOT) after(900, done);
  });
}
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// COVENANTS — one is chosen before every level; persists for that entire run
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const COVENANTS = [
  {
    id: 'abraham', ic: '🔥', name: 'COVENANT OF ABRAHAM',
    verse: '"I will bless thee, and in multiplying I will multiply thy seed."',
    ref: 'Genesis 22:17 (KJV)',
    desc: 'Faith strikes true. Sling +50% dmg. Enemies below 20% HP sometimes flee in terror.',
    apply(S) { S.sling = Math.round(S.sling * 1.5); },
    onKill() { if (Math.random() < 0.25) { for (const e of G.enemies) if (e.alive && !e.isBoss && !e.growthBoss && e.hp / e.maxHp < 0.20 && e.state !== 'flee') { e.fleeing = true; e.routed = true; e.state = 'flee'; e.fleeX = e.pos.x; releaseAttackToken(e); } } },
  },
  {
    id: 'elijah', ic: '🌪️', name: 'MANTLE OF ELIJAH',
    verse: '"The LORD was not in the wind… the LORD was not in the fire… and after the fire a still small voice."',
    ref: '1 Kings 19:12 (KJV)',
    desc: 'Spirit fills 60% faster. All spirit abilities cost 15% less. Bloom ignites on spirit use.',
    apply(S) { S.spiritGain = (S.spiritGain || 1) * 1.6; },
    onSpirit() { bloomPulse(1.0, 0.4); godRayPulse(0.12); },
  },
  {
    id: 'samson', ic: '💪', name: 'SEVEN LOCKS OF SAMSON',
    verse: '"There hath not come a razor upon mine head; for I have been a Nazarite unto God."',
    ref: 'Judges 16:17 (KJV)',
    desc: 'Staff & jawbone +60% dmg. Near death (<25% HP): enter Rage — speed +40%, no flinch.',
    apply(S) { S.staff = Math.round(S.staff * 1.6); },
    onFrame(dt) {
      if (P && P.hp / STATS().maxHp < 0.25) { P._rage = true; }
      else if (P) { P._rage = false; }
    },
  },
  {
    id: 'joshua', ic: '📯', name: 'HORN OF JOSHUA',
    verse: `"And it shall come to pass, that when they make a long blast with the ram's horn… the wall of the city shall fall down flat."`,
    ref: 'Joshua 6:5 (KJV)',
    desc: 'The shofar echoes. +30 coins at run start. Each kill: 15% chance of a bonus coin drop.',
    apply(S) { /* bonus coins given on covenant pick */ },
    onKill(e, pos) { if (Math.random() < 0.15) { G.coins++; dmgText(pos.clone().add(new THREE.Vector3(0,1.5,0)), '+1', '#ffe090'); SFX.coin && SFX.coin(); } },
  },
  {
    id: 'shield', ic: '🛡️', name: 'SHIELD OF FAITH',
    verse: '"Above all, taking the shield of faith, wherewith ye shall be able to quench all the fiery darts of the wicked."',
    ref: 'Ephesians 6:16 (KJV)',
    desc: '+50 max HP. Parry window +40ms wider. Blocking reduces damage by an extra 30%.',
    apply(S) { S.maxHp = (S.maxHp || 100) + 50; S.parryWindow = (S.parryWindow || 240) + 40; },
  },
  {
    id: 'david', ic: '🪨', name: 'STONE FROM THE BROOK',
    verse: `"And he chose him five smooth stones out of the brook, and put them in a shepherd's bag."`,
    ref: '1 Samuel 17:40 (KJV)',
    desc: 'First sling shot of every wave always crits (3× dmg). Sling reload 25% faster.',
    apply(S) { S.slingCd = (S.slingCd || 1) * 0.75; },
    onWaveStart() { G._brookStoneReady = true; },
    onSling(dmg) { if (G._brookStoneReady) { G._brookStoneReady = false; return dmg * 3; } return dmg; },
  },
];

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// RELICS — collected from defeated bosses / end-of-level rewards
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const RELIC_DEFS = [
  {
    id: 'goliath_helm', ic: '⛑️', name: "GOLIATH'S HELMET",
    desc: 'Gain 25 HP at the start of each new wave.',
    ref: '1 Samuel 17:5 (KJV)',
    onWaveStart() { P.hp = Math.min(STATS().maxHp, P.hp + 25); dmgText(P.pos.clone().add(new THREE.Vector3(0,2.2,0)), '+25 HP', '#88ffaa'); },
  },
  {
    id: 'jawbone', ic: '🦴', name: 'JAWBONE OF LEHI',
    desc: 'Every 8th kill triggers a divine shockwave, stunning nearby enemies.',
    ref: 'Judges 15:16 (KJV)',
    onKill(e, pos) {
      G._jawKills = (G._jawKills || 0) + 1;
      if (G._jawKills % 8 === 0) { SFX.spirit && SFX.spirit(); dustRing(pos, 14, 6, 5); shake(0.6); bloomPulse(0.8, 0.4); for (const en of G.enemies) if (en.alive && !en.isBoss && !en.growthBoss && en.obj.visible && en.state !== 'spawn' && en.pos.distanceTo(pos) < 7) { en.stagger = 2.0; /* §70 relic shockwave never locks champions */ en.state = 'hit'; en.st = 0; en.stun = 2.0; releaseAttackToken(en); } }
    },
  },
  {
    id: 'fire_chariot', ic: '🔥', name: "ELIJAH'S CHARIOT",
    desc: 'Every 30s, divine fire rains on 3 random enemies.',
    ref: '2 Kings 2:11 (KJV)',
    onFrame(dt) {
      G._chariotT = (G._chariotT || 0) + dt;
      if (G._chariotT >= 30) { G._chariotT = 0; let n = 0; const targets = G.enemies.filter(e => e.alive && e.obj.visible && e.state !== 'spawn'); for (let i = targets.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [targets[i], targets[j]] = [targets[j], targets[i]]; } for (const e of targets) { if (e.alive && n < 3) { flashAt(e.pos.clone().setY(e.pos.y+1), 1.5, 0.3, 0xff6020); const dir = e.pos.clone().sub(P.pos).setY(0); if (dir.lengthSq() < 0.01) dir.set(0, 0, -1); hurtEnemy(e, 40, dir.normalize(), 'spirit', true); n++; } } if (n) { toast('"The LORD sent thunder and rain that day." · 1 Sam 12:18', 2500); bloomPulse(1.2, 0.5); } }
    },
  },
  {
    id: 'armor_light', ic: '✨', name: 'ARMOUR OF LIGHT',
    desc: 'Each perfect parry restores 8 HP.',
    ref: 'Romans 13:12 (KJV)',
    onParry() { P.hp = Math.min(STATS().maxHp, P.hp + 8); dmgText(P.pos.clone().add(new THREE.Vector3(0,2,0)), '+8 HP', '#a0e8ff'); },
  },
  {
    id: 'samuels_oil', ic: '🫙', name: "SAMUEL'S OIL",
    desc: 'Coins drop 40% more. Spirit fills 25% faster.',
    ref: '1 Samuel 16:13 (KJV)',
    apply(S) { S.spiritGain = (S.spiritGain || 1) * 1.25; },
  },
  {
    id: 'angels_bread', ic: '🍞', name: "ANGEL'S BREAD",
    desc: 'Heal 15 HP on every enemy kill.',
    ref: '1 Kings 19:5 (KJV)',
    onKill() { P.hp = Math.min(STATS().maxHp, P.hp + 15); },
  },
  {
    id: 'ephod', ic: '📿', name: 'THE GOLDEN EPHOD',
    desc: 'Staff hits deal bonus holy damage (×1.3) to captains and champions.',
    ref: 'Exodus 28:6 (KJV)',
    apply(S) { S._ephod = true; },
  },
  {
    id: 'ten_strings', ic: '🪗', name: 'THE TEN-STRINGED HARP',
    desc: 'Your songs calm the enemy. Enemies stagger 20% longer.',
    ref: 'Psalm 33:2 (KJV)',
    apply(S) { S._harp = true; },
  },
];

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Run-scoped state
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// G.covenant = active covenant id (or null)
// G.relics   = array of active relic ids

// Helper — get relic def objects currently active
function activeRelics() { return (G.relics || []).map(id => RELIC_DEFS.find(r => r.id === id)).filter(Boolean); }
function activeCovenant() { return COVENANTS.find(c => c.id === G.covenant) || null; }

// Apply covenant + relic passive modifiers to a STATS() result object
function applyCovenantStats(S) {
  if (LEVEL !== 2 && !dagonSamson() && G.up && G.up.spirit) S.spiritGain = (S.spiritGain || 1) * (1 + 0.25 * G.up.spirit);
  const cv = activeCovenant(); if (cv && cv.apply) cv.apply(S);
  for (const r of activeRelics()) if (r.apply) r.apply(S);
  const bm=G.isEndless?G.blessingMods:null; if(bm){S.maxHp+=bm.maxHp||0;S.staff*=bm.dmg||1;if(S.sling)S.sling*=bm.dmg||1;S.spiritGain*=bm.spirit||1;S.slingCd*=bm.cd||1;S.parryWindow=(S.parryWindow||240)+(bm.parry||0);}
}

// Per-frame passive tick for covenant + relics
function tickPassives(dt) {
  const cv = activeCovenant(); if (cv && cv.onFrame) cv.onFrame(dt);
  for (const r of activeRelics()) if (r.onFrame) r.onFrame(dt);
  // Samson rage visual
  if (P && P._rage) { if (!P._rageFx) { P._rageFx = true; toast(tx('toast.samsonRage','SAMSON RAGE — NEAR DEATH FURY!'), 2200); bloomPulse(0.9, 0.8); } } else { P._rageFx = false; }
}

// Covenant/relic hooks called from game events
function cvOnKill(e) { const pos = e.pos.clone(); const cv = activeCovenant(); if (cv && cv.onKill) cv.onKill(e, pos); for (const r of activeRelics()) if (r.onKill) r.onKill(e, pos); }
function cvOnSpirit() { const cv = activeCovenant(); if (cv && cv.onSpirit) cv.onSpirit(); }
function cvOnParry() { for (const r of activeRelics()) if (r.onParry) r.onParry(); }
function cvOnSling(dmg) { const cv = activeCovenant(); return cv && cv.onSling ? cv.onSling(dmg) : dmg; }
function covenantOnSegmentStart() { const cv = activeCovenant(); if (cv && cv.onWaveStart) cv.onWaveStart(); } // §73 flow chapters arm Brook without a Helm heal
function cvOnWaveStart() { covenantOnSegmentStart(); relicOnWaveStart(); }
const hostStillFighting = () => G.enemies.some(e => e.alive && !e.routed); // §73 routed host is broken; Hobah chase is the deliberate exception
function relicOnWaveStart(){for(const r of activeRelics())if(r.onWaveStart)r.onWaveStart();}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// COVENANT SELECTION PANEL
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
let _panelOpenedAt=0; const panelTapThrough=e=>!!(e&&e.detail>0&&performance.now()-_panelOpenedAt<300); /* §85 double-tap must not tap through panel-to-panel (keyboard/pad/BOT detail=0 exempt) */
function covenantPanel(opts={}) { const grantRunCoins=opts.grantRunCoins!==false; const shrine=!!opts.shrine;
  const flow = G.flowId || 0;
  return new Promise(res => {
    // Pick 3 unique covenants at random (or fewer if already has one — show upgrade/swap)
    const useful = c => { if(dagonSamson()&&['abraham','david'].includes(c.id))return false; /* §78 sling covenants are dead picks for jawbone Samson */ if(c.id==='joshua'&&!shrine&&(LEVEL>=7||(G.isEndless&&G.nonCombat)))return false; return !G.nonCombat || ['elijah','shield','joshua'].includes(c.id); }; // §72 Horn coins have no upgrade panel in growth chapters or Daniel (shrine vow keeps its warning); §70 Lions' Den likewise
    const pool = COVENANTS.filter(c => c.id !== G.covenant && useful(c));
    const picks = pool.sort(() => Math.random() - 0.5).slice(0, 3);
    if (G.covenant && useful(COVENANTS.find(c => c.id === G.covenant))) picks.unshift(COVENANTS.find(c => c.id === G.covenant)); // keep current as first option

    const el = $('covenant-screen');
    _panelOpenedAt = performance.now();
    const cards = $('covenant-cards');
    cards.innerHTML = '';
    const entries=[];
    picks.forEach(cv => {
      const btn = document.createElement('button');
      btn.className = 'cvc' + (cv.id === G.covenant ? ' cvc-active' : '');
      btn.dataset.covenant=cv.id;
      btn.innerHTML = `<div class="cvc-ic">${cv.ic}</div>
        <div class="cvc-nm">${cv.name}</div>
        <div class="cvc-verse">${cv.verse}<span>${cv.ref}</span></div>
        <div class="cvc-ds"></div>
        ${cv.id === G.covenant ? '<div class="cvc-keep"></div>' : ''}`;
      entries.push({cv,ds:btn.querySelector('.cvc-ds'),keep:btn.querySelector('.cvc-keep')});
      btn.onclick = (e) => {
        if ((G.flowId || 0) !== flow) return;
        if (panelTapThrough(e)) return; /* §84/§85 entry/panel double-tap must not tap through into a covenant pick */
        const _oldMax=STATS().maxHp; G.covenant = cv.id; { const _newMax=STATS().maxHp; if(typeof P!=='undefined'&&P&&Number.isFinite(P.hp))P.hp=Math.min(_newMax,P.hp+Math.max(0,_newMax-_oldMax)); } // §72 panel Shield heals its +50 like the shrine route starts full; swapping away clamps
        if(shrine){G.shrineCovenant=cv.id;if(['abraham','samson','david','joshua'].includes(cv.id))toastText(tx('covenant.shrineWarn','This vow blesses the next run only where that hero can use it — a hero who cannot strike may gain nothing from it.'),4200);} unlockFeat('covenant_vow'); // §68 shrine dead-pick warning
        if (cv.id === 'joshua' && grantRunCoins && !G._joshuaCoins) { G.coins += 30; G._joshuaBonus = (G._joshuaBonus || 0) + 30; G._joshuaCoins = true; } // run-start only; unspent bonus is never banked
        _covenantRender=null; show('covenant-screen', false);
        updateRelicHUD();
        res();
      };
      cards.appendChild(btn);
    });
    const render=()=>{for(const {cv,ds,keep} of entries){if(ds)ds.textContent=tx('covenant.'+cv.id+'.desc',cv.desc);if(keep)keep.textContent=tx('covenant.keep','KEEP (CURRENT)');}};
    _covenantRender=render;render(); // §66 open panel relocalises in place, picks/focus preserved
    show('covenant-screen');
    if (BOT) after(800, () => picks[0] && picks[0].ic && $('covenant-cards').firstChild && $('covenant-cards').firstChild.click());
  });
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// RELIC REWARD PANEL (after boss / final wave)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function relicPanel() {
  const flow = G.flowId || 0;
  return new Promise(res => {
    const owned = G.relics || [];
    const pool = RELIC_DEFS.filter(r => !owned.includes(r.id) && (!G.nonCombat || ['goliath_helm','armor_light','samuels_oil'].includes(r.id)));
    if (pool.length === 0) { res(); return; }  // all relics collected
    const picks = pool.sort(() => Math.random() - 0.5).slice(0, Math.min(2, pool.length));

    const el = $('relic-screen');
    const cards = $('relic-cards');
    cards.innerHTML = '';
    const entries=[];
    picks.forEach(r => {
      const btn = document.createElement('button');
      btn.className = 'rlc';
      btn.dataset.relic=r.id;
      btn.innerHTML = `<div class="rlc-ic">${r.ic}</div>
        <div class="rlc-nm">${r.name}</div>
        <div class="rlc-ref">${r.ref}</div>
        <div class="rlc-ds"></div>`;
      entries.push({r,ds:btn.querySelector('.rlc-ds')});
      btn.onclick = (e) => {
        if ((G.flowId || 0) !== flow || panelTapThrough(e)) return;
        G.relics.push(r.id); unlockFeat('relic_keeper');
        _relicRender=null; show('relic-screen', false);
        toastText(tx('relic.acquired',`Relic acquired: ${r.ic} ${r.name}`,{icon:r.ic,name:r.name}), 2800);
        bloomPulse(1.3, 0.8); godRayPulse(0.18);
        updateRelicHUD();
        res();
      };
      cards.appendChild(btn);
    });
    const render=()=>{for(const {r,ds} of entries)if(ds)ds.textContent=tx('relic.'+r.id+'.desc',r.desc);};
    _relicRender=render;render(); // §66 open panel relocalises in place
    // Skip button
    $('relic-skip').onclick = (e) => { if ((G.flowId || 0) !== flow || panelTapThrough(e)) return; _relicRender=null; show('relic-screen', false); res(); };
    _panelOpenedAt=performance.now(); show('relic-screen');
    if (BOT) after(900, () => $('relic-cards').firstChild && $('relic-cards').firstChild.click());
  });
}

// Update the HUD relic icon strip
function updateRelicHUD() {
  const bar = $('relic-hud'); if (!bar) return;
  bar.innerHTML = '';
  const cv = activeCovenant();
  if (cv) { const s = document.createElement('span'); s.className='rh-cov'; s.title=cv.name; s.textContent=cv.ic; bar.appendChild(s); }
  for (const r of activeRelics()) { const s = document.createElement('span'); s.className='rh-relic'; s.title=r.name; s.textContent=r.ic; bar.appendChild(s); }
}

let UPG = UPG1;
function saveProgress() { SAVE.coins = Math.max(0, G.coins - (G._joshuaBonus || 0)); SAVE.armour = G.armour; SAVE.up = Object.assign(UP0(), G.up); writeSave(); }
function expireJoshuaBonus() { if (G._joshuaBonus > 0) G.coins = Math.max(0, G.coins - G._joshuaBonus); G._joshuaBonus = 0; }
let _economyCheckpoint=null; // §65 segment snapshot; retry/abandon roll back inside-segment gains
function snapshotEconomy(key,force=false){if(G.isEndless)return;if(!force&&_economyCheckpoint&&_economyCheckpoint.key===key)return;_economyCheckpoint=economyCheckpoint(G,SAVE,key);}
function restoreEconomy(){if(!_economyCheckpoint||G.isEndless)return false;Object.assign(G,restoreEconomyCheckpoint(_economyCheckpoint,SAVE));updateRelicHUD();updateHeroArmorVisuals();return true;}
function clearEconomyCheckpoint(){_economyCheckpoint=null;}
function abandonEconomy(){if(G.isEndless||!restoreEconomy()){G.coins=SAVE.coins;G.armour=SAVE.armour;G.up=Object.assign(UP0(),SAVE.up);G._joshuaBonus=0;G._joshuaCoins=false;G.covenant=null;G.relics=[];}clearEconomyCheckpoint();}
// Covenant/relic stat modifier — called after STATS() computes base values
const _statsBase = STATS;
STATS = function() { const S = _statsBase(); if (typeof applyCovenantStats === 'function') applyCovenantStats(S); return S; };
function canBuy(u) { return (u.cost.coin || 0) <= G.coins && (u.cost.armour || 0) <= G.armour && G.up[u.k] < (u.max || 3); }

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// VISIBLE HERO ARMOR PROGRESSION (Pillar 4)
// Attaches 3D bronze gear to skeleton bones as player purchases upgrades
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function updateHeroArmorVisuals() {
  if (!P || !P.obj) return;
  const root = P.obj;
  if (P._armorMeshes) {
    for (const m of P._armorMeshes) {
      if (m.parent) m.parent.remove(m);
      if (m.geometry) m.geometry.dispose();
    }
  }
  P._armorMeshes = [];
  const lvl = (G.up && G.up.bronze) || 0;
  if (lvl <= 0) return;
  const bronze = (MAT && MAT.bronze) || smat(0xc08a45, 0.35, 0.9);

  // Level 1: Bronze bracers on forearms
  if (lvl >= 1) {
    const bL = attach(root, 'DEF-forearmL', new THREE.CylinderGeometry(0.044, 0.042, 0.1, 10, 1, true).rotateZ(Math.PI / 2).translate(0.6, 1.45, -0.02), bronze, new THREE.Vector3());
    const bR = attach(root, 'DEF-forearmR', new THREE.CylinderGeometry(0.044, 0.042, 0.1, 10, 1, true).rotateZ(Math.PI / 2).translate(-0.6, 1.45, -0.02), bronze, new THREE.Vector3());
    P._armorMeshes.push(bL, bR);
  }

  // Level 2: Bronze cuirass / breastplate
  if (lvl >= 2) {
    const cp = attach(root, 'DEF-spine003', merged([
      new THREE.CylinderGeometry(0.178, 0.17, 0.28, 16, 1, true, -1.15, 2.3).scale(1, 1, 0.92).translate(0, 1.29, -0.004),
      ell(0.04, 1, 1, 0.4, 0, 1.3, 0.155)
    ]), bronze, new THREE.Vector3(), { shadow: true });
    P._armorMeshes.push(cp);
  }

  // Level 3: Bronze helmet with crest
  if (lvl >= 3) {
    const helmGeo = merged([
      new THREE.CylinderGeometry(0.126, 0.122, 0.05, 18, 1, true).translate(0, 1.74, 0),
      new THREE.SphereGeometry(0.125, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1.02, 1.05, 1.1).translate(0, 1.73, -0.015),
      new THREE.BoxGeometry(0.025, 0.08, 0.22).translate(0, 1.86, -0.02)
    ]);
    const helm = attach(root, 'DEF-head', helmGeo, bronze, new THREE.Vector3(), { shadow: true });
    P._armorMeshes.push(helm);
  }
}

function buy(u) { if (!P || P.state==='dead' || !canBuy(u)) return false; G.coins -= u.cost.coin || 0; G._joshuaBonus = Math.max(0, (G._joshuaBonus || 0) - (u.cost.coin || 0)); G.armour -= u.cost.armour || 0; G.up[u.k]++; if (u.k === 'bronze') { P.hp = STATS().maxHp; updateHeroArmorVisuals(); } if (u.k === 'men') for (const a of ALLIES) { const r = a.hp / a.maxHp; a.maxHp = STATS().allyHp; a.hp = a.maxHp * Math.max(r, 0.6); } SFX.buy(); LOG('upgrade', { k: u.k, lvl: G.up[u.k] }); return true; }
function upgradePanel(nextLabel) {
  const flow = G.flowId || 0;
  return new Promise((res) => {
    const box = $('upcards');
    const choices = G.nonCombat ? UPG.filter(u => !['staff','sling','sword','bow','jaw','men'].includes(u.k)) : UPG;
    const render = () => {
      const ae=document.activeElement;
      const focusIdx=ae&&box.contains(ae)?[...box.children].indexOf(ae):-1;
      const focusGo=ae===$('up-go');
      $('u-coins').textContent = G.coins; $('u-armour').textContent = G.armour; box.innerHTML = '';
      for (const u of choices) {
        const maxed = G.up[u.k] >= (u.max || 3), affordable = canBuy(u);
        const c = document.createElement('button'); c.className = 'upc' + (affordable ? '' : ' cant');
        const cost = u.cost.coin ? `<span class="coin"></span>${u.cost.coin}` : `<span class="armour"></span>${u.cost.armour}`;
        const costText = maxed ? tx('upgrade.max','MAX') : u.cost.coin ? tx('upgrade.costCoins',`${u.cost.coin} coins`,{cost:u.cost.coin}) : tx('upgrade.costArmour',`${u.cost.armour} armour`,{cost:u.cost.armour});
        const reason = maxed ? tx('upgrade.alreadyMax','Already at maximum level') : !affordable ? (u.cost.coin ? tx('upgrade.notEnoughCoins','Not enough coins') : tx('upgrade.notEnoughArmour','Not enough armour')) : '';
        c.setAttribute('aria-disabled', String(!affordable));
        c.setAttribute('aria-label', `${u.nm}. ${tx(u.dsKey,u.ds)}. ${tx('upgrade.level',`Level ${G.up[u.k]} / ${u.max || 3}`,{level:G.up[u.k],max:u.max || 3})}. ${costText}${reason ? '. ' + reason : ''}`);
        c.innerHTML = `<div class="ic">${u.ic}</div><div class="nm">${u.nm}</div><div class="ds">${tx(u.dsKey,u.ds)}</div><div class="lv">${tx('upgrade.level',`Level ${G.up[u.k]} / ${u.max || 3}`,{level:G.up[u.k],max:u.max || 3})}</div><div class="cost">${maxed ? tx('upgrade.max','MAX') : cost}</div>`;
        c.onclick = (e) => { if ((G.flowId || 0) !== flow || panelTapThrough(e)) return; if (buy(u)) { const idx = choices.indexOf(u); render(); const card = box.children[idx]; card.classList.add('bought'); card.focus({ preventScroll: true }); } else if (reason) { toastText(reason, 2200); announceSrText(reason, true); } };
        box.appendChild(c);
      }
      $('up-go').textContent = typeof nextLabel==='object'&&nextLabel?tx(nextLabel.key,nextLabel.fallback,nextLabel.params):nextLabel;
      if(focusGo)$('up-go').focus({preventScroll:true});
      else if(focusIdx>=0&&box.children[focusIdx])box.children[focusIdx].focus({preventScroll:true});
    };
    _upgradeRender=render; // §66 cross-tab economy + language refresh, focus preserved
    render(); _panelOpenedAt=performance.now(); show('upgrade'); const prevPhase = G.phase; G.phase = 'upgrade';
    const go = (e) => { if ((G.flowId || 0) !== flow || panelTapThrough(e)) return; _upgradeRender=null; show('upgrade', false); $('up-go').onclick = null; if (G.phase === 'upgrade') G.phase = prevPhase === 'upgrade' ? 'play' : prevPhase; saveProgress(); res(); };
    $('up-go').onclick = go;
    if (BOT) { let n = 0; const tick = () => { const u = choices.find(canBuy); if (u && n++ < 6) { buy(u); render(); after(250, tick); } else after(500, go); }; after(400, tick); }
  });
}
// Level 6, sequence 1: the eight hundred (each soldier is weaker: STORY_L6.horde.hp)
const curWaves = () => wavesForRun(LEVEL); // runs 7-12 are flow-driven, never David waves
function startWave(i) { G._skirmishCount = 0; window._skirmishT = 0; cvOnWaveStart();
  G.wave = i + 1; G.phase = 'play'; const w = curWaves()[i]; const SQW = STORY[LEVEL] && STORY[LEVEL].waveSeq; if (SQW && SQW[i] !== G.seq) seqBanner(SQW[i]); $('wave').textContent = seqTag() + w.name; toast(`<b>${w.name}</b>`, 2200); SFX.horn(); soundCaption('caption.horn'); announceSr('announce.wave',{wave:G.wave}); if(G.wave===1)announceSr('announce.objective',{objective:tx('objective.defeatAll','Defeat all enemies')});
  if (w.captives && DAN) { spawnCaptives(); after(2300, () => toast('Lot and the people are bound at the stakes. <b>Stand by a captive</b> to cut his cords.', 3600)); }
  if (w.divided) { G.divided = true; after(2200, () => toast('“And he divided himself against them, he and his servants, by night, and smote them…”<i>GENESIS 14:15 (KJV)</i>', 4200)); }
  G.horde = !!w.horde; if (w.horde && LEVEL === 6) { if (i === 0 || L6.k0 == null) { L6.k0 = G.kills; L6.total = WAVES6.reduce((s, v) => s + v.list.length, 0); } if (i === 0) after(2300, () => toast(STORY_L6.horde.verse + `<i>${STORY_L6.horde.ref} (KJV)</i>`, 4600)); }
  G.waveSpawned = w.list.length;
  w.list.forEach(([k, x, z], j) => spawnEnemy(k, x, z, j * (w.horde ? 0.45 : 0.7)));
  LOG('wave_start', { wave: G.wave, count: w.list.length });
}
function waveCleared() {
  // G.waveSpawned (set by startWave / endless spawner) proves a wave was
  // actually spawned; do NOT require G.enemies.length > 0 here. Corpse
  // cleanup (updateL6/updateFinale filter e.gone) can empty the array while
  // spoils are still ageing (t <= 6), and a length check then softlocks
  // the level forever with every enemy dead (Mighty Men wave 2, reproduced
  // 2026-12-22: 28 kills, 0 enemies, spoils collected, no wave_clear).
  // §72 routed host is broken; visual rout need not delay the next wave.
  // §67 wait for undropped corpses, ageing spoils and freed captives.
  // (§75: a mid-expression // comment here swallowed the last two
  // conditions, so Level 3 captives could be left bound.)
  return (G.waveSpawned || 0) > 0 &&
    G.enemies.every(e => e.routed || (!e.alive && (e.state !== 'dead' || e.dropped || e.escaped || e.gone))) &&
    spoils.every(s => !s.live || s.t > 8) && // §79 magnet starts at 7s: aged spoils get a collect window before panels freeze them
    captivesLeft() === 0;
}
async function flow() {
  G.t0 = now(); G.phase = 'cine'; G.seq = 0;
  document.body.classList.add('cine');
  await introL1();   // the opening cinematic (STORY_L1.intro)
  MOSES.yaw = 1.25; G.cine = { pos: new THREE.Vector3(MOSES.pos.x + 2.9, MOSES.pos.y + 1.55, MOSES.pos.z + 0.7), look: MOSES.pos.clone().setY(MOSES.pos.y + 1.45).add(new THREE.Vector3(0, 0, -1.35)), snap: true };
  MOSES.play('Idle_Talking_Loop');
  await card(STORY_L1.counsel);
  MOSES.play('Idle_Loop'); MOSES.yaw = Math.PI * 0.92; G.cine = null; document.body.classList.remove('cine');
  seqBanner(1);
  G.relics = []; // §66 shrine covenant survives into the keep/swap panel
  await covenantPanel();
  cvOnWaveStart();
  await runWaves(0);
}
async function runWaves(from, pre = false) {
  const WV = curWaves();
  for (let i = from; i < WV.length; i++) {
    G.resumeWave = i; snapshotEconomy(`L${LEVEL}:wave${i}`); if (!(pre && i === from)) startWave(i);
    await until(() => waveCleared() || G.phase === 'lost' || P.state === 'dead'); /* §81 death window: ally/stone clear must not open upgrades past death */
    if (G.phase === 'lost' || P.state === 'dead') return;
    await sleep(900); if (G.phase === 'lost' || P.state === 'dead') return; clearDead();
    LOG('wave_clear', { wave: i + 1 });
    if (LEVEL === 2 && i === WV.length - 1) { toast('“…With the jawbone of an ass, heaps upon heaps, with the jaw of an ass have I slain a thousand men.”<i>JUDGES 15:16 (KJV)</i>', 4200); await sleep(3800); }
    if (LEVEL === 4 && i === WV.length - 1) { toast('“…he slew two lionlike men of Moab…”<i>2 SAMUEL 23:20 (KJV)</i>', 3600); await sleep(3200); }
    if (G.phase === 'lost' || P.state === 'dead') return; await upgradePanel(i < WV.length - 1 ? {key:'upgrade.nextWave',fallback:'NEXT WAVE'} : LEVEL === 6 ? 'ON TO PASDAMMIM' : LEVEL === 5 ? 'THE CHARIOTS OF IRON' : LEVEL === 4 ? 'GO DOWN INTO THE PIT' : LEVEL === 3 ? 'FACE THE KING OF ELAM' : LEVEL === 2 ? 'ON TO GAZA' : 'FACE GOLIATH');
  }
  if (G.phase === 'lost' || P.state === 'dead') return; if (G.relics.length < RELIC_DEFS.length) await relicPanel(); if (G.phase === 'lost' || P.state === 'dead') return;
  snapshotEconomy(`L${LEVEL}:finale`,true); // after relic choice retry will not repeat
  cvOnWaveStart(); // §73 finale is the next wave for relics and Brook (Helmet/Brook refresh once)
  if (LEVEL === 2) await finale(); else if (LEVEL === 3) await kingFight(); else if (LEVEL === 4) await pitFight(); else if (LEVEL === 5) await chariotSeq(); else if (LEVEL === 6) { G.horde = false; await barleySeq(); } else await bossFight();
}
async function bossFight(isRetry = false) { snapshotEconomy(`L${LEVEL}:boss`);
  G.resumeWave = 3;
  P.pos.set(0, 0, 8); ground(P); P.yaw = Math.PI;

  // On death retry: jump straight into combat without repeating dialogue cards
  if (isRetry || G.bossRetrying) {
    G.bossRetrying = false;
    G.phase = 'play';
    G.cine = null;
    document.body.classList.remove('cine');
    P.state = 'idle';
    const b = spawnGoliath();
    b.pos.set(0, 0, -14); ground(b);
    b.state = 'stalk'; b.st = 0;
    $('boss-wrap').classList.remove('hidden');
    $('wave').textContent = tx('story.sequence','SEQUENCE 2 OF 4',{n:2,total:4}) + ' · GOLIATH (CHECKPOINT)';
    SFX.shofar && SFX.shofar();
    toastText(tx('prompt.checkpoint','CHECKPOINT · GOLIATH OF GATH',{name:'GOLIATH OF GATH'}), 2500); soundCaption('caption.checkpoint'); announceSr('announce.checkpoint',{name:'Goliath of Gath'},true);
    return;
  }

  G.phase = 'cine'; G.seq = 2; $('wave').textContent = 'THE CHAMPION OF GATH'; document.body.classList.add('cine');
  P.state = 'cine';
  const b = spawnGoliath(); LOG('boss_start');
  G.cine = { follow: b, off: new THREE.Vector3(3.8, 2.2, 6.5), lookUp: 3.6 };
  SFX.roar();
  await until(() => b.pos.z >= -14);
  b.play('Idle_Talking_Loop');
  await card({ who: 'GOLIATH OF GATH', verse: '“I defy the armies of Israel this day; give me a man, that we may fight together.”', ref: '1 SAMUEL 17:10 (KJV)', btn: 'ANSWER HIM' });
  G.cine = { pos: new THREE.Vector3(P.pos.x + 1.8, P.pos.y + 1.7, P.pos.z - 2.6), look: P.pos.clone().setY(P.pos.y + 1.5), snap: true };
  P.yaw = 0; P.play('Idle_Talking_Loop');
  await card({ who: 'DAVID', verse: '“Thou comest to me with a sword, and with a spear, and with a shield: but I come to thee in the name of the LORD of hosts…”', ref: '1 SAMUEL 17:45 (KJV)', tips: '<b>Moses:</b> His armour turns the staff. <b>Dodge</b> his slam and his charge. When he stumbles, a glow marks his forehead: <b>sling it</b>.', btn: 'FIGHT' });
  G.cine = null; document.body.classList.remove('cine'); P.state = 'idle'; b.state = 'stalk'; b.st = 0;
  $('boss-wrap').classList.remove('hidden'); $('wave').textContent = tx('story.sequence','SEQUENCE 2 OF 4',{n:2,total:4}) + ' · GOLIATH'; G.phase = 'play'; seqBanner(2);
}
function clearDead() { for (const e of G.enemies) { e.alive = false; e.gone = true; if (!e._removed) { e.remove(); e._removed = true; } scene.remove(e.bar); } G.enemies = []; attackers = 0; if (typeof setLockedTarget === 'function') setLockedTarget(null); }
const WIN_TXT = {
  10: {
    h2: 'The fire of the LORD fell',
    verse: '“The LORD, he is the God; the LORD, he is the God.”<span>1 Kings 18:39 (KJV)</span>',
    bridge: 'The fire fell from heaven on Mount Carmel, and the drought of three years was broken in a great rain. Centuries later in Babylon, Daniel’s faith in the same God would shut the mouths of the hungry lions in the pit…'
  },
  1: {
    h2: 'Safe in the cave of Adullam',
    verse: '“I cried unto thee, O LORD: I said, Thou art my refuge and my portion in the land of the living.”<span>Psalm 142:5 (KJV) · A prayer of David when he was in the cave</span>',
    bridge: 'David escaped to the cave of Adullam, and every one in distress gathered unto him. Among them rose Benaiah son of Jehoiada, a valiant man of Kabzeel, who went down and slew a lion in a pit on a snowy day…'
  },
  4: {
    h2: 'Over David’s guard',
    verse: '“…and had the name among three mighty men.”<span>2 Samuel 23:22 (KJV)</span>',
    bridge: 'David set Benaiah over his guard. Beside him stood the three mighty men—Adino, Eleazar, and Shammah—who broke through the host of the Philistines to draw water from the well of Bethlehem…'
  },
  6: {
    h2: 'The LORD wrought a great victory',
    verse: '“But he stood in the midst of the ground, and defended it, and slew the Philistines: and the LORD wrought a great victory.”<span>2 Samuel 23:12 (KJV)</span>',
    bridge: 'The three mighty men struck down hundreds by their strength, but in the days of Midian, the LORD taught Israel that deliverance comes not by thousands, but by three hundred men with shattered jars and burning torches…'
  },
  8: {
    h2: 'The sword of the LORD and of Gideon',
    verse: '“And the three hundred blew the trumpets, and the LORD set every man’s sword against his fellow, even throughout all the host.”<span>Judges 7:22 (KJV)</span>',
    bridge: 'The torches of Moreh have burned out, but the land has not forgotten the trumpet. Before Gideon sifted his army, Deborah sat beneath the palm tree, summoning Barak against nine hundred chariots of iron…'
  },
  5: {
    h2: 'The land had rest forty years',
    verse: '“So let all thine enemies perish, O LORD: but let them that love him be as the sun when he goeth forth in his might. And the land had rest forty years.”<span>Judges 5:31 (KJV)</span>',
    bridge: 'The river Kishon swept away Sisera’s host, but forty years later, Israel did evil again. The Philistines ruled until the Nazarite of Zorah was strengthened to pull down the house of Dagon…'
  },
  2: {
    h2: 'Strengthened only this once',
    verse: '“And Samson called unto the LORD, and said, O Lord GOD, remember me, I pray thee, and strengthen me, I pray thee, only this once, O God…”<span>Judges 16:28 (KJV)</span>',
    bridge: 'Samson broke the pillars of Gaza in his death. But before the judges ruled, the captain of the LORD’s host stood before Joshua with drawn sword, and the double walls of Jericho fell flat before the Ark…'
  },
  7: {
    h2: 'The city was utterly destroyed',
    verse: '“So the people shouted when the priests blew with the trumpets…and the wall fell down flat…and they took the city.”<span>Joshua 6:20 (KJV)</span>',
    bridge: 'The walls fell before the Ark of God. Centuries earlier, Abram divided his trained servants by night to rescue his brother Lot, meeting Melchizedek king of Salem in the king’s dale…'
  },
  3: {
    h2: 'Thine enemies into thy hand',
    verse: '“And blessed be the most high God, which hath delivered thine enemies into thy hand.”<span>Genesis 14:20 (KJV)</span>',
    bridge: 'The same God who kept covenant with Abraham delivered Daniel centuries later in exile, when cast into the den of lions for praying toward Jerusalem…'
  },
  9: {
    h2: 'My God hath sent his angel',
    verse: '“My God hath sent his angel, and hath shut the lions’ mouths, that they have not hurt me.”<span>Daniel 6:22 (KJV)</span>',
    bridge: 'The angel shut the mouths of the lions in Babylon. In Jerusalem, King Hezekiah will spread the Assyrian threats before the LORD, and the angel of the LORD will smite the host in a single night…'
  },
  11: {
    h2: 'The angel of the LORD went forth',
    verse: '“And it came to pass that night, that the angel of the LORD went out, and smote in the camp of the Assyrians an hundred fourscore and five thousand…”<span>2 Kings 19:35 (KJV)</span>',
    bridge: 'The angel of the LORD delivered Jerusalem from the mighty host of Sennacherib. Yet in the depths of the sea, the reluctant prophet Jonah learns that God’s deliverance reaches even into the belly of hell…'
  },
  12: {
    h2: 'Salvation is of the LORD',
    verse: '“I cried by reason of mine affliction unto the LORD, and he heard me; out of the belly of hell cried I, and thou heardest my voice… Salvation is of the LORD.”<span>Jonah 2:2, 9 (KJV)</span>',
    bridge: 'Jonah was vomited upon the dry land, a living sign that the LORD delivers from the deepest pit. From the shepherd’s sling at Elah to the depths of the great sea, THE BATTLE IS THE LORD’S!'
  },
};
function renderWinSummary(){
  const w=_winSummary;if(!w)return;
  $('wstats').innerHTML = `<span>${tx('win.time','Time')} <b>${Math.floor(w.t / 60)}:${String(w.t % 60).padStart(2, '0')}</b></span><span>${w.level >= 3 ? tx('win.enemies','Enemies') : tx('win.philistines','Philistines')} <b>${w.kills}</b></span>${w.captives !== null ? `<span>${tx('win.captivesFreed','Captives freed')} <b>${w.captives}</b></span>` : ''}${w.caught !== null ? `<span>${tx('win.caught','Caught')} <b>${w.caught}×</b></span>` : ''}<span>${tx('win.upgrades','Upgrades')} <b>${w.ups}</b></span><span>${tx('win.mastery','Mastery')} <b>${'★'.repeat(w.stars)}${'☆'.repeat(3-w.stars)}</b></span>`;
  const B2=growthChapter(w.level); const base = WIN_TXT[w.level] || (B2?{h2:B2.name+' — the LORD gave victory',verse:B2.verse+'<span>'+B2.ref+'</span>',bridge:B2.objective}:WIN_TXT[12]); const W_ = {...base}; const NX=w.nx; W_.tag = tx('menu.levelComplete',`LEVEL ${NUM(w.level)} COMPLETE`,{level:NUM(w.level)}); W_.next = (W_.bridge ? `<div class="wbridge">${W_.bridge}</div>` : '') + (NX ? tx('menu.nextUnlocked',`NEXT: ${ORD(NX).name.toUpperCase()} · Level ${NUM(NX)} is unlocked`,{name:ORD(NX).name.toUpperCase(),level:NUM(NX)}).replace(ORD(NX).name.toUpperCase(),`<b>${ORD(NX).name.toUpperCase()}</b>`) : 'MORE OF THE STORY IS COMING'); W_.btn = NX ? tx('menu.nextLevel',`PLAY LEVEL ${NUM(NX)}`,{level:NUM(NX)}) : tx('menu.levelSelect','LEVEL SELECT'); $('wtag').textContent = W_.tag; $('wh2').textContent = W_.h2; $('wverse').innerHTML = W_.verse; $('wnext').innerHTML = W_.next; $('btn-next').textContent = W_.btn;
  { const bAdullam = $('btn-win-adullam'); if (bAdullam) { // §75 later wins restore ghost/RETURN so focus stays on Next
    if (w.adullamCave) { bAdullam.classList.remove('ghost'); bAdullam.classList.add('gold'); bAdullam.textContent = '🏛️ ' + tx('menu.enterAdullam','ENTER CAVE OF ADULLAM'); }
    else { bAdullam.classList.remove('gold'); bAdullam.classList.add('ghost'); bAdullam.textContent = tx('menu.returnAdullam','RETURN TO ADULLAM'); }
  } }
}
function playerDown(){return G.phase==='lost'||!!(P&&P.state==='dead');} /* §82 death window: objective completion must not resurrect */
function winGame() {
  if (playerDown() || (P && P.hp<=0)) return;
  if (G._winFlow === (G.flowId || 0)) return; G._winFlow = G.flowId || 0;
  // §79 fresh spoils from adds killed beside the boss are banked, not
  // stranded uncollected when the phase leaves play (Jericho/Gideon).
  for (const s of spoils) { if (!s.live) continue; const n = Math.max(1, s.count || 1); if (s.type === 'coin') G.coins += n; else G.armour += n; s.live = false; s.count = 0; s.m.visible = false; }
  haptic && haptic('win');
  G.phase = 'won'; $('boss-wrap').classList.add('hidden'); SFX.win(); if(P&&P.alive)P.play('Dance_Loop',{ts:0.85}); for(const a of ALLIES)if(!a.down)a.play('Dance_Loop',{ts:0.8}); LOG('win', { level: LEVEL }); SESSION.won.add(LEVEL);
  const FEAT_BY_RUN = { 1:'goliath', 4:'lion_snow', 5:'kishon_flood', 6:'barley_stand', 7:'jericho_shofar', 8:'gideon_torch', 9:'daniel_den', 10:'carmel_fire', 11:'hezekiah_angel', 12:'jonah_deep' };
  if (FEAT_BY_RUN[LEVEL]) unlockFeat(FEAT_BY_RUN[LEVEL]);
  if (LEVEL === 2 && G.kills >= 30) unlockFeat('lehi_heaps');
  SAVE.done[LEVEL] = true; const NX = NEXT_RUN(LEVEL); if (NX) SAVE.open[ORD(NX).key] = true; SAVE.unlocked = Math.max(SAVE.unlocked, Math.min(37, NUM(LEVEL) + 1)); saveProgress(); clearEconomyCheckpoint(); // §67 display count
  const t = Math.round(G.activeSeconds > 0 ? G.activeSeconds : now() - G.t0), ups = UPG.reduce((s, u) => s + G.up[u.k], 0);
  if(!SAVE.growth) SAVE=normalizeSave(SAVE); const stars=masteryStars({done:true,seconds:t,kills:G.kills,deaths:G.deaths||0}); SAVE.growth.mastery[LEVEL]=Math.max(SAVE.growth.mastery[LEVEL]||0,stars); trackGrowth('chapter_clear',{level:LEVEL,seconds:t,kills:G.kills,stars}); writeSave();
  _winSummary={level:LEVEL,t,kills:G.kills,ups,stars,captives:LEVEL===3?(G.captives||[]).filter(c=>c.freed).length:null,caught:LEVEL===1&&ESC?ESC.caught:null,nx:NX,adullamCave:LEVEL===1&&!!WILD};
  renderWinSummary();
  if (LEVEL === 1 && WILD) {
    const cv = WILD.cave; P.state = 'cine'; G.cine = { pos: new THREE.Vector3(cv.x + 2.5, cv.y + 2.2, cv.z + 9), look: new THREE.Vector3(cv.x, cv.y + 1.6, cv.z) };
    const bAdullam = $('btn-win-adullam');
    if (bAdullam) {
      bAdullam.classList.remove('ghost');
      bAdullam.classList.add('gold');
      bAdullam.textContent = '🏛️ ' + tx('menu.enterAdullam','ENTER CAVE OF ADULLAM');
    }
  }
  after(600, () => { show('win'); announceSr('announce.victory',{level:NUM(LEVEL)}); if(NX)announceSr('announce.levelUnlocked',{level:NUM(NX)}); $('hud').classList.add('hidden'); $('touch').classList.add('hidden'); clearToasts(); });
  if (BOT && Q.has('chain') && NX) after(3500, () => $('btn-next').click());

  // ── Submit score to Hall of Valor leaderboard ─────────────
  submitScore();
}

async function ensureGuestSession() {
  const r = await fetch('/api/session', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-ELAH-Client': '1' }, body: '{}',
  });
  if (!r.ok) throw new Error('session unavailable');
}
function requestRunToken() {
  G.matchToken = '';
  if (!FEATURES.leaderboard) { G.matchTokenPromise = null; return; }
  const level = LEVEL, flow = G.flowId || 0;
  G.matchTokenPromise = (async () => {
    await ensureGuestSession();
    const r = await fetch('/api/runs', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-ELAH-Client': '1' },
      body: JSON.stringify({ level }),
    });
    if (!r.ok) throw new Error('run token unavailable');
    const d = await r.json();
    if (LEVEL === level && (G.flowId || 0) === flow && typeof d.token === 'string') G.matchToken = d.token;
    return G.matchToken;
  })().catch(() => '');
}
async function submitScore() {
  if (!FEATURES.leaderboard || G.resumed) return; // resumed retry is not a full clear
  try {
    const token = G.matchToken || (G.matchTokenPromise ? await G.matchTokenPromise : '');
    if (!token) return; // no server-issued run, no submission
    G.matchToken = '';
    // Sanitise to the server's display-name rules (2-20 chars, letters/
    // numbers/space/_.'-): a one-char or emoji local name must not make
    // the whole submission fail silently.
    let name = playerDisplayName('A Mighty Man').normalize('NFC')
      .replace(/[^\p{L}\p{N} _.'-]/gu, ' ').replace(/\s+/g, ' ').trim()
      .replace(/^[^\p{L}\p{N}]+/u, '').slice(0, 20).trim();
    if (name.length < 2) name = 'A Mighty Man';
    const heroByLevel = { 1:'david', 2:'samson', 3:'abram', 4:'benaiah', 5:'barak', 6:'adino', 7:'joshua', 8:'gideon', 9:'daniel', 10:'elijah', 11:'hezekiah', 12:'jonah' };
    const growthHero = LEVEL >= 13 ? (growthChapter(LEVEL) || {}).hero : null;
    const hero = growthHero || heroByLevel[LEVEL] || 'david';
    const payload = { name, hero, level: LEVEL, kills: G.kills, time: Math.round(G.activeSeconds > 0 ? G.activeSeconds : now() - G.t0), token };
    const r = await fetch('/api/score', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-ELAH-Client': '1' },
      body: JSON.stringify(payload),
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.rank && d.rank <= 10) {
      after(1200, () => toast(`🏆 YOU RANKED #${d.rank} FOR THIS CHAPTER IN THE HALL OF VALOR!`, 5000));
      if (d.rank === 1) { bloomPulse && bloomPulse(2.0, 1.0); SFX.shofar && SFX.shofar(); }
    }
  } catch (e) { /* silent fail — leaderboard is optional */ }
}
function resetRun(full, consumeShrine=false) {
  if(full)clearEconomyCheckpoint();else restoreEconomy(); // §65 death-retry respawns segment, not its spoils
  clearDead(); if (G.boss) { G.boss.remove(); if (G.boss.marker) scene.remove(G.boss.marker); G.boss = null; } for (const b of (G.extraBosses || [])) { b.remove(); if (b.marker) scene.remove(b.marker); } G.extraBosses = []; $('boss-wrap').classList.add('hidden'); FX.ring.visible = FX.ringFill.visible = false;
  for (const s of spoils) { s.live = false; s.count = 0; s.m.visible = false; } for (const a of arrows) { a.life = 0; a.m.visible = false; a.netSeq = a.netProjectileId = a.netOwnerId = null; }
  for (const s of stones) { s.life = 0; s.hostile = false; s.m.visible = false; s.netSeq = s.netProjectileId = s.netOwnerId = null; }
  if (P) { P._rage = false; P._rageFx = false; P.parryWindow = 0.24; P.counterCrit = null; }
  prompt('');
  if (G.jawItem) { scene.remove(G.jawItem.m); scene.remove(G.jawItem.gl); G.jawItem.m.geometry.dispose(); G.jawItem.gl.material.dispose(); G.jawItem = null; }
  if (full) { exitEndless(); G.parries = 0; G.deaths = 0; G.activeSeconds = 0; G.resumed = false; G.coins = SAVE.coins; G.armour = SAVE.armour; G.up = Object.assign(UP0(), SAVE.up); updateHeroArmorVisuals(); G.kills = 0; /* §84 a shrine vow this chapter cannot use is preserved, not consumed:
     Horn coins have no upgrade panel in L7-L12 and are filtered from
     growth panels; Stephen's panel only offers Elijah/Shield. */
  const _shrineUsable = consumeShrine && G.shrineCovenant && !(G.shrineCovenant==='joshua'&&LEVEL>=7) && !(LEVEL===34&&!['elijah','shield'].includes(G.shrineCovenant)) && !([2,9,12].includes(LEVEL)&&['abraham','david'].includes(G.shrineCovenant)) && !(LEVEL===9&&G.shrineCovenant==='samson'); /* §85 sling/Samson vows are dead for Samson/Daniel/Jonah campaign heroes: preserve, do not consume */
  G.covenant = _shrineUsable ? G.shrineCovenant : null; if(_shrineUsable)G.shrineCovenant=null; G.relics = []; G._joshuaCoins = false; G._joshuaBonus = 0; if(G.covenant==='joshua'&&LEVEL>=2&&LEVEL<=6){G.coins+=30;G._joshuaBonus=30;G._joshuaCoins=true;} G._jawKills = 0; G._chariotT = 0; G._brookStoneReady = false; updateRelicHUD && updateRelicHUD(); }
  buildWorld(WORLD_OF(LEVEL), true); // replay/retry/title: stateful worlds (Jericho wall, Carmel storm/trench, heaps, lights) must not leak into the next run
  G.nonCombat=false;G.objective=null;G.growthBossRef=null;if(typeof clearObjectiveRing==='function')clearObjectiveRing();G.angelUsed = false; syncAngelIcon(); G.angel = null; if (ANGEL) ANGEL.obj.visible = false; FX.pillar.visible = false; if (FX.pillar.material) FX.pillar.material.opacity = 0; G.slow = 1; G.slowT = 0; G.hitstop = 0; G.fin = null; G.stage = null; G.wave = 0; G.spirit = 0; if (typeof setLockedTarget === 'function') setLockedTarget(null);
  if (LEVEL === 2 && WORLD !== 'lehi' && full) buildWorld('lehi');
  if (LEVEL === 3 && WORLD !== 'dan') buildWorld('dan');
  if (LEVEL === 4 && WORLD !== 'moab') buildWorld('moab'); if (LEVEL === 4) benaiahWeapon(false);
  if (LEVEL === 5 && WORLD !== 'kishon') buildWorld('kishon'); if (LEVEL === 5) { clearChariots(); setStorm(false); if (KISHON) { KISHON.water.position.set(0, -0.55, 0); KISHON.water.scale.z = 1; KISHON.beam.material.opacity = 0; } MOSES.obj.visible = false; }
  if (LEVEL === 11 && WORLD !== 'jerusalem') buildWorld('jerusalem');
  if (LEVEL === 12 && WORLD !== 'belly') buildWorld('belly');
  if (LEVEL === 10 && WORLD !== 'carmel') buildWorld('carmel');
  if (LEVEL === 9 && WORLD !== 'den') buildWorld('den');
  if (LEVEL === 8 && WORLD !== 'moreh') buildWorld('moreh');
  if (LEVEL === 7 && WORLD !== 'jericho') buildWorld('jericho');
  if (LEVEL === 6 && WORLD !== 'beth') buildWorld('beth'); if (LEVEL === 6) { if (P.look !== 'davidking') swapHero('davidking'); G.horde = false; L6.hold = 0; L6.spawning = false; L6.run = null; L6.drawn = 0; L6.field = 100; L6.lastLbl = ''; L6.david = null; goalUI(false); if (BETH) { BETH.barleyRing.visible = BETH.lentilRing.visible = false; BETH.beam.material.opacity = 0; BETH.lentil.scale.y = 1; } }
  if(LEVEL>=13){const ch=growthChapter(LEVEL);if(ch&&WORLD!==ch.world)buildWorld(ch.world);} 
  clearCaptives(); G.divided = false; if (MELCH) MELCH.obj.visible = false;
  escClear(); cineClear(); G.seq = 0; if (document.body.classList.contains('escape')) setEscapeUI(false); if (LEVEL === 1 && P.weapon) P.weapon.visible = true;
  P.obj.visible = true; P.cineAnim = null; P.keepPose = false; P.poseT = 0; P.bound = false;
  if (LEVEL === 2 && P.cords) { P.hasJaw = true; P.weapon.visible = true; P.cords.forEach(c => c.visible = false); }
  P.hp = STATS().maxHp; P.state = 'idle'; P.pos.set(0, 0, LEVEL === 3 ? 11 : LEVEL === 2 ? 6 : 10); if (WORLD === 'temple') P.pos.set(0, 0, 5); ground(P); P.yaw = Math.PI; P.play('Idle_Loop', { restart: true }); CAM.yaw = 0;
  if (LEVEL === 3) spawnAllies(LOWQ ? 3 : 4); else if (LEVEL === 5) spawnAllies(LOWQ ? 2 : 3); else if (LEVEL === 6) spawnAllies(3); else if (LEVEL === 7) spawnAllies(4); else if (LEVEL === 8) spawnAllies(3); else if (LEVEL>=13&&!growthChapter(LEVEL)?.nonCombat) spawnAllies(3); else clearAllies();
  if(typeof syncCombatLabels==='function')syncCombatLabels(); // §80 resetRun cleared nonCombat after setLevelUI (Daniel→Elijah labels)
}
function fade(on, color = '#000', ms = 650) { const f = $('fade'); f.style.background = color; f.style.transitionDuration = ms + 'ms'; f.style.opacity = on ? 1 : 0; return sleep(ms + 30); }
// ====================================================================================================
// Level 1 story: cinematic shots, sequence banners, the jubilation, and the escape to Adullam
// ====================================================================================================
const CINE = { actors: [], objs: [], fires: [] };
const SHOT_X = Math.max(0.2, +(Q.get('shotx') || 1));   // QA only: ?shotx=4 holds each shot 4× longer for screenshots
function cineActor(kind, look, x, z, yaw, anim, scale = 1, ts = 1) { const a = new Actor(kind, scale, look); a.pos.set(x, 0, z); ground(a); a.yaw = yaw; a.play(anim, { ts }); a.update(Math.random()); CINE.actors.push(a); return a; }
function cineFire(x, y, z, s) { const n0 = W.children.length, f0 = FIRES.length; addFire(x, y, z, s); CINE.objs.push(...W.children.slice(n0)); CINE.fires.push(...FIRES.slice(f0)); }
function cineClear() {
  for (const a of CINE.actors) a.remove(); CINE.actors.length = 0;
  for (const o of CINE.objs) { if (o.parent) o.parent.remove(o); if (o.isInstancedMesh && o.dispose) o.dispose(); if (o.geometry && !o.isSprite) o.geometry.dispose(); for (const m of [].concat(o.material || [])) if (m && m.dispose) m.dispose(); }
  CINE.objs.length = 0; for (const f of CINE.fires) { const i = FIRES.indexOf(f); if (i >= 0) FIRES.splice(i, 1); } CINE.fires.length = 0;
  // Release the cinematic camera/action lock too: sequences that end with
  // cineClear() then return to play (Jericho breach, Gideon raid, Kishon
  // pursuit...) otherwise leave G.cine set, and updatePlayer's canAct stays
  // false — the player can move but can never attack, sling or dodge.
  G.cine = null;
  G.storyTick = null; document.body.classList.remove('vision', 'dark');
}
function seqBanner(n) {
  const SQ = (STORY[LEVEL] || STORY_L1).sequences; const el = $('seq'); $('seq-n').textContent = tx('story.sequence',`SEQUENCE ${n} OF ${SQ.length}`,{n,total:SQ.length}); $('seq-t').textContent = SQ[n - 1]; announceSr('announce.sequence',{n,total:SQ.length,title:SQ[n-1]},false,`Sequence ${n} of ${SQ.length}: ${SQ[n-1]}`);
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); G.seq = n; LOG('sequence', { n });
  G.seqOn = true; if ($('prompt').classList.contains('on')) prompt(promptWant); const seqTok = G.seqTok = (G.seqTok || 0) + 1; el.onanimationend = () => { if (G.seqTok === seqTok) seqBannerDone(); }; after(4000, () => { if (G.seqTok === seqTok) seqBannerDone(); });
}
const seqTag = () => G.seq && STORY[LEVEL] ? tx('story.seqTag',`SEQ ${G.seq}/${STORY[LEVEL].sequences.length} · `,{n:G.seq,total:STORY[LEVEL].sequences.length}) : '';
// plays a list of shots (from STORY_L1) using the camera set-ups below; a tap or the SKIP button skips the rest
async function playShots(list, setups) {
  const el = $('story'); let skip = false; G.skipStory = () => { skip = true; };
  el.classList.add('on');
  for (const s of list) {
    if (skip) break;
    document.body.classList.remove('vision', 'dark'); if (s.look) document.body.classList.add(s.look);
    G.storyTick = null; (setups[s.shot] || (() => { }))(s);
    $('s-head').textContent = s.head || ''; $('s-text').textContent = s.text || ''; $('s-ref').textContent = s.ref ? s.ref.toUpperCase() + ' (KJV)' : ''; if(s.head&&s.text){soundCaption('caption.speakerLine',{speaker:s.head,line:s.text},Math.min(4500,(s.sec||3)*1000));announceSrText(tx('caption.speakerLine',s.head+': '+s.text,{speaker:s.head,line:s.text}));}
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));   // let a new set-up compile and draw before its clock starts (no shot is eaten by a first-frame hitch)
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); LOG('shot', { id: s.shot });
    await Promise.race([sleep(s.sec * 1000 * SHOT_X), until(() => skip)]);
  }
  el.classList.remove('on', 'pop'); document.body.classList.remove('vision', 'dark'); G.skipStory = null; G.storyTick = null;
  if (skip) LOG('story_skip');
  return skip;
}
const camAt = (px, py, pz, lx, ly, lz) => { G.cine = { pos: new THREE.Vector3(px, py, pz), look: new THREE.Vector3(lx, ly, lz), snap: true }; };
const INTRO_SHOTS = {
  defy(s) {
    const gx = 0, gz = -12; const g = cineActor('goliath', 'goliath', gx, gz, 0, 'Idle_Talking_Loop', 2.25, 0.8);
    for (let i = 0; i < 5; i++) cineActor('phil', 'phil', gx - 6 + i * 3, gz - 5 - (i % 2) * 1.5, 0, 'Sword_Idle', 1, 0.9 + i * 0.05);
    camAt(gx + 2.6, hgt(gx + 2.6, gz + 8) + 1.1, gz + 8, gx, g.pos.y + 3.9, gz); SFX.roar(); shake(0.25);
    G.storyTick = (dt) => { G.cine.pos.z -= dt * 1.4; };
  },
  prize(s) {
    const sx = 7, sz = 14.5; const sa = cineActor('saul', 'saul', sx, sz, Math.PI * 0.94, 'Idle_Talking_Loop', 1.1, 0.9);
    for (let i = 0; i < 6; i++) cineActor('isr', i % 3 ? 'isr' : 'isr2', sx - 3.5 + i * 1.5, sz + 2.2 + (i % 2) * 1.3, Math.PI, 'Idle_Loop', 1, 0.8 + i * 0.07);
    camAt(sx - 1.4, sa.pos.y + 1.95, sz - 2.4, sx, sa.pos.y + 1.9, sz); SFX.horn();
    G.storyTick = (dt) => { G.cine.pos.x += dt * 0.6; };
  },
  vision(s) {
    // David's imagination: Israel's tents burning, the people bound, Philistines standing over them (dim, drained of colour)
    P.obj.visible = false; for (const a of CINE.actors) a.obj.visible = false;
    const vx = -20, vz = -6; const lam = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    for (const [x, z, r] of [[vx - 3.5, vz - 2.5, 2.1], [vx + 2.8, vz - 3.4, 2.3], [vx - 0.4, vz - 6.4, 2.0], [vx + 6, vz - 7, 1.9]]) {
      const m = new THREE.Mesh(tentGeo(r, r * 1.2, 0xcbb48c, 0x2b4f8a, 8), lam); m.position.set(x, hgt(x, z) - 0.05, z); m.rotation.y = x; m.rotation.z = 0.18; W.add(m); CINE.objs.push(m);
      cineFire(x, hgt(x, z) + 0.6, z, 1.6);
    }
    for (let i = 0; i < 5; i++) cineActor('captive', 'captive', vx - 3.2 + i * 1.6, vz + 1.2 + (i % 2) * 0.6, 0, 'Crouch_Idle_Loop', 0.97, 0.6);
    cineActor('phil', 'phil', vx - 4.6, vz + 3.2, Math.PI * 0.85, 'Sword_Idle', 1.02); cineActor('phil', 'phil', vx + 4.4, vz + 2.6, -Math.PI * 0.8, 'Sword_Idle', 1.0); cineActor('captain', 'captain', vx + 0.6, vz - 0.8, 0, 'Idle_Talking_Loop', 1.07);
    camAt(vx + 0.8, hgt(vx, vz + 8) + 2.1, vz + 8.5, vx, 1.0 + hgt(vx, vz), vz - 1); SFX.burn();
    let pt = 0; G.storyTick = (dt) => { G.cine.pos.z -= dt * 0.9; pt -= dt; if (pt <= 0) { pt = 0.12; puff(new THREE.Vector3(vx + (Math.random() - 0.5) * 10, 2.2 + Math.random(), vz - 3 - Math.random() * 4), 2.4, 1.6, new THREE.Vector3(0, 1.4, 0), 0x2a2420); } };
  },
  resolve(s) {
    for (const a of CINE.actors) a.obj.visible = false; P.obj.visible = true;
    P.pos.set(0, 0, 10); ground(P); P.yaw = Math.PI; P.state = 'cine'; P.cineAnim = 'Idle_Loop';
    camAt(-0.9, P.pos.y + 1.6, 7.5, 0.1, P.pos.y + 1.05, 10); SFX.horn();
    let t = 0; G.storyTick = (dt) => { t += dt; if (t > 0.45) { P.cineAnim = 'Walk_Loop'; P.pos.z -= dt * 1.5; ground(P); G.cine.pos.z -= dt * 1.35; G.cine.look.z -= dt * 1.5; } };
  },
};
async function introL1() {
  G.stage = 'intro'; P.state = 'cine'; P.cineAnim = 'Idle_Loop'; MOSES.obj.visible = false;
  await playShots(STORY_L1.intro, INTRO_SHOTS);
  cineClear(); P.obj.visible = true; P.state = 'idle'; P.cineAnim = null; P.pos.set(0, 0, 10); ground(P); P.yaw = Math.PI; MOSES.obj.visible = true; G.stage = null;
}
// ---- sequence 3: jubilation, then Saul's jealousy
const JUB_SHOTS = {
  praise(s) {
    const c = new THREE.Vector3(0, 0, 3); P.pos.copy(c); ground(P); P.yaw = 0; P.state = 'cine'; P.cineAnim = 'Idle_Talking_Loop'; P.obj.visible = true;
    const W3 = ['woman', 'woman2', 'woman3'];
    for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4, r = 3.0 + (i % 2) * 0.6; const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r; cineActor('woman', W3[i % 3], x, z, Math.atan2(c.x - x, c.z - z), 'Dance_Loop', 0.9, 0.85 + (i % 3) * 0.12); }
    for (let i = 0; i < 8; i++) { const a = -1.9 + i * 0.54, r = 5.6 + (i % 2) * 0.8; const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r; cineActor('isr', i % 2 ? 'isr' : 'isr2', x, z, Math.atan2(c.x - x, c.z - z), i % 3 === 0 ? 'Dance_Loop' : 'Idle_Talking_Loop', 1, 0.9 + (i % 4) * 0.08); }
    G.saul = cineActor('saul', 'saul', c.x + 6.5, c.z + 5, Math.atan2(-6.5, -5), 'Idle_Loop', 1.1);
    let ang = -0.55, tam = 0; camAt(c.x + Math.sin(ang) * 6.2, P.pos.y + 2.3, c.z + Math.cos(ang) * 6.2, c.x, P.pos.y + 1.35, c.z);
    SFX.win(); SFX.shout();
    G.storyTick = (dt) => { ang += dt * 0.16; G.cine.pos.set(c.x + Math.sin(ang) * 6.2, P.pos.y + 2.3, c.z + Math.cos(ang) * 6.2); tam -= dt; if (tam <= 0) { tam = 0.27; noise(0.05, 7000, 5000, 0.05, 'highpass'); if (Math.random() < 0.18) SFX.shout(); } };
  },
  jealous(s) {
    const sa = G.saul; if (!sa) return; sa.play('Idle_Loop', { ts: 0.5 });
    const f = sa.yaw, hy = sa.pos.y + 1.68 * 1.1;
    camAt(sa.pos.x + Math.sin(f) * 1.25 + Math.cos(f) * 0.35, hy + 0.02, sa.pos.z + Math.cos(f) * 1.25 - Math.sin(f) * 0.35, sa.pos.x, hy - 0.04, sa.pos.z);
    tone('sawtooth', 73, 69, 2.6, 0.08); tone('sine', 55, 52, 2.6, 0.2);
    G.storyTick = (dt) => { const c = G.cine; c.pos.lerp(tmpV.set(sa.pos.x + Math.sin(f) * 0.85, hy, sa.pos.z + Math.cos(f) * 0.85), dt * 0.5); };
  },
};
async function afterGoliath() {
  G.resumeWave = 5; G.phase = 'cine'; G.stage = 'jubilation'; $('boss-wrap').classList.add('hidden'); document.body.classList.add('cine'); prompt('');
  clearDead(); for (const s of spoils) { s.live = false; s.m.visible = false; } clearToasts();
  await fade(true, '#000', 450); seqBanner(3); $('wave').textContent = '';
  if (G.boss) { G.boss.pos.set(-7, 0, -5); ground(G.boss); }
  const done = playShots(STORY_L1.jubilation, JUB_SHOTS); await sleep(60); fade(false, '#000', 450);
  await done; cineClear(); G.saul = null; LOG('jubilation_done');
  await runEscape(false);
}
// ---- sequence 4: the escape. Saul's soldiers hunt David; he runs, rolls and hides, but never fights back.
let ESC = null;
const ICON_RUN = '<svg viewBox="0 0 64 64"><circle cx="38" cy="12" r="6" fill="#f3e2c0"/><path d="M34 22 L24 36 L34 40 L28 56 M34 22 L46 30 L54 28 M24 36 L14 34 M32 40 L44 50" stroke="#f3e2c0" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><span>SPRINT</span>';
const ICON_HIDE = '<svg viewBox="0 0 64 64"><path d="M8 52 Q10 26 30 22 Q52 18 56 52Z" fill="#c9b894"/><circle cx="44" cy="40" r="5" fill="#3a2a1a"/></svg><span>HIDE</span>';
function escClear() { if (ESC) for (const h of ESC.hunters) h.remove(); ESC = null; $('goal').classList.add('hidden'); $('vignette').classList.remove('danger'); }
function setEscapeUI(on) {
  // Visible label + accessible name swap together; exit restores both.
  if (on) { $('b-attack').innerHTML = ICON_RUN; $('b-sling').innerHTML = ICON_HIDE; $('b-attack').querySelector('span').textContent = tx('hud.sprint','SPRINT'); $('b-sling').querySelector('span').textContent = tx('hud.hide','HIDE'); $('b-attack').setAttribute('aria-label', tx('hud.sprint','SPRINT')); $('b-sling').setAttribute('aria-label', tx('hud.hide','HIDE')); $('b-dodge').querySelector('span').textContent = tx('hud.roll','ROLL'); $('b-dodge').setAttribute('aria-label', tx('hud.roll','ROLL')); $('sp-wrap').classList.remove('hidden'); $('sp-wrap').querySelector('.splabel').textContent = tx('hud.stamina','STAMINA'); $('goal').querySelector('span').textContent=tx('goal.cave','CAVE OF ADULLAM'); $('goal').classList.remove('hidden'); document.body.classList.add('escape'); syncLatchVisuals(); } // §73 localised escape goal
  else { clearSprintLatch(); $('b-dodge').querySelector('span').textContent = tx('hud.btnDodge','DODGE'); $('b-dodge').setAttribute('aria-label', tx('action.dodge','Dodge')); $('sp-wrap').querySelector('.splabel').textContent = tx('hud.spirit','SPIRIT'); document.body.classList.remove('escape'); setLevelUI(); syncLatchVisuals(); }
}
const sprintHeld = () => !!((SETTINGS.sprintMode === 'toggle' ? IN.sprintLatch : (IN.sprintBtn || IN.attackPad || IN.keys[SETTINGS.remap.attack])) || IN.keys.ShiftLeft || IN.keys.ShiftRight || (BOT && BOTI.sprint)); /* §84 pad hold parity with touch/keyboard */
async function runEscape(retry) {
  snapshotEconomy('L1:escape');
  G.resumeWave = 6; G.phase = 'cine'; G.stage = 'escape'; G.seq = 4; document.body.classList.add('cine'); clearSprintLatch();
  await fade(true, '#000', retry ? 200 : 500);
  escClear(); cineClear(); clearDead(); if (G.boss) { G.boss.remove(); scene.remove(G.boss.marker); G.boss = null; }
  for (const s of spoils) { s.live = false; s.m.visible = false; } prompt('');
  buildWorld('wild'); MOSES.obj.visible = false;
  P.obj.visible = true; P.state = 'idle'; P.cineAnim = null; P.hp = STATS().maxHp; if (P.weapon) P.weapon.visible = false; if (P.stoneInHand) P.stoneInHand.visible = false;
  P.pos.set(WILD_PX(12), 0, 12); ground(P); P.yaw = Math.PI; P.play('Idle_Loop', { restart: true }); CAM.yaw = 0; G.cine = null; G.nonCombat=false;G.angelUsed = false; syncAngelIcon();
  const C = STORY_L1.escape;
  ESC = { hunters: [], gi: 0, stamina: C.stamina, hiding: false, hidden: false, tired: false, sprinting: false, t: 0, won: false, caught: 0, near: 99, pr: '' };
  escGroups();
  setEscapeUI(true); $('wave').textContent = tx('story.sequence','SEQUENCE 4 OF 4',{n:4,total:4}) + ' · ' + tx('escape.toAdullam','ESCAPE TO ADULLAM');
  for (let i = 0; i < 20; i++) updateCamera(0.1);
  await fade(false, '#000', 400);
  if (!retry) { const E = STORY_L1.escapeCard; const keyLabel=c=>String(c||'').replace('Key','').replace('Space','Space').replace('Arrow',''); const rm=SETTINGS.remap||{}; const toggle=SETTINGS.sprintMode==='toggle'; const tips=isTouch||BOT?(toggle?tx('escape.tipsTouchToggle','<b>SPRINT</b> (tap while moving; tap again, stop, hide or tire to end it) while stamina lasts · <b>ROLL</b> through their hands · <b>HIDE</b> beside a rock and they lose you · Getting caught costs health'):tx('escape.tipsTouchHold',STORY_L1.escapeTips.touch)):(toggle?tx('escape.tipsKeysToggle',`<b>Shift</b> (hold) or <b>${keyLabel(rm.attack)}</b> (tap while moving; tap again, stop, hide or tire to end it) sprint · <b>${keyLabel(rm.dodge)}</b> roll · <b>${keyLabel(rm.sling)} / C</b> hide beside a rock · Getting caught costs health`,{attack:keyLabel(rm.attack),dodge:keyLabel(rm.dodge),sling:keyLabel(rm.sling)}):tx('escape.tipsKeysHold',`<b>Shift / ${keyLabel(rm.attack)}</b> (hold) sprint · <b>${keyLabel(rm.dodge)}</b> roll · <b>${keyLabel(rm.sling)} / C</b> hide beside a rock · Getting caught costs health`,{attack:keyLabel(rm.attack),dodge:keyLabel(rm.dodge),sling:keyLabel(rm.sling)})); await card({ who: tx('story.sequence','SEQUENCE 4 OF 4',{n:4,total:4}) + ' · ' + tx('escape.toAdullam','ESCAPE TO ADULLAM'), text: E.text, verse: E.verse, ref: E.ref, tips, btn: tx('escape.runBtn',E.btn) }); seqBanner(4); }
  document.body.classList.remove('cine'); G.phase = 'play'; SFX.horn(); SFX.shout();
  toast(tx('toast.escapeRun','<b>RUN!</b> Saul’s soldiers are behind you. Reach the cave of Adullam.'), 3200); announceSr('announce.objective',{objective:tx('objective.reach','Reach the cave of Adullam',{name:'the cave of Adullam'})},true); LOG('escape_start', { retry });
  await until(() => (ESC && ESC.won) || playerDown());
  if (playerDown()) return;
  await escapeEnd();
}
function escGroups() {
  const C = STORY_L1.escape, E = ESC;
  while (E.gi < C.groups.length) {
    const g = C.groups[E.gi]; const trig = g.from === 'ahead' ? g.at + 38 : g.at;
    if (P.pos.z > trig) break; E.gi++;
    for (let i = 0; i < g.n; i++) {
      if (g.from === 'behind') { const z = Math.min(P.pos.z + 15 + Math.random() * 7, 21), x = WILD_PX(z) + (i - (g.n - 1) / 2) * 2.2; spawnHunter(x, z, 'chase'); }
      else { const z = g.at - i * 3 - Math.random() * 3, side = i % 2 ? 1 : -1, x = WILD_PX(z) + side * (6 + Math.random() * 4); spawnHunter(x, z, 'wait'); }
    }
  }
}
function spawnHunter(x, z, state) {
  const C = STORY_L1.escape;
  if (ESC.hunters.length >= C.maxActive) { let far = null; for (const h of ESC.hunters) if (h.pos.z > P.pos.z + 6 && (!far || h.pos.z > far.pos.z)) far = h; if (!far) return null; far.remove(); ESC.hunters.splice(ESC.hunters.indexOf(far), 1); } const h = new Actor('isr', 0.96 + Math.random() * 0.07, Math.random() < 0.3 ? 'isr2' : 'isr');
  h.pos.set(x, hgt(x, z), z); h.yaw = Math.atan2(P.pos.x - x, P.pos.z - z); h.state = state; h.st = 0; h.cd = 0.5; h.lost = 0; h.last = P.pos.clone(); h.radius = 0.4;
  h.speed = C.hunterSpeed[0] + Math.random() * (C.hunterSpeed[1] - C.hunterSpeed[0]); h.play(state === 'wait' ? 'Idle_Loop' : 'Jog_Fwd_Loop', { ts: 0.95 }); h.update(Math.random());
  ESC.hunters.push(h); return h;
}
function wadiClamp(p) { const c = WILD_PX(p.z), dx = p.x - c; if (Math.abs(dx) > WILD_HALF) p.x = c + Math.sign(dx) * WILD_HALF; if (p.z > 22) p.z = 22; }
function escapeControl(p, iv, dt, canAct) {
  const C = STORY_L1.escape, E = ESC;
  if (canAct && take('dodge')) { E.hiding = false; startDodge(iv); return; }
  if (canAct && take('sling')) { E.hiding = !E.hiding; LOG(E.hiding ? 'hide' : 'unhide'); }
  take('attack');
  if (iv.m > 0.2 && E.hiding) E.hiding = false;
  // Toggle sprint ends on stop/hide/tire; roll (above) keeps it.
  if (IN.sprintLatch && !sprintLatchAfterTick(true, { moving: iv.m > 0, hiding: E.hiding, tired: E.tired })) clearSprintLatch();
  E.sprinting = false;
  if (E.hiding) { p.play('Crouch_Idle_Loop'); p.state = 'idle'; return; }
  let sp = iv.m > 0.7 ? C.runSpeed : 2.4 + (C.runSpeed - 2.4) * Math.min(1, iv.m / 0.7);
  if (sprintHeld() && iv.m > 0.3 && !E.tired) { sp = C.sprintSpeed; E.sprinting = true; E.stamina -= C.sprintDrain * dt; if (E.stamina <= 0) { E.stamina = 0; E.tired = true; } }
  if (iv.m > 0) { p.pos.x += iv.x * sp * dt; p.pos.z += iv.z * sp * dt; p.yaw = turnTo(p.yaw, Math.atan2(iv.x, iv.z), dt * 12); p.play(E.sprinting ? 'Sprint_Loop' : iv.m > 0.7 ? 'Jog_Fwd_Loop' : 'Walk_Loop', { ts: E.sprinting ? 1.0 : iv.m > 0.7 ? 1.05 : 0.8 + iv.m * 0.6 }); p.state = 'move'; }
  else { p.play('Idle_Loop'); p.state = 'idle'; }
}
function updateHunter(h, dt) {
  const C = STORY_L1.escape, E = ESC;
  h.st += dt; h.cd -= dt; h.vel.multiplyScalar(Math.pow(0.003, dt));
  const dx = P.pos.x - h.pos.x, dz = P.pos.z - h.pos.z, d = Math.hypot(dx, dz) || 0.001;
  const live = G.phase === 'play' && P.state !== 'dead' && !E.won;
  const canSee = live && d < (E.hidden ? C.hiddenSee : C.sight);
  let mv = 0, anim = 'Idle_Loop', ats = 1;
  switch (h.state) {
    case 'wait': h.yaw = turnTo(h.yaw, Math.atan2(dx, dz), dt * 2); if (canSee && d < C.sight * 0.85) { h.state = 'chase'; h.st = 0; if (Math.random() < 0.5) SFX.shout(); } break;
    case 'chase': {
      if (canSee) { h.last.copy(P.pos); h.lost = 0; } else { h.lost += dt; if (h.lost > 0.5) { h.state = 'search'; h.st = 0; h.wander = null; LOG('lost_sight'); } }
      const lx = h.last.x - h.pos.x, lz = h.last.z - h.pos.z, ld = Math.hypot(lx, lz) || 0.001;
      h.yaw = turnTo(h.yaw, Math.atan2(lx, lz), dt * 6);
      if (ld > 1.05) { const sp = h.speed * (d > 12 ? 1.1 : 1); h.pos.x += lx / ld * sp * dt; h.pos.z += lz / ld * sp * dt; mv = sp; }
      anim = mv > 5.1 ? 'Sprint_Loop' : mv > 0 ? 'Jog_Fwd_Loop' : 'Sword_Idle'; ats = mv > 5.1 ? 0.8 : 0.95;
      if (canSee && d < C.grabRange && h.cd <= 0) { h.state = 'grab'; h.st = 0; h.hitDone = false; const ts = 1.15; h.atkDur = h.dur('Punch_Cross') / ts; h.hitT = h.atkDur * 0.42; h.play('Punch_Cross', { loop: false, ts, restart: true, fade: 0.08 }); }
      break;
    }
    case 'grab': {
      h.yaw = turnTo(h.yaw, Math.atan2(dx, dz), dt * 5);
      if (!h.hitDone && d > 0.8) { h.pos.x += dx / d * C.lungeSpeed * dt; h.pos.z += dz / d * C.lungeSpeed * dt; }   // the lunge
      if (!h.hitDone && h.st >= h.hitT) { h.hitDone = true; SFX.swing(); if (live && d < 1.5 && !E.hidden) { const was = P.hp; damagePlayer(C.catchDmg, h.pos); if (P.hp < was) { E.caught++; LOG('caught', { hp: Math.round(P.hp) }); if (E.caught === 1) toast(tx('toast.escapeCaught','They have you! <b>Roll</b> out of their hands, or <b>hide</b> beside a rock.'), 2600); } } }
      if (h.st >= h.atkDur) { h.state = 'chase'; h.cd = 1.3 + Math.random() * 0.8; }
      h.update(dt); h.pos.addScaledVector(h.vel, dt); wadiClamp(h.pos); collide(h.pos, 0.35); ground(h); return;
    }
    case 'search': {
      if (!h.wander || h.pos.distanceTo(h.wander) < 1) h.wander = h.last.clone().add(new THREE.Vector3((Math.random() - 0.5) * 9, 0, (Math.random() - 0.5) * 9));
      const wx = h.wander.x - h.pos.x, wz = h.wander.z - h.pos.z, wd = Math.hypot(wx, wz) || 0.001;
      h.yaw = turnTo(h.yaw, Math.atan2(wx, wz), dt * 3); h.pos.x += wx / wd * 1.9 * dt; h.pos.z += wz / wd * 1.9 * dt; mv = 1.9; anim = 'Walk_Loop';
      if (canSee && d < (E.hidden ? C.hiddenSee : C.sight * 0.7)) { h.state = 'chase'; h.st = 0; h.lost = 0; }
      break;
    }
    case 'stun': anim = 'Hit_Head'; if (h.st > (h.stun || 2.5)) { h.state = 'search'; h.st = 0; h.wander = null; } h.update(dt); h.pos.addScaledVector(h.vel, dt); wadiClamp(h.pos); collide(h.pos, 0.35); ground(h); return;
    case 'halt': h.yaw = turnTo(h.yaw, h.yaw + 1, dt * 0.6); anim = 'Idle_Loop'; break;
  }
  // keep apart from one another
  for (const o of E.hunters) { if (o === h) continue; const ox = h.pos.x - o.pos.x, oz = h.pos.z - o.pos.z, od = Math.hypot(ox, oz); if (od < 1.2 && od > 0.01) { h.pos.x += ox / od * (1.2 - od) * 2 * dt; h.pos.z += oz / od * (1.2 - od) * 2 * dt; } }
  h.play(anim, { ts: ats });
  h.pos.addScaledVector(h.vel, dt); wadiClamp(h.pos); collide(h.pos, 0.35); ground(h); h.update(dt);
}
function updateEscape(dt) {
  const E = ESC, C = STORY_L1.escape; if (!E || !WILD) return;
  if (G.phase !== 'play') { for (const h of E.hunters) { if (h.state === 'halt') updateHunter(h, dt); else h.update(dt); } return; }
  E.t += dt; wadiClamp(P.pos); ground(P);
  escGroups();
  // stamina
  if (!E.sprinting) { E.stamina = Math.min(C.stamina, E.stamina + C.staminaRegen * dt * (E.hiding ? 1.6 : 1)); if (E.tired && E.stamina > C.stamina * 0.35) E.tired = false; }
  // hiding: crouched beside a boulder
  let rockNear = false; for (const r of WILD.rocks) if (Math.hypot(P.pos.x - r.x, P.pos.z - r.z) < r.s + C.hideNear) { rockNear = true; break; }
  const was = E.hidden; E.hidden = E.hiding && rockNear && P.state !== 'dodge'; if (E.hidden && !was) LOG('hidden');
  const pr = E.hidden ? 'prompt.hidden' : E.hiding ? 'prompt.hideBesideRock' : ''; if (pr !== E.pr) { E.pr = pr; if(pr)promptKey(pr,{},E.hidden?'HIDDEN · THEY CANNOT SEE YOU':'GET BESIDE A ROCK TO HIDE');else prompt(''); }
  // soldiers: update, body-block, and drop the ones left far behind
  let near = 99;
  for (const h of E.hunters) { updateHunter(h, dt); const hx = P.pos.x - h.pos.x, hz = P.pos.z - h.pos.z, hd = Math.hypot(hx, hz); if (h.state === 'chase' || h.state === 'grab') near = Math.min(near, hd); if (hd < 0.85 && hd > 0.01 && P.state !== 'dodge') { P.pos.x += hx / hd * (0.85 - hd) * 0.6; P.pos.z += hz / hd * (0.85 - hd) * 0.6; } }
  E.near = near;
  if (E.hunters.length > C.maxActive) { let far = null; for (const h of E.hunters) if (h.pos.z > P.pos.z + 22 && (!far || h.pos.z > far.pos.z)) far = h; if (far) { far.remove(); E.hunters.splice(E.hunters.indexOf(far), 1); } }
  $('vignette').classList.toggle('danger', near < 6);
  // HUD: stamina bar and the way to the cave
  $('sp-fill').style.width = (E.stamina / C.stamina * 100).toFixed(0) + '%'; $('sp-wrap').classList.toggle('tired', E.tired);
  const cv = WILD.cave, gx = cv.x - P.pos.x, gz = cv.z - P.pos.z, gd = Math.hypot(gx, gz);
  const fx = -Math.sin(CAM.yaw), fz = -Math.cos(CAM.yaw), rx = Math.cos(CAM.yaw), rz = -Math.sin(CAM.yaw);
  $('goal-arrow').style.transform = `rotate(${Math.atan2(gx * rx + gz * rz, gx * fx + gz * fz).toFixed(2)}rad)`; $('goal-d').textContent = Math.max(0, Math.round(gd - 2)) + ' m';
  if (gd < 3.4 && P.state !== 'dead') { E.won = true; LOG('reached_adullam', { t: Math.round(E.t), caught: E.caught }); }
}
async function escapeEnd() { if (playerDown()) return;
  G.phase = 'cine'; document.body.classList.add('cine'); prompt(''); $('vignette').classList.remove('danger');
  for (const h of ESC.hunters) { h.state = 'halt'; h.st = 0; }
  const cv = WILD.cave; P.state = 'cine'; P.cineAnim = 'Walk_Loop';
  camAt(cv.x + 3.2, cv.y + 2.4, cv.z + 7.5, cv.x, cv.y + 1.2, cv.z - 1);
  G.storyTick = (dt) => { const tx = cv.x - P.pos.x, tz = cv.z - 3 - P.pos.z, td = Math.hypot(tx, tz); if (td > 0.3) { P.yaw = turnTo(P.yaw, Math.atan2(tx, tz), dt * 6); P.pos.x += tx / td * 2.0 * dt; P.pos.z += tz / td * 2.0 * dt; } };
  await sleep(1700); await fade(true, '#000', 800); G.storyTick = null; P.obj.visible = false;
  const K = STORY_L1.cave; await card({ who: K.who, verse: K.verse, ref: K.ref, btn: tx('menu.continue',K.btn) });
  setEscapeUI(false); G.stage = 'adullam';
  winGame(); fade(false, '#000', 700);
}
// ---- Level 2 flow: Moses' counsel, the cords, the jawbone, three waves, then Gaza
async function flow2() {
  G.t0 = now(); G.phase = 'cine'; G.stage = 'lehi'; G.seq = 0; document.body.classList.add('cine');
  P.state = 'cine'; P.cineAnim = 'Idle_Loop'; MOSES.obj.visible = false;
  await playShots(STORY_L2.intro, INTRO2_SHOTS);   // the opening (STORY_L2.intro)
  cineClear(); FX.pillar.visible = false; FX.pillar.material.opacity = 0; FX.pillar.scale.set(1, 1, 1); P.obj.visible = true; P.cineAnim = null; P.pos.set(0, 0, 6); ground(P); P.yaw = Math.PI;
  MOSES.obj.visible = true; MOSES.yaw = 1.25; G.cine = { pos: new THREE.Vector3(MOSES.pos.x + 2.9, MOSES.pos.y + 1.55, MOSES.pos.z + 0.7), look: MOSES.pos.clone().setY(MOSES.pos.y + 1.45).add(new THREE.Vector3(0, 0, -1.35)), snap: true };
  MOSES.play('Idle_Talking_Loop');
  await card({ who: tx('samson.counselWho','MOSES · YOUR ADVISOR',{name:'MOSES'}), text: 'Samson, the men of Judah have bound you with two new cords and brought you to Lehi, to the Philistines. Do not fear them:', verse: '“Be strong and of a good courage, fear not, nor be afraid of them: for the LORD thy God, he it is that doth go with thee…”', ref: 'DEUTERONOMY 31:6 (KJV)', tips: tx('samson.counselTips','<b>SPIRIT</b> fills as you fight: loose it to scatter the host and shatter shields. <b>Jawbone</b> up close. <b>Dodge</b> the arrows. Shield captains block from the front: hit their side.'), btn: tx('samson.readyBtn','I AM READY') });
  MOSES.play('Idle_Loop'); MOSES.yaw = Math.PI * 0.92;
  // bound, the Philistines shout against him (Judges 15:14)
  P.bound = true; P.hasJaw = false; P.weapon.visible = false; (P.cords||[]).forEach(c => c.visible = true); P.state = 'bound'; G.spirit = 100;
  G.cine = { pos: new THREE.Vector3(P.pos.x + 2.2, P.pos.y + 1.7, P.pos.z + 3.4), look: P.pos.clone().setY(P.pos.y + 1.3).add(new THREE.Vector3(0, 0, -4)), snap: true };
  startWave(0); SFX.shout();
  await sleep(1400); toast('“And when he came unto Lehi, the Philistines shouted against him…”<i>JUDGES 15:14 (KJV)</i>', 3200);
  await sleep(1600); SFX.shout(); G.cine = null; document.body.classList.remove('cine');
  if(isTouch||BOT)promptKey('prompt.tapSpiritBreakCords',{},'TAP SPIRIT — BREAK THE CORDS');else promptKey('prompt.pressSpiritBreakCords',{key:String(SETTINGS.remap.sling||'KeyK').replace('Key','')},'PRESS '+String(SETTINGS.remap.sling||'KeyK').replace('Key','')+' — BREAK THE CORDS');
  await until(() => !P.bound || playerDown()); if (playerDown()) return;
  await runWaves(0, true);
}

const INTRO2_SHOTS = {
  oppress(s) {
    // forty years: Israel's tents burning, the people bound, the Philistines standing over them
    P.obj.visible = false; MOSES.obj.visible = false;
    const vx = 0, vz = -10; const lam = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    for (const [x, z, r] of [[vx - 4, vz - 3, 2.1], [vx + 3.4, vz - 4, 2.3], [vx - 0.4, vz - 7, 2.0], [vx + 7, vz - 7.5, 1.9]]) {
      const m = new THREE.Mesh(tentGeo(r, r * 1.2, 0xcbb48c, 0x6a4a2a, 8), lam); m.position.set(x, hgt(x, z) - 0.05, z); m.rotation.y = x; m.rotation.z = 0.18; W.add(m); CINE.objs.push(m);
      cineFire(x, hgt(x, z) + 0.6, z, 1.6);
    }
    for (let i = 0; i < 6; i++) cineActor('captive', 'captive', vx - 4 + i * 1.6, vz + 1.2 + (i % 2) * 0.6, 0, 'Crouch_Idle_Loop', 0.97, 0.6);
    cineActor('phil', 'phil', vx - 5.2, vz + 3.2, Math.PI * 0.85, 'Sword_Idle', 1.02); cineActor('phil', 'phil', vx + 5, vz + 2.6, -Math.PI * 0.8, 'Sword_Idle', 1.0); cineActor('captain', 'captain', vx + 0.6, vz - 0.8, 0, 'Idle_Talking_Loop', 1.07);
    camAt(vx + 1, hgt(vx, vz + 8) + 2.1, vz + 8.5, vx, 1.0 + hgt(vx, vz), vz - 1); SFX.burn(); SFX.shout();
    let pt = 0; G.storyTick = (dt) => { G.cine.pos.z -= dt * 0.9; pt -= dt; if (pt <= 0) { pt = 0.12; puff(new THREE.Vector3(vx + (Math.random() - 0.5) * 10, 2.2 + Math.random(), vz - 3 - Math.random() * 4), 2.4, 1.6, new THREE.Vector3(0, 1.4, 0), 0x2a2420); } };
  },
  resolve(s) {
    // close on Samson: he will not let it go on
    for (const a of CINE.actors) a.obj.visible = false;
    P.obj.visible = true; P.pos.set(0, 0, 6); ground(P); P.yaw = Math.PI; P.cineAnim = 'Idle_Loop';
    camAt(-0.55, P.pos.y + 1.72, 4.4, 0, P.pos.y + 1.62, 6); SFX.horn();
    G.storyTick = (dt) => { G.cine.pos.z += dt * 0.35; G.cine.pos.x += dt * 0.12; };
  },
  spirit(s) {
    // bound at Lehi, the Philistines shout against him, and the Spirit of the LORD comes mightily upon him
    for (const a of CINE.actors) a.obj.visible = false;
    P.obj.visible = true; P.pos.set(0, 0, 6); ground(P); P.yaw = Math.PI; P.cineAnim = 'Idle_Loop'; if (P.cords) P.cords.forEach(c => c.visible = true); if (P.weapon) P.weapon.visible = false;
    for (let i = 0; i < 5; i++) { const ang = -0.9 + i * 0.45; cineActor('phil', 'phil', Math.sin(ang) * 5.5, 6 - Math.cos(ang) * 5.5, ang + Math.PI, 'Sword_Idle', 1, 0.9 + i * 0.06); }
    camAt(3.4, P.pos.y + 1.6, 11.2, 0, P.pos.y + 1.7, 5.6); SFX.shout(); after(500, () => SFX.spirit());
    let t = 0, pt = 0, ft = 0; G.storyTick = (dt) => { t += dt; pt -= dt; G.cine.pos.z -= dt * 0.6; ft -= dt; if (t > 0.4 && ft <= 0) { ft = 0.22; flashAt(P.pos.clone().setY(P.pos.y + 1.2 + Math.random() * 0.4), 1.6 + Math.min(1.4, t), 0.45, 0xffd27a); }
      if (t > 0.6) shake(0.12); if (pt <= 0) { pt = 0.08; puff(new THREE.Vector3(P.pos.x + (Math.random() - 0.5) * 1.2, P.pos.y + 0.4 + Math.random() * 1.6, P.pos.z + (Math.random() - 0.5) * 1.2), 0.9, 0.9, new THREE.Vector3(0, 1.6, 0), 0xffd27a); } };
  },
};

// ---- Level 3 flow: Abram rescues Lot (Genesis 14:12–20)
async function flow3() {
  G.t0 = now(); G.phase = 'cine'; G.stage = 'dan'; G.divided = false; G.seq = 0; document.body.classList.add('cine');
  // opening cinematic (STORY_L3.intro): Lot taken, the one that escaped, Abram arms his servants
  const home = ALLIES.map(a => a.pos.clone()); P.state = 'cine'; P.cineAnim = 'Idle_Loop'; MOSES.obj.visible = false;
  await playShots(STORY_L3.intro, INTRO3_SHOTS);
  cineClear(); P.obj.visible = true; P.state = 'idle'; P.cineAnim = null; P.pos.set(0, 0, 11); ground(P); P.yaw = Math.PI;
  ALLIES.forEach((a, i) => { a.obj.visible = true; if (home[i]) { a.pos.copy(home[i]); ground(a); } a.yaw = Math.PI; a.play('Idle_Loop'); });
  MOSES.obj.visible = true; MOSES.yaw = 1.25; G.cine = { pos: new THREE.Vector3(MOSES.pos.x + 2.9, MOSES.pos.y + 1.55, MOSES.pos.z + 0.7), look: MOSES.pos.clone().setY(MOSES.pos.y + 1.45).add(new THREE.Vector3(0, 0, -1.35)), snap: true };
  MOSES.play('Idle_Talking_Loop');
  await card(STORY_L3.counsel);
  MOSES.play('Idle_Loop'); MOSES.yaw = Math.PI * 0.92; G.cine = null; document.body.classList.remove('cine');
  await runWaves(0);
}
const INTRO3_SHOTS = {
  taken(s) {
    // the host of the east leads Lot away, bound, past their fires
    P.obj.visible = false; for (const a of ALLIES) a.obj.visible = false; MOSES.obj.visible = false;
    const x0 = -9.5, z0 = 1.5; const lot = cineActor('captive', 'lot', x0, z0, Math.PI, 'Walk_Loop', 1, 0.75);
    const g1 = cineActor('phil', 'e_phil', x0 - 1.1, z0 + 1.4, Math.PI, 'Walk_Loop', 1.02, 0.75), g2 = cineActor('phil', 'e_captain', x0 + 1.0, z0 - 1.2, Math.PI, 'Walk_Loop', 1.05, 0.75);
    const c1 = cineActor('captive', 'captive', x0 + 0.4, z0 + 2.6, Math.PI, 'Walk_Loop', 0.97, 0.7);
    const walkers = [lot, g1, g2, c1];
    camAt(x0 + 4.2, lot.pos.y + 1.55, z0 - 2.2, x0, lot.pos.y + 1.25, z0 - 1.5); SFX.horn();
    G.storyTick = (dt) => { for (const w of walkers) { w.pos.z -= dt * 1.05; ground(w); } G.cine.look.z -= dt * 1.05; G.cine.pos.z -= dt * 0.8; };
  },
  escaped(s) {
    // one that escaped runs through the dark to Abram
    for (const a of CINE.actors) a.obj.visible = false; P.obj.visible = true;
    P.pos.set(0, 0, 11); ground(P); P.yaw = Math.PI; P.cineAnim = 'Idle_Loop';
    const r = cineActor('captive', 'runner', 1.6, 3, Math.atan2(-1.0, 7), 'Sprint_Loop', 0.97, 0.9);
    camAt(1.1, P.pos.y + 1.85, 13.4, 0.6, P.pos.y + 1.35, 6);
    G.storyTick = (dt) => { const tx = 0.5 - r.pos.x, tz = 9.6 - r.pos.z, td = Math.hypot(tx, tz); if (td > 0.4) { r.pos.x += tx / td * 5 * dt; r.pos.z += tz / td * 5 * dt; ground(r); } else { r.play('Idle_Talking_Loop'); P.cineAnim = 'Idle_Talking_Loop'; } };
  },
  armed(s) {
    // Abram turns to his trained servants; torches are lit
    for (const a of CINE.actors) a.obj.visible = false;
    P.pos.set(0, 0, 11); ground(P); P.yaw = 0; P.cineAnim = 'Idle_Talking_Loop';
    ALLIES.forEach((a, i) => { const k = i - (ALLIES.length - 1) / 2; a.obj.visible = true; a.pos.set(k * 1.7, 0, 8.8 - Math.abs(k) * 0.6); ground(a); a.yaw = 0; a.play('Sword_Idle', { ts: 0.8 + i * 0.1 }); });
    camAt(0.9, P.pos.y + 1.95, 14.6, 0, P.pos.y + 1.35, 10.2); SFX.horn(); SFX.shout();
    G.storyTick = (dt) => { G.cine.pos.z -= dt * 0.7; };
  },
};
async function kingFight() { snapshotEconomy(`L${LEVEL}:king`);
  G.resumeWave = 3; G.phase = 'cine'; G.seq = 4; $('wave').textContent = 'CHEDORLAOMER KING OF ELAM'; document.body.classList.add('cine');
  P.state = 'cine'; P.pos.set(0, 0, 7); ground(P); P.yaw = Math.PI; G.divided = false;
  ALLIES.forEach((a, i) => { if (a.down) { a.down = false; a.hp = a.maxHp * 0.6; if (a.flame) a.flame.visible = true; } a.state = 'follow'; a.pos.set((i - (ALLIES.length - 1) / 2) * 1.6, 0, 9.5 + (i % 2) * 0.8); ground(a); a.yaw = Math.PI; a.play('Idle_Loop'); });
  const b = spawnKing(); LOG('boss_start'); $('bname').textContent = 'CHEDORLAOMER';
  G.cine = { follow: b, off: new THREE.Vector3(2.8, 1.9, 5.2), lookUp: 2.1, lookX: 1.7 };
  SFX.horn(); SFX.roar();
  await until(() => b.pos.z >= -14);
  b.play('Idle_Talking_Loop');
  await card({ who: 'CHEDORLAOMER · KING OF ELAM', text: 'The king who led the east against the cities of the plain comes out from his pavilion.', verse: '“With Chedorlaomer the king of Elam, and with Tidal king of nations, and Amraphel king of Shinar, and Arioch king of Ellasar; four kings with five.”', ref: 'GENESIS 14:9 (KJV)', tips: '<b>Moses:</b> His bronze turns light blows. <b>Dodge</b> his cleave and his charge. When he stumbles, a glow marks him: <b>strike hard</b> with sword or bow.', btn: 'FIGHT' });
  G.cine = null; document.body.classList.remove('cine'); P.state = 'idle'; b.state = 'stalk'; b.st = 0;
  $('boss-wrap').classList.remove('hidden'); $('wave').textContent = seqTag() + 'CHEDORLAOMER'; G.phase = 'play'; seqBanner(4);
}
async function chaseToHobah() {
  // the rout (Genesis 14:15): what is left of the host runs north; catch them before they reach the dark
  G.resumeWave = 4; G.stage = 'chase'; $('boss-wrap').classList.add('hidden'); seqBanner(5); $('wave').textContent = seqTag() + 'THE CHASE TO HOBAH';
  toast('“…and smote them, and pursued them unto Hobah, which is on the left hand of Damascus.”<i>GENESIS 14:15 (KJV)</i>', 4200); SFX.shout();
  const spots = [[-8, -6], [8, -8], [-3, -12], [12, -2], [-14, -10]];
  spots.forEach(([x, z], j) => { const e = spawnEnemy(j === 2 ? 'archer' : 'phil', x, z, 0); e.state = 'flee'; e.fleeing = true; e.fleeX = x * 0.6 + (Math.random() - 0.5) * 8; e.st = 0; e.obj.visible = true; e.hp = e.maxHp = e.maxHp * 0.6; e.speed = 2.6 + Math.random() * 0.4; });
  const t0 = now(); await until(() => G.enemies.every(e => !e.alive) || playerDown() || now() - t0 > 30);
  if (playerDown()) return;
  const caught = G.enemies.filter(e => !e.escaped && !e.alive).length; LOG('chase_done', { caught, escaped: G.enemies.filter(e => e.escaped).length });
  toast(caught ? `<b>${caught} of the fleeing host struck down.</b> The rest scatter into the night.` : '<b>The rest scatter into the night.</b>', 2600);
  await sleep(2200); if (playerDown()) return; await until(() => spoils.every(s => !s.live || s.t > 5) || playerDown()); if (playerDown()) return;
  await endingL3();
}
async function endingL3() { if (playerDown()) return;
  G.resumeWave = 4; G.phase = 'cine'; G.stage = 'end'; document.body.classList.add('cine'); prompt('');
  await fade(1); clearDead(); if (G.boss) { G.boss.remove(); scene.remove(G.boss.marker); G.boss = null; }
  // Lot, the people and the goods brought back; Melchizedek meets Abram with bread and wine
  P.state = 'cine'; P.pos.set(0, 0, 4); ground(P); P.yaw = Math.PI; P.cineAnim = 'Idle_Loop';
  ALLIES.forEach((a, i) => { a.state = 'follow'; a.down = false; a.pos.set(2.2 + i * 1.3, 0, 5.2 + (i % 2) * 0.8); ground(a); a.yaw = Math.PI; a.play('Idle_Loop'); if (a.flame) a.flame.visible = true; });
  (G.captives || []).forEach((c, i) => { c.leave = false; c.a.pos.set(-4.2 - i * 1.3, 0, 3.6 + i * 0.5); ground(c.a); c.a.yaw = 0; c.a.play('Idle_Loop'); });
  if (!MELCH) MELCH = new Actor('moses', 1.0, 'melch'); MELCH.obj.visible = true; MELCH.pos.set(0.4, 0, 1.1); ground(MELCH); MELCH.yaw = 0; MELCH.play('Idle_Talking_Loop');
  G.cine = { pos: new THREE.Vector3(3.6, hgt(3.6, 4) + 1.9, 6.6), look: new THREE.Vector3(0, hgt(0, 2) + 1.3, 1.8), snap: true };
  await sleep(250); await fade(0);
  await card({ who: 'THE GOODS BROUGHT BACK', text: 'Lot is free, and all that was taken is brought back.', verse: '“And he brought back all the goods, and also brought again his brother Lot, and his goods, and the women also, and the people.”', ref: 'GENESIS 14:16 (KJV)', btn: 'CONTINUE' });
  P.yaw = Math.PI; G.cine = { pos: new THREE.Vector3(-1.0, hgt(-1.0, 4.4) + 1.65, 4.4), look: MELCH.pos.clone().add(new THREE.Vector3(1.25, 1.45, 0)), snap: true };
  const ok = await card({ who: 'MELCHIZEDEK · KING OF SALEM', verse: '“And Melchizedek king of Salem brought forth bread and wine: and he was the priest of the most high God. And he blessed him, and said, Blessed be Abram of the most high God, possessor of heaven and earth: And blessed be the most high God, which hath delivered thine enemies into thy hand. And he gave him tithes of all.”', ref: 'GENESIS 14:18–20 (KJV)', btn: 'RECEIVE THE BLESSING', btn2: 'SKIP' });
  if (ok) { flashAt(P.pos.clone().setY(P.pos.y + 1.4), 5, 0.7, 0xfff0c0); SFX.angel(); await sleep(900); }
  MELCH.play('Idle_Loop'); winGame();
}

// ------------------------------------------------------------------ the lion in the pit (Level: Benaiah). Built from primitives, animated in code (no rig needed).
const LIONMAT = {};
function lionMats() {
  if (LIONMAT.fur) return LIONMAT;
  LIONMAT.fur = new THREE.MeshStandardMaterial({ color: 0xc08a4c, roughness: 0.92, metalness: 0, flatShading: true });
  LIONMAT.mane = new THREE.MeshStandardMaterial({ color: 0x5e3416, roughness: 1, metalness: 0, flatShading: true });
  LIONMAT.light = new THREE.MeshStandardMaterial({ color: 0xe0bc88, roughness: 0.95, metalness: 0, flatShading: true });
  LIONMAT.dark = new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.6, metalness: 0 });
  LIONMAT.eye = new THREE.MeshBasicMaterial({ color: 0xffb83a });
  return LIONMAT;
}
function shaggy(geo, amt, seed) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (hash(p.getX(i) * 9 + seed, p.getY(i) * 7 + p.getZ(i) * 5) - 0.5) * amt; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } geo.computeVertexNormals(); return geo; }
class Lion {
  constructor(scale = 1) {
    const M = lionMats(); this.isLion = true; this.scale = scale;
    const mk = (g, m, x, y, z, parent) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
    this.obj = new THREE.Group(); this.root = new THREE.Group(); this.obj.add(this.root); this.root.scale.setScalar(scale);
    const body = this.body = new THREE.Group(); this.root.add(body);
    mk(new THREE.SphereGeometry(0.5, 14, 10).scale(0.74, 0.7, 1.5), M.fur, 0, 0.92, -0.05, body);
    mk(new THREE.SphereGeometry(0.42, 12, 10).scale(0.88, 1, 1), M.fur, 0, 0.98, 0.5, body);
    mk(new THREE.SphereGeometry(0.38, 12, 10), M.fur, 0, 0.95, -0.62, body);
    mk(new THREE.SphereGeometry(0.3, 10, 8).scale(0.9, 0.6, 1.5), M.light, 0, 0.66, 0.05, body);
    mk(shaggy(new THREE.IcosahedronGeometry(0.56, 2).scale(1.0, 1.08, 0.9), 0.42, 3), M.mane, 0, 1.24, 0.82, body);
    mk(shaggy(new THREE.IcosahedronGeometry(0.4, 1).scale(0.9, 1.1, 1.0), 0.5, 7), M.mane, 0, 0.98, 0.72, body);
    const head = this.head = new THREE.Group(); head.position.set(0, 1.28, 1.05); body.add(head);
    mk(new THREE.SphereGeometry(0.27, 12, 10).scale(0.95, 0.95, 1.08), M.fur, 0, 0.02, 0.1, head);
    mk(new THREE.SphereGeometry(0.16, 10, 8).scale(1.05, 0.78, 1.15), M.light, 0, -0.08, 0.3, head);
    mk(new THREE.SphereGeometry(0.055, 8, 6).scale(1.2, 0.8, 1), M.dark, 0, -0.02, 0.45, head);
    for (const s of [-1, 1]) { mk(new THREE.SphereGeometry(0.03, 6, 4), M.eye, s * 0.1, 0.09, 0.3, head); mk(new THREE.SphereGeometry(0.07, 8, 6).scale(1, 1, 0.5), M.fur, s * 0.17, 0.24, 0.0, head); }
    this.jaw = new THREE.Group(); this.jaw.position.set(0, -0.13, 0.18); head.add(this.jaw);
    mk(new THREE.SphereGeometry(0.11, 8, 6).scale(1, 0.55, 1.4), M.light, 0, -0.02, 0.1, this.jaw);
    this.legs = [];
    for (const [x, z, front] of [[-0.22, 0.56, 1], [0.22, 0.56, 1], [-0.24, -0.6, 0], [0.24, -0.6, 0]]) {
      const hip = new THREE.Group(); hip.position.set(x, 0.92, z); body.add(hip);
      mk(new THREE.CylinderGeometry(0.12, 0.09, 0.5, 8).translate(0, -0.25, 0), M.fur, 0, 0, 0, hip);
      const knee = new THREE.Group(); knee.position.set(0, -0.48, 0); hip.add(knee);
      mk(new THREE.CylinderGeometry(0.08, 0.07, 0.36, 7).translate(0, -0.18, 0), M.fur, 0, 0, 0, knee);
      mk(new THREE.SphereGeometry(0.1, 8, 6).scale(1, 0.55, 1.35), M.light, 0, -0.38, 0.04, knee);
      this.legs.push({ hip, knee, front, side: x < 0 ? -1 : 1 });
    }
    const tail = this.tail = new THREE.Group(); tail.position.set(0, 1.02, -0.95); body.add(tail);
    mk(new THREE.CylinderGeometry(0.035, 0.025, 0.85, 6).rotateX(-1.1).translate(0, -0.2, -0.38), M.fur, 0, 0, 0, tail);
    mk(new THREE.SphereGeometry(0.08, 6, 5), M.mane, 0, -0.38, -0.76, tail);
    scene.add(this.obj);
    this.pos = this.obj.position; this.yaw = 0; this.vel = new THREE.Vector3(); this.state = 'wait'; this.st = 0; this.flash = 0; this.alive = true;
    this.curName = ''; this.mode = 'idle'; this.at = 0; this.t = Math.random() * 10; this.last = new THREE.Vector3(); this.spd = 0; this.leap = 0;
  }
  play(name, o = {}) {
    if (this.curName === name && !o.restart) return;
    this.curName = name; this.at = 0;
    this.mode = { Walk_Loop: 'walk', Sprint_Loop: 'run', Sword_Attack: 'pounce', Idle_Talking_Loop: 'roar', Hit_Head: 'hit', Death01: 'dead' }[name] || 'idle';
    if (this.mode === 'roar') SFX.roar();
  }
  dur() { return 2.1; }
  headPos(out) { return this.head.getWorldPosition(out); }
  handPos(out) { return this.head.getWorldPosition(out); }
  update(dt) {
    this.t += dt; this.at += dt; const t = this.t, m = this.mode, L = this.legs;
    const mv = Math.hypot(this.pos.x - this.last.x, this.pos.z - this.last.z) / Math.max(dt, 1e-4); this.last.copy(this.pos); this.spd += (mv - this.spd) * Math.min(1, dt * 8);
    let bodyY = 0, bodyP = 0, headP = 0, jaw = 0.05, fwd = 0, up = 0, tailS = 0.3;
    for (const g of L) { g.hip.rotation.x *= 0.8; g.knee.rotation.x *= 0.8; }
    if (m === 'walk' || m === 'run' || (m === 'idle' && this.spd > 0.6)) {
      const run = m === 'run' || this.spd > 4.5, w = run ? 13 : 3.2 + this.spd * 1.6, a = run ? 0.9 : 0.5;
      for (const g of L) { const ph = run ? (g.front ? 0 : Math.PI) + (g.side > 0 ? 0.35 : 0) : (g.front ? 0 : Math.PI) + (g.side > 0 ? Math.PI : 0); const s = Math.sin(t * w + ph); g.hip.rotation.x = s * a; g.knee.rotation.x = Math.max(0, -Math.cos(t * w + ph)) * (g.front ? -0.7 : 0.9); }
      bodyY = Math.abs(Math.sin(t * w)) * (run ? 0.12 : 0.04); bodyP = run ? Math.sin(t * w) * 0.12 : 0; tailS = run ? 0.1 : 0.4;
    } else if (m === 'idle') { bodyY = Math.sin(t * 2) * 0.012; headP = Math.sin(t * 0.7) * 0.08; }
    else if (m === 'roar') { const k = Math.min(1, this.at / 0.35); jaw = 0.05 + 0.55 * k * (0.8 + 0.2 * Math.sin(t * 30)); headP = -0.35 * k; bodyP = -0.08 * k; bodyY = 0.04 * k; }
    else if (m === 'pounce') {
      const T = this.slamT || 1.1, k = Math.min(1, this.st / T);
      if (k < 0.72) { const c = Math.min(1, k / 0.5); bodyY = -0.28 * c; bodyP = 0.12 * c; headP = 0.25 * c; jaw = 0.3; for (const g of L) { g.hip.rotation.x = g.front ? -0.45 * c : 0.7 * c; g.knee.rotation.x = g.front ? 0.9 * c : -1.1 * c; } tailS = 1.5; this.root.position.x = Math.sin(t * 40) * 0.02 * c; }
      else { const s = (k - 0.72) / 0.28; fwd = (this.leap || 3) * s; up = Math.sin(Math.PI * s) * 1.0; bodyP = -0.35 * Math.sin(Math.PI * s); jaw = 0.6; for (const g of L) { g.hip.rotation.x = g.front ? -1.25 : 1.0; g.knee.rotation.x = g.front ? -0.2 : 0.4; } }
    } else if (m === 'hit') { const k = Math.max(0, 1 - this.at / 0.5); bodyP = -0.2 * k; headP = -0.3 * k; jaw = 0.4 * k; if (this.at > 0.9) this.mode = 'idle'; }
    if (m === 'dead') { const k = Math.min(1, this.at / 0.8); this.root.rotation.z = k * k * 1.45; this.root.position.y = k * 0.28; jaw = 0.35; for (const g of L) { g.hip.rotation.x = (g.front ? -0.3 : 0.3) * k; } }
    else { this.root.rotation.z = 0; this.root.position.y = up; }
    this.root.position.z = fwd; if (m !== 'pounce') this.root.position.x = 0;
    this.body.position.y = bodyY; this.body.rotation.x = bodyP; this.head.rotation.x = headP; this.jaw.rotation.x = jaw;
    this.tail.rotation.x = Math.sin(t * 2.2) * 0.15; this.tail.rotation.y = Math.sin(t * 1.7) * tailS;
    this.obj.rotation.y = this.yaw;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 5);
    const fl = this.flash*(SETTINGS.flashReduction?0.2:1); LIONMAT.fur.emissive.setRGB(fl * 0.6, fl * 0.15, fl * 0.1); LIONMAT.mane.emissive.setRGB(fl * 0.4, fl * 0.1, fl * 0.05);
  }
  remove() { if(this._disposed)return; this._disposed=true; disposeOwned(this.obj); }
}

// ------------------------------------------------------------------ Benaiah's worlds: the winter highlands of Moab, and the pit in time of snow (2 Sam 23:20)
function hgtMoab(x, z) {
  const r = Math.hypot(x * 0.82, z * 1.05); let h = Math.max(0, r - 27); h = h * h * 0.022 + h * 0.3;
  h += fbm(x * 0.045 + 21, z * 0.045 + 5) * 1.6 + fbm(x * 0.16, z * 0.16) * 0.25;
  const rx = x + 40, rz = z + 30; h += Math.exp(-(rx * rx + rz * rz) / 260) * 12;
  return h;
}
function buildMoab() {
  const SS = THREE.MathUtils.smoothstep, CL = THREE.MathUtils.clamp;
  const grass = new THREE.Color(0.52, 0.47, 0.34), rock = new THREE.Color(0.48, 0.45, 0.43), snow = new THREE.Color(0.9, 0.92, 0.95), mud = new THREE.Color(0.4, 0.33, 0.25);
  buildGround((x, z, y, sl, c) => {
    c.copy(grass).lerp(mud, CL(fbm(x * 0.1 + 4, z * 0.1) * 0.8 + 0.2, 0, 1) * 0.4); c.lerp(rock, SS(sl, 0.6, 1.6));
    const s = fbm(x * 0.06 + 9, z * 0.06 + 2) + y * 0.05 - (sl > 1.4 ? 0.5 : 0); c.lerp(snow, SS(s, 0.05, 0.35) * 0.92);
  }, 0xb4b8c4);
  const B = [];
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + 0.2, r = 31 + (i % 3) * 3; B.push([Math.cos(a) * r, Math.sin(a) * r * 0.75, 1.3 + (i % 4) * 0.5]); }
  B.push([-17, -12, 1.1], [19, 9, 0.9], [-21, 10, 1.0], [15, -15, 0.8]);
  addBoulders(B, 0x8a8480);
  // the camp of Moab to the north: tents, standards and fires
  const lam = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  for (const [x, z, r] of [[-12, -26, 2.2], [-3, -29, 2.5], [7, -27, 2.1], [15, -24, 1.9]]) { const m = new THREE.Mesh(tentGeo(r, r * 1.2, 0x7a5a36, 0x3a2a1a, 8), lam); m.position.set(x, hgt(x, z) - 0.05, z); m.rotation.y = x * 0.7; m.castShadow = true; W.add(m); COL.push({ x, z, r: r * 0.9 }); }
  const pole = new THREE.MeshLambertMaterial({ color: 0x3a2a1a }), cloth = new THREE.MeshLambertMaterial({ color: 0x8a3a12, side: THREE.DoubleSide });
  for (const [x, z] of [[-8, -21], [10, -21]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4.2, 6), pole); p.position.set(x, hgt(x, z) + 2.1, z); W.add(p); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8), cloth); f.position.set(x + 0.58, hgt(x, z) + 3.6, z); W.add(f); }
  addFire(-6, hgt(-6, -23) + 0.1, -23, 1.1); addFire(4, hgt(4, -24) + 0.1, -24, 1.2);
}

// ---- Level 6 world: harvest fields before Bethlehem — the barley (1 Chr 11:13), the lentiles (2 Sam 23:11), the well by the gate (23:15), the hold to the south
function hgtBeth(x, z) {
  let h = fbm(x * 0.04 + 3, z * 0.04 + 8) * 1.2 + fbm(x * 0.15, z * 0.15) * 0.15;
  const r = Math.hypot(x * 0.85, z * 0.9); h += Math.max(0, r - 33) * Math.max(0, r - 33) * 0.014;
  h += Math.max(0, z - 15) * 0.22;   // the rise toward the hold
  return h;
}
let BETH = null;
function buildBeth() {
  const SS = THREE.MathUtils.smoothstep, CL = THREE.MathUtils.clamp, B = STORY_L6.barley, Lf = STORY_L6.lentiles, Wl = STORY_L6.well;
  const grass = new THREE.Color(0.56, 0.52, 0.32), dry = new THREE.Color(0.7, 0.6, 0.4), rock = new THREE.Color(0.52, 0.47, 0.4), gold = new THREE.Color(0.86, 0.7, 0.36), green = new THREE.Color(0.38, 0.5, 0.22), road = new THREE.Color(0.66, 0.56, 0.42);
  buildGround((x, z, y, sl, c) => {
    c.copy(grass).lerp(dry, CL(fbm(x * 0.08 + 2, z * 0.08) * 0.9 + 0.2, 0, 1) * 0.55); c.lerp(rock, SS(sl, 0.8, 2));
    c.lerp(gold, 1 - SS(Math.hypot(x - B.x, z - B.z), B.r - 0.6, B.r + 0.6)); c.lerp(green, 1 - SS(Math.hypot(x - Lf.x, z - Lf.z), Lf.r - 0.6, Lf.r + 0.6));
    c.lerp(road, (1 - SS(Math.abs(x), 1.2, 2.6)) * SS(z, -30, -14) * 0.6);
  }, 0xa89a7a);
  BETH = { t: 0 };
  // barley: one merged mesh of stalks with ears
  const rng = (() => { let s = 99; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const st = []; for (let i = 0; i < 260; i++) { const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * (B.r - 0.3), x = B.x + Math.cos(a) * r, z = B.z + Math.sin(a) * r, h = 0.75 + rng() * 0.35;
    st.push(new THREE.ConeGeometry(0.06, h, 3).translate(0, h / 2, 0).rotateZ((rng() - 0.5) * 0.3).translate(x, hgt(x, z), z)); }
  const bar = new THREE.Mesh(mergeGeometries(st), new THREE.MeshLambertMaterial({ color: 0xd8b35a, emissive: 0x3a2a10, flatShading: true })); W.add(bar);
  // lentiles: low green bushes
  const ls = []; for (let i = 0; i < 150; i++) { const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * (Lf.r - 0.3), x = Lf.x + Math.cos(a) * r, z = Lf.z + Math.sin(a) * r, s = 0.22 + rng() * 0.14;
    ls.push(new THREE.IcosahedronGeometry(s, 0).scale(1, 0.6, 1).translate(x, hgt(x, z) + s * 0.4, z)); }
  BETH.lentil = new THREE.Mesh(mergeGeometries(ls), new THREE.MeshLambertMaterial({ color: 0x5e8a34, emissive: 0x14200a, flatShading: true })); W.add(BETH.lentil);
  // field rings (shown during their sequence)
  const ringAt = (x, z, r, col) => { const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.18, r, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(x, hgt(x, z) + 0.08, z); m.visible = false; W.add(m); return m; };
  BETH.barleyRing = ringAt(B.x, B.z, B.r, 0xffd36a); BETH.lentilRing = ringAt(Lf.x, Lf.z, Lf.r, 0x9aff6a);
  // Bethlehem: the wall and the gate to the north, houses behind it
  const stone = new THREE.MeshLambertMaterial({ color: 0xbfa88a, flatShading: true }), dark = new THREE.MeshLambertMaterial({ color: 0x8a7458, flatShading: true });
  const gz = -27.5;
  for (const [x0, x1] of [[-40, -3.2], [3.2, 40]]) { const w = x1 - x0, m = new THREE.Mesh(new THREE.BoxGeometry(w, 4.2, 1.4), stone); m.position.set((x0 + x1) / 2, hgt((x0 + x1) / 2, gz) + 1.6, gz); m.castShadow = true; W.add(m); }
  for (const x of [-3.9, 3.9]) { const t = new THREE.Mesh(new THREE.BoxGeometry(2.2, 6, 2.2), stone); t.position.set(x, hgt(x, gz) + 2.6, gz); t.castShadow = true; W.add(t); }
  const lint = new THREE.Mesh(new THREE.BoxGeometry(6, 1, 1.6), dark); lint.position.set(0, hgt(0, gz) + 4.6, gz); W.add(lint);
  for (let i = 0; i < 9; i++) { const x = -22 + i * 5.5 + (i % 2) * 1.5, z = gz - 4 - (i % 3) * 2.5, s = 2.4 + (i % 3) * 0.6; const h = new THREE.Mesh(new THREE.BoxGeometry(s * 1.3, s, s), i % 2 ? stone : dark); h.position.set(x, hgt(x, z) + s / 2 + 1.2, z); W.add(h); }
  // the well of Bethlehem, which is by the gate
  const wx = Wl.x, wz = Wl.z, wy = hgt(wx, wz);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.85, 14, 1, true), new THREE.MeshLambertMaterial({ color: 0xa89478, side: THREE.DoubleSide, flatShading: true })); ring.position.set(wx, wy + 0.42, wz); ring.castShadow = true; W.add(ring);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.12, 5, 16).rotateX(Math.PI / 2), stone); lip.position.set(wx, wy + 0.86, wz); W.add(lip);
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.9, 14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a5a6a, roughness: 0.1, metalness: 0.3 })); water.position.set(wx, wy + 0.3, wz); W.add(water);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.0, 6), dark); p.position.set(wx + s * 1.05, wy + 1.0, wz); W.add(p); }
  const bar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 6).rotateZ(Math.PI / 2), dark); bar2.position.set(wx, wy + 1.95, wz); W.add(bar2);
  COL.push({ x: wx, z: wz, r: 1.15 });
  BETH.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 14, 14, 1, true).translate(0, 7, 0), new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); BETH.beam.position.set(wx, wy, wz); W.add(BETH.beam);
  // the hold (1 Chr 11:15 "to the rock"): boulders on the rise to the south
  addBoulders([[-6.5, 19, 1.7], [6.5, 19.5, 1.6], [-10, 16.5, 1.2], [10, 16, 1.1], [-2.5, 22, 2.0], [3.5, 22.5, 1.8], [-27, -8, 1.3], [27, 4, 1.1], [-25, 10, 1.0], [-19, -19, 0.9]], 0x9a8a74);
  // olive trees
  const trunk = new THREE.MeshLambertMaterial({ color: 0x5a4632 }), leaf = new THREE.MeshLambertMaterial({ color: 0x7a8a4a, emissive: 0x1a2010, flatShading: true });
  for (const [x, z] of [[-31, 0], [32, -8], [-33, 14], [34, 12], [22, 14], [-21, 14]]) { const y = hgt(x, z); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 2.2, 6).translate(0, 1.1, 0), trunk); t.position.set(x, y, z); t.castShadow = true; W.add(t); const c = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 5).scale(1.3, 0.8, 1.3), leaf); c.position.set(x, y + 2.7, z); c.castShadow = true; W.add(c); COL.push({ x, z, r: 0.45 }); }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // THE PHILISTINE GARRISON AT BETHLEHEM (2 Samuel 23:13–17) — GoT Overhaul
  // 300 Philistine raiders encircled along the foothills with war banners
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  {
    const bHelm = new THREE.CylinderGeometry(0.12, 0.12, 0.14, 6).translate(0, 1.76, 0);
    const bBody = new THREE.CylinderGeometry(0.18, 0.14, 0.72, 6).translate(0, 1.25, 0);
    const bSpear = new THREE.CylinderGeometry(0.02, 0.02, 3.2, 4).rotateZ(0.12).translate(0.24, 1.85, 0);
    const bShield = new THREE.CylinderGeometry(0.26, 0.26, 0.05, 6).rotateX(Math.PI / 2).translate(-0.25, 1.3, 0.12);
    const bGeo = mergeGeometries([bHelm.toNonIndexed(), bBody.toNonIndexed(), bSpear.toNonIndexed(), bShield.toNonIndexed()]);
    const bMat = new THREE.MeshStandardMaterial({ color: 0x6e2618, roughness: 0.75, metalness: 0.4 });
    const COUNT = LOWQ ? 100 : 300;
    const bInst = new THREE.InstancedMesh(bGeo, bMat, COUNT);
    bInst.castShadow = false; bInst.frustumCulled = false;
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3();
    let idx = 0;
    for (let row = 0; row < 2; row++) {
      const z0 = -44 - row * 3.5, n = LOWQ ? 25 : 75;
      for (let i = 0; i < n; i++) {
        if (idx >= COUNT) break;
        const t = (i / (n - 1)) - 0.5;
        const x = t * 140, z = z0 + Math.abs(t) * 8 + rng() * 2;
        qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI); sc.setScalar(0.9 + rng() * 0.22);
        m4.compose(new THREE.Vector3(x, hgt(x, z) - 0.05, z), qt, sc);
        bInst.setMatrixAt(idx++, m4);
      }
    }
    for (let row = 0; row < 2; row++) {
      const x0 = 42 + row * 3.5, n = LOWQ ? 18 : 50;
      for (let i = 0; i < n; i++) {
        if (idx >= COUNT) break;
        const t = (i / (n - 1)) - 0.5;
        const x = x0 + Math.abs(t) * 6 + rng() * 2, z = t * 90;
        qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI * 0.5); sc.setScalar(0.9 + rng() * 0.22);
        m4.compose(new THREE.Vector3(x, hgt(x, z) - 0.05, z), qt, sc);
        bInst.setMatrixAt(idx++, m4);
      }
    }
    bInst.count = idx; bInst.instanceMatrix.needsUpdate = true; W.add(bInst);
  }
}
function hgtPit(x, z) { return Math.abs(x) < PITH && Math.abs(z) < PITH ? 0 : PITD; }
function hgtPitShape(x, z) { const m = Math.max(Math.abs(x), Math.abs(z)); if (m < PITH + 0.4) return -0.6; const r = Math.hypot(x, z); return PITD + Math.max(0, r - 40) * Math.max(0, r - 40) * 0.01 + fbm(x * 0.05 + 3, z * 0.05) * 1.4 * Math.min(1, (m - PITH) / 8); }
// a rough rock face (faces +Z): layered strata, cracks and overhangs, snow caught on the ledges and the rim
function rockWallGeo(w, h, seed, rockC, snowC) {
  const SS = THREE.MathUtils.smoothstep, g = new THREE.PlaneGeometry(w, h, Math.ceil(w * 2.4), Math.ceil(h * 4)), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const strata = Math.sin(y * 5.2 + vnoise(x * 0.4 + seed, y * 0.3) * 3.0) * 0.08;
    const n = fbm(x * 0.45 + seed, y * 0.7) * 0.75 + vnoise(x * 2.2 + seed, y * 2.6) * 0.16 + strata;
    const ledge = SS(Math.sin(y * 2.6 + seed) , 0.75, 0.95) * 0.12;
    p.setZ(i, n + ledge - 0.35);
    const top = SS(y, h / 2 - 0.55, h / 2), up = ledge > 0.05 ? 0.6 : 0;
    c.copy(rockC).multiplyScalar(0.62 + n * 0.55 + strata).lerp(snowC, Math.max(top, up * 0.8, n > 0.62 ? 0.4 : 0)); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
function buildPit() {
  const snow = new THREE.Color(0.9, 0.92, 0.96), rockC = new THREE.Color(0.45, 0.42, 0.4), SS = THREE.MathUtils.smoothstep;
  HGT = hgtPitShape;
  buildGround((x, z, y, sl, c) => { c.copy(snow).lerp(rockC, SS(sl, 1.2, 3) * 0.6); c.multiplyScalar(0.92 + fbm(x * 0.2, z * 0.2) * 0.1); }, 0xc4cad6);
  HGT = hgtPit;
  // the floor of the pit: trodden snow over earth
  const fg = new THREE.PlaneGeometry(PITH * 2, PITH * 2, 28, 28).rotateX(-Math.PI / 2); const fp = fg.attributes.position, fc = new Float32Array(fp.count * 3), c = new THREE.Color();
  for (let i = 0; i < fp.count; i++) { const x = fp.getX(i), z = fp.getZ(i), e = Math.max(Math.abs(x), Math.abs(z)) / PITH; const n = fbm(x * 0.35 + 2, z * 0.35); c.copy(snow).lerp(new THREE.Color(0.52, 0.46, 0.4), THREE.MathUtils.clamp(0.55 - e * 0.5 + n * 0.5, 0, 0.8)); fp.setY(i, SS(e, 0.82, 1) * 0.35); fc.set([c.r, c.g, c.b], i * 3); }
  fg.setAttribute('color', new THREE.BufferAttribute(fc, 3)); fg.computeVertexNormals();
  const fm = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ vertexColors: true, map: detailTex() })); fm.receiveShadow = true; W.add(fm);
  // four walls of rough rock, faces inward only (the camera can sit outside the rim and look down through the back of a wall)
  const wm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, map: detailTex() });
  for (let k = 0; k < 4; k++) {
    const g = rockWallGeo(PITH * 2 + 0.6, PITD + 0.9, k * 13, rockC, snow);
    const m = new THREE.Mesh(g, wm); m.rotation.y = k * Math.PI / 2; const a = k * Math.PI / 2; m.position.set(-Math.sin(a) * PITH, (PITD + 0.9) / 2 - 0.45, -Math.cos(a) * PITH); m.receiveShadow = true; W.add(m);
  }
  // rocks, drifts, old bones, and the rope he went down by
  addBoulders([[-7.5, -7.8, 0.8], [8.2, 6.9, 0.7], [7.6, -8.4, 0.55], [-8.6, 7.4, 0.6]], 0x7a7470);
  const drift = new THREE.MeshLambertMaterial({ color: 0xeef2f8 });
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, x = Math.cos(a) * (PITH - 0.7), z = Math.sin(a) * (PITH - 0.7); const d = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.6, 0.4, 1.1), drift); d.position.set(THREE.MathUtils.clamp(x, -PITH + 0.6, PITH - 0.6), 0, THREE.MathUtils.clamp(z, -PITH + 0.6, PITH - 0.6)); d.rotation.y = a; d.receiveShadow = true; W.add(d); }
  const bone = new THREE.MeshLambertMaterial({ color: 0xdcd2bc });
  for (const [x, z, r] of [[-5, 8.6, 0.4], [-4.3, 8.9, 1.9], [6.3, -6.2, 1.1]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 5).rotateZ(Math.PI / 2), bone); b.position.set(x, 0.1, z); b.rotation.y = r; W.add(b); }
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, PITD + 0.6, 5), new THREE.MeshLambertMaterial({ color: 0x8a6a40 })); rope.position.set(2.5, (PITD + 0.6) / 2, PITH - 0.25); W.add(rope);
  buildSnow();

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // BLIZZARD & LION EYE-SHINE (2 Samuel 23:20) — GoT Snow Pit Overhaul
  // "…he went down also and slew a lion in the midst of a pit in time of snow:"
  // Howling blizzard snow (triple density), horizontal drift; two amber lion eyes
  // lurk in the dark corners of the pit until the beast charges.
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  {
    // Blizzard: much denser than the base snow, horizontal streak particles
    const BN = LOWQ ? 500 : 1400;
    const bp = new Float32Array(BN * 3);
    for (let i = 0; i < BN; i++) bp.set([(Math.random()-0.5)*34, Math.random()*14, (Math.random()-0.5)*34], i*3);
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3));
    const bcv = document.createElement('canvas'); bcv.width = bcv.height = 16;
    const bx = bcv.getContext('2d');
    // horizontal streak shape
    bx.fillStyle = 'rgba(255,255,255,0)'; bx.fillRect(0,0,16,16);
    const bgr = bx.createLinearGradient(0, 7, 16, 9);
    bgr.addColorStop(0,'rgba(255,255,255,0)'); bgr.addColorStop(0.5,'rgba(255,255,255,1)'); bgr.addColorStop(1,'rgba(255,255,255,0)');
    bx.fillStyle = bgr; bx.fillRect(0, 6, 16, 4);
    if (SNOW) {
      // Upgrade existing SNOW to blizzard density
      SNOW.material.size = 0.18;
      SNOW.material.opacity = 0.95;
    }
    const blizz = new THREE.Points(bg, new THREE.PointsMaterial({ size: 0.6, map: new THREE.CanvasTexture(bcv), transparent: true, opacity: 0.55, depthWrite: false, color: 0xdce8ff }));
    blizz.frustumCulled = false; blizz.userData.fall = 8; W.add(blizz);
    // Store for updateSnow (we'll update it via SNOW_BLIZZ)
    if (window) window._elahBlizz = blizz; // accessible from updateSnow via global

    // ── Lion eye-shine: two amber point lights in opposite corners ──────────
    // They pulse slowly to simulate a living beast crouching in the dark.
    // Visible before the lion charges; hidden once the lion dies.
    const eye1 = new THREE.PointLight(0xffa020, 2.2, 5.5, 2); eye1.position.set(-PITH + 1.6, 1.2, -PITH + 1.6); W.add(eye1);
    const eye2 = new THREE.PointLight(0xffa020, 2.2, 5.5, 2); eye2.position.set(-PITH + 2.0, 1.2, -PITH + 1.9); W.add(eye2);

    // ── Rim ice: faint blue-white point lights on the pit rim ────────────────
    if (!LOWQ) {
      for (const [ex, ez] of [[PITH, 0], [-PITH, 0], [0, PITH], [0, -PITH]]) {
        const el = new THREE.PointLight(0xaad8ff, 1.5, 12, 2); el.position.set(ex * 0.9, 0.5, ez * 0.9); W.add(el);
      }
    }

    // Store state for updateSnow to use
    if (!window._pitGot) window._pitGot = {};
    window._pitGot.eye1 = eye1; window._pitGot.eye2 = eye2; window._pitGot.blizz = blizz;
  }
}
let SNOW = null;
function buildSnow() {
  const n = LOWQ ? 260 : 620, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([(Math.random() - 0.5) * 34, Math.random() * 14, (Math.random() - 0.5) * 34], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  SNOW = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.13, map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.9, depthWrite: false, color: 0xffffff }));
  SNOW.frustumCulled = false; W.add(SNOW);
}
function updateSnow(dt) {
  if (!SNOW || !SNOW.parent) return; const p = SNOW.geometry.attributes.position, t = now();
  for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * (1.1 + (i % 5) * 0.12); if (y < 0) y += 14; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t * 0.8 + i) * dt * 0.25); }
  p.needsUpdate = true;
  // Blizzard streak particles: fall fast + strong horizontal drift (howling wind)
  const blizz = window._elahBlizz;
  if (blizz && blizz.parent) {
    const bp = blizz.geometry.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      let y = bp.getY(i) - dt * (6 + (i % 7) * 0.5); if (y < 0) y += 14; bp.setY(i, y);
      bp.setX(i, bp.getX(i) + dt * (3.5 + Math.sin(t * 1.2 + i * 0.3) * 1.5)); // howl right
      let bx2 = bp.getX(i); if (bx2 > 17) bx2 -= 34; bp.setX(i, bx2);
    }
    bp.needsUpdate = true;
  }
  // Lion eye pulse
  const pg = window._pitGot;
  if (pg && pg.eye1) { const pulse = 1.6 + Math.sin(t * 2.3) * 0.6 + Math.sin(t * 5.1) * 0.3; pg.eye1.intensity = pulse; pg.eye2.intensity = pulse * 0.9; }
}

// ---- Level: Benaiah (2 Sam 23:20–23; 1 Chr 11:22–25). Story and tuning are in STORY_L4 at the top of this file.
async function flow4() {
  G.t0 = now(); G.phase = 'cine'; G.stage = 'moab'; G.seq = 0; document.body.classList.add('cine');
  P.state = 'cine'; P.cineAnim = 'Idle_Loop'; MOSES.obj.visible = false;
  await playShots(STORY_L4.intro, INTRO4_SHOTS);
  cineClear(); if (SNOW && WORLD === 'moab') { W.remove(SNOW); SNOW = null; }
  P.obj.visible = true; P.state = 'idle'; P.cineAnim = null; P.pos.set(0, 0, 10); ground(P); P.yaw = Math.PI;
  MOSES.obj.visible = true; MOSES.yaw = 1.25; G.cine = { pos: new THREE.Vector3(MOSES.pos.x + 2.9, MOSES.pos.y + 1.55, MOSES.pos.z + 0.7), look: MOSES.pos.clone().setY(MOSES.pos.y + 1.45).add(new THREE.Vector3(0, 0, -1.35)), snap: true };
  MOSES.play('Idle_Talking_Loop');
  await card(STORY_L4.counsel);
  MOSES.play('Idle_Loop'); MOSES.yaw = Math.PI * 0.92; G.cine = null; document.body.classList.remove('cine');
  await runWaves(0);
}
const INTRO4_SHOTS = {
  moab(s) {
    // the two lionlike men of Moab stand out before their host
    P.obj.visible = false; MOSES.obj.visible = false;
    const a = cineActor('captain', 'lionman', -1.3, -9, 0.15, 'Idle_Talking_Loop', 1.22, 0.8), b = cineActor('captain', 'lionman', 1.4, -9.6, -0.2, 'Sword_Idle', 1.24, 0.9);
    for (let i = 0; i < 4; i++) cineActor('phil', 'm_phil', -4.5 + i * 3, -13.5 - (i % 2), 0, 'Sword_Idle', 1, 0.8 + i * 0.1);
    camAt(0.4, a.pos.y + 1.0, -3.4, 0, a.pos.y + 2.2, -9.2); SFX.horn(); SFX.roar();
    G.storyTick = (dt) => { G.cine.pos.z += dt * 0.7; };
  },
  pit(s) {
    // he went down into a pit in time of snow; the lion turns on him
    for (const a of CINE.actors) a.obj.visible = false;
    const px = 18, pz = 12, lam = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, emissive: 0x1a1816, map: detailTex() });
    for (const [x, z, ry] of [[px, pz - 4.2, 0], [px - 4.2, pz, Math.PI / 2], [px + 4.2, pz, -Math.PI / 2]]) { const m = new THREE.Mesh(rockWallGeo(9, 4.5, x + z, new THREE.Color(0.5, 0.47, 0.44), new THREE.Color(0.9, 0.92, 0.96)), lam); m.position.set(x, hgt(px, pz) + 1.6, z); m.rotation.y = ry; W.add(m); CINE.objs.push(m); }
    const fl = new THREE.Mesh(new THREE.CircleGeometry(4.6, 18).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe8ecf2 })); fl.position.set(px, hgt(px, pz) + 0.06, pz); W.add(fl); CINE.objs.push(fl);
    const L = new Lion(1); L.pos.set(px, hgt(px, pz) + 0.06, pz - 1.4); L.yaw = 0.2; L.play('Idle_Talking_Loop'); CINE.actors.push(L);
    P.obj.visible = true; P.pos.set(px + 0.3, hgt(px, pz) + 0.06, pz + 1.9); P.yaw = Math.PI + 0.1; P.cineAnim = 'Sword_Idle';
    if (!SNOW) { buildSnow(); } SNOW.position.set(px, hgt(px, pz), pz);
    camAt(px + 2.4, hgt(px, pz) + 5.6, pz + 6.4, px, hgt(px, pz) + 0.9, pz - 0.4);
    G.storyTick = (dt) => { G.cine.pos.y -= dt * 0.6; };
  },
  egypt(s) {
    // an Egyptian, five cubits high, with a spear like a weaver's beam; Benaiah goes down to him with a staff
    for (const a of CINE.actors) a.obj.visible = false; if (SNOW) SNOW.visible = false;
    const e = cineActor('goliath', 'egypt', -0.4, -4.2, 0, 'Walk_Loop', STORY_L4.egypt.scale, 0.7);
    P.obj.visible = true; P.pos.set(1.1, 0, 1.2); ground(P); P.yaw = Math.PI; P.cineAnim = 'Idle_Loop';
    // low and to Benaiah's left: the Egyptian fills the frame, his full height and spear clear of Benaiah's head
    camAt(-2.9, P.pos.y + 0.55, 4.6, -0.9, e.pos.y + 3.0, -4.2); SFX.roar();
    G.storyTick = (dt) => { e.pos.z += dt * 0.9; ground(e); G.cine.look.z += dt * 0.9; };
  },
};
function bossMarker(b, s) { b.marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: FX.flashTex, color: 0xffd060, transparent: true, depthTest: false, blending: THREE.AdditiveBlending })); b.marker.scale.setScalar(s); b.marker.renderOrder = 30; b.marker.visible = false; scene.add(b.marker); }
function spawnLion() {
  const S = STORY_L4.lion, b = new Lion(S.scale); b.isBoss = true; b.radius = 0.9; b.summoned = true; b.slamOff = S.leap; b.leap = S.leap; b.slamR = S.ring;
  b.winK = S.win; b.openK = S.open; b.pos.set(0, 0, -5); b.yaw = 0; b.maxHp = b.hp = S.hp; b.state = 'wait'; b.st = 0; b.chargeCd = 2.5; b.atkCd = 1.2; b.play('Idle_Loop'); G.boss = b; bossMarker(b, 0.9);
  return b;
}
function spawnEgyptian() {
  const S = STORY_L4.egypt, b = new Actor('goliath', S.scale, 'egypt'); b.isBoss = true; b.isEgypt = true; b.radius = 0.85; b.summoned = true; b.slamOff = 2.3; b.slamR = 2.9;
  b.winK = S.win; b.openK = S.open; b.pos.set(0, 0, -27); ground(b); b.yaw = 0; b.maxHp = b.hp = S.hp; b.state = 'intro'; b.st = 0; b.chargeCd = 3.5; b.atkCd = 1.5;
  b.play('Walk_Loop', { ts: 0.75 }); G.boss = b; bossMarker(b, 1.1);
  return b;
}
function benaiahWeapon(spear) {
  if (!P || !P.weapon) return;
  if (!P.staffGeo) { P.staffGeo = P.weapon.geometry; P.staffMat = P.weapon.material; }
  if (spear) { P.weapon.geometry = mergeGeometries(G_spear(2.5, 0.04, 0.42)); P.weapon.material = MAT.iron; P.hasSpear = true; }
  else { if (P.hasSpear) P.weapon.geometry.dispose(); P.weapon.geometry = P.staffGeo; P.weapon.material = P.staffMat; P.hasSpear = false; }
}
function disarmEgyptian(b) {
  b.disarmed = true; if (b.weapon) b.weapon.visible = false; benaiahWeapon(true); LOG('disarm');
  G.slow = 0.3; G.slowT = 1.2; SFX.clang(); SFX.shout(); shake(0.5); flashAt(P.pos.clone().setY(P.pos.y + 1.4), 3.5, 0.35, 0xfff0c0);
  toast('“…and plucked the spear out of the Egyptian’s hand…”<i>2 SAMUEL 23:21 (KJV)</i> <b>Now strike with his own spear!</b>', 4200);
}
async function pitFight() { snapshotEconomy(`L${LEVEL}:pit`);
  const S = STORY_L4; G.resumeWave = 3; G.phase = 'cine'; G.seq = 2; G.stage = 'pit'; document.body.classList.add('cine'); prompt('');
  await fade(1); clearDead(); if (G.boss) { G.boss.remove(); scene.remove(G.boss.marker); G.boss = null; } for (const s of spoils) { s.live = false; s.m.visible = false; }
  buildWorld('pit'); MOSES.obj.visible = false; benaiahWeapon(false);
  P.state = 'cine'; P.pos.set(0, 0, 6.5); ground(P); P.yaw = Math.PI; P.cineAnim = 'Sword_Idle';
  const b = spawnLion(); LOG('boss_start'); $('bname').textContent = 'THE LION';
  G.cine = { pos: new THREE.Vector3(3.4, 5.8, 10.5), look: new THREE.Vector3(0, 0.9, -1.5), snap: true };
  await sleep(200); await fade(0); b.play('Idle_Talking_Loop'); shake(0.3);
  await card(S.lion.card);
  b.play('Idle_Loop'); G.cine = null; document.body.classList.remove('cine'); P.state = 'idle'; P.cineAnim = null; b.state = 'stalk'; b.st = 0; CAM.yaw = 0;
  $('boss-wrap').classList.remove('hidden'); G.phase = 'play'; seqBanner(2); $('wave').textContent = seqTag() + 'THE LION IN THE PIT';
}
async function egyptFight() { snapshotEconomy(`L${LEVEL}:egypt`);
  const S = STORY_L4; G.resumeWave = 4; G.phase = 'cine'; G.seq = 3; G.stage = 'egypt'; document.body.classList.add('cine'); prompt('');
  await fade(1); if (G.boss) { G.boss.remove(); scene.remove(G.boss.marker); G.boss = null; } clearDead();
  buildWorld('moab'); MOSES.obj.visible = false; benaiahWeapon(false); $('boss-wrap').classList.add('hidden');
  P.state = 'cine'; P.pos.set(0, 0, 8); ground(P); P.yaw = Math.PI; P.cineAnim = null; P.play('Idle_Loop');
  const b = spawnEgyptian(); LOG('boss_start'); $('bname').textContent = 'THE EGYPTIAN';
  G.cine = { follow: b, off: new THREE.Vector3(3.4, 2.0, 6.2), lookUp: 3.0 };
  await sleep(200); await fade(0); SFX.horn();
  await until(() => b.pos.z >= -14);
  b.play('Idle_Talking_Loop');
  await card(S.egypt.card);
  G.cine = null; document.body.classList.remove('cine'); P.state = 'idle'; b.state = 'stalk'; b.st = 0; CAM.yaw = 0;
  $('boss-wrap').classList.remove('hidden'); G.phase = 'play'; seqBanner(3); $('wave').textContent = seqTag() + 'THE EGYPTIAN';
}
async function endingL4() {
  G.resumeWave = 4; G.phase = 'cine'; G.stage = 'end'; document.body.classList.add('cine'); prompt('');
  await sleep(600); await fade(1); clearDead(); if (G.boss) { G.boss.remove(); scene.remove(G.boss.marker); G.boss = null; } $('boss-wrap').classList.add('hidden');
  P.state = 'cine'; P.pos.set(0, 0, 4); ground(P); P.yaw = 0; P.cineAnim = 'Idle_Loop';
  G.cine = { pos: new THREE.Vector3(1.3, P.pos.y + 1.75, 6.6), look: P.pos.clone().setY(P.pos.y + 1.5), snap: true };
  await sleep(250); await fade(0);
  await card(STORY_L4.end);
  winGame();
}

// ------------------------------------------------------------------ Level: Deborah and Barak (Judges 4–5). Story and tuning: STORY_L5 at the top of this file.
function hgtKishon(x, z) {
  let h = fbm(x * 0.035 + 7, z * 0.035 + 2) * 1.3 + fbm(x * 0.14, z * 0.14) * 0.2;
  const r = Math.hypot(x * 0.85, z); h += Math.max(0, r - 34) * Math.max(0, r - 34) * 0.012;
  const tx = x + 62, tz = z + 74; h += Math.max(0, 1 - Math.hypot(tx, tz) / 52) ** 1.6 * 46;   // mount Tabor, the rounded mountain to the north-west
  const rz = z - KISHON_Z(x); h -= Math.exp(-rz * rz / 18) * 1.6;                                 // the river Kishon
  return h;
}
const KISHON_Z = (x) => -27 + Math.sin(x * 0.04) * 3;
let KISHON = null;
function buildKishon() {
  const SS = THREE.MathUtils.smoothstep, CL = THREE.MathUtils.clamp;
  const grass = new THREE.Color(0.46, 0.5, 0.28), dry = new THREE.Color(0.62, 0.56, 0.38), rock = new THREE.Color(0.5, 0.46, 0.4), mud = new THREE.Color(0.36, 0.3, 0.22);
  buildGround((x, z, y, sl, c) => {
    c.copy(grass).lerp(dry, CL(fbm(x * 0.08 + 1, z * 0.08) * 0.9 + 0.2, 0, 1) * 0.6); c.lerp(rock, SS(sl, 0.8, 2));
    const rz = z - KISHON_Z(x); c.lerp(mud, Math.exp(-rz * rz / 30) * 0.8);
  }, 0x8a9a9a);
  addBoulders([[-27, -6, 1.3], [28, 4, 1.1], [-24, 12, 1.0], [25, -14, 1.2], [-12, 15, 0.8], [17, 15, 0.9]], 0x8a8276);
  // the river: a long ribbon of water that the flood raises
  const wg = new THREE.PlaneGeometry(420, 9, 140, 1).rotateX(-Math.PI / 2); const wp = wg.attributes.position;
  for (let i = 0; i < wp.count; i++) wp.setZ(i, wp.getZ(i) + KISHON_Z(wp.getX(i)));
  const water = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: 0x46606a, roughness: 0.12, metalness: 0.3, transparent: true, opacity: 0.86 })); water.position.y = -0.55; W.add(water);
  // acacias on the plain
  const trunk = new THREE.MeshLambertMaterial({ color: 0x4a3626 }), leaf = new THREE.MeshLambertMaterial({ color: 0x6e8a3c, emissive: 0x1a2210, flatShading: true });
  for (const [x, z] of [[-32, 2], [33, -6], [-20, -20], [21, -21], [-36, 16], [38, 14]]) { const y = hgt(x, z); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 3, 6).translate(0, 1.5, 0), trunk); t.position.set(x, y, z); t.castShadow = true; W.add(t); const c = new THREE.Mesh(new THREE.SphereGeometry(1.8, 8, 5).scale(1.4, 0.45, 1.4), leaf); c.position.set(x, y + 3.2, z); c.castShadow = true; W.add(c); COL.push({ x, z, r: 0.4 }); }
  // the tent of Jael, the wife of Heber the Kenite (Judges 4:17)
  const lam = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }); const tp = STORY_L5.tent;
  const tent = new THREE.Mesh(tentGeo(2.0, 2.4, 0x8a6a46, 0xc8aa78, 8), lam); tent.position.set(tp.x, hgt(tp.x, tp.z) - 0.05, tp.z); tent.rotation.y = 0.6; tent.castShadow = true; W.add(tent); COL.push({ x: tp.x, z: tp.z, r: 1.6 });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 14, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.position.set(tp.x, hgt(tp.x, tp.z) + 7, tp.z + 2.2); W.add(beam);
  KISHON = { water, tent, beam, flood: 0 };

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // HOST OF SISERA AT MOUNT TABOR / KISHON (Judges 4:13 & 5:20–21) — GoT Storm
  // "The stars in their courses fought against Sisera. The river of Kishon swept them away."
  // 320 Canaanite spearmen on the ridge; driving rain; lightning flashes
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  {
    // Soldier silhouette: Canaanite — taller cone helmet, long cloak, spear
    const kHelm  = new THREE.CylinderGeometry(0.09, 0.11, 0.22, 6).translate(0, 1.86, 0);
    const kBody  = new THREE.CylinderGeometry(0.17, 0.14, 0.76, 6).translate(0, 1.28, 0);
    const kSpear = new THREE.CylinderGeometry(0.02, 0.015, 3.4, 4).rotateZ(0.1).translate(0.24, 1.95, 0);
    const kCloak = new THREE.CylinderGeometry(0.21, 0.26, 0.6, 7).translate(0, 0.98, 0);
    const kGeo   = mergeGeometries([kHelm.toNonIndexed(), kBody.toNonIndexed(), kSpear.toNonIndexed(), kCloak.toNonIndexed()]);
    // Iron-grey Canaanite palette
    const kMat   = new THREE.MeshStandardMaterial({ color: 0x3a4a3a, roughness: 0.8, metalness: 0.45 });

    const COUNT  = LOWQ ? 110 : 320;
    const kInst  = new THREE.InstancedMesh(kGeo, kMat, COUNT);
    kInst.castShadow = false; kInst.frustumCulled = false;
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3();
    let iIdx = 0;
    const placeK = (x, z, ry, s) => {
      if (iIdx >= COUNT) return;
      qt.setFromAxisAngle(new THREE.Vector3(0,1,0), ry); sc.setScalar(s);
      m4.compose(new THREE.Vector3(x, hgt(x,z) - 0.05, z), qt, sc);
      kInst.setMatrixAt(iIdx++, m4);
    };
    // North ridge (Canaanite advance from Harosheth-hagoyim): z = -38 to -65
    for (let row = 0; row < 2; row++) {
      const r0 = 38 + row * 3.0, n = LOWQ ? 28 : 80;
      for (let i = 0; i < n; i++) { const t = (i/(n-1))-0.5; placeK(t*140, -(r0+Math.abs(t)*7+rng()*2-1), Math.PI, 0.88+rng()*0.24); }
    }
    // East flank: x = +38 to +62
    for (let row = 0; row < 2; row++) {
      const r0 = 36 + row * 2.8, n = LOWQ ? 16 : 46;
      for (let i = 0; i < n; i++) { const t = (i/(n-1))-0.5; placeK(r0+Math.abs(t)*6+rng()*2, t*90, -Math.PI*0.5, 0.88+rng()*0.24); }
    }
    // West flank
    for (let row = 0; row < 2; row++) {
      const r0 = 36 + row * 2.8, n = LOWQ ? 16 : 46;
      for (let i = 0; i < n; i++) { const t = (i/(n-1))-0.5; placeK(-(r0+Math.abs(t)*6+rng()*2), t*90, Math.PI*0.5, 0.88+rng()*0.24); }
    }
    kInst.count = iIdx; kInst.instanceMatrix.needsUpdate = true; W.add(kInst);

    // ── Iron chariots silhouette line on north horizon ──────────────────────
    // 8 static chariot-shaped boxes behind the soldier front line
    const carMat = new THREE.MeshStandardMaterial({ color: 0x2a3030, roughness: 0.75, metalness: 0.65 });
    const carGeo = mergeGeometries([
      new THREE.BoxGeometry(1.6, 0.7, 0.9).translate(0, 1.0, 0).toNonIndexed(),
      new THREE.TorusGeometry(0.52, 0.06, 5, 12).rotateY(Math.PI/2).translate(-0.76, 0.6, 0).toNonIndexed(),
      new THREE.TorusGeometry(0.52, 0.06, 5, 12).rotateY(Math.PI/2).translate(0.76, 0.6, 0).toNonIndexed(),
    ]);
    for (let i = 0; i < 8; i++) {
      const cx = -42 + i * 12, cz = -55 - (i % 3) * 4;
      const cm = new THREE.Mesh(carGeo, carMat); cm.position.set(cx, hgt(cx, cz) + 0.6, cz); W.add(cm);
    }

    // ── Driving rain layer (40° diagonal for wind effect) ───────────────────
    const rain = buildPrecip('rain');
    rain.material.size = 0.65;
    rain.material.opacity = 0.72;
    rain.rotation.z = -0.65; // 40° tilt — driving west wind before the flood
    rain.position.set(0, 0, 0);
    rain.visible = true;
    W.add(rain);
    if (!KISHON.rain) KISHON.rain = rain;

    // ── Lightning state for updateKishon ────────────────────────────────────
    KISHON.lightning = new THREE.PointLight(0xe8f4ff, 0, 300, 1.2);
    KISHON.lightning.position.set(0, 50, -30); W.add(KISHON.lightning);
    KISHON.lightningT = 3 + Math.random() * 4; // seconds until first bolt
  }
}
function buildPrecip(kind) {
  const rain = kind === 'rain', n = rain ? (LOWQ ? 420 : 900) : (LOWQ ? 260 : 620), p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([(Math.random() - 0.5) * 34, Math.random() * 14, (Math.random() - 0.5) * 34], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d');
  if (rain) { const gr = x.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, 'rgba(220,235,255,0)'); gr.addColorStop(1, 'rgba(220,235,255,1)'); x.fillStyle = gr; x.fillRect(15, 0, 2, 32); }
  else { const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32); }
  const m = new THREE.Points(g, new THREE.PointsMaterial({ size: rain ? 0.5 : 0.13, map: new THREE.CanvasTexture(cv), transparent: true, opacity: rain ? 0.8 : 0.9, depthWrite: false, color: 0xffffff }));
  m.frustumCulled = false; m.userData.fall = rain ? 16 : 1.1; return m;
}
// ---- the chariots of iron (Judges 4:3, 13): two horses, an iron car, a driver; built in code
const HORSEMAT = {};
class Chariot {
  constructor() {
    if (!HORSEMAT.coat) { HORSEMAT.coat = new THREE.MeshStandardMaterial({ color: 0x4a2e1c, roughness: 0.8, flatShading: true }); HORSEMAT.dark = new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.9 }); HORSEMAT.iron = new THREE.MeshStandardMaterial({ color: 0x5c6066, roughness: 0.42, metalness: 0.75, flatShading: true }); HORSEMAT.wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2e, roughness: 0.85 }); }
    const M = HORSEMAT, g = this.obj = new THREE.Group(); this.root = g; scene.add(g);
    const mk = (geo, m, x, y, z, parent = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
    this.legs = [];
    for (const hx of [-0.42, 0.42]) {
      mk(new THREE.SphereGeometry(0.5, 10, 8).scale(0.62, 0.66, 1.25), M.coat, hx, 1.32, 1.95);
      mk(new THREE.CylinderGeometry(0.13, 0.2, 0.75, 8).rotateX(-0.75), M.coat, hx, 1.72, 2.55);
      mk(new THREE.BoxGeometry(0.17, 0.2, 0.52).rotateX(0.55), M.coat, hx, 1.98, 2.85);
      mk(new THREE.BoxGeometry(0.05, 0.3, 0.5).rotateX(-0.75), M.dark, hx, 1.9, 2.5);
      mk(new THREE.CylinderGeometry(0.05, 0.02, 0.6, 5).rotateX(0.5), M.dark, hx, 1.2, 1.25);
      for (const [lz, f] of [[2.45, 1], [1.5, 0]]) for (const s of [-1, 1]) { const hip = new THREE.Group(); hip.position.set(hx + s * 0.15, 1.15, lz); g.add(hip); mk(new THREE.CylinderGeometry(0.07, 0.05, 1.05, 6).translate(0, -0.52, 0), M.coat, 0, 0, 0, hip); mk(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 6), M.dark, 0, -1.08, 0, hip); this.legs.push({ hip, ph: (f ? 0 : Math.PI) + (s > 0 ? 0.5 : 0) + (hx > 0 ? 0.25 : 0) }); }
    }
    mk(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 6).rotateX(Math.PI / 2), M.wood, 0, 0.95, 1.2);
    mk(new THREE.BoxGeometry(1.3, 0.72, 0.95), M.iron, 0, 0.98, 0);
    mk(new THREE.BoxGeometry(1.36, 0.06, 1.0), M.wood, 0, 0.62, 0);
    this.wheels = [];
    for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * 0.78, 0.58, -0.05); g.add(w); mk(new THREE.TorusGeometry(0.54, 0.055, 6, 18).rotateY(Math.PI / 2), M.iron, 0, 0, 0, w); for (let k = 0; k < 6; k++) { const sp = mk(new THREE.BoxGeometry(0.04, 1.02, 0.04), M.wood, 0, 0, 0, w); sp.rotation.x = k * Math.PI / 6; } this.wheels.push(w); }
    this.driver = new Actor('phil', 1, 'canaan'); g.add(this.driver.obj); this.driver.pos.set(0, 0.62, -0.05); this.driver.yaw = 0; this.driver.play('Sword_Idle');
    this.pos = g.position; this.yaw = 0; this.t = Math.random() * 10; this.spd = 0; this.state = 'wait';
  }
  update(dt) {
    this.t += dt; const run = this.spd > 0.5, w = 4 + this.spd * 0.9;
    for (const L of this.legs) L.hip.rotation.x = run ? Math.sin(this.t * w + L.ph) * 0.75 : L.hip.rotation.x * 0.85;
    for (const wh of this.wheels) wh.rotation.x += this.spd * dt / 0.54;
    this.obj.rotation.y = this.yaw; if (this.driver.obj.visible) this.driver.update(dt);
  }
  remove() { if(this._disposed)return; this._disposed=true; disposeOwned(this.obj); }
}
const CH = { list: [], lanes: [] };
function clearChariots() { for (const c of CH.list) { c.remove(); if (c.lane) disposeOwned(c.lane); } CH.list.length = 0; CH.active = false; CH.mud = false; }
function laneMesh() { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); m.renderOrder = 5; scene.add(m); return m; }
function launchChariot(c, mud) {
  // a straight run across the field, warned by a red lane on the ground first
  const S = STORY_L5.chariots, side = Math.random() < 0.5 ? -1 : 1, z0 = THREE.MathUtils.clamp(P.pos.z - 1.5 - Math.random() * 5, ARENA.z0 + 3, ARENA.z1 - 3), z1 = THREE.MathUtils.clamp(P.pos.z - 1 - Math.random() * 4, ARENA.z0 + 3, ARENA.z1 - 3);
  c.a = new THREE.Vector3(side * 38, 0, z0); c.b = new THREE.Vector3(-side * 38, 0, z1); c.dir = c.b.clone().sub(c.a).normalize(); c.len = c.a.distanceTo(c.b);
  c.pos.copy(c.a); c.pos.y = hgt(c.a.x, c.a.z); c.yaw = Math.atan2(c.dir.x, c.dir.z); c.d = 0; c.state = 'warn'; c.st = 0; c.hitP = false; for (const a of ALLIES) if (a.chHit === c) a.chHit = null; c.mud = !!mud; c.obj.visible = true; c.driver.obj.visible = true; c.stuckAt = mud ? c.len * (0.42 + Math.random() * 0.16) : 1e9;
  if (!c.lane) c.lane = laneMesh(); const mid = c.a.clone().lerp(c.b, 0.5); c.lane.position.set(mid.x, hgt(mid.x, mid.z) + 0.08, mid.z); c.lane.rotation.y = c.yaw; c.lane.scale.set(2.4, 1, c.len); c.lane.visible = true;
  SFX.horn(); LOG('chariot', { mud: !!mud });
}
function updateChariots(dt) {
  if (!CH.list.length) return; const S = STORY_L5.chariots;
  for (const c of CH.list) {
    c.st += dt;
    if (c.state === 'warn') { c.spd = 0; c.lane.material.opacity = 0.22 + 0.18 * Math.sin(c.st * 14); if (c.st > S.warn) { c.state = 'run'; c.st = 0; } }
    else if (c.state === 'run') {
      const v = c.mud ? S.mudSpeed : S.speed; c.spd = v; c.d += v * dt; c.pos.copy(c.a).addScaledVector(c.dir, c.d); c.pos.y = hgt(c.pos.x, c.pos.z); c.lane.material.opacity = Math.max(0, c.lane.material.opacity - dt * 0.6);
      if (G.phase === 'play' && !c.hitP && P.state !== 'dead') { const rel = P.pos.clone().sub(c.pos); const along = rel.dot(c.dir), lat = Math.abs(rel.x * c.dir.z - rel.z * c.dir.x); if (along > -0.8 && along < 3.2 && lat < 1.25) { c.hitP = true; damagePlayer(S.dmg, c.pos); P.vel.addScaledVector(new THREE.Vector3(-c.dir.z, 0, c.dir.x).multiplyScalar(Math.sign(rel.x * -c.dir.z + rel.z * c.dir.x) || 1), 9); shake(0.5); } }
      for (const a of ALLIES) if (!a.down) { const rel = a.pos.clone().sub(c.pos); const along = rel.dot(c.dir), lat = Math.abs(rel.x * c.dir.z - rel.z * c.dir.x); if (along > -0.8 && along < 3.2 && lat < 1.2 && !a.chHit) { a.chHit = c; hurtAlly(a, S.dmg * 0.7, c.pos); } }
      if (c.d >= c.stuckAt) { for (const a of ALLIES) if (a.chHit === c) a.chHit = null; c.state = 'stuck'; c.st = 0; c.spd = 0; c.lane.visible = false; c.driver.obj.visible = false; const e = spawnEnemy('captain', c.pos.x + c.dir.z * 1.6, c.pos.z - c.dir.x * 1.6, 0); e.fromChariot = c; c.foe = e; SFX.slam(); puff(c.pos.clone().setY(c.pos.y + 0.4), 3, 1.4, new THREE.Vector3(0, 0.8, 0), 0x4a3a2a); toast('<b>The chariot sinks in the mud!</b> Its driver leaps down.', 2000); LOG('chariot_stuck'); }
      if (c.d >= c.len) { c.state = 'wait'; c.st = 0; c.obj.visible = false; c.lane.visible = false; for (const a of ALLIES) if (a.chHit === c) a.chHit = null; }
    } else if (c.state === 'stuck') { c.root.rotation.z = Math.min(0.18, c.st * 0.2); c.pos.y = hgt(c.pos.x, c.pos.z) - Math.min(0.35, c.st * 0.1); }
    else if (c.state === 'swept') { c.pos.x += dt * 7; c.pos.y -= dt * 0.25; c.root.rotation.z += dt * 0.6; }
    c.update(dt);
  }
}
// ---- Level 6 flow: David the mighty man and his three mighty men (2 Samuel 23:8–17; 1 Chronicles 11:10–19)
const L6 = { k0: null, total: 1, hold: 0, spawnT: 0, spawning: false, out: false, field: 100, run: null, drawn: 0, david: null, lastLbl: '' };
function swapHero(look) {
  if (P.look === look) return; const pos = P.pos.clone(), yaw = P.yaw, hp = P.hp; P.remove();
  P = new Actor('barak', look === 'davidking' ? 1.04 : 1.0, look); P.pos.copy(pos); ground(P); P.yaw = yaw; P.hp = hp; P.play('Idle_Loop');
  $('who-name').textContent = look === 'adino' ? 'ADINO · THE THREE' : 'DAVID'; LOG('swap_hero', { look });
}
async function flow6() {
  G.t0 = now(); G.phase = 'cine'; G.stage = 'beth'; G.seq = 0; document.body.classList.add('cine');
  const home = ALLIES.map(a => a.pos.clone()); P.state = 'cine'; P.cineAnim = 'Idle_Loop'; MOSES.obj.visible = false;
  await playShots(STORY_L6.intro, INTRO6_SHOTS);
  cineClear(); P.obj.visible = true; P.state = 'idle'; P.cineAnim = null; P.pos.set(0, 0, 10); ground(P); P.yaw = Math.PI;
  ALLIES.forEach((a, i) => { a.obj.visible = true; if (home[i]) { a.pos.copy(home[i]); ground(a); } a.yaw = Math.PI; a.play('Idle_Loop'); });
  // the counsel is spoken over David and his three, not by Moses (who has no place at Bethlehem)
  MOSES.obj.visible = false; G.cine = { pos: new THREE.Vector3(P.pos.x + 1.6, P.pos.y + 1.7, P.pos.z - 3.6), look: P.pos.clone().setY(P.pos.y + 1.35).add(new THREE.Vector3(0.4, 0, 0)), snap: true };
  await card(STORY_L6.counsel);
  G.cine = null; document.body.classList.remove('cine');
  await runWaves(0);
}
const INTRO6_SHOTS = {
  mighty(s) {
    // David, grown, black-bearded, with his three mighty men behind him
    for (const a of ALLIES) a.obj.visible = false; MOSES.obj.visible = false;
    P.obj.visible = true; P.pos.set(0, 0, 10); ground(P); P.yaw = Math.PI; P.cineAnim = 'Idle_Loop';
    STORY_L6.men.forEach((m, i) => cineActor('servant', m.look, (i - 1) * 1.7, 12.2 + (i === 1 ? 0.6 : 0), Math.PI, i === 0 ? 'Idle_Loop' : 'Sword_Idle', 1.0, 0.8 + i * 0.1));
    camAt(-0.9, P.pos.y + 1.65, 7.0, 0, P.pos.y + 1.5, 10.5); SFX.horn();
    G.storyTick = (dt) => { G.cine.pos.z += dt * 0.45; G.cine.pos.x += dt * 0.2; };
  },
  host(s) {
    // the troop of the Philistines pitched in the valley of Rephaim
    for (const a of CINE.actors) a.obj.visible = false; P.obj.visible = false;
    const lam = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    for (const [x, z, r] of [[-9, -16, 2.0], [-2, -18, 2.3], [6, -17, 2.1], [13, -15, 1.9], [-15, -13, 1.8]]) { const m = new THREE.Mesh(tentGeo(r, r * 1.2, 0xa0744a, 0x5a2418, 8), lam); m.position.set(x, hgt(x, z) - 0.05, z); m.rotation.y = x; W.add(m); CINE.objs.push(m); }
    for (let i = 0; i < 10; i++) cineActor(i % 4 === 3 ? 'captain' : 'phil', i % 4 === 3 ? 'captain' : 'phil', -11 + i * 2.4, -11 - (i % 3) * 1.2, 0.2 * (i % 2 ? 1 : -1), i % 2 ? 'Sword_Idle' : 'Idle_Loop', 1, 0.8 + (i % 3) * 0.1);
    cineFire(-5, hgt(-5, -13) + 0.1, -13, 1.1); cineFire(9, hgt(9, -12.5) + 0.1, -12.5, 1.0);
    camAt(4, hgt(4, -1) + 2.6, -1, 0, hgt(0, -13) + 1.2, -14); SFX.shout();
    G.storyTick = (dt) => { G.cine.pos.x -= dt * 1.0; };
  },
  garrison(s) {
    // the garrison of the Philistines in Bethlehem: guards at the gate, the well beside it
    for (const a of CINE.actors) a.obj.visible = false; for (const o of CINE.objs) o.visible = false;
    for (const [k, x, z, y] of [['captain', -1.5, -24.6, 0.1], ['phil', 1.6, -24.4, -0.1], ['phil', -5.5, -25.6, 0], ['phil', 5.5, -25.4, 0], ['archer', 0.2, -26.4, 0]]) cineActor(k, k, x, z, y, k === 'captain' ? 'Idle_Talking_Loop' : 'Sword_Idle', k === 'captain' ? 1.07 : 1);
    camAt(3.4, hgt(3, -13) + 1.5, -13, 0, hgt(0, -24) + 2.4, -25); SFX.horn();
    G.storyTick = (dt) => { G.cine.pos.z -= dt * 1.1; };
  },
};
async function barleySeq() { snapshotEconomy(`L${LEVEL}:barley`);
  // Sequence 2: Pasdammim. The people flee; David and Eleazar stand in the barley (1 Chr 11:13–14; 2 Sam 23:9–10)
  const S = STORY_L6.barley; G.resumeWave = 2; G.stage = 'barley'; G.phase = 'play'; G.horde = false; clearDead();
  seqBanner(2); $('wave').textContent = seqTag() + 'HOLD THE BARLEY'; toast(S.start + `<i>${S.startRef} (KJV)</i>`, 5000);
  ALLIES.forEach(a => { a.benched = a.name !== 'ELEAZAR'; a.benchX = a.name === 'ADINO' ? -3 : 3; });
  if (BETH) BETH.barleyRing.visible = true; L6.hold = S.secs; L6.spawnT = 1.2; L6.spawning = true; L6.out = null;
  spawnEnemy('phil', S.x - 14, S.z - 12, 0.4); spawnEnemy('phil', S.x + 6, S.z - 16, 0.8);
  await until(() => L6.hold <= 0 || playerDown()); if (playerDown()) return;
  L6.spawning = false; if (BETH) BETH.barleyRing.visible = false; prompt('');
  toast(S.end + `<i>${S.endRef} (KJV)</i>`, 5600); LOG('barley_held');
  await until(() => !hostStillFighting() || playerDown()); if (playerDown()) return;
  ALLIES.forEach(a => { a.benched = false; }); await sleep(900); if (playerDown()) return; clearDead();
  await upgradePanel('THE FIELD OF LENTILES'); if (playerDown()) return;
  await lentilSeq();
}
async function lentilSeq() { snapshotEconomy(`L${LEVEL}:lentiles`);
  // Sequence 3: Shammah stands in the midst of the field of lentiles and defends it (2 Sam 23:11–12)
  const S = STORY_L6.lentiles; G.resumeWave = 3; G.stage = 'lentiles'; G.phase = 'play'; G.horde = false; clearDead();
  ALLIES.forEach(a => { a.benched = false; });
  seqBanner(3); toast(S.start + `<i>${S.startRef} (KJV)</i>`, 5200);
  L6.field = 100; if (BETH) { BETH.lentilRing.visible = true; BETH.lentil.scale.y = 1; }
  await sleep(1800);
  for (let gi = 0; gi < S.groups.length; gi++) {
    if (gi) await Promise.race([sleep(S.gap * 1000), until(() => !hostStillFighting())]);
    if (playerDown() || L6.field <= 0) break;
    for (const [k, x, z] of S.groups[gi]) { const e = spawnEnemy(k, x, z, Math.random() * 0.8); if (k !== 'archer') e.raid = { x: S.x + (Math.random() - 0.5) * 4, z: S.z + (Math.random() - 0.5) * 4 }; }
    toast(gi ? '<b>More of the troop</b> run for the lentiles!' : '<b>They run for the lentiles!</b> Cut them down before they trample the field.', 2800); SFX.horn();
  }
  await until(() => !hostStillFighting() || playerDown() || L6.field <= 0);
  if (playerDown()) return;
  if (L6.field <= 0) { fieldLost(); return; }
  if (BETH) BETH.lentilRing.visible = false; toast(S.end + `<i>${S.endRef} (KJV)</i>`, 5200); LOG('field_saved', { field: Math.round(L6.field) });
  await sleep(2600); if (playerDown()) return; clearDead();
  await upgradePanel('THE WELL OF BETHLEHEM'); if (playerDown()) return;
  await wellSeq();
}
function fieldLost() {
  // the troop trampled the lentiles: the battle is lost, retry restarts Sequence 3
  G.phase = 'cine'; LOG('field_lost'); prompt(''); toast('<b>The lentiles are trampled.</b> Stand in the midst of the ground and defend it.', 3000);
  for (const e of G.enemies) if (e.alive) { e.state = 'chase'; }
  after(2200, () => { G.phase = 'lost'; $('lverse').innerHTML = '“But he stood in the midst of the ground, and defended it, and slew the Philistines…”<span>2 Samuel 23:12 (KJV)</span>'; show('lose'); });
}
function goalUI(on, label) { const g = $('goal'); g.querySelector('span').textContent = on ? label : tx('goal.cave','CAVE OF ADULLAM'); g.classList.toggle('hidden', !on); }
async function wellSeq() { snapshotEconomy(`L${LEVEL}:well`);
  // Sequence 4: David longs for the water of the well of Bethlehem; the three break through the host and bring it (2 Sam 23:15–17)
  const S = STORY_L6.well; G.resumeWave = 4; G.stage = 'well'; G.phase = 'cine'; G.horde = false; clearDead(); document.body.classList.add('cine'); prompt('');
  if (BETH) { BETH.lentilRing.visible = BETH.barleyRing.visible = false; }
  swapHero('davidking'); P.pos.set(S.hold.x, 0, S.hold.z + 1.6); ground(P); P.yaw = 0; P.state = 'cine'; P.cineAnim = 'Idle_Talking_Loop';
  ALLIES.forEach(a => { a.benched = false; a.obj.visible = false; });
  G.cine = { pos: new THREE.Vector3(P.pos.x + 1.4, P.pos.y + 1.7, P.pos.z + 2.6), look: P.pos.clone().setY(P.pos.y + 1.55), snap: true };
  await card(S.longed);
  // David stays in the hold; you are Adino, and Eleazar and Shammah fight beside you
  L6.david = cineActor('barak', 'davidking', S.hold.x - 1.4, S.hold.z + 2.2, Math.PI, 'Idle_Loop', 1.04);
  swapHero('adino'); P.pos.set(S.hold.x, 0, S.hold.z - 1); ground(P); P.yaw = Math.PI; P.cineAnim = null; P.state = 'idle'; P.hp = STATS().maxHp;
  const ad = ALLIES.find(a => a.name === 'ADINO'); if (ad) { ad.remove(); scene.remove(ad.bar); ALLIES.splice(ALLIES.indexOf(ad), 1); }
  ALLIES.forEach((a, i) => { a.slot = i; a.obj.visible = true; a.down = false; a.hp = a.maxHp; a.state = 'follow'; a.play('Idle_Loop'); a.pos.set(P.pos.x + (i ? 1.6 : -1.6), 0, P.pos.z + 0.8); ground(a); a.yaw = Math.PI; });
  G.cine = null; document.body.classList.remove('cine');
  seqBanner(4); $('wave').textContent = seqTag() + 'BREAK THROUGH TO THE WELL'; goalUI(true, 'THE WELL OF BETHLEHEM');
  L6.run = 'to'; L6.drawn = 0; if (BETH) BETH.beam.material.opacity = 0.32;
  for (const [k, x, z] of S.lines) spawnEnemy(k, x, z, Math.random() * 0.6);
  G.phase = 'play'; SFX.horn(); SFX.shout();
  await until(() => L6.run !== 'to' || playerDown()); if (playerDown()) return;
  if (BETH) BETH.beam.material.opacity = 0; prompt(''); goalUI(true, 'DAVID IN THE HOLD'); $('wave').textContent = seqTag() + 'BRING IT TO DAVID';
  toast(S.drawn + `<i>${S.drawnRef} (KJV)</i>`, 5000); SFX.angel(); LOG('water_drawn');
  after(1500, () => { if (G.stage === 'well' && G.phase === 'play') { for (const [k, x, z] of S.pursuers) spawnEnemy(k, x, z, Math.random()); SFX.horn(); } });
  await until(() => L6.run === 'home' || playerDown()); if (playerDown()) return;
  goalUI(false); LOG('water_home');
  await pourOut();
}
async function pourOut() { if (playerDown()) return;
  const S = STORY_L6.well, D = L6.david; G.phase = 'cine'; document.body.classList.add('cine'); prompt(''); $('wave').textContent = '';
  for (const e of G.enemies) if (e.alive) { e.fleeing = true; e.state = 'flee'; e.fleeX = e.pos.x; }
  P.state = 'cine'; P.cineAnim = 'Idle_Loop'; P.pos.set(D.pos.x + 1.5, 0, D.pos.z - 0.9); ground(P); P.yaw = Math.atan2(D.pos.x - P.pos.x, D.pos.z - P.pos.z);
  ALLIES.forEach((a, i) => { a.pos.set(D.pos.x + 2.6 + i * 1.1, 0, D.pos.z + 0.2 - i * 0.9); ground(a); a.yaw = Math.atan2(D.pos.x - a.pos.x, D.pos.z - a.pos.z); a.play('Idle_Loop'); });
  D.yaw = Math.atan2(P.pos.x - D.pos.x, P.pos.z - D.pos.z) - 0.5; D.play('Idle_Talking_Loop');
  camAt(D.pos.x + 0.6, D.pos.y + 1.6, D.pos.z - 3.4, D.pos.x + 0.4, D.pos.y + 1.25, D.pos.z);
  let pt = 0; G.storyTick = (dt) => { pt -= dt; if (pt <= 0) { pt = 0.04; const h = D.handPos ? D.handPos(new THREE.Vector3()) : D.pos.clone().setY(D.pos.y + 1.1); puff(h.clone().add(new THREE.Vector3(0, -0.1, 0)), 0.22, 0.7, new THREE.Vector3((Math.random() - 0.5) * 0.3, -2.6, (Math.random() - 0.5) * 0.3), 0xa8d8ff); } };
  SFX.angel(); LOG('poured_out');
  await card(S.poured); G.storyTick = null;
  await card(S.blood);
  winGame();
}
function updateL6(dt) {
  if (G.phase !== 'play') return;
  G.enemies = G.enemies.filter(e => !e.gone);
  let lbl = '';
  if (G.horde && L6.k0 != null) lbl = `THE EIGHT HUNDRED · ${Math.min(800, Math.round((G.kills - L6.k0) / Math.max(1, L6.total) * 800))}`;
  if (G.stage === 'barley' && L6.hold > 0) {
    const S = STORY_L6.barley, inside = Math.hypot(P.pos.x - S.x, P.pos.z - S.z) < S.r;
    if (inside && P.state !== 'dead') L6.hold -= dt; if (inside !== L6.out) { L6.out = inside; if(inside)prompt('');else promptKey('prompt.standBarley',{},'STAND IN THE BARLEY'); }
    if (L6.spawning && inside) { L6.spawnT -= dt; const alive = G.enemies.filter(e => e.alive).length; if (L6.spawnT <= 0 && alive < S.max) { L6.spawnT = S.every; const a = -Math.PI * (0.15 + Math.random() * 0.7), r = 17; const k = ['phil', 'phil', 'captain', 'phil', 'shield', 'archer'][Math.floor(Math.random() * 6)]; spawnEnemy(k, S.x + Math.cos(a) * r * 1.2, S.z + Math.sin(a) * r, 0); } }
    lbl = `HOLD THE BARLEY · ${Math.max(0, Math.ceil(L6.hold))}s`;
  }
  if (G.stage === 'lentiles') {
    const S = STORY_L6.lentiles; let n = 0; for (const e of G.enemies) if (e.alive && !e.routed && e.raid && Math.hypot(e.pos.x - S.x, e.pos.z - S.z) < S.r) n++;
    if (n) { L6.field = Math.max(0, L6.field - S.trample * n * dt); if (BETH) BETH.lentil.scale.y = 0.25 + 0.75 * L6.field / 100; }
    lbl = `THE FIELD OF LENTILES · ${Math.ceil(L6.field)}%` + (n ? ` · ${n} TRAMPLING` : '');
  }
  if (G.stage === 'well' && L6.run) {
    const S = STORY_L6.well, gp = L6.run === 'to' ? S : S.hold, gx = gp.x - P.pos.x, gz = gp.z - P.pos.z, gd = Math.hypot(gx, gz);
    const fx = -Math.sin(CAM.yaw), fz = -Math.cos(CAM.yaw), rx = Math.cos(CAM.yaw), rz = -Math.sin(CAM.yaw);
    $('goal-arrow').style.transform = `rotate(${Math.atan2(gx * rx + gz * rz, gx * fx + gz * fz).toFixed(2)}rad)`; $('goal-d').textContent = Math.max(0, Math.round(gd - 1.5)) + ' m';
    if (P.state !== 'dead' && L6.run === 'to' && gd < 2.5) { if (!L6.drawn) promptKey('prompt.drawingWater',{},'DRAWING WATER…'); L6.drawn += dt; if (L6.drawn >= S.draw) L6.run = 'back'; }
    else if (L6.run === 'to' && L6.drawn) { L6.drawn = 0; prompt(''); }
    else if (P.state !== 'dead' && L6.run === 'back' && gd < 3) L6.run = 'home';
  }
  if (lbl) { lbl = seqTag() + lbl; if (lbl !== L6.lastLbl) { L6.lastLbl = lbl; $('wave').textContent = lbl; } }
}
function bot6(toInput, best, bd) {
  // QA bot for Level 6's special sequences; returns true when it has chosen the move
  const fight = (e, d) => { const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z; if (d > 1.9) toInput(dx, dz); else { P.yaw = Math.atan2(dx, dz); press('attack'); } if (e.state === 'attack' && d < 2.3 && e.st > e.hitT * 0.5 && e.st < e.hitT && Math.random() < 0.15) press('dodge'); };
  if (G.stage === 'barley') {
    const S = STORY_L6.barley, fd = Math.hypot(P.pos.x - S.x, P.pos.z - S.z);
    if (best && bd < 2.4) { fight(best, bd); return true; }
    if (fd > S.r - 1.8) { toInput(S.x - P.pos.x, S.z - P.pos.z); return true; }
    if (best && Math.hypot(best.pos.x - S.x, best.pos.z - S.z) < S.r + 3) { fight(best, bd); return true; }
    if (best && bd > 6 && P.slingCd <= 0 && Math.random() < 0.08) { P.yaw = Math.atan2(best.pos.x - P.pos.x, best.pos.z - P.pos.z); press('sling'); }
    return true;
  }
  if (G.stage === 'lentiles') {
    const S = STORY_L6.lentiles; let tg = null, td = 1e9;
    for (const e of G.enemies) { if (!e.alive || (e.state === 'spawn' && e.st < 0)) continue; const d = Math.hypot(e.pos.x - S.x, e.pos.z - S.z) * (e.raid ? 1 : 2.5); if (d < td) { td = d; tg = e; } }
    if (best && bd < 2.0 && best !== tg) { fight(best, bd); return true; }
    if (tg) { fight(tg, tg.pos.distanceTo(P.pos)); return true; }
    return false;
  }
  if (G.stage === 'well' && L6.run) {
    const S = STORY_L6.well, gp = L6.run === 'to' ? S : S.hold;
    if (best && bd < 2.3) { fight(best, bd); return true; }
    toInput(gp.x - P.pos.x, gp.z - P.pos.z); if (best && bd < 4 && Math.random() < 0.04) press('dodge'); return true;
  }
  return false;
}
async function flow5() {
  G.t0 = now(); G.phase = 'cine'; G.stage = 'kishon'; G.seq = 0; document.body.classList.add('cine');
  const home = ALLIES.map(a => a.pos.clone()); P.state = 'cine'; P.cineAnim = 'Idle_Loop'; MOSES.obj.visible = false;
  await playShots(STORY_L5.intro, INTRO5_SHOTS);
  cineClear(); P.obj.visible = true; P.state = 'idle'; P.cineAnim = null; P.pos.set(0, 0, 10); ground(P); P.yaw = Math.PI;
  ALLIES.forEach((a, i) => { a.obj.visible = true; if (home[i]) { a.pos.copy(home[i]); ground(a); } a.yaw = Math.PI; a.play('Idle_Loop'); });
  const D = deborah(); D.obj.visible = true; D.pos.set(-4.5, 0, 15.5); ground(D); D.yaw = 1.25; D.play('Idle_Talking_Loop');
  G.cine = { pos: new THREE.Vector3(D.pos.x + 2.9, D.pos.y + 1.55, D.pos.z + 0.7), look: D.pos.clone().setY(D.pos.y + 1.45).add(new THREE.Vector3(0, 0, -1.35)), snap: true };
  await card(STORY_L5.counsel);
  D.play('Idle_Loop'); D.yaw = Math.PI * 0.92; G.cine = null; document.body.classList.remove('cine');
  await runWaves(0);
}
let DEB = null;
function deborah() { if (!DEB) { DEB = new Actor('moses', 1.0, 'deborah'); } return DEB; }
const INTRO5_SHOTS = {
  chariots(s) {
    // nine hundred chariots of iron; twenty years of oppression
    P.obj.visible = false; for (const a of ALLIES) a.obj.visible = false; MOSES.obj.visible = false; if (DEB) DEB.obj.visible = false;
    for (let i = 0; i < 3; i++) { const c = new Chariot(); c.pos.set(-4.5 + i * 4.2, 0, -10 - (i % 2) * 2.5); ground(c); c.yaw = 0; c.spd = 4; CINE.actors.push(c); }
    for (let i = 0; i < 4; i++) cineActor('captive', 'captive', -3 + i * 2, -1.5 - (i % 2) * 0.7, Math.PI, 'Crouch_Idle_Loop', 0.97, 0.6);
    camAt(2.2, hgt(2, 3) + 1.0, 3.2, 0, hgt(0, -10) + 1.7, -10); SFX.horn();
    G.storyTick = (dt) => { for (const c of CINE.actors) if (c instanceof Chariot) { c.pos.z += dt * 2.2; ground(c); } G.cine.pos.x -= dt * 0.5; };
  },
  palm(s) {
    // Deborah under the palm tree sends Barak: "Up; for this is the day…"
    for (const a of CINE.actors) a.obj.visible = false;
    const px = 8, pz = 14; const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 3.7, 7).translate(0, 1.85, 0), new THREE.MeshLambertMaterial({ color: 0x6a5032 })); tr.position.set(px - 1.6, hgt(px, pz), pz - 1); tr.rotation.z = 0.08; W.add(tr); CINE.objs.push(tr);
    const fm = new THREE.MeshLambertMaterial({ color: 0x5a7a30, flatShading: true });
    for (let k = 0; k < 9; k++) { const f = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4).scale(0.28, 0.06, 1.4).translate(0, 0, 1.3), fm); f.position.set(px - 1.6 + 0.3, hgt(px, pz) + 3.65, pz - 1); f.rotation.set(0.35, k * Math.PI * 2 / 9, 0, 'YXZ'); W.add(f); CINE.objs.push(f); }
    const D = deborah(); D.obj.visible = true; D.pos.set(px - 0.6, 0, pz - 0.4); ground(D); D.yaw = Math.PI * 0.8; D.play('Idle_Talking_Loop');
    P.obj.visible = true; P.pos.set(px - 1.4, 0, pz - 2.4); ground(P); P.yaw = 0.3; P.cineAnim = 'Idle_Loop';
    camAt(px + 2.2, P.pos.y + 1.7, pz - 3.6, px - 1, P.pos.y + 1.45, pz - 1.2); SFX.angel();
    G.storyTick = (dt) => { G.cine.pos.x -= dt * 0.35; };
  },
  tabor(s) {
    // Barak goes down from mount Tabor, and ten thousand men after him
    for (const a of CINE.actors) a.obj.visible = false; if (DEB) DEB.obj.visible = false;
    P.obj.visible = true; P.pos.set(0, 0, 10); ground(P); P.yaw = Math.PI; P.cineAnim = 'Walk_Loop';
    for (let i = 0; i < 8; i++) { const a = cineActor('servant', 'isr_ally', -3.5 + (i % 4) * 2.3, 12.5 + Math.floor(i / 4) * 1.8, Math.PI, 'Walk_Loop', 0.97, 0.9); a.walk = true; }
    camAt(-2.2, P.pos.y + 1.6, 4.6, 0, P.pos.y + 1.4, 11); SFX.horn(); SFX.shout();
    G.storyTick = (dt) => { P.pos.z -= dt * 1.5; ground(P); for (const a of CINE.actors) if (a.walk) { a.pos.z -= dt * 1.5; ground(a); } G.cine.look.z -= dt * 1.5; G.cine.pos.z -= dt * 1.2; };
  },
};
async function chariotSeq() { snapshotEconomy(`L${LEVEL}:chariots`);
  // Sequence 2: the chariots of iron charge across the plain. Iron cannot be cut: dodge them.
  const S = STORY_L5.chariots; G.resumeWave = 2; G.stage = 'chariots'; G.phase = 'play'; clearChariots(); if (KISHON) setStorm(false);
  seqBanner(2); $('wave').textContent = seqTag() + 'THE CHARIOTS OF IRON'; await sleep(400);
  toast(S.tip, 3800); for (let i = 0; i < S.count; i++) CH.list.push(new Chariot()); CH.list.forEach(c => c.obj.visible = false);
  let passes = 0; const t0 = now();
  while (passes < S.passes && !playerDown()) {
    const free = CH.list.filter(c => c.state === 'wait'); const busy = CH.list.length - free.length;
    if (free.length && busy < (passes >= 2 ? 2 : 1)) { launchChariot(free[0], false); passes++; await sleep(S.gap * 1000); }
    else await sleep(250);
    $('wave').textContent = seqTag() + `THE CHARIOTS OF IRON · ${Math.min(passes, S.passes)} / ${S.passes}`;
  }
  await until(() => CH.list.every(c => c.state === 'wait') || playerDown()); if (playerDown()) return;
  LOG('chariots_done', { secs: Math.round(now() - t0) });
  await upgradePanel('THE RIVER KISHON'); if (playerDown()) return;
  await riverSeq();
}
function setStorm(on) {
  G.storm = !!on; // §77 grade-flash lightning read a flag nothing ever set (dead system)
  if (!KISHON) return; setEnv(on ? 'storm' : 'kishon');
  if (on && !KISHON.rain) { KISHON.rain = buildPrecip('rain'); W.add(KISHON.rain); } if (KISHON.rain) KISHON.rain.visible = on;
}
async function riverSeq() { snapshotEconomy(`L${LEVEL}:river`);
  // Sequence 3: "They fought from heaven" (5:20): the storm comes, the chariots sink in the mud, their drivers leap down
  const S = STORY_L5.chariots; G.resumeWave = 3; G.stage = 'river'; G.phase = 'play'; clearDead();
  while (CH.list.length < Math.max(S.count, S.stuck)) CH.list.push(new Chariot());
  CH.list.forEach(c => { c.state = 'wait'; c.obj.visible = false; c.root.rotation.z = 0; });
  setStorm(true); seqBanner(3); SFX.slam(); shake(0.4); flashAt(P.pos.clone().setY(P.pos.y + 8), 8, 0.4, 0xdde8ff);
  toast('“They fought from heaven; the stars in their courses fought against Sisera.”<i>JUDGES 5:20 (KJV)</i>', 4200); await sleep(1800);
  let stuck = 0; spawnEnemy('phil', -20, -14, 0); spawnEnemy('phil', 20, -12, 0.5);
  while (stuck < S.stuck && !playerDown()) {
    const free = CH.list.find(c => c.state === 'wait'), busy = CH.list.filter(c => c.state === 'warn' || c.state === 'run').length;
    stuck = CH.list.filter(c => c.state === 'stuck').length;
    if (free && busy < 2 && stuck + busy < S.stuck) { launchChariot(free, true); await sleep(S.gap * 1000); }
    else await sleep(300);
    $('wave').textContent = seqTag() + `CHARIOTS IN THE MUD · ${stuck} / ${S.stuck}`;
  }
  await until(() => !hostStillFighting() || playerDown()); if (playerDown()) return;
  await sleep(700); if (playerDown()) return; await kishonFlood();
}
async function kishonFlood() { if (playerDown()) return;
  // "The river of Kishon swept them away" (5:21)
  G.phase = 'cine'; document.body.classList.add('cine'); prompt(''); LOG('flood');
  const K = KISHON; P.state = 'cine'; P.cineAnim = 'Idle_Loop'; P.yaw = Math.PI;
  camAt(P.pos.x + 3, P.pos.y + 4.2, P.pos.z + 7, P.pos.x, P.pos.y + 0.5, P.pos.z - 14); SFX.burn(); shake(0.6);
  for (const c of CH.list) if (c.state === 'stuck') { c.state = 'swept'; c.st = 0; }
  const w0 = K.water.position.y, t0 = now(); K.water.scale.z = 1;
  G.storyTick = (dt) => { const k = Math.min(1, (now() - t0) / 3.2); K.water.position.y = w0 + k * 1.1; K.water.scale.z = 1 + k * 4.2; K.water.position.z = k * 8; };
  toast('“The river of Kishon swept them away, that ancient river, the river Kishon. O my soul, thou hast trodden down strength.”<i>JUDGES 5:21 (KJV)</i>', 5200);
  await sleep(3800); G.storyTick = null; clearDead();
  for (const c of CH.list) if (c.state === 'swept') { c.obj.visible = false; c.state = 'gone'; }
  K.water.position.y = w0 + 0.4; K.water.scale.z = 2.0; K.water.position.z = -2;
  G.cine = null; document.body.classList.remove('cine'); P.state = 'idle'; P.cineAnim = null;
  await pursueSisera();
}
async function pursueSisera() { snapshotEconomy(`L${LEVEL}:pursue`);
  // Sequence 4: Sisera lights down off his chariot and flees on foot (4:15); his rear-guard turns to fight; on to the tent of Jael
  const T = STORY_L5.tent; G.resumeWave = 4; G.stage = 'pursue'; G.phase = 'play'; seqBanner(4); $('wave').textContent = seqTag() + 'PURSUE SISERA';
  toast('“…so that Sisera lighted down off his chariot, and fled away on his feet.”<i>JUDGES 4:15 (KJV)</i>', 3800);
  const sis = cineActor('phil', 'sisera', P.pos.x + 4, P.pos.z - 12, 0, 'Sprint_Loop', 1.06, 0.95);
  G.storyTick = (dt) => { if (!sis.obj.visible) return; const tx = T.x - sis.pos.x, tz = T.z + 2.2 - sis.pos.z, td = Math.hypot(tx, tz); if (td > 0.6) { sis.yaw = Math.atan2(tx, tz); sis.pos.x += tx / td * 5.2 * dt; sis.pos.z += tz / td * 5.2 * dt; ground(sis); } else sis.obj.visible = false; };
  for (const [k, x, z] of STORY_L5.rearguard) spawnEnemy(k, x, z, 0.3);
  await until(() => !hostStillFighting() || playerDown()); if (playerDown()) return;
  await sleep(900); if (playerDown()) return; await until(() => spoils.every(s => !s.live || s.t > 4) || playerDown()); if (playerDown()) return;
  KISHON.beam.material.opacity = 0.28; prompt('THE TENT OF JAEL'); toast('<b>Sisera has fled into a tent.</b> Follow the light.', 3000);
  await until(() => Math.hypot(P.pos.x - T.x, P.pos.z - (T.z + 2.4)) < 2.6 || playerDown()); if (playerDown()) return;
  prompt(''); await endingL5();
}
async function endingL5() { if (playerDown()) return;
  const T = STORY_L5.tent; G.phase = 'cine'; G.stage = 'end'; document.body.classList.add('cine'); prompt(''); G.storyTick = null;
  await fade(1); clearDead(); cineClear(); KISHON.beam.material.opacity = 0;
  P.state = 'cine'; P.pos.set(T.x + 0.6, 0, T.z + 4.4); ground(P); P.yaw = Math.PI; P.cineAnim = 'Idle_Loop';
  for (const a of ALLIES) a.obj.visible = false;
  const J = cineActor('woman', 'jael', T.x - 0.3, T.z + 2.5, 0.15, 'Idle_Talking_Loop', 0.98, 0.9);
  G.cine = { pos: new THREE.Vector3(T.x + 3.0, hgt(T.x, T.z) + 1.8, T.z + 6.6), look: new THREE.Vector3(T.x, hgt(T.x, T.z) + 1.3, T.z + 2.4), snap: true };
  await sleep(250); await fade(0);
  await card(STORY_L5.jael);
  await card(STORY_L5.end);
  winGame();
}
function updatePrecip(m, dt) {
  const p = m.geometry.attributes.position, f = m.userData.fall || 1, t = now(); m.position.set(Math.round(P.pos.x / 8) * 8, P.pos.y, Math.round(P.pos.z / 8) * 8);
  for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * f * (0.9 + (i % 5) * 0.06); if (y < 0) y += 14; p.setY(i, y); }
  p.needsUpdate = true;
}
// ---- the finale: the temple of Dagon (Judges 16:22–30)
async function finale(retry = false) { snapshotEconomy(`L${LEVEL}:finale2`);
  G.resumeWave = 3; G.stage = 'finale'; G.phase = 'cine'; document.body.classList.add('cine'); prompt(''); G.seq = 0;
  await fade(1);
  clearDead(); for (const s of spoils) { s.live = false; s.m.visible = false; }
  buildWorld('temple'); MOSES.obj.visible = false;
  P.state = 'cine'; P.pos.set(0, 0, 5.5); ground(P); P.yaw = Math.PI; P.hp = Math.max(P.hp, STATS().maxHp * 0.6); CAM.yaw = 0;
  G.cine = { pos: new THREE.Vector3(-2.6, 2.0, 10.5), look: new THREE.Vector3(0, 4.4, -4), snap: true };
  await sleep(250); await fade(0);
  if (!retry) {
    await card({ who: 'GAZA · THE HOUSE OF DAGON', text: 'Betrayed by Delilah and taken by the Philistines, Samson was brought out of the prison house to make sport for the lords of the Philistines. They set him between the pillars. But…', verse: '“Howbeit the hair of his head began to grow again after he was shaven.”', ref: 'JUDGES 16:22 (KJV)', btn: tx('menu.continue','CONTINUE') });
    G.cine = { pos: new THREE.Vector3(P.pos.x + 1.6, P.pos.y + 1.7, P.pos.z - 2.4), look: P.pos.clone().setY(P.pos.y + 1.55), snap: true }; P.yaw = 0; P.cineAnim = 'Idle_Talking_Loop';
    {const pushLabel=isTouch||BOT?tx('hud.push','PUSH'):String(SETTINGS.remap.push||'KeyR').replace('Key','').replace('Space','SPACE').replace('Arrow','');const toggle=SETTINGS.pushMode==='toggle';await card({ who: 'SAMSON', verse: '“O Lord GOD, remember me, I pray thee, and strengthen me, I pray thee, only this once, O God…”', ref: 'JUDGES 16:28 (KJV)', tips: toggle?tx('samson.finaleTipsToggle',`<b>Moses:</b> Stand between the two middle pillars and <b>press ${pushLabel} to start pushing; press again to stop</b>. Guards will tear you away: stop, fight, then push again. <b>SPIRIT</b> while pushing gives a mighty heave.`,{push:pushLabel}):tx('samson.finaleTipsHold',`<b>Moses:</b> Stand between the two middle pillars and <b>hold ${pushLabel}</b>. Guards will tear you away: let go, fight, then push again. <b>SPIRIT</b> while pushing gives a mighty heave.`,{push:pushLabel}), btn: tx('samson.takeHoldBtn','TAKE HOLD') });}
  }
  P.cineAnim = null; P.yaw = Math.PI; G.cine = null; document.body.classList.remove('cine'); P.state = 'idle';
  G.fin = { prog: 0, spawnT: 7, pulse: 0, collapsing: false, cracks: 0 }; G.wave = 3; seqBanner(3);
  spawnEnemy('phil', -6, -6, 0.6); spawnEnemy('shield', 6, -6, 1.2); spawnEnemy('phil', 5, 8, 2.0);
  $('bname').textContent = 'THE HOUSE OF DAGON'; $('boss-wrap').classList.remove('hidden'); $('boss-wrap').classList.add('house'); $('wave').textContent = '';
  G.phase = 'play'; LOG('finale_start'); SFX.shout();
  after(2700, () => { if (G.fin && !G.fin.collapsing && G.phase === 'play'){const toggle=SETTINGS.pushMode==='toggle';if(isTouch||BOT)promptKey(toggle?'prompt.betweenPillarsToggle':'prompt.betweenPillars',{},toggle?'GO BETWEEN THE PILLARS · PRESS PUSH TO START, AGAIN TO STOP':'GO BETWEEN THE PILLARS · HOLD PUSH');else{const key=String(SETTINGS.remap.push||'KeyR').replace('Key','').replace('Space','SPACE').replace('Arrow','');promptKey(toggle?'prompt.betweenPillarsKeyToggle':'prompt.betweenPillarsKey',{key},toggle?'GO BETWEEN THE PILLARS · PRESS '+key+' TO START, AGAIN TO STOP':'GO BETWEEN THE PILLARS · HOLD '+key);}} }); after(7200, () => { if (G.fin && G.fin.prog < 0.05) prompt(''); });   // after the sequence banner
  await until(() => (G.fin && G.fin.prog >= 1) || playerDown());
  if (playerDown()) return;
  await collapse();
}
const PULSES = [['phil', 'archer'], ['shield', 'phil'], ['phil', 'captain'], ['archer', 'shield'], ['phil', 'phil'], ['captain', 'archer']];
function updateFinale(dt) {
  const F = G.fin; if (!F || F.collapsing || G.phase !== 'play') return;
  F.spawnT -= dt; const alive = G.enemies.filter(e => e.alive).length;
  if (F.spawnT <= 0 && alive < 5 && F.pulse < 12) { // §63 total guard budget: never pushing cannot farm forever
    F.spawnT = STORY_L2.hard.finaleSpawn - Math.min(2.5, F.prog * 3); const pk = PULSES[F.pulse++ % PULSES.length];
    spawnEnemy(pk[0], -14, 1, 0); spawnEnemy(pk[1], 14, 1.5, 0.5); SFX.horn(); LOG('guards', { kinds: pk });
  }
  G.enemies = G.enemies.filter(e => !e.gone);
  const c = Math.floor(F.prog * 3); if (c > F.cracks) { F.cracks = c; SFX.rumble(); shake(0.6); for (const sx of [-1.15, 1.15]) for (let i = 0; i < 3; i++) puff(new THREE.Vector3(sx, 2 + i * 1.6, -2.5), 1.4, 1.5); if (c === 2) toast(tx('toast.pillarsCrack','The pillars crack! The house trembles…'), 2400); LOG('crack', { c }); }
}
async function collapse() { if (playerDown()) return;
  const F = G.fin; F.collapsing = true; G.phase = 'cine'; LOG('collapse'); prompt(''); $('boss-wrap').classList.add('hidden'); $('touch').classList.add('hidden');
  P.state = 'cine'; P.keepPose = true; P.poseT = 1; P.cineAnim = 'Sword_Idle'; P.pos.set(TEMPLE.spot.x, 0, TEMPLE.spot.z); P.yaw = Math.PI;
  for (const e of G.enemies) if (e.alive) { e.state = 'hit'; e.st = 0; e.stun = 99; e.play('Hit_Head', { loop: false, ts: 0.4, restart: true }); }
  document.body.classList.add('cine');
  // shot 1: low, beside Samson, looking up at the pillars as they split
  G.cine = { pos: new THREE.Vector3(2.3, 0.9, 1.6), look: new THREE.Vector3(0, 5.6, -3.2), snap: true };
  const C = TEMPLE.collapse = { t: 0, puffT: 0 }; SFX.collapse(); shake(1.4); hurtFlash(); clearToasts();
  const iv = setInterval(() => { if (!_timersHeld()) shake(0.9); }, 200);
  const at = (t, cap) => Promise.race([until(() => C.t >= t), sleep(cap)]);
  await at(0.42, 1500);
  // the slow-motion beat as the roof gives way, while the camera sweeps out to the doorway
  G.slow = 0.4; G.slowT = 1.3; G.cine = { pos: new THREE.Vector3(0, 2.1, 12.5), look: new THREE.Vector3(0, 5.0, -4.5) }; LOG('collapse_wide');
  await at(2.3, 5000);
  G.cine = { pos: new THREE.Vector3(0.8, 4.2, 17), look: new THREE.Vector3(0, 2.2, -4) };
  await at(3.2, 2500); P.obj.visible = false; for (const e of G.enemies) e.obj.visible = false;
  await at(4.3, 2500); clearInterval(iv);
  await fade(1, '#d9c6a4', 1100); clearDead();
  const v = $('vcard'); v.innerHTML = '<div class="vtext">“And he bowed himself with all his might; and the house fell upon the lords, and upon all the people that were therein. So the dead which he slew at his death were more than they which he slew in his life.”</div><div class="vref">JUDGES 16:30 (KJV)</div>';
  v.classList.add('on'); LOG('verse_1630');
  await sleep(BOT ? 2200 : 5200);
  v.classList.remove('on'); document.body.classList.remove('cine');
  fade(0, '#d9c6a4', 1400);
  winGame();
}
// Run-scoped choice/result panels must never survive a flow change:
// forced pause (blur/portrait/hide) can stack over a blessing/covenant/
// relic panel, and Return to Adullam/title then left the stale panel
// shown with its promise invalidated — a softlock (§59).
function hideRunDialogs() {
  const hp=$('hub-prompt'); if(hp){hp.classList.add('hidden');hp.onclick=null;} // §63 stale hub prompt never survives a flow change
  for (const id of ['blessing-screen','covenant-screen','relic-screen','horde-over-screen','lose','win','upgrade','card','paused']) show(id, false);
  _covenantRender=null;_relicRender=null;_upgradeRender=null; // §66 stale panel hooks never fire after flow change
  G.paused = false;
}
function goTitle() {
  bumpFlow();
  let _titleAdopted=false; if(_pendingAdoptedLevel&&ORD(_pendingAdoptedLevel)&&isOpen(_pendingAdoptedLevel)&&_pendingAdoptedLevel!==LEVEL){LEVEL=_pendingAdoptedLevel;SAVE.level=LEVEL;_titleAdopted=true;}
  _pendingAdoptedLevel=null;
  hideRunDialogs(); $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
  G.cine = null; document.body.classList.remove('cine'); G.phase = 'title'; clearBiomeOverlay(); resetRun(true); if(_titleAdopted){makeHero();setLevelUI();_titleAdopted=false;} MOSES.obj.visible = true; P.obj.visible = true; renderTitle(); show('title');
}
// Pause-aware, flow-scoped story timers. sleep/until/after do not advance while
// paused (or while the tab is hidden, except for the QA bot), and a flow bump
// (start/retry/next/menu/level switch) cancels them: a stale callback from the
// previous run can never fire into the new one. Purely cosmetic timers (flash,
// combo colour, audio cleanup, copy-button text) intentionally stay direct.
function bumpFlow() { G.flowId = (G.flowId || 0) + 1; G.paused = false; show('paused', false); G.seqOn = false; G.seqTok = (G.seqTok || 0) + 1; promptHeld = false; return G.flowId; }
const _timersHeld = () => _graphicsLost || G.paused || (!BOT && typeof matchMedia!=='undefined' && matchMedia('(orientation: portrait) and (pointer: coarse)').matches) || (!BOT && typeof document !== 'undefined' && document.hidden) ||
  (!BOT && typeof modalHoldOpen === 'function' && modalHoldOpen()); // story timers wait with the simulation; BOT panel clicks use after()
const { sleep, until, after } = createFlowTimers({ getFlow: () => G.flowId || 0, isHeld: _timersHeld });
function renderPauseRecap(){const obj=$('pause-objective'),ctl=$('pause-controls');if(!obj||!ctl)return;const key=code=>({Semicolon:';',Comma:',',Period:'.',Slash:'/',BracketLeft:'[',BracketRight:']',Quote:"'",Backquote:'`',Minus:'-',Equal:'=',Backslash:'\\'}[code]||String(code||'').replace('Key','').replace('Digit','').replace('Numpad','Num').replace('Space','SPACE').replace('Arrow',''));const objective=promptWant||G.objectiveText||'';if(!I18N)ensureI18n().then(()=>{if(G.paused)renderPauseRecap()});obj.textContent=objective?(I18N?i18n(SETTINGS.lang||'en','pause.objective',{objective}):'Objective: '+objective):(I18N?i18n(SETTINGS.lang||'en','pause.noObjective'):'Objective: stand firm and watch for the next prompt.');const rm=SETTINGS.remap;ctl.textContent=I18N?i18n(SETTINGS.lang||'en','pause.controls',{forward:key(rm.forward),left:key(rm.left),back:key(rm.back),right:key(rm.right),cameraLeft:key(rm.cameraLeft),cameraRight:key(rm.cameraRight),attack:key(rm.attack),sling:key(rm.sling),dodge:key(rm.dodge),parry:key(rm.parry)}):`Move ${key(rm.forward)}${key(rm.left)}${key(rm.back)}${key(rm.right)} · Camera ${key(rm.cameraLeft)}/${key(rm.cameraRight)} · Attack ${key(rm.attack)} · Sling ${key(rm.sling)} · Dodge ${key(rm.dodge)} · Parry ${key(rm.parry)}`;}
const portraitCoverMq = matchMedia('(orientation: portrait) and (pointer: coarse)');
let _portraitInertEl=null,_portraitFocusEl=null;
function syncPortraitCover(){
  // §68 covered surfaces leave the tab order; RESUME explains itself.
  // §70 the covered top dialog itself is inert too (paused/settings/
  // confirm sit above the rotate prompt and stay operable).
  const covered=portraitCoverMq.matches;
  const top=typeof topDialogEl==='function'?topDialogEl():null;
  const dialogOpen=!!top;
  const coveredTop=covered&&top&&!['paused','settings','confirm-dialog','loading'].includes(top.id)?top:null;
  if(_portraitInertEl&&_portraitInertEl!==coveredTop){_portraitInertEl.inert=false;_portraitInertEl=null;}
  for(const id of ['menu','title','hud','touch']){const el=$(id);if(el&&'inert' in el)el.inert=covered||dialogOpen;} // §69 dialog inert survives rotation
  if(coveredTop&&'inert' in coveredTop){
    coveredTop.inert=true;_portraitInertEl=coveredTop;
    if(coveredTop.contains(document.activeElement)){_portraitFocusEl=document.activeElement;const r=$('rotate');if(r&&r.focus)r.focus({preventScroll:true});else document.activeElement.blur();}
  }else if(!covered&&_portraitFocusEl){
    const back=_portraitFocusEl;_portraitFocusEl=null;
    if(back.isConnected&&back.offsetParent!==null&&!back.disabled)focusVisible(back);
    else if(top&&!top.contains(document.activeElement))focusFirstIn(top);
  }
  const resume=$('btn-resume');
  if(resume){const wasResume=document.activeElement===resume;resume.disabled=covered;resume.title=covered?tx('menu.rotate','Turn your phone sideways to play'):'';const pausedOpen=$('paused')?.classList.contains('show');if(pausedOpen&&covered&&(wasResume||document.activeElement===document.body)){const t=$('btn-psettings')||$('btn-pause-report');if(t)focusVisible(t);}else if(pausedOpen&&!covered&&(document.activeElement===document.body||document.activeElement===$('rotate')))focusVisible(resume);} /* §82 portrait pause focus never stranded/RETURN */
  // §79 #paused paints above #rotate: explain the disabled RESUME inside
  // the pause screen itself (visible + describedby), not only a tooltip.
  const note=$('pause-rotate-note');
  if(note){note.textContent=covered?tx('menu.rotate','Turn your phone sideways to play'):'';note.classList.toggle('hidden',!covered);}
}
function togglePause(force) {
  if (_graphicsLost && force !== true) return; // §66 recovery cannot be resumed underneath
  if (G.phase !== 'play' && G.phase !== 'adullam' && !G.paused) return;
  if (G.paused && force !== true && portraitCoverMq.matches && (G.phase === 'play' || G.phase === 'adullam')){syncPortraitCover();return;} // never resume under the rotate prompt
  G.paused = force ?? !G.paused; if(G.paused){_holdAttackWas=false;_holdAttackArmed=false;renderPauseRecap();} show('paused', G.paused); LOG('pause_toggle', { paused: G.paused, hidden: document.hidden }); announceSr(G.paused?'announce.paused':'announce.resumed');
}

// ------------------------------------------------------------------ camera

// ------------------------------------------------------------------ phase 2: the slow-motion finishing blow (a boss, or the last of a wave): slow time, swing the camera, a white flash; a tap skips it
const FIN = { on: false, t: 0, dur: 0.9, tgt: new THREE.Vector3(), a0: 0, r0: 5, r1: 3.4, h: 1.6, dir: 1 };
let finFlashEl = null;
function finisher(target, boss) {
  if (!target || !camera || G.phase !== 'play' || FIN.on) return;
  FIN.on = true; FIN.t = 0; FIN.dur = boss ? 1.0 : 0.75; FIN.tgt.copy(target.pos); FIN.h = (target.scale || 1) * 1.15;
  const dx = camera.position.x - FIN.tgt.x, dz = camera.position.z - FIN.tgt.z; FIN.a0 = Math.atan2(dx, dz); FIN.r0 = THREE.MathUtils.clamp(Math.hypot(dx, dz), 2.5, 9);
  FIN.r1 = boss ? 3.2 + FIN.h * 1.2 : 3.0; FIN.dir = Math.random() < 0.5 ? -1 : 1; FIN.y0 = camera.position.y;
  G.slow = Math.min(G.slow, boss ? 0.2 : 0.25); G.slowT = Math.max(G.slowT || 0, FIN.dur);
  G.flashV = Math.max(G.flashV || 0, 0.55); shake(0.35); vibrate(boss ? 120 : 60);
  if (!finFlashEl) { finFlashEl = document.createElement('div'); finFlashEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40;opacity:0;background:radial-gradient(ellipse at center,rgba(255,250,235,.85),rgba(255,240,210,.35) 55%,rgba(0,0,0,0) 80%);transition:opacity .45s ease-out'; document.body.appendChild(finFlashEl); }
  finFlashEl.style.transition = 'none'; finFlashEl.style.opacity = SETTINGS.flashReduction ? '0' : reducedMotion() ? '0.35' : '1'; void finFlashEl.offsetWidth; finFlashEl.style.transition = 'opacity .5s ease-out'; finFlashEl.style.opacity = '0';
  document.body.classList.add('finisher'); LOG('finisher', { boss: !!boss, kind: target.kind });
}
function finisherEnd() { FIN.on = false; document.body.classList.remove('finisher'); if (G.slowT > 0 && G.slow < 1) { G.slowT = 0; G.slow = 1; } }
function finisherCam(dt) {
  FIN.t += dt; const k = Math.min(1, FIN.t / FIN.dur), e = k * k * (3 - 2 * k);
  const a = FIN.a0 + FIN.dir * e * 1.15, r = THREE.MathUtils.lerp(FIN.r0, FIN.r1, e), tp = FIN.tgt;
  const cx = tp.x + Math.sin(a) * r, cz = tp.z + Math.cos(a) * r;
  const cy = Math.max(hgt(cx, cz) + 0.7, THREE.MathUtils.lerp(FIN.y0, tp.y + FIN.h * 0.85, e));
  CAM.pos.set(cx, cy, cz); camera.position.copy(CAM.pos);
  CAM.tgt.lerp(tmpV2.set(tp.x, tp.y + FIN.h * 0.6, tp.z), Math.min(1, dt * 9)); camera.lookAt(CAM.tgt);
  if (k >= 1) finisherEnd();
}
addEventListener('pointerdown', () => { if (FIN.on) FIN.t = FIN.dur; }, true);
addEventListener('keydown', (ev) => { if (_graphicsLost || isTypingTarget(ev)) return; if (FIN.on && (ev.key === 'Escape' || ev.key === ' ' || ev.key === 'Enter')) FIN.t = FIN.dur; }, true);

function updateCamera(dt) {
  if (FIN.on) { if (G.cine || G.phase !== 'play') finisherEnd(); else { finisherCam(dt); return; } }
  if (G.cine) {
    const c = G.cine; let pos = c.pos, look = c.look;
    if (c.follow) { pos = c.follow.pos.clone().add(c.off); look = c.follow.pos.clone().setY(c.follow.pos.y + c.lookUp); if (c.lookX) look.x += c.lookX; }
    if (c.snap && !c.snapped) { c.snapped = true; CAM.pos.copy(pos); CAM.tgt.copy(look); }
    pos = pos.clone(); const cgy = hgt(pos.x, pos.z) + 1.0; if (pos.y < cgy) pos.y = cgy;
    CAM.pos.lerp(pos, Math.min(1, dt * 2.2)); camera.position.copy(CAM.pos);
    if (G.shake > 0) { camera.position.x += (Math.random() - 0.5) * G.shake * 0.4; camera.position.y += (Math.random() - 0.5) * G.shake * 0.4; G.shake = Math.max(0, G.shake - dt * 2.2); }
    CAM.tgt.lerp(look, Math.min(1, dt * 3)); camera.lookAt(CAM.tgt); return;
  }
  if (G.phase === 'title' && document.getElementById('menu').classList.contains('show')) {
    // main menu: the hero stands right of frame, the logo on the left; a slow drifting orbit
    const t = now() * 0.09, a = 0.25 + Math.sin(t) * 0.16, r = 4.2, cx = P.pos.x + Math.sin(a) * r, cz = P.pos.z + Math.cos(a) * r;
    CAM.pos.set(cx, Math.max(hgt(cx, cz) + 1.0, P.pos.y + 1.45 + Math.sin(t * 1.7) * 0.1), cz); camera.position.copy(CAM.pos);
    const side = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), fwd = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a));
    CAM.tgt.set(P.pos.x, P.pos.y + 2.0, P.pos.z).addScaledVector(fwd, 7).addScaledVector(side, -2.9); camera.lookAt(CAM.tgt); return;
  }
  if (G.phase === 'title') {
    const t = Math.sin(now() * 0.12); const cx = P.pos.x + 2.6 + t * 1.5, cz = P.pos.z + 4.2; CAM.pos.set(cx, Math.max(hgt(cx, cz) + 1.2, P.pos.y + 1.5), cz); camera.position.copy(CAM.pos); CAM.tgt.set(P.pos.x - 1 + t, P.pos.y + 3.2, P.pos.z - 20); camera.lookAt(CAM.tgt); return;
  }
  const b = G.boss;
  const lock = (typeof LOCKED_TARGET !== 'undefined' && isLockable(LOCKED_TARGET)) ? LOCKED_TARGET : (b && b.alive && b.state !== 'intro' ? b : null);
  let dist = CAM.dist;

  if (G.stage === 'escape' && ESC && G.phase === 'play') {
    dist = 7.8;
    if (now() - CAM.lastDrag > 1.2) {
      const az = Math.max(CAVE_Z, P.pos.z - 14), ax = WILD_PX(az);
      CAM.yaw = turnTo(CAM.yaw, Math.atan2(P.pos.x - ax, P.pos.z - az), dt * 1.8);
    }
  }

  // ── AAA Dynamic Target Framing (Goliath / Enemies) ───────
  if (lock) {
    const isGiant = lock === b && LEVEL === 1;
    dist = isGiant ? 9.8 : (WORLD === 'pit' ? 7.0 : 7.6);
    if (now() - CAM.lastDrag > 1.2) {
      const wantYaw = Math.atan2(P.pos.x - lock.pos.x, P.pos.z - lock.pos.z);
      CAM.yaw = turnTo(CAM.yaw, wantYaw, dt * 1.6);
    }
  }

  const pushing = P.state === 'push' || (P.state === 'spirit' && P.heave);
  const basePitch = pushing ? 0.1 : (WORLD === 'pit' ? 0.58 : (lock === b && LEVEL === 1 ? 0.27 : 0.30));
  // Camera-stick Y offset (clamped in pollGamepad + here).
  const wantPitch = Math.max(0.02, Math.min(0.95, basePitch + (CAM.pitchOff || 0)));
  CAM.pitch += (wantPitch - CAM.pitch) * Math.min(1, dt * 2.5);
  if (pushing) { dist = 8.4; if (now() - CAM.lastDrag > 1.5) CAM.yaw = turnTo(CAM.yaw, 0, dt * 2); }

  // Target midpoint with height compensation for Goliath
  const tgt = tmpV.set(P.pos.x, P.pos.y + (pushing ? 2.6 : 1.6), P.pos.z);
  if (lock) {
    const lockH = (lock === b && LEVEL === 1) ? 3.8 : 1.8;
    tgt.lerp(tmpV2.set(lock.pos.x, lock.pos.y + lockH, lock.pos.z), 0.28);
  }
  CAM.tgt.lerp(tgt, Math.min(1, dt * 8));

  // ── Spring-Arm Collision Check against Terrain ──────────
  const cp = Math.cos(CAM.pitch);
  let effectiveDist = dist;
  // Test 3 points along the boom arm to prevent hills popping through
  for (let step = 0.5; step <= 1.0; step += 0.25) {
    const testDist = dist * step;
    const tx = CAM.tgt.x + Math.sin(CAM.yaw) * cp * testDist;
    const tz = CAM.tgt.z + Math.cos(CAM.yaw) * cp * testDist;
    const groundH = hgt(tx, tz) + 0.9;
    const testY = CAM.tgt.y + Math.sin(CAM.pitch) * testDist;
    if (testY < groundH) {
      effectiveDist = Math.max(3.8, testDist - 0.5);
      break;
    }
  }

  // §68 boom also stops at cover colliders (pillars, prison bars, wall
  // rows), not terrain alone; a smaller minimum is allowed against cover.
  { const full={x:CAM.tgt.x+Math.sin(CAM.yaw)*cp*effectiveDist,y:CAM.tgt.y+Math.sin(CAM.pitch)*effectiveDist,z:CAM.tgt.z+Math.cos(CAM.yaw)*cp*effectiveDist};
    const ct=earliestCoverT(CAM.tgt,full,COL,coverTop);
    if(ct!==null&&ct>0.04&&ct<1)effectiveDist=Math.max(1.2,effectiveDist*ct-0.3); }
  const want = new THREE.Vector3(
    CAM.tgt.x + Math.sin(CAM.yaw) * cp * effectiveDist,
    CAM.tgt.y + Math.sin(CAM.pitch) * effectiveDist,
    CAM.tgt.z + Math.cos(CAM.yaw) * cp * effectiveDist
  );
  const gy = hgt(want.x, want.z) + 1.2;
  if (want.y < gy) want.y = gy;
  if (WORLD === 'temple') {
    want.x = THREE.MathUtils.clamp(want.x, -12.2, 12.2);
    want.z = Math.max(want.z, -15.5);
    if (want.z < -2 || Math.abs(want.x) > 8.8) want.y = Math.min(want.y, 5.9);
  }
  CAM.pos.lerp(want, Math.min(1, dt * 7.5));
  camera.position.copy(CAM.pos);
  if (G.shake > 0) { camera.position.x += (Math.random() - 0.5) * G.shake * 0.5; camera.position.y += (Math.random() - 0.5) * G.shake * 0.5; G.shake = Math.max(0, G.shake - dt * 2.2); }
  if (G.kick > 0) { camera.position.lerp(CAM.tgt, G.kick * 0.09); G.kick = Math.max(0, G.kick - dt * 4); }
  camera.lookAt(CAM.tgt);
}

// ------------------------------------------------------------------ bot (scripted play for QA: ?bot)
const BOTI = { x: 0, y: 0, push: false };
function bot(dt) {
  BOTI.x = BOTI.y = 0; if (G.phase !== 'play' || P.state === 'cine') { BOTI.push = false; return; }
  const toInput = (wx, wz) => { // world dir -> stick
    const fx = -Math.sin(CAM.yaw), fz = -Math.cos(CAM.yaw), rx = Math.cos(CAM.yaw), rz = -Math.sin(CAM.yaw); const n = Math.hypot(wx, wz) || 1; wx /= n; wz /= n;
    BOTI.x = wx * rx + wz * rz; BOTI.y = -(wx * fx + wz * fz);
  };
  if (G.stage === 'escape' && ESC) return botEscape(toInput);
  // Stage objectives a player is told on screen:
  if (LEVEL === 10 && G.stage === 'trench' && G.spirit >= 100) { press('sling'); return; } // "ACTIVATE SPIRIT TO CALL DOWN FIRE"
  if (LEVEL === 9 && G.stage === 'survival') { // "Dodge their attacks until the angel comes" — kite, do not brawl lions
    let near = null, nd = 1e9; for (const e of G.enemies) { if (!e.alive) continue; const d = e.pos.distanceTo(P.pos); if (d < nd) { nd = d; near = e; } }
    if (G.spirit >= 100 && near && nd < 8) { press('sling'); return; }
    if (near && nd < 5) { const dx = P.pos.x - near.pos.x, dz = P.pos.z - near.pos.z; toInput(dx - dz * 0.4 - P.pos.x * 0.35, dz + dx * 0.4 + (2 - P.pos.z) * 0.35); if (near.state === 'attack' && nd < 2.6 && near.st > near.hitT * 0.4) press('dodge'); }
    else toInput(-P.pos.x, 2 - P.pos.z);
    return;
  }
  if (LEVEL === 12 && (G.stage === 'gullet' || G.stage === 'ambush')) { // push south down the tract, fighting what blocks the way
    let near = null, nd = 1e9; for (const e of G.enemies) { if (!e.alive || e.state === 'spawn' && e.st < 0) continue; const d = e.pos.distanceTo(P.pos); if (d < nd) { nd = d; near = e; } }
    if (G.spirit >= 100 && near && nd < 8) { press('sling'); return; }
    if (near && nd <= 2.45) { P.yaw = Math.atan2(near.pos.x - P.pos.x, near.pos.z - P.pos.z); press('attack'); if (near.state === 'attack' && near.st > near.hitT * 0.55 && near.st < near.hitT) press('dodge'); return; }
    toInput(-P.pos.x * 0.6, 10); return;
  }
  if (G.nonCombat) { // Stephen / Lions' Den: witness, kite inside objective ring, never strike
    let near=null,nd=1e9;for(const e of G.enemies){if(!e.alive)continue;const d=e.pos.distanceTo(P.pos);if(d<nd){nd=d;near=e;}}
    const z=G.objectiveRing;let vx=z?z.x-P.pos.x:-P.pos.x,vz=z?z.z-P.pos.z:-4-P.pos.z;
    if(near&&nd<5){vx+=(P.pos.x-near.pos.x)*.9;vz+=(P.pos.z-near.pos.z)*.9;if(near.state==='attack'&&nd<2.6&&near.st>near.hitT*.45)press('dodge');}
    if(Math.hypot(vx,vz)>.7)toInput(vx,vz);return;
  }
  if (G.objective?.type==='protect') { const down=ALLIES.find(a=>a.down); if(down&&Math.hypot(down.pos.x-P.pos.x,down.pos.z-P.pos.z)>2.4){toInput(down.pos.x-P.pos.x,down.pos.z-P.pos.z);return;} }
  if (G.objective?.type==='hold'&&G.objectiveRing&&Math.hypot(P.pos.x-G.objectiveRing.x,P.pos.z-G.objectiveRing.z)>G.objectiveRing.r*.72){toInput(G.objectiveRing.x-P.pos.x,G.objectiveRing.z-P.pos.z);return;}
  if (LEVEL === 2) return bot2(toInput);
  if (LEVEL === 5 && CH.list.length) for (const c of CH.list) {
    if (c.state !== 'warn' && c.state !== 'run') continue; const rel = P.pos.clone().sub(c.pos), along = rel.dot(c.dir), lat = rel.x * c.dir.z - rel.z * c.dir.x;
    if (along > -1 && Math.abs(lat) < 2.8) { const s = Math.sign(lat) || 1; toInput(c.dir.z * s, -c.dir.x * s); if (c.state === 'run' && along < 8 && Math.abs(lat) < 1.6) press('dodge'); return; }
  }
  const b = G.boss;
  // Clear garrison/adds before duelling a later boss (a player does not
  // stand in arrow fire trading with the king); still dodge boss charges
  // and still punish boss windows.
  const addsFirst = b && LEVEL !== 1 && hostStillFighting() && !bossWindow(b)
    && b.state !== 'charge' && b.state !== 'slamWind' && b.state !== 'chargeWind';
  if (b && b.alive && b.state !== 'intro' && !addsFirst) {
    const dx = b.pos.x - P.pos.x, dz = b.pos.z - P.pos.z, d = Math.hypot(dx, dz);
    const ne = G.enemies.find(e => e.alive && e.obj.visible && e.pos.distanceTo(P.pos) < 2.6);
    if (ne && !bossWindow(b) && b.state !== 'charge' && b.state !== 'slamWind') { P.yaw = Math.atan2(ne.pos.x - P.pos.x, ne.pos.z - P.pos.z); press('attack'); return; }
    if (bossWindow(b) && LEVEL !== 1) { if (d > 2.2) { toInput(dx, dz); if (d > 7 && P.slingCd <= 0 && P.state !== 'sling') press('sling'); } else { P.yaw = Math.atan2(dx, dz); press('attack'); } return; }
    if (bossWindow(b)) { // Goliath: forehead stone from mid-range, not point-blank into his chest
      if (d < 5.5) toInput(-dx, -dz); else { toInput(dx, dz); BOTI.x *= 0.01; BOTI.y *= 0.01; }
      if (d >= 5 && P.slingCd <= 0 && P.state !== 'sling') press('sling'); return; }
    if (b.state === 'slamWind') { toInput(-dx - P.pos.x * 0.4, -dz + (-5 - P.pos.z) * 0.4); if (d < 6.5 && b.st > b.slamT * 0.45) press('dodge'); return; }
    if (b.state === 'charge') { const side = new THREE.Vector3(-b.cdir.z, 0, b.cdir.x); const rel = P.pos.clone().sub(b.pos); const s = Math.sign(side.dot(rel)) || 1; toInput(side.x * s, side.z * s); if (d < 6) press('dodge'); return; }
    if (b.state === 'chargeWind') { const s = Math.sign(-dz * -P.pos.x + dx * (-5 - P.pos.z)) || 1; toInput(-dz * s, dx * s); return; }
    if (LEVEL === 1) {
      // Spend a full Spirit meter before the window (sling press at full
      // Spirit casts Spirit instead of loosing the forehead stone), and
      // kite with arena-centre bias so the bot is not cornered on a wall.
      if (G.spirit >= 100) { press('sling'); return; }
      const cx = -P.pos.x * 0.55, cz = (-5 - P.pos.z) * 0.55;
      if (d < 7.5) toInput(-dx + cx, -dz + cz); else if (d > 11) toInput(dx, dz); else toInput(-dz + cx, dx + cz);
      return; }
    // Later bosses take real damage outside their window (hurtBoss), so the
    // QA bot fights them like a player: bow on approach, sword in reach,
    // dodge handled above for slam/charge.
    if (G.spirit >= 100 && d < 9) { press('sling'); return; }
    if (d > 2.6) { toInput(dx, dz); if (d > 6 && P.slingCd <= 0 && P.state !== 'sling' && G.spirit < 100) press('sling'); }
    else { P.yaw = Math.atan2(dx, dz); press('attack'); }
    return;
  }
  // Target choice like a player: nearby, low-HP and unshielded first, and
  // stick with a target instead of swapping to whoever strafes closest.
  let best = null, bd = 1e9, bs = 1e9;
  for (const e of G.enemies) { if (!e.alive || e.state === 'spawn' && e.st < 0) continue; const d = e.pos.distanceTo(P.pos); const score = d + e.hp / 60 + (e.shieldHp > 0 ? 2 : 0) - (BOTI.target === e ? 2.5 : 0); if (score < bs) { bs = score; bd = d; best = e; } }
  BOTI.target = best;
  if (LEVEL === 6 && bot6(toInput, best, bd)) return;
  const cap = LEVEL === 3 && (G.captives || []).find(c => !c.freed);
  if (cap && !(best && bd < 2.6)) { const cx = cap.a.pos.x - P.pos.x, cz = cap.a.pos.z - P.pos.z; if (Math.hypot(cx, cz) > 0.8) toInput(cx, cz); return; }
  if (best) {
    const dx = best.pos.x - P.pos.x, dz = best.pos.z - P.pos.z;
    // Loose the Spirit when full and foes are in range (the toast teaches
    // this for shield walls); a human would not sit on a full meter.
    if (G.spirit >= 100 && bd < 8.5) { press('sling'); return; }
    if (bd > 5 && P.slingCd <= 0 && G.spirit < 100 && STATS().sling > 0) { P.yaw = Math.atan2(dx, dz); press('sling'); }
    if (bd > 2.45) {
      // Flank shield bearers: run to their side, as the in-game toast says,
      // instead of feeding frontal BLOCKs forever.
      const frontal = best.shieldHp > 0 && Math.abs(angDiff(best.yaw, Math.atan2(P.pos.x - best.pos.x, P.pos.z - best.pos.z))) < 1.2;
      if (frontal) { const side = Math.sign(Math.sin(best.yaw) * dz - Math.cos(best.yaw) * dx) || 1; toInput(dx + Math.cos(best.yaw) * side * 2.4, dz - Math.sin(best.yaw) * side * 2.4); }
      else toInput(dx, dz);
    } else { P.yaw = Math.atan2(dx, dz); press('attack'); }
    if (best.state === 'attack' && bd < 2.3 && best.st > best.hitT * 0.55 && best.st < best.hitT) press('dodge');
  } else {
    const s = spoils.find(s => s.live); if (s) toInput(s.m.position.x - P.pos.x, s.m.position.z - P.pos.z);
    else if (LEVEL === 5 && G.stage === 'pursue') { const T = STORY_L5.tent; toInput(T.x - P.pos.x, T.z + 2.4 - P.pos.z); }
  }
}

function botEscape(toInput) {
  // QA bot for the escape: follow the wadi to the cave, sprint when they close in, roll out of a grab, and try one hide
  const E = ESC; BOTI.sprint = false;
  if (E.botHide > 0) { E.botHide -= 1 / 60; if (E.botHide <= 0 || E.near < 2.5) { E.botHide = 0; } else return; }
  const az = Math.max(CAVE_Z + 1, P.pos.z - 9); let tx = WILD_PX(az), tz = az; if (P.pos.z < CAVE_Z + 14) { tx = WILD.cave.x; tz = WILD.cave.z; }
  let near = null, nd = 1e9; for (const h of E.hunters) { if (h.state === 'wait' || h.state === 'halt' || h.state === 'stun') continue; const d = h.pos.distanceTo(P.pos); if (d < nd) { nd = d; near = h; } }
  let vx = tx - P.pos.x, vz = tz - P.pos.z; const vn = Math.hypot(vx, vz) || 1; vx /= vn; vz /= vn;
  if (near && nd < 6) { const rx = P.pos.x - near.pos.x, rz = P.pos.z - near.pos.z, rn = Math.hypot(rx, rz) || 1, w = (6 - nd) / 6 * 0.9; vx += rx / rn * w; vz += rz / rn * w; }
  toInput(vx, vz);
  if (Q.has('botlazy')) return;   // QA: let them catch David
  if (near && nd < 8 && E.stamina > 15) BOTI.sprint = true;
  if (near && near.state === 'grab' && nd < 2.4 && near.st > near.hitT * 0.3 && P.state !== 'dodge') press('dodge');
  if (!E.botHid && P.pos.z < -20 && (!near || nd > 13)) { for (const r of WILD.rocks) if (Math.hypot(P.pos.x - r.x, P.pos.z - r.z) < r.s + 1.3) { E.botHid = true; E.botHide = 2.0; BOTI.x = BOTI.y = 0; press('sling'); return; } }
}
function bot2(toInput) {
  BOTI.push = false;
  if (P.bound) { if (Math.random() < 0.04) press('sling'); return; }
  if (G.jawItem) { toInput(G.jawItem.m.position.x - P.pos.x, G.jawItem.m.position.z - P.pos.z); return; }
  let best = null, bd = 1e9, near = 0;
  for (const e of G.enemies) { if (!e.alive || e.state === 'spawn' && e.st < 0) continue; const d = e.pos.distanceTo(P.pos); if (d < 4.5) near++; if (d < bd) { bd = d; best = e; } }
  if (G.spirit >= 100 && (near >= 2 || (best && best.shieldHp > 0 && bd < 3) || P.state === 'push')) { press('sling'); return; }
  for (const a of arrows) { if (a.life <= 0) continue; const rel = tmpV.copy(P.pos).sub(a.m.position); if (rel.length() < 5 && rel.dot(a.v) > 0 && Math.random() < 0.25) { press('dodge'); break; } }
  const fight = (e) => { const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z; if (bd > 1.9) toInput(dx, dz); else { P.yaw = Math.atan2(dx, dz); press('attack'); } if (e.state === 'attack' && bd < 2.3 && e.st > e.hitT * 0.5 && e.st < e.hitT && Math.random() < 0.15) press('dodge'); };
  if (G.fin && !G.fin.collapsing && TEMPLE) {
    // Push like a player: guards spawn constantly, so fighting everything
    // within 3m means never taking hold (finale stall, 2026-12-22: 360s,
    // zero push samples, prog < 1/3). Only break off for an imminent hit
    // or an enemy already on top of Samson; being torn off costs 0.03.
    const sx = TEMPLE.spot.x - P.pos.x, sz = TEMPLE.spot.z - P.pos.z;
    if (Math.hypot(sx, sz) > 0.85 && P.state !== 'push') {
      if (best && bd < 1.2 && best.state === 'attack') return fight(best);
      toInput(sx, sz);
    } else BOTI.push = true;
    return;
  }
  if (best) return fight(best);
  const s = spoils.find(s => s.live); if (s) toInput(s.m.position.x - P.pos.x, s.m.position.z - P.pos.z);
}

// ------------------------------------------------------------------ HUD
const hud = { hp: $('hp-fill'), ghost: $('hp-ghost'), coins: $('coins'), armour: $('armour'), boss: $('boss-fill'), cd: $('sling-cd') };
let lastHud = '';
function updateHud() {
  if (G.combo && now() - G.comboT > 1.8) { G.combo = 0; $('combo').classList.remove('on'); }
  const st = STATS(); const hpP = Math.max(0, P.hp / st.maxHp * 100).toFixed(1);
  const _hb=G.boss||((G.growthBossRef&&G.growthBossRef.alive)?G.growthBossRef:null); const bp = G.fin ? (G.fin.prog * 100).toFixed(1) : _hb ? Math.max(0,_hb.hp / _hb.maxHp * 100).toFixed(1) : 0;
  const cd = LEVEL === 2 ? (100 - G.spirit).toFixed(0) : (P.slingCd / st.slingCd * 100 || 0).toFixed(0);
  const pushOn = !!(G.fin && !G.fin.collapsing && TEMPLE && Math.hypot(P.pos.x - TEMPLE.spot.x, P.pos.z - TEMPLE.spot.z) < 3.2);
  const badgeState = _hb ? (_hb.stumbleT > 0 || _hb.state === 'stumble' ? 'vuln' : (_hb.phase2 || _hb.hp / _hb.maxHp <= 0.35 ? 'enraged' : 'armoured')) : ''; const escStamina = G.stage==='escape'&&ESC ? Math.max(0,Math.min(100,ESC.stamina/STORY_L1.escape.stamina*100)) : null; const key = hpP + '|' + G.coins + '|' + G.armour + '|' + bp + '|' + cd + '|' + pushOn + '|' + Math.round(G.spirit) + '|' + (escStamina===null?'':Math.round(escStamina)) + '|' + badgeState + '|' + (SETTINGS.lang || 'en'); if (key === lastHud) return; lastHud = key;
  hud.hp.style.width = hpP + '%'; hud.ghost.style.width = hpP + '%'; hud.coins.textContent = G.coins; hud.armour.textContent = G.armour; hud.boss.style.width = bp + '%'; hud.cd.style.height = cd + '%';
  const _pb=(id,v,label)=>{const e=$(id);if(e){e.setAttribute('aria-valuenow',String(Math.round(+v)));e.setAttribute('aria-label',label);}};
  _pb('hp-bar',hpP,I18N?i18n(SETTINGS.lang||'en','hud.health',{current:Math.max(0,Math.round(P.hp)),max:st.maxHp}):'Health');
  _pb('boss-bar',bp,G.fin?tx('hud.pillarProgress','Pillar progress'):I18N?i18n(SETTINGS.lang||'en','hud.bossHealth',{name:($('bname')||{}).textContent||'Boss'}):'Boss health');
  // Non-colour-only accessibility badges (§03)
  const hpBadge = $('hp-badge');
  if (hpBadge && P) {
    const curHp = Math.round(P.hp);
    if (curHp <= 0) {
      hpBadge.textContent = tx('hud.fallen','💀 FALLEN');
      hpBadge.className = 'hp-badge crit';
    } else if (hpP <= 28) {
      hpBadge.textContent = tx('hud.hpCritical',`🚨 ${curHp} HP (CRITICAL)`,{hp:curHp});
      hpBadge.className = 'hp-badge crit';
    } else if (hpP <= 55) {
      hpBadge.textContent = tx('hud.hpWounded',`⚠️ ${curHp} HP (WOUNDED)`,{hp:curHp});
      hpBadge.className = 'hp-badge warn';
    } else {
      hpBadge.textContent = tx('hud.hp',`♥ ${curHp} HP`,{hp:curHp});
      hpBadge.className = 'hp-badge';
    }
  }
  const bossBadge = $('boss-badge');
  if (bossBadge && G.fin) { bossBadge.textContent=tx('hud.pillarBadge',`🏛 PILLARS ${Math.round(G.fin.prog*100)}%`,{pct:Math.round(G.fin.prog*100)}); bossBadge.className='boss-badge'; }
  else if (bossBadge && _hb) {
    const b = _hb;
    const bHp = Math.round(b.hp);
    if (b.stumbleT > 0 || b.state === 'stumble') {
      bossBadge.textContent = LEVEL === 1 ? tx('boss.vulnerableSling','✨ VULNERABLE · SLING TO FOREHEAD!') : tx('boss.vulnerable','✨ VULNERABLE · STRIKE NOW!');
      bossBadge.className = 'boss-badge vuln';
    } else if (b.phase2 || (b.hp / b.maxHp) <= 0.35) {
      const _bp=b._phaseShown||(b.phase2?2:1); bossBadge.textContent = _bp>=3 ? tx('boss.phaseFinal',`⚡ PHASE 3 · FINAL FURY [${bHp}/${b.maxHp}]`,{hp:bHp,max:b.maxHp}) : tx('boss.phaseEnraged',`⚡ PHASE 2 · ENRAGED [${bHp}/${b.maxHp}]`,{hp:bHp,max:b.maxHp}); // §67
      bossBadge.className = 'boss-badge enraged';
    } else {
      bossBadge.textContent = tx('boss.phaseArmoured',`👑 PHASE 1 · ARMOURED [${bHp}/${b.maxHp}]`,{hp:bHp,max:b.maxHp});
      bossBadge.className = 'boss-badge';
    }
  }
  if (escStamina!==null) { $('sp-fill').style.width = escStamina.toFixed(0) + '%'; $('b-sling').classList.remove('ready'); $('sp-wrap').classList.remove('ready'); _pb('sp-bar', escStamina, tx('hud.staminaBar','Stamina')); } /* §86 escape bar is stamina visually and for SR, never Spirit */ else { $('sp-fill').style.width = G.spirit.toFixed(0) + '%'; $('b-sling').classList.toggle('ready', G.spirit >= spiritCost()); $('sp-wrap').classList.toggle('ready', G.spirit >= spiritCost()); _pb('sp-bar', G.spirit, tx('hud.spiritBar','Spirit')); }
  $('b-push').classList.toggle('on', pushOn);
}

// ------------------------------------------------------------------ loop
const clock = new THREE.Clock();
let frames = 0, fpsAcc = 0, fpsT = 0, _lastFrameAt = 0;
const ADAPT = !Q.has('noadapt');

// ── Adaptive Quality Engine ───────────────────────────────────
// Tracks rolling FPS. Downgrades one step per 3s of sustained
// under-performance; re-upgrades one step per 10s of headroom.
const AQE = {
  lowFor: 0,  // seconds below DOWN_THRESH
  highFor: 0, // seconds above UP_THRESH
  DOWN_THRESH: 50, // fps below this → downgrade candidate
  UP_THRESH: 58,   // fps above this → upgrade candidate
  DOWN_WAIT: 3,    // seconds before downgrading
  UP_WAIT: 10,     // seconds before upgrading
  // Quality step ladder (descending order — first true step is taken)
  steps: ['bloom', 'dpr', 'shadows', 'post'],
  stepIndex: () => {
    if (bloomPass && bloomPass.enabled) return 0; // bloom on → first to drop
    if (DPR > 1.01) return 1;
    if (sun.castShadow) return 2;
    if (POST) return 3;
    return 4; // already at minimum
  },
  downgrade() {
    const idx = AQE.stepIndex();
    if (idx === 0 && bloomPass) {
      bloomPass.enabled = false;
      LOG('aqe_downgrade', { step: 'bloom_off' });
      toastText(tx('toast.qualityBloomOff','⚡ Quality: bloom disabled for smooth play'), 1800);
    } else if (idx <= 1 && DPR > 1.01) {
      DPR = Math.max(1, DPR - 0.25);
      renderer.setPixelRatio(DPR);
      onResize();
      LOG('aqe_downgrade', { step: 'dpr', dpr: DPR });
    } else if (idx <= 2 && sun.castShadow) {
      sun.castShadow = false;
      LOG('aqe_downgrade', { step: 'shadows_off' });
    } else if (idx <= 3 && POST) {
      POST = false;
      document.body.classList.remove('post');
      LOG('aqe_downgrade', { step: 'post_off' });
    }
    AQE.lowFor = 0;
    AQE.renderHud();
  },
  upgrade() {
    // Re-enable the most recently disabled feature
    if (!POST && QP[QUALITY].post) {
      POST = true;
      document.body.classList.toggle('post', POST);
      LOG('aqe_upgrade', { step: 'post_on' });
    } else if (!sun.castShadow && QP[QUALITY].shadow > 0) {
      sun.castShadow = true;
      LOG('aqe_upgrade', { step: 'shadows_on' });
    } else if (DPR < Math.min(QP[QUALITY].dpr, window.devicePixelRatio || 1) - 0.01) { // §69 never supersample past the display
      DPR = Math.min(QP[QUALITY].dpr, window.devicePixelRatio || 1, DPR + 0.25);
      renderer.setPixelRatio(DPR);
      onResize();
      LOG('aqe_upgrade', { step: 'dpr', dpr: DPR });
    } else if (bloomPass && !bloomPass.enabled && QP[QUALITY].bloom) {
      bloomPass.enabled = true;
      LOG('aqe_upgrade', { step: 'bloom_on' });
    }
    AQE.highFor = 0;
    AQE.renderHud();
  },
  renderHud() {
    const fps = G.fps || 0;
    // Always-visible numeric FPS badge (not colour-only); updates whether
    // or not the F9 detail HUD is open, so touch players can read it too.
    const badge = document.getElementById('fps-badge');
    if (badge) {
      badge.classList.toggle('warn', fps === 0 || (fps < 55 && fps >= 40));
      badge.classList.toggle('crit', fps > 0 && fps < 40);
      const label = fps > 0 ? fps + ' FPS' : '– FPS';
      if (badge.textContent !== label) badge.textContent = label;
      badge.setAttribute('aria-label', fps > 0 ? 'Performance: ' + fps + ' frames per second' : 'Performance: measuring frames per second');
      badge.title = (fps > 0 ? fps + ' frames per second' : 'Frames per second') + ' — press F9 for performance details';
    }
    const hud = document.getElementById('fps-hud');
    if (!hud || hud.style.display === 'none') return;
    const col = fps >= 55 ? '#44ff88' : fps >= 40 ? '#ffcc44' : '#ff7777';
    const calls = renderer.info.render.calls;
    const tris  = renderer.info.render.triangles;
    const qual  = bloomPass && bloomPass.enabled ? 'HIGH' : DPR > 1.01 ? 'MED+' : sun.castShadow ? 'MED' : POST ? 'LOW+' : 'LOW';
    hud.innerHTML =
      '<span style="color:' + col + ';font-size:16px;font-weight:900">' + fps + ' FPS</span>' +
      ' &nbsp;' + qual +
      ' &nbsp;DPR ' + DPR.toFixed(2) +
      '<br>Draw calls: <b>' + calls + '</b>' +
      ' &nbsp;Tris: <b>' + (tris >= 1000 ? (tris / 1000).toFixed(0) + 'k' : tris) + '</b>' +
      '<br>CPU update: <b>' + ((G.cpuU || 0)).toFixed(1) + 'ms</b>' +
      ' &nbsp;render: <b>' + ((G.cpuR || 0)).toFixed(1) + 'ms</b>';
  }
};

function frame() {
  requestAnimationFrame(frame);
  const rawDt = clock.getDelta(); let rdt = Math.min(rawDt, 0.05);
  // FPS/frame-time sampling measures gameplay only: unpaused, visible,
  // play/Adullam, and no modal hold. Menus, pause, hidden tabs and
  // choice panels must not inflate or tank the beta/AQE numbers, and a
  // long gap (tab switch, sleep, breakpoint) discards the partial
  // window instead of counting as one very slow second.
  const fpsSampling = !_graphicsLost && !document.hidden && !G.paused
    && (G.phase === 'play' || G.phase === 'adullam')
    && !(typeof modalHoldOpen === 'function' && modalHoldOpen());
  const _frameAt = performance.now();
  if (fpsSampling && rawDt <= 0.5) {
    if (_lastFrameAt) { G.frameMs = G.frameMs || []; G.frameMs.push(_frameAt - _lastFrameAt); if (G.frameMs.length > 600) G.frameMs.shift(); }
    frames++; fpsAcc += rawDt; fpsT += rawDt;
  } else {
    frames = 0; fpsAcc = 0; fpsT = 0; // gap / non-gameplay: reset the window
  }
  _lastFrameAt = _frameAt;
  if (fpsSampling && fpsT >= 1) {  // evaluate every 1 second of sampled play
    const fps = frames / fpsAcc;
    G.fps = Math.round(fps);
    G.fpsLog.push(G.fps);
    if (G.fpsLog.length > 120) G.fpsLog.shift();
    frames = 0; fpsAcc = 0; fpsT = 0;
    if (ADAPT && !G.paused && !document.hidden && (G.phase === 'play' || G.phase === 'adullam')) {
      if (fps < AQE.DOWN_THRESH) {
        AQE.lowFor += 1;
        AQE.highFor = 0;
        if (AQE.lowFor >= AQE.DOWN_WAIT) AQE.downgrade();
      } else if (fps > AQE.UP_THRESH) {
        AQE.highFor += 1;
        AQE.lowFor = 0;
        if (AQE.highFor >= AQE.UP_WAIT) AQE.upgrade();
      } else {
        AQE.lowFor = Math.max(0, AQE.lowFor - 0.5);
        AQE.highFor = Math.max(0, AQE.highFor - 0.5);
      }
    }
    AQE.renderHud();
  }
  if (document.hidden) return;
  if (_graphicsLost) { clearGameplayInput(); pollGamepad(rdt); return; } // §66 no unseen simulation/render after context loss
  if (!BOT && !G.paused && (G.phase==='play'||G.phase==='adullam') && typeof portraitCoverMq!=='undefined' && portraitCoverMq.matches) togglePause(true); // §63 never simulate unseen under rotate cover (start/retry/cine-to-play)
  if (G.paused) { pollGamepad(rdt); if(_resizeRenderPending){_resizeRenderPending=false;renderer.info.reset();if(POST&&composer)composer.render();else renderer.render(scene,camera);} return; }
  // Modal panels hold single-player simulation and input: enemies,
  // projectiles, spoils and the player freeze behind the choice, and
  // queued/held gameplay input is discarded instead of leaking out
  // on close. Rendering continues so the frozen scene stays correct
  // under the overlay; gamepad/keyboard still reach the panel.
  const modalHold = typeof modalHoldOpen === 'function' && modalHoldOpen();
  if (modalHold) { clearGameplayInput(); pollGamepad(rdt); }
  if (!modalHold && G.phase === 'play') { if (G.isEndless) { G.endlessActive = (G.endlessActive || 0) + rdt; const capLeft = Math.max(0, 180 - (G._waveScoreT || 0)); const scored = Math.min(rdt, capLeft); G._waveScoreT = (G._waveScoreT || 0) + scored; G.scoreSeconds = (G.scoreSeconds || 0) + scored; } /* §77 time score capped per wave: kiting one enemy cannot farm the record */ else G.activeSeconds = (G.activeSeconds || 0) + rdt; } // pause/hidden/panels never inflate score or mastery time
  if (G.hitstop > 0) { G.hitstop -= rdt; rdt *= reducedMotion() ? 0.55 : 0.05; }
  if (G.slowT > 0) { G.slowT -= rdt; if (G.slowT <= 0) G.slow = 1; }
  const dt = rdt * QA_SPEED * (reducedMotion() ? Math.max(G.slow, 0.78) : G.slow);
  skyMat.uniforms.uTime.value += rdt;
  const _t0 = performance.now();
  if (!modalHold && BOT) bot(dt);
  if (!modalHold) { readKeys(rdt); tickHoldAttack(); }
  if (P && !modalHold) {
    updatePlayer(dt);
    if (NET && NET.isMultiplayer) updateMultiplayer(dt);
  applyGyroAim && applyGyroAim(dt);
    for (const e of G.enemies) if (!e.gone && !(NET.isMultiplayer && NET.isCoop && e.serverEnemyId)) updateEnemy(e, dt);
    for (const a of ALLIES) updateAlly(a, dt); if (LEVEL === 6) updateL6(dt); if (G.captives.length) updateCaptives(dt); if (MELCH && MELCH.obj.visible) MELCH.update(dt); if (DEB && DEB.obj.visible) DEB.update(dt); if (CH.list.length) updateChariots(dt);
    if (G.boss && !(NET.isMultiplayer && NET.isCoop && G.boss.serverBoss)) updateBoss(G.boss, dt);
    for (const b of (G.extraBosses || [])) if (b !== G.boss) updateBoss(b, dt);
    if (MOSES) MOSES.update(dt);
    for (const a of CINE.actors) a.update(dt); if (G.storyTick) G.storyTick(dt); if (ESC) updateEscape(dt);
    if (G.phase === 'play') { tickPassives(dt); updateCombatOverhaul(dt); } // gameplay, independent of post-processing/quality
    updateAngel(dt); updateStones(dt); updateArrows(dt); updateSpoils(dt); updateFX(dt); updatePuffs(dt); updateWorld(dt); updateFinale(dt);
    // sun + shadow follow player
    sun.position.copy(P.pos).addScaledVector(SUN_DIR, 40); sun.target.position.copy(P.pos);
    // dust follows the camera area
    dust.position.set(Math.round(P.pos.x / 25) * 25, P.pos.y, Math.round(P.pos.z / 25) * 25); dust.rotation.y += dt * 0.01;
    updateCamera(rdt*QA_SPEED); updateDmg(rdt*QA_SPEED); if (G.phase === 'play' || G.phase === 'adullam') updateHud();
  }
  const _t1 = performance.now();
  G.qaFrame=(G.qaFrame||0)+1; if(QA_RENDER>1 && G.qaFrame%QA_RENDER!==0){G.cpuU=(G.cpuU||0)*.95+(_t1-_t0)*.05;return;}
  renderer.info.reset();
  if (POST && composer) {
    const gu = gradePass.uniforms;
    gu.uExp.value = renderer.toneMappingExposure;
    gu.uTime.value = (gu.uTime.value + 0.013) % 7;
    gu.uFlash.value = Math.min(G.flashV || 0, SETTINGS.flashReduction ? 0.02 : reducedMotion() ? 0.03 : 1);
    // Chromatic aberration: decays over time, boosted by hits
    if (gu.uChroma) { gu.uChroma.value = Math.max(0, (gu.uChroma.value || 0) - rdt * 3.5); }
    updateBloom(rdt);
    updateGodRay(rdt);
    updateEmbers(rdt);
    updateLightning(rdt);
    composer.render();
  } else renderer.render(scene, camera);
  if (G.flashV > 0) G.flashV = Math.max(0, G.flashV - rdt * 4);
  if (G.wantCalls) G.calls = renderer.info.render.calls;
  const _t2 = performance.now();
  G.cpuU = (G.cpuU || 0) * 0.95 + (_t1 - _t0) * 0.05; G.cpuR = (G.cpuR || 0) * 0.95 + (_t2 - _t1) * 0.05;
}

// ------------------------------------------------------------------ boot
const TIPS = [
  ['“The LORD that delivered me out of the paw of the lion, and out of the paw of the bear, he will deliver me out of the hand of this Philistine.”', '1 Samuel 17:37'],
  ['“Up; for this is the day in which the LORD hath delivered Sisera into thine hand: is not the LORD gone out before thee?”', 'Judges 4:14'],
  ['“He teacheth my hands to war, so that a bow of steel is broken by mine arms.”', 'Psalm 18:34'],
  ['“And he brought back all the goods, and also brought again his brother Lot, and his goods, and the women also, and the people.”', 'Genesis 14:16'],
  ['“Thou comest to me with a sword, and with a spear, and with a shield: but I come to thee in the name of the LORD of hosts…”', '1 Samuel 17:45'],
  ['“Be strong and of a good courage, fear not, nor be afraid of them: for the LORD thy God, he it is that doth go with thee…”', 'Deuteronomy 31:6'],
  ['“Saul hath slain his thousands, and David his ten thousands.”', '1 Samuel 18:7'],
];
{ const t = TIPS[(Math.random() * TIPS.length) | 0]; $('ltip').innerHTML = `${t[0]}<span>${t[1]} (KJV)</span>`; }
// Cave of Adullam UI hooks
if ($('btn-adullam')) $('btn-adullam').onclick = () => { requestPlayDisplay(); enterAdullam(false); };
if ($('btn-pause-adullam')) $('btn-pause-adullam').onclick = () => { requestPlayDisplay(); enterAdullam(false); };
if ($('btn-win-adullam')) $('btn-win-adullam').onclick = () => { requestPlayDisplay(); enterAdullam(true); };


// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// SCROLL OF MIGHTY ACTS (Achievements & Biblical Feats)
// Extracted to js/data/feats.js (§02 Modular Data Extraction)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function unlockFeat(id) {
  if (!SAVE.feats) SAVE.feats = {};
  if (SAVE.feats[id]) return;
  SAVE.feats[id] = true;
  writeSave();
  const f = FEATS.find(x => x.id === id);
  if (f) {
    toastText(tx('feats.unlockedToast',`🏆 FEAT UNLOCKED: ${f.name} · ${f.desc}`,{name:f.name,desc:tx('feat.'+f.id+'.desc',f.desc)}), 4500); soundCaption('caption.featUnlocked',{name:f.name}); announceSr('announce.featUnlocked',{name:f.name});
    SFX.win && SFX.win();
    bloomPulse(1.4, 0.8);
    godRayPulse(0.2);
  }
}

function renderFeats() {
  const modal = $('feats-modal'); const scroll = modal ? modal.scrollTop : 0;
  const grid = $('feats-grid'); if (!grid) return;
  grid.innerHTML = '';
  let unlockedCount = 0;
  for (const f of FEATS) {
    const isUnlocked = !!(SAVE.feats && SAVE.feats[f.id]);
    if (isUnlocked) unlockedCount++;
    const card = document.createElement('div');
    card.className = 'fcard' + (isUnlocked ? ' unlocked' : '');
    card.setAttribute('aria-label', f.name + ' — ' + (isUnlocked ? tx('menu.unlocked','Unlocked') : tx('level.locked','locked')));
    card.innerHTML = `<div class="fcard-ic">${f.ic}</div>
      <div class="fcard-body">
        <div class="fcard-nm">${f.name} ${isUnlocked ? '✓' : '🔒'}</div>
        <div class="fcard-ds">${tx('feat.'+f.id+'.desc',f.desc)}</div>
        <div class="fcard-ref">${f.ref}</div>
      </div>`;
    grid.appendChild(card);
  }
  $('feats-stats').textContent = tx('feats.stats',`Unlocked: ${unlockedCount} / ${FEATS.length} · Record Kills: ${SAVE.highKills || 0}`,{unlocked:unlockedCount,total:FEATS.length,kills:SAVE.highKills || 0});
  if (modal) modal.scrollTop = scroll;
}
async function openFeatsModal() {
  audioInit(); const flow = G.flowId || 0; await ensureI18n();
  if ((G.flowId || 0) !== flow) return; /* §78 slow dictionary load must not open the modal over a started run */
  renderFeats();
  show('feats-modal');
}


// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// DAVID'S TEN THOUSANDS (Endless Procedural Horde Survival Mode)
// 1 Samuel 18:7: "Saul hath slain his thousands, and David his ten thousands"
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const HORDE_RANKS = [
  { min: 0, title: 'STRIPLING OF BETHLEHEM', verse: '“Let no man’s heart fail because of him…” (1 Sam 17:32)' },
  { min: 50, title: 'ARMOUR-BEARER OF THE HOST', verse: '“And he became his armourbearer.” (1 Sam 16:21)' },
  { min: 150, title: 'CAPTAIN OF A THOUSAND', verse: '“Therefore Saul removed him from him, and made him his captain over a thousand.” (1 Sam 18:13)' },
  { min: 400, title: 'MIGHTY MAN OF VALOUR', verse: '“A mighty valiant man, and a man of war, and prudent in matters…” (1 Sam 16:18)' },
  { min: 1000, title: 'SLAYER OF THOUSANDS', verse: '“Saul hath slain his thousands…” (1 Sam 18:7)' },
  { min: 5000, title: 'RULER OVER ISRAEL', verse: '“Thou shalt feed my people Israel, and thou shalt be a captain…” (2 Sam 5:2)' },
  { min: 10000, title: 'DAVID’S TEN THOUSANDS (LEGEND)', verse: '“…and David his ten thousands.” (1 Sam 18:7)' }
];

function getHordeRank(kills) {
  let rank = HORDE_RANKS[0];
  for (const r of HORDE_RANKS) {
    if (kills >= r.min) rank = r;
  }
  return rank;
}

function trackGrowth(type,data={}){if(!SAVE.growth)SAVE=normalizeSave(SAVE);SAVE.growth.analytics=[...(SAVE.growth.analytics||[]),analyticsEvent(type,data)].slice(-100);writeSave();}
// Score time is active play only: pause/panels/hidden tab must not
// inflate endless/daily/group scores (wall-clock paid idle time).
function endlessSeconds(){return Math.max(0,Math.round(G.endlessActive||0))}
function endlessScore(extracted=false){const v=endlessVariant(G.endlessVariant||'laststand');return Math.round(runScore({kills:G.kills,wave:G.hordeWave||1,seconds:Math.round(G.scoreSeconds||0),parries:G.scoreParries||0,extracted})*v.scoreMult+(G.variantBonus||0))} // §77 score-bearing time/parries are per-wave capped; survival time and total parries stay uncapped stats
function applyBlessing(b){
  G.blessings=[...(G.blessings||[]),b.id]; const bm=G.blessingMods||(G.blessingMods={dmg:1,spirit:1,cd:1,parry:0,maxHp:0});
  if(b.id==='heal')P.hp=Math.min(STATS().maxHp,P.hp+STATS().maxHp*.35);
  else if(b.id==='might')bm.dmg*=1.12;
  else if(b.id==='guard'){bm.maxHp+=25;P.hp+=25;}
  else if(b.id==='spirit')bm.spirit*=1.25;
  else if(b.id==='parry')bm.parry+=45;
  else if(b.id==='spoils'){G.coins+=35+G.hordeWave*5;G.armour+=4;}
  else if(b.id==='swift')bm.cd*=.85;
  else if(b.id==='endure'){P.hp=Math.min(STATS().maxHp,P.hp+STATS().maxHp*.18);G.spirit=Math.min(100,G.spirit+40);}
  toast(`<b>${b.icon} ${b.name}</b><br>${tx('blessing.'+b.id+'.desc',b.desc)}`,2600);soundCaption('caption.blessing',{name:b.name});announceSr('announce.blessing',{name:b.name});SFX.buy();trackGrowth('blessing_choice',{id:b.id,wave:G.hordeWave});
}
let _blessingRender=null;
function blessingPanel(){
  const flow=G.flowId||0;return new Promise(res=>{
    const picks=blessingChoices(G.endlessSeed,G.hordeWave,G.blessings||[],!!G.nonCombat,dagonSamson()); /* §78 Swift only speeds a sling Samson does not carry; might still strengthens the jawbone */
    $('extract-row').style.display='none';const box=$('blessing-cards');box.innerHTML='';
    picks.forEach(b=>{const btn=document.createElement('button');btn.className='cvc';btn.dataset.blessing=b.id;btn.innerHTML=`<div class="cvc-ic">${b.icon}</div><div class="cvc-nm">${b.name}</div><div class="cvc-verse">${b.ref}</div><div class="cvc-ds"></div>`;btn.onclick=(e)=>{if((G.flowId||0)!==flow||panelTapThrough(e))return;_blessingRender=null;show('blessing-screen',false);applyBlessing(b);res(b)};box.appendChild(btn)});
    const render=()=>{$('blessing-title').textContent=tx('endless.chooseBlessing','CHOOSE A BLESSING');$('blessing-sub').textContent=tx('blessing.clearedSub',`${tx('endless.wave','Wave '+G.hordeWave,{wave:G.hordeWave})} cleared · ${tx('endless.score','Score')} ${endlessScore().toLocaleString()} · Choose 1 of 3`,{wave:tx('endless.wave','Wave '+G.hordeWave,{wave:G.hordeWave}),score:tx('endless.score','Score'),scoreValue:endlessScore().toLocaleString()});box.querySelectorAll('[data-blessing]').forEach(btn=>{const b=picks.find(x=>x.id===btn.dataset.blessing);const ds=btn.querySelector('.cvc-ds');if(b&&ds)ds.textContent=tx('blessing.'+b.id+'.desc',b.desc);});};_blessingRender=render;render();
    _panelOpenedAt=performance.now();show('blessing-screen');if(BOT)after(700,()=>box.firstChild&&box.firstChild.click());
  });
}
function extractionPanel(){
  const flow=G.flowId||0;return new Promise(res=>{
    $('blessing-cards').innerHTML='';$('extract-row').style.display='flex';
    const render=()=>{const bonus=endlessScore(true)-endlessScore(false); /* §88 exact awarded gain incl. variant multiplier/rounding */ $('blessing-title').textContent=tx('endless.extractTitle','EXTRACT OR STAND?');$('blessing-sub').textContent=tx('endless.extractSub',`Champion wave cleared. Extract now for +${bonus.toLocaleString()} honour, or risk the run for a greater record.`,{bonus:bonus.toLocaleString()});$('extract-row').setAttribute('aria-label',tx('endless.extractPrompt','Extract now with honour, or stand and risk it for greater glory?'));};_blessingRender=render;render();announceSrText(tx('endless.extractPrompt','Extract now with honour, or stand and risk it for greater glory?'));_panelOpenedAt=performance.now();show('blessing-screen');
    $('btn-extract').onclick=(e)=>{if((G.flowId||0)!==flow||panelTapThrough(e))return;_blessingRender=null;show('blessing-screen',false);res(true)};
    $('btn-stand').onclick=(e)=>{if((G.flowId||0)!==flow||panelTapThrough(e))return;_blessingRender=null;show('blessing-screen',false);res(false)};
    if(BOT)after(700,()=>$('btn-stand').click());
  });
}
// Variant long names stay English (byte-identical); Yorùbá uses the
// draft short name from the dictionary. Objective/hazard dictionary
// English matches growth.js exactly, so tx() is safe there.
const variantName=v=>curLang()==='yo'&&I18N?i18n('yo','endless.variant.'+v.id+'.name'):v.name;
async function startEndlessHorde(mode='laststand',seed=null,challenge=null,variantId=null){
  clearEconomyCheckpoint(); // endless banking is its own economy (§65)
  if(typeof mode!=='string')mode='laststand';
  bumpFlow();armBackSentinel();audioInit();show('menu',false);show('title',false);hideRunDialogs();
  if(!challenge&&!seed&&!startEndlessHorde._urlChallengeUsed){startEndlessHorde._urlChallengeUsed=true;challenge=decodeChallenge(Q.get('challenge')||'');try{const u=new URL(location.href);u.searchParams.delete('challenge');history.replaceState(null,'',u)}catch(e){}} // a friend link applies once; later menu starts are the player's own
  if(challenge&&!['laststand','daily','weekly',...ENDLESS_VARIANTS.map(v=>v.id)].includes(challenge.mode))challenge=null;
  if(challenge){mode=challenge.mode;seed=challenge.seed;variantId=challenge.variant||variantId;G.challengeTarget=challenge;}else G.challengeTarget=null; if(ENDLESS_VARIANTS.some(v=>v.id===mode)){variantId=mode;mode='laststand';} const canonicalSeed=seed||(mode==='daily'?dailySeed():mode==='weekly'?weeklyBoss().seed:null); if(mode==='daily'||mode==='weekly')variantId=canonicalChallengeVariant(mode,canonicalSeed,variantId)||dailyVariant().id; const variant=mode==='daily'&&!variantId?dailyVariant():endlessVariant(variantId||'laststand'); G.endlessVariant=variant.id; G.nonCombat=!!variant.nonCombat; G.variantBonus=0;
  LEVEL=1;UPG=UPG1;G.coins=SAVE.coins;G.armour=SAVE.armour;G.up=Object.assign(UP0(),SAVE.up);G._joshuaCoins=false;G._joshuaBonus=0;G._jawKills=0;G._chariotT=0;G._brookStoneReady=false;
  G.isEndless=true;G.endlessMode=mode;G.endlessSeed=seed||(mode==='daily'?dailySeed():mode==='weekly'?weeklyBoss().seed:`laststand-${Date.now()}`);
  { const wk=mode==='weekly'?weeklyBossForWeek(Number((String(G.endlessSeed).match(/elah-week-(-?\d+)/)||[])[1]??weeklyBoss().week)):null;
    G.weeklyBossKind=wk?wk.kind:null;G.weeklyModifier=wk?wk.modifier:null;G.weeklyBossName=wk?wk.name:null; }
  G.hordeWave=1;G.scoreSeconds=0;G.scoreParries=0;G._waveScoreT=0;G._waveScoreParries=0;G._skirmishCount=0;window._skirmishT=0;$('boss-wrap').classList.add('hidden');G.kills=0;G.parries=0;G.deaths=0;G.relics=[];/* §84 preserve a shrine vow this variant's panel cannot offer (Lions' Den non-combat pool, Dagon sling covenants) */ const _shrineUsable=G.shrineCovenant&&!(variant.nonCombat&&!['elijah','shield'].includes(G.shrineCovenant))&&!(variant.id==='dagon'&&['abraham','david'].includes(G.shrineCovenant));G.covenant=_shrineUsable?G.shrineCovenant:null;if(_shrineUsable)G.shrineCovenant=null;G.blessings=[];G.blessingMods={dmg:1,spirit:1,cd:1,parry:0,maxHp:0};G.extracted=false;G.endlessT0=now();G.endlessActive=0;G.t0=now();G.phase='cine';G.spirit=0;G.angelUsed=false;syncAngelIcon();G.angel=null;if(typeof ANGEL!=='undefined'&&ANGEL)ANGEL.obj.visible=false;if(typeof FX!=='undefined'&&FX.pillar){FX.pillar.visible=false;if(FX.pillar.material)FX.pillar.material.opacity=0;}G.slow=1;G.slowT=0;G.hitstop=0;G.boss=null;G.growthBossRef=null;clearDead();clearCaptives();for(const b of (G.extraBosses||[])){b.remove();if(b.marker)scene.remove(b.marker);}G.extraBosses=[];for(const x of spoils){x.live=false;x.count=0;x.m.visible=false;}for(const x of arrows){x.life=0;x.m.visible=false;}for(const x of stones){x.life=0;x.m.visible=false;}prompt('');
  if(!SAVE.growth)SAVE=normalizeSave(SAVE);SAVE.growth.runs++;SESSION.endless++;trackGrowth('endless_start',{mode,seed:G.endlessSeed});
  G.dailyKey=mode==='daily'?((String(G.endlessSeed).match(/\d{4}-\d{2}-\d{2}/)||[])[0]||dateKey()):null;clearBiomeOverlay();buildWorld(variant.world,true);makeHero();if(P.look!==variant.hero){P.remove();P=new Actor(variant.hero,1.02,variant.hero);P.pos.set(0,0,10);ground(P);P.yaw=Math.PI;P.play('Idle_Loop');}setLevelUI();$('who-name').textContent=mode==='daily'?`DAILY · ${variant.short}`:mode==='weekly'?'WEEKLY BOSS':variant.short;updateHeroArmorVisuals();P.hp=STATS().maxHp;P.state='idle';P.bound=false;P._rage=false;P._rageFx=false;P.parryWindow=0.24;P.counterCrit=null;/* §76 dummy parry must not farm endless (block comment: a // here swallowed spawnAllies/toast/announceSr in §75) */spawnAllies(variant.allies);toast(`<b>${variantName(variant).toUpperCase()}</b><br>${tx('endless.variant.'+variant.id+'.objective',variant.objective)}<br><i>${tx('endless.variant.'+variant.id+'.hazard',variant.hazard)}</i>`,4200);announceSr('announce.objective',{objective:tx('endless.variant.'+variant.id+'.objective',variant.objective)});
  $('hud').classList.remove('hidden');if(isTouch||BOT)$('touch').classList.remove('hidden');
  if(G.challengeTarget)toastText(tx('toast.friendChallenge',`Friend challenge: beat ${G.challengeTarget.score.toLocaleString()} by ${G.challengeTarget.name}`,{score:G.challengeTarget.score.toLocaleString(),name:G.challengeTarget.name}),4200);
  await covenantPanel();unlockFeat('covenant_vow');runEndlessLoop();
}
async function runEndlessLoop(){
  while(G.isEndless&&G.phase!=='lost'){
    const plan=endlessWavePlan(G.endlessSeed,G.hordeWave,G.weeklyBossKind,G.endlessMode==='weekly'?G.weeklyModifier:null,G.endlessVariant);G._waveScoreT=0;G._waveScoreParries=0;G.waveModifier=plan.modifier;G.wave=G.hordeWave;G.phase='play';cvOnWaveStart();
    const rank=getHordeRank(G.kills);
    const variant=endlessVariant(G.endlessVariant);$('wave').textContent=`${G.endlessMode==='daily'?tx('endless.dailyTag','DAILY')+' · '+variant.short:G.endlessMode==='weekly'?tx('endless.weeklyBossTag','WEEKLY BOSS'):variant.short} · ${tx('endless.wave','Wave '+G.hordeWave,{wave:G.hordeWave}).toUpperCase()}${plan.boss?' · '+tx('endless.championTag','CHAMPION'):plan.elite?' · '+tx('endless.eliteTag','ELITE'):''} · ${plan.modifier.toUpperCase()} · ${tx('endless.score','Score').toUpperCase()} ${endlessScore().toLocaleString()}`;announceSr('announce.wave',{wave:G.hordeWave});soundCaption('caption.horn');if(plan.boss)announceSrText(tx('endless.championWave','A champion comes — hold your ground!'),true); if(variant.id==='dagon'){shake(.35);toastText(tx('toast.pillarsTremble','The pillars tremble — keep moving!'),1800);} if(variant.id==='jericho')toastText(tx('toast.dustFalls','Dust falls from the broken wall.'),1600);
    toast(`<b>${plan.name}</b><br>${plan.modifier} · Rank: <i>${rank.title}</i>`,2800);SFX.horn();
    G.waveSpawned=plan.list.length;
    plan.list.forEach(([k0,x,z],j)=>{const k=variant.bias&&j%3===1&&!plan.boss?variant.bias:k0;const e=spawnEnemy(k,x,z,j*.45);if(e){let scale=1+(G.hordeWave-1)*.08;if(plan.modifier==='Armoured host')scale*=1.25;e.hp=e.maxHp=Math.round(e.maxHp*scale);e.dmg=Math.round((e.dmg||14)*(1+(G.hordeWave-1)*.04)*(plan.modifier==='Champion’s pride'?((plan.boss&&j===0)||(plan.elite&&j===0)?1.35:1.1):1));if(plan.modifier==='Swift host')e.speed*=1.18;if(plan.modifier==='Dust storm')e.speed*=.9;if(plan.boss&&j===0){const profile=BOSS_PROFILES[k]||BOSS_PROFILES.captain;e.growthBoss=profile;e.bossPattern=bossPatternFor({run:13+G.hordeWave,objectiveType:'assault'});e.bossName=G.endlessMode==='weekly'&&G.weeklyBossName?G.weeklyBossName:tx('endless.championOfWave','Champion of Wave '+G.hordeWave,{wave:G.hordeWave});G.growthBossRef=e;e.hp=e.maxHp=Math.round(Math.max(e.maxHp,420)*profile.hp/3.2);e.dmg*=profile.dmg;e.speed*=profile.speed;e.obj.scale.multiplyScalar(profile.scale);bossIntro(e,e.bossName);}}});
    if(variant.timedWave){let waited=0;while(waited<variant.timedWave&&!playerDown()&&G.isEndless){prompt(tx('prompt.lionsEndure',`Lions’ Den: endure ${Math.ceil(variant.timedWave-waited)}s · no weapons`,{seconds:Math.ceil(variant.timedWave-waited)}));await sleep(500);waited+=.5;}G.enemies.forEach(e=>{e.alive=false;e.state='dead';e.st=0;e.dropped=true;releaseAttackToken(e);});G.growthBossRef=null;$('boss-wrap').classList.add('hidden');prompt('');}else await until(()=>waveCleared()||playerDown());if(playerDown()||!G.isEndless)break; if(P.hp>STATS().maxHp*.5)G.variantBonus=(G.variantBonus||0)+250;
    await sleep(650);if(P.state==='dead'||G.phase==='lost')break;clearDead();recordEndlessBest(false);
    if(G.kills>=100)unlockFeat('horde_100');
    G.coins+=10+G.hordeWave*2;G.armour+=2;
    await blessingPanel();if(P.state==='dead'||G.phase==='lost')break;
    if(G.hordeWave%5===0){const extract=await extractionPanel();if(extract){G.extracted=true;break;}}
    if(G.hordeWave%3===0){if(G.relics.length<RELIC_DEFS.length){await relicPanel();unlockFeat('relic_keeper');}await upgradePanel({key:'upgrade.enterWave',fallback:`ENTER WAVE ${G.hordeWave+1}`,params:{wave:G.hordeWave+1}});} // §72 upgrade stays after every relic is owned
    G.hordeWave++;
  }
  finishEndless(!!G.extracted);
}
function recordEndlessBest(extracted){
  if(!SAVE.growth)SAVE=normalizeSave(SAVE);saveProgress();const score=endlessScore(extracted),secs=endlessSeconds();
  SAVE.highKills=Math.max(SAVE.highKills||0,G.kills);SAVE.highWave=Math.max(SAVE.highWave||0,G.hordeWave||1);
  SAVE.growth.bestScore=Math.max(SAVE.growth.bestScore||0,score);SAVE.growth.bestSeconds=Math.max(SAVE.growth.bestSeconds||0,secs);SAVE.growth.bestParries=Math.max(SAVE.growth.bestParries||0,G.parries||0);
  if(G.endlessMode==='daily'){const k=G.dailyKey||dateKey();SAVE.growth.dailyBest[k]=Math.max(SAVE.growth.dailyBest[k]||0,score);}
  SAVE.growth.variantBest[G.endlessVariant||'laststand']=Math.max(SAVE.growth.variantBest[G.endlessVariant||'laststand']||0,score);SAVE.growth.mastery.laststand=Math.max(SAVE.growth.mastery.laststand||0,G.hordeWave>=10?3:G.hordeWave>=5?2:1);
  writeSave();return score;
}
function playerDisplayName(fallback='A Mighty Man'){try{return String((SAVE.growth&&SAVE.growth.playerName)||localStorage.getItem('elah_mp_name')||localStorage.getItem('elah-player-name')||fallback).trim().slice(0,24)||fallback;}catch(e){return fallback;}}
function currentChallenge(){return encodeChallenge({mode:G.endlessMode,variant:G.endlessVariant,seed:G.endlessSeed,score:endlessScore(!!G.extracted),wave:G.hordeWave,kills:G.kills,seconds:endlessSeconds(),name:playerDisplayName()})}
function isNativeShell(){try{return !!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());}catch(e){return false;}} /* §87 native WebView: blob downloads/localhost links are false successes */
function challengeLink(){const code=currentChallenge(); if(isNativeShell()||/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname))return 'Challenge code: '+code+' (paste it in ELAH Live-Ops)'; const u=new URL(location.href);u.search='';u.searchParams.set('challenge',code);return u.toString()}
function exitEndless(){
  // Leaving endless (campaign start, Adullam, title) must not leak
  // run-scoped power into the next mode: blessings/mods, parry count,
  // variant bonus/modifier and Samson rage all end with the run.
  G.isEndless=false;G.nonCombat=false;G.challengeTarget=null;G.dailyKey=null; // §80 WITNESS/PRAYER labels must not leak into campaign
  G.blessings=[];G.blessingMods={dmg:1,spirit:1,cd:1,parry:0,maxHp:0};
  G.parries=0;G.variantBonus=0;G.waveModifier=null;G.weeklyBossKind=null;G.weeklyModifier=null;G.extracted=false;
  if(typeof P!=='undefined'&&P){P._rage=false;P._rageFx=false;P.parryWindow=0.24;}
  if(typeof stones!=='undefined')for(const s of stones){s.life=0;s.hostile=false;s.m.visible=false;s.netSeq=s.netProjectileId=s.netOwnerId=null;}
}
function renderHordeSummary(){
  const h=_hordeSummary;if(!h)return;const rank=getHordeRank(h.kills);$('ho-rank').textContent=h.extracted?tx('endless.extractedRank','EXTRACTED WITH HONOUR'):tx('rank.'+rank.min,rank.title);$('ho-title').textContent=h.extracted?tx('endless.extractedTitle','The Mighty Men Stand Down'):tx('endless.fallenTitle','The Sword Rested Not');
  $('ho-verse').innerHTML=`“Saul hath slain his thousands, and David his ten thousands.”<span>${rank.verse}</span>`;
  const target=h.challengeTarget?`<span>${tx('endless.challengeTarget','Challenge target')} <b>${h.challengeTarget.score.toLocaleString()}</b></span><span>${h.score>h.challengeTarget.score?tx('endless.challengeBeaten','✓ CHALLENGE BEATEN'):tx('endless.challengeStands','Challenge stands')}</span>`:'';
  $('ho-stats').innerHTML=`<span>${tx('endless.mode','Mode')} <b>${h.mode==='daily'?tx('endless.dailyTrial','Daily Trial')+' · '+variantName(endlessVariant(h.variant)):h.mode==='weekly'?tx('endless.weeklyBoss','Weekly Boss'):variantName(endlessVariant(h.variant))}</b></span>${h.prevBest>0&&h.score>h.prevBest?`<span><b>${tx('endless.newRecord','NEW RECORD!')}</b></span>`:''}<span>${tx('endless.variantBest','Variant best')} <b>${h.variantBest.toLocaleString()}</b></span><span>${tx('endless.score','Score')} <b>${h.score.toLocaleString()}</b></span><span aria-label="${tx('endless.wave','Wave '+h.wave,{wave:h.wave})}">${tx('endless.waveLabel','Wave')} <b>${h.wave}</b></span><span aria-label="${tx('endless.seconds',h.seconds+' seconds',{seconds:h.seconds})}">${tx('endless.time','Time')} <b>${Math.floor(h.seconds/60)}:${String(h.seconds%60).padStart(2,'0')}</b></span><span aria-label="${tx('endless.kills','Enemies defeated')} ${h.kills}">${tx('endless.killsLabel','Kills')} <b>${h.kills}</b></span><span aria-label="${tx('endless.parries','Parries')} ${h.parries}">${tx('endless.parriesLabel','Perfect parries')} <b>${h.parries}</b></span><span>${tx('endless.personalBest','Personal best')} <b>${h.personalBest.toLocaleString()}</b></span>${target}`;
}
function finishEndless(extracted){
  if(!G.isEndless||G._endlessFlow===(G.flowId||0))return;G._endlessFlow=G.flowId||0;G.isEndless=false;G.growthBossRef=null;$('boss-wrap').classList.add('hidden');G.phase=extracted?'won':'lost';expireJoshuaBonus();
  const prevBest=SAVE.growth?SAVE.growth.bestScore||0:0;const score=recordEndlessBest(extracted);if(extracted){SAVE.growth.extractions++;writeSave();}
  const name=SAVE.growth.playerName||SAVE.growth.groupName||'You';const prev=(SAVE.growth.groupScores||[]).find(r=>r.name===name);SAVE.growth.groupScores=sortGroupScores([...(SAVE.growth.groupScores||[]).filter(r=>r.name!==name),(prev&&prev.score>=score?prev:{name,score,wave:G.hordeWave})]);writeSave();
  trackGrowth(extracted?'endless_extract':'endless_death',{mode:G.endlessMode,wave:G.hordeWave,kills:G.kills,score,seconds:endlessSeconds(),parries:G.parries||0});
  $('hud').classList.add('hidden');$('touch').classList.add('hidden');
  _hordeSummary={extracted,score,prevBest,mode:G.endlessMode,variant:G.endlessVariant,wave:G.hordeWave,kills:G.kills,parries:G.parries||0,seconds:endlessSeconds(),challengeTarget:G.challengeTarget?{score:G.challengeTarget.score}:null,variantBest:SAVE.growth.variantBest[G.endlessVariant]||0,personalBest:SAVE.growth.bestScore};
  renderHordeSummary();
  show('horde-over-screen');announceSr('announce.endlessOver',{score:score.toLocaleString(),wave:G.hordeWave});extracted?SFX.win&&SFX.win():SFX.lose&&SFX.lose();renderGrowthSummary();
}
function handleEndlessDefeat(){finishEndless(false)}
function makeRecordCard(){
  const c=document.createElement('canvas');c.width=720;c.height=1280;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,0,1280);g.addColorStop(0,'#2a1607');g.addColorStop(.55,'#6b2d12');g.addColorStop(1,'#090403');x.fillStyle=g;x.fillRect(0,0,720,1280);
  x.strokeStyle='#e8c47a';x.lineWidth=8;x.strokeRect(36,36,648,1208);x.textAlign='center';x.fillStyle='#ffe2a0';const fit=(text,y,size,weight='700',family='Georgia')=>{let px=size;x.font=`${weight} ${px}px ${family}`;while(px>20&&x.measureText(text).width>620){px-=2;x.font=`${weight} ${px}px ${family}`;}x.fillText(text,360,y);};fit('ELAH WARRIOR',130,44);fit(tx('share.mightyMen','MIGHTY MEN'),225,58);fit(G.endlessMode==='weekly'?tx('share.weeklyBoss','WEEKLY BOSS'):G.endlessMode==='daily'?tx('share.dailyTrial','DAILY TRIAL'):variantName(endlessVariant(G.endlessVariant)),295,58);
  x.fillStyle='#fff4d6';x.font='700 118px system-ui';x.fillText(endlessScore(!!G.extracted).toLocaleString(),360,500);x.font='700 34px system-ui';x.fillText(tx('endless.score','Score').toUpperCase(),360,555);
  fit(`${tx('endless.wave','Wave '+G.hordeWave,{wave:G.hordeWave})} · ${tx('share.kills',G.kills+' kills',{kills:G.kills})}`,665,38,'600','system-ui');fit(tx('share.survived',`${Math.floor(endlessSeconds()/60)}:${String(endlessSeconds()%60).padStart(2,'0')} survived · ${G.parries||0} parries`,{time:`${Math.floor(endlessSeconds()/60)}:${String(endlessSeconds()%60).padStart(2,'0')}`,parries:G.parries||0}),725,38,'600','system-ui');
  x.font='italic 34px Georgia';x.fillText('“David his ten thousands.”',360,865);x.font='600 26px system-ui';x.fillText('1 Samuel 18:7',360,915);fit(tx('share.standLonger','CAN YOU STAND LONGER?'),1060,36,'700','system-ui');fit(G.endlessMode==='daily'?tx('share.dailySeed','Daily Trial · same seed for everyone'):tx('share.challengeFriend','Challenge a friend in ELAH'),1120,24,'400','system-ui');
  return c;
}
function downloadBlob(blob,filename,revokeMs=2000){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;document.body.appendChild(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),revokeMs);}} // §73 in-document anchor; throws instead of false success
// §79 share-sheet rejection (expired transient activation after the 6s
// recording / async toBlob, NotAllowedError) must not discard the file:
// only a user AbortError cancels; anything else downloads instead.
async function shareFileOrDownload(file,shareData,blob,downloadedToast,revokeMs){
  let can=false;try{can=!!(navigator.canShare&&navigator.canShare({files:[file]}));}catch(e){can=false;} /* §82 throwing canShare must not block download */ if(can){
    try{await navigator.share(shareData);return 'shared';}
    catch(e){if(e&&e.name==='AbortError')return 'aborted';}
  }
  if(isNativeShell()){toastText(tx('toast.shareUnavailableNative','Sharing is not available in this app build yet. Nothing was downloaded.'),4500);return 'unavailable';}
  downloadBlob(blob,file.name,revokeMs);toastText(downloadedToast,3500);return 'downloaded';
}
let _recordCardSharing=false,_challengeCopying=false;
async function shareRecordCard(){
  if(_recordCardSharing||_clipRecording||_challengeCopying)return; // §83/§84 one summary export at a time: share sheets/clipboard must not interleave
  _recordCardSharing=true;
  try{
    const flow=G.flowId||0;
    const score=endlessScore(!!G.extracted),variant=endlessVariant(G.endlessVariant),link=challengeLink();
    const text=tx('share.text',`I scored ${score.toLocaleString()} in ${variant.name}. Can you stand longer? ${link}`,{score:score.toLocaleString(),variant:variantName(variant),link});
    const stillOpen=()=>(G.flowId||0)===flow&&$('horde-over-screen')&&$('horde-over-screen').classList.contains('show')&&!document.hidden;
    const canvas=makeRecordCard();const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
    if(!stillOpen())return; // §83 leaving the summary discards the stale card, like recordClip
    if(!blob||!blob.size){toastText(tx('endless.shareCancelled','Sharing was cancelled or unavailable.'),3000);return;} /* §82 null toBlob made a corrupt 'null' PNG */
    const file=new File([blob],'elah-last-stand-record.png',{type:'image/png'});
    const _shareResult=await shareFileOrDownload(file,{files:[file],title:'ELAH Mighty Men: Last Stand',text},blob,tx('toast.recordCardDownloaded','Record card downloaded — share it on WhatsApp Status.'));
    if(_shareResult==='shared'||_shareResult==='downloaded')trackGrowth('share_record',{score}); /* §85 aborted share is not a share */
  }finally{_recordCardSharing=false;}
}
async function copyChallenge(){if(_challengeCopying||_recordCardSharing||_clipRecording)return;_challengeCopying=true;try{const flow=G.flowId||0,score=endlessScore(!!G.extracted),variant=endlessVariant(G.endlessVariant),link=challengeLink();const text=tx('share.challengeText',`ELAH challenge: beat my ${score.toLocaleString()} in ${variant.name}. ${link}`,{score:score.toLocaleString(),variant:variantName(variant),link});const stillOpen=()=>(G.flowId||0)===flow&&$('horde-over-screen')&&$('horde-over-screen').classList.contains('show')&&!document.hidden;try{await navigator.clipboard.writeText(text);if(!stillOpen())return;trackGrowth('copy_challenge',{score});toastText(tx('toast.challengeCopied','Challenge link copied.'),3000);}catch{if(stillOpen())toastText(tx('toast.challengeCopyManual','Copy blocked — open Live-Ops and paste a friend challenge there, or try COPY CHALLENGE again.'),4200);}}finally{_challengeCopying=false;}} /* §84/§85 snapshot first; analytics/toast only if summary still open */
let _betaReportId=null;
let _betaExportedHash=null; // hash of the draft fields last exported under _betaReportId
let _betaClearedWhileEditing=false; // §79 tombstone arrived while focused: export must not republish cleared fields
const BETA_DRAFT_IDS=['beta-category','beta-severity','beta-frequency','beta-feedback'];
const BETA_REPORT_ID_RE=/^\d{8}-\d{4}-[A-Z0-9]{4}$/;
function betaDraftStored(){try{const d=JSON.parse(localStorage.getItem('elah-beta-draft')||'null');return d&&typeof d==='object'&&!Array.isArray(d)?d:null;}catch(e){return null;}}
function betaDraftHash(values){const text=(values||BETA_DRAFT_IDS.map(id=>{const el=$(id);return el?el.value:'';})).join('\u0000');let h=5381;for(let i=0;i<text.length;i++)h=((h<<5)+h+text.charCodeAt(i))>>>0;return text.length+':'+h.toString(36);}
function betaStoredDraftHash(stored){return betaDraftHash(BETA_DRAFT_IDS.map(id=>stored&&typeof stored[id]==='string'?stored[id]:''));}
// §77 draft writes were silently swallowed: in private mode / full quota the
// typed report vanished on reload with no warning. One helper, one warning
// per failure episode, re-armed by the next successful write.
let _betaPersistWarned=false;
function persistBetaDraft(obj){
  try{localStorage.setItem('elah-beta-draft',JSON.stringify(obj));_betaPersistWarned=false;return true;}
  catch(e){if(!_betaPersistWarned){_betaPersistWarned=true;toastText(tx('settings.draftNotSaved','⚠ This beta draft could not be saved on this device — copy, download or share the report before closing.'),6000);}return false;}
}
// The report ID is persisted inside the draft so the same typed report
// keeps one ID across reload, preview, copy, download and share. It
// rotates when the draft is cleared, and after an export the next edit
// to the fields starts a new report with a fresh ID — re-exporting the
// unchanged draft keeps the exported ID for triage dedupe.
function betaReportId(forceNew=false){
  if(forceNew)_betaReportId=null;
  if(!_betaReportId){
    const stored=forceNew?null:betaDraftStored();
    if(stored&&typeof stored.reportId==='string'&&BETA_REPORT_ID_RE.test(stored.reportId))_betaReportId=stored.reportId;
    else{
      const n=new Date();
      _betaReportId=`${n.getFullYear()}${String(n.getMonth()+1).padStart(2,'0')}${String(n.getDate()).padStart(2,'0')}-${String(n.getHours()).padStart(2,'0')}${String(n.getMinutes()).padStart(2,'0')}-${Math.random().toString(36).slice(2,6).toUpperCase()}`;
      // Persist into an existing draft only: merely previewing diagnostics
      // must not resurrect a draft another tab just cleared.
      if(stored)persistBetaDraft({...stored,reportId:_betaReportId});
    }
  }
  return _betaReportId;
}
function markBetaExported(snapshot){
  // §77 copy/share await: only the exact text that left the device counts as
  // exported. An edit in another tab during the share sheet must not be
  // marked exported (CLEAR would skip its confirm) or overwritten here.
  const hash=snapshot?snapshot.hash:betaDraftHash(), reportId=snapshot?snapshot.reportId:betaReportId();
  if(betaDraftHash()!==hash||betaReportId()!==reportId)return false;
  const stored=betaDraftStored()||{};
  if(!_betaClearedWhileEditing&&!(snapshot&&snapshot.clearedWhileEditing)&&betaStoredDraftHash(stored)!==hash)return false; // §83 never overwrite a newer stored draft
  _betaExportedHash=hash;
  if(_betaClearedWhileEditing||(snapshot&&snapshot.clearedWhileEditing)){
    // §79 cleared in another tab while editing here: the export left the
    // device, but writing the focused fields back would resurrect the
    // cleared draft in every tab. Keep the tombstone fields empty.
    for(const id of BETA_DRAFT_IDS)stored[id]='';
    persistBetaDraft({...stored,reportId,exportedHash:_betaExportedHash,...(_betaClearedAt?{clearedAt:_betaClearedAt}:{})});
    return true;
  }
  for(const id of BETA_DRAFT_IDS){const el=$(id);if(el)stored[id]=el.value;}
  persistBetaDraft({...stored,reportId,exportedHash:_betaExportedHash});
  return true;
}
function betaExportSnapshot(){return {hash:betaDraftHash(),reportId:betaReportId(),clearedWhileEditing:_betaClearedWhileEditing};}
// §83 focused-field adoption intentionally leaves this tab stale. Before
// export/clear, stored fields win over that stale DOM: adopt and abort
// once instead of exporting empty text over another tab's feedback or
// clearing unseen text without its confirmation. A local persist failure
// is the exception: the DOM may be the only copy of local typing.
function guardBetaDraftCurrent(){
  if(_betaPersistWarned)return true;
  const stored=betaDraftStored();
  if(!stored||betaStoredDraftHash(stored)===betaDraftHash())return true;
  if(_betaClearedWhileEditing&&typeof stored.clearedAt==='number')return true;
  for(const id of BETA_DRAFT_IDS){const el=$(id);if(el)el.value=typeof stored[id]==='string'?stored[id]:'';}
  _betaReportId=typeof stored.reportId==='string'&&BETA_REPORT_ID_RE.test(stored.reportId)?stored.reportId:null;
  _betaExportedHash=typeof stored.exportedHash==='string'?stored.exportedHash:null;
  if(typeof stored.clearedAt==='number')_betaClearedAt=Math.max(_betaClearedAt,stored.clearedAt);
  _betaClearedWhileEditing=false;
  renderDiagnostics();
  toastText(tx('settings.draftChangedElsewhere','This draft changed in another tab — the newer draft is now shown and kept.'),5000);
  return false;
}
function betaDiagnostics(){
  const nav = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
  const doneList = Object.keys(SAVE.done || {}).filter(k => SAVE.done[k] && /^(?:[1-9]|[12]\d|3[0-6])$/.test(k)).map(Number).sort((a,b)=>a-b);
  const fpsSamples=(G.fpsLog||[]).slice(-60).filter(Number.isFinite), fpsSorted=[...fpsSamples].sort((a,b)=>a-b);
  const fpsMedian=fpsSorted.length?fpsSorted[Math.floor(fpsSorted.length/2)]:0, fpsMin=fpsSorted.length?fpsSorted[0]:0;
  const ord=typeof ORD==='function'?ORD(LEVEL):null, now=new Date(), tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'local';
  const reportId=betaReportId(); // stable across preview/copy/download/share
  const aqeDown=(G.log||[]).filter(x=>x.type==='aqe_downgrade').length, aqeUp=(G.log||[]).filter(x=>x.type==='aqe_upgrade').length;
  const val=id=>{const el=$(id);return el?el.value:'-'};
  // Gate run-scoped fields to the run they belong to: after endless ends
  // or a campaign chapter starts, stale mode/variant/seed/hordeWave must
  // not masquerade as current, and a dead boss is not the current boss.
  // The just-finished endless summary screen keeps its context.
  const endlessLive=!!G.isEndless||!!($('horde-over-screen')&&$('horde-over-screen').classList.contains('show'));
  const diagWave=endlessLive?(G.hordeWave||'-'):((G.phase==='play'||G.phase==='cine'||G.phase==='upgrade')?(G.wave||'-'):'-');
  const bossRef=[G.boss,G.growthBossRef,...(G.extraBosses||[])].find(b=>b&&b.alive&&b.obj&&b.obj.visible)||null;
  const uiScreens=[...new Set([...document.querySelectorAll('.screen.show')].map(el=>el.id).filter(id=>id&&!_dialogStack.includes(id)).concat(_dialogStack.filter(_dialogVisible),document.body.classList.contains('cine')?['cinema']:[]))];
  return [
    'ELAH WARRIOR beta report',
    `report id: ${reportId}`,
    `version: ${BUILD_VERSION} · chapters: 36 · online: hidden/disabled by default · realism: dev-only, not in public build`,
    `date/time: ${now.toISOString()} · local: ${now.toLocaleString()} ${tz} · wave: ${diagWave} · endless mode: ${endlessLive?(G.endlessMode||'-'):'-'} · endless variant: ${endlessLive?(G.endlessVariant||'-'):'-'} · endless seed: ${endlessLive?(G.endlessSeed??'-'):'-'} · boss: ${bossRef?bossRef.bossName||bossRef.kind||'boss':'-'} · boss phase: ${bossRef?(bossRef._phaseShown??(bossRef.phase2?2:1)):'-'}`,
    `category: ${val('beta-category')} · severity: ${val('beta-severity')} · frequency: ${val('beta-frequency')} · expected/screenshot/network/save attached/contact: write in feedback if relevant`,
    `level/world: ${LEVEL}/${WORLD} · chapter: ${typeof NUM==='function'?NUM(LEVEL):LEVEL} ${ord?ord.name+' · '+ord.place:''} · phase: ${G.phase} · paused: ${!!G.paused} · stage: ${G.stage || '-'} · seq: ${G.seq??'-'} · chapters done: ${doneList.length}/36`,
    `ui: ${uiScreens.join('>') || '-'}`,
    `progress: save level=${SAVE.level||1} done=[${doneList.join(',')}] coins=${SAVE.coins||0} armour=${SAVE.armour||0} upgrades=${JSON.stringify(SAVE.up||{})} feats=${Object.keys(SAVE.feats||{}).length} highKills=${SAVE.highKills||0} highWave=${SAVE.highWave||0}`,
    `session: ${sessionLine(true)}`,
    `fps: ${G.fps || 0} · fps min/median last60s: ${fpsMin}/${fpsMedian} · quality: ${QUALITY} · quality setting/auto: ${SETTINGS.q}/${SETTINGS.auto} · AQE bloom=${!!(typeof bloomPass!=='undefined'&&bloomPass&&bloomPass.enabled)} shadows=${!!(typeof sun!=='undefined'&&sun.castShadow)} post=${!!POST} downgrades/upgrades=${aqeDown}/${aqeUp} · DPR: ${DPR.toFixed(2)} · draw calls: ${renderer.info.render.calls} · tris: ${renderer.info.render.triangles}`,
    `cpu update/render ms: ${(G.cpuU || 0).toFixed(1)}/${(G.cpuR || 0).toFixed(1)} · frame median/p95/long/worst: ${perfSummary(G.frameMs||[]).medianMs}/${perfSummary(G.frameMs||[]).p95Ms}/${perfSummary(G.frameMs||[]).longFrames}/${perfSummary(G.frameMs||[]).worstMs}ms · load ms: ${nav ? Math.round(nav.duration) : 'n/a'}`,
    `preserved saves: readOnly=${SAVE_READ_ONLY} copies=${preservedCopies().map(e=>e.slot+':'+e.summary.kind).join(',')||'none'}`,
    `storage: persisted=${_persistState} (denied/unsupported = browser may evict; Export save in Settings) · device: touch=${isTouch} cores=${navigator.hardwareConcurrency || '?'} memoryGB=${navigator.deviceMemory || '?'} screen=${innerWidth}x${innerHeight} orientation=${innerWidth>=innerHeight?'landscape':'portrait'} standalone=${INSTALLED_AT_BOOT} displayMode=${DISPLAY_MODE_AT_BOOT} capacitor=${!!window.Capacitor} online=${navigator.onLine} connection=${navigator.connection?.effectiveType||'?'} input=${_lastInputKind||(isTouch?'touch':'keyboard/mouse')} ua=${navigator.userAgent}`,
    `settings: q=${SETTINGS.q} music=${SETTINGS.music} sfx=${SETTINGS.sfx} vib=${!!SETTINGS.vib} narr=${!!SETTINGS.narr} gyro=${!!SETTINGS.gyro} subs=${!!SETTINGS.subs} difficulty=${SETTINGS.difficulty} cameraSens=${SETTINGS.cameraSens} subtitleSize=${SETTINGS.subtitleSize} hudScale=${SETTINGS.hudScale} highContrast=${!!SETTINGS.highContrast} flashReduction=${!!SETTINGS.flashReduction} soundCaptions=${!!SETTINGS.soundCaptions} lang=${SETTINGS.lang || 'en'} reducedMotion=${!!SETTINGS.reducedMotion} shake=${!!SETTINGS.shake} touch=${SETTINGS.touchLayout || 'standard'} touchOpacity=${SETTINGS.touchOpacity} pushMode=${SETTINGS.pushMode} sprintMode=${SETTINGS.sprintMode} textScale=${SETTINGS.textScale} holdAttack=${!!SETTINGS.holdAttack} autoLock=${!!SETTINGS.autoLock} setupDone=${!!SETTINGS.setupDone} settingsFuture=${!!SETTINGS_FUTURE} gyroSens=${SETTINGS.gyroSens} gyroState=${typeof GYRO!=='undefined'?`${GYRO.permission}/${GYRO.listening?'listening':'idle'}`:'n/a'} invertY=${!!SETTINGS.invertY} leftStickCamera=${!!SETTINGS.leftStickCamera} remap=${JSON.stringify(SETTINGS.remap)} padRemap=${JSON.stringify(SETTINGS.padRemap)}`,
    `errors: ${ERROR_RING.length?ERROR_RING.slice(-20).map(e=>`${e.at} ${e.kind} L${e.level??'-'}/${e.phase||'-'}: ${e.msg}${e.stack?' | '+e.stack:''}`).join(' || '):'none captured'}`,
    `recent log: ${(G.log || []).slice(-30).map(x => `${x.t}:${x.type}`).join(', ') || '-'}`,
    'feedback: ' + (($('beta-feedback') && $('beta-feedback').value.trim()) || '(none written)'),
  ].join('\n');
}
function renderDiagnostics(){ const el = $('beta-diagnostics'); if (el) el.textContent = betaDiagnostics(); }
function sessionLine(best) {
  const s = Math.floor((Date.now() - SESSION.t0) / 1000), list = (a) => [...a].sort((x, y) => x - y).join(',') || 'none';
  return `session ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} · chapters attempted ${list(SESSION.tried)} (${SESSION.attempts} starts/retries) · won ${list(SESSION.won)} · deaths ${SESSION.deaths} · endless runs ${SESSION.endless}` + (best ? ` · endless best ${(SAVE.growth?.bestScore || 0).toLocaleString()} (wave ${SAVE.highWave || 0})` : '') + ` · ${QUALITY} · ${G.fps || 0}fps`;
}
function renderSessionSummary(){
  const el = $('beta-session-summary'); if (!el) return;
  if (!I18N) ensureI18n();
  const done = Object.keys(SAVE.done || {}).filter(k => SAVE.done[k] && /^(?:[1-9]|[12]\d|3[0-6])$/.test(k)).length;
  el.textContent = tx('settings.sessionSummary', `Progress: ${done}/36 chapters · Last Stand best ${(SAVE.growth?.bestScore || 0).toLocaleString()} · Wave ${SAVE.highWave || 0}`, {
    done, score: (SAVE.growth?.bestScore || 0).toLocaleString(), wave: SAVE.highWave || 0,
  }) + ' · ' + sessionLine();
}
let _betaClearedAt=0;
async function clearBetaDraft(){
  if(!guardBetaDraftCurrent())return; // §83 unseen stored draft must be shown before clear
  // §68 confirm before wiping an unexported draft (mis-tap beside SHARE).
  const hasDraft=BETA_DRAFT_IDS.some(id=>{const el=$(id);return el&&el.value&&el.selectedIndex!==0||(el&&el.id==='beta-feedback'&&el.value.trim());});
  const clearSnap=betaExportSnapshot(); // §77 confirm covers this exact draft only
  if(hasDraft&&betaDraftHash()!==_betaExportedHash){
    if(!(await confirmDialog({titleKey:'settings.clearDraft',titleFallback:'CLEAR DRAFT',textKey:'settings.clearDraftConfirm',textFallback:'Clear this beta draft? It has not been copied, downloaded or shared yet, and clearing cannot be undone.',okKey:'settings.clearDraft',okFallback:'CLEAR DRAFT'})))return;
    if(!guardBetaDraftCurrent())return;
    if(betaDraftHash()!==clearSnap.hash||betaReportId()!==clearSnap.reportId){toastText(tx('settings.draftChangedElsewhere','This draft changed in another tab — the newer draft is now shown and kept.'),5000);renderDiagnostics();return;}
  }
  _betaReportId=null; _betaExportedHash=null;
  for(const id of ['beta-category','beta-severity','beta-frequency']){const el=$(id);if(el)el.selectedIndex=0;}
  const fb=$('beta-feedback');if(fb)fb.value='';
  // Rotate explicitly and publish the empty draft + fresh ID so other
  // tabs adopt the clear instead of resurrecting the old report.
  const reportId=betaReportId(true);
  _betaClearedAt=Date.now();
  const d={reportId,clearedAt:_betaClearedAt};for(const id of BETA_DRAFT_IDS){const el=$(id);d[id]=el?el.value:'';}
  if(!persistBetaDraft(d)){ // §77 failed tombstone would resurrect the cleared draft: fall back to removal, else say so
    try{localStorage.removeItem('elah-beta-draft');}catch(e){}
    persistBetaDraft({reportId,clearedAt:_betaClearedAt}); /* §81 removal freed space: retry minimal tombstone so editing tabs adopt clear */
    if(betaDraftStored()&&!betaDraftStored().clearedAt)toastText(tx('settings.draftNotSaved','⚠ This beta draft could not be saved on this device — copy, download or share the report before closing.'),6000);
  } // §68 tombstone: editing tabs must not resurrect
  renderDiagnostics();
}
async function copyBetaReport(){
  if(!guardBetaDraftCurrent())return;
  const text = betaDiagnostics(); const snap = betaExportSnapshot();
  try { await navigator.clipboard.writeText(text); markBetaExported(snap); toastText(tx('toast.betaCopied','✅ Beta report copied — paste it to the Blossom team.'), 3200); }
  catch (e) { renderDiagnostics(); const el=$('beta-diagnostics'); if(el){const r=document.createRange();r.selectNodeContents(el);const sel=getSelection();sel.removeAllRanges();sel.addRange(r);el.focus&&el.focus();toastText(tx('toast.betaCopyBlocked','Copy blocked — diagnostics selected; copy manually or download.'),3500);}else downloadBetaReport(); }
}
function downloadBetaReport(){
  if(!guardBetaDraftCurrent())return;
  if(isNativeShell()){copyBetaReport();return;} /* §87 blob download silently does nothing in native WebView; copy is real and only marks exported on success */
  try {
    downloadBlob(new Blob([betaDiagnostics()], { type: 'text/plain' }), 'elah-beta-report.txt');
    markBetaExported(); // §73 only after the download dispatch succeeds
    toastText(tx('toast.betaDownloaded','✅ Beta report downloaded.'), 3200);
  } catch (e) {
    renderDiagnostics(); const el=$('beta-diagnostics');
    if(el){const r=document.createRange();r.selectNodeContents(el);const sel=getSelection();sel.removeAllRanges();sel.addRange(r);el.focus&&el.focus();}
    toastText(tx('toast.betaDownloadBlocked','Download blocked — diagnostics selected; copy manually.'),3500);
  }
}
let _betaSharing=false;
async function shareBetaReport(){
  if(_betaSharing)return; /* §84 double-tap: second share rejects InvalidStateError and must not copy/mark exported after abort */
  if(!guardBetaDraftCurrent())return;
  _betaSharing=true;
  try {
    const text = betaDiagnostics(); const snap = betaExportSnapshot();
    if (navigator.share) { try { await navigator.share({ title: 'ELAH beta report', text }); markBetaExported(snap); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    await copyBetaReport();
  } finally { _betaSharing=false; }
}
// Beta draft survives reload/rotation: typed words are the valuable part.
function initBetaDraft(){
  const d=betaDraftStored();
  if(d){
    for(const id of BETA_DRAFT_IDS){const el=$(id);if(el&&typeof d[id]==='string')el.value=d[id];}
    if(typeof d.reportId==='string'&&BETA_REPORT_ID_RE.test(d.reportId))_betaReportId=d.reportId;
    if(typeof d.exportedHash==='string')_betaExportedHash=d.exportedHash;
    if(typeof d.clearedAt==='number'&&Number.isFinite(d.clearedAt))_betaClearedAt=d.clearedAt; /* §85 reload must know the tombstone, else a fresh draft carrying it reads as a new clear */
  }
  for(const id of BETA_DRAFT_IDS){const el=$(id);if(!el)continue;
    const save=()=>{
      _betaClearedWhileEditing=false; // §79 new typing after a tombstone is a fresh draft
      // First edit after an export is a new report: rotate the ID.
      const rotate=!!(_betaExportedHash&&betaDraftHash()!==_betaExportedHash);
      if(rotate)_betaExportedHash=null;
      const out={reportId:betaReportId(rotate)}; if(_betaClearedAt)out.clearedAt=_betaClearedAt;
      if(_betaExportedHash)out.exportedHash=_betaExportedHash;
      for(const i of BETA_DRAFT_IDS)out[i]=$(i)?$(i).value:'';
      persistBetaDraft(out); // §77 warn once if the typed words cannot be kept
    };
    const refresh=()=>{save();renderDiagnostics();}; el.addEventListener('input',refresh);el.addEventListener('change',refresh);}
}
// Cross-tab draft adoption: another tab's typing/clear/export lands here
// live. A field being edited in this tab is never clobbered (its next
// save wins, carrying the adopted values of the other fields with it);
// the report ID/export marker adopt only when nothing here is focused.
function adoptBetaDraft(newValue){
  let d=null;
  try{d=newValue?JSON.parse(newValue):null;}catch(e){return;}
  if(d&& (typeof d!=='object'||Array.isArray(d)))return;
  const editing=BETA_DRAFT_IDS.some(id=>document.activeElement&&document.activeElement.id===id);
  if(!d&&editing&&_betaReportId){_betaClearedWhileEditing=true;_betaReportId=null;_betaExportedHash=null;_betaClearedAt=Date.now();toastText(tx('settings.draftClearedElsewhere','This draft was cleared in another tab. New typing starts a fresh report.'),4200);} /* §81 null adoption while editing is a clear, not a republish licence */
  // §68 clear tombstone from another tab: even while editing here, the
  // old report must not be republished under its old ID on next save.
  if(d&&typeof d.clearedAt==='number'&&d.clearedAt>_betaClearedAt){
    _betaClearedAt=d.clearedAt; _betaExportedHash=null;
    _betaReportId=typeof d.reportId==='string'&&BETA_REPORT_ID_RE.test(d.reportId)?d.reportId:null;
    if(editing){_betaClearedWhileEditing=true;const msg=tx('settings.draftClearedElsewhere','This draft was cleared in another tab. New typing starts a fresh report.');toastText(msg,4200);}
  }
  if(editing&&d&&d.reportId&&d.reportId===_betaReportId&&typeof d.exportedHash==='string'&&!_betaExportedHash)_betaExportedHash=d.exportedHash; // §72 export in another tab: next edit here must rotate the ID, not reuse an exported one
  for(const id of BETA_DRAFT_IDS){
    const el=$(id);if(!el||document.activeElement===el)continue;
    el.value=d&&typeof d[id]==='string'?d[id]:'';
  }
  if(!editing){
    if(d&&typeof d.clearedAt==='number')_betaClearedAt=Math.max(_betaClearedAt,d.clearedAt);
    _betaReportId=d&&typeof d.reportId==='string'&&BETA_REPORT_ID_RE.test(d.reportId)?d.reportId:null;
    _betaExportedHash=d&&typeof d.exportedHash==='string'?d.exportedHash:null;
  }
  renderDiagnostics();
}
let _applyLangDynamic=false;
function applyLanguage(){
  if(!I18N)ensureI18n();
  // Dynamic/stateful rerenders are isolated: after a partway boot failure
  // (WebGL) some later consts are still in TDZ, and one throwing rerender
  // must not stop the static labels or destroy recovery controls.
  const safe=fn=>{try{fn();}catch(_){}};
  const lang=SETTINGS.lang||'en';document.documentElement.lang=lang==='yo'?'yo':'en';
  const setI=(id,key,prefix='')=>{const el=$(id);if(el&&I18N)el.textContent=prefix+i18n(lang,key);};
  const aria=(id,key)=>{const el=$(id);if(el&&I18N)el.setAttribute('aria-label',i18n(lang,key));};
  if(I18N){
  // Menus / navigation (English dictionary copy matches the static HTML)
  setI('btn-play','menu.playCampaign');setI('btn-endless','menu.lastStand','⚔️ ');setI('btn-daily','menu.dailyTrial','☀ ');
  setI('btn-levels','menu.levels');setI('btn-feats','menu.feats','🏆 ');setI('btn-settings','menu.settings');
  setI('choose-battle','menu.chooseBattle');setI('btn-start','menu.tapToBegin');
  // Boot/WebGL recovery replaces #ltext with a message plus RELOAD and
  // COPY ERROR REPORT buttons: a language rerender must never overwrite
  // them with the plain loading label.
  {const lt=$('ltext');if($('loading').classList.contains('show')&&lt&&!lt.querySelector('button'))setI('ltext','menu.loading');}
  setI('menu-credits','menu.credits');setI('win-credits','menu.credits');setI('needs-javascript','menu.needsJavaScript');
  const bb=$('btn-back');if(bb){bb.textContent='‹';bb.setAttribute('aria-label',i18n(lang,'menu.back'));}
  aria('mp-btn-close','menu.close');
  if(!$('card').classList.contains('show'))setI('card-btn','menu.continue');
  // Endless summary actions
  setI('ho-btn-share','endless.shareCard');setI('ho-btn-clip','endless.recordClip','🎬 ');
  // Settings + accessibility labels/notes
  setI('settings-title','settings.title');setI('set-q-label','settings.graphics');setI('set-music-label','settings.music');setI('set-sfx-label','settings.sound');
  setI('set-vib-label','settings.vibration');setI('set-narr-label','settings.narrator');setI('set-shake-label','settings.cameraShake');
  setI('set-touch-label','settings.touchControls');setI('set-save-label','settings.saveBackup');
  setI('set-export-save','settings.exportSave','📤 ');setI('set-import-save','settings.importSave','📥 ');setI('set-done','menu.done');
  setI('set-lang-label','settings.language');
  setI('a11y-title','a11y.title');setI('set-motion-label','a11y.reducedMotion');setI('set-motion-note','a11y.reducedMotionNote');
  setI('set-subs-label','a11y.subtitles');setI('set-subs-note','a11y.subtitlesNote');
  setI('set-contrast-label','a11y.highContrast');setI('set-flash-label','a11y.flashReduction');setI('set-flash-note','a11y.flashReductionNote');setI('set-captions-label','a11y.captions');setI('set-captions-note','a11y.captionsNote');
  setI('beta-copy','settings.copyReport');setI('beta-download','settings.downloadReport');setI('beta-share','settings.shareReport');setI('beta-clear','settings.clearDraft');setI('beta-summary','settings.betaTitle');{const fb=$('beta-feedback');if(fb)fb.placeholder=i18n(lang,'settings.betaPlaceholder');document.querySelectorAll('[data-beta-i18n]').forEach(el=>{el.textContent=i18n(lang,el.dataset.betaI18n);});}
  // Pause / win / lose
  setI('paused-title','pause.title');setI('btn-resume','pause.resume');setI('btn-restart','pause.restart');setI('btn-menu','menu.mainMenu');
  setI('win-bygrace','win.byGrace');setI('lose-encouragement','lose.encouragement');
  // HUD labels
  {let escStage=false;try{escStage=G.stage==='escape';}catch(_){}if(!escStage)setI('spirit-label','hud.spirit');}
  {const cl=$('combo-label');if(cl)cl.textContent=i18n(lang,'hud.combo',{count:''}).replace(/\s*×\s*$/,'');}
  aria('prompt','objective.label');
  setI('btn-pause-adullam','menu.returnAdullam');setI('btn-psettings','pause.settings');setI('rotate-text','menu.rotate');
  setI('beta-refresh','settings.refreshDiagnostics');setI('beta-privacy-note','settings.betaPrivacyNote');
  setI('set-gyro-label','settings.gyroAim');setI('set-camera-label','settings.cameraSensitivity');setI('set-gyrosens-label','settings.gyroSensitivity');setI('set-gyro-cal-label','settings.gyroCalibrate');setI('set-gyro-cal','settings.gyroCalibrate');setI('set-touch-opacity-label','settings.touchOpacity');setI('set-push-mode-label','settings.pushMode');setI('set-sprint-mode-label','settings.sprintMode');setI('set-hold-toggle-note','settings.holdToggleNote');
  setI('set-hudscale-label','settings.hudScale');setI('set-inverty-label','settings.invertY');setI('set-leftstick-label','settings.leftStickCamera');setI('set-nnote','settings.narratorNote');
  setI('set-difficulty-label','settings.difficulty');setI('set-difficulty-note','settings.difficultyNote');
  setI('set-subsize-label','a11y.subtitleSize');setI('set-save-note','settings.saveNote');setI('set-apply','settings.restartToApply');
  setI('save-paste-summary','settings.pasteSave');setI('save-paste-label','settings.pasteSaveLabel');setI('set-import-paste','settings.importPastedSave');
  {const sp=$('save-paste');if(sp)sp.placeholder=i18n(lang,'settings.pasteSavePlaceholder');}
  setI('save-recovery-summary','settings.recoveryTitle');setI('save-recovery-note','settings.recoveryNote');setI('save-recovery-readonly','settings.recoveryReadOnly');safe(()=>renderRecovery());
  safe(()=>renderSessionSummary());
  setI('btn-again','menu.playAgain');setI('btn-win-adullam','menu.returnAdullam');setI('btn-retry','lose.riseAgain');
  for(const [id,k] of [['btn-adullam','menu.adullam'],['ho-btn-again','endless.fightAgain'],['ho-btn-copy','endless.copyChallenge'],['ho-btn-adullam','menu.returnAdullam'],['ho-btn-menu','menu.mainMenu'],['btn-extract','endless.extract'],['btn-stand','endless.stand'],['lose-title','lose.title'],['beta-feedback-label','settings.whatHappened'],['remap-summary','settings.keyboardControls'],['remap-note','settings.remapNote'],['remap-reset','settings.resetKeys'],['pad-remap-summary','settings.gamepadControls'],['pad-remap-note','settings.padRemapNote'],['pad-remap-reset','settings.resetPad'],['pwa-install-note',($('pwa-banner')&&$('pwa-banner').dataset.elahInstallMode==='ios-safari')?'menu.installIos':($('pwa-banner')&&$('pwa-banner').dataset.elahInstallMode==='ios-other')?'menu.installIosOther':'menu.installNote'],['pwa-install-btn',($('pwa-banner')&&$('pwa-banner').dataset.elahInstallMode)?'menu.installGotIt':'menu.install'],['update-title','menu.updateReady'],['update-note','menu.updateNote'],['update-reload-btn','menu.update'],['btn-pause-report','settings.reportBug'],['btn-reset','menu.resetProgress'],['beta-category-label','settings.reportCategory'],['beta-severity-label','settings.reportSeverity'],['beta-frequency-label','settings.reportFrequency'],['set-erase-all','settings.eraseAll']])setI(id,k);
  if(!$('blessing-screen').classList.contains('show')){setI('blessing-title','endless.chooseBlessing');setI('blessing-sub','endless.blessingSub');}
  document.querySelectorAll('#endless-variants button').forEach(b=>{b.textContent=i18n(lang,'endless.variant.'+b.dataset.variant+'.name');const obj=i18n(lang,'endless.variant.'+b.dataset.variant+'.objective'),haz=i18n(lang,'endless.variant.'+b.dataset.variant+'.hazard');b.title=obj+' '+haz;b.setAttribute('aria-label',b.textContent+'. '+obj+' '+haz);});
  aria('pwa-dismiss-btn','menu.dismiss');aria('update-dismiss-btn','menu.dismiss');
  setI('btn-leaderboard','leaderboard.button','🏆 ');setI('lb-title','leaderboard.title','🏆 ');aria('lb-close','a11y.closeLeaderboard');
  document.querySelectorAll('.lb-tab').forEach(tab=>{tab.textContent=(tab.dataset.tab==='speed'?'⚡ ':'⚔️ ')+i18n(lang,tab.dataset.tab==='speed'?'leaderboard.tabSpeed':'leaderboard.tabKills');});
  const seg=(sel,map)=>document.querySelectorAll(sel).forEach(b=>{const k=map[b.dataset.tl||b.dataset.difficulty||b.dataset.q||b.dataset.subsize||b.dataset.pushMode||b.dataset.sprintMode];if(k)b.textContent=i18n(lang,k);});
  seg('#set-touch-layout button',{standard:'settings.touchDefault',large:'settings.touchLarge',left:'settings.touchSouthpaw','left-large':'settings.touchSouthpawLarge','one-right':'settings.touchOneRight','one-left':'settings.touchOneLeft','one-right-large':'settings.touchOneRightLarge','one-left-large':'settings.touchOneLeftLarge'});setI('set-onehand-note','settings.oneHandNote');seg('#set-push-mode button,#set-sprint-mode button',{hold:'settings.hold',toggle:'settings.toggle'});
  seg('#set-difficulty button',{story:'settings.difficultyStory',warrior:'settings.difficultyWarrior',mighty:'settings.difficultyMighty'});
  seg('#set-q button',{auto:'settings.graphicsAuto',low:'settings.graphicsLow',med:'settings.graphicsMedium',high:'settings.graphicsHigh'});
  seg('#set-subsize button',{normal:'a11y.subtitleNormal',large:'a11y.subtitleLarge',xlarge:'a11y.subtitleXLarge'});
  setI('play-title','settings.play');setI('controls-title','settings.controls');setI('graphics-title','settings.graphicsSound');safe(()=>syncSettingsBanner());
  setI('set-textscale-label','settings.textScale');setI('set-textscale-note','settings.textScaleNote');
  setI('set-holdattack-label','settings.holdAttack');setI('set-holdattack-note','settings.holdAttackNote');
  setI('set-autolock-label','settings.autoLock');setI('set-autolock-note','settings.autoLockNote');
  setI('lo-title','liveops.title');setI('lo-progress-title','liveops.progressTitle');setI('lo-rank-label','liveops.yourRank');setI('lo-close','liveops.returnBattle');
  setI('feats-title','feats.title');setI('feats-close','feats.close');
  setI('upgrade-title','upgrade.title');setI('upgrade-spend','upgrade.spend');setI('covenant-title','covenant.title');setI('covenant-sub','covenant.sub');setI('relic-title','relic.title');setI('relic-sub','relic.sub');setI('relic-skip','relic.skip');
  if($('btn-liveops'))$('btn-liveops').textContent='📜 '+seasonFor().name.toUpperCase();
  safe(()=>preserveFocus(()=>{renderRemap();renderPadRemap();renderSettings();}));
  const skip=$('story-skip');if(skip)skip.textContent=i18n(lang,'prompt.tapToSkip');
  let escUI=false;try{escUI=G.stage==='escape';}catch(_){}
  for(const[id,k]of[['b-parry','action.parry'],['b-exec','action.execute'],['b-lock','action.lockOn'],['btn-pause','action.pause'],['btn-mute','action.sound'],['c','hud.gameView'],['endless-variants','menu.endlessVariants'],['set-music','settings.musicVolume'],['set-sfx','settings.soundVolume'],['set-camera','settings.cameraSensitivity'],['set-hudscale','settings.hudScale'],['set-textscale','settings.textScale'],['set-touch-opacity','settings.touchOpacity'],['set-gyrosens','settings.gyroSensitivity'],['sp-bar',escUI?'hud.staminaBar':'hud.spiritBar']])aria(id,k);safe(()=>syncAngelIcon());
  if(escUI){setI('spirit-label','hud.stamina');const goal=$('goal');if(goal&&!goal.classList.contains('hidden'))goal.querySelector('span').textContent=i18n(lang,'goal.cave');}
  safe(()=>syncCombatLabels()); safe(()=>{lastHud='';});
  {const bs=$('beta-summary');if(bs)bs.textContent=lang==='yo'?i18n(lang,'settings.feedback')+' & '+i18n(lang,'settings.diagnostics'):'BETA FEEDBACK & DIAGNOSTICS';const bc=$('beta-checklist');if(bc&&bc.querySelector('b'))bc.querySelector('b').textContent=lang==='yo'?i18n(lang,'settings.betaChecklist'):'Beta checklist';}
  }
  document.querySelectorAll('#set-lang button').forEach(b=>{b.classList.toggle('on',b.dataset.lang===lang);b.setAttribute('aria-pressed',String(b.dataset.lang===lang))});
  const note=$('set-lang-note');if(note&&I18N)note.textContent=i18n(lang,'settings.languageDraftNote');
  safe(()=>{document.querySelectorAll('.lvc:not(.soon)').forEach(levelCardState);});
  if($('title')&&$('title').classList.contains('show'))safe(()=>{renderTitle();});
  // Dynamic copy follows the language too: the pause recap (objective +
  // remapped controls) and the menu (Continue, growth summary, next
  // goal). renderMenu re-enters applyLanguage via renderGrowthSummary,
  // so the guard keeps that to one dynamic pass.
  safe(()=>{if(_confirmRender)_confirmRender();});
  safe(()=>{if(_cardRender&&$('card').classList.contains('show'))_cardRender();});
  safe(()=>{if(_blessingRender&&$('blessing-screen').classList.contains('show'))_blessingRender();});
  safe(()=>{if(_covenantRender&&$('covenant-screen').classList.contains('show'))_covenantRender();});
  safe(()=>{if(_relicRender&&$('relic-screen').classList.contains('show'))_relicRender();});
  safe(()=>{if(_upgradeRender&&$('upgrade').classList.contains('show'))_upgradeRender();});
  safe(()=>{if($('feats-modal').classList.contains('show'))renderFeats();}); // §74 dynamic panels follow language
  safe(()=>{if($('liveops-modal').classList.contains('show'))renderLiveOps();});
  safe(()=>{if($('horde-over-screen').classList.contains('show'))renderHordeSummary();});
  safe(()=>{if($('win').classList.contains('show'))renderWinSummary();});
  safe(()=>{if(_graphicsLost&&_recoveryRender)_recoveryRender();}); // §66
  safe(()=>{if(_promptSpec&&promptWant)prompt(tx(_promptSpec.key,_promptSpec.fallback,_promptSpec.params),_promptSpec.urgent,true,true);});
  if(!_applyLangDynamic){
    _applyLangDynamic=true;
    try{
      safe(()=>{if(G.paused)renderPauseRecap();});
      safe(()=>renderMenu());
    }finally{_applyLangDynamic=false;}
  }
}
document.querySelectorAll('#set-lang button').forEach(b=>b.onclick=()=>{SETTINGS.lang=b.dataset.lang;saveSettings();applyLanguage();renderGrowthSummary();});
function renderNextGoal(){
  const el=$('next-goal');if(!el)return;if(!SAVE.growth)SAVE=normalizeSave(SAVE);
  const goal=nextGoal({done:SAVE.done||{},bestWave:SAVE.highWave||0,dailyDone:!!SAVE.growth.dailyBest[dateKey()],runs:SAVE.growth.runs||0});
  const stars=Object.values(SAVE.growth.mastery||{}).reduce((a,v)=>a+(+v||0),0);
  if(!I18N)ensureI18n();
  const lang=SETTINGS.lang||'en';
  const label=I18N?i18n(lang,`goal.${goal.id}.label`,{finished:goal.finished}):goal.label;
  const detail=I18N?i18n(lang,`goal.${goal.id}.detail`,{finished:goal.finished}):goal.detail;
  const b=document.createElement('b');b.textContent=`${tx('menu.nextGoal','NEXT GOAL')}: ${label}`;
  const small=document.createElement('small');small.textContent=`${detail} · ${tx('menu.mastery','Mastery')} ${stars}★ · ${masteryTitle(stars)}`;
  el.replaceChildren(b,small);
}
let _clipRecording=false;
async function recordClip(){
  if(_clipRecording||_recordCardSharing||_challengeCopying)return; /* §84 one summary export at a time */
  const canvas=renderer&&renderer.domElement;
  if(!canvas||!canvas.captureStream||typeof MediaRecorder==='undefined'){toastText(tx('endless.clipUnsupported','Clip recording is not supported on this device — share the record card instead.'),3600);return;}
  _clipRecording=true;let stream=null,rec=null; const clipFlow=G.flowId||0; const clipStillOpen=()=> (G.flowId||0)===clipFlow && $('horde-over-screen') && $('horde-over-screen').classList.contains('show') && !document.hidden; /* §81 leaving summary discards clip */
  try{
    stream=canvas.captureStream(30);const mime=['video/webm;codecs=vp9','video/webm','video/mp4'].find(m=>MediaRecorder.isTypeSupported(m));
    // Cap the bitrate (6s ≈ 1.9MB) so a high-DPR canvas cannot produce
    // an unshareable file; the byte cap below is a hard stop, never a
    // silent truncation that shares a corrupt clip as success.
    rec=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:2500000});
    const chunks=[];let bytes=0;const CAP=12*1024*1024;let capHit=false;
    rec.ondataavailable=e=>{
      if(!e.data||!e.data.size||capHit)return;
      if(bytes+e.data.size>CAP){capHit=true;try{if(rec.state!=='inactive')rec.stop();}catch(_){}return;}
      chunks.push(e.data);bytes+=e.data.size;
    };
    const done=new Promise((res,rej)=>{rec.onstop=res;rec.onerror=e=>rej((e&&e.error)||new Error('recorder error'));});
    toastText(tx('toast.recordingClip','🎬 Recording 6 seconds of the Last Stand scene…'),2600);rec.start();
    await new Promise(res=>setTimeout(res,6000)); /* raw timer */
    if(rec.state!=='inactive')rec.stop();await done;
    if(!clipStillOpen())return; /* §81 no share sheet over next run/menu */
    if(capHit||!chunks.length||bytes===0)throw new Error('clip too large or empty');
    const blob=new Blob(chunks,{type:rec.mimeType||'video/webm'});const ext=(rec.mimeType||'').includes('mp4')?'mp4':'webm';
    const file=new File([blob],'elah-last-stand.'+ext,{type:blob.type});
    const _clipResult=await shareFileOrDownload(file,{files:[file],title:'ELAH Mighty Men: Last Stand',text:tx('share.clipText','Can you stand longer in ELAH?')},blob,tx('toast.clipDownloaded','Clip downloaded — share it on WhatsApp Status.'),3000);
    if(_clipResult==='shared'||_clipResult==='downloaded')trackGrowth('record_clip',{bytes:blob.size}); /* §85 aborted clip share is not a share */
  }catch(e){toastText(tx('toast.clipCancelled','Clip recording was cancelled or unavailable.'),3000);}
  finally{_clipRecording=false;try{if(rec&&rec.state!=='inactive')rec.stop();}catch(e){}if(stream)stream.getTracks().forEach(t=>t.stop());}
}
function renderGrowthSummary(){applyLanguage();renderNextGoal();const el=$('growth-summary');if($('btn-liveops'))$('btn-liveops').textContent='📜 '+seasonFor().name.toUpperCase();if(!el)return;if(!SAVE.growth)SAVE=normalizeSave(SAVE);const wb=weeklyBoss();const lang=SETTINGS.lang||'en';const summary=I18N?i18n(lang,'menu.bestSummary',{score:SAVE.growth.bestScore.toLocaleString(),wave:SAVE.highWave||0,dailyBest:(SAVE.growth.dailyBest[dateKey()]||0).toLocaleString()}):`LAST STAND BEST ${SAVE.growth.bestScore.toLocaleString()} · WAVE ${SAVE.highWave||0} · DAILY BEST ${(SAVE.growth.dailyBest[dateKey()]||0).toLocaleString()}`;el.textContent=`${summary} · ${dailyVariant().short} · WEEKLY BOSS ${wb.name.toUpperCase()}`;}
if($('btn-endless'))$('btn-endless').onclick=()=>{requestPlayDisplay();startEndlessHorde('laststand');};
if($('btn-daily'))$('btn-daily').onclick=()=>{requestPlayDisplay();startEndlessHorde('daily');};document.querySelectorAll('[data-variant]').forEach(b=>b.onclick=()=>{requestPlayDisplay();startEndlessHorde(b.dataset.variant);});
if($('btn-liveops'))$('btn-liveops').onclick=openLiveOpsModal;
if($('lo-close'))$('lo-close').onclick=()=>{show('liveops-modal',false);};
if($('btn-feats'))$('btn-feats').onclick=openFeatsModal;
if($('feats-close'))$('feats-close').onclick=()=>show('feats-modal',false);
if($('ho-btn-again'))$('ho-btn-again').onclick=()=>{requestPlayDisplay();const mode=G.endlessMode||'laststand';const currentSeed=mode==='daily'?dailySeed():mode==='weekly'?weeklyBoss().seed:null;const reuseSeed=!!G.challengeTarget||(currentSeed!==null&&G.endlessSeed===currentSeed);startEndlessHorde(mode,reuseSeed?G.endlessSeed:null,G.challengeTarget||null,reuseSeed||mode==='laststand'?(G.endlessVariant||null):null);}; /* §86 AGAIN after UTC rollover starts today's/this week's trial, not yesterday's record */
if($('ho-btn-share'))$('ho-btn-share').onclick=()=>shareRecordCard().catch(()=>toastText(tx('endless.shareCancelled','Sharing was cancelled or unavailable.'),3000));
if($('ho-btn-clip'))$('ho-btn-clip').onclick=()=>recordClip();
if($('ho-btn-copy'))$('ho-btn-copy').onclick=copyChallenge;
if($('ho-btn-adullam'))$('ho-btn-adullam').onclick=()=>{requestPlayDisplay();show('horde-over-screen',false);enterAdullam(false);};
if($('ho-btn-menu'))$('ho-btn-menu').onclick=()=>{show('horde-over-screen',false);renderMenu();renderGrowthSummary();show('menu');};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PILLAR 5: LIVE-OPS & RELIC WAR BONDS ("CHRONICLES OF THE COVENANT")
// Season 1: THE SIFTING OF GIDEON (Judges 7:4–7)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const LIVE_OPS = {
  season: 1,
  seasonName: 'SEASON 1 · THE SIFTING OF GIDEON',
  verse: '“The people are yet too many; bring them down unto the water, and I will try them for thee there…” — JUDGES 7:4',
  tiers: [
    { tier: 1, xpReq: 0, title: 'Recruit of the Spring of Harod', rewardTitle: 'Pitcher of Gideon', icon: '🏺', unlocked: true },
    { tier: 2, xpReq: 150, title: 'Warrior of the Three Hundred', rewardTitle: 'Torches of Moreh', icon: '🔥', unlocked: false },
    { tier: 3, xpReq: 350, title: 'Shieldbearer of Ephraim', rewardTitle: 'Gilded Bronze Greaves', icon: '🛡️', unlocked: false },
    { tier: 4, xpReq: 600, title: 'Captain of the Valley', rewardTitle: 'Shofar of Jubilee', icon: '📯', unlocked: false },
    { tier: 5, xpReq: 1000, title: 'Champion of Mount Tabor', rewardTitle: 'Sword of the LORD & of Gideon', icon: '⚔️', unlocked: false },
  ]
};

function getWarBondXP() {
  const finished = LEVEL_ORDER.filter(l => SAVE.done && SAVE.done[l.run]).length;
  return (SAVE.highKills || 0) * 12 + finished * 100;
}

// Live-Ops writes are transactional: mutate + analytics in one writeSave,
// and roll the whole in-memory SAVE back when storage refuses (read-only
// preserved save, quota) so the panel never claims a save that did not
// happen and a later unrelated write cannot resurrect the rejected edit.
function liveOpsSaveTransaction(mutate, analyticsType, analyticsData) {
  const before = JSON.stringify(SAVE);
  try {
    if (!SAVE.growth) SAVE = normalizeSave(SAVE);
    mutate(SAVE.growth);
    SAVE = normalizeSave(SAVE);
    if (analyticsType) SAVE.growth.analytics = [...(SAVE.growth.analytics || []), analyticsEvent(analyticsType, analyticsData || {})].slice(-100);
  } catch (e) { SAVE = normalizeSave(JSON.parse(before)); return false; }
  if (!writeSave()) { SAVE = normalizeSave(JSON.parse(before)); return false; }
  return true;
}
function refocusLiveOps(id) {
  const modal = $('liveops-modal');
  if (modal && modal.classList.contains('show')) { const el = $(id); if (el) el.focus({ preventScroll: true }); }
}

function renderSocialPanel(){
  const box=$('lo-social');if(!box)return;if(!SAVE.growth)SAVE=normalizeSave(SAVE);
  // §74 rerender (language/cross-tab) preserves unsaved typing, focus
  // and selection; untouched inputs adopt the newly saved values.
  const prevInputs={};const prevSeeds=box._seeds||{};
  for(const id of ['lo-player','lo-group','lo-group-code','lo-group-data','lo-challenge']){const el=$(id);if(el)prevInputs[id]=el.value;}
  const activeId=document.activeElement&&box.contains(document.activeElement)?document.activeElement.id:null;
  const selStart=activeId&&document.activeElement.selectionStart,selEnd=activeId&&document.activeElement.selectionEnd;
  const seeds={};box._seeds=seeds;
  const g=SAVE.growth,wb=weeklyBoss(),season=seasonFor();box.textContent='';
  const h=document.createElement('b');h.textContent=tx('liveops.socialHeading','⚔ MIGHTY MEN · GROUP & WEEKLY BOSS');box.appendChild(h);
  const info=document.createElement('div');info.textContent=tx('liveops.info',`${season.name} · ends ${season.ends}. Weekly boss: ${wb.name} in ${endlessVariant(wb.variant).name} (${wb.modifier}). Public online stays off; group records below live on this device until delight approves accounts/hosting/moderation.`,{season:season.name,ends:season.ends,boss:wb.name,variant:variantName(endlessVariant(wb.variant)),modifier:wb.modifier});box.appendChild(info);
  const mk=(label,val,ph,id)=>{const l=document.createElement('label');l.textContent=label;const i=document.createElement('input');seeds[id]=val||'';i.value=(id in prevInputs&&prevInputs[id]!==(prevSeeds[id]||''))?prevInputs[id]:(val||'');i.placeholder=ph;i.maxLength=32;l.appendChild(i);box.appendChild(l);return i};
  const player=mk(tx('liveops.warriorName','Warrior name'),g.playerName,'e.g. Michael','lo-player');player.id='lo-player';
  const group=mk(tx('liveops.groupLabel','Group / church / clan'),g.groupName,'e.g. Blossom Mighty Men','lo-group');group.id='lo-group';
  const code=mk(tx('liveops.groupCode','Group code'),g.groupCode,'e.g. BLOSSOM-1','lo-group-code');code.id='lo-group-code';
  const row=document.createElement('div');row.className='row';box.appendChild(row);
  const save=document.createElement('button');save.id='lo-save-group';save.textContent=tx('liveops.saveGroup','SAVE GROUP');save.onclick=()=>{const attempted={player:player.value,group:group.value,code:code.value};const ok=liveOpsSaveTransaction(gr=>{gr.playerName=attempted.player.trim().slice(0,24);gr.groupName=attempted.group.trim().slice(0,32);gr.groupCode=attempted.code.trim().toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,16);},'group_save',{hasGroup:!!attempted.group.trim()});renderSocialPanel();renderGrowthSummary();if(!ok){const p2=$('lo-player'),g2=$('lo-group'),c2=$('lo-group-code');if(p2)p2.value=attempted.player;if(g2)g2.value=attempted.group;if(c2)c2.value=attempted.code;refocusLiveOps('lo-save-group');toastText(tx('storage.failed','This browser could not save progress. Export your save from Settings before closing.'),3200);return;}refocusLiveOps('lo-save-group');toastText(tx('liveops.groupSaved','Group saved on this device.'),1800)};row.appendChild(save);
  const weekly=document.createElement('button');weekly.id='lo-weekly';weekly.textContent=tx('liveops.fightWeekly',`FIGHT WEEKLY BOSS · ${wb.name.toUpperCase()} · ${endlessVariant(wb.variant).short}`,{name:wb.name.toUpperCase(),variant:curLang()==='yo'&&I18N?i18n('yo','endless.variant.'+wb.variant+'.name'):endlessVariant(wb.variant).short})+' · '+wb.modifier+' · WAVE 5';weekly.onclick=()=>{requestPlayDisplay();show('liveops-modal',false);const fresh=weeklyBoss();startEndlessHorde('weekly',fresh.seed,null,fresh.variant)};row.appendChild(weekly); /* §86 render-captured weekly boss must not go stale across rollover */
  const board=document.createElement('div');board.id='lo-board';const rows=sortGroupScores(g.groupScores||[]);board.textContent=rows.length?tx('liveops.boardTitle','Local leaderboard: '+rows.slice(0,10).map((r,i)=>`${i+1}. ${r.name} — ${r.score.toLocaleString()} (wave ${r.wave})`).join(' · '),{rows:rows.slice(0,10).map((r,i)=>tx('liveops.boardRow',`${i+1}. ${r.name} — ${r.score.toLocaleString()} (wave ${r.wave})`,{rank:i+1,name:r.name,score:r.score.toLocaleString(),wave:r.wave})).join(' · ')}):tx('liveops.boardEmpty','Local leaderboard: finish a Last Stand run to place your first record.');box.appendChild(board);
  const best=document.createElement('div');{const time=`${Math.floor(g.bestSeconds/60)}:${String(g.bestSeconds%60).padStart(2,'0')}`;best.textContent=tx('liveops.personalBestLine',`Personal best ${g.bestScore.toLocaleString()} · longest ${time} · perfect parries ${g.bestParries} · runs ${g.runs} · extractions ${g.extractions} · local analytics events ${g.analytics.length} (never sent automatically).`,{score:g.bestScore.toLocaleString(),time,parries:g.bestParries,runs:g.runs,extractions:g.extractions,events:g.analytics.length});}box.appendChild(best);
  const funnel=analyticsFunnel(g.analytics||[]);const stats={chapters:finishedChapterCount(SAVE.done||{}),runs:g.runs,bestScore:g.bestScore,bestParries:g.bestParries,extractions:g.extractions,shares:funnel.shares};
  const seasonBox=document.createElement('div');seasonBox.id='lo-season-objectives';{const objectives=seasonObjectives(stats).map(o=>`${o.done?'✓':'○'} ${o.name} (${o.progress.toLocaleString()}/${o.target.toLocaleString()}) → ${o.title}`).join(' · ');seasonBox.textContent=tx('liveops.cosmeticObjectives',`Cosmetic title: ${cosmeticTitle(stats)} · Season objectives: ${objectives}`,{title:cosmeticTitle(stats),objectives});}box.appendChild(seasonBox);
  const funnelBox=document.createElement('div');funnelBox.id='lo-funnel';funnelBox.textContent=tx('liveops.funnelLine',`Local funnel (this device only): chapter clears ${funnel.chapterClears} · endless starts ${funnel.endlessStarts} · finishes ${funnel.endlessFinishes} (${funnel.finishRate}%) · extractions ${funnel.extractions} · shares/challenges ${funnel.shares} (${funnel.shareRate}% of finishes) · challenge imports ${funnel.challengeImports} · group saves ${funnel.groupSaves}.`,{clears:funnel.chapterClears,starts:funnel.endlessStarts,finishes:funnel.endlessFinishes,finishRate:funnel.finishRate,extractions:funnel.extractions,shares:funnel.shares,shareRate:funnel.shareRate,imports:funnel.challengeImports,groupSaves:funnel.groupSaves});box.appendChild(funnelBox);
  const groupData=mk(tx('liveops.groupDataLabel','Group export / import code'),encodeGroup(g),'ELAHG1.…','lo-group-data');groupData.id='lo-group-data';groupData.maxLength=16384;
  const grow=document.createElement('div');grow.className='row';box.appendChild(grow);
  const copyGroup=document.createElement('button');copyGroup.id='lo-copy-group';copyGroup.textContent=tx('liveops.copyGroup','COPY GROUP EXPORT');copyGroup.onclick=async()=>{try{await navigator.clipboard.writeText(groupData.value);toastText(tx('liveops.groupExportCopied','Group export copied.'),2200)}catch{groupData.select();toastText(tx('liveops.groupExportSelect','Select and copy the group export.'),2200)}};grow.appendChild(copyGroup);
  const importGroup=document.createElement('button');importGroup.id='lo-import-group';importGroup.textContent=tx('liveops.importGroup','IMPORT / MERGE GROUP');importGroup.onclick=()=>{const attempted=groupData.value;const imported=decodeGroup(attempted.trim());if(!imported){toastText(tx('liveops.groupCodeInvalid','That group code is not valid.'),2200);groupData.focus();groupData.select();return;}const ok=liveOpsSaveTransaction(gr=>{if(imported.groupName)gr.groupName=imported.groupName;if(imported.groupCode)gr.groupCode=imported.groupCode;gr.groupScores=mergeGroupScores(gr.groupScores||[],imported.groupScores);},'group_import',{rows:imported.groupScores.length});renderSocialPanel();renderGrowthSummary();if(!ok){const d2=$('lo-group-data');if(d2)d2.value=attempted;refocusLiveOps('lo-import-group');toastText(tx('storage.failed','This browser could not save progress. Export your save from Settings before closing.'),3200);return;}refocusLiveOps('lo-import-group');toastText(tx('liveops.groupMerged','Group records merged on this device.'),2200)};grow.appendChild(importGroup);
  const chal=mk(tx('liveops.challengeLabel','Paste a friend challenge code or link'),'','ELAH1.…','lo-challenge');chal.id='lo-challenge';chal.maxLength=2048;
  const crow=document.createElement('div');crow.className='row';box.appendChild(crow);
  const open=document.createElement('button');open.id='lo-open-challenge';open.textContent=tx('liveops.openChallenge','OPEN CHALLENGE');open.onclick=()=>{const raw=chal.value.trim();const code=(raw.match(/ELAH1\.[A-Za-z0-9_-]+/)||[])[0]||raw;const c=decodeChallenge(code);if(!c||!['laststand','daily','weekly',...ENDLESS_VARIANTS.map(v=>v.id)].includes(c.mode)){toastText(tx('liveops.challengeCodeInvalid','That challenge code is not valid.'),2200);chal.focus();chal.select();return;}const _chalSaved=liveOpsSaveTransaction(gr=>{const prev=(gr.groupScores||[]).find(r=>r.name===c.name);gr.groupScores=sortGroupScores([...(gr.groupScores||[]).filter(r=>r.name!==c.name),(prev&&prev.score>=c.score?prev:{name:c.name,score:c.score,wave:c.wave})]);},'challenge_import',{mode:c.mode,score:c.score});if(!_chalSaved)toastText(tx('storage.failed','This browser could not save progress. Export your save from Settings before closing.'),4200);requestPlayDisplay();show('liveops-modal',false);startEndlessHorde(c.mode,c.seed,c)};crow.appendChild(open);
  if(activeId){const el=$(activeId);if(el){el.focus({preventScroll:true});try{el.setSelectionRange(selStart,selEnd);}catch(_){}}}
}

async function openLiveOpsModal() { const flow = G.flowId || 0; await ensureI18n();
  if ((G.flowId || 0) !== flow || !$('liveops-modal')) return; /* §78 stale-surface guard, as Feats */
  renderLiveOps();
  show('liveops-modal', true);
}
function renderLiveOps() {
  const modal = $('liveops-modal');
  if (!modal) return;
  const scroll = modal.scrollTop;
  const xp = getWarBondXP();
  const season=seasonFor();$('lo-season').textContent = tx('liveops.seasonEnds',season.name.toUpperCase()+' · ENDS '+season.ends,{season:season.name.toUpperCase(),ends:season.ends});
  $('lo-verse').textContent = LIVE_OPS.verse;
  $('lo-xp').textContent = tx('liveops.warBondMedals',xp + ' WAR BOND MEDALS',{count:xp});
  
  const topReq = LIVE_OPS.tiers[LIVE_OPS.tiers.length - 1].xpReq;
  const progPct = Math.min(100, Math.round((xp / topReq) * 100));
  $('lo-prog-fill').style.width = progPct + '%';
  $('lo-prog-text').textContent = tx('liveops.progressText',xp.toLocaleString() + ' / ' + topReq.toLocaleString() + ' MEDALS (' + progPct + '%) · EARNED ON THIS DEVICE FROM YOUR KILLS AND FINISHED LEVELS',{xp:xp.toLocaleString(),top:topReq.toLocaleString(),percent:progPct});

  const list = $('lo-tiers');
  list.innerHTML = '';
  for (const t of LIVE_OPS.tiers) {
    const isUnlocked = xp >= t.xpReq;
    const card = document.createElement('div');
    card.className = 'lo-card' + (isUnlocked ? ' claimed' : '');
    card.innerHTML = '<div class="lo-icon">' + t.icon + '</div>' +
      '<div class="lo-info">' +
        '<b>' + t.title + '</b>' +
        '<span>' + tx('liveops.rankTitleReward','Rank title: '+t.rewardTitle+' (honour shown here)',{title:t.rewardTitle}) + '</span>' +
        '<small>' + (isUnlocked ? tx('liveops.rankReached','✓ RANK REACHED') : tx('liveops.requiresMedals','Requires ' + t.xpReq + ' Medals',{count:t.xpReq})) + '</small>' +
      '</div>';
    list.appendChild(card);
  }
  renderSocialPanel();
  modal.scrollTop = scroll;
}

async function boot() {
  ensureI18n();
  buildDust(); buildFX(); buildSparks(); buildStones(); buildArrows(); buildSpoils(); buildPuffs(); setupInput(); applyTouchLayout();
  buildWorld(WORLD_OF(LEVEL));
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync('assets/hero2.glb', (e) => { if (e.total) $('lfill').style.width = (e.loaded / e.total * 100).toFixed(0) + '%'; });
  BASE = gltf.scene; gltf.animations.forEach(c => CLIPS[c.name] = c);
  BASE.updateMatrixWorld(true);
  BASE.traverse(o => {
    if (o.isSkinnedMesh && o.name === 'SuperHero_Male') {
      // bind-pose world positions for the costume paint (the mesh positions are quantised, so they are rebuilt here once)
      BODY_MAT = o.material; const pa = o.geometry.attributes.position, out = new Float32Array(pa.count * 3), v = new THREE.Vector3();
      for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); out.set([v.x, v.y, v.z], i * 3); }
      o.geometry.setAttribute('aBind', new THREE.BufferAttribute(out, 3));
    }
    if (o.name === 'HAIR_Long' && o.isMesh) {
      // drop the front strands that fall across the face (they read as giant eyelashes); keep the long hair behind the ears
      const g = o.geometry, pa = g.attributes.position, v = new THREE.Vector3(), front = new Uint8Array(pa.count);
      for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); front[i] = v.z > 0.035 && v.y < 1.79 ? 1 : 0; }
      const idx = g.index.array, keep = [];
      for (let i = 0; i < idx.length; i += 3) if (!front[idx[i]] && !front[idx[i + 1]] && !front[idx[i + 2]]) keep.push(idx[i], idx[i + 1], idx[i + 2]);
      g.setIndex(keep);
    }
  });
  setupFaceRig();
  MOSES = new Actor('moses', 1.0); MOSES.pos.set(-5, 0, 19.5); ground(MOSES); MOSES.yaw = Math.PI * 0.92; MOSES.play('Idle_Loop');
  makeHero();
  ANGEL = new Actor('angel', 1.05); ANGEL.obj.visible = false; ANGEL.root.traverse(o => { if (o.isMesh) o.castShadow = false; });
  // warm the shader programs so the first fight doesn't hitch
  const tmp = [new Actor('phil'), new Actor('captain'), new Actor('goliath', 2.25), new Actor('archer'), new Actor('shield'), new Actor(LEVEL === 2 ? 'david' : 'samson'), new Actor('servant'), new Actor('phil', 1, 'e_phil'), new Actor('captive', 1, 'lot')].concat(LEVEL === 4 ? [new Actor('benaiah', 1), new Actor('goliath', 1.75, 'egypt'), new Actor('phil', 1, 'm_phil'), new Actor('captain', 1.2, 'lionman')] : LEVEL === 5 ? [new Actor('barak', 1), new Actor('phil', 1, 'k_phil'), new Actor('captain', 1, 'k_captain'), new Actor('servant', 1, 'isr_ally'), new Actor('moses', 1, 'deborah')] : LEVEL === 6 ? [new Actor('barak', 1.04, 'davidking'), new Actor('barak', 1, 'adino'), new Actor('servant', 1, 'eleazar'), new Actor('servant', 1, 'shammah'), new Actor('servant', 1, 'adino')] : []); tmp.forEach((a, i) => a.pos.set(i * 3, -50, 0));
  renderer.compile(scene, camera); renderer.render(scene, camera); tmp.forEach(a => a.remove());
  $('ltext').textContent = 'Ready';
  show('loading', false); show((LQO || BOT) && !BOT_MENU ? 'title' : 'menu'); G.phase = 'title'; document.documentElement.dataset.elahBooted='1';document.getElementById('elah-boot-recovery')?.remove(); // §69 late boot removes watchdog bar
  setLevelUI(); renderTitle(); renderMenu();
  maybeFlashWarning();
  requestAnimationFrame(frame);
  if (BOT && !BOT_MENU) after(600, () => $('btn-start').click());
}
// ============================================================
// CINEMATIC SCRIPTURE INTRO
// ============================================================

const CINEMA_PANELS = [
  {
    location: 'THE VALLEY OF ELAH · 1004 BC',
    verse: '"And there went out a champion out of the camp of the Philistines, named Goliath of Gath, whose height was six cubits and a span."',
    ref: '1 Samuel 17:4 (KJV)',
    duration: 3800
  },
  {
    location: '',
    verse: '"And David said to Saul, Let no man\'s heart fail because of him; thy servant will go and fight with this Philistine."',
    ref: '1 Samuel 17:32 (KJV)',
    duration: 3800
  },
  {
    location: '',
    verse: '"Then said David to the Philistine, Thou comest to me with a sword… but I come to thee in the name of the LORD of hosts…"',
    ref: '1 Samuel 17:45 (KJV)',
    duration: 3800
  }
];

let _cinemaSkipped = false;

async function cinemaIntro() {
  if (SAVE.done && SAVE.done[1] && !Q.has('intro')) return; // only on first play
  document.querySelectorAll('#cinema-overlay').forEach(el => el.remove()); // §80 a superseded intro must not leak a black/invisible blocker
  _cinemaSkipped = false; G.skipStory = () => { _cinemaSkipped = true; }; // §71 gamepad A/B

  // Build overlay
  const overlay = document.createElement('div');
  overlay.id = 'cinema-overlay';
  overlay.className = 'cinema-overlay';
  overlay.innerHTML = `
    <div class="cinema-bars-top"></div>
    <div class="cinema-bars-bot"></div>
    <div id="cinema-panel" class="cinema-panel"></div>
    <button type="button" class="cinema-skip" aria-label="${tx('prompt.skipIntro','Skip introduction')}">${isTouch?tx('prompt.tapToSkip','TAP TO SKIP ▸'):tx('prompt.pressAnyKeySkip','PRESS ANY KEY TO SKIP')}</button>
  `;
  document.body.appendChild(overlay);

  const skipHandler = (e) => { if (e && isTypingTarget(e)) return; if (typeof portraitCoverMq !== 'undefined' && portraitCoverMq.matches) return; _cinemaSkipped = true; }; // §79 portrait-covered cinema cannot be skipped unseen
  document.addEventListener('keydown', skipHandler, { once: false });
  overlay.addEventListener('pointerdown', skipHandler, { once: false });

  // Animate camera sweep across Valley of Elah
  G.cine = {
    pos: new THREE.Vector3(-18, 4.5, 8),
    look: new THREE.Vector3(0, 1.0, 0)
  };

  const panel = document.getElementById('cinema-panel');

  for (let i = 0; i < CINEMA_PANELS.length; i++) {
    if (_cinemaSkipped) break;
    const cp = CINEMA_PANELS[i];

    // Slowly sweep camera
    const camTargets = [
      { pos: new THREE.Vector3(-18, 4.5, 8),  look: new THREE.Vector3(0, 1.0, 0) },
      { pos: new THREE.Vector3(0,   5.0, 20), look: new THREE.Vector3(0, 0.8, 0) },
      { pos: new THREE.Vector3(14,  3.8, 10), look: new THREE.Vector3(0, 1.0, 0) }
    ];
    const ct = camTargets[i % camTargets.length];
    if (G.cine) {
      G.cine.pos.lerp(ct.pos, 0.05);
      G.cine.look.lerp(ct.look, 0.05);
    }

    // Fade in panel
    panel.innerHTML = `
      ${cp.location ? `<div class="cinema-location">${cp.location}</div>` : ''}
      <blockquote class="cinema-verse">${cp.verse}</blockquote>
      <cite class="cinema-ref">${cp.ref}</cite>
    `;
    panel.setAttribute('role','status'); announceSrText([cp.location,cp.verse,cp.ref].filter(Boolean).join('. ')); panel.classList.remove('cinema-panel-visible');
    await sleep(80);
    panel.classList.add('cinema-panel-visible');

    // Hold for duration
    let held = 0;
    while (held < cp.duration && !_cinemaSkipped) { held += 60;
      await sleep(60);
      // Animate camera
      if (G.cine) {
        G.cine.pos.lerp(ct.pos, 0.012);
        G.cine.look.lerp(ct.look, 0.012);
      }
    }

    if (_cinemaSkipped) break;

    // Fade out panel
    panel.classList.remove('cinema-panel-visible');
    await sleep(500);
  }

  // Final fade to black then gameplay
  overlay.style.transition = 'opacity 0.9s ease';
  overlay.style.opacity = '1';

  // Flash of divine light
  bloomPulse && bloomPulse(2.0, 0.6);
  await sleep(300);

  overlay.style.opacity = '0';
  await sleep(900);

  // Cleanup
  document.removeEventListener('keydown', skipHandler);
  overlay.removeEventListener('pointerdown', skipHandler);
  if (overlay.isConnected) { G.skipStory = null; G.cine = null; overlay.remove(); } // §80 superseded overlay already removed by the newer intro
}

let BOOK2_OVERLAY=null;
// Overlay teardown: hazards/colliders/visuals never leak across switches.
function clearBiomeOverlay(){const g=typeof BOOK2_OVERLAY!=='undefined'?BOOK2_OVERLAY:null;if(!g)return;BOOK2_OVERLAY=null;if(g.parent)g.parent.remove(g);const u=g.userData||{};u.hazardZones=[];u.update=null;const host=u.colliderHost,own=u.ownColliders;if(Array.isArray(host)&&Array.isArray(own)&&own.length){const drop=new Set(own);for(let i=host.length-1;i>=0;i--)if(drop.has(host[i]))host.splice(i,1);own.length=0;}const seen=new Set();if(u.envChanged&&typeof WORLD!=='undefined'&&ENV[WORLD])setEnv(WORLD);g.traverse(o=>{if(o.isInstancedMesh)o.dispose?.();if(o.geometry&&!seen.has(o.geometry)){seen.add(o.geometry);o.geometry.dispose?.();}for(const m of(Array.isArray(o.material)?o.material:o.material?[o.material]:[]))if(!seen.has(m)){seen.add(m);m.dispose?.();}});}
async function loadBiomeKit(){
  // One immediate retry for a transient fetch/SW-swap failure; the
  // caller degrades to the base world if both attempts fail, and the
  // next chapter tries again (no cached rejection).
  try{return await import('./core/biome-kit.js');}
  catch(e){await new Promise(r=>setTimeout(r,350));return import('./core/biome-kit.js');}
}
async function growthOverlay(ch){
  const lvl=LEVEL,world=WORLD,flow=G.flowId||0;
  clearBiomeOverlay();
  let kit=null;
  try{
    const {buildBiomeKit,updateBiomeKit}=await loadBiomeKit();if(LEVEL!==lvl||WORLD!==world||(G.flowId||0)!==flow)return;kit=buildBiomeKit(THREE,ch,{lowq:LOWQ,hgt,colliders:COL});if(kit)kit.userData.update=updateBiomeKit;
  }catch(e){LOG('biome_overlay_failed',{run:ch.run});return;} // base world stays playable; never softlock the chapter
  if(!kit)return;
  const b=biomeFor(ch.run);
  // bespoke sky/fog/lighting per chapter family (original procedural palette)
  scene.fog.color.set(b.fog);scene.fog.near=26;scene.fog.far=190;FOG.set(b.fog);
  hemi.color.set(b.sky);hemi.groundColor.set(b.ground);hemi.intensity=0.95;
  sun.color.set(b.accent);sun.intensity=3.1;
  const u=skyMat.uniforms;const c1=new THREE.Color(b.sky),c2=new THREE.Color(b.fog),c3=new THREE.Color(b.ground),c4=new THREE.Color(b.accent);
  u.uZen.value.set(c1.r,c1.g,c1.b);u.uHor.value.set(c2.r,c2.g,c2.b);u.uLow.value.set(c3.r,c3.g,c3.b);u.uSunC.value.set(c4.r,c4.g,c4.b);
  u.uStars.value=/lamp|dothan|sinai|prison/.test(b.family)?1.6:0;u.uCloud.value=/storm|rain|thunder|hail/.test(b.weather)?1.5:0.8;
  renderer.toneMappingExposure=1.1;if(dust)dust.material.color.set(b.accent);
  kit.userData.envChanged=true;W.add(kit);BOOK2_OVERLAY=kit;
  LOG('biome',{run:ch.run,family:b.family,meshes:kit.userData.stats.meshes,tris:kit.userData.stats.tris});
}
async function book1Dressing(){
  if(LEVEL>12)return; const lvl=LEVEL, world=WORLD, flow=G.flowId||0;
  try{
    clearBiomeOverlay();
    const {buildBiomeKit,updateBiomeKit}=await loadBiomeKit();
    if(LEVEL!==lvl||WORLD!==world||(G.flowId||0)!==flow)return;
    const kit=buildBiomeKit(THREE,{run:lvl},{lowq:LOWQ,hgt,colliders:null,dressingOnly:true});
    if(!kit)return; kit.userData.update=updateBiomeKit; W.add(kit); BOOK2_OVERLAY=kit;
    LOG('book1_dressing',{run:lvl,terrain:kit.userData.terrain,meshes:kit.userData.stats.meshes,tris:kit.userData.stats.tris});
  }catch(e){ LOG('book1_dressing_failed',{run:lvl}); }
}
function objectiveRing(spec,color=0xffd36a){
  clearObjectiveRing();
  const r=spec.zoneRadius||6;
  const ring=new THREE.Mesh(new THREE.RingGeometry(r-.18,r,56).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.72,depthWrite:false,side:THREE.DoubleSide}));
  const fill=new THREE.Mesh(new THREE.CircleGeometry(r-.18,56).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.08,depthWrite:false,side:THREE.DoubleSide}));
  ring.position.set(0,hgt(0,-4)+.07,-4);fill.position.set(0,hgt(0,-4)+.06,-4);scene.add(ring,fill);
  G.objectiveRing={ring,fill,x:0,z:-4,r};return G.objectiveRing;
}
function clearObjectiveRing(){
  if(!G.objectiveRing)return;scene.remove(G.objectiveRing.ring,G.objectiveRing.fill);
  G.objectiveRing.ring.geometry.dispose();G.objectiveRing.fill.geometry.dispose();G.objectiveRing.ring.material.dispose();G.objectiveRing.fill.material.dispose();G.objectiveRing=null;
}
async function flowGrowthChapter(retry=false){
  const ch=growthChapter(LEVEL);if(!ch)return;const flow=G.flowId||0,spec=objectiveSpec(ch.objectiveType),pattern=bossPatternFor(ch);
  G.t0=now();G.phase='play';G.stage='growth';G.nonCombat=!!ch.nonCombat; syncCombatLabels();
  G.objective={type:ch.objectiveType,progress:0,composure:60,momentum:0,momentumT:0,rally:0,elapsed:0,pattern:pattern.id};
  await growthOverlay(ch);if((G.flowId||0)!==flow)return;
  if(!retry){await card({who:tx('growth.cardWho',`${LEVEL>=25?'BOOK III':'BOOK II'} · LEVEL ${NUM(LEVEL)} · ${ch.name.toUpperCase()}`,{book:LEVEL>=25?'III':'II',level:NUM(LEVEL),name:ch.name.toUpperCase()}),text:`<b>${ch.place}</b><br>${growthObjective(ch)}${ch.hazard?`<br><i>${tx('growth.hazardLine','Hazard: '+ch.hazard,{hazard:growthHazard(ch)})}</i>`:''}<br><i>${tx('growth.championPattern','Champion pattern: '+pattern.name+' — '+pattern.tell,{pattern:patternName(pattern),tell:patternTell(pattern)})}</i>`,verse:ch.verse,ref:ch.ref,tips:ch.nonCombat?tx('growth.tipsNonCombat','<b>Dodge/parry</b> and endure inside the prayer ring. <b>Do not strike back.</b>'):tx('growth.tipsCombat','<b>Sword/staff</b> up close · <b>bow/sling</b> at range · <b>dodge/parry</b> · allies fight beside you.'),btn:tx('growth.beginBtn','BEGIN')});if((G.flowId||0)!==flow)return;await covenantPanel();if((G.flowId||0)!==flow)return;}
  if(!retry)snapshotEconomy(`L${LEVEL}:chapter`,true); // after covenant; stages must not refresh (§65)
  if(ch.nonCombat){
    const total=ch.endurance||50;let elapsed=0,nextWave=0;const zone=objectiveRing(spec,0xffe9a8);announceSr('announce.objective',{objective:tx('objective.endurance','Stand and witness')+' · '+tx('objective.surviveSeconds','Survive '+total+' seconds',{seconds:total})},true);
    while((G.flowId||0)===flow&&!playerDown()&&elapsed<total){
      if(elapsed>=nextWave){const kinds=elapsed<18?['phil','archer']:elapsed<36?['shield','phil','archer']:['captain','shield','archer'];kinds.forEach((kind,i)=>spawnEnemy(kind,((i%4)-1.5)*6,-13-i*3,i*.35));nextWave+=17;toast(tx('growth.stephenWitnessToast',`<b>STEPHEN · WITNESS ${Math.ceil(total-elapsed)}s</b><br>Stand in the prayer ring; dodge, parry, pray — do not strike back.`,{seconds:Math.ceil(total-elapsed)}),2400);}
      const inZone=Math.hypot(P.pos.x-zone.x,P.pos.z-zone.z)<=zone.r;
      G.objective=objectiveTick(G.objective,{inZone},.5);
      prompt(tx(inZone?'prompt.stephenEndureRing':'prompt.stephenReturnRing',`Stephen: endure ${Math.max(0,Math.ceil(total-elapsed))}s · composure ${Math.round(G.objective.composure)}% · ${inZone?'in the prayer ring':'return to the ring'} · do not strike back`,{seconds:Math.max(0,Math.ceil(total-elapsed)),composure:Math.round(G.objective.composure)}));
      await sleep(500);elapsed+=.5*(G.objective.timerRate||1);
    }
    clearObjectiveRing();
    if(G.phase==='lost'||P.state==='dead'||(G.flowId||0)!==flow)return;G.enemies.forEach(e=>{e.alive=false;e.state='dead';e.st=0;e.dropped=true;releaseAttackToken(e);});prompt('');
  }else{
    const stages=ch.stages||chapterStages(ch); const profile=BOSS_PROFILES[ch.boss]||BOSS_PROFILES.captain;
    for(let si=0;si<stages.length;si++){
      if((G.flowId||0)!==flow||G.phase==='lost'||P.state==='dead'){clearObjectiveRing();return;}G.wave=si+1;
      G.objective={type:ch.objectiveType,progress:0,composure:60,momentum:0,momentumT:0,rally:0,elapsed:0,pattern:pattern.id,stage:si+1};
      const zone=(si===1&&['hold','protect'].includes(ch.objectiveType))?objectiveRing(spec,ch.objectiveType==='protect'?0x7ae8a0:0xffd36a):null;
      if(!zone)clearObjectiveRing();
      const objectiveKey={protect:'objective.protect',hold:'objective.hold',ambush:'objective.ambush',assault:'objective.assault',endurance:'objective.endurance'}[ch.objectiveType];
      const objectiveLabel=si===2?tx('objective.faceBoss','Face '+ch.bossName+' · '+pattern.name,{name:ch.bossName,pattern:patternName(pattern)}):tx(objectiveKey,spec.label);
      cvOnWaveStart(); prompt(`${ch.name}: ${objectiveLabel} · ${tx('objective.stage','Stage '+(si+1)+'/3',{stage:(si+1)+'/3'})}`);toast(`<b>${ch.name.toUpperCase()} · ${tx('objective.stage','Stage '+(si+1),{stage:si+1}).toUpperCase()}</b><br>${si===2?ch.bossName+' — '+patternTell(pattern):(ch.hazard?growthHazard(ch):growthObjective(ch))}`,2600);
      stages[si].forEach((kind,i)=>{
        const ambush=ch.objectiveType==='ambush'&&si<2;
        const x=ambush?(i%2?11:-11):((i%4)-1.5)*6;
        const z=ambush?(2-Math.floor(i/2)*5):(-13-Math.floor(i/4)*6);
        const e=spawnEnemy(kind,x,z,i*.35);
        if(ambush)e.speed*=spec.flankSpeed;
        if(si===2&&i===0){e.growthBoss=profile;e.bossPattern=pattern;e.bossName=ch.bossName;G.growthBossRef=e;e.maxHp=e.hp*=profile.hp;e.dmg*=profile.dmg;e.speed*=profile.speed;e.radius=.55;e.obj.scale.multiplyScalar(profile.scale);dmgText(e.pos.clone().setY(e.pos.y+2.6),ch.bossName.toUpperCase(),'crit');bossIntro(e,ch.bossName);}
      });
      let stageElapsed=0,protectWarned=false,ambushTold=false,lastKills=G.kills;
      while((G.flowId||0)===flow&&G.phase!=='lost'&&P.state!=='dead'&&G.enemies.some(e=>e.alive&&!e.routed)){ // §72 champion rout ends the stage
        await sleep(350);stageElapsed+=.35;
        const alive=G.enemies.filter(e=>e.alive&&!e.routed);
        if(si===1&&ch.objectiveType==='hold'&&zone){
          const inZone=Math.hypot(P.pos.x-zone.x,P.pos.z-zone.z)<=zone.r;
          const contested=alive.some(e=>Math.hypot(e.pos.x-zone.x,e.pos.z-zone.z)<=zone.r);
          G.objective=objectiveTick(G.objective,{inZone,contested},.35);
          {const pct=Math.min(100,Math.round(G.objective.progress/spec.holdSeconds*100)),stage=tx('objective.stage','Stage 2/3',{stage:'2/3'});prompt(tx(!inZone?'prompt.holdRingReturn':contested?'prompt.holdRingContested':'prompt.holdRingHeld',`${ch.name}: hold the ring ${pct}% or rout the host · ${!inZone?'return to the ring':contested?'contested — clear them out':'ground held'} · ${stage}`,{name:ch.name,percent:pct,stage}));}
          if(G.objective.complete){G.enemies.forEach(e=>{e.alive=false;e.state='dead';e.st=0;e.dropped=true;releaseAttackToken(e);});toastText(tx('toast.hostBreaks','The host breaks — you held your ground.'),2600);soundCaption('caption.objectiveComplete');announceSr('announce.objectiveComplete');break;}
        }else if(si===1&&ch.objectiveType==='protect'){
          const down=ALLIES.find(a=>a.down);
          const nearDownAlly=!!down&&Math.hypot(P.pos.x-down.pos.x,P.pos.z-down.pos.z)<=spec.rallyRadius;
          G.objective=objectiveTick(G.objective,{nearDownAlly},.35);
          if(G.objective.rallyReady&&down){down.st=99;G.objective.rally=0;effortVoice('rally',.8);toastText(tx('toast.rallied','Rallied — your companion rises sooner.'),2200);LOG('objective_rally',{level:LEVEL});}
          const standing=ALLIES.filter(a=>!a.down).length;
          {const stage=tx('objective.stage','Stage 2/3',{stage:'2/3'}),pct=Math.round((G.objective.rally||0)/spec.rallySeconds*100);prompt(tx(down?'prompt.protectRally':'prompt.protectCompanions',`${ch.name}: protect companions ${standing}/${ALLIES.length} standing${down?' · stand by the fallen to rally '+pct+'%':''} · ${stage}`,{name:ch.name,standing,total:ALLIES.length,percent:pct,stage}));}
          if(ALLIES.length&&ALLIES.every(a=>a.down)&&!protectWarned){protectWarned=true;toastText(tx('toast.companionsDown','Your companions are down — stand beside one to rally them.'),3200);announceSr('announce.objective',{objective:tx('objective.protectNamed','Protect your companions',{name:'your companions'})},true);}
        }else if(si<2&&ch.objectiveType==='ambush'){
          G.objective=objectiveTick(G.objective,{},.35);
          {const stage=tx('objective.stage','Stage '+(si+1)+'/3',{stage:(si+1)+'/3'});prompt(tx(G.objective.revealed?'prompt.ambushRevealed':'prompt.flankersClosing',`${ch.name}: ${G.objective.revealed?'ambush revealed — break the flankers':'flankers closing — watch both sides'} · ${stage}`,{name:ch.name,stage}));}
          if(G.objective.revealed&&!ambushTold){ambushTold=true;gainSpirit(spec.firstStrikeSpirit);toastText(tx('toast.ambushRead','Ambush read — Spirit rises.'),2200);LOG('objective_ambush_revealed',{level:LEVEL,stage:si+1});}
        }else if(si<2&&ch.objectiveType==='assault'){
          const kills=G.kills-lastKills;lastKills=G.kills;
          for(let i=0;i<kills;i++)G.objective=objectiveTick(G.objective,{kill:true},0);
          G.objective=objectiveTick(G.objective,{},.35);
          if(G.objective.momentumReady){G.objective.momentumCycles=Math.max(0,(G.objective.momentumCycles||1)-1);G.objective.momentumReady=G.objective.momentumCycles>0;gainSpirit(spec.momentumSpirit);toastText(tx('toast.momentum','Momentum — the host recoils.'),2200);LOG('objective_momentum',{level:LEVEL,stage:si+1});}
          {const stage=tx('objective.stage','Stage '+(si+1)+'/3',{stage:(si+1)+'/3'});prompt(tx('prompt.breakHostMomentum',`${ch.name}: break the host · momentum ${G.objective.momentum||0}/${spec.momentumKills} · ${stage}`,{name:ch.name,momentum:G.objective.momentum||0,target:spec.momentumKills,stage}));}
        }
      }
      clearObjectiveRing();
      if(G.phase==='lost'||P.state==='dead')return; /* §81 no stage advance past death */
      soundCaption('caption.objectiveComplete');announceSr('announce.objectiveComplete');
      if(si===1&&ch.objectiveType==='protect'){
        const standing=ALLIES.filter(a=>!a.down).length;
        if(standing){const reward=spec.standingReward*standing;G.coins+=reward;toastText(tx('toast.companionsProtected',`Companions protected · +${reward} spoils`,{reward}),2200);}
      }
      prompt('');await sleep(500);
    }
  }
  G.objective=null;clearObjectiveRing();
  if(!ch.nonCombat){let spoilWait=0;while((G.flowId||0)===flow&&G.phase==='play'&&spoilWait<9&&(G.enemies.some(e=>!e.alive&&e.state==='dead'&&!e.dropped&&!e.escaped)||spoils.some(s=>s.live))){await sleep(250);spoilWait+=.25;}if((G.flowId||0)!==flow||G.phase==='lost'||P.state==='dead')return;} if(P.state==='dead'||G.phase==='lost')return; /* §81 no VICTORY card to dead player */
  await card({who:ch.name.toUpperCase()+' · '+tx('win.title','VICTORY'),text:growthObjective(ch),verse:ch.verse,ref:ch.ref,btn:tx('menu.continue','CONTINUE')});if((G.flowId||0)===flow)winGame();
}
const flowBook2=flowGrowthChapter;const book2Overlay=growthOverlay;

function startLevel() {
  bumpFlow(); armBackSentinel(); hideRunDialogs(); startEndlessHorde._urlChallengeUsed=true; try{const u=new URL(location.href);if(u.searchParams.has('challenge')){u.searchParams.delete('challenge');history.replaceState(null,'',u);}}catch(e){} // friend link expires once campaign starts
  requestRunToken();
  show('title', false); show('win', false); $('hud').classList.remove('hidden'); if (isTouch || BOT) $('touch').classList.remove('hidden');
  SAVE.level = LEVEL; writeSave(); G.cine = null;
  exitEndless(); makeHero(); setLevelUI(); /* §79 Continue restores campaign hero/table/HUD; §80 block comment: the // form swallowed the first-fight toast */ if(LEVEL===1&&!Object.keys(SAVE.done||{}).length&&!BOT)after(900,()=>toast(`<b>${tx('objective.firstFight','Your first fight: move, strike, dodge. David stands with you.')}</b>`,4200));
  resetRun(true,true); snapshotEconomy(`L${LEVEL}:chapter`,true); if(LEVEL<=12)book1Dressing(); MOSES.play('Idle_Loop'); MOSES.obj.visible = true; SESSION.tried.add(LEVEL); SESSION.attempts++; LOG('level_start', { level: LEVEL });
  if (LEVEL === 2 && BOT && Q.get('dev') === 'temple') { resetRun(false); finale(true); } else if (LEVEL === 3 && BOT && Q.get('dev') === 'king') { G.t0 = now(); kingFight(); } else if (LEVEL === 3 && BOT && Q.get('dev') === 'end') { G.t0 = now(); endingL3(); } else if (LEVEL === 3) flow3(); else if (LEVEL === 4 && BOT && Q.get('dev') === 'pit') { G.t0 = now(); pitFight(); } else if (LEVEL === 4 && BOT && Q.get('dev') === 'egypt') { G.t0 = now(); egyptFight(); } else if (LEVEL === 4) flow4(); else if (LEVEL === 5 && BOT && Q.get('dev') === 'chariots') { G.t0 = now(); chariotSeq(); } else if (LEVEL === 5 && BOT && Q.get('dev') === 'river') { G.t0 = now(); riverSeq(); } else if (LEVEL === 5 && BOT && Q.get('dev') === 'pursue') { G.t0 = now(); pursueSisera(); } else if (LEVEL === 5) flow5(); else if (LEVEL === 6 && BOT && Q.get('dev') === 'barley') { G.t0 = now(); barleySeq(); } else if (LEVEL === 6 && BOT && Q.get('dev') === 'lentil') { G.t0 = now(); lentilSeq(); } else if (LEVEL === 6 && BOT && Q.get('dev') === 'well') { G.t0 = now(); wellSeq(); } else if (LEVEL === 6) flow6(); else if (LEVEL>=13) flowGrowthChapter(); else if (LEVEL === 7) flow7(); else if (LEVEL === 11) flow11(); else if (LEVEL === 12) flow12(); else if (LEVEL === 10) flow10(); else if (LEVEL === 9) flow9(); else if (LEVEL === 8) flow8(); else if (LEVEL === 2) flow2(); else if (BOT && Q.get('dev') === 'escape') { G.t0 = now(); runEscape(false); } else if (BOT && Q.get('dev') === 'jub') { G.t0 = now(); afterGoliath(); } else { cinemaIntro().then(() => flow()); }
}
async function requestPlayDisplay(){ if(!isTouch||BOT)return; try{ if(!document.fullscreenElement)await document.documentElement.requestFullscreen({navigationUI:'hide'}); await screen.orientation.lock('landscape'); }catch(e){} } // §72 lock attempted even when already fullscreen; every gameplay entry, user-gesture only
let _entryBusy = false; // §80 double-tap during fullscreen/orientation await started two runs/intros
async function entryOnce(fn) { if (_entryBusy) return; _entryBusy = true; try { await fn(); } finally { _entryBusy = false; } }
$('btn-start').onclick = () => entryOnce(async () => { audioInit(); await requestPlayDisplay(); startLevel(); });
$('btn-again').onclick = () => entryOnce(async () => { await requestPlayDisplay(); buildWorld(WORLD_OF(LEVEL)); startLevel(); });
$('btn-next').onclick = () => entryOnce(async () => { const nx = NEXT_RUN(LEVEL); if (nx) { await requestPlayDisplay(); switchLevel(nx); startLevel(); } else goTitle(); });
$('btn-retry').onclick = () => { requestPlayDisplay(); bumpFlow(); hideRunDialogs(); /* §81 */ G.resumed=true; G.matchToken=''; G.matchTokenPromise=null; SESSION.tried.add(LEVEL); SESSION.attempts++; const esc = LEVEL === 1 && G.stage === 'escape'; show('lose', false); resetRun(false); if (esc) { runEscape(true); return; } G.phase = 'play'; if (LEVEL <= 6 && (G.resumeWave ?? 0) < curWaves().length) runWaves(G.resumeWave ?? 0); else if (LEVEL === 4) { if (G.resumeWave >= 4) egyptFight(); else pitFight(); } else if (LEVEL === 5) { if (G.resumeWave >= 4) pursueSisera(); else if (G.resumeWave >= 3) riverSeq(); else chariotSeq(); } else if (LEVEL === 6) { if (G.resumeWave >= 4) wellSeq(); else if (G.resumeWave >= 3) lentilSeq(); else barleySeq(); } else if (LEVEL>=13) { flowGrowthChapter(true); return; } else if (LEVEL === 11) { flow11(); return; } else if (LEVEL === 12) { flow12(); return; } else if (LEVEL === 10) { flow10(); return; } else if (LEVEL === 9) { flow9(); return; } else if (LEVEL === 8) { flow8(); return; } else if (LEVEL === 7) { flow7(); return; } else if (LEVEL === 2) finale(true); else if (LEVEL === 3) { if (G.resumeWave >= 4) chaseToHobah(); else kingFight(); } else { G.bossRetrying = true; bossFight(true); } };
$('btn-pause').onclick = e => { togglePause(); if(e&&e.detail>0)e.currentTarget.blur(); };
$('btn-resume').onclick = () => togglePause(false);
$('btn-restart').onclick = () => { location.reload(); };
$('btn-menu').onclick = () => { location.href = location.pathname + (BOT ? '?bot' : ''); };
$('btn-mute').onclick = e => { AU.on = !AU.on; $('btn-mute').setAttribute('aria-pressed',String(!AU.on)); if(e&&e.detail>0)e.currentTarget.blur(); if (AU.on) audioInit(); $('btn-mute').classList.toggle('off', !AU.on); if (AU.wind) AU.wind.g.gain.value = AU.on ? 0.05 : 0; musicMute(AU.on); try { localStorage.setItem('elah-mute', AU.on ? '0' : '1'); } catch (e) { } };
$('btn-mute').classList.toggle('off', !AU.on); $('btn-mute').setAttribute('aria-pressed',String(!AU.on));
// Cross-tab mute (elah-mute is written by the HUD button, not Settings):
// adopt it live — button state, wind and music bus — without creating an
// AudioContext in a tab that never had a gesture; the next audioInit()
// in this tab already respects AU.on.
function adoptMuteSetting(newValue) {
  AU.on = newValue !== '1';
  const btn = $('btn-mute');
  if (btn) { btn.classList.toggle('off', !AU.on); btn.setAttribute('aria-pressed', String(!AU.on)); }
  if (AU.wind) AU.wind.g.gain.value = AU.on ? 0.05 : 0;
  if (AU.ctx && typeof musicMute === 'function') musicMute(AU.on);
  if (AU.on && AU.ctx && (AU.ctx.state === 'suspended' || AU.ctx.state === 'interrupted') && !document.hidden) AU.ctx.resume().catch(() => {});
}
// Cross-tab Settings adoption must run the same live side effects as the
// local controls, not just store the values: audio gains, latch resets
// on mode change, reduced-motion calming, gyro listener start/stop and
// narrator stop. Each effect is isolated so one unavailable subsystem
// (e.g. audio never initialised) cannot skip the rest.
function applyCrossTabSettingsSideEffects(prev) {
  const safe = (fn) => { try { fn(); } catch (_) {} };
  safe(() => applyTouchLayout());
  safe(() => {
    if (prev.pushMode !== SETTINGS.pushMode) IN.pushLatch = false;
    if (prev.sprintMode !== SETTINGS.sprintMode) IN.sprintLatch = false;
    IN.attackTouch = false; IN.attackPad = false;
    syncLatchVisuals();
  });
  safe(() => { _holdAttackArmed = false; if (prev.holdAttack !== SETTINGS.holdAttack) _holdAttackWas = false; });
  safe(() => { if (!SETTINGS.autoLock) setLockedTarget(null); });
  safe(() => { if (AU.musicOut) AU.musicOut.gain.value = SETTINGS.music; });
  safe(() => { if (AU.master) AU.master.gain.value = 0.6 * SETTINGS.sfx; });
  safe(() => applyReducedMotion());
  safe(() => { if (prev.gyro !== SETTINGS.gyro && typeof initGyro === 'function') initGyro(); });
  safe(() => { if (prev.narr && !SETTINGS.narr && typeof narrStop === 'function') narrStop(); });
}
// Lifecycle (Phase 9): hiding the app pauses play and silences audio so
// music never plays over another app; returning resumes the audio clock
// but leaves the game paused for the player to resume deliberately.
function lifecycleHide() {
  if (G.phase === 'play' || G.phase === 'adullam') togglePause(true);
  if (TRACK.el && !TRACK.el.paused) TRACK.el.pause();
  if (AU.ctx && AU.ctx.state === 'running') AU.ctx.suspend().catch(() => {});
}
function lifecycleShow() {
  if (AU.ctx && (AU.ctx.state === 'suspended' || AU.ctx.state === 'interrupted')) AU.ctx.resume().catch(() => {}); // gains enforce mute; a suspended clock must never strand unmute
}
document.addEventListener('visibilitychange', () => { if (document.hidden) lifecycleHide(); else lifecycleShow(); });
// Rotating to portrait covers the game with the rotate prompt and
// clicking into another window takes the keyboard: pause like hiding.
const pauseForCover = () => { if (!BOT && (G.phase === 'play' || G.phase === 'adullam')) togglePause(true); };
if (portraitCoverMq.addEventListener) portraitCoverMq.addEventListener('change', e => { syncPortraitCover(); if (e.matches) pauseForCover(); }); syncPortraitCover();_portraitCoverReady=true;
addEventListener('blur', pauseForCover);
addEventListener('pagehide', lifecycleHide);
addEventListener('pageshow', e=>{ if(e&&e.persisted){location.reload();return;} lifecycleShow(); }); /* §85 BFCache page holds stale SAVE/SETTINGS/draft and missed storage events: reload, never resurrect reset progress */
// Android back button (Capacitor WebView has no @capacitor/app plugin):
// keep a history sentinel so Back pauses/closes instead of exiting the
// app mid-battle. At the title screen Back is left to exit normally.
let _backSentinelArmed = false;
function backSentinelEnabled(){return !!((window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) || INSTALLED_AT_BOOT);}
function armBackSentinel() {
  if (!backSentinelEnabled()) return;
  if (_backSentinelArmed) return;
  history.pushState({ elah: 'back-sentinel' }, '');
  _backSentinelArmed = true;
}
if (backSentinelEnabled()) {
  armBackSentinel();
  addEventListener('popstate', () => {
    _backSentinelArmed = false; // this Back consumed the sentinel
    const top = typeof topDialogEl === 'function' ? topDialogEl() : null;
    const inGame = ['play','adullam','cine','upgrade','won','lost'].includes(G.phase) || G.paused || top;
    if (!inGame) { const t=$('title'); if (t && t.classList.contains('show')) { armBackSentinel(); $('btn-back')?.click(); } return; } // §67 level-select Back returns to menu; main menu exits
    armBackSentinel();
    if (top) {
      const close = { settings: (typeof settingsSetup !== 'undefined' && settingsSetup) ? null : 'set-done', 'feats-modal': 'feats-close', 'liveops-modal': 'lo-close', paused: 'btn-resume', 'lb-modal': 'lb-close', 'mp-modal': 'mp-btn-close', 'confirm-dialog': 'confirm-cancel' }[top.id];
      if (close && $(close)) { $(close).click(); return; }
      if (top.id !== 'paused') return; // choice panels: swallow Back, never stack pause
    }
    if (!G.paused && (G.phase === 'play' || G.phase === 'adullam')) togglePause(true);
  });
}
// ---- level select (title screen)
const ICONS = {
  tentpeg: '<svg viewBox="0 0 64 64"><path d="M28 8 L36 8 L34 46 L32 58 L30 46 Z" fill="#e8e4dc"/><rect x="24" y="6" width="16" height="5" rx="2" fill="#d6a650"/></svg><span>TENT PEG</span>',
  milk: '<svg viewBox="0 0 64 64"><path d="M16 24 C16 44 20 54 32 54 C44 54 48 44 48 24 Z" fill="#fff5dd"/><path d="M14 22 Q32 28 50 22" stroke="#d6a650" stroke-width="4" fill="none"/></svg><span>MILK</span><i id="sling-cd"></i>',
  sword: '<svg viewBox="0 0 64 64"><path d="M46 8 L54 10 L52 18 L22 48 L16 42Z" fill="#e8e4dc"/><path d="M12 38 L26 52 M14 50 L8 56" stroke="#d6a650" stroke-width="5" stroke-linecap="round"/></svg><span>SWORD</span>',
  bow: '<svg viewBox="0 0 64 64"><path d="M18 8 Q50 32 18 56" stroke="#c49a5a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M18 8 L18 56" stroke="#efe2c4" stroke-width="1.5"/><path d="M10 32 L54 32" stroke="#efe2c4" stroke-width="3"/><path d="M54 32 L46 27 L46 37Z" fill="#efe2c4"/></svg><span>BOW</span><i id="sling-cd"></i>',
  staff: '<svg viewBox="0 0 64 64"><path d="M14 52 L50 12" stroke="#f3e2c0" stroke-width="6" stroke-linecap="round"/><path d="M44 10 q8 -2 10 6" stroke="#f3e2c0" stroke-width="4" fill="none" stroke-linecap="round"/></svg><span>STAFF</span>',
  jaw: '<svg viewBox="0 0 64 64"><path d="M10 40 Q30 50 54 34 L56 28 L50 30 L46 26 L42 30 L38 26 L34 31 L30 27 L26 32 Q16 30 14 18 L8 20 Q8 34 10 40Z" fill="#efe2c4"/></svg><span>JAWBONE</span>',
  sling: '<svg viewBox="0 0 64 64"><circle cx="32" cy="30" r="11" fill="#d9d2c4"/><path d="M10 46 Q32 64 54 46" stroke="#c49a5a" stroke-width="4" fill="none"/><path d="M10 46 L18 20 M54 46 L46 20" stroke="#c49a5a" stroke-width="3"/></svg><span>SLING</span><i id="sling-cd"></i>',
  spirit: '<svg viewBox="0 0 64 64"><path d="M32 6 C40 20 50 26 46 42 C44 52 36 58 32 58 C24 58 16 50 18 40 C20 30 28 28 26 16 C32 22 34 28 32 34 C38 30 38 18 32 6Z" fill="#ffcf6a"/><path d="M32 30 C36 38 40 42 38 48 C36 54 28 54 27 48 C26 42 31 40 32 30Z" fill="#fff4cf"/></svg><span>SPIRIT</span><i id="sling-cd"></i>',
};
// Accessible name for a remappable action, following the current
// loadout (Samson jawbone/Spirit, sword/bow chapters, Jael) and push
// mode, so remap grids and touch aria-labels never say staff/sling/
// hold for a button that does something else.
function actionLabelKey(action) {
  const jael = typeof P !== 'undefined' && P && P.look === 'jael';
  const arms = jerichoJoshua() || ((LEVEL === 3 || LEVEL >= 5) && LEVEL !== 12 && LEVEL !== 9 && LEVEL !== 34 && !G.isEndless) /* §85 Daniel/Stephen witness chapters carry no sword/bow */; // Jonah: bone blade + Spirit, no bow (§68); §78 endless Joshua sword/bow, endless others staff/sling or jawbone
  if (action === 'attack') return jael ? 'action.tentpeg' : arms ? 'action.sword' : (LEVEL === 2 || dagonSamson()) ? 'action.jawbone' : 'action.staff';
  if (action === 'sling') return jael ? 'action.milk' : arms ? 'action.bow' : (LEVEL === 2 || LEVEL === 12 || LEVEL === 9 || LEVEL === 34 || dagonSamson()) ? 'action.spirit' : 'action.sling';
  if (action === 'push') return SETTINGS.pushMode === 'toggle' ? 'action.pushPillarsToggle' : 'action.pushPillars';
  return { forward:'action.forward', back:'action.back', left:'action.left', right:'action.right',
    cameraLeft:'action.cameraLeft', cameraRight:'action.cameraRight', dodge:'action.dodge',
    parry:'action.parry', execute:'action.execute', interact:'action.interact',
    lock:'action.lockOn', pause:'action.pause' }[action] || 'action.staff';
}
const ACTION_LABEL_EN = { 'action.tentpeg':'Tent peg strike', 'action.sword':'Sword attack',
  'action.jawbone':'Jawbone attack', 'action.staff':'Staff attack', 'action.milk':'Milk of sleep',
  'action.bow':'Bow', 'action.spirit':'Spirit power', 'action.sling':'Sling',
  'action.pushPillarsToggle':'Press to start or stop pushing the pillars',
  'action.pushPillars':'Hold to push the pillars' };
// Visible combat-button labels follow the language (Yorùbá DRAFT); weapon
// names track the level/Jael loadout, escape keeps SPRINT/HIDE/ROLL.
function syncCombatLabels() {
  const esc = typeof G !== 'undefined' && G.stage === 'escape';
  const jael = typeof P !== 'undefined' && P && P.look === 'jael';
  const arms = jerichoJoshua() || ((LEVEL === 3 || LEVEL >= 5) && LEVEL !== 12 && LEVEL !== 9 && LEVEL !== 34 && !G.isEndless) /* §85 Daniel/Stephen witness chapters carry no sword/bow */; const samson = LEVEL === 2 || dagonSamson();
  const set = (id, key, fb) => { const s = $(id) && $(id).querySelector('span'); if (s) s.textContent = tx(key, fb); };
  const ariaTx = (id, key, fb) => { const el = $(id); if (el) el.setAttribute('aria-label', tx(key, fb)); };
  const nonCombat = typeof G !== 'undefined' && !!G.nonCombat;
  if (nonCombat) {
    set('b-attack', 'hud.btnWitness', 'WITNESS'); ariaTx('b-attack', 'objective.endurance', 'Stand and witness');
    set('b-sling', 'hud.btnPrayer', 'PRAYER'); ariaTx('b-sling', 'action.spirit', 'Spirit power');
    set('b-dodge', 'hud.btnDodge', 'DODGE'); ariaTx('b-dodge', 'action.dodge', 'Dodge');
  } else if (esc) {
    set('b-attack', 'hud.sprint', 'SPRINT'); ariaTx('b-attack', 'hud.sprint', 'SPRINT');
    set('b-sling', 'hud.hide', 'HIDE'); ariaTx('b-sling', 'hud.hide', 'HIDE');
    set('b-dodge', 'hud.roll', 'ROLL'); ariaTx('b-dodge', 'hud.roll', 'ROLL');
  } else {
    set('b-attack', jael ? 'hud.btnTentpeg' : arms ? 'hud.btnSword' : samson ? 'hud.btnJawbone' : 'hud.btnStaff',
        jael ? 'TENT PEG' : arms ? 'SWORD' : samson ? 'JAWBONE' : 'STAFF');
    set('b-sling', jael ? 'hud.btnMilk' : arms ? 'hud.btnBow' : (samson || LEVEL === 12 || LEVEL === 9 || LEVEL === 34) ? 'hud.spirit' : 'hud.btnSling',
        jael ? 'MILK' : arms ? 'BOW' : (samson || LEVEL === 12 || LEVEL === 9 || LEVEL === 34) ? 'SPIRIT' : 'SLING');
    set('b-dodge', 'hud.btnDodge', 'DODGE');
    ariaTx('b-attack', actionLabelKey('attack'), ACTION_LABEL_EN[actionLabelKey('attack')]);
    ariaTx('b-sling', actionLabelKey('sling'), ACTION_LABEL_EN[actionLabelKey('sling')]);
    ariaTx('b-dodge', 'action.dodge', 'Dodge');
  }
  set('b-parry', 'hud.btnParry', 'PARRY'); ariaTx('b-parry', 'action.parry', 'Parry strike');
  set('b-exec', nonCombat ? 'hud.btnWitness' : 'hud.btnExecute', nonCombat ? 'WITNESS' : 'EXECUTE'); ariaTx('b-exec', nonCombat ? 'objective.endurance' : 'action.execute', nonCombat ? 'Stand and witness' : 'Execute');
  set('b-lock', 'hud.btnLock', 'LOCK');
  if (SETTINGS.pushMode === 'toggle') set('b-push', 'hud.push', 'PUSH');
  else set('b-push', 'hud.btnPush', 'HOLD · PUSH');
  ariaTx('b-push', actionLabelKey('push'), ACTION_LABEL_EN[actionLabelKey('push')]);
}
function setLevelUI() {
  UPG = dagonSamson() ? UPG2 : jerichoJoshua() ? UPG7 : lionsDaniel() ? UPG9 : upgradeTableForRun(LEVEL); stoneLook(); // §78 endless upgrade tables follow the hero
  $('who-name').textContent = lionsDaniel() ? 'DANIEL' : LEVEL === 11 ? 'HEZEKIAH' : LEVEL === 12 ? 'JONAH' : LEVEL === 10 ? 'ELIJAH' : LEVEL === 9 ? 'DANIEL' : LEVEL === 8 ? 'GIDEON' : LEVEL === 7 ? 'JOSHUA' : LEVEL === 6 ? 'DAVID' : LEVEL === 5 ? 'BARAK' : LEVEL === 4 ? 'BENAIAH' : LEVEL === 3 ? 'ABRAM' : LEVEL === 2 ? 'SAMSON' : 'DAVID';
  const B2UI=growthChapter(LEVEL); if(B2UI){$('who-name').textContent=B2UI.name.toUpperCase();$('bname').textContent=B2UI.bossName.toUpperCase();} const ARMS = jerichoJoshua() || ((LEVEL === 3 || LEVEL >= 5) && LEVEL !== 12 && LEVEL !== 9 && LEVEL !== 34 && !G.isEndless) /* §85 Daniel/Stephen witness chapters carry no sword/bow */; const SAMSON = LEVEL === 2 || dagonSamson(); $('b-attack').innerHTML = ARMS ? ICONS.sword : SAMSON ? ICONS.jaw : ICONS.staff; $('b-sling').innerHTML = ARMS ? ICONS.bow : (SAMSON || LEVEL === 12 || LEVEL === 9 || LEVEL === 34 || lionsDaniel()) ? ICONS.spirit : ICONS.sling; hud.cd = $('sling-cd');
  $('sp-wrap').classList.remove('hidden'); if(!B2UI)$('bname').textContent = LEVEL === 11 ? 'RABSHAKEH & ASSYRIAN HOST' : LEVEL === 12 ? 'CARNIVOROUS FISH SWARM' : LEVEL === 10 ? 'PROPHETS OF BAAL' : LEVEL === 9 ? 'THE LIONS' : LEVEL === 8 ? 'ZEBAH & ZALMUNNA' : LEVEL === 7 ? 'KING OF JERICHO' : LEVEL === 6 ? 'THE HOST' : LEVEL === 5 ? 'SISERA' : LEVEL === 4 ? 'THE LION' : LEVEL === 3 ? 'CHEDORLAOMER' : 'GOLIATH OF GATH'; $('boss-wrap').classList.remove('house');
  if (P && P.look === 'jael') {
    $('who-name').textContent = 'JAEL';
    $('b-attack').innerHTML = ICONS.tentpeg;
    $('b-sling').innerHTML = ICONS.milk;
  }
  document.body.dataset.level = LEVEL; lastHud = ''; syncCombatLabels();
}
// Keep a level card's classes and its accessible name in sync: the done
// check, lock dimming and selection ring are visual-only, so the button's
// aria-label must carry completed / locked / selected state for AT.
function levelCardState(b) {
  const l = +b.dataset.l, o = ORD(l); if (!o) return;
  const done = !!SAVE.done[l], locked = !isOpen(l), sel = l === LEVEL, prev = PREV(l);
  b.classList.toggle('sel', sel); b.classList.toggle('locked', locked); b.classList.toggle('done', done);
  // State words localize via i18n.js (Yorùbá DRAFT); English fallback
  // until the lazy dictionary loads, then applyLanguage() re-renders.
  if (!I18N) ensureI18n();
  const lang = SETTINGS.lang || 'en', t = (k, p) => i18n(lang, k, p);
  b.setAttribute('aria-label', I18N
    ? [t('level.card', { level: NUM(l), name: o.name, place: o.place }),
       done && t('level.completed'),
       locked && (prev ? t('level.lockedFinishFirst', { level: NUM(prev.run) }) : t('level.locked')),
       sel && t('level.selected')].filter(Boolean).join(', ')
    : `Level ${NUM(l)}: ${o.name}, ${o.place}`
      + (done ? ', completed' : '')
      + (locked && prev ? `, locked — finish Level ${NUM(prev.run)} first` : locked ? ', locked' : '')
      + (sel ? ', selected' : ''));
  b.title = locked ? tx('menu.locked','Locked — finish the level before this one') : tx('menu.unlocked','Unlocked');
  const strong=b.querySelector('b'); if(strong)strong.textContent=`${tx('level.level','LEVEL')} ${NUM(l)}`; const arc=b.querySelector('.lvc-arc'); if(arc&&!o.arcShort)arc.textContent=tx('level.campaign','CAMPAIGN'); const em = b.querySelector('em');
  if (em && prev) em.textContent = '🔒 ' + (I18N ? t('level.finishLevel', { level: NUM(prev.run) }) : `Finish Level ${NUM(prev.run)}`);
  if (sel) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
}
function renderTitle() {
  $('tsub').innerHTML = (ORD(LEVEL) && ORD(LEVEL).arc ? `<span class="arc-title">${ORD(LEVEL).arc}</span> · ` : '') + ((ORD(LEVEL) && ORD(LEVEL).sub) || '');
  document.querySelectorAll('.lvc:not(.soon)').forEach(levelCardState);
  {const cards=[...document.querySelectorAll('#tsel .lvc')];if(cards.length&&!$('tsel').contains(document.activeElement)){const sel=cards.find(c=>+c.dataset.l===LEVEL)||cards[0];cards.forEach(c=>c.tabIndex=c===sel?0:-1);}} // §73 one Tab stop into the carousel
  // Control hint generated from actual state: chapter loadout (incl.
  // Books II-III + non-combat Stephen), remapped keys, touch layout,
  // sprint mode, language (Yorùbá DRAFT via title.hint* keys).
  const chHint = growthChapter(LEVEL);
  const nonCombatHint = LEVEL === 9 || !!(chHint && chHint.nonCombat); // §70 Daniel is non-combat too
  const armsHint = (LEVEL === 3 || LEVEL >= 5) && LEVEL !== 9 && LEVEL !== 12; // §70 Jonah: staff + Spirit, never sword/bow
  const weaponKey = armsHint ? 'hud.btnSword' : LEVEL === 2 ? 'hud.btnJawbone' : 'hud.btnStaff';
  const rangedKey = armsHint ? 'hud.btnBow' : (LEVEL === 2 || LEVEL === 12) ? 'hud.spirit' : 'hud.btnSling';
  const keyName = c => String(c || '').replace('Key', '').replace('Space', 'SPACE').replace('Arrow', '');
  const rm = SETTINGS.remap || {};
  const layout = SETTINGS.touchLayout || 'standard';
  const side = layout.startsWith('one-') ? tx('title.thumbOne', 'One') : layout.startsWith('left') ? tx('title.thumbLeft', 'Left') : tx('title.thumbRight', 'Right');
  const hintParams = {
    side, weapon: tx(weaponKey, armsHint ? 'SWORD' : LEVEL === 2 ? 'JAWBONE' : 'STAFF'),
    ranged: tx(rangedKey, armsHint ? 'BOW' : (LEVEL === 2 || LEVEL === 12) ? 'SPIRIT' : 'SLING'),
    witness: tx('hud.btnWitness', 'WITNESS'), prayer: tx('hud.btnPrayer', 'PRAYER'),
    dodge: isTouch ? tx('hud.btnDodge', 'DODGE') : keyName(rm.dodge),
    parry: isTouch ? tx('hud.btnParry', 'PARRY') : keyName(rm.parry),
    lock: tx('hud.btnLock', 'LOCK'), execute: isTouch ? tx('hud.btnExecute', 'EXECUTE') : keyName(rm.execute),
    attack: keyName(rm.attack), sling: keyName(rm.sling),
    move: [rm.forward, rm.left, rm.back, rm.right].map(keyName).join(''),
    sprint: SETTINGS.sprintMode === 'toggle' ? tx('title.sprintToggle', 'Tap attack while moving to sprint (escape only)') : tx('title.sprintHold', 'Hold attack to sprint (escape only)'),
  };
  $('tcontrols').textContent = nonCombatHint
    ? (isTouch ? tx('title.hintTouchNonCombat', `${side} thumb: move · Buttons: ${hintParams.witness}, ${hintParams.prayer}, DODGE, PARRY, LOCK · No weapons: witness, pray, dodge, parry and endure · Drag empty screen to turn camera`, hintParams)
               : tx('title.hintKeysNonCombat', `${hintParams.move} move · ${hintParams.attack} witness · ${hintParams.sling} prayer · ${hintParams.dodge} dodge · ${hintParams.parry} parry · Tab lock-on · Esc pause · No weapons: witness, pray, dodge, parry and endure`, hintParams))
    : (isTouch ? tx('title.hintTouch', `${side} thumb: move · Buttons: ${hintParams.weapon}, ${hintParams.ranged}, DODGE, PARRY, LOCK, EXECUTE · Drag empty screen to turn camera · ${hintParams.sprint}`, hintParams)
               : tx('title.hintKeys', `${hintParams.move} move · Click / ${hintParams.attack} ${hintParams.weapon} · Right-click / ${hintParams.sling} ${hintParams.ranged} · ${hintParams.dodge} dodge · ${hintParams.parry} parry · ${hintParams.execute} execute · Tab lock-on · Esc pause`, hintParams));
}
function makeHero() {
  if (P) P.remove();
  clearAllies(); clearCaptives(); if (DEB) DEB.obj.visible = false;
  const B2H=growthChapter(LEVEL); P = B2H ? new Actor(B2H.hero,1.02,B2H.hero) : LEVEL === 11 ? new Actor('hezekiah', 1.05, 'hezekiah')
    : LEVEL === 12 ? new Actor('jonah', 0.98, 'jonah')
    : LEVEL === 10 ? new Actor('elijah', 1.0, 'elijah')
    : LEVEL === 9 ? new Actor('daniel', 1.0, 'daniel')
    : LEVEL === 8 ? new Actor('gideon', 1.02, 'gideon') : LEVEL === 7 ? new Actor('joshua', 1.05, 'joshua') : LEVEL === 6 ? new Actor('barak', 1.04, 'davidking') : LEVEL === 5 ? new Actor('barak', 1.0) : LEVEL === 4 ? new Actor('benaiah', 1.0) : LEVEL === 3 ? new Actor('abram', 0.98) : LEVEL === 2 ? new Actor('samson', 1.0) : new Actor('david', 0.94); P.hp = 100; P.pos.set(0, 0, LEVEL === 3 ? 11 : LEVEL === 2 ? 6 : 10); ground(P); P.yaw = Math.PI; P.play('Idle_Loop'); updateHeroArmorVisuals();
  if (LEVEL === 3 || LEVEL === 6) MOSES.pos.set(-4.5, 0, 15.5); else if (LEVEL === 2) { MOSES.pos.set(-4.5, 0, 14.5); } else MOSES.pos.set(-5, 0, 19.5); ground(MOSES);
}
function switchLevel(l) {
  if (!BOT && !isOpen(l)) return;   // strict locking; ?bot is QA-only (refused switch must not cancel story timers)
  if (l === LEVEL && WORLD === WORLD_OF(l)) return;
  bumpFlow();
  if ($('title') && $('title').classList.contains('show')) { clearGameplayInput(); G.phase = 'title'; } // §83 defensive: selecting a chapter never resumes hidden Adullam input
  LEVEL = l; SAVE.level = l; writeSave(); clearLatches(); clearBiomeOverlay(); buildWorld(WORLD_OF(l)); makeHero(); setLevelUI(); renderTitle(); LOG('switch_level', { l });
}
// level cards are built from LEVEL_ORDER (see the top of this file)
(function buildLevelCards() {
  const box = $('tsel'); box.innerHTML = '';
  for (const o of LEVEL_ORDER) {
    const b = document.createElement('button'); b.className = 'lvc' + (o.soon ? ' soon' : '');
    if (o.soon) {
      b.innerHTML = `<div class="art soonart"></div><small class="lvc-arc">${o.arcShort || 'COMING SOON'}</small><b>COMING SOON</b><span>${o.name}</span><i>${o.place}</i>`;
      b.onclick = async () => {
        audioInit(); show('title', false);
        await card({ who: o.arc || 'COMING SOON', text: `<b>${o.name}</b> · ${o.place}<br><i>${o.sub}</i><br><br>This part of the story is being authored next.`, btn: 'BACK' });
        show('title'); b.focus({preventScroll:true});
      };
    } else {
      const prev = PREV(o.run); b.dataset.l = o.run;
      b.innerHTML = `<div class="art" data-art="${chapterCardArt(o.run)}"></div><small class="lvc-arc">${o.arcShort || tx('level.campaign','CAMPAIGN')}</small><b>${tx('level.level','LEVEL')} ${NUM(o.run)}</b><span>${o.name}</span><i>${o.place}</i>${prev ? `<em>🔒 ${tx('level.finishLevel',`Finish Level ${NUM(prev.run)}`,{level:NUM(prev.run)})}</em>` : ''}`;
      b.onclick = async () => {
        const l = o.run; audioInit();
        if (!isOpen(l)) {
          // Strict locking: a locked card only explains the requirement.
          const flow = G.flowId || 0; await ensureI18n();
          if ((G.flowId || 0) !== flow) return; /* §78 a run started meanwhile: no locked card over gameplay */
          const lang = SETTINGS.lang || 'en';
          show('title', false);
          await card(I18N
            ? { who: i18n(lang, 'level.lockedTitle', { level: NUM(l) }),
                text: i18n(lang, 'level.lockedText', { level: NUM(l), name: `<b>${prev.name}</b>`, prev: NUM(prev.run) }),
                btn: i18n(lang, 'level.back') }
            : { who: `LEVEL ${NUM(l)} · LOCKED`, text: `Level ${NUM(l)} unlocks when you finish <b>${prev.name}</b> (Level ${NUM(prev.run)}).`, btn: 'BACK' });
          if ((G.flowId || 0) === flow) { show('title'); b.focus({preventScroll:true}); } return;
        }
        switchLevel(l);
      };
      levelCardState(b);
    }
    box.appendChild(b);
  }
  // §73 roving tabindex: arrows/Home/End/Page keys move focus only;
  // Enter still selects an open card or explains a locked one.
  const levelCards=[...box.children];
  const setLevelCardTabbable=card=>levelCards.forEach(c=>c.tabIndex=c===card?0:-1);
  setLevelCardTabbable(levelCards.find(c=>+c.dataset.l===LEVEL)||levelCards[0]);
  levelCards.forEach((card,i)=>{
    card.addEventListener('focus',()=>setLevelCardTabbable(card));
    card.onkeydown=e=>{
      const step={'ArrowRight':1,'ArrowDown':1,'ArrowLeft':-1,'ArrowUp':-1,'PageDown':6,'PageUp':-6}[e.key];
      let j=null;
      if(step)j=Math.max(0,Math.min(levelCards.length-1,i+step));
      else if(e.key==='Home')j=0;
      else if(e.key==='End')j=levelCards.length-1;
      if(j===null)return;
      e.preventDefault();e.stopPropagation();
      levelCards[j].focus({preventScroll:true});
      levelCards[j].scrollIntoView({block:'nearest',inline:'nearest'});
    };
  });
  // Lazy level-card art: only fetch a card image when it nears the
  // carousel viewport, not all 12 on first level-select open.
  const loadArt = (el) => { if (el.dataset.art) { el.style.backgroundImage = `url("${el.dataset.art}")`; delete el.dataset.art; } };
  if (window.IntersectionObserver) {
    const io = new IntersectionObserver((entries) => { for (const en of entries) if (en.isIntersecting) { loadArt(en.target); io.unobserve(en.target); } }, { root: box, rootMargin: '240px' });
    box.querySelectorAll('.art[data-art]').forEach(el => io.observe(el));
  } else box.querySelectorAll('.art[data-art]').forEach(loadArt);
})();
// ---- main menu, settings, loading tip
function renderMenu() {
  if(!G.isEndless&&!['play','cine','adullam','upgrade','blessing'].includes(G.phase)&&ORD(SAVE.level)&&isOpen(SAVE.level))LEVEL=SAVE.level; // §72 endless/Adullam set LEVEL=1; Continue must not clobber the campaign level
  renderGrowthSummary();
  const o = ORD(LEVEL); $('mcont').innerHTML = o ? tx('menu.continueLevel',`Continue · Level ${NUM(LEVEL)} · ${o.name}`,{level:NUM(LEVEL),name:o.name}).replace(/(Level|Ìpele) (\d+)/,'<b>$1 $2</b>') : '';
}
$('btn-play').onclick = () => { audioInit(); show('menu', false); $('btn-start').click(); };
$('btn-levels').onclick = () => { audioInit(); show('menu', false); show('title'); renderTitle(); };
$('btn-back').onclick = () => { show('title', false); renderMenu(); show('menu'); };
let setFrom = 'menu'; let settingsSetup = false;
function syncSettingsBanner(){const banner=$('setup-banner');if(!banner)return;const setBanner=t=>{banner.hidden=false;if(banner.textContent!==t)banner.textContent=t;};if(typeof _storageBroken!=='undefined'&&_storageBroken){setBanner(tx('storage.failed','This browser could not save progress. Export your save from Settings before closing.'));}else if(SETTINGS_FUTURE){setBanner(tx('settings.settingsFutureNotice','These settings came from a newer version of ELAH. Changes here apply only until you close the game and will not be saved.'));}else if(settingsSetup){setBanner(tx('settings.setupBanner','Welcome — choose language, difficulty, text size and controls. You can change everything later in Settings.'));}else banner.hidden=true;} // §65 one banner truth across language/cross-tab/open
const Q_NAME = { low: 'Low', med: 'Medium', high: 'High' };
function renderSettings() {
  syncSettingsBanner();
  const onOff=v=>tx(v?'settings.on':'settings.off',v?'ON':'OFF'), na=tx('settings.notAvailable','N/A');
  document.querySelectorAll('#set-q button').forEach(b => { b.classList.toggle('on', b.dataset.q === SETTINGS.q); b.setAttribute('aria-pressed', String(b.dataset.q === SETTINGS.q)); }); document.body.classList.toggle('subs-off', !SETTINGS.subs);
  const eff = SETTINGS.q === 'auto' ? SETTINGS.auto : SETTINGS.q, changed = eff !== QUALITY && !['low', 'med', 'high'].includes(QQ);
  $('set-qnote').innerHTML = (SETTINGS.q === 'auto' ? tx('settings.graphicsAutoPicked',`Auto picked <b>${Q_NAME[SETTINGS.auto]}</b> for this device. `,{quality:Q_NAME[SETTINGS.auto]}) : '') + tx('settings.graphicsNowRunning',`Now running: <b>${Q_NAME[QUALITY]}</b>`,{quality:Q_NAME[QUALITY]}) + (QUALITY === 'low' ? tx('settings.graphicsLowNote',' · smoothest on phones') : QUALITY === 'high' ? tx('settings.graphicsHighNote',' · bloom, soft shadows, sharpest') : tx('settings.graphicsMedNote',' · colour grade and shadows'));
  $('set-apply').style.display = changed ? '' : 'none';
  $('set-music').value = Math.round(SETTINGS.music * 100); $('set-sfx').value = Math.round(SETTINGS.sfx * 100);
  const vibOk = !!(navigator.vibrate || GP.connected);
  $('set-vib').textContent = vibOk ? onOff(SETTINGS.vib) : na; $('set-vib').classList.toggle('on', SETTINGS.vib && vibOk); $('set-vib').setAttribute('aria-pressed', String(SETTINGS.vib && vibOk)); $('set-vib').disabled = !vibOk; $('set-vib').title = vibOk ? '' : tx('settings.vibrationUnavailable','No vibration motor or controller detected on this device');
  // Narrator disabled N/A until recordings ship (see flag); preference preserved.
  const narrBtn = $('set-narr');
  narrBtn.textContent = NARRATOR_RECORDINGS_AVAILABLE ? onOff(SETTINGS.narr) : na;
  narrBtn.classList.toggle('on', NARRATOR_RECORDINGS_AVAILABLE && SETTINGS.narr);
  narrBtn.setAttribute('aria-pressed', String(NARRATOR_RECORDINGS_AVAILABLE && SETTINGS.narr));
  narrBtn.disabled = !NARRATOR_RECORDINGS_AVAILABLE;
  narrBtn.title = NARRATOR_RECORDINGS_AVAILABLE ? '' : tx('settings.narratorUnavailable','No narration recordings ship yet');
  $('set-nnote').textContent = I18N ? i18n(SETTINGS.lang || 'en', 'settings.narratorNote') : 'Narrator is unavailable for now: no recordings ship yet, and no synthetic voices are used. It will return when real recordings are added.';
  const sMotion = $('set-motion'); if (sMotion) { sMotion.textContent = onOff(SETTINGS.reducedMotion); sMotion.classList.toggle('on', SETTINGS.reducedMotion); sMotion.setAttribute('aria-pressed', String(SETTINGS.reducedMotion)); }
  const sShake = $('set-shake'); if (sShake) { sShake.textContent = onOff(SETTINGS.shake); sShake.classList.toggle('on', SETTINGS.shake); sShake.setAttribute('aria-pressed', String(SETTINGS.shake)); }
  const sGyro = $('set-gyro'); const gyroOk = matchMedia('(pointer:coarse)').matches && !!window.DeviceOrientationEvent; /* §70 hybrid touch alone does not prove a gyro sensor */ if (sGyro) { sGyro.textContent = gyroOk ? onOff(SETTINGS.gyro) : na; sGyro.classList.toggle('on', SETTINGS.gyro && gyroOk); sGyro.setAttribute('aria-pressed', String(SETTINGS.gyro && gyroOk)); sGyro.disabled = !gyroOk; sGyro.title = gyroOk ? '' : tx('settings.gyroUnavailable','Gyro aim needs a touch device with motion sensors'); }
  const gSens=$('set-gyrosens'); if(gSens){gSens.value=Math.round((SETTINGS.gyroSens??1)*100);$('set-gyrosens-value').textContent=Math.round((SETTINGS.gyroSens??1)*100)+'%';gSens.disabled=!gyroOk;}
  const gCal=$('set-gyro-cal'); if(gCal){gCal.disabled=!gyroOk||!SETTINGS.gyro;gCal.title=gyroOk?'':tx('settings.gyroUnavailable','Gyro aim needs a touch device with motion sensors');}
  const tOp=$('set-touch-opacity'); if(tOp){tOp.value=Math.round((SETTINGS.touchOpacity??1)*100);$('set-touch-opacity-value').textContent=Math.round((SETTINGS.touchOpacity??1)*100)+'%';}
  document.querySelectorAll('#set-push-mode button').forEach(b=>{b.classList.toggle('on',b.dataset.pushMode===SETTINGS.pushMode);b.setAttribute('aria-pressed',String(b.dataset.pushMode===SETTINGS.pushMode));});
  document.querySelectorAll('#set-sprint-mode button').forEach(b=>{b.classList.toggle('on',b.dataset.sprintMode===SETTINGS.sprintMode);b.setAttribute('aria-pressed',String(b.dataset.sprintMode===SETTINGS.sprintMode));});
  const sSubs = $('set-subs'); if (sSubs) { sSubs.textContent = onOff(SETTINGS.subs); sSubs.classList.toggle('on', SETTINGS.subs); sSubs.setAttribute('aria-pressed', String(SETTINGS.subs)); }
  document.querySelectorAll('#set-touch-layout button').forEach(b => { b.classList.toggle('on', b.dataset.tl === (SETTINGS.touchLayout || 'standard')); b.setAttribute('aria-pressed', String(b.dataset.tl === (SETTINGS.touchLayout || 'standard'))); });
  document.querySelectorAll('#set-difficulty button').forEach(b=>{b.classList.toggle('on',b.dataset.difficulty===SETTINGS.difficulty);b.setAttribute('aria-pressed',String(b.dataset.difficulty===SETTINGS.difficulty));});
  const cam=$('set-camera'); if(cam){cam.value=Math.round(SETTINGS.cameraSens*100);$('set-camera-value').textContent=Math.round(SETTINGS.cameraSens*100)+'%';}
  const hud=$('set-hudscale'); if(hud){hud.value=Math.round(SETTINGS.hudScale*100);$('set-hudscale-value').textContent=Math.round(SETTINGS.hudScale*100)+'%';}
  const txt=$('set-textscale'); if(txt){txt.value=Math.round((SETTINGS.textScale||1)*100);$('set-textscale-value').textContent=Math.round((SETTINGS.textScale||1)*100)+'%';}
  for(const[id,val]of[['set-holdattack',SETTINGS.holdAttack],['set-autolock',SETTINGS.autoLock]]){const b=$(id);if(b){b.textContent=onOff(val);b.classList.toggle('on',!!val);b.setAttribute('aria-pressed',String(!!val));}}
  const invY=$('set-inverty'); if(invY){invY.textContent=onOff(SETTINGS.invertY);invY.classList.toggle('on',!!SETTINGS.invertY);invY.setAttribute('aria-pressed',String(!!SETTINGS.invertY));}
  const leftStick=$('set-leftstick'); if(leftStick){leftStick.textContent=onOff(SETTINGS.leftStickCamera);leftStick.classList.toggle('on',!!SETTINGS.leftStickCamera);leftStick.setAttribute('aria-pressed',String(!!SETTINGS.leftStickCamera));}
  document.querySelectorAll('#set-subsize button').forEach(b=>{b.classList.toggle('on',b.dataset.subsize===SETTINGS.subtitleSize);b.setAttribute('aria-pressed',String(b.dataset.subsize===SETTINGS.subtitleSize));});
  const con=$('set-contrast'); if(con){con.textContent=onOff(SETTINGS.highContrast);con.classList.toggle('on',SETTINGS.highContrast);con.setAttribute('aria-pressed',String(SETTINGS.highContrast));}
  const fl=$('set-flash'); if(fl){fl.textContent=onOff(SETTINGS.flashReduction);fl.classList.toggle('on',!!SETTINGS.flashReduction);fl.setAttribute('aria-pressed',String(!!SETTINGS.flashReduction));}
  const cap=$('set-captions'); if(cap){cap.textContent=onOff(SETTINGS.soundCaptions);cap.classList.toggle('on',!!SETTINGS.soundCaptions);cap.setAttribute('aria-pressed',String(!!SETTINGS.soundCaptions));}
  preserveFocus(()=>{renderRemap(); renderPadRemap();}); applyAccessibilitySettings(); renderSessionSummary(); renderRecovery();
  // Show/hide export+import buttons (always visible in settings)
  const expBtn = $('set-export-save'); if (expBtn) expBtn.style.display = '';
  const impBtn = $('set-import-save'); if (impBtn) impBtn.style.display = '';
}
function openSettings(from, setup = false) { setFrom = from; settingsSetup = !!setup; syncSettingsBanner(); const opener = document.activeElement && document.activeElement !== document.body && $(from) && $(from).contains(document.activeElement) ? document.activeElement : null; show(from, false); renderSettings(); renderDiagnostics(); show('settings'); _focusReturn.settings = opener || $('btn-settings'); const box = document.querySelector('#settings .setbox'); if (box) box.scrollTop = 0; if (setup) { const lang = document.querySelector('#set-lang button.on') || document.querySelector('#set-lang button'); if (lang) { lang.focus({ preventScroll: true }); lang.scrollIntoView({ block: 'center' }); } } }
$('btn-settings').onclick = () => { audioInit(); openSettings('menu'); };
$('btn-psettings').onclick = () => openSettings('paused');
if($('btn-pause-report'))$('btn-pause-report').onclick=()=>{openSettings('paused');const bb=$('beta-box');if(bb){bb.open=true;renderDiagnostics();const fb=$('beta-feedback');if(fb)fb.focus();}};
$('set-done').onclick = () => { padRemapListening = null; remapListening = null; if (settingsSetup) { SETTINGS.setupDone = true; settingsSetup = false; syncSettingsBanner(); saveSettings(); } if(setFrom==='paused')renderPauseRecap(); show(setFrom); show('settings', false); }; // opener visible before restore
document.querySelectorAll('#set-q button').forEach(b => b.onclick = () => { SETTINGS.q = b.dataset.q; saveSettings(); renderSettings(); });
$('set-apply').onclick = () => { location.reload(); };
$('set-music').oninput = (e) => { SETTINGS.music = e.target.value / 100; saveSettings(); if (AU.musicOut) AU.musicOut.gain.value = SETTINGS.music; };
$('set-sfx').oninput = (e) => { SETTINGS.sfx = e.target.value / 100; saveSettings(); if (AU.master) AU.master.gain.value = 0.6 * SETTINGS.sfx; };
$('set-sfx').onchange = () => SFX.hit();
document.querySelectorAll('.srow label').forEach(l=>l.onclick=()=>{const row=l.parentElement,t=row.querySelector('button.tog:not(:disabled)');if(t){if(t.id==='set-gyro-cal'){t.focus();return;}t.click();t.focus();return;}const seg=row.querySelector('.seg button.on,.seg button');if(seg)seg.focus();});
$('set-vib').onclick = () => { SETTINGS.vib = !SETTINGS.vib; saveSettings(); renderSettings(); vibrate(40); };
const bMotion = $('set-motion'); if (bMotion) bMotion.onclick = () => { SETTINGS.reducedMotion = !SETTINGS.reducedMotion; saveSettings(); applyReducedMotion(); renderSettings(); };
const bShake = $('set-shake'); if (bShake) bShake.onclick = () => { SETTINGS.shake = !SETTINGS.shake; saveSettings(); renderSettings(); };
const bGyro = $('set-gyro'); if (bGyro) bGyro.onclick = () => { SETTINGS.gyro = !SETTINGS.gyro; saveSettings(); renderSettings(); if (typeof initGyro === 'function') initGyro(); };
if($('set-gyrosens'))$('set-gyrosens').oninput=e=>{SETTINGS.gyroSens=e.target.value/100;saveSettings();$('set-gyrosens-value').textContent=e.target.value+'%';};
if($('set-gyro-cal'))$('set-gyro-cal').onclick=()=>{if(typeof calibrateGyro==='function')calibrateGyro();};
if($('set-touch-opacity'))$('set-touch-opacity').oninput=e=>{SETTINGS.touchOpacity=Math.min(1,Math.max(.3,e.target.value/100));saveSettings();applyTouchLayout();$('set-touch-opacity-value').textContent=Math.round(SETTINGS.touchOpacity*100)+'%';};
document.querySelectorAll('#set-push-mode button').forEach(b=>b.onclick=()=>{SETTINGS.pushMode=b.dataset.pushMode;IN.pushLatch=false;syncLatchVisuals();saveSettings();renderSettings();});
document.querySelectorAll('#set-sprint-mode button').forEach(b=>b.onclick=()=>{SETTINGS.sprintMode=b.dataset.sprintMode;IN.sprintLatch=false;syncLatchVisuals();saveSettings();renderSettings();});
const bSubs = $('set-subs'); if (bSubs) bSubs.onclick = () => { SETTINGS.subs = !SETTINGS.subs; saveSettings(); renderSettings(); };
document.querySelectorAll('#set-difficulty button').forEach(b=>b.onclick=()=>{SETTINGS.difficulty=b.dataset.difficulty;saveSettings();renderSettings();toastText(tx('toast.difficulty','Difficulty: '+difficultyProfile().label,{label:tx({story:'settings.difficultyStory',warrior:'settings.difficultyWarrior',mighty:'settings.difficultyMighty'}[SETTINGS.difficulty]||'settings.difficultyWarrior',difficultyProfile().label)}),1800);});
if($('set-camera'))$('set-camera').oninput=e=>{SETTINGS.cameraSens=e.target.value/100;saveSettings();$('set-camera-value').textContent=e.target.value+'%';};
if($('set-hudscale'))$('set-hudscale').oninput=e=>{SETTINGS.hudScale=e.target.value/100;saveSettings();applyAccessibilitySettings();$('set-hudscale-value').textContent=e.target.value+'%';};
if($('set-textscale'))$('set-textscale').oninput=e=>{SETTINGS.textScale=Math.min(1.4,Math.max(.9,e.target.value/100));saveSettings();applyAccessibilitySettings();$('set-textscale-value').textContent=e.target.value+'%';};
if($('set-holdattack'))$('set-holdattack').onclick=()=>{SETTINGS.holdAttack=!SETTINGS.holdAttack;_holdAttackWas=false;_holdAttackArmed=false;saveSettings();renderSettings();};
if($('set-autolock'))$('set-autolock').onclick=()=>{SETTINGS.autoLock=!SETTINGS.autoLock;if(!SETTINGS.autoLock&&typeof setLockedTarget==='function')setLockedTarget(null);saveSettings();renderSettings();};
if($('set-inverty'))$('set-inverty').onclick=()=>{SETTINGS.invertY=!SETTINGS.invertY;saveSettings();renderSettings();};
if($('set-leftstick'))$('set-leftstick').onclick=()=>{SETTINGS.leftStickCamera=!SETTINGS.leftStickCamera;saveSettings();renderSettings();};
document.querySelectorAll('#set-subsize button').forEach(b=>b.onclick=()=>{SETTINGS.subtitleSize=b.dataset.subsize;saveSettings();renderSettings();});
if($('set-contrast'))$('set-contrast').onclick=()=>{SETTINGS.highContrast=!SETTINGS.highContrast;saveSettings();renderSettings();};
if($('set-flash'))$('set-flash').onclick=()=>{SETTINGS.flashReduction=!SETTINGS.flashReduction;saveSettings();applyAccessibilitySettings();renderSettings();};
if($('set-captions'))$('set-captions').onclick=()=>{SETTINGS.soundCaptions=!SETTINGS.soundCaptions;saveSettings();renderSettings();if(SETTINGS.soundCaptions)soundCaption('caption.incomingAttack',{},1800);};
let remapListening=null;
const keyCodeLabel=c=>({Semicolon:';',Comma:',',Period:'.',Slash:'/',BracketLeft:'[',BracketRight:']',Quote:"'",Backquote:'`',Minus:'-',Equal:'=',Backslash:'\\'}[c]||String(c||'').replace('Key','').replace('Digit','').replace('Numpad','Num').replace('Space','SPACE').replace('Arrow',''));
function renderRemap(focusAction){const grid=$('remap-grid');if(!grid)return;grid.innerHTML='';for(const action of Object.keys(DEFAULT_REMAP)){const b=document.createElement('button');b.type='button';b.dataset.remap=action;b.className=remapListening===action?'listening':'';const labelKey=actionLabelKey(action);const label=I18N?i18n(SETTINGS.lang||'en',labelKey):action.toUpperCase();b.textContent=remapListening===action?tx('settings.remapPressKey','PRESS KEY · '+label,{action:label}):label+' · '+keyCodeLabel(SETTINGS.remap[action]);b.onclick=()=>{remapListening=remapListening===action?null:action;renderRemap(action);};grid.appendChild(b);}if(focusAction){const f=grid.querySelector(`[data-remap="${focusAction}"]`);if(f)f.focus({preventScroll:true});}}
addEventListener('pointerdown',e=>{if((remapListening||padRemapListening)&&!(e.target&&e.target.closest&&e.target.closest('#remap-grid,#pad-remap-grid'))){remapListening=null;padRemapListening=null;try{renderRemap();renderPadRemap();}catch(_){}}},true);
addEventListener('keydown',e=>{const _t=e.target,_editable=_t&&(_t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(_t.tagName||''));if(_editable&&(remapListening||padRemapListening)){ /* confirmDialog cancels capture when it opens */remapListening=null;padRemapListening=null;try{renderRemap();renderPadRemap();}catch(_){}return;}if(padRemapListening&&e.code==='Escape'){const a=padRemapListening;padRemapListening=null;renderPadRemap(a);e.preventDefault();e.stopImmediatePropagation();return;}if(!remapListening)return;e.preventDefault();e.stopImmediatePropagation();if(e.code==='Escape'){const a=remapListening;remapListening=null;renderRemap(a);return;}if(!/^(Key[A-Z]|Digit[0-9]|Space|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Semicolon|Comma|Period|Slash|BracketLeft|BracketRight|Quote|Backquote|Minus|Equal|Backslash|Numpad[0-9])$/.test(e.code)){toastText(tx('settings.remapInvalid','That key cannot be used for remapping.'),2200);return;}if(RESERVED_KEYS.has(e.code)){toastText(I18N?i18n(SETTINGS.lang||'en','remap.reserved'):'That key is reserved for a fixed control. Choose another key.',2600);return;}const action=remapListening;SETTINGS.remap=swapRemap(SETTINGS.remap,action,e.code);remapListening=null;saveSettings();renderRemap(action);if(G.paused)renderPauseRecap();toastText(tx('settings.remapDone',action.toUpperCase()+' is now '+keyCodeLabel(e.code),{action:curLang()==='yo'&&I18N?i18n('yo',actionLabelKey(action)):action.toUpperCase(),key:keyCodeLabel(e.code)}),1800);},true);
if($('remap-reset'))$('remap-reset').onclick=()=>{SETTINGS.remap={...DEFAULT_REMAP};remapListening=null;saveSettings();renderRemap();if(G.paused)renderPauseRecap();};
function renderPadRemap(focusAction){const grid=$('pad-remap-grid');if(!grid)return;grid.innerHTML='';for(const action of Object.keys(DEFAULT_PAD_REMAP)){const b=document.createElement('button');b.type='button';b.dataset.padRemap=action;b.className=padRemapListening===action?'listening':'';const labelKey=actionLabelKey(action);const label=I18N?i18n(SETTINGS.lang||'en',labelKey):action.toUpperCase();b.textContent=padRemapListening===action?(I18N?i18n(SETTINGS.lang||'en','settings.padRemapPress',{action:label}):'PRESS BUTTON · '+label):label+' · '+PAD_BUTTON_LABELS[SETTINGS.padRemap[action]];b.onclick=()=>{padRemapListening=padRemapListening===action?null:action;renderPadRemap(action);};grid.appendChild(b);}if(focusAction){const f=grid.querySelector(`[data-pad-remap="${focusAction}"]`);if(f)f.focus({preventScroll:true});}}
if($('pad-remap-reset'))$('pad-remap-reset').onclick=()=>{SETTINGS.padRemap={...DEFAULT_PAD_REMAP};padRemapListening=null;saveSettings();renderPadRemap();};
document.querySelectorAll('#set-touch-layout button').forEach(b => b.onclick = () => {
  SETTINGS.touchLayout = b.dataset.tl;
  saveSettings();
  applyTouchLayout();
  renderSettings();
});
initBetaDraft(); if($('beta-copy'))$('beta-copy').onclick=copyBetaReport; if($('beta-share'))$('beta-share').onclick=shareBetaReport; if($('beta-download'))$('beta-download').onclick=downloadBetaReport; if($('beta-refresh'))$('beta-refresh').onclick=renderDiagnostics; if($('beta-clear'))$('beta-clear').onclick=clearBetaDraft; renderDiagnostics();
const bExport = $('set-export-save'); if (bExport) bExport.onclick = exportSave;
const bImport = $('set-import-save'); if (bImport) bImport.onclick = importSave;
const bImportPaste = $('set-import-paste'); if (bImportPaste) bImportPaste.onclick = () => importSaveText(($('save-paste') && $('save-paste').value) || '');
$('set-narr').onclick = () => { if (!NARRATOR_RECORDINGS_AVAILABLE) return; SETTINGS.narr = !SETTINGS.narr; saveSettings(); if (!SETTINGS.narr) narrStop(); renderSettings(); };
const eraseAllElahData=()=>{for(const store of [localStorage,sessionStorage]){try{for(let i=store.length-1;i>=0;i--){const k=store.key(i);if(k&&/^elah(?:[-_]|$)/.test(k))store.removeItem(k);}}catch(e){}}};
let _erasing=false;if($('set-erase-all'))$('set-erase-all').onclick=async()=>{if(_erasing)return;if(!(await confirmDialog({titleKey:'settings.eraseAll',titleFallback:'ERASE ALL DATA ON THIS DEVICE',textKey:'settings.eraseConfirm',textFallback:'Erase ALL ELAH data on this device, including progress, settings, names and block/mute lists? Export a save first if needed. This cannot be undone.',okKey:'settings.eraseAll',okFallback:'ERASE ALL DATA ON THIS DEVICE'})))return;_erasing=true;document.body.inert=true;document.body.setAttribute('aria-busy','true');/* §76 whole UI inert during async erase: mid-erase imports/settings must not appear to succeed then vanish on reload */{const b=$('set-erase-all');if(b){b.disabled=true;b.setAttribute('aria-busy','true');}}const epoch=()=>{try{localStorage.setItem('elah-erase-epoch',String(Date.now())+'-'+Math.random());}catch(e){}};epoch();eraseAllElahData();epoch();const bounded=p=>Promise.race([Promise.resolve(p).catch(()=>{}),new Promise(r=>setTimeout(r,2500))]);try{const ac=new AbortController();const timer=setTimeout(()=>ac.abort(),2500);await bounded(fetch('/api/session',{method:'DELETE',headers:{'x-elah-client':'1'},signal:ac.signal}));clearTimeout(timer);}catch(e){}try{const workers=new Set();if(navigator.serviceWorker){if(navigator.serviceWorker.controller)workers.add(navigator.serviceWorker.controller);const reg=await bounded(navigator.serviceWorker.getRegistration());if(reg)for(const w of [reg.active,reg.waiting,reg.installing])if(w)workers.add(w);}if(workers.size){await bounded(Promise.all([...workers].map(worker=>new Promise(resolve=>{const ch=new MessageChannel();ch.port1.onmessage=()=>resolve();try{worker.postMessage({type:'ELAH_REPRECACHE'},[ch.port2]);}catch(e){resolve();}}))));}else if(window.caches)await bounded((async()=>{const scope='s'+[...location.pathname.replace(/[^/]*$/,'')].map(ch=>ch.codePointAt(0).toString(16).padStart(6,'0')).join('');const re=new RegExp('^elah-.+-'+scope+'$');for(const k of await caches.keys())if(re.test(k))await caches.delete(k);})());}catch(e){}eraseAllElahData();epoch();location.href=location.pathname;};
$('btn-reset').onclick = async e => { e.preventDefault(); if (!(await confirmDialog({titleKey:'menu.resetProgress',titleFallback:'Reset progress',textKey:'menu.resetConfirm',textFallback:'Reset all saved progress? Export a backup first if you may want it back. Choose Cancel to open Save Backup. This cannot be undone.',okKey:'menu.resetProgress',okFallback:'Reset progress'}))) { openSettings('menu'); const ex=$('set-export-save'); if(ex){ex.scrollIntoView({block:'center'});ex.focus();} return; } try { localStorage.setItem('elah-erase-epoch',String(Date.now())+'-'+Math.random()); for (const k of [SAVE_KEY, SAVE_KEY_V1, SAVE_BACKUP_KEY, SAVE_PRESERVED_META_KEY]) localStorage.removeItem(k); for (let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&k.startsWith(SAVE_KEY+'-quarantine'))localStorage.removeItem(k);} for (const k of [SAVE_KEY, SAVE_KEY_V1, SAVE_BACKUP_KEY, SAVE_PRESERVED_META_KEY]) if (localStorage.getItem(k) != null) throw new Error('reset verify'); for (let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith(SAVE_KEY+'-quarantine'))throw new Error('reset verify');} localStorage.setItem('elah-erase-epoch',String(Date.now())+'-'+Math.random()); } catch (err) { const msg=tx('menu.resetFailed','Reset could not finish — check Save Backup before closing.'); toastText(msg,5000); announceSrText(msg,true); return; } location.href = location.pathname; };

// QA hook
window.__elah = { G, camera, scene, version:BUILD_VERSION, settings:()=>SETTINGS, errors:()=>ERROR_RING.slice(), diagnostics: () => betaDiagnostics(), session: () => sessionLine(true), input: () => ({ x: IN.x, y: IN.y, kx: IN.kx, ky: IN.ky, push: !!pushHeld(), pushLatch: !!IN.pushLatch, sprint: !!sprintHeld(), sprintLatch: !!IN.sprintLatch, attackHeld: attackHeld(), yaw: CAM.yaw, pitchOff: CAM.pitchOff || 0 }), gyro: () => (typeof GYRO !== 'undefined' ? { active: !!GYRO.active, listening: !!GYRO.listening, permission: GYRO.permission, baseGamma: GYRO.baseGamma } : null), overlay: () => BOOK2_OVERLAY ? { terrain: BOOK2_OVERLAY.userData.terrain, stats: BOOK2_OVERLAY.userData.stats, hazardZones: BOOK2_OVERLAY.userData.hazardZones } : null, growth: () => ({ mode:G.endlessMode, variant:G.endlessVariant, nonCombat:!!G.nonCombat, seed:G.endlessSeed, wave:G.hordeWave, score:typeof endlessScore==='function'?endlessScore(!!G.extracted):0, challenge:typeof currentChallenge==='function'?currentChallenge():null, card:typeof makeRecordCard==='function'?(()=>{const c=makeRecordCard();return {w:c.width,h:c.height,data:c.toDataURL('image/png').length}})():null, save:SAVE.growth, objective:G.objective||null, perf:perfSummary(G.frameMs||[]) }), get calls() { G.wantCalls = true; return G.calls || null; }, get quality() { return QUALITY; }, bindStats() { let a = null; BASE.traverse(o => { if (o.isSkinnedMesh && o.name === 'SuperHero_Male') a = o.geometry.attributes.aBind; }); const rows = {}; for (let i = 0; i < a.count; i++) { const y = a.getY(i), z = a.getZ(i), x = a.getX(i); if (y < 1.45 || Math.abs(x) > 0.12) continue; const k = y.toFixed(2); const r = rows[k] || (rows[k] = { zmax: -9, zmin: 9, xmax: 0, n: 0 }); r.zmax = Math.max(r.zmax, z); r.zmin = Math.min(r.zmin, z); r.xmax = Math.max(r.xmax, Math.abs(x)); r.n++; } return rows; }, faceshot(kind, look, sc) {
    // QA: one character, close on the face, in this world's light
    if (window._fs) window._fs.remove(); if (window._vs) { window._vs.forEach(x => x.remove()); window._vs = null; } const a = new Actor(kind, sc || 1, look); window._fs = a; a.pos.set(P.pos.x + 30, 0, P.pos.z); a.pos.y = groundMin(a.pos.x, a.pos.z, 0.4 * (sc || 1)); a.yaw = 0; a.play('Idle_Loop'); a.update(0.6);
    const h = a.headPos(new THREE.Vector3()); G.phase = 'cine'; const d = (window._fsd || 0.5) * (sc || 1); G.cine = { pos: new THREE.Vector3(h.x + d * 0.3, h.y + (window._fsy || 0) * (sc || 1), h.z + d), look: h.clone().add(new THREE.Vector3(0, -0.07 * (sc || 1) + (window._fsy || 0) * 0.5 * (sc || 1), 0)), snap: true }; return h.toArray(); },
   get audio() { return { ctx: AU.ctx && AU.ctx.state, track: TRACK.cur, playing: !!(TRACK.el && !TRACK.el.paused), t: TRACK.el ? +TRACK.el.currentTime.toFixed(1) : 0, failed: Object.keys(TRACK.failed), smp: Object.keys(SMP.buf) }; }, get tris() { return renderer.info.render.triangles; }, get chariots() { return CH.list.map(c => c.state + ':' + Math.round(c.d || 0) + '/' + Math.round(c.stuckAt < 1e8 ? c.stuckAt : -1)); }, get moses() { return MOSES && MOSES.pos.toArray(); }, get player() { return P && { hp: P.hp, state: P.state, pos: P.pos.toArray().map(v => +v.toFixed(2)) }; }, get boss() { return G.boss && { hp: G.boss.hp, state: G.boss.state, dist: +G.boss.pos.distanceTo(P.pos).toFixed(1) }; }, hurt(n) { G.angel = null; G.angelUsed = true; if (P.state === 'dodge' || P.state === 'spirit' || P.state === 'parry') P.state = 'idle'; damagePlayer(n, P.pos.clone().add(new THREE.Vector3(0, 0, 1))); }, win() { winGame(); }, get angel() { return !!G.angel; }, get dpr() { return DPR; }, renderer, get level() { return LEVEL; }, get fin() { return G.fin && { prog: +G.fin.prog.toFixed(3), collapsing: G.fin.collapsing }; }, get spirit() { return G.spirit; }, get world() { return WORLD; }, get allies() { return ALLIES.map(a => ({ hp: Math.round(a.hp), down: a.down, st: a.state })); }, get captives() { return (G.captives || []).map(c => ({ n: c.name, freed: c.freed, prog: +c.prog.toFixed(2) })); }, get spoils() { return spoils.filter(x => x.live).map(x => ({ type: x.type, t: +(x.t || 0).toFixed(1), pos: x.m.position.toArray().map(v => +v.toFixed(1)) })); }, get enemiesTotal() { return G.enemies.length; }, get stage() { return G.stage; }, get esc() { return ESC && { stamina: Math.round(ESC.stamina), hidden: ESC.hidden, hiding: ESC.hiding, near: +ESC.near.toFixed(1), hunters: ESC.hunters.length, chasing: ESC.hunters.filter(h => h.state === 'chase' || h.state === 'grab').length, caught: ESC.caught, toCave: WILD ? +Math.hypot(WILD.cave.x - P.pos.x, WILD.cave.z - P.pos.z).toFixed(1) : null, won: ESC.won }; }, get seq() { return G.seq; }, get l6() { return LEVEL === 6 ? { hold: +L6.hold.toFixed(1), field: Math.round(L6.field), run: L6.run, drawn: +L6.drawn.toFixed(1), hero: P.look, horde: G.horde } : null; }, dbgHide() { const r = WILD.rocks[3]; P.pos.set(r.x + r.s + 0.9, 0, r.z); ground(P); BOTI.x = BOTI.y = 0; ESC.hiding = true; return [r.x, r.z]; }, dbgH() { return ESC && { esc: this.esc, p: P.pos.toArray().map(v => +v.toFixed(1)), pst: P.state, hp: Math.round(P.hp), hs: ESC.hunters.map(h => [h.state, +h.pos.distanceTo(P.pos).toFixed(2), +h.cd.toFixed(1)]).sort((a, b) => a[1] - b[1]).slice(0, 4), log: G.log.slice(-4).map(l => l.type) }; }, devFin(p) { if (G.fin) G.fin.prog = p; }, lineup(kinds, close) { show('title', false); kinds = kinds || ['david', 'phil', 'archer', 'captain', 'shield', 'samson', 'moses']; const base = P.pos.clone(); const out = kinds.map((k, i) => { const a = new Actor(k, k === 'goliath' ? 2.25 : 1); a.pos.set(base.x + (i - (kinds.length - 1) / 2) * 0.9, 0, base.z - 3); ground(a); a.yaw = 0; a.play('Idle_Loop'); a.update(0.6); a.obj.updateMatrixWorld(true); return a; }); const c = out[0].pos; G.cine = close ? { pos: new THREE.Vector3(c.x + 0.25, c.y + close, c.z + 0.75), look: new THREE.Vector3(c.x, c.y + close - 0.05, c.z), snap: true } : { pos: new THREE.Vector3(base.x, base.y + 1.5, base.z + 1.2), look: new THREE.Vector3(base.x, base.y + 1.1, base.z - 3), snap: true }; P.obj.visible = false; MOSES.obj.visible = false; return kinds.length; }, versus() { show('title', false); if (window._fs) { window._fs.remove(); window._fs = null; } if (window._vs) window._vs.forEach(a => a.remove());
    // grounded staging: pick the flattest patch near the capture point and
    // seat each actor on the lowest ground under its footprint, so neither
    // floats on the Valley slope (boss feet span metres at 2.25x).
    let bx = P.pos.x + 30, bz = P.pos.z, best = 1e9, bestRange = 0;
    for (let dx = -8; dx <= 8; dx += 2) for (let dz = -5; dz <= 5; dz += 1.25) { const cx = P.pos.x + 30 + dx, cz = P.pos.z + dz; let lo = 1e9, hi = -1e9; for (const [ox, oz] of [[-1.05, 0], [1.15, 0], [0.2, 0.8], [0.2, -0.8], [1.15, 0.9], [1.15, -0.9]]) { const h = hgt(cx + ox, cz + oz); lo = Math.min(lo, h); hi = Math.max(hi, h); } let prop = 0; for (const c of COL) { if (Math.hypot(c.x - (cx - 0.95), c.z - (cz + 0.55)) < c.r + 0.7 || Math.hypot(c.x - (cx + 1.1), c.z - (cz - 0.2)) < c.r + 1.1) prop += 2; } const score = (hi - lo) + Math.max(0, 3.0 - Math.abs(cz - brookZ(cx))) * 0.25 + prop; if (score < best) { best = score; bestRange = hi - lo; bx = cx; bz = cz; } }
    const d = new Actor('david', 0.94); d.pos.set(bx - 0.95, 0, bz + 0.55); d.pos.y = groundMin(d.pos.x, d.pos.z, 0.38); d.yaw = 0.18; d.play('Idle_Loop'); d._fx = [0.04, -0.12, 0.45, 0.65, 0.1, 0.06]; d.update(0.6);
    const g = new Actor('goliath', 2.25); g.pos.set(bx + 1.1, 0, bz - 0.2); g.pos.y = groundMin(g.pos.x, g.pos.z, 0.85); g.yaw = -0.18; g.play('Idle_Loop'); g._fx = [0.22, 1, 0.55, -0.5, 0.34, 0.28]; g.update(0.6);
    window._vs = [d, g]; G.phase = 'cine'; const gy = Math.min(d.pos.y, g.pos.y);
    const feet = (a) => { const out = {}; a.obj.updateMatrixWorld(true); a.root.traverse(o => { if (o.name === 'foot_l' || o.name === 'foot_r') out[o.name] = +(o.getWorldPosition(new THREE.Vector3()).y - a.pos.y).toFixed(3); }); return out; };
    window._vsGround = { patchHeightRange: +bestRange.toFixed(3), david: { posY: +d.pos.y.toFixed(3), feet: feet(d) }, goliath: { posY: +g.pos.y.toFixed(3), feet: feet(g) } };
    G.cine = { pos: new THREE.Vector3(bx + 0.2, gy + 1.55, bz + 5.5), look: new THREE.Vector3(bx + 0.05, gy + 1.75, bz), snap: true }; P.obj.visible = false; MOSES.obj.visible = false; return [d.pos.toArray(), g.pos.toArray()]; }, get tdbg() { const T = TEMPLE; return T && T.collapse && { t: +T.collapse.t.toFixed(2), f: T.falling.slice(0, 6).map(f => +f.m.position.y.toFixed(2)), c0: T.crowdBase[0][4].p.y.toFixed(2), slow: G.slow, hs: G.hitstop }; }, bindDump() { const out = {}; BASE.updateMatrixWorld(true); BASE.traverse(o => { if (!o.isSkinnedMesh) return; const pa = o.geometry.attributes.position, v = new THREE.Vector3(), arr = []; for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); if (v.y > (window._bdy ?? 1.45)) arr.push([+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)]); } out[o.name] = { n: pa.count, head: arr, mw: o.matrixWorld.elements.map(x => +x.toFixed(5)), norm: pa.normalized, type: pa.array.constructor.name }; }); return out; }, sceneStats() { const res = {}; let n = 0, inst = 0; scene.traverse(o => { if (!(o.isMesh || o.isSprite || o.isPoints || o.isLine) || !o.visible) return; let p = o, vis = true; while (p) { if (!p.visible) vis = false; p = p.parent; } if (!vis) return; let a = o; while (a.parent && a.parent !== scene) a = a.parent; const isActor = !!a.children.find(c => c.isBone || (c.children && c.children.find && c.children.find(cc => cc.isBone))) || a.userData.actor; const key = (a.userData.actor ? 'ACTOR ' : isActor ? 'ACT? ' : '') + (o.isInstancedMesh ? 'I:' : '') + o.type + ' ' + (o.material && (o.material.name || o.material.type)) + ' ' + (o.geometry && o.geometry.type) + ' p=' + (a.name || a.type); res[key] = (res[key] || 0) + 1; n++; }); return { n, res: Object.entries(res).sort((x, y) => y[1] - x[1]).slice(0, 40) }; }, narr: () => ({ files: [...NARR.files], last: NARR.last, on: SETTINGS.narr }), narrScript: () => ({ L1: STORY_L1, L3: STORY_L3, L4: STORY_L4, L5: STORY_L5, L6: STORY_L6, L2: typeof STORY_L2 !== 'undefined' ? STORY_L2 : null }), narrId, save: () => SAVE, musicRenderTest, get music() { return { step: MUSIC.step, mode: MUSIC.mode, inten: +MUSIC.inten.toFixed(2), ctx: AU.ctx && AU.ctx.state }; } };

// =====================================================================================================
// LEVEL 7: JOSHUA AT JERICHO (Joshua 5-6)
// Marching circuits, Trumpets of rams' horns, Wall of stone collapse, Breach of the citadel
// =====================================================================================================

function hgtJericho(x, z) {
  const distCitadel = Math.hypot(x, z + 36);
  const base = fbm(x * 0.04, z * 0.04) * 0.55;
  if (z < -28) return base + Math.max(0, 3.2 - distCitadel * 0.1);
  return base;
}

function buildArk(x, y, z) {
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8b240, roughness: 0.35, metalness: 0.85 });
  const arkG = new THREE.Group();
  const chest = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.7), gold);
  chest.position.set(0, 0.45, 0); chest.castShadow = true; arkG.add(chest);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xc89e35, roughness: 0.4, metalness: 0.6 });
  for (const s of [-0.42, 0.42]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 8).rotateX(Math.PI / 2), poleMat);
    pole.position.set(s, 0.35, 0); pole.castShadow = true; arkG.add(pole);
  }
  for (const s of [-0.35, 0.35]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.35, 0.5).rotateZ(s > 0 ? 0.3 : -0.3), gold);
    wing.position.set(s, 0.95, 0); arkG.add(wing);
  }
  const halo = new THREE.PointLight(0xffea88, 35, 12, 2);
  halo.position.set(0, 1.2, 0); arkG.add(halo);
  arkG.position.set(x, y, z);
  W.add(arkG);
  JERICHO.ark = arkG;
  COL.push({ x, z, r: 1.1 });
}

function buildJericho() {
  const SS = THREE.MathUtils.smoothstep, CL = THREE.MathUtils.clamp;
  const sand = new THREE.Color(0.82, 0.68, 0.46), rock = new THREE.Color(0.65, 0.52, 0.38), clay = new THREE.Color(0.74, 0.54, 0.34);
  buildGround((x, z, y, sl, c) => {
    c.copy(sand).lerp(clay, CL(fbm(x * 0.07, z * 0.07) * 0.8 + 0.2, 0, 1) * 0.6);
    c.lerp(rock, SS(sl, 0.7, 1.8));
    if (z < -28) c.lerp(rock, 0.4);
  }, 0xc8a876);

  JERICHO = { t: 0, circuits: 0, wallCollapsed: false, collapsing: false, collapseT: 0, chunks: [] };

  // Palms of Jericho
  const trunk = new THREE.MeshLambertMaterial({ color: 0x5a4228 });
  const frond = new THREE.MeshLambertMaterial({ color: 0x4a6a28, emissive: 0x121a08, flatShading: true });
  for (const [x, z] of [[-26, 6], [26, 8], [-28, -12], [28, -10], [-25, -28], [25, -26], [0, 18]]) {
    const y = hgt(x, z);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 3.8, 6).translate(0, 1.9, 0), trunk);
    tr.position.set(x, y, z); tr.castShadow = true; W.add(tr);
    const cr = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.2, 7).rotateX(Math.PI).translate(0, 3.8, 0), frond);
    cr.position.set(x, y, z); cr.castShadow = true; W.add(cr);
    COL.push({ x, z, r: 0.5 });
  }

  // Double Walls of Jericho
  const wallMat = new THREE.MeshLambertMaterial({ color: 0xbfa37a, flatShading: true });
  const darkWallMat = new THREE.MeshLambertMaterial({ color: 0x8a7050, flatShading: true });

  // 1. Inner Wall (z = -44)
  for (const [x0, x1] of [[-36, -4], [4, 36]]) {
    const w = x1 - x0, m = new THREE.Mesh(new THREE.BoxGeometry(w, 8, 2.5), darkWallMat);
    m.position.set((x0 + x1) / 2, hgt((x0 + x1) / 2, -44) + 4, -44);
    m.castShadow = true; W.add(m);
    // Segment colliders along the wall line. A single circle of radius w/2
    // covered most of the breach fighting ground and shoved the garrison,
    // boss and player around invisibly.
    for (let cx = x0 + 1.25; cx < x1; cx += 2.5) COL.push({ x: cx, z: -44, r: 1.4 });
  }

  // 2. Outer Wall (z = -28): 12 fracture chunks that collapse flat
  const numChunks = 12;
  const chunkW = 44 / numChunks;
  for (let i = 0; i < numChunks; i++) {
    const cx = -22 + (i + 0.5) * chunkW;
    const cz = -28;
    const cy = hgt(cx, cz);
    const ch = new THREE.Mesh(new THREE.BoxGeometry(chunkW * 0.96, 5.5, 2.2), (i % 2 === 0) ? wallMat : darkWallMat);
    ch.position.set(cx, cy + 2.75, cz);
    ch.castShadow = true;
    W.add(ch);
    JERICHO.chunks.push({
      mesh: ch,
      baseX: cx,
      baseY: cy + 2.75,
      baseZ: cz,
      v: new THREE.Vector3(),
      w: new THREE.Vector3(),
      hits: 0,
      rest: false
    });
    COL.push({ x: cx, z: cz, r: chunkW / 2, isWall: true, idx: i });
  }
  // The visible wall spans x -22..22 inside a wider arena; temporary
  // blockers close the flanks until collapse so the city side cannot be
  // entered early by walking around the intact wall.
  for (const sx of [-32.2, -29.4, -26.6, -23.8, 23.8, 26.6, 29.4, 32.2]) COL.push({ x: sx, z: -28, r: 1.4, isWall: true });

  addBoulders([[-18, 12, 1.4], [18, 14, 1.5], [-22, -4, 1.6], [22, -6, 1.5], [-12, -20, 1.2], [14, -18, 1.3]], 0x9a8462);
  buildArk(0, hgt(0, 12), 12);

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // THE MARCHING RANKS OF ISRAEL AROUND JERICHO (Joshua 6:1–5) — GoT Overhaul
  // 450 Israelite soldiers marching in column with iron spears and shofars
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  {
    const jHelm = new THREE.CylinderGeometry(0.11, 0.13, 0.12, 6).translate(0, 1.76, 0);
    const jBody = new THREE.CylinderGeometry(0.18, 0.14, 0.72, 6).translate(0, 1.25, 0);
    const jSpear = new THREE.CylinderGeometry(0.02, 0.02, 3.4, 4).rotateZ(0.12).translate(0.24, 1.9, 0);
    const jShield = new THREE.CylinderGeometry(0.26, 0.26, 0.05, 6).rotateX(Math.PI / 2).translate(-0.25, 1.3, 0.12);
    const jGeo = mergeGeometries([jHelm.toNonIndexed(), jBody.toNonIndexed(), jSpear.toNonIndexed(), jShield.toNonIndexed()]);
    const jMat = new THREE.MeshStandardMaterial({ color: 0x284878, roughness: 0.7, metalness: 0.3 });
    const COUNT = LOWQ ? 150 : 450;
    const jInst = new THREE.InstancedMesh(jGeo, jMat, COUNT);
    jInst.castShadow = false; jInst.frustumCulled = false;
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3();
    let idx = 0;
    for (let rIdx = 0; rIdx < 3; rIdx++) {
      const radius = 34 + rIdx * 3.5;
      const ringCount = LOWQ ? 50 : 150;
      for (let i = 0; i < ringCount; i++) {
        if (idx >= COUNT) break;
        const angle = (i / ringCount) * Math.PI * 2;
        const x = Math.cos(angle) * radius, z = Math.sin(angle) * (radius * 0.85) - 10;
        qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle + Math.PI / 2);
        sc.setScalar(0.9 + rng() * 0.2);
        m4.compose(new THREE.Vector3(x, hgt(x, z) - 0.05, z), qt, sc);
        jInst.setMatrixAt(idx++, m4);
      }
    }
    jInst.count = idx; jInst.instanceMatrix.needsUpdate = true; W.add(jInst);
  }
}

function updateJericho(dt) {
  if (!JERICHO) return;
  JERICHO.t += dt;
  if (!JERICHO.collapsing) return;

  JERICHO.collapseT += dt;
  let settled = 0;
  for (let i = 0; i < JERICHO.chunks.length; i++) {
    const c = JERICHO.chunks[i];
    if (c.rest) { settled++; continue; }
    c.v.y -= 14 * dt;
    c.mesh.position.addScaledVector(c.v, dt);
    c.mesh.rotation.x += c.w.x * dt;
    c.mesh.rotation.z += c.w.z * dt;
    const groundY = hgt(c.mesh.position.x, c.mesh.position.z) + 0.35;
    if (c.mesh.position.y <= groundY) {
      c.mesh.position.y = groundY;
      c.v.set(c.v.x * 0.25, Math.abs(c.v.y) * 0.15, c.v.z * 0.25);
      c.w.multiplyScalar(0.2);
      c.hits = (c.hits || 0) + 1;
      if (c.hits === 1) {
        dustRing(c.mesh.position, 6, 3, 2.8);
        debris(c.mesh.position, 10, 0.8, 4, 0.7);
        shake(0.35);
      }
      if (c.hits > 2) {
        c.rest = true;
        settled++;
      }
    }
  }
  if (settled >= JERICHO.chunks.length && !JERICHO.wallCollapsed) {
    JERICHO.wallCollapsed = true;
    JERICHO.collapsing = false;
    for (let i = COL.length - 1; i >= 0; i--) {
      if (COL[i].isWall) COL.splice(i, 1);
    }
  }
}

const INTRO7_SHOTS = {
  host(s) {
    P.obj.visible = true; P.pos.set(0, 0, 12); ground(P); P.yaw = 0; P.cineAnim = 'Idle_Talking_Loop';
    MOSES.obj.visible = false;
    const cap = cineActor('angel', 'angel', 0, 8, Math.PI, 'Sword_Idle', 1.25, 1.0);
    cap.mat.userData.u.uGlow.value = 1.0;
    camAt(-2.8, P.pos.y + 1.2, 14.5, 0, cap.pos.y + 1.8, 8);
    SFX.angel();
    G.storyTick = (dt) => { G.cine.pos.y += dt * 0.2; };
  },
  shutup(s) {
    for (const a of CINE.actors) a.obj.visible = false;
    P.obj.visible = false;
    camAt(-16, 12, -10, 0, 4, -28);
    SFX.horn();
    G.storyTick = (dt) => { G.cine.pos.x += dt * 3.5; };
  },
  compass(s) {
    for (const a of CINE.actors) a.obj.visible = false;
    P.obj.visible = true; P.pos.set(2, 0, 10); ground(P); P.yaw = Math.PI * 0.8; P.cineAnim = 'Walk_Loop';
    camAt(0, 3.5, 16, 0, 1.2, 12);
    SFX.shofar();
    G.storyTick = (dt) => { G.cine.pos.z -= dt * 0.6; };
  }
};

async function flow7() {
  G.t0 = now(); G.phase = 'cine'; G.stage = 'jericho'; G.seq = 0; document.body.classList.add('cine');
  P.state = 'cine'; P.cineAnim = 'Idle_Loop'; MOSES.obj.visible = false;
  await playShots(STORY_L7.intro, INTRO7_SHOTS);
  cineClear();
  P.obj.visible = true; P.state = 'idle'; P.cineAnim = null; P.pos.set(0, 0, 8); ground(P); P.yaw = Math.PI;
  MOSES.obj.visible = true; MOSES.yaw = 1.25; MOSES.pos.set(-4.5, 0, 14.5); ground(MOSES);
  G.cine = { pos: new THREE.Vector3(MOSES.pos.x + 2.9, MOSES.pos.y + 1.55, MOSES.pos.z + 0.7), look: MOSES.pos.clone().setY(MOSES.pos.y + 1.45).add(new THREE.Vector3(0, 0, -1.35)), snap: true };
  MOSES.play('Idle_Talking_Loop');
  await card(STORY_L7.counsel);
  MOSES.play('Idle_Loop'); MOSES.yaw = Math.PI * 0.92; G.cine = null; document.body.classList.remove('cine');
  await jerichoMarchSeq();
}

async function jerichoMarchSeq() { covenantOnSegmentStart();
  G.resumeWave = 1; G.stage = 'march'; G.phase = 'play';
  seqBanner(1); $('wave').textContent = seqTag() + 'CIRCUIT OF THE ARK'; await sleep(400);
  spawnAllies(4);
  toast('Compass the city with the Ark. Repel the Canaanite sorties from the breach!', 3600);
  const W1 = [['phil', -12, -18], ['shield', -15, -16], ['archer', -18, -22], ['phil', 16, -16], ['captain', 18, -12], ['shield', 14, -20]];
  for (const [k, x, z] of W1) spawnEnemy(k, x, z, 0.4);
  while (hostStillFighting() && !playerDown()) {
    await sleep(350);
  }
  if (playerDown()) return;
  await shofarBlastSeq();
}

async function shofarBlastSeq() { if (playerDown()) return;
  G.phase = 'cine'; document.body.classList.add('cine');
  P.state = 'cine'; P.cineAnim = 'Sword_Idle';
  camAt(0, 7, 18, 0, 3, -28);
  SFX.shofar();
  toast('THE SEVENTH CIRCUIT IS ACCOMPLISHED! THE PRIESTS BLOW WITH THE TRUMPETS!', 3200);
  await sleep(1400);
  shake(1.6); vibrate(350); hurtFlash();
  SFX.collapse();
  if (JERICHO) {
    JERICHO.collapsing = true;
    for (let i = 0; i < JERICHO.chunks.length; i++) {
      const c = JERICHO.chunks[i];
      c.v.set((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.3) * 6);
      c.w.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 6);
    }
  }
  await sleep(3500);
  cineClear(); document.body.classList.remove('cine');
  await jerichoBreachFight();
}

async function jerichoBreachFight() { if (playerDown()) return;
  G.stage = 'breach'; G.phase = 'play'; P.state = 'idle';
  seqBanner(2); $('wave').textContent = seqTag() + 'BREACH THE CITADEL'; await sleep(400);
  toast('“The wall fell down flat! Go up into the city straight before you!”', 4200);
  const garrison = [['captain', -6, -34], ['captain', 6, -34], ['shield', -10, -38], ['shield', 10, -38], ['archer', -14, -40], ['archer', 14, -40]];
  for (const [k, x, z] of garrison) spawnEnemy(k, x, z, 0.2);

  // Spawn King of Jericho
  const king = new Actor('goliath', 1.55, 'j_king');
  king.isBoss = true; king.radius = 0.9; king.summoned = true;
  king.pos.set(0, hgt(0, -38), -38); king.yaw = 0;
  king.maxHp = king.hp = 1450; king.state = 'stalk'; king.st = 0; king.chargeCd = 3; king.atkCd = 1.0;
  king.play('Walk_Loop', { ts: 0.8 });
  G.boss = king; bossMarker(king, 1.2);
  $('boss-wrap').classList.remove('hidden'); $('bname').textContent = 'KING OF JERICHO';

  while (king.alive && !playerDown()) {
    await sleep(350);
  }
  if (playerDown()) return;
  $('boss-wrap').classList.add('hidden');
  SFX.win();
  await card(STORY_L7.end);
  winGame();
}





// =====================================================================================================
// LEVEL 8: GIDEON'S NIGHT RAID (Judges 7)
// Pitchers, Lamps, Trumpets, Camp Confusion, Midianite Kings Zebah and Zalmunna
// =====================================================================================================
function hgtMoreh(x, z) {
  const hill = Math.exp(-((x * x) / 200 + ((z - 18) * (z - 18)) / 180)) * 7.5;
  const valley = fbm(x * 0.05, z * 0.05) * 0.8;
  return hill + valley;
}

function buildMoreh() {
  const SS = THREE.MathUtils.smoothstep, CL = THREE.MathUtils.clamp;
  const darkEarth = new THREE.Color(0.24, 0.22, 0.18), scrub = new THREE.Color(0.28, 0.32, 0.2), rock = new THREE.Color(0.35, 0.32, 0.3);
  buildGround((x, z, y, sl, c) => {
    c.copy(darkEarth).lerp(scrub, CL(fbm(x * 0.08, z * 0.08) * 0.8 + 0.2, 0, 1) * 0.6);
    c.lerp(rock, SS(sl, 0.8, 2.2));
  }, 0x3a342c);

  MOREH = { t: 0, torchOn: true, raided: false, torchLight: null, fires: [] };

  // Gideon's Torch Light (carried with player)
  const torchLight = new THREE.PointLight(0xffaa50, 40, 24, 1.8);
  W.add(torchLight);
  MOREH.torchLight = torchLight;

  // Midianite Encampment: Tents scattered across the valley
  const tentMat = new THREE.MeshLambertMaterial({ color: 0x4a3a2a, flatShading: true });
  const darkTentMat = new THREE.MeshLambertMaterial({ color: 0x2e241c, flatShading: true });
  const tentSpots = [
    [-18, -12], [18, -10], [-8, -22], [8, -20], [-24, -30], [24, -28],
    [-4, -36], [4, -34], [-14, -42], [14, -40]
  ];
  for (let i = 0; i < tentSpots.length; i++) {
    const [tx, tz] = tentSpots[i];
    const ty = hgt(tx, tz);
    const tm = new THREE.Mesh(new THREE.ConeGeometry(2.8, 2.4, 6), (i % 2 === 0) ? tentMat : darkTentMat);
    tm.position.set(tx, ty + 1.2, tz);
    tm.castShadow = true;
    W.add(tm);
    COL.push({ x: tx, z: tz, r: 2.2 });

    // Campfires between tents
    if (i % 2 === 0) {
      const fx = tx + 4, fz = tz + 2, fy = hgt(fx, fz);
      const fl = new THREE.PointLight(0xff8833, 50, 18, 2);
      fl.position.set(fx, fy + 0.8, fz);
      W.add(fl);
      MOREH.fires.push({ light: fl, baseI: 50, x: fx, z: fz });
    }
  }

  // Supply baggage & camel baggage crates
  const crateMat = new THREE.MeshLambertMaterial({ color: 0x5a4228 });
  for (const [bx, bz] of [[-12, -16], [12, -14], [-6, -28], [6, -26]]) {
    const by = hgt(bx, bz);
    const cr = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 1.4), crateMat);
    cr.position.set(bx, by + 0.45, bz);
    cr.castShadow = true;
    W.add(cr);
    COL.push({ x: bx, z: bz, r: 0.9 });
  }

  addBoulders([[-22, 10, 1.4], [22, 8, 1.5], [-28, -6, 1.6], [28, -8, 1.5]], 0x3e3832);

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // THE THREE HUNDRED OF GIDEON ENCIRCLING MIDIAN (Judges 7:16–22) — GoT Overhaul
  // 300 torch-bearing warriors ring the rim above the Midianite valley
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  {
    const gHelm = new THREE.CylinderGeometry(0.1, 0.12, 0.14, 5).translate(0, 1.76, 0);
    const gBody = new THREE.CylinderGeometry(0.17, 0.13, 0.7, 5).translate(0, 1.25, 0);
    const gTorch = new THREE.CylinderGeometry(0.03, 0.02, 1.4, 4).translate(0.24, 1.7, 0);
    const gPitcher = new THREE.SphereGeometry(0.2, 5, 4).translate(-0.24, 1.3, 0.1);
    const gGeo = mergeGeometries([gHelm.toNonIndexed(), gBody.toNonIndexed(), gTorch.toNonIndexed(), gPitcher.toNonIndexed()]);
    const gMat = new THREE.MeshStandardMaterial({ color: 0x221a14, roughness: 0.9, metalness: 0.2 });
    const COUNT = LOWQ ? 100 : 300;
    const gInst = new THREE.InstancedMesh(gGeo, gMat, COUNT);
    gInst.castShadow = false; gInst.frustumCulled = false;
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3();
    let idx = 0;
    for (let i = 0; i < COUNT; i++) {
      const angle = (i / COUNT) * Math.PI * 2;
      const r = 38 + rng() * 6;
      const x = Math.cos(angle) * r, z = Math.sin(angle) * (r * 0.9) - 15;
      qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle + Math.PI); // facing inward
      sc.setScalar(0.92 + rng() * 0.2);
      m4.compose(new THREE.Vector3(x, hgt(x, z) - 0.05, z), qt, sc);
      gInst.setMatrixAt(idx++, m4);
    }
    gInst.count = idx; gInst.instanceMatrix.needsUpdate = true; W.add(gInst);
  }
}

function updateMoreh(dt) {
  if (!MOREH) return;
  MOREH.t += dt;
  const t = MOREH.t;

  // Flicker torch light with player
  if (P && MOREH.torchLight) {
    MOREH.torchLight.position.set(P.pos.x, P.pos.y + 1.8, P.pos.z);
    MOREH.torchLight.intensity = (MOREH.raided ? 90 : 35) + Math.sin(t * 14) * 5 + Math.sin(t * 27) * 3;
  }

  // Flicker campfires
  for (const f of MOREH.fires) {
    f.light.intensity = f.baseI + Math.sin(t * 11 + f.x) * 8 + Math.sin(t * 23 + f.z) * 5;
  }
}

const INTRO8_SHOTS = {
  multitude(s) {
    P.obj.visible = false; MOSES.obj.visible = false;
    camAt(0, 18, 16, 0, 2, -26);
    SFX.horn();
    G.storyTick = (dt) => { G.cine.pos.y -= dt * 0.8; G.cine.pos.z -= dt * 1.2; };
  },
  three_hundred(s) {
    P.obj.visible = true; P.pos.set(0, hgt(0, 14), 14); ground(P); P.yaw = Math.PI; P.cineAnim = 'Idle_Talking_Loop';
    for (let i = 0; i < 4; i++) {
      cineActor('servant', 'isr_ally', -3 + i * 2, 16 + (i % 2), Math.PI, 'Sword_Idle', 1.0, 0.9);
    }
    camAt(-2.5, P.pos.y + 1.4, 18.5, 0, P.pos.y + 1.2, 14);
    SFX.shout();
    G.storyTick = (dt) => { G.cine.pos.x += dt * 0.4; };
  },
  pitchers(s) {
    for (const a of CINE.actors) a.obj.visible = false;
    P.obj.visible = true; P.pos.set(0, hgt(0, 10), 10); ground(P); P.yaw = Math.PI; P.cineAnim = 'Sword_Idle';
    camAt(0.8, P.pos.y + 1.1, 8.2, 0, P.pos.y + 1.0, 10);
    SFX.angel();
    G.storyTick = (dt) => { G.cine.pos.z -= dt * 0.4; };
  }
};

async function flow8() {
  G.t0 = now(); G.phase = 'cine'; G.stage = 'moreh'; G.seq = 0; document.body.classList.add('cine');
  P.state = 'cine'; P.cineAnim = 'Idle_Loop'; MOSES.obj.visible = false;
  await playShots(STORY_L8.intro, INTRO8_SHOTS);
  cineClear();
  P.obj.visible = true; P.state = 'idle'; P.cineAnim = null; P.pos.set(0, 0, 12); ground(P); P.yaw = Math.PI;
  MOSES.obj.visible = true; MOSES.yaw = 1.25; MOSES.pos.set(-4.5, 0, 15.5); ground(MOSES);
  G.cine = { pos: new THREE.Vector3(MOSES.pos.x + 2.9, MOSES.pos.y + 1.55, MOSES.pos.z + 0.7), look: MOSES.pos.clone().setY(MOSES.pos.y + 1.45).add(new THREE.Vector3(0, 0, -1.35)), snap: true };
  MOSES.play('Idle_Talking_Loop');
  await card(STORY_L8.counsel);
  MOSES.play('Idle_Loop'); MOSES.yaw = Math.PI * 0.92; G.cine = null; document.body.classList.remove('cine');
  await gideonInfiltrationSeq();
}

async function gideonInfiltrationSeq() { covenantOnSegmentStart();
  G.resumeWave = 1; G.stage = 'infiltrate'; G.phase = 'play';
  seqBanner(1); $('wave').textContent = seqTag() + 'APPROACH THE MIDIANITE CAMP'; await sleep(400);
  spawnAllies(3);
  toast('Descend the hill under cover of night. Ambush the outer patrol watchmen!', 4000);
  const patrol = [['phil', -10, -6], ['archer', 10, -8], ['captain', 0, -12]];
  for (const [k, x, z] of patrol) spawnEnemy(k, x, z, 0.3);
  while (hostStillFighting() && !playerDown()) {
    await sleep(350);
  }
  if (playerDown()) return;
  await gideonPitcherShatterSeq();
}

async function gideonPitcherShatterSeq() { if (playerDown()) return;
  G.phase = 'cine'; document.body.classList.add('cine');
  P.state = 'cine'; P.cineAnim = 'Jump_Start';
  camAt(0, 6, -2, 0, 2, -24);
  toast('“THE SWORD OF THE LORD, AND OF GIDEON!”', 3500);
  SFX.clang(); // Pitchers shatter
  await sleep(600);
  SFX.horn(); SFX.shofar(); SFX.shout();
  shake(1.4); vibrate(280); hurtFlash();
  if (MOREH) MOREH.raided = true;

  // Midianite camp confusion: enemies in disarray
  const campEnemies = [
    ['phil', -8, -20], ['phil', 8, -20], ['shield', -14, -26], ['shield', 14, -26],
    ['archer', -18, -32], ['archer', 18, -32]
  ];
  for (const [k, x, z] of campEnemies) {
    const e = spawnEnemy(k, x, z, 0.1);
    e.yaw = Math.random() * Math.PI * 2;
    e.stagger = 2.5; // Stunned/panicked on trumpet blast!
  }
  await sleep(2800);
  cineClear(); document.body.classList.remove('cine');
  await gideonCampRaidFight();
}

async function gideonCampRaidFight() { if (playerDown()) return;
  G.stage = 'raid'; G.phase = 'play'; P.state = 'idle';
  seqBanner(2); $('wave').textContent = seqTag() + 'THE SWORD OF THE LORD'; await sleep(400);
  toast('The host panics in the dark! Strike the camp and bring down Kings Zebah & Zalmunna!', 4200);

  // Spawn Midianite Kings Zebah and Zalmunna
  const zebah = new Actor('captain', 1.25, 'mid_king');
  zebah.isBoss = true; zebah.radius = 0.8; zebah.summoned = true;
  zebah.pos.set(-5, hgt(-5, -34), -34); zebah.yaw = 0;
  zebah.maxHp = zebah.hp = 980; zebah.state = 'stalk'; zebah.st = 0; zebah.chargeCd = 3; zebah.atkCd = 1.0;
  zebah.play('Walk_Loop', { ts: 0.85 });
  bossMarker(zebah, 1.0);

  const zalmunna = new Actor('captain', 1.25, 'mid_king');
  zalmunna.isBoss = true; zalmunna.radius = 0.8; zalmunna.summoned = true;
  zalmunna.pos.set(5, hgt(5, -34), -34); zalmunna.yaw = 0;
  zalmunna.maxHp = zalmunna.hp = 980; zalmunna.state = 'stalk'; zalmunna.st = 0; zalmunna.chargeCd = 3.5; zalmunna.atkCd = 1.2;
  zalmunna.play('Walk_Loop', { ts: 0.85 });
  bossMarker(zalmunna, 1.0);

  G.boss = zebah; G.extraBosses = [zalmunna];
  $('boss-wrap').classList.remove('hidden'); $('bname').textContent = 'ZEBAH & ZALMUNNA';

  while ((zebah.alive || zalmunna.alive) && !playerDown()) {
    if (!zebah.alive && zalmunna.alive) G.boss = zalmunna;
    await sleep(350);
  }
  if (playerDown()) return;
  $('boss-wrap').classList.add('hidden');
  SFX.win();
  await card(STORY_L8.end);
  winGame();
}



// ====================================================================================================
// Level 9: Daniel in the Lions' Den — Daniel 6
// ====================================================================================================
LOOKS.daniel = { hairStyle: 'Long', beardS: 2.0, age: 1, skin: 0xa87452, tunic: 0x22365a, trim: 0xd4af37, hair: 0xeaeaea, beardC: 0xe0e0e0, shoe: 0x4a321c, skirt: 0.25, sleeve: 0.65, neck: 1.62, gear: 'daniel' };

ENV.den = { fog: 0x1a1410, near: 2, far: 55, hemi: [0x2a2018, 0x0d0a06, 0.35], sun: [0xc0a878, 0.2], dir: [0, 0.9, 0.3],
  zen: [0.04, 0.03, 0.06], hor: [0.08, 0.06, 0.05], low: [0.06, 0.04, 0.03], sunC: [0.12, 0.10, 0.06], warm: 0.7, stars: 0, cloud: 0.1,
  exp: 0.65, dust: 0x4a3a28, rim: 0x3a2a18 };
GRADE.den = { sh: [0.88, 0.94, 1.1], hi: [1.14, 0.98, 0.82], sat: 0.95, con: 1.18, vig: 0.46 };

function hgtDen(x, z) {
  const d = Math.hypot(x, z);
  return d > 12.5 ? (d - 12.5) * 0.6 : Math.sin(x * 1.7) * 0.04 + Math.cos(z * 2.1) * 0.03;
}

function buildDen() {
  DEN = { t: 0, lights: [], moonBeam: null };
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 32), new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; W.add(floor);
  const wallGeo = new THREE.CylinderGeometry(14.5, 14, 8, 24, 1, true);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x5a4a38, roughness: 0.9, side: THREE.BackSide });
  const walls = new THREE.Mesh(wallGeo, wallMat); walls.position.y = 4; walls.receiveShadow = true; W.add(walls);
  const ceiling = new THREE.Mesh(new THREE.CircleGeometry(15, 24), new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 1, side: THREE.BackSide }));
  ceiling.rotation.x = Math.PI / 2; ceiling.position.y = 8; W.add(ceiling);
  const shaftGeo = new THREE.CylinderGeometry(1.5, 2.5, 8, 16, 1, true);
  const shaftMat = new THREE.MeshBasicMaterial({ color: 0xccddff, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const shaft = new THREE.Mesh(shaftGeo, shaftMat); shaft.position.set(3, 4, -2); W.add(shaft); DEN.moonBeam = shaft;
  const moonLight = new THREE.PointLight(0xccddff, 15, 20, 1.5); moonLight.position.set(3, 7.5, -2); moonLight.castShadow = true; W.add(moonLight); DEN.lights.push(moonLight);
  const torchPositions = [[-10, 3.5, -8], [10, 3.5, -6], [0, 3.5, 10]];
  for (const [tx, ty, tz] of torchPositions) {
    const tl = new THREE.PointLight(0xff9944, 22, 18, 1.5); tl.position.set(tx, ty, tz); W.add(tl); DEN.lights.push(tl);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff8833, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending }));
    spr.scale.set(0.6, 0.9, 1); spr.position.set(tx, ty + 0.3, tz); W.add(spr);
  }
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc8, roughness: 0.7 });
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 9;
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r;
    const bone = new THREE.Mesh(new THREE.CapsuleGeometry(0.04 + Math.random() * 0.06, 0.3 + Math.random() * 0.5, 3, 4), boneMat);
    bone.position.set(bx, hgtDen(bx, bz) + 0.02, bz); bone.rotation.set(Math.random() * 0.3, Math.random() * Math.PI * 2, Math.PI / 2);
    bone.castShadow = true; W.add(bone);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.random() * 0.5, r = 8 + Math.random() * 4;
    const rx = Math.cos(a) * r, rz = Math.sin(a) * r;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 + Math.random() * 0.8, 0), new THREE.MeshStandardMaterial({ color: 0x5a4a38, roughness: 0.95 }));
    rock.position.set(rx, hgtDen(rx, rz) + 0.2, rz); rock.rotation.set(Math.random(), Math.random(), Math.random()); rock.castShadow = true; W.add(rock);
    COL.push({ x: rx, z: rz, r: 0.6 });
  }
  const barMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.6, metalness: 0.7 });
  for (let i = -3; i <= 3; i++) { const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5, 6), barMat); bar.position.set(3 + i * 0.7, 8, -2); W.add(bar); }
  setEnv('den');
}

function updateDen(dt) {
  if (!DEN) return; DEN.t += dt; const t = DEN.t;
  for (let i = 1; i < DEN.lights.length; i++) { DEN.lights[i].intensity = 22 + Math.sin(t * (9 + i * 3)) * 4 + Math.sin(t * (17 + i * 5)) * 3; }
  if (DEN.moonBeam) DEN.moonBeam.material.opacity = 0.06 + 0.03 * Math.sin(t * 1.5);
}


const INTRO9_SHOTS = {
  decree(s) {
    camAt(0, 7, 18, 0, 3, -5);
    SFX.horn();
    G.storyTick = (dt) => { G.cine.pos.y -= dt * 0.2; };
  },
  pray(s) {
    camAt(3, 4, 10, 0, 1.2, 5);
    SFX.angel();
    G.storyTick = (dt) => { G.cine.pos.x -= dt * 0.3; };
  },
  den(s) {
    camAt(-4, 3, 4, 0, 0.8, -4);
    SFX.roar(); shake(0.2);
    G.storyTick = (dt) => { G.cine.pos.z -= dt * 0.4; };
  }
};

async function flow9() {
  G.t0 = now(); G.phase = 'cine'; G.stage = 'den'; G.seq = 0; document.body.classList.add('cine');
  P.state = 'cine'; P.cineAnim = 'Idle_Loop'; MOSES.obj.visible = false;
  if (P.weapon) P.weapon.visible = false; if (P.stoneInHand) P.stoneInHand.visible = false;
  await playShots(STORY_L9.intro, INTRO9_SHOTS);
  cineClear();
  P.obj.visible = true; P.state = 'idle'; P.cineAnim = null; P.pos.set(0, 0, 5); ground(P); P.yaw = Math.PI;
  MOSES.obj.visible = true; MOSES.yaw = 1.25; MOSES.pos.set(-3, 0, 10); ground(MOSES);
  G.cine = { pos: new THREE.Vector3(MOSES.pos.x + 2.9, MOSES.pos.y + 1.55, MOSES.pos.z + 0.7), look: MOSES.pos.clone().setY(MOSES.pos.y + 1.45).add(new THREE.Vector3(0, 0, -1.35)), snap: true };
  MOSES.play('Idle_Talking_Loop');
  await card(STORY_L9.counsel);
  MOSES.play('Idle_Loop'); MOSES.yaw = Math.PI * 0.92; G.cine = null; document.body.classList.remove('cine');
  await danielSurvivalSeq();
}

async function danielSurvivalSeq() {
  G.nonCombat=true; syncCombatLabels();
  G.resumeWave = 1; G.stage = 'survival'; G.phase = 'play';
  seqBanner(1); $('wave').textContent = seqTag() + 'CAST INTO THE DEN'; await sleep(400);
  MOSES.obj.visible = false;
  toast('The lions prowl in the darkness. Dodge their attacks until the angel comes!', 4000);
  const lionWaves = [
    { delay: 0, lions: [[-5, -6], [5, -7]], msg: 'THE LIONS PROWL' },
    { delay: 25, lions: [[-8, -3], [8, -4], [0, -10]], msg: 'MORE LIONS STIR' },
    { delay: 50, lions: [[-6, -9], [6, -8], [-3, -12], [3, -11]], msg: 'THE DEN IS ALIVE WITH BEASTS' },
  ];
  let survived = 0; const SURVIVE_TIME = 70;
  for (const [lx, lz] of lionWaves[0].lions) {
    const lion = spawnEnemy('captain', lx, lz, 0.15);
    lion.radius = 0.6; lion.maxHp = lion.hp = 220;
  }
  toast(lionWaves[0].msg, 2500);
  let waveIdx = 1;
  while (!playerDown() && survived < SURVIVE_TIME) {
    await sleep(500); survived += 0.5;
    const remaining = Math.ceil(SURVIVE_TIME - survived);
    $('wave').textContent = seqTag() + 'SURVIVE \u00B7 ' + Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');
    if (waveIdx < lionWaves.length && survived >= lionWaves[waveIdx].delay) {
      for (const [lx, lz] of lionWaves[waveIdx].lions) { const lion = spawnEnemy('captain', lx, lz, 0.15); lion.radius = 0.6; lion.maxHp = lion.hp = 220; }
      toast(lionWaves[waveIdx].msg, 2500); waveIdx++;
    }
  }
  if (playerDown()) return;
  await danielAngelSeq();
}

async function danielAngelSeq() { if (playerDown()) return;
  G.phase = 'cine'; G.stage = 'angel'; document.body.classList.add('cine');
  P.state = 'cine'; P.cineAnim = 'Idle_Loop';
  camAt(0, 5, 8, 0, 2, -2); SFX.angel();
  toast('“My God hath sent his angel, and hath shut the lions\’ mouths…”', 4500);
  flashAt(new THREE.Vector3(0, 6, 0), 15, 1.5, 0xffffff);
  for (const e of G.enemies) { if (e.alive) { e.stun = 999; e.state = 'hit'; e.st = 0; flashAt(e.pos.clone().setY(e.pos.y + 1), 3, 0.5, 0xffd700); } }
  shake(0.5); await sleep(3000);
  if (DEN && DEN.lights[0]) DEN.lights[0].intensity = 60;
  flashAt(new THREE.Vector3(0, 4, 0), 20, 2.0, 0xffe8b0); await sleep(2000);
  cineClear(); document.body.classList.remove('cine');
  for (const e of G.enemies) { e.alive = false; e.state = 'dead'; } clearDead();
  await card(STORY_L9.end);
  winGame();
}


// ====================================================================================================
// Level 10: Elijah on Mount Carmel — 1 Kings 18
// ====================================================================================================
LOOKS.elijah = { hairStyle: 'Long', beardS: 1.85, age: 1, skin: 0x9e6846, tunic: 0x5c4228, trim: 0x8a623a, hair: 0x948c84, beardC: 0x847c74, shoe: 0x3a2214, skirt: 0.45, sleeve: 0.35, neck: 1.62, gear: 'david' };
LOOKS.baal_prophet = { hairStyle: 'Buzzed', beardS: 0.9, skin: 0xb27452, tunic: 0x6e1834, trim: 0xe2ba48, hair: 0x16100c, metal: 0xd4a040, skirt: 0.48, sleeve: 0.3, gear: 'phil' };
LOOKS.ahab = { hairStyle: 'Long', beardS: 1.4, skin: 0xa8704c, tunic: 0x3a1848, trim: 0xe6c250, hair: 0x18120c, cloak: 0x7a1834, metal: 0xe0b440, skirt: 0.35, sleeve: 0.5, armor: true, gear: 'saul' };

ENV.carmel = { fog: 0x4a3424, near: 5, far: 85, hemi: [0xffe4b8, 0x3a2a1c, 0.75], sun: [0xffeaae, 1.25], dir: [0.6, 0.7, 0.4],
  zen: [0.12, 0.16, 0.28], hor: [0.45, 0.38, 0.28], low: [0.65, 0.52, 0.36], sunC: [1.0, 0.92, 0.7], warm: 1.0, stars: 0, cloud: 0.4,
  exp: 0.95, dust: 0x6a5038, rim: 0xffd280 };
GRADE.carmel = { sh: [0.94, 0.97, 1.08], hi: [1.12, 1.02, 0.88], sat: 1.15, con: 1.12, vig: 0.35 };

ENV.carmel_storm = { fog: 0x1a222e, near: 2, far: 55, hemi: [0x2a3848, 0x101820, 0.4], sun: [0x88aacc, 0.3], dir: [0.2, 0.8, 0.3],
  zen: [0.03, 0.05, 0.09], hor: [0.08, 0.12, 0.18], low: [0.06, 0.09, 0.14], sunC: [0.2, 0.3, 0.45], warm: 0.0, stars: 0, cloud: 2.2,
  exp: 0.75, dust: 0x2a3a4a, rim: 0x4a6a8a };
GRADE.carmel_storm = { sh: [0.88, 0.95, 1.16], hi: [0.95, 1.0, 1.05], sat: 0.88, con: 1.22, vig: 0.48 };


function hgtCarmel(x, z) {
  // Mountain ridge plateau with natural elevation
  const ridge = Math.cos(x * 0.07) * 0.6 + Math.sin(z * 0.06) * 0.5;
  const edgeDrop = (x > 20 || x < -20) ? (Math.abs(x) - 20) * 0.4 : 0;
  return ridge - edgeDrop;
}

function buildCarmel() {
  CARMEL = { t: 0, altarStones: [], trenchMesh: null, waterFilled: false, fireDone: false, rain: null, fireBeam: null, storm: false, ahabChariot: null };
  const geo = new THREE.PlaneGeometry(64, 76, 28, 32);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), pz = -pos.getY(i);
    pos.setZ(i, hgtCarmel(px, pz));
  }
  geo.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.92, flatShading: true });
  const terrain = new THREE.Mesh(geo, groundMat);
  terrain.rotation.x = -Math.PI / 2; terrain.receiveShadow = true; W.add(terrain);

  // The 12 Altar Stones of Israel
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8a7a68, roughness: 0.9 });
  const altarGroup = new THREE.Group();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = 1.6 + (i % 2) * 0.15;
    const sx = Math.cos(a) * r, sz = Math.sin(a) * r;
    const sm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38 + Math.random() * 0.1, 0), stoneMat);
    sm.position.set(sx, hgtCarmel(sx, sz) + 0.35, sz);
    sm.rotation.set(Math.random(), Math.random(), Math.random());
    sm.castShadow = true; altarGroup.add(sm); CARMEL.altarStones.push(sm);
  }
  // Wood logs on the altar
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a2e18, roughness: 0.85 });
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.8, 6), woodMat);
    log.position.set(0, hgtCarmel(0, 0) + 0.65 + i * 0.12, 0);
    log.rotation.set(0.1, (i * Math.PI) / 4, Math.PI / 2);
    log.castShadow = true; altarGroup.add(log);
  }
  // The Bull Sacrifice on top
  const bull = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.45, 1.3), new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.8 }));
  bull.position.set(0, hgtCarmel(0, 0) + 1.1, 0); bull.castShadow = true; altarGroup.add(bull);
  W.add(altarGroup);
  CARMEL.altar = altarGroup;

  // Circular Trench encircling the altar
  const trenchGeo = new THREE.RingGeometry(2.6, 3.8, 28);
  const trenchWaterMat = new THREE.MeshStandardMaterial({ color: 0x2a4455, roughness: 0.2, metalness: 0.4, transparent: true, opacity: 0.35 });
  const trenchMesh = new THREE.Mesh(trenchGeo, trenchWaterMat);
  trenchMesh.rotation.x = -Math.PI / 2; trenchMesh.position.set(0, hgtCarmel(0, 0) + 0.08, 0);
  trenchMesh.visible = false; W.add(trenchMesh);
  CARMEL.trenchMesh = trenchMesh;

  // 4 Water Barrels around the altar perimeter
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const bx = Math.cos(a) * 5.2, bz = Math.sin(a) * 5.2;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.85, 8), new THREE.MeshStandardMaterial({ color: 0x5a3e28, roughness: 0.7 }));
    barrel.position.set(bx, hgtCarmel(bx, bz) + 0.42, bz); barrel.castShadow = true; W.add(barrel);
    COL.push({ x: bx, z: bz, r: 0.45 });
  }

  // Dried olive trees and rocks across the ridge
  for (let i = 0; i < 8; i++) {
    const a = Math.random() * Math.PI * 2, r = 9 + Math.random() * 12;
    const tx = Math.cos(a) * r, tz = Math.sin(a) * r;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 2.6, 5), woodMat);
    trunk.position.set(tx, hgtCarmel(tx, tz) + 1.3, tz); trunk.castShadow = true; W.add(trunk);
    const foliage = new THREE.Mesh(new THREE.SphereGeometry(1.2, 5, 4), new THREE.MeshStandardMaterial({ color: 0x4a4a2c, roughness: 0.9 }));
    foliage.position.set(tx, hgtCarmel(tx, tz) + 2.8, tz); foliage.castShadow = true; W.add(foliage);
    COL.push({ x: tx, z: tz, r: 0.6 });
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // THE 450 PROPHETS OF BAAL & AHAB'S COHORT (1 Kings 18:19–20) — GoT Overhaul
  // 360 idolatrous priests and soldiers encircle the altar mountain ridge
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  {
    const cHelm = new THREE.CylinderGeometry(0.09, 0.13, 0.2, 6).translate(0, 1.82, 0);
    const cBody = new THREE.CylinderGeometry(0.18, 0.15, 0.74, 6).translate(0, 1.25, 0);
    const cStaff = new THREE.CylinderGeometry(0.02, 0.02, 2.8, 4).rotateZ(0.12).translate(0.24, 1.7, 0);
    const cGeo = mergeGeometries([cHelm.toNonIndexed(), cBody.toNonIndexed(), cStaff.toNonIndexed()]);
    const cMat = new THREE.MeshStandardMaterial({ color: 0x4a1824, roughness: 0.8, metalness: 0.4 });
    const COUNT = LOWQ ? 120 : 360;
    const cInst = new THREE.InstancedMesh(cGeo, cMat, COUNT);
    cInst.castShadow = false; cInst.frustumCulled = false;
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3();
    let idx = 0;
    for (let i = 0; i < COUNT; i++) {
      const angle = (i / COUNT) * Math.PI * 2;
      const r = 26 + (i % 2) * 3 + rng() * 2;
      const x = Math.cos(angle) * r, z = Math.sin(angle) * (r * 1.1);
      qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle + Math.PI); // facing inward to altar
      sc.setScalar(0.9 + rng() * 0.22);
      m4.compose(new THREE.Vector3(x, hgt(x, z) - 0.05, z), qt, sc);
      cInst.setMatrixAt(idx++, m4);
    }
    cInst.count = idx; cInst.instanceMatrix.needsUpdate = true; W.add(cInst);
  }

  setEnv('carmel');
}

function updateCarmel(dt) {
  if (!CARMEL) return; CARMEL.t += dt;
  if (CARMEL.rain && CARMEL.rain.visible) updatePrecip(CARMEL.rain, dt);
  if (CARMEL.fireBeam && CARMEL.fireBeam.visible) {
    CARMEL.fireBeam.material.opacity = Math.max(0, CARMEL.fireBeam.material.opacity - dt * 0.8);
    if (CARMEL.fireBeam.material.opacity <= 0) CARMEL.fireBeam.visible = false;
  }
}


// Intro cinematic camera shots
const INTRO10_SHOTS = {
  challenge(s) {
    camAt(0, 5, 14, 0, 1.8, 0);
    SFX.horn();
    G.storyTick = (dt) => { G.cine.pos.y -= dt * 0.15; };
  },
  cry_baal(s) {
    camAt(-8, 3.5, 4, -2, 1.2, -3);
    SFX.shout(); SFX.clang();
    G.storyTick = (dt) => { G.cine.pos.x += dt * 0.4; };
  },
  twelve_stones(s) {
    camAt(3, 3, 6, 0, 1.2, 0);
    SFX.angel();
    G.storyTick = (dt) => { G.cine.pos.z -= dt * 0.3; };
  }
};

// Spirit Ability: Fire of Heaven
function spiritElijahFire() {
  LOG('spirit', { hero: 'elijah' });
  shake(1.5); hitstop(0.08); G.slow = 0.3; G.slowT = 0.6;
  SFX.spirit(); SFX.burn(); SFX.shofar();
  dmgText(P.headPos(new THREE.Vector3()), 'FIRE FROM HEAVEN', 'crit');
  hurtFlash();

  // Celestial Fire Beam descending from the clouds
  if (CARMEL) {
    if (!CARMEL.fireBeam) {
      const bGeo = new THREE.CylinderGeometry(1.2, 2.5, 45, 16, 1, true);
      const bMat = new THREE.MeshBasicMaterial({ color: 0xffe28a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      CARMEL.fireBeam = new THREE.Mesh(bGeo, bMat);
      W.add(CARMEL.fireBeam);
    }
    CARMEL.fireBeam.position.set(0, 20, 0);
    CARMEL.fireBeam.material.opacity = 0.95;
    CARMEL.fireBeam.visible = true;
  }

  flashAt(new THREE.Vector3(0, 2, 0), 22, 1.2, 0xffffff);
  FX.sring.visible = true; FX.sringT = 0; FX.sring.position.set(0, 0.2, 0);

  // Steam & smoke puffs
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    puff(new THREE.Vector3(Math.cos(a) * 3, 1, Math.sin(a) * 3), 2.2, 1.6, new THREE.Vector3(Math.cos(a) * 5, 2.5, Math.sin(a) * 5));
  }

  // Heavy AoE incinerating damage to all enemies
  const R = 18; const st = STATS();
  for (const e of G.enemies) {
    if (!e.alive || !e.obj.visible) continue;
    const d = Math.hypot(e.pos.x, e.pos.z);
    if (d > R) continue;
    const dir = new THREE.Vector3(e.pos.x, 0, e.pos.z).normalize();
    hurtEnemy(e, st.wave * 1.5 * (1 - d / R * 0.4), dir, 'spirit', true);
    e.vel.addScaledVector(dir, 14 * (1 - d / R * 0.5));
    if (e.alive) { e.state = 'hit'; e.st = 0; e.stun = 3.5; e.play('Hit_Chest', { loop: false, restart: true, ts: 0.6 }); }
  }
}

async function flow10() {
  G.t0 = now(); G.phase = 'cine'; G.stage = 'carmel'; G.seq = 0; document.body.classList.add('cine');
  P.state = 'cine'; P.cineAnim = 'Idle_Loop'; MOSES.obj.visible = false;
  await playShots(STORY_L10.intro, INTRO10_SHOTS);
  cineClear();

  P.obj.visible = true; P.state = 'idle'; P.cineAnim = null; P.pos.set(0, 0, 7); ground(P); P.yaw = Math.PI;
  MOSES.obj.visible = true; MOSES.yaw = 1.25; MOSES.pos.set(-3.5, 0, 9); ground(MOSES);
  G.cine = { pos: new THREE.Vector3(MOSES.pos.x + 2.9, MOSES.pos.y + 1.55, MOSES.pos.z + 0.7), look: MOSES.pos.clone().setY(MOSES.pos.y + 1.45).add(new THREE.Vector3(0, 0, -1.35)), snap: true };
  MOSES.play('Idle_Talking_Loop');
  await card(STORY_L10.counsel);
  MOSES.play('Idle_Loop'); MOSES.yaw = Math.PI * 0.92; G.cine = null; document.body.classList.remove('cine');

  await carmelDefendAltarSeq();
}

async function carmelDefendAltarSeq() { covenantOnSegmentStart();
  G.resumeWave = 1; G.stage = 'defend'; G.phase = 'play';
  seqBanner(1); $('wave').textContent = seqTag() + 'DEFEND THE TWELVE STONES'; await sleep(400);
  toast('The false prophets charge the holy altar! Hold the circle of stones!', 4200);

  // Wave 1: Militant prophets of Baal
  const wave1 = [['phil', -8, -12], ['phil', 8, -12], ['archer', 0, -16], ['captain', -12, -8], ['captain', 12, -8]];
  for (const [k, x, z] of wave1) spawnEnemy(k, x, z, 0.25);

  while (hostStillFighting() && !playerDown()) {
    await sleep(350);
  }
  if (playerDown()) return;
  await carmelWaterTrenchSeq();
}

async function carmelWaterTrenchSeq() { covenantOnSegmentStart();
  G.resumeWave = 2; G.stage = 'trench'; G.phase = 'play';
  seqBanner(2); $('wave').textContent = seqTag() + 'DRENCH THE SACRIFICE WITH WATER'; await sleep(400);
  toast('“Fill four barrels with water, and pour it on the burnt sacrifice…”', 4000);
  SFX.splash ? SFX.splash() : SFX.clang();

  if (CARMEL && CARMEL.trenchMesh) {
    CARMEL.trenchMesh.visible = true;
    CARMEL.waterFilled = true;
  }
  // Fill spirit to 100% so player can call down fire!
  G.spirit = 100;
  toast('The altar and trench are filled with water! <b>ACTIVATE SPIRIT</b> TO CALL DOWN FIRE!', 4500);

  // Desperate charge of Baal guard
  const wave2 = [['shield', -6, -14], ['shield', 6, -14], ['captain', 0, -18], ['archer', -10, -16], ['archer', 10, -16]];
  for (const [k, x, z] of wave2) spawnEnemy(k, x, z, 0.2);

  // Exit when Spirit is spent (spirit drops below the 100 just granted; passive
  // regen means it may never read exactly 0 at a poll) or the guard is defeated.
  while (hostStillFighting() && G.spirit >= 100 && !playerDown()) {
    await sleep(350);
  }
  if (playerDown()) return;
  await carmelFireFromHeavenSeq();
}

async function carmelFireFromHeavenSeq() { if (playerDown()) return;
  CARMEL.fireDone = true;
  G.phase = 'cine'; document.body.classList.add('cine');
  camAt(0, 4.5, 12, 0, 1.5, 0);

  toast('“THE LORD, HE IS THE GOD! THE LORD, HE IS THE GOD!”', 4500);
  spiritElijahFire();
  await sleep(1800);

  // Clear dead enemies
  for (const e of G.enemies) { e.alive = false; e.state = 'dead'; }
  clearDead();
  await sleep(1500);

  cineClear(); document.body.classList.remove('cine');
  await carmelChariotSprintSeq();
}

async function carmelChariotSprintSeq() {
  G.stage = 'storm'; G.phase = 'play';
  seqBanner(4); $('wave').textContent = seqTag() + 'OUTRUN AHAB’S CHARIOT IN THE TEMPEST'; await sleep(400);

  // Storm arrives!
  setEnv('carmel_storm');
  if (CARMEL) {
    if (!CARMEL.rain) { CARMEL.rain = buildPrecip('rain'); W.add(CARMEL.rain); }
    CARMEL.rain.visible = true;
  }
  SFX.wind ? SFX.wind() : SFX.rumble();
  toast('The skies blacken with clouds! Gird up your loins and run before Ahab’s chariot!', 4500);

  // Spawn Ahab royal chariot
  const chariot = new Chariot();
  chariot.obj.position.set(-4, hgtCarmel(-4, 18), 18);
  chariot.obj.rotation.y = Math.PI;
  CARMEL.ahabChariot = chariot;

  // Sprint objective: progress is Elijah's furthest northward ground,
  // not elapsed time. Standing still lets Ahab's chariot catch up and
  // resets the run; only actually outrunning it to the far ground wins.
  const startZ = Math.max(P.pos.z, 6), TARGET_Z = Math.max(ARENA.z0 + 4, startZ - 34); if (P.pos.z < startZ) { P.pos.z = startZ; ground(P); } // §71 pre-positioning north cannot skip/shrink sprint
  let furthestZ = startZ;
  while (furthestZ > TARGET_Z && !playerDown()) {
    await sleep(350);
    furthestZ = Math.min(furthestZ, P.pos.z);
    if (CARMEL.ahabChariot) {
      CARMEL.ahabChariot.obj.position.z -= 2.2;
      if (furthestZ > TARGET_Z && CARMEL.ahabChariot.obj.position.z <= P.pos.z + 0.5) {
        furthestZ = startZ;
        P.pos.z = startZ; ground(P); // §63 caught means reset: progress alone would restore next poll
        CARMEL.ahabChariot.obj.position.z = P.pos.z + 10;
        toast('Ahab’s chariot catches you! Gird up your loins and run north before it!', 3600);
      }
    }
  }
  if (playerDown()) return;

  if (CARMEL.ahabChariot) {
    CARMEL.ahabChariot.remove();
    CARMEL.ahabChariot = null;
  }
  if (CARMEL.rain) CARMEL.rain.visible = false;

  SFX.win();
  /* §82 guarded winGame owns completion/unlock */
  await card(STORY_L10.end);
  winGame();
}



// ====================================================================================================
// Level 12: Jonah in the Belly of the Great Fish — Jonah 1 & 2
// ====================================================================================================
LOOKS.jonah = { hairStyle: 'SimpleParted', beardS: 1.1, age: 0, skin: 0xa87250, tunic: 0x3d4a46, trim: 0x223630, hair: 0x18120c, beardC: 0x140e0a, shoe: 0x2a1a10, skirt: 0.45, sleeve: 0.25, neck: 1.62, gear: 'benaiah' };
LOOKS.gullet_fish = { hairStyle: 'Buzzed', beardS: 0.6, skin: 0x2d5564, tunic: 0x1a3848, trim: 0x48e2b0, hair: 0x0a141c, metal: 0x3ac4a0, skirt: 0.35, sleeve: 0.1, gear: 'phil' };

ENV.belly = { fog: 0x140612, near: 3, far: 50, hemi: [0x501838, 0x082020, 0.45], sun: [0x22d4a0, 0.5], dir: [0, 0.8, -0.3],
  zen: [0.03, 0.08, 0.08], hor: [0.14, 0.04, 0.12], low: [0.18, 0.02, 0.14], sunC: [0.1, 0.6, 0.4], warm: 0.0, stars: 0, cloud: 0.1,
  exp: 0.85, dust: 0x1a4a40, rim: 0x30e8a0 };
GRADE.belly = { sh: [0.86, 0.92, 1.18], hi: [0.92, 1.15, 0.95], sat: 1.25, con: 1.2, vig: 0.5 };


function hgtBelly(x, z) {
  // Flat-bottomed intestine with curved walls on left and right, and gentle downward descent
  const wallCurvature = (x * x) * 0.07;
  const digestiveSlush = Math.sin(x * 1.5) * 0.06 + Math.cos(z * 0.5) * 0.08;
  const descent = -z * 0.03;
  return wallCurvature + digestiveSlush + descent;
}

function buildBelly() {
  BELLY = { t: 0, ribArches: [], bileLights: [], reachedSanctuary: false, sanctuaryGlow: null };

  // Fleshy Intestinal Tunnel Floor
  const geo = new THREE.PlaneGeometry(24, 90, 24, 60);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), pz = -pos.getY(i);
    pos.setZ(i, hgtBelly(px, pz));
  }
  geo.computeVertexNormals();
  const fleshMat = new THREE.MeshStandardMaterial({ color: 0x421228, roughness: 0.65, metalness: 0.15, flatShading: true });
  const floorMesh = new THREE.Mesh(geo, fleshMat);
  floorMesh.rotation.x = -Math.PI / 2; floorMesh.receiveShadow = true; W.add(floorMesh);

  // Rib-like Cartilage Arches spanning across the intestinal tract
  const ribMat = new THREE.MeshStandardMaterial({ color: 0xd8caa8, roughness: 0.7, metalness: 0.05 });
  for (let z = -40; z <= 30; z += 5) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(6.5, 0.35, 6, 18, Math.PI), ribMat);
    arch.position.set(0, hgtBelly(0, z) + 0.1, z);
    arch.rotation.z = Math.PI;
    arch.castShadow = true; W.add(arch);
    BELLY.ribArches.push(arch);
  }

  // Bioluminescent Vein / Acid Nodes along the tract
  for (let z = -38; z <= 28; z += 9) {
    for (const side of [-1, 1]) {
      const bx = side * 6.2;
      const bLight = new THREE.PointLight(0x22e0a0, 16, 14, 1.6);
      bLight.position.set(bx, hgtBelly(bx, z) + 1.8, z);
      W.add(bLight); BELLY.bileLights.push(bLight);

      // Glowing nodule sprite
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x22ffaa, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending }));
      spr.scale.set(0.9, 1.2, 1); spr.position.copy(bLight.position); W.add(spr);
    }
  }

  // Seaweed clusters hanging from ceiling and on the floor ("weeds wrapped about my head")
  const weedMat = new THREE.MeshStandardMaterial({ color: 0x143e26, roughness: 0.8 });
  for (let i = 0; i < 22; i++) {
    const wx = (Math.random() - 0.5) * 11, wz = -40 + Math.random() * 65;
    const weed = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.1, 1.8 + Math.random() * 1.5, 5), weedMat);
    weed.position.set(wx, hgtBelly(wx, wz) + 0.8, wz);
    weed.rotation.set((Math.random() - 0.5) * 0.4, Math.random() * Math.PI, (Math.random() - 0.5) * 0.4);
    weed.castShadow = true; W.add(weed);
    if (Math.abs(wx) > 2) COL.push({ x: wx, z: wz, r: 0.35 });
  }

  // Lower Intestine Sanctuary Chamber (at z >= 26) — Divine golden light
  const sanctLight = new THREE.PointLight(0xffea90, 30, 24, 1.4);
  sanctLight.position.set(0, hgtBelly(0, 30) + 3.5, 30); W.add(sanctLight);
  BELLY.sanctuaryGlow = sanctLight;

  // Divine light shaft at the end of the tract
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 3.2, 12, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.12, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  shaft.position.set(0, hgtBelly(0, 30) + 6, 30); W.add(shaft);

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // DEEP-SEA BIOMECHANICS & STOMACH ACID FLUID (Jonah 2:1–10) — GoT Overhaul
  // 36 pulsating cartilaginous spine spurs and floating digestive spore particles
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  {
    const spurGeo = new THREE.ConeGeometry(0.3, 2.2, 5).rotateX(Math.PI / 2);
    const spurMat = new THREE.MeshStandardMaterial({ color: 0x8a5468, roughness: 0.5, metalness: 0.3 });
    const SPURS = 36;
    const spurInst = new THREE.InstancedMesh(spurGeo, spurMat, SPURS);
    spurInst.frustumCulled = false;
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3();
    let idx = 0;
    for (let z = -38; z <= 28; z += 3.8) {
      for (const side of [-1, 1]) {
        if (idx >= SPURS) break;
        const sx = side * 8.5;
        qt.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -side * 0.6);
        sc.setScalar(0.85 + rng() * 0.3);
        m4.compose(new THREE.Vector3(sx, hgt(sx, z) + 1.2, z), qt, sc);
        spurInst.setMatrixAt(idx++, m4);
      }
    }
    spurInst.count = idx; spurInst.instanceMatrix.needsUpdate = true; W.add(spurInst);

    const PN = LOWQ ? 150 : 400;
    const pp = new Float32Array(PN * 3);
    for (let i = 0; i < PN; i++) {
      pp.set([(rng() - 0.5) * 16, rng() * 6 + 0.5, -42 + rng() * 70], i * 3);
    }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    const pMat = new THREE.PointsMaterial({ size: 0.28, color: 0x33ffaa, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending });
    const acidMotes = new THREE.Points(pg, pMat); acidMotes.frustumCulled = false; W.add(acidMotes);
    BELLY.acidMotes = acidMotes;
  }

  setEnv('belly');
}

function updateBelly(dt) {
  if (!BELLY) return; BELLY.t += dt; const t = BELLY.t;
  // Pulsing organic vein lights
  for (let i = 0; i < BELLY.bileLights.length; i++) {
    BELLY.bileLights[i].intensity = 16 + Math.sin(t * 3.5 + i * 1.2) * 5;
  }
  // Subtle rhythmic breathing heave of rib arches
  for (let i = 0; i < BELLY.ribArches.length; i++) {
    const s = 1.0 + Math.sin(t * 1.8 + i * 0.4) * 0.035;
    BELLY.ribArches[i].scale.set(s, s, 1);
  }
}


// Intro cinematic camera shots
const INTRO12_SHOTS = {
  swallowed(s) {
    camAt(0, 3.5, -42, 0, 1.2, -32);
    SFX.rumble();
    G.storyTick = (dt) => { G.cine.pos.z += dt * 0.5; };
  },
  depths(s) {
    camAt(-4, 2.5, -25, 0, 1.0, -18);
    SFX.shofar();
    G.storyTick = (dt) => { G.cine.pos.x += dt * 0.3; };
  },
  fishes_stalk(s) {
    camAt(3, 2.2, -8, 0, 0.9, 0);
    SFX.roar(); shake(0.2);
    G.storyTick = (dt) => { G.cine.pos.z += dt * 0.4; };
  }
};

// Spirit Ability: Cry from the Deep (divine deliverance wave)
function spiritJonahPrayer() {
  LOG('spirit', { hero: 'jonah' });
  shake(0.9); hitstop(0.06); G.slow = 0.4; G.slowT = 0.5;
  SFX.spirit(); SFX.angel();
  dmgText(P.headPos(new THREE.Vector3()), 'OUT OF THE BELLY OF HELL', 'crit');
  flashAt(P.pos.clone().setY(P.pos.y + 1.2), 12, 0.8, 0x44ffaa);
  FX.sring.visible = true; FX.sringT = 0; FX.sring.position.set(P.pos.x, P.pos.y + 0.08, P.pos.z);

  // Repel and incinerate all swarming carnivorous fish
  const R = 14; const st = STATS();
  for (const e of G.enemies) {
    if (!e.alive || !e.obj.visible) continue;
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > R) continue;
    const dir = new THREE.Vector3(dx, 0, dz).normalize();
    hurtEnemy(e, st.wave * 1.4 * (1 - d / R * 0.35), dir, 'spirit', true);
    e.vel.addScaledVector(dir, 16 * (1 - d / R * 0.4));
    if (e.alive) { e.state = 'hit'; e.st = 0; e.stun = 3.0; e.play('Hit_Chest', { loop: false, restart: true, ts: 0.6 }); }
  }

  // Heal player 35%
  P.hp = Math.min(st.maxHp, P.hp + st.maxHp * 0.35);
  dmgText(P.pos.clone().setY(P.pos.y + 0.5), '+HEAL', 'heal');
}

async function flow12() {
  G.t0 = now(); G.phase = 'cine'; G.stage = 'belly'; G.seq = 0; document.body.classList.add('cine');
  P.state = 'cine'; P.cineAnim = 'Idle_Loop'; MOSES.obj.visible = false;
  await playShots(STORY_L12.intro, INTRO12_SHOTS);
  cineClear();

  P.obj.visible = true; P.state = 'idle'; P.cineAnim = null; P.pos.set(0, 0, -38); ground(P); P.yaw = 0;
  MOSES.obj.visible = true; MOSES.yaw = 0; MOSES.pos.set(-2.5, 0, -35); ground(MOSES);
  G.cine = { pos: new THREE.Vector3(MOSES.pos.x + 2.5, MOSES.pos.y + 1.45, MOSES.pos.z + 0.5), look: MOSES.pos.clone().setY(MOSES.pos.y + 1.35).add(new THREE.Vector3(0, 0, 1.2)), snap: true };
  MOSES.play('Idle_Talking_Loop');
  await card(STORY_L12.counsel);
  MOSES.play('Idle_Loop'); MOSES.yaw = 0; G.cine = null; document.body.classList.remove('cine');

  await jonahGulletRunSeq();
}

async function jonahGulletRunSeq() {
  G.resumeWave = 1; G.stage = 'gullet'; G.phase = 'play';
  seqBanner(1); $('wave').textContent = seqTag() + 'ESCAPE THE CARNIVOROUS FISHES'; await sleep(400);
  toast('The swallowed fishes swarm to devour you! Slash them and flee down the tract!', 4200);

  // Spawn initial swarming carnivorous fishes in the upper tract
  const swarm1 = [
    ['phil', -3, -32], ['phil', 3, -32], ['captain', 0, -28],
    ['archer', -4, -22], ['archer', 4, -22], ['phil', 0, -18]
  ];
  for (const [k, x, z] of swarm1) {
    const e = spawnEnemy(k, x, z, 0.2);
    e.radius = 0.5;
  }

  // Progression check: player must advance south down the tract past z = -10
  while (P.pos.z < -10 && !playerDown()) {
    await sleep(350);
  }
  if (playerDown()) return;
  await jonahMidTractAmbushSeq();
}

async function jonahMidTractAmbushSeq() {
  G.resumeWave = 2; G.stage = 'ambush'; G.phase = 'play';
  seqBanner(2); $('wave').textContent = seqTag() + 'THE DEEP TRACT AMBUSH'; await sleep(400);
  toast('More predatory beasts emerge from the digestive fluid! Keep pushing southward!', 4200);

  // Spawn second heavier swarm blocking the mid-tract
  const swarm2 = [
    ['shield', -3, 2], ['shield', 3, 2], ['captain', 0, 6],
    ['phil', -4, 12], ['phil', 4, 12], ['captain', 0, 18]
  ];
  for (const [k, x, z] of swarm2) {
    const e = spawnEnemy(k, x, z, 0.2);
    e.radius = 0.55;
  }

  // Player advances toward the sanctuary chamber at z >= 26
  while (P.pos.z < 26 && !playerDown()) {
    await sleep(350);
  }
  if (playerDown()) return;
  await jonahSanctuarySeq();
}

async function jonahSanctuarySeq() { if (playerDown()) return;
  if (BELLY) BELLY.reachedSanctuary = true;
  G.stage = 'sanctuary'; G.phase = 'cine'; document.body.classList.add('cine');
  P.state = 'cine'; P.cineAnim = 'Idle_Loop';

  // The carnivorous fishes are halted / unable to enter the sanctuary
  for (const e of G.enemies) {
    if (e.alive) {
      e.stun = 999; e.state = 'hit'; e.st = 0;
      e.vel.set(0, 0, -10); // Drive them back northward up the tract
    }
  }

  // Camera focuses on Jonah in the peaceful sanctuary chamber
  camAt(0, 3.2, 24, 0, 1.2, 30);
  SFX.angel();
  toast('You have reached the lower sanctuary! The carnivorous fishes cannot follow!', 4500);
  await sleep(2500);

  // Jonah kneels in prayer
  P.play('Jump_Start', { ts: 0.5 }); // Kneeling prayer pose
  toast('“I will sacrifice unto thee with the voice of thanksgiving… Salvation is of the LORD!”', 5000);
  flashAt(new THREE.Vector3(0, hgtBelly(0, 30) + 1.5, 30), 20, 2.0, 0xfff0a0);
  shake(0.8);
  await sleep(3200);

  // The great fish rumbles and vomits Jonah out upon the dry shore
  SFX.rumble(); SFX.shout();
  shake(1.8); hurtFlash();
  toast('THE LORD SPAKE UNTO THE FISH, AND IT VOMITED JONAH UPON THE DRY LAND!', 4500);
  await sleep(3000);

  cineClear(); document.body.classList.remove('cine');
  for (const e of G.enemies) { e.alive = false; e.state = 'dead'; }
  clearDead();

  SFX.win();
  /* §82 guarded winGame owns completion/unlock */
  await card(STORY_L12.end);
  winGame();
}



// ====================================================================================================
// Level 11: King Hezekiah & Isaiah — 2 Kings 18 & 19
// ====================================================================================================
LOOKS.hezekiah = { hairStyle: 'Long', beardS: 1.35, skin: 0xa8724e, tunic: 0x1f3468, trim: 0xe5c148, hair: 0x15100c, cloak: 0x7a1828, metal: 0xe0b440, shoe: 0x3a2214, skirt: 0.42, sleeve: 0.45, armor: true, greaves: true, gear: 'saul' };
LOOKS.assyrian = { hairStyle: 'Buzzed', beardS: 1.15, skin: 0x9c6844, tunic: 0x3a2818, trim: 0xb08a40, hair: 0x120c08, metal: 0x6e7480, skirt: 0.45, sleeve: 0.35, armor: true, greaves: true, cap: 0x4a4f58, gear: 'captain' };
LOOKS.rabshakeh = { hairStyle: 'Buzzed', beardS: 1.45, skin: 0x94603e, tunic: 0x4a1824, trim: 0xe2ba48, hair: 0x100a06, cloak: 0x5c101c, metal: 0x929aa8, skirt: 0.4, sleeve: 0.4, armor: true, greaves: true, gear: 'captain' };

ENV.jerusalem = { fog: 0x5a4430, near: 6, far: 95, hemi: [0xffeaae, 0x4a3220, 0.8], sun: [0xffe49a, 1.35], dir: [0.5, 0.8, 0.35],
  zen: [0.14, 0.18, 0.32], hor: [0.52, 0.42, 0.30], low: [0.72, 0.58, 0.38], sunC: [1.0, 0.94, 0.72], warm: 1.0, stars: 0, cloud: 0.35,
  exp: 0.98, dust: 0x7a5a3c, rim: 0xffd280 };
GRADE.jerusalem = { sh: [0.95, 0.98, 1.06], hi: [1.14, 1.02, 0.86], sat: 1.18, con: 1.14, vig: 0.34 };


function hgtJerusalem(x, z) {
  // Elevated city ramparts and battlements
  const rampart = (z > 14) ? 2.5 : (z < -18) ? -1.2 : 0;
  return rampart + Math.sin(x * 0.1) * 0.15;
}

function buildJerusalem() {
  HEZEKIAH = { t: 0, midnight: false, angelDescended: false, siegeTowers: [], campFires: [] };

  // City Ground & Fortress Stone Paving
  const geo = new THREE.PlaneGeometry(60, 68, 20, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), pz = -pos.getY(i);
    pos.setZ(i, hgtJerusalem(px, pz));
  }
  geo.computeVertexNormals();
  const paveMat = new THREE.MeshStandardMaterial({ color: 0x8a7a62, roughness: 0.88, flatShading: true });
  const floor = new THREE.Mesh(geo, paveMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; W.add(floor);

  // Jerusalem Defensive Stone Wall & Towers (along z = 14 to 18)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x9a8870, roughness: 0.82 });
  const mainWall = new THREE.Mesh(new THREE.BoxGeometry(46, 5.5, 3.2), wallMat);
  mainWall.position.set(0, 2.75, 16); mainWall.castShadow = true; mainWall.receiveShadow = true; W.add(mainWall);
  for (let x = -22; x <= 22; x += 1.7) COL.push({ x, z: 16, r: 1.7, top: 5.5 }); // §71 wall solid along full length

  // Crenellations on the wall
  for (let x = -20; x <= 20; x += 3.5) {
    const cren = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 3.4), wallMat);
    cren.position.set(x, 6.1, 16); cren.castShadow = true; W.add(cren);
  }

  // The Conduit of the Upper Pool (aqueduct channel running alongside)
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x306078, roughness: 0.18, metalness: 0.35, transparent: true, opacity: 0.65 });
  const conduitWater = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.4, 28), waterMat);
  conduitWater.position.set(-16, 0.1, -2); W.add(conduitWater);
  const conduitEdge = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 28), wallMat);
  conduitEdge.position.set(-13.8, 0.3, -2); conduitEdge.castShadow = true; W.add(conduitEdge);
  for (let z = -15; z <= 11; z += 1.4) COL.push({ x: -13.8, z, r: 1.0, top: 0.8 }); // §71 conduit edge solid

  // Two Great Siege Towers on the Assyrian front (z = -24)
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3a2614, roughness: 0.9 });
  for (const sx of [-11, 11]) {
    const tower = new THREE.Group();
    tower.position.set(sx, 0, -25);
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.5, 9.5, 4.5), woodMat);
    body.position.y = 4.75; body.castShadow = true; tower.add(body);
    W.add(tower);
    HEZEKIAH.siegeTowers.push(tower);
    COL.push({ x: sx, z: -25, r: 2.5 });
  }

  // Assyrian Siege Campfires in the distance
  for (let i = 0; i < 6; i++) {
    const cx = -18 + i * 7.2, cz = -27 + (i % 2) * 2;
    cineFire(cx, hgtJerusalem(cx, cz) + 0.3, cz, 1.5);
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // THE ASSYRIAN HOST OF SENNACHERIB (2 Kings 19:35) — GoT Massive Siege Army
  // 400 Assyrian spearmen and archers deployed before the siege towers
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  {
    const aHelm = new THREE.CylinderGeometry(0.1, 0.12, 0.22, 7).translate(0, 1.84, 0);
    const aBody = new THREE.CylinderGeometry(0.18, 0.15, 0.74, 7).translate(0, 1.25, 0);
    const aSpear = new THREE.CylinderGeometry(0.02, 0.02, 3.4, 4).rotateZ(0.12).translate(0.24, 1.85, 0);
    const aShield = new THREE.BoxGeometry(0.08, 0.75, 0.44).translate(-0.25, 1.3, 0.12);
    const aGeo = mergeGeometries([aHelm.toNonIndexed(), aBody.toNonIndexed(), aSpear.toNonIndexed(), aShield.toNonIndexed()]);
    const aMat = new THREE.MeshStandardMaterial({ color: 0x36241a, roughness: 0.7, metalness: 0.5 });
    const COUNT = LOWQ ? 130 : 400;
    const aInst = new THREE.InstancedMesh(aGeo, aMat, COUNT);
    aInst.castShadow = false; aInst.frustumCulled = false;
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3();
    let idx = 0;
    // 3 dense ranks stretching across the northern siege field (z = -30 to -48)
    for (let row = 0; row < 3; row++) {
      const z0 = -32 - row * 4.2;
      const rowCount = LOWQ ? 40 : 130;
      for (let i = 0; i < rowCount; i++) {
        if (idx >= COUNT) break;
        const t = (i / (rowCount - 1)) - 0.5;
        const x = t * 130, z = z0 + Math.abs(t) * 5 + rng() * 1.5;
        qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0); // facing south toward Jerusalem wall
        sc.setScalar(0.92 + rng() * 0.24);
        m4.compose(new THREE.Vector3(x, hgt(x, z) - 0.05, z), qt, sc);
        aInst.setMatrixAt(idx++, m4);
      }
    }
    aInst.count = idx; aInst.instanceMatrix.needsUpdate = true; W.add(aInst);
  }

  setEnv('jerusalem');
}

function updateJerusalem(dt) {
  if (!HEZEKIAH) return; HEZEKIAH.t += dt;
}


// Intro cinematic camera shots
const INTRO11_SHOTS = {
  siege_host(s) {
    camAt(0, 10, 24, 0, 3, -20);
    SFX.horn();
    G.storyTick = (dt) => { G.cine.pos.y -= dt * 0.3; };
  },
  rabshakeh_defy(s) {
    camAt(-12, 4.5, -12, -14, 1.8, -18);
    SFX.roar(); SFX.shout();
    G.storyTick = (dt) => { G.cine.pos.x += dt * 0.4; };
  },
  letter_spread(s) {
    camAt(2, 3.5, 14, 0, 2.2, 16);
    SFX.angel();
    G.storyTick = (dt) => { G.cine.pos.z -= dt * 0.3; };
  }
};

// Spirit Ability: Angelic Wrath of the LORD
function spiritHezekiahAngel() {
  LOG('spirit', { hero: 'hezekiah' });
  shake(1.6); hitstop(0.08); G.slow = 0.3; G.slowT = 0.6;
  SFX.angel(); SFX.shofar(); SFX.rumble();
  dmgText(P.headPos(new THREE.Vector3()), 'THE ZEAL OF THE LORD', 'crit');
  hurtFlash();

  flashAt(P.pos.clone().setY(P.pos.y + 2.5), 25, 1.2, 0xffffff);
  FX.sring.visible = true; FX.sringT = 0; FX.sring.position.set(P.pos.x, P.pos.y + 0.1, P.pos.z);

  // Heal all allies and player
  P.hp = Math.min(STATS().maxHp, P.hp + STATS().maxHp * 0.4);
  for (const a of ALLIES) {
    if (!a.down) { a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.5); a.rallyBuff = 10.0; }
  }

  // Heavenly judgment wave knocks back and smites all Assyrians
  const R = 20; const st = STATS();
  for (const e of targets()) { /* §78 Rabshakeh is G.boss, not an enemy-list entry: he was untouched */
    if (!e.alive || !e.obj.visible) continue;
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > R) continue;
    const dir = new THREE.Vector3(dx, 0, dz).normalize();
    hurtEnemy(e, st.wave * 1.6 * (1 - d / R * 0.3), dir, 'spirit', true);
    if (e.isBoss || e.growthBoss) { e.vel.addScaledVector(dir, 6 * (1 - d / R * 0.4)); continue; } /* boss-safe: smitten, not hard-stunned */
    e.vel.addScaledVector(dir, 16 * (1 - d / R * 0.4));
    if (e.alive) { e.state = 'hit'; e.st = 0; e.stun = 4.0; e.play('Hit_Chest', { loop: false, restart: true, ts: 0.6 }); }
  }
}

async function flow11() {
  G.t0 = now(); G.phase = 'cine'; G.stage = 'jerusalem'; G.seq = 0; document.body.classList.add('cine');
  P.state = 'cine'; P.cineAnim = 'Idle_Loop'; MOSES.obj.visible = false;
  await playShots(STORY_L11.intro, INTRO11_SHOTS);
  cineClear();

  P.obj.visible = true; P.state = 'idle'; P.cineAnim = null; P.pos.set(0, 0, 8); ground(P); P.yaw = Math.PI;
  MOSES.obj.visible = true; MOSES.yaw = 1.25; MOSES.pos.set(-3.5, 0, 11); ground(MOSES);
  G.cine = { pos: new THREE.Vector3(MOSES.pos.x + 2.9, MOSES.pos.y + 1.55, MOSES.pos.z + 0.7), look: MOSES.pos.clone().setY(MOSES.pos.y + 1.45).add(new THREE.Vector3(0, 0, -1.35)), snap: true };
  MOSES.play('Idle_Talking_Loop');
  await card(STORY_L11.counsel);
  MOSES.play('Idle_Loop'); MOSES.yaw = Math.PI * 0.92; G.cine = null; document.body.classList.remove('cine');

  await hezekiahConduitDefenseSeq();
}

async function hezekiahConduitDefenseSeq() { covenantOnSegmentStart();
  G.resumeWave = 1; G.stage = 'conduit'; G.phase = 'play';
  seqBanner(1); $('wave').textContent = seqTag() + 'DEFEND THE CONDUIT OF THE UPPER POOL'; await sleep(400);
  spawnAllies(3);
  toast('The Assyrian vanguard storms the conduit! Hold the breach with the royal guard!', 4200);

  // Wave 1: Vanguard of Assyrian soldiers and archers
  const wave1 = [
    ['phil', -8, -10], ['phil', 8, -10], ['archer', -12, -16], ['archer', 12, -16],
    ['captain', 0, -14], ['shield', -4, -12], ['shield', 4, -12]
  ];
  for (const [k, x, z] of wave1) spawnEnemy(k, x, z, 0.25);

  while (hostStillFighting() && !playerDown()) {
    await sleep(350);
  }
  if (playerDown()) return;
  await hezekiahSiegeTowerSeq();
}

async function hezekiahSiegeTowerSeq() {
  G.resumeWave = 2; G.stage = 'siege'; G.phase = 'play';
  seqBanner(2); $('wave').textContent = seqTag() + 'REPULSE RABSHAKEH & THE SIEGE TOWERS'; await sleep(400);
  toast('Rabshakeh orders the main assault against the battlements! Defend the city!', 4200);

  // Boss: Rabshakeh (Assyrian Commander)
  const rabshakeh = new Actor('captain', 1.35, 'rabshakeh');
  rabshakeh.isBoss = true; rabshakeh.radius = 0.85; rabshakeh.summoned = true;
  rabshakeh.pos.set(0, hgtJerusalem(0, -18), -18); rabshakeh.yaw = 0;
  rabshakeh.maxHp = rabshakeh.hp = 1500; rabshakeh.state = 'stalk'; rabshakeh.st = 0; rabshakeh.chargeCd = 3; rabshakeh.atkCd = 1.0;
  rabshakeh.play('Walk_Loop', { ts: 0.85 });
  bossMarker(rabshakeh, 1.0);
  G.boss = rabshakeh;
  $('boss-wrap').classList.remove('hidden'); $('bname').textContent = 'RABSHAKEH · ASSYRIAN COMMANDER';

  // Supporting elite Assyrian guard
  const wave2 = [
    ['shield', -7, -16], ['shield', 7, -16], ['archer', -14, -20], ['archer', 14, -20],
    ['captain', -10, -18], ['captain', 10, -18]
  ];
  for (const [k, x, z] of wave2) spawnEnemy(k, x, z, 0.2);

  while (rabshakeh.alive && !playerDown()) {
    await sleep(350);
  }
  if (playerDown()) return;
  $('boss-wrap').classList.add('hidden');
  await hezekiahAngelMidnightSeq();
}

async function hezekiahAngelMidnightSeq() { if (playerDown()) return;
  if (HEZEKIAH) HEZEKIAH.midnight = true;
  G.phase = 'cine'; G.stage = 'midnight'; document.body.classList.add('cine');
  P.state = 'cine'; P.cineAnim = 'Sword_Idle';

  // Midnight descent: sky turns deep blue/black
  camAt(0, 8, 22, 0, 2, -10);
  toast('MIDNIGHT AT JERUSALEM: THE ANGEL OF THE LORD GOES FORTH!', 4500);
  SFX.shofar();
  await sleep(1500);

  // The Angel descends from heaven
  const angel = cineActor('angel', 'angel', 0, -8, Math.PI, 'Sword_Idle', 2.4, 1.0);
  angel.mat.userData.u.uGlow.value = 1.5;
  SFX.angel();
  flashAt(new THREE.Vector3(0, 12, -8), 35, 1.5, 0xffffff);
  shake(2.0); hurtFlash();
  toast('“And the angel of the LORD went out, and smote in the camp of the Assyrians 185,000!”', 5000);
  await sleep(2500);

  // All remaining Assyrian host slain
  for (const e of G.enemies) {
    if (e.alive) {
      flashAt(e.pos.clone().setY(e.pos.y + 1), 3, 0.4, 0xffd700);
      e.alive = false; e.state = 'dead';
    }
  }
  clearDead();
  await sleep(2200);

  cineClear(); document.body.classList.remove('cine');
  SFX.win();
  /* §82 guarded winGame owns completion/unlock */
  await card(STORY_L11.end);
  winGame();
}



// ====================================================================================================
// ELAH WARRIOR — MULTIPLAYER ENGINE & REALM CONTROLLER
// ====================================================================================================

const REMOTE_PEERS = new Map(); // id -> { id, name, hero, actor, targetPos, targetYaw, targetAnim, hp, maxHp }
let mpSelectedMode = 'coop';
let mpSelectedHero = 'david';
let mpSelectedLevel = 1;

let _mpUiInitDone = false, _mpUiInitBusy = false;
async function initMultiplayerUI() {
  const btnMp = $('btn-mp');
  if (!FEATURES.multiplayer) { if (btnMp) btnMp.classList.add('hidden'); try { if (location.hash.startsWith('#coop=')) history.replaceState(null, '', location.pathname + location.search); } catch (e) {} return; }
  if (_mpUiInitDone || _mpUiInitBusy) return;
  _mpUiInitBusy = true;
  try {
    await loadNet();
  } catch (e) {
    // A failed net.js import must not strand multiplayer for the
    // session: show the button as a retry affordance (loadNet clears
    // its cached rejection, so the next attempt really retries).
    _mpUiInitBusy = false;
    LOG('net_load_failed', { message: String(e && e.message || e) });
    if (btnMp) {
      btnMp.classList.remove('hidden');
      btnMp.onclick = () => { toastText(tx('toast.reconnectingMp','Reconnecting multiplayer…'), 2000); initMultiplayerUI(); };
    }
    return;
  }
  _mpUiInitDone = true;
  _mpUiInitBusy = false;
  if (btnMp) btnMp.classList.remove('hidden'); // hidden in HTML until the gate opens (no flash)
  const mpModal = $('mp-modal');
  const mpClose = $('mp-btn-close');
  const cardCoop = $('card-mode-coop');
  const cardPvp = $('card-mode-pvp');
  const cardEndless = $('card-mode-endless');
  const btnCreate = $('mp-btn-create');
  const btnJoin = $('mp-btn-join');
  const btnRefresh = $('mp-btn-refresh');
  const btnLeave = $('mp-btn-leave');
  const btnReady = $('mp-btn-ready');
  const btnStart = $('mp-btn-start');
  const nameInput = $('mp-name-input');
  const codeInput = $('mp-code-input');
  const heroGrid = $('mp-hero-select');
  const levelSelect = $('mp-level-dropdown');

  if (nameInput) nameInput.value = NET.name || 'David';

  // Populate hero grid
  const MP_HEROES = [
    { key: 'jael', name: 'Jael', sub: 'Tent Peg · Milk of Sleep' },
    { key: 'david', name: 'David', sub: 'Staff · Sling' },
    { key: 'samson', name: 'Samson', sub: 'Jawbone · Might' },
    { key: 'benaiah', name: 'Benaiah', sub: 'Spear · Valor' },
    { key: 'joshua', name: 'Joshua', sub: 'Sword · Shofar' },
    { key: 'gideon', name: 'Gideon', sub: 'Sword · Torch' },
    { key: 'elijah', name: 'Elijah', sub: 'Staff · Fire' },
    { key: 'hezekiah', name: 'Hezekiah', sub: 'Royal Sword' },
    { key: 'jonah', name: 'Jonah', sub: 'Bone Blade' }
  ];

  if (heroGrid) {
    heroGrid.innerHTML = '';
    for (const h of MP_HEROES) {
      const card = document.createElement('button'); card.type='button'; card.setAttribute('aria-pressed', String(h.key === mpSelectedHero));
      card.className = 'mp-hero-card' + (h.key === mpSelectedHero ? ' sel' : '');
      card.dataset.hero = h.key;
      card.innerHTML = `<b>${h.name}</b><span>${h.sub}</span>`;
      card.onclick = () => {
        document.querySelectorAll('.mp-hero-card').forEach(c => { c.classList.remove('sel'); c.setAttribute('aria-pressed','false'); });
        card.classList.add('sel'); card.setAttribute('aria-pressed','true');
        mpSelectedHero = h.key;
        if (NET.room) NET.updateLobby({ hero: mpSelectedHero });
      };
      heroGrid.appendChild(card);
    }
  }

  // Populate level select
  if (levelSelect) {
    levelSelect.innerHTML = '';
    // Phase 8 honest scope: server co-op waves exist for David only.
    const opt = document.createElement('option');
    opt.value = 1;
    opt.textContent = 'David · Valley of Elah (co-op)';
    levelSelect.appendChild(opt);
    mpSelectedLevel = 1;
    levelSelect.onchange = () => {
      mpSelectedLevel = +levelSelect.value;
      if (NET.room && NET.isHost) NET.updateLobby({ level: mpSelectedLevel });
    };
  }

  // §74 one reconnect installer for button and invite paths alike;
  // success is declared only on the room_resumed acknowledgement.
  const installReconnect = () => {
    NET.onDisconnect = async () => {
      if (!NET.room && (!mpModal || mpModal.classList.contains('hidden'))) return;
      let attempt = 0;
      const MAX_RETRIES = 5;
      const delay = (ms) => new Promise(r => setTimeout(r, ms));
      while (attempt < MAX_RETRIES) {
        attempt++;
        const wait = Math.min(1000 * Math.pow(2, attempt - 1), 16000); // 1s, 2s, 4s, 8s, 16s
        toast(`🔄 Connection lost — reconnecting (${attempt}/${MAX_RETRIES})…`, wait - 100);
        await delay(wait);
        try {
          await NET.connect();
          if (NET.room) {
            await NET.resumeRoom(NET.room.code, NET.name, mpSelectedHero);
            toast('✅ Reconnected to realm!', 2500);
          } else {
            NET.listRooms();
          }
          return; // acknowledged — stop retry loop
        } catch (re) {
          if (re && re.serverRefusal) {
            // Room gone / grace expired / already connected elsewhere:
            // retrying the same resume cannot succeed. Clear stale
            // room state and leave the code ready for a manual rejoin.
            const code = NET.room && NET.room.code;
            NET.room = null; NET.isMultiplayer = false;
            if (codeInput && code) codeInput.value = code;
            $('mp-view-browser').classList.remove('hidden');
            $('mp-view-room').classList.add('hidden');
            toast('❌ That realm could not be rejoined. The code is ready to try again.', 5000);
            return;
          }
          /* transient: keep retrying */
        }
      }
      toast('❌ Could not reconnect. Please refresh and try again.', 5000);
    };
  };

  if (btnMp) {
    btnMp.onclick = async () => {
      audioInit();
      show('menu', false);
      $('mp-view-browser').classList.remove('hidden');
      $('mp-view-room').classList.add('hidden');
      openHiddenDialog('mp-modal');
      installReconnect();
      try {
        await NET.connect();
        NET.listRooms();
      } catch (e) {
        toast('Could not connect to multiplayer server', 3000);
      }
    };
  }

  if (mpClose) {
    mpClose.onclick = () => {
      if (NET.room) NET.leaveRoom();
      show('menu', true); // menu first so focus can restore to btn-mp
      closeHiddenDialog('mp-modal');
    };
  }

  if (cardCoop && cardPvp) {
    // Mode cards are a radiogroup (index.html): one checked, roving
    // tabindex, arrows/Home/End move+select, Space/Enter select in place.
    const modeCards = [cardCoop, cardEndless, cardPvp].filter(Boolean);
    const pickMode = (mode, card, focus = false) => {
      for (const c of modeCards) {
        const on = c === card;
        c.classList.toggle('active', on);
        c.setAttribute('aria-checked', String(on));
        c.tabIndex = on ? 0 : -1;
      }
      mpSelectedMode = mode;
      $('mp-level-select-wrap').style.display = mode === 'coop' ? 'flex' : 'none';
      const vis = $('mp-visibility'); if (vis && mode === 'coop-endless') { if (vis.value !== 'private') vis.dataset.beforeEndless = vis.value; vis.value = 'private'; vis.disabled = true; } else if (vis) { vis.disabled = false; if (vis.dataset.beforeEndless) { vis.value = vis.dataset.beforeEndless; delete vis.dataset.beforeEndless; } }
      if (focus) card.focus({ preventScroll: true });
    };
    modeCards.forEach((card, i) => {
      card.onclick = () => pickMode(card.dataset.mode, card);
      card.onkeydown = (e) => {
        let j = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % modeCards.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + modeCards.length) % modeCards.length;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = modeCards.length - 1;
        if (j !== null) { e.preventDefault(); e.stopPropagation(); pickMode(modeCards[j].dataset.mode, modeCards[j], true); }
        else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); pickMode(card.dataset.mode, card); }
      };
    });
  }

  if (btnCreate) {
    btnCreate.onclick = () => {
      audioInit();
      const nm = (nameInput.value || 'Warrior').trim();
      NET.createRoom(nm, mpSelectedMode, mpSelectedLevel, mpSelectedHero, ($('mp-visibility') && $('mp-visibility').value) || 'private');
    };
  }

  if (btnJoin) {
    btnJoin.onclick = () => {
      audioInit();
      const code = (codeInput.value || '').trim();
      if (!code) { toast('Please enter a room code', 2500); return; }
      const nm = (nameInput.value || 'Warrior').trim();
      NET.joinRoom(code, nm, mpSelectedHero).catch(() => {}); // error toast via NET error listener
    };
  }

  if (btnRefresh) {
    btnRefresh.onclick = () => {
      NET.listRooms();
    };
  }

  if (btnLeave) {
    btnLeave.onclick = () => {
      NET.leaveRoom();
      clearRemotePeers();
      $('mp-view-browser').classList.remove('hidden');
      $('mp-view-room').classList.add('hidden');
    };
  }

  if (btnReady) {
    btnReady.onclick = () => {
      const me = NET.room && NET.room.players.find(p => p.id === NET.playerId);
      NET.updateLobby({ ready: !(me && me.ready) }); // snapshot reconciles the button
    };
  }

  if (btnStart) {
    btnStart.onclick = () => {
      audioInit();
      NET.startGame();
    };
  }

  // Network Event Listeners
  NET.on('room_list', rooms => {
    const box = $('mp-rooms-list');
    if (!box) return;
    box.innerHTML = '';
    if (!rooms || rooms.length === 0) {
      box.innerHTML = '<div class="mp-empty-rooms">No open realms found. Create one to begin!</div>';
      return;
    }
    for (const r of rooms) {
      const item = document.createElement('div');
      item.className = 'mp-room-item';
      const info = document.createElement('div');
      const codeTag = document.createElement('span');
      codeTag.className = 'mp-room-code-tag';
      codeTag.textContent = String(r.code || '');
      const details = document.createElement('span');
      details.className = 'mp-room-details';
      details.textContent = `· ${String(r.mode || '').toUpperCase()} · ${r.playersCount}/${r.maxPlayers} Warriors`;
      info.append(codeTag, details);
      const joinBtn = document.createElement('button');
      joinBtn.className = 'ghost-sm gold-border';
      joinBtn.textContent = 'JOIN';
      item.append(info, joinBtn);
      joinBtn.onclick = () => {
        const nm = (nameInput.value || 'Warrior').trim();
        NET.joinRoom(r.code, nm, mpSelectedHero).catch(() => {});
      };
      box.appendChild(item);
    }
  });

  NET.on('room_joined', room => renderLobbyView(room));
  NET.on('room_resumed', msg => {
    toast('✅ Reconnected — battle restored from the server.', 3000);
    if (msg.room.state === 'playing') startMultiplayerMatch(msg.room, msg.snapshot);
    else if (msg.room.state === 'finished') { renderLobbyView(msg.room); }
    else renderLobbyView(msg.room);
  });
  NET.on('player_joined', data => {
    renderLobbyView(data.room);
    toastText(`${data.player.name} joined the realm!`, 3000);
    SFX.shofar();
  });
  NET.on('player_left', data => {
    removeRemotePeer(data.playerId);
    if (NET.room && G.phase !== 'play') renderLobbyView(data.room);
    toast('A warrior left the realm.', 2500);
  });
  NET.on('player_disconnected', data => {
    const p = REMOTE_PEERS.get(data.playerId);
    toastText(`${p ? p.name.toUpperCase() : 'A WARRIOR'} DISCONNECTED — slot held for reconnect.`, 3500);
    if (G.phase !== 'play') renderLobbyView(data.room);
  });
  NET.on('player_reconnected', data => {
    toast('A warrior reconnected!', 2500);
    if (G.phase !== 'play') renderLobbyView(data.room);
  });
  NET.on('host_changed', data => {
    toast(NET.isHost ? 'You are now host of the realm.' : 'Host of the realm changed.', 3000);
    if (G.phase !== 'play') renderLobbyView(data.room);
  });
  NET.on('lobby_updated', room => renderLobbyView(room));
  NET.on('game_started', msg => startMultiplayerMatch(msg.room, msg.snapshot));
  // MP blessing panel state: pending choice stays open until the
  // server confirms (blessing_chosen for self); an error re-enables
  // the cards; the server deadline closes an unchosen panel locally
  // instead of leaving it over the next wave.
  let _mpBlessing=null; // {wave,pending,timer}
  function hideMpBlessing(){if(_mpBlessing&&_mpBlessing.timer)clearTimeout(_mpBlessing.timer);_mpBlessing=null;
    if($('blessing-screen'))show('blessing-screen',false);const er=$('extract-row');if(er)er.style.display='none';}
  function renderMpBlessing(msg){
    const box=$('blessing-cards');if(!box)return;
    if(_mpBlessing&&_mpBlessing.timer)clearTimeout(_mpBlessing.timer);
    _mpBlessing={wave:msg.wave,pending:false,timer:null};
    $('blessing-title').textContent=tr('blessing');
    const sub=$('blessing-sub');
    if(sub)sub.textContent=msg.extractAvailable?`Champion wave cleared. Stand with a blessing, or vote to extract (+${Number(msg.extractBonus||0).toLocaleString()}) — extraction needs every warrior.`:'Choose a blessing for the next wave.';
    const er=$('extract-row');if(er)er.style.display='none';
    box.innerHTML='';
    const choose=id=>{if(!_mpBlessing||_mpBlessing.pending)return;_mpBlessing.pending=true;
      for(const b of box.querySelectorAll('button'))b.disabled=true;NET.chooseBlessing(id);};
    const card=(name,desc,id)=>{const btn=document.createElement('button');btn.className='blessing-card';
      const h=document.createElement('b');h.textContent=name;const d=document.createElement('span');d.textContent=desc;
      btn.append(h,d);btn.onclick=()=>choose(id);box.appendChild(btn);};
    for(const b of msg.choices||[])card(b.name,b.desc,b.id);
    if(msg.extractAvailable)card('EXTRACT WITH HONOUR',`Vote to end the run for +${Number(msg.extractBonus||0).toLocaleString()} honour. Needs every standing warrior; any blessing vote means we stand.`,'extract');
    show('blessing-screen');
    const ms=Number(msg.blessingMs||msg.blessingMsLeft||0),wave=msg.wave;
    if(ms>0)_mpBlessing.timer=setTimeout(()=>{if(_mpBlessing&&_mpBlessing.wave===wave&&!_mpBlessing.pending){
      hideMpBlessing();toast('The host advances — no blessing chosen.',3000);}},ms);
  }
  window._renderMpBlessing=renderMpBlessing;window._hideMpBlessing=hideMpBlessing;
  NET.on('error', message => {
    toastText(String(message || 'Multiplayer error'), 3000);
    if (_mpBlessing && _mpBlessing.pending) {
      _mpBlessing.pending = false;
      const box = $('blessing-cards');
      if (box) for (const b of box.querySelectorAll('button')) b.disabled = false;
    }
  });

  NET.on('peer_state', msg => {
    let p = REMOTE_PEERS.get(msg.senderId);
    if (!p) {
      const playerInfo = NET.room ? NET.room.players.find(x => x.id === msg.senderId) : null;
      spawnRemotePeer({
        id: msg.senderId,
        name: playerInfo ? playerInfo.name : 'Warrior',
        hero: playerInfo ? playerInfo.hero : 'david'
      });
      p = REMOTE_PEERS.get(msg.senderId);
    }
    if (p) {
      const next = new THREE.Vector3(msg.pos[0], msg.pos[1], msg.pos[2]);
      if (p.lastStateAt) {
        const dt = Math.max(0.016, (performance.now() - p.lastStateAt) / 1000);
        p.vel.copy(next).sub(p.targetPos).divideScalar(dt);
        if (p.vel.length() > 16) p.vel.setLength(16);
      }
      p.lastStateAt = performance.now();
      p.targetPos.copy(next);
      p.targetYaw = msg.yaw;
      p.targetAnim = msg.anim;
      p.hp = msg.hp;
      p.maxHp = msg.maxHp || p.maxHp;
      p.dead = !msg.alive;
    }
  });

  NET.on('peer_attack', msg => {
    const p = REMOTE_PEERS.get(msg.senderId);
    if (p && p.actor) {
      p.actor.play('Sword_Attack', { loop: false, ts: 1.6, restart: true, fade: 0.08 });
      SFX.swing();
    }
  });

  NET.on('peer_projectile', msg => {
    const p = REMOTE_PEERS.get(msg.senderId);
    if (!p || !p.actor) return;
    const from = new THREE.Vector3(...msg.pos);
    const dir = new THREE.Vector3(...msg.dir);
    if (msg.kind === 'arrow') {
      const a = arrows.find(a => a.life <= 0);
      if (a) { a.m.position.copy(from); a.m.lookAt(from.clone().add(dir)); a.v.copy(dir).multiplyScalar(msg.speed || 36); a.life = 1.6; a.dmg = 0; a.m.visible = true; a.by = p.actor; a.netProjectileId = msg.projectileId || null; a.netSeq = null; a.netOwnerId = msg.senderId; SFX.bow(); }
    } else {
      const s = stones.find(s => s.life <= 0);
      if (s) { s.v.copy(dir).multiplyScalar(msg.speed || 36); s.life = 1.6; s.dmg = 0; s.hostile = false; s.m.position.copy(from); s.m.lookAt(from.clone().add(dir)); s.m.visible = true; s.netProjectileId = msg.projectileId || null; s.netSeq = null; s.netOwnerId = msg.senderId; SFX.sling(); }
    }
  });

  // Exactly one server terminal event per shot reconciles the visual.
  const findNetProjectile = (msg) => [...stones, ...arrows].find(v => v.life > 0 && (
    (msg.projectileId && v.netProjectileId === msg.projectileId) ||
    (msg.seq != null && v.netOwnerId === NET.playerId && v.netSeq === msg.seq)));
  const endNetProjectile = (v) => { if (v) { v.life = 0; v.m.visible = false; v.netSeq = v.netProjectileId = v.netOwnerId = null; } };
  NET.on('projectile_accepted', msg => { const v = findNetProjectile(msg); if (v) v.netProjectileId = msg.projectileId; });
  NET.on('projectile_impact', msg => {
    const v = findNetProjectile(msg);
    if (Array.isArray(msg.pos)) {
      const at = new THREE.Vector3(...msg.pos);
      if (v) v.m.position.copy(at);
      flashAt(at, msg.reason === 'target' ? 1.1 : 0.7, 0.15, 0xffe0a0);
    }
    endNetProjectile(v);
  });
  NET.on('projectile_rejected', msg => endNetProjectile(findNetProjectile(msg)));

  NET.on('correction', msg => {
    if (msg.pos) { P.pos.set(msg.pos[0], msg.pos[1], msg.pos[2]); ground(P); }
    if (typeof msg.hp === 'number') P.hp = msg.hp;
    if (P.state === 'dead' && msg.hp > 0) { P.state = 'idle'; P.play('Idle_Loop', { restart: true }); }
  });

  NET.on('player_damaged', msg => {
    if (msg.playerId === NET.playerId) {
      P.hp = msg.hp;
      shake(0.35); hurtFlash(); SFX.hurt();
      dmgText(P.headPos(new THREE.Vector3()), '-' + msg.dmg);
    } else {
      const p = REMOTE_PEERS.get(msg.playerId);
      if (p) { p.hp = msg.hp; p.maxHp = msg.maxHp; p.dead = !msg.alive; }
    }
  });
  NET.on('player_died', msg => {
    if (msg.playerId === NET.playerId) {
      P.hp = 0; P.state = 'dead'; P.st = 0;
      P.play('Death01', { loop: false, fade: 0.1 });
      toast(NET.isCoop ? 'YOU HAVE FALLEN — your brothers fight on. You will rise again.' : 'YOU HAVE FALLEN.', 4500);
    } else {
      const p = REMOTE_PEERS.get(msg.playerId);
      if (p) { p.dead = true; p.deathT = 0; p.hp = 0; p.actor && p.actor.play('Death01', { loop: false, ts: 0.8, restart: true }); }
      toastText(`${p ? p.name.toUpperCase() : 'A WARRIOR'} HAS FALLEN!`, 4000);
    }
  });
  NET.on('player_respawned', msg => {
    if (msg.playerId === NET.playerId) {
      P.hp = msg.hp; P.state = 'idle'; P.play('Idle_Loop', { restart: true });
      if (msg.pos) { P.pos.set(msg.pos[0], msg.pos[1], msg.pos[2]); ground(P); }
      toast('YOU RISE AGAIN!', 3000); SFX.shofar();
    } else {
      const p = REMOTE_PEERS.get(msg.playerId);
      if (p) {
        p.dead = false; p.hp = msg.hp; p.maxHp = msg.maxHp;
        if (msg.pos) { p.targetPos.set(msg.pos[0], msg.pos[1], msg.pos[2]); p.actor.pos.copy(p.targetPos); ground(p.actor); }
        p.actor.obj.traverse(c => { if (c.material) { c.material.opacity = 1.0; c.material.transparent = false; } });
      }
    }
  });
  NET.on('pvp_victory', msg => {
    const won = msg.winnerId === NET.playerId;
    toast(won ? '🏆 VICTORY! THE VALLEY IS YOURS!' : '⚔ DEFEAT — YOUR RIVAL STANDS.', 6000);
    if (won) { SFX.win && SFX.win(); bloomPulse(2.5, 1.5); } else SFX.lose && SFX.lose();
    after(3500, () => { NET.leaveRoom(); clearRemotePeers(); show('hud', false); show('menu', true); G.phase = 'title'; });
  });

  // ── Server-authoritative co-op sync (Phase 8) ──────────────
  function spawnServerEnemy(se) {
    const e = spawnEnemy(se.kind, se.x, se.z, 0);
    e.serverEnemyId = se.id;
    e.maxHp = se.maxHp;
    e.hp = se.hp;
    e.state = 'chase';
    e.targetPos = new THREE.Vector3(se.x, e.pos.y, se.z);
    return e;
  }
  NET.on('server_wave_spawn', msg => {
    if (!NET.isCoop) return;
    hideMpBlessing();
    toastText(String(msg.name||''), 3000);
    $('wave').textContent = msg.name;
    for (const e of G.enemies) if (!e.gone) { e.remove(); if (e.bar) scene.remove(e.bar); }
    G.enemies = [];
    for (const se of msg.enemies) spawnServerEnemy(se);
  });
  NET.on('enemy_state', msg => {
    if (!NET.isCoop) return;
    for (const se of msg.enemies || []) {
      const e = G.enemies.find(x => x.serverEnemyId === se.id);
      if (!e) continue;
      e.hp = se.hp; e.maxHp = se.maxHp;
      if (!se.alive && e.alive) { killServerEnemy(e); continue; }
      if (e.targetPos) e.targetPos.set(se.x, e.pos.y, se.z);
    }
    if (msg.boss && G.boss && G.boss.serverBoss) {
      G.boss.hp = msg.boss.hp; G.boss.maxHp = msg.boss.maxHp;
      if (msg.boss.alive === false && G.boss.alive) killServerBoss();
      else if (G.boss.targetPos) G.boss.targetPos.set(msg.boss.x, G.boss.pos.y, msg.boss.z);
    }
  });
  NET.on('enemy_damaged', msg => {
    if (!NET.isCoop) return;
    const e = G.enemies.find(x => x.serverEnemyId === msg.enemyId);
    if (e && e.alive) {
      e.hp = msg.hp; e.maxHp = msg.maxHp; e.flash = 1;
      sparks(e.pos.clone().setY(e.pos.y + 1.2), 6, 0.7, new THREE.Vector3(0, 0, 1));
      dmgText(e.pos.clone().setY(e.pos.y + 1.9), String(msg.dmg), msg.attackerId === NET.playerId ? 'hit' : '');
      if (msg.attackerId === NET.playerId) { hitstop(0.05); gainSpirit(6); }
    }
  });
  NET.on('enemy_died', msg => {
    if (!NET.isCoop) return;
    if (msg.enemyId === 'boss') { killServerBoss(); return; }
    const e = G.enemies.find(x => x.serverEnemyId === msg.enemyId);
    if (e && e.alive) {
      killServerEnemy(e);
      if (msg.killerId !== NET.playerId) toast('Ally struck down an enemy!', 1500);
    }
  });
  NET.on('wave_cleared', () => {
    if (!NET.isCoop) return;
    toast('⚔️ WAVE CLEARED! Stand ready for the next assault.', 2800);
    SFX.shofar && SFX.shofar();
  });
  NET.on('server_boss_spawn', msg => {
    if (!NET.isCoop || !msg.boss) return;
    toast('⚡ GOLIATH OF GATH STEPS FORTH!', 4000);
    const b = spawnGoliath();
    b.serverBoss = true;
    b.pos.set(msg.boss.x, 0, msg.boss.z); ground(b);
    b.maxHp = b.hp = msg.boss.maxHp;
    b.state = 'stalk'; b.st = 0;
    b.targetPos = b.pos.clone();
    $('boss-wrap').classList.remove('hidden');
    $('wave').textContent = 'GOLIATH OF GATH';
    SFX.roar && SFX.roar();
  });
  NET.on('boss_damaged', msg => {
    if (!NET.isCoop || !G.boss) return;
    G.boss.hp = msg.hp; G.boss.maxHp = msg.maxHp; G.boss.flash = 1;
    dmgText(G.boss.pos.clone().setY(G.boss.pos.y + 3.4), String(msg.dmg), msg.attackerId === NET.playerId ? 'crit' : '');
  });

  NET.on('peer_spirit', msg => {
    if (!msg.pos) return;
    const pos = new THREE.Vector3(...msg.pos);
    bloomPulse(1.4, 0.6);
    flashAt(pos, 3.0, 0.5, 0xffd36a);
    puff(pos.clone().setY(pos.y + 0.5), 1.8, 0.6, new THREE.Vector3(0, 2.4, 0));
    SFX.shofar && SFX.shofar();
    const peer = REMOTE_PEERS.get(msg.senderId);
    if (peer && msg.senderId !== NET.playerId) toastText(`${peer.name.toUpperCase()} CALLS ON THE SPIRIT OF THE LORD!`, 3200);
  });

  NET.on('blessing_choices', msg => {
    if (!NET.isCoopEndless) return;
    toast(`✦ WAVE ${msg.wave} CLEARED · SCORE ${msg.score || 0} — choose a blessing`, 4500);
    renderMpBlessing(msg);
  });
  NET.on('blessing_chosen', msg => {
    if (msg.playerId === NET.playerId) {
      P.hp = msg.hp; P.maxHp = msg.maxHp;
      hideMpBlessing();
      toast(msg.blessingId === 'extract'
        ? '✦ Extraction vote cast — awaiting every warrior…'
        : `✦ Blessing received · score ${msg.score || 0}`, 2600);
    }
  });
  NET.on('player_revived', msg => {
    if (msg.playerId === NET.playerId) {
      P.hp = msg.hp; P.state = 'idle'; P.play('Idle_Loop', { restart: true });
      if (msg.pos) { P.pos.set(msg.pos[0], msg.pos[1], msg.pos[2]); ground(P); }
      toast('✦ A brother lifted you up!', 3200); SFX.shofar();
    } else {
      const p = REMOTE_PEERS.get(msg.playerId);
      if (p) { p.dead = false; p.hp = msg.hp; p.maxHp = msg.maxHp; p.actor && p.actor.play('Idle_Loop', { restart: true }); }
      toast(`✦ Revive! Score ${msg.score || 0}`, 2600);
    }
  });
  NET.on('coop_victory', msg => {
    if (G.phase !== 'play') return;
    hideMpBlessing();
    if (G.boss && G.boss.alive && !msg.extracted) killServerBoss();
    toast(msg.extracted
      ? `🏆 EXTRACTED WITH HONOUR — WAVE ${msg.wave || 1} · SCORE ${msg.score || 0}`
      : '🏆 COVENANT VICTORY — ALL WARRIORS STAND!', 5000);
    SFX.win && SFX.win();
    bloomPulse(2.5, 1.5);
    after(3500, () => { NET.leaveRoom(); clearRemotePeers(); show('hud', false); show('menu', true); G.phase = 'title'; });
  });

  NET.on('coop_defeat', msg => {
    if (G.phase !== 'play') return;
    hideMpBlessing();
    toast(NET.isCoopEndless ? `⚔ THE HOST HAS FALLEN — WAVE ${msg.wave || 1} · SCORE ${msg.score || 0}` : '⚔ THE HOST HAS FALLEN — THE BATTLE IS LOST!', 5000);
    SFX.lose && SFX.lose();
    after(4000, () => { show('menu', true); show('hud', false); NET.leaveRoom(); clearRemotePeers(); G.phase = 'title'; });
  });

  NET.on('chat', msg => {
    toastText(`${msg.name}: ${msg.text}`, 3500);
  });
  NET.on('report_received', () => toast('Report received. Thank you.', 2500));


  // ── Auto-join from invite URL hash (#coop=ROOM_CODE) ───────
  const hashJoin = (() => {
    try {
      const h = location.hash;
      if (!h.startsWith('#coop=')) return null;
      return decodeURIComponent(h.slice(6)).trim();
    } catch (e) { return null; }
  })();

  if (hashJoin) {
    // §74 keep the code in the manual input before clearing the hash,
    // so a failed join does not lose the invite; install the same
    // auto-reconnect the button path gets.
    if (codeInput) codeInput.value = hashJoin;
    history.replaceState(null, '', location.pathname + location.search);
    after(1200, async () => {
      audioInit();
      show('menu', false);
      const browserView = $('mp-view-browser');
      const roomView = $('mp-view-room');
      if (browserView) browserView.classList.remove('hidden');
      if (roomView) roomView.classList.add('hidden');
      if (mpModal) openHiddenDialog('mp-modal');
      toast('⚔️ Joining co-op realm via invite link…', 2500);
      installReconnect();
      try {
        await NET.connect();
        const nm = (nameInput && nameInput.value) || (localStorage.getItem('elah_mp_name') || 'Warrior');
        await NET.joinRoom(hashJoin, nm.trim(), mpSelectedHero);
      } catch (e) {
        toast('Could not join that realm — the invite code is ready to try again.', 4000);
      }
    }); // slight delay so the game finishes loading
  }
}

function renderLobbyView(room) {
  $('mp-view-browser').classList.add('hidden');
  $('mp-view-room').classList.remove('hidden');

  $('mp-room-code').textContent = room.code;
  $('mp-room-mode-tag').textContent = room.mode === 'pvp' ? 'PVP DUEL' : room.mode === 'coop-endless' ? 'LAST STAND TOGETHER · INVITE/DEV' : 'CO-OP CAMPAIGN';
  $('mp-player-count').textContent = room.players.length;

  // ── Invite link section (create first: wiring text/copy before the
  // section exists left the first render showing '…' with a dead
  // button until a second lobby update happened to re-render) ──
  let inviteSection = $('mp-invite-section');
  if (!inviteSection) {
    inviteSection = document.createElement('div');
    inviteSection.id = 'mp-invite-section';
    inviteSection.className = 'mp-invite-section';
    inviteSection.innerHTML = `
      <div class="mp-invite-label">📨 INVITE A WARRIOR</div>
      <div class="mp-invite-url" id="mp-invite-link">…</div>
      <button class="mp-copy-invite-btn ghost-sm" id="mp-copy-invite">📋 COPY INVITE LINK</button>
    `;
    const roomView = $('mp-view-room');
    if (roomView) roomView.insertBefore(inviteSection, roomView.querySelector('.mp-players-section') || roomView.firstChild);
  }
  const baseUrl = location.origin + location.pathname + (new URLSearchParams(location.search).get('online') === '1' ? '?online=1' : ''); // preserve dev gate only, never QA params
  const inviteUrl = baseUrl + '#coop=' + encodeURIComponent(room.code);
  const inviteLinkEl = $('mp-invite-link');
  if (inviteLinkEl) inviteLinkEl.textContent = inviteUrl;
  const copyBtn = $('mp-copy-invite');
  if (copyBtn) {
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(inviteUrl);
        copyBtn.textContent = '✅ COPIED!';
        setTimeout(() => { copyBtn.textContent = '📋 COPY INVITE LINK'; }, 2200);
      } catch (e) {
        // Fallback: select the text
        const r = document.createRange();
        r.selectNode(inviteLinkEl);
        window.getSelection().removeAllRanges();
        window.getSelection().addRange(r);
        copyBtn.textContent = '📋 SELECT & COPY';
        setTimeout(() => { copyBtn.textContent = '📋 COPY INVITE LINK'; }, 2500);
      }
    };
  }

  const rosterBox = $('mp-players-roster');
  if (rosterBox) {
    rosterBox.innerHTML = '';
    for (const p of room.players) {
      const row = document.createElement('div');
      row.className = 'mp-player-row' + (p.id === NET.playerId ? ' is-me' : '');
      const inner = document.createElement('div');
      const nameEl = document.createElement('span');
      nameEl.className = 'mp-p-name';
      nameEl.textContent = String(p.name || 'Warrior');
      const heroEl = document.createElement('span');
      heroEl.className = 'mp-p-hero';
      heroEl.textContent = String(p.hero || '');
      inner.append(nameEl, heroEl);
      if (p.isHost) {
        const badge = document.createElement('span');
        badge.className = 'mp-p-badge mp-badge-host';
        badge.textContent = 'HOST';
        inner.appendChild(badge);
      }
      if (p.ready) {
        const badge = document.createElement('span');
        badge.className = 'mp-p-badge mp-badge-ready';
        badge.textContent = 'READY';
        inner.appendChild(badge);
      }
      row.appendChild(inner);
      rosterBox.appendChild(row);
    }
  }

  // Host only controls
  const btnStart = $('mp-btn-start');
  if (btnStart) {
    btnStart.style.display = NET.isHost ? 'inline-block' : 'none';
    btnStart.disabled = !(NET.isHost && room.players.every(p => p.connected && p.ready) &&
      (room.mode !== 'pvp' || room.players.length >= 2));
  }
  const btnReady = $('mp-btn-ready');
  if (btnReady) {
    const me = room.players.find(p => p.id === NET.playerId);
    const isRdy = !!(me && me.ready);
    btnReady.classList.toggle('gold', isRdy);
    btnReady.textContent = isRdy ? '✓ READY' : 'READY';
    btnReady.setAttribute('aria-pressed', String(isRdy));
  }
}

function spawnRemotePeer(player) {
  if (REMOTE_PEERS.has(player.id)) return;
  const heroKey = player.hero || 'david';
  const scale = heroKey === 'samson' || heroKey === 'joshua' ? 1.05 : 1.0;
  const actor = new Actor(heroKey, scale, heroKey);
  actor.pos.set(P.pos.x + (Math.random() - 0.5) * 4, P.pos.y, P.pos.z + (Math.random() - 0.5) * 4);
  ground(actor);
  W.add(actor.obj);

  // ── Floating name tag sprite ──────────────────────────────
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx2d = canvas.getContext('2d');
  ctx2d.fillStyle = 'rgba(0,0,0,0.6)';
  ctx2d.roundRect(4, 4, 248, 56, 10);
  ctx2d.fill();
  ctx2d.font = 'bold 26px serif';
  ctx2d.fillStyle = '#ffd36a';
  ctx2d.textAlign = 'center';
  ctx2d.fillText(player.name.toUpperCase(), 128, 36);
  ctx2d.font = '18px serif';
  ctx2d.fillStyle = '#c8b98a';
  ctx2d.fillText(heroKey.toUpperCase(), 128, 56);
  const tex = new THREE.CanvasTexture(canvas);
  const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(2.6, 0.65, 1);
  actor.obj.add(sprite);
  sprite.position.set(0, 2.6, 0);

  // ── Team colour rim light ─────────────────────────────────
  const peerColors = [0x4fc3f7, 0x81c784, 0xba68c8, 0xff8a65];
  const peerIdx = REMOTE_PEERS.size % 4;
  const rimLight = new THREE.PointLight(peerColors[peerIdx], 1.4, 4.5);
  rimLight.position.set(0, 1.4, 0);
  actor.obj.add(rimLight);

  REMOTE_PEERS.set(player.id, {
    id: player.id,
    name: player.name,
    hero: heroKey,
    actor,
    sprite,
    rimLight,
    targetPos: actor.pos.clone(),
    targetYaw: actor.yaw,
    targetAnim: 'Idle_Loop',
    hp: player.hp ?? 100,
    maxHp: player.maxHp ?? 100,
    vel: new THREE.Vector3(),
    lastStateAt: 0,
    dead: false,
    deathT: 0
  });
}

function removeRemotePeer(id) {
  const p = REMOTE_PEERS.get(id);
  if (p) {
    if (p.actor) {
      if (p.sprite) p.actor.obj.remove(p.sprite);
      if (p.rimLight) p.actor.obj.remove(p.rimLight);
      p.actor.remove();
      W.remove(p.actor.obj);
    }
    REMOTE_PEERS.delete(id);
  }
}

function clearRemotePeers() {
  for (const [id, p] of REMOTE_PEERS) {
    if (p.actor) {
      p.actor.remove();
      W.remove(p.actor.obj);
    }
  }
  REMOTE_PEERS.clear();
}

function updateMultiplayer(dt) {
  const lerpK = 1 - Math.exp(-dt * 12); // frame-rate independent smoothing
  for (const [, peer] of REMOTE_PEERS) {
    if (!peer.actor) continue;
    if (peer.dead) {
      // Death/respawn are server events now; no local auto-resurrect.
      peer.actor.obj.traverse(c => { if (c.material) { c.material.opacity = 0.35; c.material.transparent = true; } });
      if (peer.sprite) peer.sprite.material.opacity = 0.4;
      peer.actor.update(dt);
      continue;
    }
    if (peer.sprite && peer.sprite.material.opacity < 1) peer.sprite.material.opacity = 1;
    // Extrapolate briefly from last velocity, then settle on the
    // authoritative target; snap only on large corrections.
    const age = peer.lastStateAt ? Math.min(0.15, (performance.now() - peer.lastStateAt) / 1000) : 0;
    const goal = peer.targetPos.clone();
    if (peer.vel) goal.addScaledVector(peer.vel, age);
    if (peer.actor.pos.distanceTo(goal) > 6) peer.actor.pos.copy(goal);
    else peer.actor.pos.lerp(goal, lerpK);
    peer.actor.yaw = turnTo(peer.actor.yaw, peer.targetYaw, dt * 12);
    if (peer.targetAnim && peer.actor.curName !== peer.targetAnim) {
      peer.actor.play(peer.targetAnim, { ts: 1.0, fade: 0.1 });
    }
    peer.actor.update(dt);
    ground(peer.actor);
    if (peer.sprite && camera) peer.sprite.quaternion.copy(camera.quaternion);
    if (peer.rimLight) {
      const hpRatio = peer.hp / (peer.maxHp || 100);
      peer.rimLight.intensity = 0.8 + Math.sin(performance.now() * 0.003) * 0.3;
      if (hpRatio < 0.3) peer.rimLight.color.setHex(0xff3300);
    }
  }

  // Server enemy/boss puppets interpolate to authoritative positions.
  if (NET.isCoop) {
    for (const e of G.enemies) {
      if (!e.serverEnemyId || e.gone) continue;
      if (!e.alive) {
        // Corpse: death anim, sink, remove — never frozen upright and
        // never dropping local spoils (dropped=true at server death).
        e.st += dt; e.update(dt);
        if (e.bar) e.bar.visible = false;
        if (e.st > 3.5) e.obj.position.y -= dt * 0.55;
        if (e.st > 5) { e.gone = true; e.remove(); if (e.bar) scene.remove(e.bar); }
        continue;
      }
      if (e.targetPos) {
        if (e.pos.distanceTo(e.targetPos) > 6) e.pos.copy(e.targetPos);
        else e.pos.lerp(e.targetPos, lerpK);
        const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z;
        if (Math.hypot(dx, dz) > 0.1) e.yaw = turnTo(e.yaw, Math.atan2(dx, dz), dt * 6);
      }
      e.play(e.pos.distanceTo(P.pos) < 2.2 ? 'Sword_Attack' : 'Jog_Fwd_Loop', { ts: 0.95 });
      e.update(dt);
      ground(e);
      if (e.bar) {
        e.bar.visible = e.obj.visible;
        if (e.bar.visible) {
          e.bar.position.set(e.pos.x, e.pos.y + 2.25 * e.scale, e.pos.z);
          e.bar.quaternion.copy(camera.quaternion);
          if (e.bar.userData.fg) e.bar.userData.fg.scale.x = Math.max(0.001, e.hp / Math.max(1, e.maxHp));
        }
      }
    }
    if (G.boss && G.boss.serverBoss && !G.boss.alive) {
      const b = G.boss; b.st += dt; b.update(dt);
      if (b.st > 4) b.obj.position.y -= dt * 0.4;
    }
    if (G.boss && G.boss.serverBoss && G.boss.alive) {
      const b = G.boss;
      if (b.targetPos) {
        if (b.pos.distanceTo(b.targetPos) > 8) b.pos.copy(b.targetPos);
        else b.pos.lerp(b.targetPos, 1 - Math.exp(-dt * 8));
      }
      const dx = P.pos.x - b.pos.x, dz = P.pos.z - b.pos.z;
      if (Math.hypot(dx, dz) > 0.1) b.yaw = turnTo(b.yaw, Math.atan2(dx, dz), dt * 4);
      b.play(b.pos.distanceTo(P.pos) < 3.4 ? 'Sword_Attack' : 'Walk_Loop', { ts: 0.8 });
      b.update(dt);
      ground(b);
    }
  }

  if (NET.isCoop && P && P.hp > 0 && G.phase === 'play') {
    // Stand beside a fallen brother to revive (server validates range).
    for (const [peerId, peer] of REMOTE_PEERS) {
      if (peer.dead && peer.actor && peer.actor.pos.distanceTo(P.pos) <= 4.2) {
        if (!peer.reviveSentAt || performance.now() - peer.reviveSentAt > 3000) {
          peer.reviveSentAt = performance.now();
          toast('✦ Lifting your brother…', 1800);
          NET.revivePlayer(peerId);
        }
        break;
      }
    }
  }
  if (P && G.phase === 'play') {
    const _animMap = { Roll:'Dodge', Idle_Talking_Loop:'Idle_Loop', Sword_Attack2:'Sword_Attack', Hit_Chest:'Hit_Chest' };
    const _allow = ['Idle_Loop','Walk_Loop','Jog_Fwd_Loop','Sprint_Loop','Sword_Idle','Sword_Attack','Punch_Cross','Dodge','Hit_Chest','Hit_Head','Death01','Spell_Simple_Shoot','Jump_Start','Jump_Loop','Jump_Land'];
    const curAnim = _allow.includes(P.curName) ? P.curName : (_animMap[P.curName] || (P.state === 'attack' ? 'Sword_Attack' : P.state === 'dodge' ? 'Dodge' : 'Idle_Loop')); // §63 send real locomotion, allowlist-mapped
    NET.sendState(P.pos, P.yaw, curAnim);
  }
  updateMultiplayerHud();
}

function updateMultiplayerHud() {
  const hudBox = $('mp-hud-roster');
  if (!hudBox) return;
  if (!NET.isMultiplayer || G.phase !== 'play') {
    hudBox.classList.add('hidden');
    return;
  }
  hudBox.classList.remove('hidden');
  hudBox.textContent = '';
  const addRow = (label, pct) => {
    const row = document.createElement('div');
    row.className = 'mp-hud-p';
    const nameEl = document.createElement('span');
    nameEl.className = 'mp-hud-p-name';
    nameEl.textContent = label;
    const bar = document.createElement('div');
    bar.className = 'mp-hud-p-bar';
    const fill = document.createElement('div');
    fill.className = 'mp-hud-p-fill' + (pct < 30 ? ' low' : '');
    fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    bar.appendChild(fill);
    row.append(nameEl, bar);
    hudBox.appendChild(row);
  };
  addRow(`YOU (${P.look.toUpperCase()})`, Math.max(0, P.hp));
  for (const [, peer] of REMOTE_PEERS) {
    addRow(`${String(peer.name).toUpperCase()} (${String(peer.hero).toUpperCase()})`,
      Math.max(0, Math.round((peer.hp / peer.maxHp) * 100)));
  }
}

function handleMultiplayerMelee(strong) {
  // Intent only: the server checks range/facing/cooldown and computes
  // damage. No local HP is touched here (Phase 8).
  const atkType = strong ? 'melee_strong' : 'melee';
  NET.sendAttack(atkType);
  if (NET.isCoop) {
    let best = null, bd = 3.4;
    for (const e of G.enemies) {
      if (!e.alive || !e.serverEnemyId) continue;
      const d = e.pos.distanceTo(P.pos);
      if (d < bd) { bd = d; best = e; }
    }
    if (G.boss && G.boss.alive && G.boss.serverBoss && G.boss.pos.distanceTo(P.pos) < 4.2) {
      NET.sendHitBoss(atkType);
    } else if (best) {
      NET.sendHitEnemy(best.serverEnemyId, atkType);
    }
  }
  if (NET.isPvP) {
    for (const [peerId, peer] of REMOTE_PEERS) {
      if (!peer.actor || peer.hp <= 0 || peer.dead) continue;
      if (peer.actor.pos.distanceTo(P.pos) <= 3.4) {
        NET.sendHitPlayer(peerId, atkType);
        break;
      }
    }
  }
}

function startMultiplayerMatch(room, snapshot) {
  bumpFlow();
  closeHiddenDialog('mp-modal', false); // into gameplay: no focus restore to menu
  clearRemotePeers();
  LEVEL = 1; // co-op scope is David/Elah; PvP duels in Elah too
  buildWorld('elah');
  resetRun(true);
  if (MOSES) MOSES.obj.visible = false;
  clearAllies();
  G.enemies.forEach(e => e.remove());
  G.enemies.length = 0;
  if (G.boss) { G.boss.remove(); G.boss = null; }
  $('boss-wrap').classList.add('hidden');
  NET.isPvP = room.mode === 'pvp';
  NET.isCoop = room.mode === 'coop' || room.mode === 'coop-endless';
  NET.isCoopEndless = room.mode === 'coop-endless';

  const snapPlayers = snapshot && snapshot.room ? snapshot.room.players : room.players;
  for (const p of snapPlayers) {
    if (p.id === NET.playerId) {
      if (p.pos) { P.pos.set(p.pos[0], p.pos[1], p.pos[2]); ground(P); }
      if (typeof p.yaw === 'number') P.yaw = p.yaw;
      P.hp = p.hp ?? P.hp;
      if (p.alive === false) { P.state = 'dead'; P.play('Death01', { loop: false }); }
      continue;
    }
    spawnRemotePeer(p);
    const peer = REMOTE_PEERS.get(p.id);
    if (peer && peer.actor) {
      if (p.pos) {
        peer.actor.pos.set(p.pos[0], p.pos[1], p.pos[2]);
        peer.targetPos.copy(peer.actor.pos);
        ground(peer.actor);
      }
      peer.hp = p.hp ?? 100;
      peer.maxHp = p.maxHp ?? 100;
      peer.dead = p.alive === false;
      peer.vel = new THREE.Vector3();
    }
  }

  // Resume snapshot: rebuild authoritative enemies/boss immediately.
  if (snapshot && NET.isCoop) {
    for (const se of snapshot.enemies || []) {
      if (!se.alive) continue;
      const e = spawnEnemy(se.kind, se.x, se.z, 0);
      e.serverEnemyId = se.id;
      e.maxHp = se.maxHp; e.hp = se.hp; e.state = 'chase';
      e.targetPos = new THREE.Vector3(se.x, e.pos.y, se.z);
    }
    if (snapshot.boss && snapshot.boss.alive) {
      const b = spawnGoliath();
      b.serverBoss = true;
      b.pos.set(snapshot.boss.x, 0, snapshot.boss.z); ground(b);
      b.maxHp = b.hp = snapshot.boss.hp;
      b.state = 'stalk'; b.st = 0;
      b.targetPos = b.pos.clone();
      $('boss-wrap').classList.remove('hidden');
    }
    if (snapshot.waveIndex >= 0) $('wave').textContent = `WAVE ${snapshot.waveIndex + 1}`;
    if (snapshot.waveState === 'blessing' && snapshot.blessingChoices && window._renderMpBlessing) {
      window._renderMpBlessing({
        wave: snapshot.blessingWave || snapshot.wave || (snapshot.waveIndex + 1),
        choices: snapshot.blessingChoices,
        extractAvailable: !!snapshot.extractAvailable,
        extractBonus: snapshot.extractBonus || 0,
        blessingMsLeft: snapshot.blessingMsLeft || 0,
      });
    }
  }

  G.phase = 'play';
  G.t0 = now();
  show('title', false); show('win', false); show('lose', false);
  $('hud').classList.remove('hidden');
  if (isTouch || BOT) $('touch').classList.remove('hidden');
  $('wave').textContent = NET.isPvP ? 'TRIAL OF CHAMPIONS · 1v1 DUEL' : ($('wave').textContent || 'BROTHERS IN ARMS');
  toast(NET.isPvP ? 'TRIAL OF CHAMPIONS: 1v1 DUEL BEGINS!' : 'BROTHERS IN ARMS: FIGHT SIDE-BY-SIDE!', 4200);
  SFX.shofar();
}

// ── Co-op quick chat shortcut ────────────────────────────────
document.addEventListener('keydown', e => {
  if (isTypingTarget(e)) return;
  if (e.code === 'KeyT' && NET.isMultiplayer && G.phase === 'play') {
    e.preventDefault();
    const msg = window.prompt('Send to allies (or cancel). /block Name · /unblock Name · /mute Name · /unmute Name · /report Name');
    if (msg && msg.trim()) {
      const text = msg.trim();
      const cmd = /^\/(block|unblock|mute|unmute|report)\s+(.+)$/i.exec(text);
      if (cmd && NET.room) {
        // Ambiguous/self name targets are refused, never first-match.
        const matches = NET.room.players.filter(p => p.name.toLowerCase() === cmd[2].trim().toLowerCase());
        const verb = cmd[1].toLowerCase(), target = matches[0];
        if (!matches.length) toast('No warrior by that name in this realm.', 2500);
        else if (matches.length > 1) toastText(`More than one warrior is called ${target.name} here — cannot ${verb} by name.`, 3500);
        else if (target.id === NET.playerId) toastText(`You cannot ${verb} yourself.`, 2500);
        else {
          const done = verb === 'report' ? (NET.reportPlayer(target.id, 'chat'), true) : NET[verb + 'Player'](target.id);
          const said = { report: `Report sent for ${target.name}.`, block: `Blocked ${target.name}. Their chat is hidden on this device.`, unblock: `Unblocked ${target.name}.`, mute: `Muted ${target.name} on this device.`, unmute: `Unmuted ${target.name}.` }[verb];
          toastText(done ? said : `Could not ${verb} ${target.name} yet — try again in a moment.`, 3000);
        }
      } else NET.sendChat(text);
    }
  }
});

// ============================================================
// MOBILE PWA: HAPTICS · GYRO AIM · INSTALL PROMPT
// ============================================================

// ── Haptic Feedback ──────────────────────────────────────────
const HX = {
  hit:    () => navigator.vibrate && navigator.vibrate(18),
  crit:   () => navigator.vibrate && navigator.vibrate([30, 10, 30]),
  kill:   () => navigator.vibrate && navigator.vibrate([40, 15, 60]),
  boss:   () => navigator.vibrate && navigator.vibrate([80, 20, 80, 20, 120]),
  damage: () => navigator.vibrate && navigator.vibrate(55),
  dodge:  () => navigator.vibrate && navigator.vibrate(8),
  win:    () => navigator.vibrate && navigator.vibrate([60, 30, 60, 30, 100, 30, 200]),
  shofar: () => navigator.vibrate && navigator.vibrate([20, 10, 20, 10, 60]),
};

// Patch existing SFX calls to also trigger haptics (mobile only)
const _origHurtEnemy = typeof hurtEnemy === 'function' ? hurtEnemy : null;
// Hook haptics on key game events via event system
document.addEventListener('elah:hit',    () => HX.hit());
document.addEventListener('elah:crit',   () => HX.crit());
document.addEventListener('elah:kill',   () => HX.kill());
document.addEventListener('elah:boss',   () => HX.boss());
document.addEventListener('elah:damage', () => HX.damage());
document.addEventListener('elah:dodge',  () => HX.dodge());
document.addEventListener('elah:win',    () => HX.win());

function haptic(type) {
  if (!isTouch || !SETTINGS.vib) return;
  document.dispatchEvent(new Event('elah:' + type));
}

// ── Gyroscope Camera Aim ─────────────────────────────────────
// One named listener, added at most once and removed when gyro is turned
// off, so toggling/retrying can never stack duplicate listeners. Permission
// state is explicit: 'na' (no touch/sensor API — Settings shows N/A),
// 'unknown', 'pending', 'granted', 'denied'. A denied/failed request leaves
// the setting untouched and can be retried by toggling off and on; the
// pending flag stops overlapping requests.
function onDeviceOrientation(e) {
  if (!GYRO.active || !SETTINGS.gyro) return;
  if (typeof e.gamma !== 'number' || !Number.isFinite(e.gamma) || typeof e.beta !== 'number' || !Number.isFinite(e.beta)) return; // sensorless events carry nulls
  if (GYRO.baseGamma === null) { GYRO.baseGamma = e.gamma; GYRO.baseBeta = e.beta; }
  GYRO.beta = e.beta;
  GYRO.gamma = e.gamma;
}
function gyroAvailable() { return !!(matchMedia('(pointer:coarse)').matches && window.DeviceOrientationEvent); } // §70 as renderSettings
function startGyroListening() {
  if (GYRO.listening) { GYRO.active = true; return; }
  window.addEventListener('deviceorientation', onDeviceOrientation, true);
  GYRO.listening = true; GYRO.active = true; GYRO.baseGamma = null; GYRO.baseBeta = null; GYRO.smoothRate = 0; // recalibrate from current hold
}
function stopGyro() {
  if (GYRO.listening) window.removeEventListener('deviceorientation', onDeviceOrientation, true);
  GYRO.listening = false; GYRO.active = false; GYRO.baseGamma = null; GYRO.baseBeta = null; GYRO.smoothRate = 0;
  if (GYRO.retryArmed) { document.removeEventListener('pointerdown', gyroRetryOnGesture, true); GYRO.retryArmed = false; }
}
// iOS only grants motion permission from a user gesture. If gyro was saved
// ON, the load-time request may fail without one; arm a single one-shot
// retry on the next pointerdown instead of stacking listeners per toggle.
function gyroRetryOnGesture() { GYRO.retryArmed = false; initGyro(); }
async function initGyro() {
  if (!SETTINGS.gyro || !gyroAvailable()) {
    stopGyro();
    if (!gyroAvailable()) GYRO.permission = 'na';
    return false;
  }
  if (GYRO.listening) { GYRO.active = true; return true; }
  if (typeof DeviceOrientationEvent.requestPermission === 'function' && GYRO.permission !== 'granted') {
    if (GYRO.pending) return false;
    GYRO.pending = true; GYRO.permission = 'pending';
    try {
      const perm = await DeviceOrientationEvent.requestPermission();
      if (!SETTINGS.gyro) { GYRO.permission = perm === 'granted' ? 'granted' : 'denied'; return false; } // toggled off mid-request
      if (perm === 'granted') { GYRO.permission = 'granted'; startGyroListening(); return true; }
      GYRO.permission = 'denied';
      toastText(I18N ? i18n(SETTINGS.lang || 'en', 'settings.gyroDenied') : 'Motion permission was not granted. Turn Gyro Aim off and on to try again.', 3600);
      return false;
    } catch (e) {
      // No user gesture yet (saved-ON at load): retry once on next tap.
      GYRO.permission = 'unknown';
      if (!GYRO.retryArmed) { GYRO.retryArmed = true; document.addEventListener('pointerdown', gyroRetryOnGesture, { once: true, capture: true }); }
      return false;
    } finally { GYRO.pending = false; if (typeof renderSettings === 'function' && $('settings')?.classList.contains('show')) renderSettings(); }
  }
  GYRO.permission = 'granted';
  startGyroListening();
  return true;
}
function calibrateGyro() {
  if (!gyroAvailable() || !SETTINGS.gyro) return;
  if (!GYRO.listening) { toastText(I18N ? i18n(SETTINGS.lang || 'en', 'settings.gyroDenied') : 'Motion permission was not granted. Turn Gyro Aim off and on to try again.', 3200); return; } /* §78 never claim calibration when permission was denied and nothing is listening */
  if (GYRO.listening && GYRO.baseGamma !== null) { GYRO.baseGamma = GYRO.gamma; GYRO.baseBeta = GYRO.beta; } else { GYRO.baseGamma = null; GYRO.baseBeta = null; } GYRO.smoothRate = 0; // next event re-baselines if no reading yet
  toastText(I18N ? i18n(SETTINGS.lang || 'en', 'settings.gyroCalibrated') : 'Gyro calibrated to how you are holding the device now.', 2400);
}

function applyGyroAim(dt) {
  if (!SETTINGS.gyro || !GYRO.active || !P || G.phase !== 'play') return;
  if (GYRO.baseGamma === null || GYRO.baseBeta === null) return;
  const angle = (window.screen && screen.orientation && screen.orientation.angle) || 0;
  const rate = gyroYawRate({ beta: GYRO.beta, gamma: GYRO.gamma, baseBeta: GYRO.baseBeta, baseGamma: GYRO.baseGamma, angle }) * SETTINGS.cameraSens * (SETTINGS.gyroSens ?? 1);
  GYRO.smoothRate += (rate - GYRO.smoothRate) * Math.min(1, dt * 10);
  CAM.yaw += GYRO.smoothRate * dt;
}

initGyro();
// Rotating the device changes which sensor axis means yaw; a baseline
// captured in the other orientation would apply a large false rate.
const gyroRecalibrateOnRotate = () => { GYRO.baseGamma = null; GYRO.baseBeta = null; GYRO.smoothRate = 0; };
window.addEventListener('orientationchange', gyroRecalibrateOnRotate);
if (window.screen && screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', gyroRecalibrateOnRotate);

// ── PWA install/update: owned by js/pwa.js (Phase 9) ─────────
document.addEventListener('elah:installed', () => toastText(tx('toast.installed','\u2694\uFE0F ELAH WARRIOR installed! Find it on your home screen.'), 4000));
// Initialize UI when document is ready
setTimeout(initMultiplayerUI, 300);

// ── Hall of Valor Leaderboard ────────────────────────────────
let lbCurrentTab = 'kills';
let _lbCache = null, _lbFetchSeq = 0;

function openLeaderboard() {
  if (!FEATURES.leaderboard) return;
  if (!$('lb-modal')) return;
  openHiddenDialog('lb-modal');
  fetchLeaderboard(true);
}

function lbMessage(listEl, key) {
  listEl.textContent = '';
  const div = document.createElement('div');
  div.style.cssText = 'text-align:center;color:#c9b896;padding:40px;';
  div.textContent = i18n(SETTINGS.lang || 'en', key);
  listEl.appendChild(div);
}

function fetchLeaderboard(force = false) {
  const listEl = $('lb-list');
  if (!listEl) return;
  // Tab switches re-render the cache; only opening (or a forced
  // refresh) hits the network.
  if (_lbCache && !force) { renderLeaderboard(_lbCache); return; }
  const seq = ++_lbFetchSeq;
  // Wait for the dictionary so messages never flash raw i18n keys.
  ensureI18n().then(() => {
    if (seq !== _lbFetchSeq) return;
    lbMessage(listEl, 'leaderboard.loading');
    // Fetch both orderings: kills-only retention would starve the speed tab.
    const board = sort => fetch('/api/leaderboard?limit=100&sort=' + sort, { credentials: 'same-origin' })
      .then(r => { if (!r.ok) throw new Error('unavailable'); return r.json(); })
      .then(d => (Array.isArray(d) ? d : d.scores) || []);
    Promise.allSettled([board('kills'), board('speed')])
      .then(([kills, speed]) => {
        if (seq !== _lbFetchSeq) return; // a newer fetch owns the list
        if (kills.status !== 'fulfilled' && speed.status !== 'fulfilled') {
          lbMessage(listEl, 'leaderboard.unavailable'); return;
        }
        // §63 multiset merge: identical tied rows are distinct scores;
        // keep max occurrence count per key across the two orderings.
        const keyOf = row => [row.name, row.hero, row.level, row.kills, row.time, row.date].join('|');
        const countIn = list => { const m = new Map(); for (const r of list) m.set(keyOf(r), (m.get(keyOf(r)) || 0) + 1); return m; };
        const kList = kills.status === 'fulfilled' ? kills.value : [];
        const sList = speed.status === 'fulfilled' ? speed.value : [];
        const kCount = countIn(kList), sCount = countIn(sList), emitted = new Map(), merged = [];
        for (const row of [...kList, ...sList]) {
          const key = keyOf(row), want = Math.max(kCount.get(key) || 0, sCount.get(key) || 0);
          if ((emitted.get(key) || 0) < want) { emitted.set(key, (emitted.get(key) || 0) + 1); merged.push(row); }
        }
        _lbCache = merged;
        renderLeaderboard(merged);
      });
  });
}

function renderLeaderboard(scores) {
  const listEl = $('lb-list');
  if (!listEl) return;
  if (!scores || scores.length === 0) {
    lbMessage(listEl, 'leaderboard.empty');
    return;
  }
  const byDate = (a, b) => String(a.date || '').localeCompare(String(b.date || ''));
  const sorted = lbCurrentTab === 'speed'
    ? [...scores].filter(s => s.time > 0).sort((a, b) => (a.time - b.time) || (b.kills - a.kills) || byDate(a, b))
    : [...scores].sort((a, b) => (b.kills - a.kills) || ((a.time || 1e9) - (b.time || 1e9)) || byDate(a, b));
  if (sorted.length === 0) { // e.g. speed tab with no timed runs yet
    lbMessage(listEl, 'leaderboard.empty');
    return;
  }

  const HERO_EMOJI = { jael:'🔨', david:'👑', davidking:'👑', samson:'💪', abram:'🐏', benaiah:'🦁', joshua:'⚔️', gideon:'🔥', daniel:'🦁', elijah:'⚡', hezekiah:'🛡️', jonah:'🐋', barak:'⛈️', deborah:'🌴', adino:'🗡️', moses:'🌊', caleb:'⛰️', jonathan:'🏹', jehoshaphat:'🎵', elisha:'🔥', esther:'👸', nehemiah:'🧱', ezekiel:'🦴', peter:'⛓️', paul:'⛵', stephen:'🕊️', john:'🕯️' };
  const LEVEL_NAMES = { 1:'Valley of Elah', 2:'Lehi', 3:'Hobah', 4:'The Pit', 5:'Kishon', 6:'Adullam', 7:'Jericho', 8:'Midian', 9:'Den of Lions', 10:'Carmel', 11:'Jerusalem', 12:'The Deep' };
  for (const l of LEVEL_ORDER) if (!LEVEL_NAMES[l.run]) LEVEL_NAMES[l.run] = l.name;

  listEl.textContent = '';
  let prevMetric = null, prevRank = 0;
  sorted.slice(0, 20).forEach((s, i) => {
    // Competition ranking: tied primary metric shares the rank/medal.
    const metric = lbCurrentTab === 'speed' ? s.time : s.kills;
    const rank = metric === prevMetric ? prevRank : i + 1;
    prevMetric = metric; prevRank = rank;
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:10px;padding:9px 10px;border-bottom:1px solid rgba(255,255,255,0.05);' +
      (rank === 1 ? 'background:rgba(255,211,106,0.07);border-radius:7px;' : '');
    const rankEl = document.createElement('span');
    rankEl.style.cssText = 'width:28px;text-align:center;font-weight:bold;' +
      (rank === 1 ? 'color:#ffd36a;font-size:16px;' : rank === 2 ? 'color:#c0c0c0;' : rank === 3 ? 'color:#e0a458;' : 'color:#c9b896;');
    rankEl.textContent = rank <= 3 ? ['🥇', '🥈', '🥉'][rank - 1] : String(rank);
    const emEl = document.createElement('span');
    emEl.style.fontSize = '18px';
    emEl.textContent = HERO_EMOJI[s.hero] || '⚔️';
    const nameEl = document.createElement('span');
    nameEl.style.cssText = 'flex:1;font-size:13px;color:#f3e2c0;font-weight:bold;';
    nameEl.textContent = String(s.name || 'Warrior');
    const lvlEl = document.createElement('span');
    lvlEl.style.cssText = 'font-size:12px;color:#d8c6aa;';
    lvlEl.textContent = LEVEL_NAMES[s.level] || 'Level ' + s.level;
    const statEl = document.createElement('span');
    statEl.style.cssText = 'font-size:12px;color:#ffd36a;font-weight:bold;';
    statEl.textContent = lbCurrentTab === 'speed'
      ? `${Math.floor(s.time / 60)}:${String(s.time % 60).padStart(2, '0')}`
      : i18n(SETTINGS.lang || 'en', 'leaderboard.kills', { count: Number(s.kills || 0).toLocaleString() });
    row.setAttribute('aria-label', `#${rank} ${String(s.name || 'Warrior')}, ${lvlEl.textContent}, ${statEl.textContent}`);
    row.append(rankEl, emEl, nameEl, lvlEl, statEl);
    listEl.appendChild(row);
  });
}

setTimeout(() => {
  const btnLb = $('btn-leaderboard');
  if (btnLb) btnLb.classList.toggle('hidden', !FEATURES.leaderboard); // hidden in HTML until the gate opens
  const btnRealism = $('btn-realism');
  if (btnRealism) btnRealism.classList.toggle('hidden', !FEATURES.realismPreview);
  const lbClose = $('lb-close');
  const lbTabs = document.querySelectorAll('.lb-tab');

  if (btnLb) {
    btnLb.onclick = () => {
      audioInit();
      show('menu', false);
      openLeaderboard();
    };
  }
  if (lbClose) {
    lbClose.onclick = () => {
      show('menu', true); // menu first so focus can restore to btn-leaderboard
      closeHiddenDialog('lb-modal');
    };
  }
  if (lbTabs && lbTabs.length) {
    const selectLbTab = (tab, focus = false) => {
      lbTabs.forEach(t => {
        const on = t === tab;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        t.style.background = on ? 'rgba(255,211,106,0.12)' : 'rgba(255,255,255,0.03)';
        t.style.borderColor = on ? 'rgba(220,170,80,0.35)' : 'rgba(255,255,255,0.1)';
        t.style.color = on ? '#ffd36a' : '#a09070';
      });
      lbCurrentTab = tab.dataset.tab;
      const panel = $('lb-list');
      if (panel) panel.setAttribute('aria-labelledby', tab.id);
      if (focus) tab.focus({ preventScroll: true });
      fetchLeaderboard();
    };
    lbTabs.forEach((tab, i) => {
      tab.onclick = () => selectLbTab(tab);
      tab.onkeydown = (e) => {
        let j = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % lbTabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + lbTabs.length) % lbTabs.length;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = lbTabs.length - 1;
        if (j !== null) { e.preventDefault(); e.stopPropagation(); selectLbTab(lbTabs[j], true); }
      };
    });
  }
}, 320);




// ====================================================================================================
// COMBAT OVERHAUL: PARRYING, POSTURE BREAK, CINEMATIC EXECUTIONS & TARGET LOCK-ON
// ====================================================================================================

let LOCKED_TARGET = null;
let LOCK_RETICLE = null;
let _autoLockSuppressUntil = 0;

function getLockReticle() {
  if (!LOCK_RETICLE) {
    const geo = new THREE.RingGeometry(0.32, 0.42, 4);
    geo.rotateZ(Math.PI / 4);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd36a, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
    LOCK_RETICLE = new THREE.Mesh(geo, mat);
    scene.add(LOCK_RETICLE);
  }
  return LOCK_RETICLE;
}

function setLockedTarget(e, announce = false) {
  LOCKED_TARGET = e || null;
  const bLock = $('b-lock'); if (bLock) { bLock.classList.toggle('locked', !!LOCKED_TARGET); bLock.setAttribute('aria-pressed', String(!!LOCKED_TARGET)); } if (!LOCKED_TARGET && LOCK_RETICLE) LOCK_RETICLE.visible = false;
  if (announce && LOCKED_TARGET) { toastText(tx('toast.targetLocked', 'TARGET LOCKED: ' + (LOCKED_TARGET.kind || 'ENEMY').toUpperCase(), { kind: (LOCKED_TARGET.kind || 'ENEMY').toUpperCase() }), 1500); SFX.buy(); }
}
function nearestLockCandidate(maxD) {
  const candidates = targets().filter(e => isLockable(e) && e.pos.distanceTo(P.pos) < maxD);
  candidates.sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos));
  return candidates[0] || null;
}
function toggleLockOn() {
  if (LOCKED_TARGET && isLockable(LOCKED_TARGET)) {
    setLockedTarget(null);
    _autoLockSuppressUntil = now() + 5; // manual release wins over auto-lock briefly
    toastText(tx('toast.lockOff', 'LOCK-ON DISENGAGED'), 1200);
  } else {
    _autoLockSuppressUntil = 0;
    const candidate = nearestLockCandidate(28);
    if (candidate) setLockedTarget(candidate, true);
    else toastText(tx('toast.noTarget', 'NO TARGET IN RANGE'), 1200);
  }
}

function startParry() {
  P.state = 'parry';
  P.st = 0;
  P.parryWindow = (STATS().parryWindow || 240) / 1000; // 240ms base; Shield of Faith widens to 280ms
  P.atkDur = 0.44;
  P.play('Sword_Idle', { loop: false, ts: 2.2, restart: true, fade: 0.04 });
  SFX.swoosh();
  flashAt(P.pos.clone().setY(P.pos.y + 1.2), 0.9, 0.14, 0xffd700);
}

function handlePerfectParry(from) { G.parries=(G.parries||0)+1; if(G.isEndless&&(G._waveScoreParries||0)<12){G._waveScoreParries=(G._waveScoreParries||0)+1;G.scoreParries=(G.scoreParries||0)+1;} cvOnParry(); // §77 parry score capped per wave (one-enemy loop)
  SFX.parry();
  SFX.heavyDeflect && SFX.heavyDeflect();
  shake(0.55);
  hitstop(0.12); // 120ms Sekiro-grade freeze frame
  hurtFlash(0.25);
  bloomPulse(1.5, 0.4);

  // Spark explosion along deflection tangent
  const contact = P.pos.clone().add(from).multiplyScalar(0.5).setY(P.pos.y + 1.25);
  flashAt(contact, 3.6, 0.4, 0xffe880);
  const deflNorm = P.pos.clone().sub(from).setY(0).normalize();
  sparks(contact, 24, 1.6, deflNorm);
  puff(contact, 1.6, 0.5, new THREE.Vector3(0, 2.2, 0));

  dmgText(P.headPos(tmpV), 'DEFLECTED!', 'parry'); soundCaption('caption.parry'); unlockFeat('parry_master');
  gainSpirit(22); // rewarding deflect

  // Find attacking enemy in radius and shatter their poise!
  const attacker = targets().filter(e => e.alive && !e.isBoss && !e.growthBoss && e.state === 'attack' && from && e.pos.distanceTo(from) < 0.75 && e.pos.distanceTo(P.pos) < 3.5).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos))[0]; // §63 punish the actual melee attacker, never a bystander (projectile parries punish nobody)
  if (attacker) {
    attacker.poise = Math.max(0, (attacker.poise ?? attacker.maxPoise) - 55);
    const pushDir = attacker.pos.clone().sub(P.pos).setY(0).normalize();
    attacker.vel.addScaledVector(pushDir, 9);
    attacker.state = 'hit';
    attacker.st = 0;
    attacker.stun = 1.3;
    attacker.play('Hit_Chest', { loop: false, restart: true, ts: 0.55 });

    if (attacker.poise <= 0 && !G.nonCombat) {
      triggerPostureBreak(attacker);
    }
  }

  // Next attack is guaranteed counter-critical
  P.counterCrit = 2.0;
  P.state = 'idle'; // instant recovery for immediate counter-attack
}

function triggerPostureBreak(e) { if (!e || e.isBoss || e.growthBoss) return; bloomPulse(0.9, 0.5); godRayPulse(0.08);
  releaseAttackToken(e);
  e.poise = 0;
  e.vulnerable = true;
  e.vulnerableT = 4.5;
  e.state = 'hit';
  e.st = 0;
  e.stun = 4.5;
  if (e.play) e.play('Death01', { loop: false, ts: 0.22, restart: true });
  SFX.shatter();
  SFX.shofar();
  shake(0.45);
  flashAt(e.pos.clone().setY(e.pos.y + 1.4), 3.5, 0.5, 0xffd700);
  {const execLabel=_lastInputKind==='gamepad'?PAD_BUTTON_LABELS[SETTINGS.padRemap?.execute??3]:(isTouch&&_lastInputKind!=='keyboard'?null:String(SETTINGS.remap?.execute||'KeyX').replace('Key','').replace('Space','SPACE').replace('Arrow',''));dmgText(e.headPos(new THREE.Vector3()), execLabel?tx('dmg.vulnerableExecute',`VULNERABLE · [${execLabel}] EXECUTE`,{key:execLabel}):tx('dmg.vulnerable','VULNERABLE · EXECUTE'), 'crit');} /* §76 label follows remap/input kind, not hard-coded [X] */ soundCaption('caption.executeReady'); announceSr('announce.executeReady',{},true);
}

function tryTrainingExecute() {
  // §74 dummy execution: resets the dummy, stays in the hub, grants
  // no kills/spoils/Spirit (training only).
  const d = (typeof ADULLAM !== 'undefined' && ADULLAM) ? ADULLAM.dummy : null;
  if (!d || !d.alive || !d.vulnerable || d.pos.distanceTo(P.pos) >= 3.4) return false;
  d.vulnerable = false; d.vulnerableT = 0; d.poise = d.maxPoise; d.state = 'idle'; d.stun = 0; d.st = 0; d.warned = false; d.struck = false;
  if (d.arm) d.arm.rotation.z = Math.PI / 2;
  P.yaw = Math.atan2(d.pos.x - P.pos.x, d.pos.z - P.pos.z);
  P.play('Sword_Attack', { loop: false, ts: 1.15, restart: true });
  shake(0.6); hitstop(0.16);
  flashAt(d.pos.clone().setY(1.4), 4.5, 0.45, 0xffffff);
  SFX.clang && SFX.clang(); if (SFX.execute) SFX.execute();
  dmgText(d.headPos(new THREE.Vector3()), 'CRITICAL EXECUTION', 'execute');
  comboHit();
  const bExec = $('b-exec'); if (bExec) bExec.classList.add('hidden');
  return true;
}
function tryExecute() {
  if (!P || P.hp <= 0 || P.state === 'dead' || P.bound) return false; // §80 direct gamepad path bypassed idle/move queue and resurrected the dead
  if (G.phase === 'adullam') return (P.state === 'idle' || P.state === 'move') && tryTrainingExecute();
  if (G.phase !== 'play' || G.nonCombat || (P.state !== 'idle' && P.state !== 'move')) return false;
  const vulnEnemy = targets().find(e => e.alive && !e.isBoss && !e.growthBoss && e.vulnerable && e.pos.distanceTo(P.pos) < 3.4);
  if (vulnEnemy) {
    triggerExecution(vulnEnemy);
    return true;
  }
  return false;
}

async function triggerExecution(e) { bloomPulse(1.6, 1.2); godRayPulse(0.22);
  if (!e || !e.alive || P.state === 'execute') return;
  P.state = 'execute';
  P.st = 0;
  G.phase = 'cine';
  document.body.classList.add('cine');

  // Slow motion dramatic pacing
  G.slow = 0.2;
  G.slowT = 1.3;

  // Face each other
  const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z;
  P.yaw = Math.atan2(dx, dz);
  e.yaw = Math.atan2(-dx, -dz);

  // Cinematic dynamic camera framing
  const mid = P.pos.clone().add(e.pos).multiplyScalar(0.5);
  const camOffset = new THREE.Vector3(-Math.sin(P.yaw + 0.8) * 3.4, 1.5, -Math.cos(P.yaw + 0.8) * 3.4);
  G.cine = {
    pos: mid.clone().add(camOffset),
    look: mid.clone().setY(mid.y + 1.2),
    snap: true
  };

  P.play('Sword_Attack', { loop: false, ts: 1.15, restart: true });
  SFX.roar();
  SFX.swing();

  await sleep(360);
  if(!e.alive){G.cine=null;G.slow=1;document.body.classList.remove('cine');if(G.phase==='cine')G.phase='play';P.state='idle';return;}

  // Lethal impact
  shake(0.95);
  hitstop(0.22); // 220ms God of War execution freeze frame
  flashAt(e.pos.clone().setY(e.pos.y + 1.2), 5.5, 0.5, 0xffffff);
  hurtFlash(0.45);
  bloomPulse(2.4, 0.8);
  SFX.clang();
  SFX.execute();
  SFX.boneCrunch && SFX.boneCrunch();
  SFX.fleshGore && SFX.fleshGore();

  const strikeDir = new THREE.Vector3(dx, 0, dz).normalize();
  blood(e.headPos(new THREE.Vector3()), strikeDir, 28, 1.4);
  puff(e.pos.clone().setY(e.pos.y + 1), 2.2, 0.6, new THREE.Vector3(0, 2, 0));

  const execQuotes = {
    jael: '“She smote off his head, when she had pierced and stricken through his temples.” — Judges 5:26',
    david: '“David took his sword, and slew him, and cut off his head therewith.”',
    samson: '“With the jawbone of an ass, heaps upon heaps!”',
    benaiah: '“Plucked the spear out of the Egyptian’s hand, and slew him!”',
    joshua: '“Shout; for the LORD hath given you the city!”',
    gideon: '“The sword of the LORD, and of Gideon!”',
    elijah: '“The LORD, he is the God!”',
    hezekiah: '“The angel of the LORD smote the camp!”',
    jonah: '“Salvation is of the LORD!”'
  };
  const heroKey = (ORD(LEVEL) && ORD(LEVEL).key) || 'david';
  const execText = execQuotes[heroKey] || 'Great victory wrought!';
  toast(`<b>EXECUTION!</b> <i>${execText}</i>`, 4200);
  dmgText(e.headPos(new THREE.Vector3()), 'CRITICAL EXECUTION', 'execute');

  // Kill through the normal path: kill count, covenant/relic onKill,
  // attack-token release, spoil drops and Lehi hook all fire.
  e.vulnerable = false;
  e.hp = 0;
  killEnemy(e);

  comboHit();
  gainSpirit(25); // + killEnemy's 10 = 35 total

  // Execute button on touch
  const bExec = $('b-exec');
  if (bExec) bExec.classList.add('hidden');

  await sleep(700);

  // Restore camera & gameplay
  G.cine = null;
  G.slow = 1;
  document.body.classList.remove('cine');
  G.phase = 'play';
  P.state = 'idle';
}

function updateCombatOverhaul(dt) {
  // Auto lock-on: acquire nearest, retarget on death/range, respect a
  // manual release for five seconds. Silent (button state shows it).
  if (LOCKED_TARGET && (!isLockable(LOCKED_TARGET) || LOCKED_TARGET.pos.distanceTo(P.pos) > 34)) setLockedTarget(null);
  if (!LOCKED_TARGET && SETTINGS.autoLock && G.phase === 'play' && !G.paused && !G.cine && G.stage !== 'escape' && now() >= _autoLockSuppressUntil) {
    const candidate = nearestLockCandidate(22);
    if (candidate) setLockedTarget(candidate);
  }
  // Update Lock-on Reticle
  if (LOCKED_TARGET && isLockable(LOCKED_TARGET)) {
    const r = getLockReticle();
    r.visible = true;
    r.position.set(LOCKED_TARGET.pos.x, LOCKED_TARGET.pos.y + 2.4 * (LOCKED_TARGET.scale || 1), LOCKED_TARGET.pos.z);
    r.quaternion.copy(camera.quaternion);
    r.rotation.z += dt * 2.2;
    // Auto strafe yaw to face target when moving or attacking
    if (P.state === 'attack' || P.state === 'move') {
      P.yaw = turnTo(P.yaw, Math.atan2(LOCKED_TARGET.pos.x - P.pos.x, LOCKED_TARGET.pos.z - P.pos.z), dt * 14);
    }
  } else if (LOCK_RETICLE) {
    LOCK_RETICLE.visible = false;
    if (LOCKED_TARGET) setLockedTarget(null);
  }

  // Update Vulnerable Enemy Timers & Touch Execute Button
  let anyVuln = false;
  for (const e of targets()) {
    if (e.alive && e.vulnerable) {
      e.vulnerableT -= dt;
      if (e.vulnerableT <= 0) {
        e.vulnerable = false;
        e.poise = e.maxPoise;
        e.state = 'chase';
        e.stun = 0;
      } else {
        if (P.pos.distanceTo(e.pos) < 3.4) anyVuln = true;
      }
    }
  }

  const bExec = $('b-exec');
  if (bExec) bExec.classList.toggle('hidden', !anyVuln);
}



boot().catch((e) => { console.error(e); captureLocalError('boot',e); showRecovery({key:'recovery.bootFailed',fallback:'Could not load ELAH v'+BUILD_VERSION+': '+e.message,params:{version:BUILD_VERSION,error:e.message},retryKey:'recovery.retry',retryFallback:'RETRY',report:()=>bootReportText()}); });




// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PILLAR 5: CAVE OF ADULLAM HUB (1 Samuel 22:1–2)
// Walkable 3D Sanctum: Training Dummy, War Map Table, Anointing Altar,
// Covenant Shrine, and Gathered Mighty Men Advisors.
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const hgtAdullam = (x, z) => Math.sin(x * 0.12) * 0.12 + Math.cos(z * 0.12) * 0.12;

function buildAdullam() {
  ADULLAM = {
    dummy: null,
    dummyTimer: 0,
    dummyParryPrompt: false,
    zones: [],
    advisors: []
  };

  // 1. Cavern Floor & Vaulted Limestone Ceiling
  const floorG = new THREE.PlaneGeometry(52, 52, 36, 36).rotateX(-Math.PI / 2);
  const pos = floorG.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, hgtAdullam(x, z));
  }
  floorG.computeVertexNormals();
  const floorM = new THREE.Mesh(floorG, new THREE.MeshStandardMaterial({ color: 0x3d2c1e, roughness: 0.85, metalness: 0.1 }));
  floorM.receiveShadow = true; W.add(floorM);

  // Irregular Cave Enclosure (Rock Walls)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x2e2016, roughness: 0.95, side: THREE.BackSide });
  const domeG = new THREE.SphereGeometry(26, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1.05, 0.65, 1.05);
  const dome = new THREE.Mesh(domeG, wallMat);
  dome.position.set(0, -0.5, 0); W.add(dome);

  // Stalactites and Stalagmites
  const coneG = new THREE.ConeGeometry(0.55, 3.8, 7);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + Math.random() * 0.3;
    const r = 16 + Math.random() * 7;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    // Stalactite hanging from ceiling
    const stTop = new THREE.Mesh(coneG, wallMat);
    stTop.position.set(x, 14.5 - Math.random() * 2, z);
    stTop.rotation.x = Math.PI;
    W.add(stTop);
    // Stalagmite on ground
    if (i % 2 === 0) {
      const stBot = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.4, 6), wallMat);
      stBot.position.set(x * 0.9, hgtAdullam(x * 0.9, z * 0.9) + 1.2, z * 0.9);
      W.add(stBot);
      COL.push({ x: x * 0.9, z: z * 0.9, r: 0.6 });
    }
  }

  // Natural Rock Pillars
  const pillarG = new THREE.CylinderGeometry(1.2, 1.5, 14, 8);
  for (const [px, pz] of [[-12, -8], [12, -8], [-10, 10], [11, 9]]) {
    const pil = new THREE.Mesh(pillarG, wallMat);
    pil.position.set(px, 6.8, pz);
    W.add(pil);
    COL.push({ x: px, z: pz, r: 1.4 });
    // Torch on pillar
    const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.6, 5).translate(0, 0.8, 0), MAT.wood);
    torch.position.set(px + (px > 0 ? -1.3 : 1.3), 1.8, pz);
    W.add(torch);
    addFire(torch.position.x, 3.3, torch.position.z, 0.45);
  }

  // 2. Campfires with Logs & Lighting
  const fires = [[0, 0, 1.35], [-7, 6, 0.85], [7, 6, 0.85]];
  for (const [fx, fz, fs] of fires) {
    const fy = hgtAdullam(fx, fz);
    addFire(fx, fy + 0.1, fz, fs);
    const logs = new THREE.Mesh(
      mergeGeometries([0, 1, 2].map(i => new THREE.CylinderGeometry(0.07, 0.08, 1.0 * fs, 5).rotateZ(Math.PI / 2).rotateY(i * 1.05).translate(0, 0.1, 0).toNonIndexed())),
      new THREE.MeshLambertMaterial({ color: 0x24140c, emissive: 0x4a1805 })
    );
    logs.position.set(fx, fy, fz);
    W.add(logs);
    COL.push({ x: fx, z: fz, r: 0.8 * fs });
    const pl = new THREE.PointLight(0xff9438, 55 * fs, 22, 2);
    pl.position.set(fx, fy + 1.2, fz);
    W.add(pl);
  }

  // Heavenly Shaft of Light onto the Prayer Altar
  const shaftG = new THREE.CylinderGeometry(1.8, 3.2, 18, 16, 1, true);
  shaftG.translate(0, 9, 0);
  const shaftMat = new THREE.MeshBasicMaterial({ color: 0xffdfa0, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const shaft = new THREE.Mesh(shaftG, shaftMat);
  shaft.position.set(0, 0, -9.5);
  shaft.rotation.x = 0.15;
  W.add(shaft);

  // 3. Interactive Zone 1: The War Map Table of Canaan
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.28, 2.4), new THREE.MeshStandardMaterial({ color: 0x5a4430, roughness: 0.8 }));
  tableTop.position.set(-6, 0.95, -4.5);
  const tableLegs = new THREE.Mesh(
    mergeGeometries([[-1.5, -0.9], [1.5, -0.9], [-1.5, 0.9], [1.5, 0.9]].map(([lx, lz]) => new THREE.CylinderGeometry(0.12, 0.15, 0.95, 6).translate(lx, 0.48, lz).toNonIndexed())),
    new THREE.MeshStandardMaterial({ color: 0x3d281a })
  );
  tableLegs.position.set(-6, 0, -4.5);
  W.add(tableTop); W.add(tableLegs);
  COL.push({ x: -6, z: -4.5, r: 1.8 });

  // Map parchment on table
  const mapParchment = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd8c298 }));
  mapParchment.position.set(-6, 1.1, -4.5);
  W.add(mapParchment);

  // 4. Interactive Zone 2: Anointing Stone (Upgrades)
  const altarBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 0.9, 12), new THREE.MeshStandardMaterial({ color: 0x6e5842, roughness: 0.7 }));
  altarBase.position.set(0, 0.45, -9.5);
  const oilHorn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.8, 8).rotateZ(0.6).translate(0, 0.95, 0), smat(0xe8b848, 0.3, 0.9));
  oilHorn.position.set(-0.4, 0.9, -9.5);
  W.add(altarBase); W.add(oilHorn);
  COL.push({ x: 0, z: -9.5, r: 1.6 });

  // 5. Interactive Zone 3: Covenant Ark / Shrine
  const arkBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.3), smat(0xd4af37, 0.25, 0.9));
  arkBox.position.set(-8, 0.65, 5.5);
  W.add(arkBox);
  COL.push({ x: -8, z: 5.5, r: 1.5 });

  // 6. Interactive Zone 4: Combat Training Dummy
  const dummyPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.1, 8), MAT.wood);
  dummyPost.position.set(6.5, 1.05, -3.5);
  const dummyTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.7, 8), new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.9 }));
  dummyTorso.position.set(6.5, 1.5, -3.5);
  const dummyHelm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), MAT.bronze);
  dummyHelm.position.set(6.5, 2.05, -3.5);
  const dummyShield = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12).rotateX(Math.PI / 2), MAT.bronze);
  dummyShield.position.set(6.0, 1.45, -3.2);

  // Weapon arm for swinging practice
  const dummyArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 6).rotateZ(Math.PI / 2).translate(0.45, 0, 0), MAT.wood);
  dummyArm.position.set(6.5, 1.65, -3.5);

  const dummyGroup = new THREE.Group();
  dummyGroup.add(dummyPost); dummyGroup.add(dummyTorso); dummyGroup.add(dummyHelm); dummyGroup.add(dummyShield); dummyGroup.add(dummyArm);
  W.add(dummyGroup);
  COL.push({ x: 6.5, z: -3.5, r: 1.2 });

  ADULLAM.dummy = {
    group: dummyGroup,
    arm: dummyArm,
    x: 6.5, z: -3.5,
    hp: 100, maxHp: 100,
    poise: 100, maxPoise: 100,
    alive: true,
    state: 'idle',
    st: 0,
    scale: 1,
    isBoss: false,
    pos: new THREE.Vector3(6.5, 0, -3.5),
    play: () => {},
    headPos: (v) => v.set(6.5, 2.05, -3.5)
  };

  // Register all interactive zones
  ADULLAM.zones = [
    {
      id: 'table',
      name: 'WAR MAP OF CANAAN',
      desc: tx('adullam.zone.table.desc','Select and launch an unlocked campaign battle across the Holy Land.'),
      pos: new THREE.Vector3(-6, 0, -4.5),
      dist: 3.2,
      action: () => { clearGameplayInput(); G.phase = 'title'; show('title'); renderTitle(); } // §83 level select is not Adullam gameplay behind a screen
    },
    {
      id: 'altar',
      name: 'ANOINTING STONE',
      desc: tx('adullam.zone.altar.desc','Forge bronze armor and upgrade divine abilities.'),
      pos: new THREE.Vector3(0, 0, -9.5),
      dist: 3.0,
      action: async () => { await upgradePanel({key:'upgrade.returnCave',fallback:'RETURN TO CAVE'}); }
    },
    {
      id: 'ark',
      name: 'COVENANT SHRINE',
      desc: tx('adullam.zone.ark.desc','Commune with the Almighty and choose your active covenant vow.'),
      pos: new THREE.Vector3(-8, 0, 5.5),
      dist: 3.2,
      action: async () => { await covenantPanel({ grantRunCoins: false, shrine: true }); } // §66 shrine vow is consumed by the next run; coins come at run start
    },
    {
      id: 'dummy',
      name: 'TRAINING DUMMY (PHILISTINE TARGET)',
      desc: tx('adullam.zone.dummy.desc','Train Sekiro-style deflection timing, executions, and weapon combos.'),
      pos: new THREE.Vector3(6.5, 0, -3.5),
      dist: 3.5,
      action: () => {
        {const key=String(SETTINGS.remap.parry||'KeyF').replace('Key','');toastText(tx('toast.trainingParry',`TRAINING: Watch for the gold flash, then tap PARRY (or press ${key}) to deflect!`,{key}), 3200);}
      }
    }
  ];

  // 7. Advisors: Moses, Jonathan, Josheb-basshebeth
  const advData = [
    {
      id: 'moses', name: 'MOSES · THE LAWGIVER',
      pos: new THREE.Vector3(5.0, 0, 5.5), yaw: -2.2,
      look: 'moses',
      verse: '"The LORD shall fight for you, and ye shall hold your peace."',
      ref: 'Exodus 14:14 (KJV)'
    },
    {
      id: 'jonathan', name: 'JONATHAN · COVENANT BROTHER',
      pos: new THREE.Vector3(-4.5, 0, 7.5), yaw: 0.8,
      look: 'samson', // heroic noble look
      verse: '"Fear not: for the hand of Saul my father shall not find thee; and thou shalt be king over Israel, and I shall be next unto thee."',
      ref: '1 Samuel 23:17 (KJV)'
    },
    {
      id: 'josheb', name: 'JOSHEB · CHIEF OF THE MIGHTY MEN',
      pos: new THREE.Vector3(8.5, 0, 1.5), yaw: -1.6,
      look: 'davidking',
      verse: '"He lifted up his spear against eight hundred, whom he slew at one time."',
      ref: '2 Samuel 23:8 (KJV)'
    },
    {
      id: 'jael', name: 'JAEL · HEROINE OF THE KENITES',
      pos: new THREE.Vector3(-2.2, 0, 8.2), yaw: 0.35,
      look: 'jael',
      verse: '"Blessed above women shall Jael the wife of Heber the Kenite be."',
      ref: 'Judges 5:24 (KJV)'
    }
  ];

  for (const ad of advData) {
    const actor = new Actor(ad.look, 1.0);
    actor.pos.copy(ad.pos); ground(actor); actor.yaw = ad.yaw;
    actor.play('Idle_Loop');
    W.add(actor.obj);
    COL.push({ x: ad.pos.x, z: ad.pos.z, r: 0.9 });
    ADULLAM.zones.push({
      id: ad.id,
      name: ad.name,
      desc: tx('adullam.advisorDesc','Seek wise counsel and spiritual courage.'),
      pos: ad.pos,
      dist: 2.8,
      action: async () => {
        if (ad.id === 'jael') {
          const chooseJael = await card({
            who: 'JAEL · HEROINE OF THE KENITES',
            text: tx('adullam.jaelText','“She put her hand to the nail, and her right hand to the workmen’s hammer; and with the hammer she smote Sisera…”<br><br><b>Weapon:</b> Forged Tent Peg & Workman’s Hammer<br><b>Ability:</b> Lordly Dish of Milk (Area of Effect Sleep)'),
            verse: ad.verse,
            ref: ad.ref,
            btn: tx('adullam.jaelBtn','WALK IN HER STEPS IN THIS CAVE (PLAY AS JAEL HERE)'),
            btn2: tx('adullam.amen','AMEN')
          });
          if (chooseJael) {
            P.remove();
            P = new Actor('jael', 0.98, 'jael');
            P.pos.set(0, 0, 4); ground(P); P.yaw = Math.PI;
            P.play('Idle_Loop');
            setLevelUI();
            toastText(tx('toast.jaelCave','You now fight as Jael in the cave! Campaign battles keep their own hero.'), 3600);
            SFX.shofar && SFX.shofar();
          }
          return;
        }
        await card({
          who: ad.name,
          verse: ad.verse,
          ref: ad.ref,
          text: tx('adullam.counsel','David, in this cave the broken and distressed gather to be forged into God’s mightiest army. Stand steadfast.'),
          btn: tx('adullam.amen','AMEN')
        });
      }
    });
  }

  toastText(tx('adullam.welcome','WELCOME TO THE CAVE OF ADULLAM · SANCTUM OF THE MIGHTY'), 3500); unlockFeat('adullam_sanctum');
}

// Update loop for Adullam Hub
function updateAdullam(dt) {
  const promptEl0 = $('hub-prompt');
  if (!ADULLAM || !P || G.phase !== 'adullam' || (typeof anyUiScreenOpen==='function' && anyUiScreenOpen())) { if(promptEl0){promptEl0.classList.add('hidden');promptEl0.onclick=null;} return; } // §63 never over dialogs/battle

  // 1. Proximity check to interactive zones
  let nearZone = null;
  let minDist = 999;
  for (const z of ADULLAM.zones) {
    const d = P.pos.distanceTo(z.pos);
    if (d < z.dist && d < minDist) {
      minDist = d;
      nearZone = z;
    }
  }

  const promptEl = $('hub-prompt');
  const textEl = $('hp-text');
  if (nearZone) {
    promptEl.classList.remove('hidden');
    textEl.textContent = ['table','altar','ark','dummy'].includes(nearZone.id) ? tx('adullam.zone.'+nearZone.id+'.name',nearZone.name) : nearZone.name; promptEl.setAttribute('aria-label', textEl.textContent);
    const hpKey = promptEl.querySelector('.hp-key'); if (hpKey) hpKey.textContent = SETTINGS.remap.interact.replace('Key', '').replace('Space', '␣').replace('Arrow', '');
    // Handle E key or tap
    if (take('interact') || (IN && IN.q && IN.q.KeyE)) {
      if (IN.q) delete IN.q.KeyE;
      nearZone.action();
    }
  } else {
    promptEl.classList.add('hidden');
  }

  // Click / tap on the prompt element itself
  promptEl.onclick = () => { if (nearZone && ADULLAM && G.phase==='adullam' && !(typeof anyUiScreenOpen==='function' && anyUiScreenOpen())) nearZone.action(); }; // §63 stale closure cannot fire

  // 2. Training Dummy AI Practice Cycle (§74: parry, combos, execution)
  const d = ADULLAM.dummy;
  if (d && d.alive) {
    if (d.vulnerable) {
      d.vulnerableT -= dt;
      d.arm.rotation.z = Math.PI / 2 + 0.9;
      const bExec = $('b-exec');
      if (bExec) bExec.classList.toggle('hidden', P.pos.distanceTo(d.pos) >= 3.4);
      if (d.vulnerableT <= 0) {
        d.vulnerable = false; d.poise = d.maxPoise; d.state = 'idle'; d.stun = 0; d.st = 0; d.warned = false; d.struck = false;
        d.arm.rotation.z = Math.PI / 2;
        if (bExec) bExec.classList.add('hidden');
      }
    } else {
      d.st += dt;
      if (d.st < 3.2) {
        d.warned = false; d.struck = false;
        d.arm.rotation.z = Math.PI / 2;
      } else if (d.st < 3.8) {
        // Telegraph raise; gold flash + PARRY NOW at 3.60 so pressing
        // on the prompt is inside the window at the 3.80 strike
        // (§74: at 3.20 the prompt taught a press that always failed).
        d.arm.rotation.z = Math.PI / 2 + Math.sin((d.st - 3.2) * 10) * 0.4;
        if (d.st >= 3.6 && !d.warned) {
          d.warned = true;
          flashAt(d.pos.clone().setY(2.0), 1.2, 0.25, 0xffd700);
          dmgText(d.pos.clone().setY(2.4), tx('adullam.parryNow','PARRY NOW!'), 'parry');
        }
      } else if (d.st < 4.0) {
        d.arm.rotation.z = Math.PI / 2 - 0.7;
        if (!d.struck) {
          d.struck = true;
          if (P.pos.distanceTo(d.pos) < 2.5) {
            if (P.state === 'parry' && P.st <= (P.parryWindow || 0.24)) {
              handlePerfectParry(d.pos);
              d.poise = Math.max(0, (d.poise ?? d.maxPoise) - 50);
              if (d.poise <= 0) triggerPostureBreak(d); // window stays open (§74)
            } else {
              shake(0.2);
              SFX.clang && SFX.clang();
            }
          }
        }
      } else if (d.st >= 4.5) {
        d.st = 0;
        d.arm.rotation.z = Math.PI / 2;
      }
    }
  }
}

// Function to enter the Cave of Adullam Hub directly
async function enterAdullam(fromWin = false) {
  if(!fromWin)abandonEconomy(); // §65 abandon=death rollback
  expireJoshuaBonus();
  bumpFlow(); armBackSentinel(); startEndlessHorde._urlChallengeUsed=true; exitEndless(); clearBiomeOverlay();
  audioInit();
  show('menu', false);
  show('title', false);
  hideRunDialogs();

  // Full combat teardown: abandoned enemies/boss/projectiles must not
  // keep simulating in the sanctuary (reproduced §49).
  clearDead(); if (G.boss) { G.boss.remove(); if (G.boss.marker) scene.remove(G.boss.marker); G.boss = null; }
  for (const b of (G.extraBosses || [])) { b.remove(); if (b.marker) scene.remove(b.marker); } G.extraBosses = [];
  clearCaptives(); clearAllies(); escClear(); cineClear(); clearChariots(); if (typeof clearObjectiveRing === 'function') clearObjectiveRing(); if (G.jawItem) { scene.remove(G.jawItem.m); scene.remove(G.jawItem.gl); G.jawItem.m.geometry.dispose(); G.jawItem.gl.material.dispose(); G.jawItem = null; } if (typeof CARMEL !== 'undefined' && CARMEL && CARMEL.ahabChariot) { CARMEL.ahabChariot.remove(); CARMEL.ahabChariot = null; }
  for (const x of spoils) { x.live = false; x.count = 0; x.m.visible = false; }
  for (const x of arrows) { x.life = 0; x.m.visible = false; }
  for (const x of stones) { x.life = 0; x.hostile = false; x.m.visible = false; }
  G.angel = null; if (typeof ANGEL !== 'undefined' && ANGEL) ANGEL.obj.visible = false; if (typeof FX !== 'undefined' && FX.pillar) FX.pillar.visible = false;
  G.fin = null; G.stage = null; G.objective = null; G.growthBossRef = null; G.nonCombat = false; G.slow = 1; G.slowT = 0; G.hitstop = 0; prompt('');
  document.body.classList.remove('cine','escape','vision','dark');
  LEVEL = 1;
  UPG = UPG1; if (!fromWin && (G.phase==='title'||G.phase==='menu'||(G.coins === 0 && G.armour === 0 && !Object.values(G.up).some(v => v > 0)))) { G.coins = SAVE.coins; G.armour = SAVE.armour; G.up = Object.assign(UP0(), SAVE.up); }
  buildWorld('adullam', true);
  makeHero(); setLevelUI(); // §79 hub labels follow David, not the previous mode/Jael
  P.pos.set(0, 0, 4);
  ground(P);
  P.yaw = Math.PI;

  G.phase = 'adullam';
  $('hud').classList.remove('hidden');
  $('boss-wrap').classList.add('hidden');
  $('wave').textContent = tx('adullam.sanctum','SANCTUM · CAVE OF ADULLAM (1 SAMUEL 22:1)');
  updateRelicHUD && updateRelicHUD();

  // ── First-visit: cinematic pull to the Anointing Stone + Forge card ──
  const isFirstVisit = !SAVE.done || !SAVE.done['adullam_forge'];
  if (isFirstVisit) { // returning from later wins enters the hub directly
    // Mark as visited
    if (SAVE.done) SAVE.done['adullam_forge'] = true;
    writeSave();

    // Brief pause for scene to settle, then cinematic pan to altar
    await sleep(900);
    P.state = 'cine';
    // Altar is at (0, 0, -9.5) — pull camera from behind player toward it
    G.cine = {
      pos: new THREE.Vector3(0, 2.8, -4.0),
      look: new THREE.Vector3(0, 1.1, -9.5),
      snap: false
    };

    // Scripture card — The Forge of Israel
    await card({
      who: tx('adullam.forgeWho','THE FORGE OF ISRAEL'),
      verse: '"And David took the gold that was brought to him… and brought it to Jerusalem. And Hiram was full of wisdom and understanding and cunning to work all works in brass. And he came to king Solomon, and wrought all his work."',
      ref: '1 Kings 7:13–14 (KJV)',
      text: tx('adullam.forgeText','The Anointing Stone holds the spoils of Elah. Spend your coins and armour shards to forge bronze armour, strengthen your sling, and temper your staff. Each upgrade carries into every battle.'),
      btn: tx('adullam.forgeBtn','⚒️ FORGE YOUR WEAPONS')
    });

    // Clear cinematic, let player roam
    G.cine = null;
    P.state = 'idle';
    P.pos.set(0, 0, 4);
    ground(P);
    P.yaw = Math.PI;

    // Open upgrade panel positioned at the Anointing Stone
    await upgradePanel({key:'upgrade.returnCave',fallback:'RETURN TO CAVE'});

    // After forging, play a short Shofar triumph and resume sanctum
    SFX.shofar && SFX.shofar();
    toastText(tx('toast.weaponsForged','⚒️ WEAPONS FORGED · Explore the Cave of Adullam'), 3000);
  }
}

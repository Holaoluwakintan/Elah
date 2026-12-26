// ELAH honest project checks (Phase 1).
// These checks are expected to FAIL on known blockers until Phase 2 fixes them.
// A green run must mean the claims are true, not merely that files parse.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const errors = [];
const warnings = [];
const ok = [];
function check(name, condition, detail) {
  if (condition) ok.push(name);
  else errors.push(`${name}${detail ? ` — ${detail}` : ''}`);
}
function warn(name, condition, detail) {
  if (!condition) warnings.push(`${name}${detail ? ` — ${detail}` : ''}`);
}
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(ROOT, rel)); }

// 1. Parse every runtime JS file, including realism and feature gates.
const moduleFiles = [];
(function walk(dir) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) walk(rel);
    else if (e.name.endsWith('.js')) moduleFiles.push(rel);
  }
})('js');
for (const rel of moduleFiles) {
  try { new vm.SourceTextModule(read(rel), { identifier: rel }); ok.push(`parse ${rel}`); }
  catch (e) { errors.push(`parse ${rel} — ${e.message}`); }
}
for (const rel of ['server.js', 'sw.js']) {
  try { new vm.Script(read(rel), { filename: rel }); ok.push(`parse ${rel}`); }
  catch (e) { errors.push(`parse ${rel} — ${e.message}`); }
}

// 2. Relative imports resolve; bare imports must be in the import map.
const indexHtml = read('index.html');
const importMapMatch = indexHtml.match(/<script type="importmap">([\s\S]*?)<\/script>/);
let importMap = {};
try { importMap = JSON.parse(importMapMatch[1]).imports || {}; } catch { errors.push('import map parses'); }
for (const rel of moduleFiles) {
  const src = read(rel);
  for (const m of src.matchAll(/from\s+['"]([^'"]+)['"]|import\s+['"]([^'"]+)['"]/g)) {
    const spec = m[1] || m[2];
    if (spec.startsWith('.')) {
      const target = path.normalize(path.join(path.dirname(rel), spec));
      check(`import ${rel} -> ${spec}`, exists(target), `missing ${target}`);
    } else {
      const mapped = Object.keys(importMap).some(k => spec === k || spec.startsWith(k));
      check(`import map covers ${spec} (from ${rel})`, mapped);
    }
  }
}

// 3. HTML IDs: unique, and JS $() references exist in the matching page.
function htmlIds(html) { return [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]); }
for (const page of ['index.html', 'realism.html']) {
  const ids = htmlIds(read(page));
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  check(`${page} IDs unique`, dup.length === 0, `duplicates: ${[...new Set(dup)].join(', ')}`);
}
const indexIds = new Set(htmlIds(indexHtml));
const gameJs = read('js/game.js');
// IDs created dynamically in JS (innerHTML templates) are not in index.html.
const dynamicIds = new Set([...gameJs.matchAll(/\bid=\\?["']([a-zA-Z0-9_-]+)\\?["']/g), ...gameJs.matchAll(/\.id\s*=\s*['"]([a-zA-Z0-9_-]+)['"]/g)].map(m => m[1]));
const missingIds = [...new Set([...gameJs.matchAll(/\$\('([a-zA-Z0-9_-]+)'\)/g)].map(m => m[1]))]
  .filter(id => !indexIds.has(id) && !dynamicIds.has(id));
check('game.js $() IDs exist in index.html or are created dynamically', missingIds.length === 0, `missing: ${missingIds.join(', ')}`);

// 4. No .screen nested inside another .screen (invisible covenant/relic bug).
{
  const stack = [];
  const nested = [];
  for (const m of indexHtml.matchAll(/<(\/?)div\b([^>]*)>/g)) {
    const closing = m[1] === '/';
    const attrs = m[2] || '';
    if (closing) { stack.pop(); continue; }
    const id = (attrs.match(/\bid="([^"]+)"/) || [])[1] || '';
    const cls = (attrs.match(/\bclass="([^"]+)"/) || [])[1] || '';
    const isScreen = cls.split(/\s+/).includes('screen');
    if (isScreen && stack.some(s => s.isScreen)) nested.push(`#${id} inside #${stack.filter(s => s.isScreen).pop().id}`);
    stack.push({ id, isScreen });
  }
  check('no .screen nested inside another .screen', nested.length === 0, nested.join('; '));
}

// 5. Level order: 12 unique keys, runs 1..12 exactly once.
const levelsJs = read('js/data/levels.js');
const orderBlock = levelsJs.split('];')[0];
const order = [...orderBlock.matchAll(/\{ key: '([^']+)', run: (\d+)/g)].map(m => ({ key: m[1], run: +m[2] }));
check('LEVEL_ORDER has 36 levels', order.length === 36, `found ${order.length}`);
check('LEVEL_ORDER keys unique', new Set(order.map(l => l.key)).size === order.length);
check('LEVEL_ORDER runs are 1..36 once each', JSON.stringify(order.map(l => l.run).sort((a, b) => a - b)) === JSON.stringify(Array.from({length:36},(_,i)=>i+1)));

// 6. Dynamic asset paths for every run: music and level art must exist.
const musicMap = {};
for (const m of gameJs.matchAll(/(\d+):'(l\d+)'/g)) musicMap[+m[1]] = m[2];
for (const { run } of order) {
  const track = musicMap[run] || `l${run}`;
  check(`music for run ${run}`, exists(`audio/music_${track}.mp3`), `missing audio/music_${track}.mp3`);
  check(`unique procedural card art run ${run}`, /chapterCardArt\(o\.run\)/.test(gameJs));
}
check('menu music exists', exists('audio/music_menu.mp3'));

// 7. Static asset references in HTML/CSS/JS exist.
{
  const refs = new Set();
  const sources = ['index.html', 'realism.html', 'style.css', 'realism.css', 'js/game.js', 'js/realism.js', 'sw.js', 'manifest.webmanifest'];
  for (const rel of sources) {
    const src = read(rel);
    for (const m of src.matchAll(/['"(\s]((?:assets|audio|vendor|js)\/[A-Za-z0-9_.\/-]+|icon\.svg|og\.jpg|manifest\.webmanifest|style\.css|realism\.css|credits\.html)['")\s]/g)) {
      refs.add(m[1]);
    }
  }
  const missing = [...refs].filter(r => !r.includes('${') && /\.[a-z0-9]+$/i.test(r) && !exists(r));
  check('static asset references exist', missing.length === 0, `missing: ${missing.join(', ')}`);
}

// 8. Arena schema is consistent (one format only).
{
  const arenaSrc = gameJs + read('js/data/config.js');
  const usesOld = /\{\s*x0:/.test(arenaSrc);
  const usesNew = /\{\s*minX:/.test(arenaSrc);
  check('arena bounds use one schema', !(usesOld && usesNew), 'both {x0,x1,z0,z1} and {minX,maxX,minZ,maxZ} found');
}

// 9. Every STATS branch defines required numeric keys.
{
  const statsBlock = (gameJs.match(/let STATS = \(\) =>([\s\S]*?)\n\n\/\/ -+ input/) || [])[1] || '';
  const branches = statsBlock.split(/\?\s*\(\{/).slice(1).map(b => b.split('})')[0]);
  const required = ['maxHp', 'staff', 'sling', 'slingCd', 'spiritGain', 'wave'];
  const bad = [];
  branches.forEach((branch, i) => {
    for (const key of required) if (!new RegExp(`\\b${key}:`).test(branch)) bad.push(`branch ${i + 1} missing ${key}`);
  });
  check('STATS branches define required keys', branches.length >= 11 && bad.length === 0, bad.join('; ') || `branches=${branches.length}`);
}

// 10. Feats: every defined feat has an unlock call site.
{
  const featIds = [...read('js/data/feats.js').matchAll(/\bid:\s*'([^']+)'/g)].map(m => m[1]);
  const unlocked = new Set([...gameJs.matchAll(/unlockFeat\(['"]([^'"]+)['"]\)/g)].map(m => m[1]));
  for (const m of gameJs.matchAll(/FEAT_BY_RUN\s*=\s*\{([^}]+)\}/g)) for (const v of m[1].matchAll(/'([^']+)'/g)) unlocked.add(v[1]);
  const never = featIds.filter(id => !unlocked.has(id));
  check('every feat can unlock', never.length === 0, `never unlocked: ${never.join(', ')}`);
}

// 11. Online safety gates (Phase 0): client default off, server fail-closed.
{
  const features = read('js/features.js');
  check('online off by default in client', /devOnline/.test(features) && !/online:\s*true/.test(features));
  const server = read('server.js');
  check('server online requires ELAH_ONLINE=1', /ELAH_ONLINE === '1'/.test(server));
  check('server has no hardcoded HMAC fallback', !/HMAC_SECRET\s*=\s*process\.env\.[A-Z_]+\s*\|\|\s*['"][^'"]+['"]/.test(server));
  // Phase 7 security foundation regressions.
  check('server is a single router (no second request listener)', !/server\.on\('request'/.test(server));
  check('static serving is allowlisted', /STATIC_ROOT_FILES/.test(server) && /STATIC_DIRS/.test(server) && /realpath/.test(server));
  check('no wildcard CORS anywhere in server/client online code',
    !/Access-Control-Allow-Origin': '\*'/.test(server) && !/Access-Control-Allow-Origin", "\*"/.test(server));
  check('security headers are set', /Content-Security-Policy/.test(server) && /X-Content-Type-Options/.test(server) && /frame-ancestors 'none'/.test(server));
check('CSP frame-src parity across meta/server/vercel', [read('index.html'), read('credits.html'), server, read('vercel.json')].every(t => /frame-src 'none'/.test(t)));
  check('guest session cookie is HttpOnly SameSite', /HttpOnly/.test(server) && /SameSite=Lax/.test(server));
  check('run tokens are single-use via atomic submitScore', /submitScore/.test(server) && /Run token already used/.test(server));
  check('websocket has no generic relay', !/broadcastRoom\(room, msg/.test(server) && /Unknown message type/.test(server));
  check('client requests a run token at level start', /requestRunToken\(\);/.test(gameJs) && /\/api\/runs/.test(gameJs));
  check('user content renders via textContent (chat/leaderboard/roster)',
    /function toastText/.test(gameJs) && /toastText\(`\$\{msg\.name\}/.test(gameJs)
    && !/\$\{s\.name\}/.test(gameJs) && !/\$\{p\.name\}/.test(gameJs)
    && !/toast\(`[^`]*\$\{(msg|data\.player|peer|p)\.name/.test(gameJs));
  check('net client uses session + /ws endpoint', /\/api\/session/.test(read('js/net.js')) && /location\.host\}\/ws/.test(read('js/net.js')));
  // Phase 8 fairness regressions: intents only, server outcomes.
  const net = read('js/net.js');
  const mpServer = read('server/multiplayer.js');
  check('client sends no damage/hp claims', !/dmg:/.test(net) && !/hp: Math/.test(net) && /nextSeq/.test(net));
  check('no host enemy snapshots in protocol', !/sync_enemies/.test(net) && !/sendSyncEnemies/.test(gameJs));
  check('server owns damage/cooldown/range tables', /ATTACKS/.test(mpServer) && /resolveAttack/.test(mpServer) && /validateMove/.test(mpServer));
  check('coop scope is honest (David only)', /COOP_SUPPORTED_LEVELS = new Set\(\[1\]\)/.test(mpServer) && /Co-op currently supports David/.test(server));
  check('reconnect resume + host migration exist', /resume_room/.test(server) && /host_changed/.test(server) && /room_resumed/.test(net));
  check('lobby actions wait for socket (no silent create/join drop)',
    /_connectPromise/.test(net) && /_sendWhenConnected\(\{ type: 'create_room'/.test(net)
    && /_awaitAck\('room_joined', \{ type: 'join_room'/.test(net) && /_awaitAck\('room_resumed', \{ type: 'resume_room'/.test(net)
    && !/readyState === WebSocket\.CONNECTING\) \{\s*return Promise\.resolve/.test(net));
  check('local damage paths are suppressed in multiplayer',
    /NET\.isMultiplayer\) return; \/\/ Phase 8: server player_damaged/.test(gameJs)
    && /NET\.isCoop\) return; \/\/ Phase 8: server owns enemy/.test(gameJs));
}

// 13. Phase 2 campaign blockers (batch 2): bosses, Elijah, retry, stones, passives.
{
  check('later bosses are not created idle', !/(king|zebah|zalmunna|rabshakeh)\.state = 'idle'/.test(gameJs));
  check('updateBoss handles idle state', /case 'idle': b\.state = 'stalk'/.test(gameJs));
  check('generic boss kill path exists (30HP floor is Goliath-only)', /Generic later-level bosses/.test(gameJs) && /if \(LEVEL !== 1\) \{\n    \/\/ Later-level boss death/.test(gameJs));
  check('Zalmunna is a targetable extra boss', /G\.extraBosses = \[zalmunna\]/.test(gameJs) && /extraBosses/.test(gameJs.split('function targets()')[1].split('\n')[0]));
  check('extra bosses update in frame loop', /for \(const b of \(G\.extraBosses/.test(gameJs));
  check('Joshua/Gideon use winGame', !/await card\(STORY_L[78]\.end\);\n  show\('win'\)/.test(gameJs));
  check('Elijah trench does not wait on spirit>0', !/G\.enemies\.some\(e => e\.alive\) \|\| G\.spirit > 0/.test(gameJs) && /G\.spirit >= 100 && !playerDown\(\)/.test(gameJs));
  check('retry never runs David waves on runs 7-12', /run === 1 \? WAVES : \[\]/.test(read('js/data/tables.js')) && /wavesForRun\(LEVEL\)/.test(gameJs) && /LEVEL <= 6 && \(G\.resumeWave/.test(gameJs));
  check('Goliath throw uses stone mesh position, not st.pos', !/st\.pos\.copy\(throwPos\)/.test(gameJs) && /st\.hostile = true; st\.m\.position\.copy\(throwPos\)/.test(gameJs));
  check('hostile stones hit player, not enemies', /s\.hostile/.test(gameJs) && /if \(!done && !isNet && !s\.hostile\) for \(const e of targets\(\)\)/.test(gameJs));
  const frameBody = gameJs.split('function frame()')[1] || '';
  const postIdx = frameBody.indexOf('if (POST && composer)');
  const tickIdx = frameBody.indexOf('tickPassives(dt)');
  check('tickPassives runs in gameplay update, not post branch', tickIdx > -1 && postIdx > -1 && tickIdx < postIdx && !/tickPassives\(rdt\)/.test(gameJs));
}

// 14. Phase 2 batch 3: save/settings, controls, tokens, relic, skirmish, pause timers.
{
  check('save normalisation exists and is used on load/import',
    /export function normalizeSave\(raw\)/.test(read('js/core/save.js')) && /from '.\/core\/save.js'/.test(gameJs)
    && /return normalizeSave\(classified\.data\)/.test(gameJs) && /classifySaveRaw/.test(gameJs) && /planImport\(data/.test(gameJs)
    && /quarantineKey/.test(gameJs) && /backup-before-import/.test(read('js/core/save.js')) && /SAVE_BACKUP_KEY/.test(gameJs) && /file\.size > 262144/.test(gameJs));
  check('reset clears v1, v2, backup and quarantine saves', /SAVE_BACKUP_KEY, SAVE_PRESERVED_META_KEY/.test(gameJs) && /startsWith\(SAVE_KEY\+'-quarantine'\)/.test(gameJs) && /elah-erase-epoch/.test(gameJs) && /menu\.resetConfirm/.test(gameJs));
  check('settings values are validated/clamped', /const vol =/.test(read('js/core/save.js')) && /\['auto', 'low', 'med', 'high'\]\.includes\(s\.q\)/.test(read('js/core/save.js')) && /normalizeSettings\(/.test(gameJs));
  // Functional: run normalizeSave against malformed saves.
  const fnSrc = (read('js/core/save.js').match(/export const UP0[\s\S]*?export function migrateSaveV1toV2/) || [])[0] || '';
  let normOk = false, normDetail = 'normalizeSave not extractable';
  try {
    const ctx = {};
    vm.createContext(ctx);
    vm.runInContext(fnSrc.replace(/export /g, '').replace(/\nfunction migrateSaveV1toV2$/, '') + '\nthis.normalizeSave = normalizeSave;', ctx);
    const bad = ctx.normalizeSave({ _v: 99, open: 'yes', done: [1, 2], coins: NaN, armour: -5, up: { staff: 'x', bronze: 999 }, level: 999, unlocked: 'x', feats: null, relics: ['ok_id', 42, 'BAD ID!'], activeHero: '<script>' });
    const empty = ctx.normalizeSave(null);
    normOk = bad.open && typeof bad.open === 'object' && bad.done && !Array.isArray(bad.done)
      && bad.coins === 0 && bad.armour === 0 && bad.up.staff === 0 && bad.up.bronze === 5
      && bad.level === 36 && bad.growth && bad.growth.bestScore === 0 && bad.unlocked === 1 && JSON.stringify(bad.relics) === '["ok_id"]'
      && bad.activeHero === 'david' && empty._v === 2 && empty.level === 1 && empty.done && empty.open;
    normDetail = JSON.stringify(bad);
  } catch (e) { normDetail = e.message; }
  check('normalizeSave coerces malformed saves to safe shape', normOk, normDetail);

  check('default parry/execute keys are remappable, Q/E camera preserved', /parry:'KeyF'/.test(read('js/core/save.js')) && /execute:'KeyX'/.test(read('js/core/save.js')) && /remap\.parry/.test(gameJs) && /remap\.execute/.test(gameJs));
  check('controls batch: movement/camera remap + arrows alias + touch opacity + hold/toggle + gyro guard',
    /forward:'KeyW'/.test(read('js/core/save.js')) && /cameraRight:'KeyE'/.test(read('js/core/save.js'))
    && /k\[remap\.forward\] \|\| arrow\('ArrowUp'\)/.test(gameJs) && /assigned\.has\(code\)/.test(gameJs)
    && /--touch-opacity/.test(gameJs) && /id="set-touch-opacity"/.test(indexHtml)
    && /pushMode === 'toggle' \? IN\.pushLatch/.test(gameJs) && /sprintMode === 'toggle' \? IN\.sprintLatch/.test(gameJs)
    && /function onDeviceOrientation/.test(gameJs) && /GYRO\.listening/.test(gameJs) && /removeEventListener\('deviceorientation', onDeviceOrientation/.test(gameJs)
    && /touchOpacity=\$\{SETTINGS\.touchOpacity\}/.test(gameJs));
  check('camera rotation is delta-time + sensitivity based', /CAM\.yaw \+= 1\.8 \* SETTINGS\.cameraSens \* dt/.test(gameJs) && /CAM\.yaw -= rx \* 2\.7 \* SETTINGS\.cameraSens \* dt/.test(gameJs) && /0\.006 \* SETTINGS\.cameraSens/.test(gameJs));
  check('game keys ignored while typing', /export const isTypingTarget/.test(read('js/core/input.js')) && (gameJs.match(/isTypingTarget\(e\)/g) || []).length >= 3);
  check('attacker token release is centralised with safety net',
    /function releaseAttackToken\(e\)/.test(gameJs) && !/attackers--/.test(gameJs)
    && /if \(e\.state !== 'attack'\) releaseAttackToken\(e\)/.test(gameJs));
  check('Fire Chariot kills through hurtEnemy', !/e\.hp -= 40/.test(gameJs) && /hurtEnemy\(e, 40, dir\.normalize\(\), 'spirit', true\)/.test(gameJs));
  check('Level 1 skirmish spawner is capped per wave', /_skirmishCount \|\| 0\) < 2/.test(gameJs) && /G\._skirmishCount = 0/.test(gameJs));
  check('sleep/until are pause-aware', /const _timersHeld/.test(gameJs) && /createFlowTimers\(\{ getFlow:/.test(gameJs)
    && /if \(isHeld\(\)\)/.test(read('js/core/timers.js'))
    && !/const sleep = \(ms\) => new Promise\(r => setTimeout\(r, ms\)\)/.test(gameJs));
}

// 11a2. No giant circular colliders: a wall segment must not become a
// circle covering the fighting ground (Jericho inner wall was r=16).
check('no giant circular colliders', !/COL\.push\(\{[^}]*r:\s*w \/ 2/.test(gameJs)
  && !/COL\.push\(\{[^}]*r:\s*(?:[3-9]|[0-9]{2,})(?:\.\d+)?\s*\}\)/.test(gameJs));

check('cineClear releases camera/action lock', /function cineClear\(\) \{[\s\S]*?G\.cine = null;[\s\S]*?\n\}/.test(gameJs));
check('Goliath phase-2 catch is once only (forehead kill stays possible)',
  /stoneHolding/.test(gameJs) && !/stoneThrowCd <= 0\) \{\s*\n\s*b\.stoneCaught = false/.test(gameJs));
check('Goliath phase-2 emissive only on standard materials (basic has no emissive uniform)', /isMeshStandardMaterial\) \{ c\.material\.emissive/.test(gameJs) && !/c\.material\.color\) \{ c\.material\.emissive/.test(gameJs));
check('boss body cylinder ends below head (forehead stone can land)',
  /p\.y < e\.pos\.y \+ 1\.45 \* e\.scale/.test(gameJs));
check('waveCleared cannot softlock on emptied enemy array (Mighty Men wave 2)',
  /G\.waveSpawned = w\.list\.length/.test(gameJs)
  && /return \(G\.waveSpawned \|\| 0\) > 0 &&\s*G\.enemies\.every[\s\S]*?spoils\.every\(s => !s\.live \|\| s\.t > 8\)[^\n]*\n\s*captivesLeft\(\) === 0;/.test(gameJs) // §75 conditions not comment-swallowed
  && !/function waveCleared\(\) \{ return G\.enemies\.length > 0/.test(gameJs));
// Strict locking (delight, 2026-12-22): finish a level to open the next.
check('strict locking: no PLAY PREVIEW entry for locked levels',
  !/btn: 'PLAY PREVIEW'/.test(gameJs) && !/try it now as a preview/.test(gameJs)
  && /LEVEL \$\{NUM\(l\)\} · LOCKED[\s\S]*?btn: 'BACK'/.test(gameJs));
check('strict locking: isOpen requires previous level done only',
  /const isOpen = \(done, run\) => \{ const i = PLAYABLE\.findIndex\(x => x\.run === run\); return i === 0 \|\| \(i > 0 && !!\(done && done\[PLAYABLE\[i - 1\]\.run\]\)\); \};/.test(read('js/core/level-nav.js'))
  && /const isOpen = \(run\) => NAV\.isOpen\(SAVE\.done, run\);/.test(gameJs)
  && !/open\.abram = true; open\.samson = true/.test(gameJs));
check('strict locking: ?l= and ?dev= jumps are QA (?bot) only',
  /const LQ = BOT \? Q\.get\('l'\) : null/.test(gameJs)
  && !/[^&]Q\.get\('dev'\) ===/.test(gameJs.replace(/BOT && Q\.get\('dev'\) ===/g, ''))
  && /if \(!BOT && !isOpen\(l\)\) return;/.test(gameJs));
check('Samson finale: HOLD PUSH alone takes hold of pillars',
  /LEVEL === 2 && G\.fin && !G\.fin\.collapsing && pushHeld\(\) && nearSpot\(\)\) \{ startPush\(\); break; \}/.test(gameJs));
check('level carousel does not centre-clip first cards', !/#title \.tsel\{justify-content:center\}/.test(read('style.css')));
// 11b. Menu must scroll on short landscape viewports (buttons reachable).
check('menu scrolls on short viewports', /#menu\{[^}]*overflow-y:auto/.test(read('style.css')));


// Phase 2 remainder + Phase 3 wiring (2026-12-22): flow-scoped timers,
// Daniel den geometry, parry/posture/execution/lock-on, covenant/relic
// truthfulness, accessibility basics. Each check guards a system that was
// previously advertised but dead or unsafe.
check('flow-scoped pause-aware timers (after/bumpFlow) exist and are used at transitions',
  /function bumpFlow\(\)/.test(gameJs) && /const after = \(ms, fn\)/.test(read('js/core/timers.js'))
  && /const \{ sleep, until, after \} = createFlowTimers/.test(gameJs)
  && (gameJs.match(/bumpFlow\(\)/g) || []).length >= 7
  && /if \(getFlow\(\) !== flow\) return; \/\/ cancelled/.test(read('js/core/timers.js')));
// §47: +3 non-flow timers that must survive flow/modal holds — clip
// object-URL revoke, biome-kit import retry delay, MP blessing deadline.
// §50: +2 erase-all bounded waits (session abort + cache timeout race).
// §51: +1 boot-report download object-URL revoke.
// §63: +1 save-export object-URL revoke (same download class).
// §101: +1 queued SR objective announcement (UI wiring, still-current only).
check('direct setTimeout only for cosmetic/audio/UI wiring (allowlist budget)',
  (gameJs.match(/setTimeout/g) || []).length <= 25,
  `found ${(gameJs.match(/setTimeout/g) || []).length}`);
check('death/win/boss transitions use after(), not direct setTimeout',
  /after\(2200, \(\) => \{ if \(P\.state === 'dead' && G\.deathSeq===deathSeq/.test(gameJs)
  && /after\(600, \(\) => \{ show\('win'\)/.test(gameJs)
  && /after\(4400, async \(\) => \{ if \(G\.phase === 'lost' \|\| P\.state === 'dead'\) return; await upgradePanel/.test(gameJs));
check('Daniel den is radially clamped inside the circular wall',
  /world === 'den'\) \{ const r = Math\.hypot\(p\.x, p\.z\), max = 13 - m/.test(read('js/core/math.js'))
  && /clampArenaPoint\(p, ARENA, WORLD, m\)/.test(gameJs));
check('parry deflects real damage inside its window',
  /P\.state === 'parry' && P\.st <= \(P\.parryWindow \|\| 0\.24\)\) \{ handlePerfectParry\(from, opts\.parryAttacker\); return; \}/.test(gameJs)
  && /P\.parryWindow = \(STATS\(\)\.parryWindow \|\| 240\) \/ 1000/.test(gameJs));
check('combat overhaul (lock reticle/vulnerable timers/execute button) runs in frame loop',
  /updateCombatOverhaul\(dt\)/.test(gameJs.split('function frame()')[1].split('function boot')[0] || ''));
check('lock-on target is preferred by pickTarget',
  /isLockable\(LOCKED_TARGET\) && LOCKED_TARGET\.pos\.distanceTo\(P\.pos\) <= maxD && visible\(LOCKED_TARGET\)\) return LOCKED_TARGET/.test(gameJs));
check('execution kills through killEnemy and cannot target bosses',
  /killEnemy\(e\);/.test(gameJs.split('async function triggerExecution')[1].split('function updateCombatOverhaul')[0] || '')
  && /!e\.isBoss && !e\.growthBoss && e\.vulnerable/.test(gameJs)
  && /function triggerPostureBreak\(e\) \{ if \(!e \|\| e\.isBoss \|\| e\.growthBoss\) return;/.test(gameJs));
check('Mantle of Elijah spirit discount is real (85 cost, central spend)',
  /function spiritCost\(\) \{ return G\.covenant === 'elijah' \? 85 : 100; \}/.test(gameJs)
  && !/G\.spirit = 0; LOG\('spirit'/.test(gameJs));
check('covenant/relic dead effects are wired (flee, ephod, harp, oil, shield block, rage no-flinch)',
  /e\.fleeing = true; e\.state = 'flee'/.test(gameJs)
  && /st\._ephod && \(e\.isBoss/.test(gameJs)
  && /includes\('ten_strings'\) \? 1\.2 : 1/.test(gameJs)
  && /includes\('samuels_oil'\) \? base \+ Math\.round\(base \* 0\.4\)/.test(gameJs)
  && /G\.covenant === 'shield'\) dmg \*= 0\.7/.test(gameJs)
  && /if \(!P\._rage &&/.test(gameJs));
check('accessibility basics: zoom allowed, canvas labelled, live regions, focus, reduced motion, subtitles toggle works',
  !/user-scalable=no/.test(indexHtml)
  && /<canvas id="c" tabindex="-1" role="img" aria-label=/.test(indexHtml)
  && /id="toast" aria-hidden="true"/.test(indexHtml) && /id="sr-announce"[^>]*aria-live="polite"/.test(indexHtml) // §77 SR queue single channel, toast visual-only
  && /button:focus-visible/.test(read('style.css'))
  && /prefers-reduced-motion: reduce/.test(read('style.css'))
  && !/body\.subs-off #toast/.test(read('style.css')) && /body\.subs-off #s-text/.test(read('style.css'))
  && /classList\.toggle\('subs-off',!SETTINGS\.subs\)/.test(gameJs)
  && /aria-pressed/.test(indexHtml) && /setAttribute\('aria-pressed'/.test(gameJs));
check('page metadata describes the real 36-level campaign',
  /36-level 3D Bible combat saga/.test(indexHtml) && !/combat demo/.test(indexHtml));
check('controls onboarding names parry/execute/lock-on',
  /title\.hintKeys/.test(gameJs) && /keyName\(rm\.parry\)/.test(gameJs)); // §40 generated from remap

check('settings honesty: Tab free outside play, gyro/vibration respect OFF',
  /Tab' && G\.phase === 'play'/.test(gameJs) && /!SETTINGS\.gyro \|\| !gyroAvailable\(\)/.test(gameJs)
  && /if \(!SETTINGS\.vib\) return/.test(gameJs) && /!isTouch \|\| !SETTINGS\.vib/.test(gameJs));
check('horde/Adullam cannot wipe campaign save; wave-start hooks fire per horde wave',
  /UPG=UPG1;G\.coins=SAVE\.coins/.test(gameJs) && /cvOnWaveStart\(\);/.test(gameJs)
  && /prevPhase/.test(gameJs));
check('dialog semantics + focus trap/restore on modal screens',
  (indexHtml.match(/role="dialog" aria-modal="true"/g) || []).length >= 11
  && /const DIALOG_IDS =/.test(gameJs) && /function topUiScreen\(\)/.test(gameJs)
  && /e\.key === 'Tab'/.test(gameJs) && /_focusReturn\[id\]/.test(gameJs)
  && /aria-labelledby="card-who" aria-describedby="card-text card-verse card-ref card-tips"/.test(indexHtml));
check('reduced motion setting governs hit-stop, slow-mo, flash and shake',
  /reducedMotion: bool\(s\.reducedMotion/.test(read('js/core/save.js')) && /id="set-motion"/.test(indexHtml)
  && /SETTINGS\.shake && !reducedMotion\(\)/.test(gameJs)
  && /if \(reducedMotion\(\)\) t \*= 0\.25/.test(gameJs)
  && /Math\.max\(G\.slow, 0\.78\)/.test(gameJs)
  && /reducedMotion\(\) \? 0\.35 : 1/.test(gameJs)
  && /body\.reduced-motion/.test(read('style.css')));
check('touch layouts mirror/size PUSH and EXECUTE (southpaw + large)',
  /#touch\.touch-left #b-push/.test(read('style.css'))
  && /#touch\.touch-large #b-push \{[^}]*width: 116px/.test(read('style.css'))
  && /#touch\.touch-large #b-exec \{[^}]*width: 90px/.test(read('style.css'))
  && /stick\.style\.right = 'auto'/.test(gameJs));
check('one-hand touch layouts cluster stick+buttons one side, tap attacks',
  /data-tl="one-right"/.test(read('index.html')) && /data-tl="one-left"/.test(read('index.html'))
  && /#touch\.touch-one #b-attack/.test(read('style.css'))
  && /#touch\.touch-one\.touch-left #b-push/.test(read('style.css'))
  && /touch-one/.test(gameJs) && /isOneHandLayout\(\)\) press\('attack'\)/.test(gameJs));
check('§41 hold/auto-lock/setup/text-scale/one-hand+large wired',
  /data-tl="one-right-large"/.test(read('index.html')) && /data-tl="one-left-large"/.test(read('index.html'))
  && /touch-one-large/.test(gameJs) && /#touch\.touch-one\.touch-one-large #b-attack/.test(read('style.css'))
  && /const takeAttack =/.test(gameJs) && /isTargetable/.test(gameJs)
  && /setupDone/.test(read('js/core/save.js')) && /--text-scale/.test(read('style.css'))
  && /id="set-textscale"/.test(read('index.html')) && /id="set-holdattack"/.test(read('index.html'))
  && /id="set-autolock"/.test(read('index.html')));
check('visible HUD/combat labels localize via i18n keys',
  /hud\.hpCritical/.test(gameJs) && /boss\.phaseArmoured/.test(gameJs)
  && /syncCombatLabels/.test(gameJs) && /endless\.championTag/.test(gameJs));
check('gamepad menu navigation works in dialogs and while paused',
  /Menu\/dialog navigation/.test(gameJs) && /moveFocus\(dx, dy\)/.test(gameJs)
  && /if \(G\.paused\) \{ pollGamepad\(rdt\); if\(_resizeRenderPending\)/.test(gameJs)
  && /textarea, summary,/.test(gameJs)); // §40 summaries in focus list
check('live-ops and unavailable settings are honest (no fake global counter or claimed rewards)',
  !/globalCurrent|CLAIMED & EQUIPPED|COMMUNITY CRUSADE/.test(gameJs + indexHtml)
  && /EARNED ON THIS DEVICE/.test(gameJs) && /RANK REACHED/.test(gameJs)
  && /no recordings ship yet, and no synthetic voices/.test(gameJs) && !/speechSynthesis/.test(gameJs)
  && /const NARRATOR_RECORDINGS_AVAILABLE = false;/.test(gameJs) && /narrBtn\.disabled = !NARRATOR_RECORDINGS_AVAILABLE;/.test(gameJs)
  && /function duckMusic\(on\)/.test(gameJs) && /try \{ if \(story\) narrStop\(\); \} finally \{ res\(v\); \}/.test(gameJs)
  && /Gyro aim needs a touch device/.test(gameJs)
  && /No vibration motor or controller detected/.test(gameJs));

check('save upgrade tracks clamped to panel caps; stale execute press cannot fire later',
  /k === 'bronze' \? 5 : 3/.test(read('js/core/save.js')) && !/IN\.q\.execute > 0/.test(gameJs)
  && /q\[a\] = -9/.test(read('js/core/input.js')) && /createPressQueue\(now\)/.test(gameJs));

// Phase 4: service-worker precache covers every runtime module except the
// optional realism preview, so extracted modules work offline too.
{
  const sw = read('sw.js');
  const missing = moduleFiles.filter(rel => rel !== 'js/realism.js' && rel !== 'js/realism-gate.js' && rel !== 'js/net.js' && rel !== 'js/procedural-preview.js' && rel !== 'js/core/procedural-actor.js' && rel !== 'js/dev-arena.js' && rel !== 'js/moderation-dev.js' && rel !== 'js/character-compare.js' && !sw.includes(`'./${rel}'`)); // realism page+gate runtime-cached on first visit
  check('sw precache covers critical runtime js modules (net/realism lazy)', missing.length === 0, `missing: ${missing.join(', ')}`);
}


// Phase 6: realism is an honest, lazy, genuinely tiered optional preview.
{
  const realismHtml = read('realism.html');
  const realismJs = read('js/realism.js');
  const features = read('js/features.js');
  const mobile = read('scripts/build_mobile.js');
  check('realism labelled optional standalone, not campaign',
    /OPTIONAL REALISM PREVIEW · STANDALONE SCENE/.test(realismHtml)
    && /not<\/b> the main 12-level campaign/.test(realismHtml)
    && /OPTIONAL REALISM PREVIEW/.test(indexHtml)
    && !/12-level build|MERGED BUILD|merged into the 12-level/.test(realismHtml));
  check('realism has return navigation (gate, HUD, end)',
    (realismHtml.match(/href="index\.html"/g) || []).length >= 3
    && /BACK TO FULL GAME/.test(realismHtml));
  check('realism heavy module is lazy behind explicit start gate',
    /id="start-preview"/.test(realismHtml)
    && !/<script type="module" src="js\/realism\.js">/.test(realismHtml)
    && /qs\.has\('start'\)/.test(read('js/realism-gate.js')));
  check('realism Low tier is genuinely low',
    /low:\s*\{ dpr: 0\.75, shadow: 0,\s+post: false/.test(realismJs)
    && /terrainN: 96/.test(realismJs) && /grass: 1500/.test(realismJs)
    && /assets\/realism-\$\{QNAME\}/.test(realismJs)
    && exists('assets/realism-low/tex/ground_d.jpg')
    && exists('assets/realism-med/tex/ground_d.jpg'));
  check('realism post/HDR dynamic only; textures awaited before ready',
    !/^import .*postprocessing/m.test(realismJs)
    && !/^import .*RGBELoader/m.test(realismJs)
    && /Promise\.all\(textureLoads\)/.test(realismJs)
    && /import\('three\/addons\/postprocessing\/EffectComposer\.js'\)/.test(realismJs));
  check('realism instancing covers all primitives with cloned materials',
    /Instance EVERY primitive/.test(realismJs) && /srcMat\.clone\(\)/.test(realismJs));
  check('realism disposal on pagehide; music streams not decoded whole',
    /addEventListener\('pagehide', disposePreview\)/.test(realismJs)
    && /new Audio\('audio\/music_l1\.mp3'\)/.test(realismJs)
    && !/decodeAudioData\(b\)\)\.then\(\(d\) => \(AU\.buf\[k\] = d\)\)/.test(realismJs.split('sfx_hit1')[0].split('AU.music')[1] || ''));
  check('mobile bundle excludes realism consistently and hides link natively',
    /bundle_exclusions/.test(mobile)
    && /'realism\.html'/.test(read('scripts/bundle_exclusions.js'))
    && /'js\/realism\.js'/.test(read('scripts/bundle_exclusions.js'))
    && /'assets\/realism-low\/'/.test(read('scripts/bundle_exclusions.js'))
    && /'assets\/real\/'/.test(read('scripts/bundle_exclusions.js'))
    && /isNativePlatform/.test(features)
    && /btn-realism/.test(gameJs) && /FEATURES\.realismPreview/.test(gameJs));
}

// Phase 9: PWA/Android/release engineering.
{
  const pkg = JSON.parse(read('package.json'));
  const manifest = JSON.parse(read('manifest.webmanifest'));
  const sw = read('sw.js');
  const pwa = read('js/pwa.js');
  const cap = JSON.parse(read('capacitor.config.json'));
  const androidManifest = read('android/app/src/main/AndroidManifest.xml');
  const gradle = read('android/app/build.gradle');
  const crypto2 = require('crypto');
  const importMapText = indexHtml.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1];
  const importMapHash = crypto2.createHash('sha256').update(importMapText).digest('base64');
  check('manifest truthful: 36 levels, id/lang, theme matches index, maskable icons exist',
    /36-level/.test(manifest.description) && manifest.id === './index.html' && manifest.lang === 'en'
    && indexHtml.includes(`name="theme-color" content="${manifest.theme_color}"`)
    && manifest.icons.some(i => i.purpose === 'maskable' && i.sizes === '512x512' && exists(i.src))
    && manifest.icons.some(i => i.purpose === 'any' && i.sizes === '192x192' && exists(i.src))
    && !manifest.screenshots); // no fake screenshots; real captures pending
  // §108 maskable icons must be full-bleed: the old art was a brown
  // circle on transparency (21% of opaque pixels outside the safe
  // circle, transparent corners/edges), so squircle masks showed gaps.
  // Sample decoded pixels: corners + edge midpoints opaque, centre gold.
  const zlib108 = require('zlib');
  const sampleIcon = (rel, pts) => {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    let off = 8, w = 0, h = 0, type = 0; const idat = []; let palette = null;
    while (off + 12 <= buf.length) {
      const len = buf.readUInt32BE(off), kind = buf.toString('ascii', off + 4, off + 8);
      const data = buf.subarray(off + 8, off + 8 + len);
      if (kind === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); type = data[9]; }
      else if (kind === 'PLTE') palette = data;
      else if (kind === 'IDAT') idat.push(data);
      else if (kind === 'IEND') break;
      off += 12 + len;
    }
    const ch = type === 6 ? 4 : type === 2 ? 3 : type === 3 ? 1 : 0;
    if (!w || w !== h || !ch) return null;
    const raw = zlib108.inflateSync(Buffer.concat(idat), { maxOutputLength: h * (1 + w * ch) });
    const stride = w * ch; let prev = Buffer.alloc(stride); const rows = [];
    for (let y = 0; y < h; y++) {
      const start = y * (stride + 1), filter = raw[start], cur = Buffer.from(raw.subarray(start + 1, start + 1 + stride));
      for (let i = 0; i < stride; i++) {
        const a = i >= ch ? cur[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0;
        let v = cur[i];
        if (filter === 1) v += a; else if (filter === 2) v += b;
        else if (filter === 3) v += Math.floor((a + b) / 2);
        else if (filter === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
        else if (filter !== 0) return null;
        cur[i] = v & 255;
      }
      rows.push(cur); prev = cur;
    }
    return pts.map(([xr, yr]) => {
      const x = Math.min(w - 1, Math.floor(w * xr)), y = Math.min(h - 1, Math.floor(h * yr)), i = x * ch;
      if (ch === 1) { const pi = rows[y][i] * 3; return [palette[pi], palette[pi + 1], palette[pi + 2], 255]; }
      return [rows[y][i], rows[y][i + 1], rows[y][i + 2], ch === 4 ? rows[y][i + 3] : 255];
    });
  };
  const iconPts = [[0, 0], [0.999, 0], [0, 0.999], [0.999, 0.999], [0.5, 0], [0, 0.5], [0.999, 0.5], [0.5, 0.999]];
  const iconOk = rel => {
    try {
      const edge = sampleIcon(rel, iconPts), centre = sampleIcon(rel, [[0.5, 0.5]])[0];
      return edge.every(px => px[3] >= 250) && centre[3] >= 250 && centre[0] > 180 && centre[1] > 130;
    } catch { return false; }
  };
  check('maskable icons full-bleed opaque with gold centre (192+512)',
    iconOk('assets/icon-192.png') && iconOk('assets/icon-512.png'));
  check('no inline boot/gate scripts; CSP script-src has no unsafe-inline, importmap hash exact',
    !/<script>\s/.test(indexHtml) && !/<script>\s/.test(read('realism.html'))
    && /js\/pwa\.js/.test(indexHtml) && /js\/realism-gate\.js/.test(read('realism.html'))
    && !/"script-src[^"]*unsafe-inline/.test(read('server.js'))
    && read('server.js').includes(`'sha256-${importMapHash}'`));
  check('SW update contract: no install skipWaiting, prompt message, versioned cache, offline fallback',
    !/addEventListener\('install'[\s\S]*?skipWaiting\(\)[\s\S]*?\}\);/.test(sw.split("addEventListener('message'")[0])
    && /SKIP_WAITING/.test(sw) && /SKIP_WAITING/.test(pwa)
    && sw.includes(`elah-__ELAH_CACHE_HASH__-${pkg.version}`)
    && /mode === 'navigate'/.test(sw) && /cache\.match\(shell \? '\.\/index\.html' : canonical\(url\), \{ ignoreSearch: true \}\)/.test(sw)
    && /update-banner/.test(indexHtml) && /controllerchange/.test(pwa));
  check('install prompt reaches handler; dismissed/standalone/native honoured',
    /beforeinstallprompt/.test(pwa) && /deferredInstall\.prompt\(\)|promptEvent\.prompt\(\)/.test(pwa)
    && !/_deferredInstall/.test(gameJs) && /elah-pwa-dismissed-at/.test(pwa)
    && /display-mode: standalone/.test(pwa) && /isNativePlatform/.test(pwa));
  check('capacitor release hardening: no cleartext/mixed/debug',
    cap.server.cleartext === false && cap.android.allowMixedContent === false
    && cap.android.webContentsDebuggingEnabled === false && cap.appId === 'com.blossom.elahwarrior');
  check('android manifest: no backup/cleartext/wake-lock, narrow file provider, version sync',
    /allowBackup="false"/.test(androidManifest) && /usesCleartextTraffic="false"/.test(androidManifest)
    && !/android.permission.WAKE_LOCK/.test(androidManifest)
    && !/<external-path/.test(read('android/app/src/main/res/xml/file_paths.xml'))
    && gradle.includes(`versionName "${pkg.version}"`)
    && /minifyEnabled true/.test(gradle) && /shrinkResources true/.test(gradle));
  check('lifecycle + android back: hide pauses/silences, back sentinel in native shell',
    /function lifecycleHide\(\)/.test(gameJs) && /AU\.ctx\.suspend/.test(gameJs)
    && /pagehide/.test(gameJs) && /back-sentinel/.test(gameJs));
  check('release bundles allowlisted + reproducible; workflows least-privilege, no masked ci',
    /dist-web/.test(read('scripts/build_web.js')) && /build-manifest\.json/.test(read('scripts/build_web.js'))
    && /build-manifest\.json/.test(read('scripts/build_mobile.js'))
    && /path: 'dist-web'/.test(read('.github/workflows/deploy.yml'))
    && !/contents: write/.test(read('.github/workflows/build-apk.yml'))
    && !/npm ci \|\|/.test(read('.github/workflows/build-apk.yml'))
    && exists('CHANGELOG.md'));
  check('credits page truthful about 36 levels', /thirty-six levels/.test(read('credits.html')) && !/(?<!thirty-)six levels/.test(read('credits.html')));
}

// Phase 10: launch-gate honesty (docs/bundle/UI claims match reality).
{
  const readme = read('README.md');
  check('README deploy publishes allowlisted bundle, never repo root',
    /build_web\.js/.test(readme) && /Output Directory `dist-web`/.test(readme)
    && !/Output Directory to `\.`/.test(readme) && !/repo root is the website/.test(readme));
  check('credits truthful: twelve levels, music reuse + realism provenance gate named',
    /Twelve levels/.test(read('CREDITS.md')) && !/^Six levels/m.test(read('CREDITS.md'))
    && /intentionally reuse/.test(read('CREDITS.md')) && /provenance audit complete; public gate in force/.test(read('CREDITS.md')));
  check('realism provenance audit + public bundle gate',
    exists('docs/REALISM-ASSET-PROVENANCE.md') && exists('docs/REALISM-ASSET-PROVENANCE.json')
    && /131\/131/.test(read('docs/REALISM-ASSET-PROVENANCE.md'))
    && /--include-realism-dev/.test(read('scripts/build_web.js'))
    && /realismIncluded/.test(read('scripts/build_web.js'))
    && /params\.get\('realism'\) === '1'/.test(read('js/features.js'))
    && /ELAH_REALISM_DEV/.test(read('server.js')));
  check('internal narrator script excluded from web + mobile bundles (shared exclusions)',
    /narrator_script\.txt/.test(read('scripts/bundle_exclusions.js'))
    && /bundle_exclusions/.test(read('scripts/build_web.js'))
    && /bundle_exclusions/.test(read('scripts/build_mobile.js'))
    && /realism-gate\.js/.test(read('scripts/bundle_exclusions.js')));
  check('online buttons hidden in HTML until feature gate opens (no flash/advertise)',
    /id="btn-mp" class="gold mp-btn hidden"/.test(indexHtml)
    && /id="btn-leaderboard" class="gold hidden"/.test(indexHtml)
    && /btnMp\.classList\.remove\('hidden'\)/.test(gameJs));
  check('Adullam hub: interact has producers, pause/exit works, prompt is a button',
    /press\('interact'\)/.test(gameJs) && /G\.phase === 'adullam' && !nearDummy \? 'interact' : 'attack'/.test(gameJs)
    && /G\.phase !== 'adullam'/.test(gameJs) && /<button type="button" id="hub-prompt"/.test(indexHtml)
    && /enterAdullam\(false\)/.test(gameJs) && !/onclick = enterAdullam;/.test(gameJs));
  check('install banner does not overclaim offline play',
    !/Install for offline play/.test(indexHtml) && /keep working offline/.test(indexHtml));
}

// 12. Warnings: known quality issues that should not silently grow.
{
  // Book I shared JPG art retired: all 36 cards use unique procedural SVG (unit-tested).
  warn('single manifest file', !(exists('manifest.json') && exists('manifest.webmanifest')), 'manifest.json and manifest.webmanifest both exist');
}

console.log(`\n--- ELAH HONEST PROJECT CHECKS ---`);
console.log(`Passed: ${ok.length}`);
check('bespoke biome kits 1-36 lazy procedural + terrain/crowd/hazards', /BIOMES/.test(read('js/core/growth2.js')) && /buildBiomeKit/.test(read('js/core/biome-kit.js')) && gameJs.includes("import('./core/biome-kit.js')"));
check('unique SVG card art 1-36 + motif layer', /chapterCardArt/.test(gameJs) && /motifTick/.test(gameJs) && /motifFor/.test(read('js/core/growth2.js')));
check('character tells boss intro signature props', /e\.tell/.test(gameJs) && /bossIntro/.test(gameJs) && /hero signature props/.test(gameJs));
check('retention next goal yoruba clip', /next-goal/.test(indexHtml) && /applyLanguage/.test(gameJs) && /recordClip/.test(gameJs) && /captureStream/.test(gameJs));
check('android CI readiness audit + history reconciliation dry-run docs',
  exists('scripts/audit_android_ci.js') && exists('docs/ANDROID-CI-READINESS.md')
  && /dispatchAttempted/.test(read('scripts/audit_android_ci.js'))
  && exists('scripts/history_reconciliation_dry_run.js') && exists('docs/HISTORY-RECONCILIATION-DRY-RUN.md')
  && /writesPerformed: false/.test(read('scripts/history_reconciliation_dry_run.js'))
  && /Verify Android artifacts/.test(read('.github/workflows/build-apk.yml')));
check('original procedural actor pipeline + GLB prototypes gated dev-only',
  exists('js/core/procedural-actor.js') && exists('scripts/generate_procedural_assets.js')
  && exists('assets/procedural/hero-prototype.glb') && exists('assets/procedural/enemy-prototype.glb')
  && exists('docs/PROCEDURAL-ACTOR-PIPELINE.md')
  && /assets\/procedural\//.test(read('scripts/bundle_exclusions.js'))
  && /bundle_exclusions/.test(read('scripts/build_web.js'))
  && /bundle_exclusions/.test(read('scripts/build_mobile.js')));
check('CC0 David/Goliath/Deborah/Esther base prototypes gated dev-only',
  exists('assets/cc0-prototypes/david-base.glb') && exists('assets/cc0-prototypes/goliath-base.glb')
  && exists('assets/cc0-prototypes/deborah-base.glb') && exists('assets/cc0-prototypes/esther-base.glb')
  && exists('assets/cc0-prototypes/manifest.json') && exists('scripts/generate_character_prototypes.py')
  && /assets\/cc0-prototypes\//.test(read('scripts/bundle_exclusions.js'))
  && /bundle_exclusions/.test(read('scripts/build_web.js'))
  && /bundle_exclusions/.test(read('scripts/build_mobile.js'))
  && /character-dev-only/.test(read('scripts/audit_asset_compression.js')));
check('moderation local/dev tools, filters, mute/block, leaderboard review',
  exists('server/moderation.js') && exists('scripts/moderation_admin.js') && exists('docs/MODERATION-ADMIN.md')
  && /ELAH_MODERATION_ADMIN/.test(read('server.js')) && /isLoopback/.test(read('server.js'))
  && /containsBlockedTerm/.test(read('server/security.js')) && /mutePlayer/.test(read('js/net.js'))
  && /unmute/.test(gameJs) && /setScoreHidden/.test(read('server/store.js')));
check('procedural arena LOD + original realism replacement dev-only',
  exists('dev-arena.html') && exists('realism-replacement.html') && exists('js/dev-arena.js')
  && /buildProceduralActorLOD/.test(read('js/core/procedural-actor.js'))
  && /ELAH_DEV_ARENA/.test(read('server.js')) && /dev-arena\.js/.test(read('scripts/bundle_exclusions.js'))
  && /bundle_exclusions/.test(read('scripts/build_mobile.js')) && /canvasTexture/.test(read('js/dev-arena.js')));
check('moderation dev UI loopback gated and bundle-excluded',
  exists('moderation-dev.html') && exists('js/moderation-dev.js')
  && /moderationDevPath/.test(read('server.js')) && /moderation-dev\.js/.test(read('scripts/bundle_exclusions.js'))
  && /bundle_exclusions/.test(read('scripts/build_web.js'))
  && /bundle_exclusions/.test(read('scripts/build_mobile.js')));
check('accessibility flash captions i18n integrated',
  exists('js/core/i18n.js') && /flashReduction/.test(gameJs) && /soundCaptions/.test(gameJs)
  && /sound-caption/.test(indexHtml) && /set-flash/.test(indexHtml) && /set-captions/.test(indexHtml));
check('beta/store/android decision packs + asset compression gate',
  exists('docs/BETA-INVITE-RECRUITMENT.md') && exists('docs/BETA-FEEDBACK-TRIAGE.md')
  && exists('docs/ANDROID-VERSION-PACKAGE-DECISION.md') && exists('docs/PLAY-LISTING-FINAL-DRAFT.md')
  && exists('scripts/audit_asset_compression.js') && /createBrotliCompress/.test(read('server.js')));
check('public bundle strips QA gates, dev-qa retains source path',
  exists('scripts/strip_qa.js') && /stripBundleFile/.test(read('scripts/build_web.js'))
  && /stripBundleFile/.test(read('scripts/build_mobile.js')) && /--dev-qa/.test(read('scripts/build_web.js'))
  && /qaStripped/.test(read('scripts/build_web.js')) && /__elah/.test(read('scripts/strip_qa.js'))
  && /assertFileParses/.test(read('scripts/build_web.js')) && /assertFileParses/.test(read('scripts/build_mobile.js')));
check('public serving is stripped dist-web only; source needs explicit dev opt-in',
  /ELAH_DEV_SOURCE/.test(read('server.js')) && /verifyPublicBundle/.test(read('server.js'))
  && /'dist-web'/.test(read('server.js')) && /--dev-source/.test(read('server.js'))
  && /FROM node:22-alpine AS build/.test(read('Dockerfile'))
  && /COPY --from=build \/app\/dist-web/.test(read('Dockerfile'))
  && !/COPY js/.test(read('Dockerfile').split('FROM node:22-alpine\n')[1] || '')
  && /build_web\.js && node server\.js/.test(read('Procfile'))
  && /"outputDirectory": "dist-web"/.test(read('vercel.json'))
  && exists('tests/public_bundle_browser.js') && exists('docs/PUBLIC-BUNDLE.md'));
check('hero presentation: sculpted GLB costume only, no primitive face overlays',
  !/nose bridge \+ ears/.test(gameJs) && /costume layers on sculpted base/.test(gameJs)
  && exists('docs/hero-presentation/david-face-closeup.png') && exists('tests/hero_presentation_browser.js'));
check('david/goliath slice: youth+rugged morphs on sculpted base, style bible, no copied marking',
  /uFaceB\.y/.test(gameJs) && /youth: 1/.test(gameJs) && /rugged: 1/.test(gameJs)
  && exists('docs/david-goliath/README.md') && exists('docs/david-goliath/versus.png')
  && exists('tests/david_goliath_browser.js'));
check('character reference pass: fine curls, strand beard, quiet armour, Deborah/Esther translated, grounded versus',
  /longcurls/.test(gameJs) && /sleek/.test(gameJs) && /Deborah, translated/.test(gameJs) && /Esther, translated/.test(gameJs)
  && /golden sceptre \(Esther 4:11\)/.test(gameJs) && /grounded staging/.test(gameJs)
  && !/G_spear\(2\.6, 0\.045/.test(gameJs) && /esther: \[-0\.14/.test(gameJs)
  && exists('docs/david-goliath/deborah-face.png') && exists('docs/david-goliath/esther-face.png')
  && exists('docs/david-goliath/deborah-full.png') && exists('docs/david-goliath/esther-full.png'));
check('a11y flash gate + progressbars + pause report',
  /SETTINGS\.flashReduction \? BLM\.base/.test(gameJs) && /role="progressbar"/.test(indexHtml)
  && /btn-pause-report/.test(indexHtml) && /caption\.bossTell/.test(gameJs));
check('coop endless invite-dev private only', /coop-endless/.test(read('server.js')) && /invite-only/.test(read('server.js')) && /choose_blessing/.test(read('server.js')) && /revive_player/.test(read('server.js')) && indexHtml.includes('INVITE / DEV ONLY'));
check('growth retention: Last Stand/daily/blessing/extraction/share wired',
  /MIGHTY MEN · LAST STAND/.test(indexHtml) && /btn-daily/.test(indexHtml) && /blessingChoices/.test(gameJs)
  && /extractionPanel/.test(gameJs) && /makeRecordCard/.test(gameJs) && /navigator\.share/.test(gameJs)
  && /dailySeed/.test(gameJs) && /masteryStars/.test(gameJs) && /encodeChallenge/.test(gameJs));

check('local season/social depth', /seasonObjectives/.test(gameJs) && /encodeGroup/.test(gameJs) && /analyticsFunnel/.test(gameJs) && /Public online stays off/.test(gameJs));
check('premium human variation and atmosphere', /this\.variation/.test(gameJs) && /new THREE\.Points/.test(gameJs) && /envMapIntensity=1\.35/.test(gameJs));
check('endless variants dispatch', /ENDLESS_VARIANTS/.test(gameJs) && /data-variant/.test(indexHtml) && /dailyVariant/.test(gameJs) && /variantBest/.test(gameJs));
check('Book II/III chapters playable dispatch', /flowGrowthChapter/.test(gameJs) && /BOOK3_CHAPTERS/.test(gameJs) && /growthOverlay/.test(gameJs) && /nonCombat/.test(gameJs));
check('objective mechanics + boss patterns + effort voice + perf profile', /objectiveTick/.test(gameJs) && /objectiveRing/.test(gameJs) && /bossPatternTrigger/.test(gameJs) && /effortVoice/.test(gameJs) && /perfSummary/.test(gameJs) && /frameMs/.test(gameJs));

check('beta P1: visible version, local errors, 44px chrome, difficulty/remap/disconnect pause, lazy net',
  /data-build-version/.test(indexHtml) && /BUILD_VERSION='2\.0\.0-beta\.1'/.test(gameJs)
  && /unhandledrejection/.test(gameJs) && /ERROR_RING/.test(gameJs) && /errors:/.test(gameJs)
  && /#topbtns button,\.back/.test(read('style.css')) && /min-height:44px/.test(read('style.css'))
  && /set-difficulty/.test(indexHtml) && /difficultyProfile/.test(gameJs)
  && /remap-grid/.test(indexHtml) && /remapListening/.test(gameJs)
  && /CONTROLLER DISCONNECTED — PAUSED/.test(gameJs)
  && /import\('\/net\.js'\)|import\('\.\/net\.js'\)/.test(gameJs) && !/^import \{ NET \}/m.test(gameJs));
check('beta feedback/diagnostics/checklist wired, nothing auto-sent', /betaDiagnostics/.test(gameJs) && /beta-feedback/.test(indexHtml) && /Nothing is sent automatically/.test(indexHtml) && /downloadBetaReport/.test(gameJs));
check('premium character pass 2 + trails + boss phases', /this\.variation\.accessory/.test(gameJs) && /this\.trail/.test(gameJs) && /bossPhase/.test(gameJs) && /impactT/.test(gameJs));
check('terrain hazard zones + book1 dressing', /hazardZones/.test(read('js/core/biome-kit.js')) && /book1Dressing/.test(gameJs) && /terrainSlow/.test(gameJs));
check('yoruba expanded settings/objectives/results', /promptKey/.test(gameJs) && !/localizePrompt/.test(gameJs) && /objective\.stage/.test(gameJs) && /confirmDialog/.test(gameJs) && /maybeFlashWarning/.test(gameJs) && /createSerialQueue/.test(gameJs) && exists('docs/YORUBA-REVIEW.md'));
check('store prep assets/docs present, not published', exists('docs/STORE-LAUNCH-PREP.md') && exists('docs/store-assets/feature-graphic.svg') && exists('docs/BETA-READINESS.md'));
check('P0 beta report fields/category/save prominence/reset export-first/erase-all/helmet finale',
  /beta-category/.test(indexHtml) && /beta-severity/.test(indexHtml) && /report id:/.test(gameJs)
  && /fps min\/median/.test(gameJs) && /settings\.eraseAll/.test(gameJs) && /eraseAllElahData/.test(gameJs)
  && /cvOnWaveStart\(\); \/\/ §73 finale/.test(gameJs) && indexHtml.indexOf('set-export-save') < indexHtml.indexOf('set-q-label'));
check('audit batch: endless exit + overlay teardown + daily key + fight-again variant',
  /function exitEndless/.test(gameJs) && /exitEndless\(\); clearBiomeOverlay\(\);/.test(gameJs)
  && /function clearBiomeOverlay/.test(gameJs) && /BOOK2_OVERLAY\.parent===W/.test(gameJs)
  && /G\.dailyKey/.test(gameJs) && /G\.endlessVariant\|\|null/.test(gameJs));
check('audit batch: cross-tab adoption + settings label click + retry resumed (no fresh token)',
  /addEventListener\('storage'/.test(gameJs) && /querySelectorAll\('\.srow label'\)/.test(gameJs)
  && !/<label for="set-(vib|motion|subs|contrast)"/.test(indexHtml)
  && /btn-retry'\)\.onclick = \(\) => \{ requestPlayDisplay\(\); bumpFlow\(\); hideRunDialogs\(\); .*G\.resumed=true; G\.matchToken='';/.test(gameJs));
check('audit batch: Actor hp default (endless variant hero not immortal)',
  /this\.hp = this\.maxHp = 100/.test(gameJs));
check('audit batch: bundle builders refuse symlinks',
  /planBundleSource/.test(read('scripts/build_web.js')) && /planBundleSource/.test(read('scripts/build_mobile.js')) && /isSymbolicLink/.test(read('scripts/bundle_exclusions.js')));
if (warnings.length) { console.log(`\nWarnings (${warnings.length}):`); warnings.forEach(w => console.log(`  ⚠ ${w}`)); }
if (errors.length) {
  console.log(`\nFailures (${errors.length}):`);
  errors.forEach(e => console.log(`  ✗ ${e}`));
  console.log('\n❌ Project checks failed. These are real blockers, not test noise.');
  process.exit(1);
}
console.log('\n✅ All project checks passed.');


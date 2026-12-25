// P1-8/P1-12 browser acceptance: simultaneous stick + combat-button hold +
// camera drag must not fight; a second finger never steals the camera or
// cancels another finger's sprint/push hold; cancel/blur clear stuck input.
// Also checks the facilitator session summary is visible in Settings and
// included in the copy/download diagnostics export.
// Serves the dev source (window.__elah QA hook); synthetic PointerEvents
// stand in for fingers, labelled as such — not a real-device claim.
// Usage: node tests/touch_multitouch_browser.js
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CHROME_CANDIDATES = [process.env.ELAH_CHROME, path.join(process.env.HOME || '', '.cache/elah-chrome/chrome-linux64/chrome'), '/opt/meta-chromium/chrome', 'chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable'].filter(Boolean);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function serve() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '') || 'index.html';
      const file = path.join(ROOT, rel);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function launchChrome() {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-touch-chrome-'));
  for (const bin of CHROME_CANDIDATES) {
    const proc = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--window-size=960,540', '--remote-debugging-port=0', `--user-data-dir=${userData}`, 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
    const wsUrl = await new Promise(resolve => {
      let buf = '';
      const to = setTimeout(() => resolve(null), 15000);
      proc.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(to); resolve(m[1]); } });
      proc.on('error', () => { clearTimeout(to); resolve(null); });
      proc.on('exit', () => { clearTimeout(to); resolve(null); });
    });
    if (wsUrl) return { proc, wsUrl, userData };
    try { proc.kill('SIGKILL'); } catch {}
  }
  throw new Error(`No usable Chromium found. Tried: ${CHROME_CANDIDATES.join(', ')}. Set ELAH_CHROME.`);
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = [];
    ws.addEventListener('message', ev => { const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) { const { resolve, reject } = this.pending.get(msg.id); this.pending.delete(msg.id); msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result); }
      else if (msg.method) this.handlers.forEach(h => h(msg)); }); }
  send(method, params = {}, sessionId) { const id = ++this.id;
    return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); }); }
  on(fn) { this.handlers.push(fn); }
}

const SCENARIO = `(async () => {
  const ev = (id, type, pointerId, x, y) => document.getElementById(id)
    .dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', isPrimary: pointerId === 11, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  const inp = () => window.__elah.input();
  const out = {};
  // Finger 11: joystick pushed right.
  ev('stick-zone', 'pointerdown', 11, 100, 300); ev('stick-zone', 'pointermove', 11, 145, 300);
  out.stickX = +inp().x.toFixed(2);
  // Second finger in the stick zone must not steal it.
  ev('stick-zone', 'pointerdown', 19, 60, 300); ev('stick-zone', 'pointermove', 19, 20, 300);
  out.stickXAfterStealTry = +inp().x.toFixed(2);
  // Fingers 12+13 both hold attack (sprint); lifting 12 keeps sprint.
  ev('b-attack', 'pointerdown', 12, 880, 450); ev('b-attack', 'pointerdown', 13, 880, 450);
  ev('b-attack', 'pointerup', 12, 880, 450);
  out.sprintAfterOneLift = inp().sprint;
  // Sliding off the button must not cancel the hold either.
  ev('b-attack', 'pointerleave', 13, 700, 450);
  out.sprintAfterSlideOff = inp().sprint;
  // Finger 14 drags the camera on empty canvas while stick+attack held.
  const yaw0 = inp().yaw;
  ev('c', 'pointerdown', 14, 600, 200); ev('c', 'pointermove', 14, 500, 200);
  out.yawDeltaDrag = +(inp().yaw - yaw0).toFixed(3);
  out.stickXDuringDrag = +inp().x.toFixed(2);
  out.sprintDuringDrag = inp().sprint;
  // Finger 15 lands on canvas: must not steal/reset the drag.
  ev('c', 'pointerdown', 15, 700, 200); ev('c', 'pointermove', 15, 600, 200);
  out.yawDeltaStealTry = +(inp().yaw - yaw0).toFixed(3);
  ev('c', 'pointermove', 14, 450, 200);
  out.yawDeltaAfterStealTry = +(inp().yaw - yaw0).toFixed(3);
  ev('c', 'pointerup', 15, 600, 200); ev('c', 'pointercancel', 14, 450, 200);
  const yaw1 = inp().yaw;
  ev('c', 'pointermove', 14, 300, 200);
  out.yawDeltaAfterCancel = +(inp().yaw - yaw1).toFixed(3);
  // Push: two fingers, lift one, cancel the other.
  ev('b-push', 'pointerdown', 16, 850, 300); ev('b-push', 'pointerdown', 17, 850, 300);
  ev('b-push', 'pointerup', 16, 850, 300);
  out.pushAfterOneLift = inp().push;
  ev('b-push', 'pointercancel', 17, 850, 300);
  out.pushAfterCancel = inp().push;
  // Release stick + attack; then blur with fresh holds clears everything.
  ev('stick-zone', 'pointercancel', 11, 145, 300); ev('b-attack', 'pointerup', 13, 880, 450);
  out.afterRelease = { x: inp().x, sprint: inp().sprint };
  ev('stick-zone', 'pointerdown', 21, 100, 300); ev('stick-zone', 'pointermove', 21, 145, 300);
  ev('b-attack', 'pointerdown', 22, 880, 450);
  window.dispatchEvent(new Event('blur'));
  out.afterBlur = { x: inp().x, sprint: inp().sprint };
  // Controls batch: touch opacity slider affects touch buttons only.
  const opSlider = document.getElementById('set-touch-opacity');
  opSlider.value = '50'; opSlider.dispatchEvent(new Event('input', { bubbles: true }));
  out.touchOpacitySetting = window.__elah.settings().touchOpacity;
  out.attackOpacity = getComputedStyle(document.getElementById('b-attack')).opacity;
  out.hudOpacity = getComputedStyle(document.getElementById('hud')).opacity;
  opSlider.value = '100'; opSlider.dispatchEvent(new Event('input', { bubbles: true }));
  // Push toggle: tap latches on, second finger does not flip it, tap again off.
  document.querySelector('#set-push-mode button[data-push-mode="toggle"]').click();
  ev('b-push', 'pointerdown', 31, 850, 300); ev('b-push', 'pointerup', 31, 850, 300);
  out.pushLatchedAfterTap = inp().push;
  ev('b-push', 'pointerdown', 32, 850, 300); ev('b-push', 'pointerdown', 33, 850, 300);
  ev('b-push', 'pointerup', 32, 850, 300); ev('b-push', 'pointerup', 33, 850, 300);
  out.pushLatchAfterTwoFingers = inp().pushLatch;
  ev('b-push', 'pointerdown', 34, 850, 300); ev('b-push', 'pointerup', 34, 850, 300);
  out.pushRelatchedAfterTap = inp().push;
  ev('b-push', 'pointerdown', 37, 850, 300); ev('b-push', 'pointerup', 37, 850, 300);
  out.pushUnlatchedAfterSecondTap = inp().push;
  document.querySelector('#set-push-mode button[data-push-mode="hold"]').click();
  // Attack-sprint toggle is escape-only + moving-only: taps on the menu
  // (stationary, then with the stick held) must never latch/pre-arm it.
  // The positive latch path is unit-tested (nextSprintLatch) since this
  // scenario cannot reach the escape stage.
  document.querySelector('#set-sprint-mode button[data-sprint-mode="toggle"]').click();
  ev('b-attack', 'pointerdown', 35, 880, 450); ev('b-attack', 'pointerup', 35, 880, 450);
  out.sprintLatchedAfterTap = inp().sprintLatch;
  ev('stick-zone', 'pointerdown', 38, 100, 300); ev('stick-zone', 'pointermove', 38, 145, 300);
  ev('b-attack', 'pointerdown', 36, 880, 450); ev('b-attack', 'pointerup', 36, 880, 450);
  out.sprintLatchedAfterMovingMenuTap = inp().sprintLatch;
  ev('stick-zone', 'pointercancel', 38, 145, 300);
  document.querySelector('#set-sprint-mode button[data-sprint-mode="hold"]').click();
  // Movement remap: forward W -> U via the grid; U moves, arrows still move.
  document.querySelector('#remap-grid button[data-remap="forward"]').click();
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyU', bubbles: true, cancelable: true }));
  out.remappedForward = window.__elah.settings().remap.forward;
  // §47: a visible menu owns the keyboard — movement keys must not leak
  // into gameplay behind it. Hide the menu (QA setup) to prove the remap
  // itself drives movement once no UI screen is open.
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyU', bubbles: true }));
  await new Promise(r => setTimeout(r, 150));
  out.kySuppressedInMenu = inp().ky;
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyU', bubbles: true }));
  document.querySelectorAll('.screen.show').forEach(el => el.classList.remove('show'));
  // ky is recomputed on the input frame; on a slow SwiftShader CI runner a
  // fixed 150ms wait can read the stale 0 before any frame runs (§91 CI).
  // Poll for the expected value with a bounded wait instead.
  const waitKy = async want => {
    const t0 = Date.now();
    while (inp().ky !== want && Date.now() - t0 < 5000) await new Promise(r => setTimeout(r, 50));
    return inp().ky;
  };
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyU', bubbles: true }));
  out.kyRemappedForward = await waitKy(-1);
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyU', bubbles: true }));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', bubbles: true }));
  out.kyArrowAlias = await waitKy(-1);
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp', bubbles: true }));
  document.getElementById('menu').classList.add('show');
  document.getElementById('remap-reset').click();
  out.forwardAfterReset = window.__elah.settings().remap.forward;
  out.cameraRightAfterReset = window.__elah.settings().remap.cameraRight;
  // Gyro honest N/A on a sensorless desktop browser.
  out.gyroBtn = document.getElementById('set-gyro').textContent;
  out.gyroState = window.__elah.gyro();
  // Facilitator session summary (P1-12): Settings text + export contents.
  out.summaryText = document.getElementById('beta-session-summary').textContent;
  out.session = window.__elah.session();
  out.diagnosticsHasSession = window.__elah.diagnostics().includes('session: session ');
  // One-hand layouts: stick + every combat button on one side of midline.
  const centres = () => { const c = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return Math.round(r.x + r.width / 2); };
    return ['stick','b-attack','b-sling','b-dodge','b-parry','b-lock','b-push','b-exec'].map(c); };
  document.getElementById('touch').classList.remove('hidden');
  document.getElementById('b-push').classList.add('on');
  document.getElementById('b-exec').classList.remove('hidden');
  document.querySelector('#set-touch-layout button[data-tl="one-right"]').click();
  out.oneRight = centres(); out.oneRightSetting = window.__elah.settings().touchLayout;
  document.querySelector('#set-touch-layout button[data-tl="one-left"]').click();
  out.oneLeft = centres(); out.oneLeftSetting = window.__elah.settings().touchLayout;
  document.querySelector('#set-touch-layout button[data-tl="one-right-large"]').click();
  out.oneRightLarge = centres(); out.oneRightLargeSetting = window.__elah.settings().touchLayout;
  out.execTopLarge = Math.round(document.getElementById('b-exec').getBoundingClientRect().y);
  document.querySelector('#set-touch-layout button[data-tl="one-left-large"]').click();
  out.oneLeftLarge = centres(); out.oneLeftLargeSetting = window.__elah.settings().touchLayout;
  out.mid = Math.round(innerWidth / 2);
  const ts = document.getElementById('set-textscale'); ts.value = '140'; ts.dispatchEvent(new Event('input', { bubbles: true }));
  out.textScale = window.__elah.settings().textScale;
  out.textScaleVar = getComputedStyle(document.documentElement).getPropertyValue('--text-scale').trim();
  ts.value = '100'; ts.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#set-touch-layout button[data-tl="large"]').click();
  out.largeWidths = { push: Math.round(document.getElementById('b-push').getBoundingClientRect().width),
    exec: Math.round(document.getElementById('b-exec').getBoundingClientRect().width),
    setting: window.__elah.settings().touchLayout,
    cls: document.getElementById('touch').className };
  document.querySelector('#set-touch-layout button[data-tl="standard"]').click();
  document.getElementById('b-push').classList.remove('on');
  document.getElementById('b-exec').classList.add('hidden');
  return out;
})()`;

async function main() {
  const { server, port } = await serve();
  const chrome = await launchChrome();
  const errors = [];
  let ws;
  try {
    ws = new WebSocket(chrome.wsUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const cdp = new CDP(ws);
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => cdp.send(m, p, sessionId);
    await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
    cdp.on(msg => { if (msg.sessionId === sessionId && msg.method === 'Runtime.exceptionThrown') errors.push('exception'); });
    const evaluate = async expr => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; };
    await S('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    const t0 = Date.now();
    while (!(await evaluate(`!!(window.__elah && window.__elah.input && document.getElementById('menu')?.classList.contains('show'))`))) {
      if (Date.now() - t0 > 120000) throw new Error('menu timeout');
      await sleep(400);
    }
    const r = await evaluate(SCENARIO);
    // §40: one-hand arc at short landscape 640x360 — centres stay on
    // their side of midline and EXECUTE clears the top buttons.
    await S('Emulation.setDeviceMetricsOverride', { width: 640, height: 360, deviceScaleFactor: 1, mobile: true });
    await sleep(300);
    r.shortOne = await evaluate(`(() => {
      document.getElementById('touch').classList.remove('hidden');
      document.getElementById('b-push').classList.add('on');
      document.getElementById('b-exec').classList.remove('hidden');
      const geo = () => { const c = id => { const b = document.getElementById(id).getBoundingClientRect(); return { cx: Math.round(b.x + b.width / 2), top: Math.round(b.y) }; };
        return Object.fromEntries(['stick','b-attack','b-sling','b-dodge','b-parry','b-lock','b-push','b-exec'].map(id => [id, c(id)])); };
      document.querySelector('#set-touch-layout button[data-tl="one-right"]').click();
      const right = geo();
      document.querySelector('#set-touch-layout button[data-tl="one-left"]').click();
      const left = geo();
      document.querySelector('#set-touch-layout button[data-tl="one-right-large"]').click();
      const rightLarge = geo();
      document.querySelector('#set-touch-layout button[data-tl="one-left-large"]').click();
      const leftLarge = geo();
      document.querySelector('#set-touch-layout button[data-tl="standard"]').click();
      document.getElementById('b-push').classList.remove('on');
      document.getElementById('b-exec').classList.add('hidden');
      return { right, left, rightLarge, leftLarge, mid: Math.round(innerWidth / 2), h: innerHeight };
    })()`);
    await S('Emulation.clearDeviceMetricsOverride', {});
    const near = (a, b) => Math.abs(a - b) < 0.02;
    const checks = {
      stickMoved: r.stickX > 0.5,
      stickNotStolen: near(r.stickXAfterStealTry, r.stickX),
      sprintSurvivesOneLift: r.sprintAfterOneLift === true,
      sprintSurvivesSlideOff: r.sprintAfterSlideOff === true,
      cameraDragged: near(r.yawDeltaDrag, 0.6), // 100px * 0.006 * sens(1)
      stickHeldDuringDrag: near(r.stickXDuringDrag, r.stickX),
      sprintHeldDuringDrag: r.sprintDuringDrag === true,
      cameraNotStolen: near(r.yawDeltaStealTry, 0.6),
      cameraContinuesAfterStealTry: near(r.yawDeltaAfterStealTry, 0.9),
      cameraStopsAfterCancel: r.yawDeltaAfterCancel === 0,
      pushSurvivesOneLift: r.pushAfterOneLift === true,
      pushClearsOnCancel: r.pushAfterCancel === false,
      releaseClears: r.afterRelease.x === 0 && r.afterRelease.sprint === false,
      blurClears: r.afterBlur.x === 0 && r.afterBlur.sprint === false,
      summaryVisible: /chapters attempted/.test(r.summaryText) && /deaths \d+/.test(r.summaryText),
      sessionLine: /session \d+:\d{2} · chapters attempted/.test(r.session) && /endless best/.test(r.session),
      diagnosticsExport: r.diagnosticsHasSession === true,
      touchOpacityApplied: r.touchOpacitySetting === 0.5 && r.attackOpacity === '0.5' && r.hudOpacity !== '0.5',
      pushToggleLatches: r.pushLatchedAfterTap === true && r.pushLatchAfterTwoFingers === false && r.pushRelatchedAfterTap === true && r.pushUnlatchedAfterSecondTap === false,
      sprintToggleEscapeOnly: r.sprintLatchedAfterTap === false && r.sprintLatchedAfterMovingMenuTap === false,
      movementRemapWorks: r.remappedForward === 'KeyU' && r.kySuppressedInMenu === 0 && r.kyRemappedForward === -1 && r.kyArrowAlias === -1,
      remapResetRestores: r.forwardAfterReset === 'KeyW' && r.cameraRightAfterReset === 'KeyE',
      gyroHonestNA: r.gyroBtn === 'N/A' && r.gyroState && r.gyroState.listening === false,
      oneHandRightCluster: r.oneRightSetting === 'one-right' && r.oneRight.every(x => x > r.mid),
      oneHandLeftCluster: r.oneLeftSetting === 'one-left' && r.oneLeft.every(x => x < r.mid),
      oneHandShortRight: Object.values(r.shortOne.right).every(g => g.cx > r.shortOne.mid) && r.shortOne.right['b-exec'].top > 60,
      oneHandShortLeft: Object.values(r.shortOne.left).every(g => g.cx < r.shortOne.mid) && r.shortOne.left['b-exec'].top > 60,
      oneHandLargeRight: r.oneRightLargeSetting === 'one-right-large' && r.oneRightLarge.every(x => x > r.mid) && r.execTopLarge > 60,
      oneHandLargeLeft: r.oneLeftLargeSetting === 'one-left-large' && r.oneLeftLarge.every(x => x < r.mid),
      oneHandLargeShortRight: Object.values(r.shortOne.rightLarge).every(g => g.cx > r.shortOne.mid) && r.shortOne.rightLarge['b-exec'].top > 60,
      oneHandLargeShortLeft: Object.values(r.shortOne.leftLarge).every(g => g.cx < r.shortOne.mid) && r.shortOne.leftLarge['b-exec'].top > 60,
      largeGeometry: r.largeWidths.setting === 'large' && r.largeWidths.push >= 110 && r.largeWidths.exec >= 86,
      textScale140: r.textScale === 1.4 && r.textScaleVar === '1.4',
      noExceptions: errors.length === 0,
    };
    const failed = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
    console.log(JSON.stringify({ ok: failed.length === 0, checks, result: r, errors }, null, 2));
    if (failed.length) throw new Error('failed checks: ' + failed.join(', '));
  } finally {
    try { if (ws) ws.close(); } catch {}
    try { chrome.proc.kill('SIGKILL'); } catch {}
    server.close();
    fs.rmSync(chrome.userData, { recursive: true, force: true });
  }
}
main().catch(e => { console.error(e); process.exit(1); });

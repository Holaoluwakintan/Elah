// Three.js validation of CC0 character prototypes (dev-only, excluded
// from public/mobile bundles): every character x LOD loads via the
// repo vendor GLTFLoader, rig/clips present, posed bounds sane, and a
// posed lineup screenshot is captured. SwiftShader evidence only.
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const OUT = process.env.ELAH_OUT || path.join(ROOT, 'assets/cc0-prototypes');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function launch() {
  const candidates = [process.env.ELAH_CHROME, path.join(process.env.HOME, '.cache/ms-playwright/chromium-1260/chrome-linux64/chrome'), path.join(process.env.HOME, '.cache/elah-chrome/chrome-linux64/chrome'), '/opt/meta-chromium/chrome', 'chromium', 'google-chrome'].filter(Boolean);
  for (const bin of candidates) {
    const dir = fs.mkdtempSync('/tmp/elah-proto-chrome-');
    const proc = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--window-size=1400,900', '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
    const ws = await new Promise(resolve => { let buf = ''; const to = setTimeout(() => resolve(null), 15000); proc.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(to); resolve(m[1]); } }); proc.on('error', () => { clearTimeout(to); resolve(null); }); proc.on('exit', () => { clearTimeout(to); resolve(null); }); });
    if (ws) return { proc, ws, bin };
    try { proc.kill('SIGKILL'); } catch {}
  }
  throw new Error('No Chromium found; set ELAH_CHROME');
}
(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-proto-data-'));
  const port = 19391 + Math.floor(Math.random() * 400);
  const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), ELAH_DATA_DIR: dataDir, ELAH_DEV_SOURCE: '1', ELAH_DEV_ARENA: '1', ELAH_ONLINE: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const base = `http://127.0.0.1:${port}`;
  const report = { when: new Date().toISOString(), consoleErrors: [], exceptions: [], failedRequests: [], characters: {} };
  let chrome;
  try {
    for (let i = 0; i < 60; i++) { try { const r = await fetch(base + '/healthz'); if (r.ok) break; } catch {} await sleep(250); }
    chrome = await launch();
    const ws = new WebSocket(chrome.ws);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    let id = 0; const pending = new Map(), handlers = [];
    ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } else if (m.method) handlers.forEach(h => h(m)); });
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => send(m, p, sessionId);
    await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable'); await S('Network.enable');
    handlers.push(m => { if (m.sessionId !== sessionId) return; if (m.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(m.params.type)) report.consoleErrors.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' ')); if (m.method === 'Runtime.exceptionThrown') report.exceptions.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) if (!m.params.response.url.endsWith('/favicon.ico')) report.failedRequests.push({ url: m.params.response.url, status: m.params.response.status }); });
    const ev = async expr => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 1200)); return r.result.value; };
    await S('Page.navigate', { url: `${base}/character-compare.html?dev=1` });
    await sleep(800);
    report.characters = await ev(`(async () => {
      const THREE = await import('/vendor/three.module.min.js');
      const { GLTFLoader } = await import('/vendor/addons/loaders/GLTFLoader.js');
      const loader = new GLTFLoader();
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x2a2f3a);
      const cam = new THREE.PerspectiveCamera(42, 1400/900, 0.1, 100);
      cam.position.set(0, 1.5, 5.2); cam.lookAt(0, 1.05, 0);
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setSize(1400, 900);
      renderer.domElement.style.cssText='position:fixed;inset:0;z-index:9999'; document.body.appendChild(renderer.domElement);
      scene.add(new THREE.HemisphereLight(0xfff2e0, 0x334, 1.1));
      const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 4, 3); scene.add(key);
      const out = {};
      const names = ['david', 'goliath', 'deborah', 'esther'];
      const clips = { david: ['sling', 1.05], goliath: ['attack', 0.5], deborah: ['victory', 1.2], esther: ['prayer', 1.2] };
      for (let ni = 0; ni < names.length; ni++) {
        const name = names[ni]; out[name] = {};
        for (const lod of ['', '-lod1', '-lod2']) {
          const gltf = await loader.loadAsync('/assets/cc0-prototypes/' + name + '-base' + lod + '.glb');
          let bones = 0, skinned = 0, tris = 0;
          gltf.scene.traverse(o => {
            if (o.isBone) bones++;
            if (o.isSkinnedMesh) { skinned++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; }
          });
          const mixer = new THREE.AnimationMixer(gltf.scene);
          const [clipName, at] = clips[name];
          const clip = gltf.animations.find(a => a.name === clipName) || gltf.animations[0];
          if (clip) { mixer.clipAction(clip).play(); mixer.update(at); }
          gltf.scene.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(gltf.scene);
          out[name][lod || 'lod0'] = {
            bones, skinnedMeshes: skinned, triangles: Math.round(tris),
            animations: gltf.animations.map(a => a.name),
            boundsY: [Math.round(box.min.y * 1000) / 1000, Math.round(box.max.y * 1000) / 1000],
          };
          if (!lod) { gltf.scene.position.x = (ni - 1.5) * 1.15; scene.add(gltf.scene); }
        }
      }
      renderer.render(scene, cam);
      window.__protoScene = { renderer, scene, cam };
      return out;
    })()`);
    await sleep(600);
    await ev(`window.__protoScene.renderer.render(window.__protoScene.scene, window.__protoScene.cam)`);
    const { data } = await S('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, 'threejs-posed-validation.png'), Buffer.from(data, 'base64'));
    const bad = [];
    for (const [name, lods] of Object.entries(report.characters)) {
      for (const [lod, s] of Object.entries(lods)) {
        if (s.bones < 40) bad.push(`${name}${lod} bones=${s.bones}`);
        if (s.animations.length < 8) bad.push(`${name}${lod} clips=${s.animations.length}`);
        if (!(s.boundsY[1] > 1.2 && s.boundsY[0] > -0.25)) bad.push(`${name}${lod} bounds=${s.boundsY}`);
      }
    }
    report.bad = bad;
    report.ok = !bad.length && !report.consoleErrors.length && !report.exceptions.length && !report.failedRequests.length;
  } catch (e) { report.ok = false; report.error = e.message; }
  finally {
    fs.writeFileSync(path.join(OUT, 'threejs-validation.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    try { chrome && chrome.proc.kill('SIGKILL'); } catch {}
    try { server.kill('SIGKILL'); } catch {}
    process.exit(report.ok ? 0 : 1);
  }
})();

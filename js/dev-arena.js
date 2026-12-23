import * as THREE from 'three';
import { additiveLife, buildProceduralActorLOD, poseActorLOD, sampleClip } from './core/procedural-actor.js';

const params = new URLSearchParams(location.search);
const realismReplacement = location.pathname.endsWith('realism-replacement.html') || params.get('mode') === 'realism-replacement';
const statsEl = document.getElementById('stats');
if (params.get('dev') !== '1') {
  statsEl.innerHTML = '<span class="warn">Locked:</span> add ?dev=1 for this local development preview. It is excluded from public/mobile bundles.';
  window.__devArena = { ready: false, locked: true, realismReplacement };
  await new Promise(() => {});
}

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, realismReplacement ? 1.75 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = realismReplacement ? 1.12 : 1.0;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(realismReplacement ? 0x87a9c8 : 0x2a2118);
scene.fog = new THREE.Fog(realismReplacement ? 0xb8c4b2 : 0x2a2118, 18, 58);
const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.1, 140);
camera.position.set(0, realismReplacement ? 3.7 : 4.1, realismReplacement ? 11.8 : 12.6);
camera.lookAt(0, 1.15, 0);
scene.add(new THREE.HemisphereLight(0xffe7bd, 0x4a3824, realismReplacement ? 2.0 : 2.3));
const sun = new THREE.DirectionalLight(0xffd9a0, 3.4);
sun.position.set(-7, 12, 7); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -16; sun.shadow.camera.right = 16;
sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -16;
scene.add(sun);
const rim = new THREE.DirectionalLight(0xffb36b, 1.1); rim.position.set(6, 4, -8); scene.add(rim);

function canvasTexture(draw, size = 256, repeat = 8) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
let seed = 1234567;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const groundTex = canvasTexture((g, s) => {
  g.fillStyle = realismReplacement ? '#77613d' : '#6a5638'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = ['#8a7046', '#5d4b31', '#978052', '#6f7a42'][i % 4];
    g.globalAlpha = 0.16 + rnd() * 0.35;
    g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 4, 1 + rnd() * 8);
  }
  g.globalAlpha = 1;
}, 256, 14);
const stoneTex = canvasTexture((g, s) => {
  g.fillStyle = '#7b7268'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) { g.fillStyle = i % 2 ? '#948a7d' : '#625b52'; g.globalAlpha = .25; g.beginPath(); g.arc(rnd()*s, rnd()*s, 2+rnd()*12, 0, 7); g.fill(); }
}, 256, 3);
const clothTex = canvasTexture((g, s) => {
  g.fillStyle = '#7d2f28'; g.fillRect(0, 0, s, s); g.fillStyle = '#d8a84a';
  for (let y = 18; y < s; y += 42) g.fillRect(0, y, s, 5);
  g.fillStyle = '#fff0c8'; for (let x = 16; x < s; x += 42) g.fillRect(x, 0, 3, s);
}, 128, 1);

const terrainGeo = new THREE.PlaneGeometry(64, 46, realismReplacement ? 96 : 48, realismReplacement ? 64 : 32);
{
  const pos = terrainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), d = Math.hypot(x, y);
    const edge = Math.max(0, d - 11) / 18;
    pos.setZ(i, edge * edge * (2.2 + Math.sin(x * .32) * .7 + Math.cos(y * .41) * .5));
  }
  terrainGeo.computeVertexNormals();
}
const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }));
terrain.rotation.x = -Math.PI / 2; terrain.receiveShadow = true; scene.add(terrain);

const ring = new THREE.Mesh(new THREE.RingGeometry(7.7, 8.05, 72), new THREE.MeshStandardMaterial({ map: stoneTex, roughness: .95 }));
ring.rotation.x = -Math.PI / 2; ring.position.y = .025; ring.receiveShadow = true; scene.add(ring);
const brook = new THREE.Mesh(new THREE.PlaneGeometry(22, 1.15), new THREE.MeshStandardMaterial({ color: 0x4f8296, roughness: .18, metalness: .05, transparent: true, opacity: .82 }));
brook.rotation.x = -Math.PI / 2; brook.rotation.z = -.18; brook.position.set(0, .035, 6.8); scene.add(brook);

function instanced(geo, mat, count, place) {
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let i = 0; i < count; i++) { place(v, e, sc, i); q.setFromEuler(e); m.compose(v, q, sc); mesh.setMatrixAt(i, m); }
  mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh); return mesh;
}
instanced(new THREE.ConeGeometry(.09, .55, 5), new THREE.MeshStandardMaterial({ color: 0x718047, roughness: 1 }), realismReplacement ? 1400 : 650,
  (v,e,s) => { const a=rnd()*Math.PI*2, r=3+rnd()*20; v.set(Math.cos(a)*r,.22,Math.sin(a)*r*.72); e.set((rnd()-.5)*.35,rnd()*3,(rnd()-.5)*.35); const k=.7+rnd()*1.3; s.set(k,k,k); });
instanced(new THREE.DodecahedronGeometry(.32, 0), new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 1 }), 90,
  (v,e,s) => { const a=rnd()*Math.PI*2, r=8.6+rnd()*17; v.set(Math.cos(a)*r,.16,Math.sin(a)*r*.68); e.set(rnd()*3,rnd()*3,rnd()*3); const k=.45+rnd()*1.8; s.set(k,k*.65,k); });
const treeSpots=[]; for(let i=0;i<42;i++){ const side=i%2?1:-1; treeSpots.push({x:side*(11+rnd()*10),z:-9+rnd()*15,k:.75+rnd()*.75}); }
instanced(new THREE.CylinderGeometry(.11,.16,1.5,7), new THREE.MeshStandardMaterial({ color:0x5a4028, roughness:1 }), treeSpots.length,
  (v,e,s,i) => { const t=treeSpots[i]; v.set(t.x,.72*t.k,t.z); e.set(0,i,0); s.set(t.k,t.k,t.k); });
instanced(new THREE.IcosahedronGeometry(1.0, 1), new THREE.MeshStandardMaterial({ color:0x52683a, roughness:1, flatShading:true }), treeSpots.length,
  (v,e,s,i) => { const t=treeSpots[i]; v.set(t.x,1.95*t.k,t.z); e.set(i*.3,i,i*.17); s.set(t.k,t.k*.78,t.k); });
for (let i = -2; i <= 2; i++) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.045,.055,3.4,8), new THREE.MeshStandardMaterial({ color:0x4b3420, roughness:.9 }));
  pole.position.set(i*4.4,1.7,-7.6); pole.castShadow=true; scene.add(pole);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.15,1.7,8,8), new THREE.MeshStandardMaterial({ map:clothTex, side:THREE.DoubleSide, roughness:.92 }));
  banner.position.set(i*4.4+.58,2.55,-7.6); banner.castShadow=true; banner.userData.banner=true; scene.add(banner);
}
if (realismReplacement) {
  const rayMat = new THREE.MeshBasicMaterial({ color:0xffe4a8, transparent:true, opacity:.075, depthWrite:false, side:THREE.DoubleSide });
  for (let i=0;i<5;i++){ const ray=new THREE.Mesh(new THREE.ConeGeometry(1.5+i*.25,18,16,1,true),rayMat); ray.position.set(-7+i*3.4,6,-5); ray.rotation.z=.38; scene.add(ray); }
  const dustGeo=new THREE.BufferGeometry(); const pts=[]; for(let i=0;i<700;i++)pts.push((rnd()-.5)*30,rnd()*5,(rnd()-.5)*22);
  dustGeo.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
  scene.add(new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xffe0aa,size:.035,transparent:true,opacity:.55})));
}

let actors = [];
const clips = ['attack','parry','run','idle','sling','victory','walk','dodge','stagger'];
function rebuildActors(count) {
  for (const a of actors) scene.remove(a.root);
  actors = [];
  const presets = ['hero','enemy','champion','enemy','hero','witness'];
  for (let i=0;i<count;i++) {
    const preset = i === 0 ? 'hero' : i === 1 ? 'champion' : presets[i % presets.length];
    const actor = buildProceduralActorLOD(THREE, preset, {
      height: preset === 'champion' ? 2.35 : 1.68 + (i % 5) * .045,
      build: preset === 'champion' ? 1.38 : .9 + (i % 4) * .09,
      beard: .25 + (i % 5) * .16,
    });
    const angle = count === 1 ? 0 : (i / count) * Math.PI * 2;
    const radius = i < 2 ? 1.65 : 3.4 + (i % 3) * 1.25;
    actor.root.position.set(Math.cos(angle)*radius,0,Math.sin(angle)*radius*.72);
    actor.root.rotation.y = -angle + Math.PI/2;
    actor.clip = clips[i % clips.length]; actor.phase = i * .37; actor.baseY = actor.root.rotation.y;
    scene.add(actor.root); actors.push(actor);
  }
  applyDetail(document.getElementById('detail').value);
}
function applyDetail(detail) {
  for (const a of actors) detail === 'auto' ? a.setAuto() : a.setDetail(detail);
  updateStats();
}
let frameTimes = [], last = performance.now(), paused = false, elapsed = 0;
function actorTotals(detail) {
  return actors.reduce((sum,a)=>{ const s=a.stats[detail]; sum.meshes+=s.meshes; sum.triangles+=s.triangles; return sum; },{meshes:0,triangles:0});
}
function updateStats(extra='') {
  const avg = frameTimes.length ? frameTimes.reduce((a,b)=>a+b,0)/frameTimes.length : 0;
  const sorted=[...frameTimes].sort((a,b)=>a-b); const p95=sorted.length?sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.95))]:0;
  const totals=['high','medium','low'].map(d=>`${d}: ${actorTotals(d).meshes} meshes/${actorTotals(d).triangles.toLocaleString()} tris`).join('\n');
  statsEl.textContent = `${realismReplacement?'Original generated realism-replacement':'Procedural arena'} · ${actors.length} LOD actors\n${totals}\nrenderer: ${renderer.info.render.calls} calls/${renderer.info.render.triangles.toLocaleString()} tris · frame avg ${avg.toFixed(1)}ms p95 ${p95.toFixed(1)}ms${extra?'\\n'+extra:''}`;
  return { avgMs:avg, p95Ms:p95, calls:renderer.info.render.calls, triangles:renderer.info.render.triangles };
}
function renderFrame(t=elapsed) {
  for (const a of actors) poseActorLOD(a, additiveLife(sampleClip(a.clip,t+a.phase),t+a.phase,.65));
  scene.traverse(o=>{ if(o.userData.banner) o.rotation.y=Math.sin(t*1.4+o.position.x)*.13; });
  camera.position.x = Math.sin(t*.11)*1.1; camera.lookAt(0,1.15,0);
  renderer.render(scene,camera);
}
async function benchmark(frames=42) {
  const results={};
  for (const detail of ['high','medium','low','auto']) {
    applyDetail(detail); for(let w=0;w<3;w++){renderFrame(elapsed+w/30);renderer.getContext().finish();}
    const times=[];
    for(let i=0;i<frames;i++){
      const start=performance.now(); renderFrame(elapsed+i/30);
      // Force completion enough for comparative SwiftShader/device evidence.
      renderer.getContext().finish();
      times.push(performance.now()-start);
      if(i%8===0) await new Promise(r=>requestAnimationFrame(r));
    }
    times.sort((a,b)=>a-b);
    results[detail]={frames,avgMs:+(times.reduce((a,b)=>a+b,0)/times.length).toFixed(2),medianMs:+times[Math.floor(times.length/2)].toFixed(2),p95Ms:+times[Math.floor(times.length*.95)].toFixed(2),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,actorTotals:detail==='auto'?null:actorTotals(detail)};
  }
  applyDetail(document.getElementById('detail').value);
  window.__devArena.benchmarkResults=results;
  updateStats('benchmark '+JSON.stringify(results));
  return results;
}
document.getElementById('detail').addEventListener('change',e=>applyDetail(e.target.value));
document.getElementById('count').addEventListener('change',e=>rebuildActors(+e.target.value));
document.getElementById('benchmark').addEventListener('click',()=>benchmark());
document.getElementById('pause').addEventListener('click',e=>{paused=!paused;e.target.textContent=paused?'Play':'Pause';});
rebuildActors(+document.getElementById('count').value);
renderFrame(0.35); updateStats();
window.__devArena={ready:true,locked:false,realismReplacement,actors:()=>actors.length,stats:()=>({high:actorTotals('high'),medium:actorTotals('medium'),low:actorTotals('low'),renderer:{calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}}),setDetail:applyDetail,benchmark,renderFrame};
function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min(100,now-last); last=now;
  if(paused)return;
  elapsed+=dt/1000; frameTimes.push(dt); if(frameTimes.length>90)frameTimes.shift();
  renderFrame(elapsed);
  if(frameTimes.length%5===0)updateStats();
}
requestAnimationFrame(frame);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});

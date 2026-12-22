// ELAH WARRIOR · Optional realism preview (standalone David/Goliath scene).
// Not the main 12-level campaign; no campaign save/settings are shared.
// three.js r160, no build step. Post-processing and the HDR loader are
// dynamic imports so Low never downloads them (Phase 6).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const $ = (id) => document.getElementById(id);
const QS = new URLSearchParams(location.search);
const BOT = QS.has('bot');
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// ---------------------------------------------------------------- quality
// Genuinely tiered (Phase 6): Low caps resolution, disables shadows/post,
// downloads resized textures + LOD models only, and skips the 2.1 MB HDR.
const QP = {
  low:  { dpr: 0.75, shadow: 0,    post: false, bloom: false, dof: false, msaa: 0, grass: 1500,  terrainN: 96,  rocks: 0.35, dust: 40,  army3d: 0, aniso: 1, hdr: false },
  med:  { dpr: 1.15, shadow: 1024, post: true,  bloom: false, dof: false, msaa: 0, grass: 6000,  terrainN: 150, rocks: 0.7,  dust: 140, army3d: 2, aniso: 4, hdr: false },
  high: { dpr: 1.6,  shadow: 2048, post: true,  bloom: true,  dof: true,  msaa: 4, grass: 14000, terrainN: 240, rocks: 1.1,  dust: 280, army3d: 3, aniso: 8, hdr: true },
};
function detectQuality() {
  const q = QS.get('q'); if (q && QP[q]) return q;
  const saved = localStorage.getItem('elah-rt-q'); if (saved && QP[saved]) return saved;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    if (/swiftshader|llvmpipe|mali-g5|mali-t|adreno \(tm\) [2-5]/i.test(gpu)) return 'low';
    if (isTouch) return /adreno \(tm\) [7-9]|apple|mali-g7|immortalis/i.test(gpu) && (navigator.deviceMemory || 4) >= 6 ? 'high' : 'med';
  } catch (e) {}
  return isTouch ? 'med' : 'high';
}
let QNAME = detectQuality(); let Q = QP[QNAME];
let AUTO = !QS.get('q') && !QS.has('noadapt') && localStorage.getItem('elah-rt-auto') !== '0';

// ---------------------------------------------------------------- renderer / scene
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.info.autoReset = false;
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.dpr));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = Q.shadow > 0;
renderer.shadowMap.type = QNAME === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1400);
const FOGC = new THREE.Color('#a9a79c');
scene.fog = new THREE.FogExp2(FOGC, 0.0026);
const ENVI = 2.4;   // image-based light strength
const SKYK = 4.0;   // sky jpg stored at x4

// sun direction from the HDRI's sun pixel (goegap: u 0.608, elevation 46.6 deg)
const SUN_AZ = (0.608 - 0.5) * Math.PI * 2, SUN_EL = THREE.MathUtils.degToRad(24);
const SUN_DIR = new THREE.Vector3(Math.cos(SUN_EL) * Math.cos(SUN_AZ), Math.sin(SUN_EL), Math.cos(SUN_EL) * Math.sin(SUN_AZ)).normalize();
const sun = new THREE.DirectionalLight(new THREE.Color('#ffd8a6'), 3.5);
sun.castShadow = Q.shadow > 0;
sun.shadow.mapSize.set(Q.shadow, Q.shadow);
const SC = sun.shadow.camera; SC.left = -26; SC.right = 26; SC.top = 26; SC.bottom = -26; SC.near = 1; SC.far = 200;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;
scene.add(sun, sun.target);

// ---------------------------------------------------------------- loading
const manager = new THREE.LoadingManager();
const setLoadStatus = (t) => { const el = $('lstatus'); if (el) el.textContent = t; };
manager.onProgress = (u, a, b) => { $('lprog').style.width = (a / b * 100).toFixed(0) + '%'; setLoadStatus(`Loading ${QNAME.toUpperCase()} preview assets… ${a}/${b}`); };
const texLoader = new THREE.TextureLoader(manager);
const gltfLoader = new GLTFLoader(manager); gltfLoader.setMeshoptDecoder(MeshoptDecoder);
const maxAniso = Math.min(Q.aniso, renderer.capabilities.getMaxAnisotropy());
// Tiered texture paths: Low/Medium download resized derivatives generated by
// scripts/build_realism_textures.py; High uses the originals.
function texPath(path) {
  if (QNAME === 'high') return path;
  return path.replace(/^assets\//, `assets/realism-${QNAME}/`);
}
const textureLoads = [];
function tex(path, srgb, rep = true) {
  let t;
  const done = new Promise((res, rej) => {
    t = texLoader.load(texPath(path), () => res(t), undefined, rej);
  });
  textureLoads.push(done);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = maxAniso; return t;
}
const TX = {};
for (const k of ['ground', 'slope', 'brook', 'linen', 'wool', 'leather', 'metal']) {
  TX[k + '_d'] = tex(`assets/tex/${k}_d.jpg`, true);
  TX[k + '_n'] = tex(`assets/tex/${k}_n.jpg`, false);
  TX[k + '_r'] = tex(`assets/tex/${k}_r.jpg`, false);
}
TX.scales_n = tex('assets/real/tex/scales_n.png', false);
TX.olive_d = tex('assets/real/olive_d.jpg', true, false); TX.olive_a = tex('assets/real/olive_a.jpg', false, false);
const skyTex = tex('assets/real/sky_goegap.jpg', false, false);
const gltfP = (p) => new Promise((res, rej) => gltfLoader.load(p, res, undefined, rej));
// HDR environment is High-only; Low/Medium build image-based light from the
// (already downloaded, tier-sized) sky photo instead of a 2.1 MB HDR file.
const hdrP = Q.hdr
  ? import('three/addons/loaders/RGBELoader.js').then(({ RGBELoader }) => new Promise((res, rej) => new RGBELoader(manager).load('assets/real/goegap_1k.hdr', res, undefined, rej)))
  : Promise.resolve(null);
// Model set per tier: Low gets LOD boulders/stones/shrub only.
const MODEL_SETS = {
  low: ['namaqualand_boulder_02_lod1', 'namaqualand_boulder_05_lod1', 'namaqualand_stones_01', 'shrub_04'],
  med: ['namaqualand_boulder_02', 'namaqualand_boulder_05', 'namaqualand_stones_01', 'shrub_04', 'dead_tree_trunk', 'namaqualand_boulder_02_lod1', 'namaqualand_boulder_05_lod1'],
  high: ['namaqualand_boulder_02', 'namaqualand_boulder_05', 'namaqualand_stones_01', 'shrub_04', 'dead_tree_trunk', 'dry_branches_medium_01', 'namaqualand_boulder_02_lod1', 'namaqualand_boulder_05_lod1'],
};
const MODELS = MODEL_SETS[QNAME];
// realistic humans: MakeHuman (CC0) body, eyes, brows, lashes and hair, rigged + retargeted to the same clips (?oldbody = the old mannequin)
const MH = !QS.has('oldbody');
if (MH) {
  const mt = (p, srgb) => { const t = tex(p, srgb, false); t.flipY = false; return t; };
  for (const k of ['skin_y', 'skin_m', 'eye', 'hair_short_d', 'hair_crop_d', 'hair_curly_d', 'brows_d', 'lashes_d']) TX['mh_' + k] = mt(`assets/mh/${k}.jpg`, true);
  for (const k of ['skin_n', 'hair_short_a', 'hair_crop_a', 'hair_curly_a', 'brows_a', 'lashes_a', 'beard_m_a']) TX['mh_' + k] = mt(`assets/mh/${k}.jpg`, false);
}
// Low-poly distant bodies are only used by Medium/High front-rank extras.
const LOBODY = MH && Q.army3d > 0 && !QS.has('nolod') ? gltfP('assets/real/mh/human_lo.glb').catch(() => null) : Promise.resolve(null);
// Critical loads include every external texture: TAP TO BEGIN must not appear
// while textures are still popping in.
const loads = Promise.all([
  MH ? Promise.all([gltfP('assets/real/mh/human_m.glb')]) : gltfP('assets/hero2.glb').then((g) => [g]),
  hdrP,
  Promise.all(MODELS.map((m) => gltfP(`assets/models/${m}.glb`))).then((list) => Object.fromEntries(MODELS.map((m, i) => [m, list[i]]))),
  Promise.all(textureLoads),
]);

// olive / terebinth-like trees on the valley sides: 8-view impostors baked offline (Blender Cycles) from Poly Haven's
// CC0 "Island Tree 02" (1.7M polys), drawn as camera-facing cards that pick the baked view nearest the camera's bearing.
const TREE_W = 7.464, TREE_H = 4.432, TREE_B = 0.047;
function buildTrees(rnd) {
  const n = QNAME === 'high' ? 100 : QNAME === 'med' ? 70 : 32;
  const geo = new THREE.PlaneGeometry(TREE_W, TREE_H).translate(0, TREE_H / 2 - TREE_B, 0);
  const mat = new THREE.MeshBasicMaterial({ map: TX.olive_d, alphaMap: TX.olive_a, alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color(QS.get('treec') || '#e4ddce') });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `
      vec3 ip = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float sc = length(instanceMatrix[1].xyz);
      vec3 toC = cameraPosition - ip; toC.y = 0.0;
      float ang = atan(toC.x, toC.z);
      vec3 right = normalize(vec3(toC.z, 0.0, -toC.x));
      vec3 wp = ip + right * position.x * sc + vec3(0.0, position.y * sc, 0.0);
      vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      float idx = mod(floor(ang / 6.2831853 * 8.0 + 0.5) + 8.0, 8.0);
      vMapUv.x = (idx + uv.x) / 8.0;
      #ifdef USE_ALPHAMAP
      vAlphaMapUv.x = vMapUv.x;
      #endif`);
  };
  const P = [];
  for (let k = 0; k < n * 4 && P.length < n; k++) {
    const z = -230 + rnd() * 380; const side = rnd() < 0.5 ? -1 : 1;
    const near = rnd() < 0.3; const x = riverX(z) * 0.5 + side * (near ? 16 + rnd() * 30 : 40 + rnd() * 150);
    if (Math.abs(x - PATH_X(z)) < 14) continue;
    if (Math.abs(z + 62) < 25 && Math.abs(x) < 30) continue;
    const s = 1.4 + rnd() * 1.0; P.push({ x, y: H(x, z) - 0.15 * s, z, s });
    if (rnd() < 0.35) { const a = rnd() * 6.28, d = 5 + rnd() * 6; const x2 = x + Math.cos(a) * d, z2 = z + Math.sin(a) * d; P.push({ x: x2, y: H(x2, z2) - 0.15, z: z2, s: s * (0.7 + rnd() * 0.3) }); }
  }
  const m = new THREE.InstancedMesh(geo, mat, P.length); const m4 = new THREE.Matrix4();
  P.forEach((p, i) => m.setMatrixAt(i, m4.makeScale(p.s, p.s, p.s).setPosition(p.x, p.y, p.z)));
  m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false;
  return m;
}

// ---------------------------------------------------------------- terrain function
function hash2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; } return s; }
const riverX = (z) => 9 * Math.sin(z * 0.017 + 0.6) + 3 * Math.sin(z * 0.047 + 1.3) + 0.8 * Math.sin(z * 0.19 + 2.0);
const riverW = (z) => 0.75 + 0.35 * Math.sin(z * 0.083 + 0.4) + 0.2 * Math.sin(z * 0.23 + 1.7);
function H(x, z) {
  const rx = riverX(z), d = Math.abs(x - rx);
  const side = Math.abs(x - rx * 0.5);
  let h = 19 * smooth(28, 160, side) + 9 * (fbm(x * 0.008 + 3, z * 0.008) - 0.5) * smooth(18, 90, side) * 2;
  h += (16 + 18 * fbm(x * 0.012, 7.0)) * smooth(-170, -420, z) + 30 * smooth(130, 300, z);
  h += 1.4 * (fbm(x * 0.05, z * 0.05) - 0.5) * smooth(3, 14, d);
  h += 5.5 * (fbm(x * 0.025 + 11, z * 0.025, 4) - 0.5) * smooth(14, 70, side);
  h += 0.25 * (fbm(x * 0.4, z * 0.4, 2) - 0.5) * smooth(2, 8, d);
  const rw = riverW(z); h -= 0.85 * (1 - smooth(0.5 * rw, 3.2 * rw, d + (vnoise(x * 0.7, z * 0.7) - 0.5) * 0.9));
  return h;
}
const WATER_Y = -0.5;
function slopeAt(x, z) { const e = 0.6; const dx = H(x + e, z) - H(x - e, z), dz = H(x, z + e) - H(x, z - e); return Math.sqrt(dx * dx + dz * dz) / (2 * e); }

// ---------------------------------------------------------------- shader helpers
const CHUNK = THREE.ShaderChunk;
function uvSwap(src, name) { return src.replaceAll('vMapUv', name).replaceAll('vNormalMapUv', name).replaceAll('vRoughnessMapUv', name).replaceAll('vMetalnessMapUv', name); }

function buildTerrain() {
  const N = Q.terrainN, R = 520;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array((N + 1) * (N + 1) * 3), msk = new Float32Array((N + 1) * (N + 1) * 3), uv = new Float32Array((N + 1) * (N + 1) * 2);
  const warp = (u) => R * (0.28 * u + 0.72 * u * u * u);
  let k = 0;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = warp(i / N * 2 - 1), z = warp(j / N * 2 - 1) - 10;
    const y = H(x, z);
    pos.set([x, y, z], k * 3); uv.set([x / 4, z / 4], k * 2);
    const d = Math.abs(x - riverX(z));
    msk.set([1 - smooth(1.2, 4.0, d + (fbm(x * 0.3, z * 0.3, 2) - 0.5) * 2.5), clamp((slopeAt(x, z) - 0.14) * 2.6 + (fbm(x * 0.05 + 4, z * 0.05, 3) - 0.5) * 0.8, 0, 1), fbm(x * 0.02, z * 0.02, 3)], k * 3);
    k++;
  }
  const idx = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  geo.setIndex(idx); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('aMask', new THREE.BufferAttribute(msk, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: TX.ground_d, normalMap: TX.ground_n, roughnessMap: TX.ground_r, normalScale: new THREE.Vector2(1.2, 1.2), envMapIntensity: ENVI * 0.8 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tSD: { value: TX.slope_d }, tSN: { value: TX.slope_n }, tSR: { value: TX.slope_r }, tBD: { value: TX.brook_d }, tBN: { value: TX.brook_n }, tBR: { value: TX.brook_r } });
    sh.vertexShader = 'attribute vec3 aMask;\nvarying vec3 vTM;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vTM = aMask;');
    const fnc = `varying vec3 vTM; uniform sampler2D tSD, tSN, tSR, tBD, tBN, tBR;
      vec4 tblend(sampler2D g, sampler2D s, sampler2D b, vec2 uv, vec4 tS, vec4 tB){
        vec4 a = texture2D(g, uv); vec4 a2 = texture2D(g, uv * 0.31 + vec2(0.37, 0.71));
        a = mix(a, a2, smoothstep(0.38, 0.62, vTM.z) * 0.7);
        vec4 c = mix(a, texture2D(s, uv * 0.45) * tS, vTM.y);
        return mix(c, texture2D(b, uv * 1.4) * tB, vTM.x);
      }\n`;
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + fnc);
    fs = fs.replace('#include <map_fragment>', CHUNK.map_fragment.replace('texture2D( map, vMapUv )', 'tblend(map, tSD, tBD, vMapUv, vec4(0.78, 0.74, 0.7, 1.0), vec4(0.4, 0.37, 0.33, 1.0))') + `
 diffuseColor.rgb *= mix(0.78, 1.1, vTM.z);
      float macro = texture2D(tSD, vMapUv * 0.017).g; float scrub = smoothstep(0.42, 0.62, texture2D(tBD, vMapUv * 0.031 + 0.3).g);
      float far = smoothstep(25.0, 140.0, length(vViewPosition));
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.6, 0.58, 0.45) * (0.7 + 0.6 * macro), far * (0.5 + 0.45 * scrub));
      diffuseColor.rgb *= mix(1.0, 0.82, vTM.y * 0.6);
      { float nearD = 1.0 - smoothstep(4.0, 18.0, length(vViewPosition)); // fine grit up close
        vec3 dt = texture2D(map, vMapUv * 3.7 + vec2(0.13, 0.57)).rgb; float dl = dot(dt, vec3(0.2126, 0.7152, 0.0722)) / 0.206;
        diffuseColor.rgb *= mix(1.0, clamp(dl, 0.55, 1.6), nearD * 0.45 * (1.0 - vTM.x)); }`);
    fs = fs.replace('#include <normal_fragment_maps>', CHUNK.normal_fragment_maps.replace('texture2D( normalMap, vNormalMapUv )', 'tblend(normalMap, tSN, tBN, vNormalMapUv, vec4(1.0), vec4(1.0))'));
    fs = fs.replace('#include <roughnessmap_fragment>', CHUNK.roughnessmap_fragment.replace('texture2D( roughnessMap, vRoughnessMapUv )', 'tblend(roughnessMap, tSR, tBR, vRoughnessMapUv, vec4(1.0), vec4(1.0))'));
    sh.fragmentShader = fs;
  };
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = Q.shadow > 0; m.name = 'terrain'; m.userData.n = N;
  return m;
}

function buildWater() {
  const pts = [], uvs = [], idx = []; let n = 0;
  for (let z = -320; z <= 300; z += 1.5) {
    const rx = riverX(z);
    const w = 2.7 * riverW(z) + 0.4; pts.push(rx - w, WATER_Y, z, rx + w, WATER_Y, z); uvs.push(0, z / 6, 1.2, z / 6);
    if (n) { const a = (n - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } n++;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n1 = TX.brook_n.clone(); n1.repeat.set(1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#3b4433'), roughness: 0.2, metalness: 0.0, transparent: true, opacity: 0.9, normalMap: n1, normalScale: new THREE.Vector2(0.14, 0.14), envMapIntensity: ENVI * 0.85 });
  // shallow brook: from above you see into it (dark, the bed shows through); only at grazing angles does it mirror the sky
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
      reflectedLight.indirectSpecular *= mix(0.32, 1.0, fres); reflectedLight.directSpecular *= 0.3;
      reflectedLight.directSpecular *= mix(0.05, 0.5, fres);`)
      .replace('#include <opaque_fragment>', `diffuseColor.a = mix(0.42, 0.9, fres);\n#include <opaque_fragment>`);
  };
  const m = new THREE.Mesh(g, mat); m.renderOrder = 1; m.userData.tex = n1; return m;
}

function buildSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: skyTex }, gain: { value: ENVI / SKYK }, fogc: { value: FOGC }, sunDir: { value: SUN_DIR } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform sampler2D map; uniform float gain; uniform vec3 fogc; uniform vec3 sunDir; varying vec3 vD;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm4(vec2 p){ float a = 0.5, s = 0.0; for (int k = 0; k < 5; k++) { s += a * vn(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
      void main(){ vec3 d = normalize(vD);
        float e = asin(clamp(d.y, -1.0, 1.0)); e += 0.2 * smoothstep(0.0, 0.3, e); // push the photo's near hills down behind our valley walls
        vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, e * 0.31830989 + 0.5);
        vec3 c = pow(texture2D(map, uv).rgb, vec3(2.2)) * gain;
        float sl = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(sl), c, 0.6) * vec3(1.1, 0.98, 0.84);
        float hz = smoothstep(0.32, 0.0, d.y);
        c = mix(c, fogc * 0.9, hz * 0.88);
        float sd = max(dot(d, sunDir), 0.0);
        if (d.y > 0.0) { // thin high cloud streaks, lit warm on the sun side (golden hour)
          vec2 cp = d.xz / (d.y + 0.12) * 1.6; cp.x *= 0.45;
          float n = fbm4(cp + vec2(3.1, 7.7));
          float cl = smoothstep(0.52, 0.78, n) * smoothstep(0.02, 0.16, d.y) * (1.0 - smoothstep(0.55, 0.95, d.y)) * CLOUDK;
          vec3 cc = mix(fogc * 1.05, vec3(1.0, 0.84, 0.66) * (sl * 2.4 + 0.25), 0.35 + 0.65 * pow(sd, 3.0));
          c = mix(c, cc, cl * 0.75);
        }
        c += vec3(1.0, 0.86, 0.66) * (pow(sd, 900.0) * 60.0 + pow(sd, 24.0) * 0.35 + pow(sd, 4.0) * 0.08);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, depthTest: true, defines: { CLOUDK: QS.has('noclouds') ? '0.0' : (QS.get('clouds') || '1.0') },
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), mat); m.frustumCulled = false; m.renderOrder = -1; return m;
}

// distant ridges (the "mountain on the one side" and "on the other side", 17:3): two hazy layers of hills past the valley walls
function buildMountains() {
  const grp = new THREE.Group();
  const layers = [{ r: 640, h0: 30, h1: 120, col: '#8d8576', haze: 0.55, f: 0.011 }, { r: 860, h0: 60, h1: 175, col: '#a49d90', haze: 0.78, f: 0.0075 }];
  for (const L of layers) {
    const seg = 360, P = [], C = [], I = [];
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, x = Math.cos(a) * L.r, z = Math.sin(a) * L.r;
      const n = fbm(Math.cos(a) * L.r * L.f + 40, Math.sin(a) * L.r * L.f + 17, 5);
      const ridge = 1 - Math.abs(fbm(a * 9.0 + L.r, 3.3, 3) * 2 - 1);
      const along = 0.55 + 0.45 * Math.abs(Math.sin(a)); // higher along the valley's long sides
      const h = L.h0 + (L.h1 - L.h0) * Math.pow(n, 1.6) * (0.65 + 0.35 * ridge) * along * 1.4;
      P.push(x, -40, z, x, h, z); C.push(0, 0, 1, 1);
      if (i) { const b = (i - 1) * 2; I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(C, 2)); g.setIndex(I);
    const m = new THREE.ShaderMaterial({ uniforms: { col: { value: new THREE.Color(L.col) }, fogc: { value: FOGC }, haze: { value: L.haze }, sunDir: { value: SUN_DIR } }, side: THREE.DoubleSide, depthWrite: true,
      vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: `uniform vec3 col, fogc, sunDir; uniform float haze; varying vec2 vU; varying vec3 vW;
        float hh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.7); }
        void main(){ float lit = 0.75 + 0.35 * dot(normalize(vec3(vW.x, 0.0, vW.z)), -normalize(vec3(sunDir.x, 0.0, sunDir.z)));
          float stria = 0.92 + 0.08 * hh(floor(vW.xz * 0.05)) ;
          vec3 c = col * lit * stria * mix(0.8, 1.05, vU.y);
          c = mix(c, fogc * 0.95, haze + (1.0 - vU.y) * 0.25);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -0.5; grp.add(mesh);
  }
  grp.position.z = -10; return grp;
}

function makeGrassTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const x = 10 + rnd() * 236, h = 120 + rnd() * 130, lean = (rnd() - 0.5) * 70, w = 1.5 + rnd() * 2.6;
    const t = rnd(); const col = t < 0.6 ? `hsl(${42 + rnd() * 8},${28 + rnd() * 18}%,${62 + rnd() * 16}%)` : t < 0.88 ? `hsl(${58 + rnd() * 18},${14 + rnd() * 12}%,${50 + rnd() * 14}%)` : `hsl(${36 + rnd() * 8},${14 + rnd() * 10}%,${44 + rnd() * 10}%)`;
    g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x + lean * 0.3, 256 - h * 0.6, x + lean, 256 - h); g.stroke();
    if (rnd() < 0.35) { g.fillStyle = `hsl(${40 + rnd() * 8},40%,${60 + rnd() * 15}%)`; g.beginPath(); g.ellipse(x + lean, 256 - h, 2.5, 9, lean * 0.01, 0, Math.PI * 2); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
}

function buildGrass(maxCount) {
  const g = new THREE.BufferGeometry();
  const P = [], U = [], N = [], I = [];
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI / 3, cx = Math.cos(a) * 0.45, cz = Math.sin(a) * 0.45, b = P.length / 3;
    P.push(-cx, 0, -cz, cx, 0, cz, cx, 0.46, cz, -cx, 0.46, cz); U.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let i = 0; i < 4; i++) N.push(0, 1, 0);
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
  const mat = new THREE.MeshStandardMaterial({ map: makeGrassTexture(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: ENVI * 0.7, color: new THREE.Color('#e2d9c4') });
  mat.userData.uT = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = mat.userData.uT;
    sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
      float sw = sin(uT * 1.7 + ip.x * 0.35 + ip.z * 0.22) * 0.6 + sin(uT * 3.1 + ip.x * 1.3) * 0.25;
      transformed.x += sw * 0.09 * uv.y * uv.y; transformed.z += sw * 0.05 * uv.y * uv.y;
      { vec3 wp0 = (modelMatrix * vec4(ip, 1.0)).xyz; float cd = distance(wp0.xz, cameraPosition.xz); transformed.y *= smoothstep(0.8, 3.2, cd); } // no giant blades in the lens`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= mix(0.72, 1.05, vMapUv.y);');
  };
  const mesh = new THREE.InstancedMesh(g, mat, maxCount); mesh.receiveShadow = true; mesh.castShadow = false;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let n = 0, tries = 0;
  while (n < maxCount && tries < maxCount * 8) {
    tries++;
    const near = rnd() < 0.8; const r = near ? Math.sqrt(rnd()) * 80 : 80 + rnd() * 120; const a = rnd() * Math.PI * 2;
    const x = Math.cos(a) * r * 0.75, z = Math.sin(a) * r + 5;
    const d = Math.abs(x - riverX(z)); if (d < 2.6) continue;
    if (slopeAt(x, z) > 0.45) continue;
    if (fbm(x * 0.09 + 9, z * 0.09, 2) < 0.36) continue;
    q.setFromAxisAngle(up, rnd() * 6.28); const sc = 0.55 + rnd() * 0.75; s.set(sc, sc * (0.6 + rnd() * 0.7), sc); p.set(x, H(x, z) - 0.03, z);
    mesh.setMatrixAt(n++, m4.compose(p, q, s));
  }
  mesh.count = n; mesh.userData.max = n; mesh.frustumCulled = false; return mesh;
}

function instanced(gltf, placements, opts = {}) {
  // Instance EVERY primitive (Phase 6): the old version kept only the first
  // mesh, silently discarding parts of multi-primitive models (stones,
  // branches). Materials are cloned so colour/alpha changes cannot bleed
  // into other users of the source model; textures stay shared.
  const grp = new THREE.Group();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const matrices = placements.map((pl) => {
    e.set(pl.rx || 0, pl.ry || 0, pl.rz || 0); q.setFromEuler(e);
    return new THREE.Matrix4().compose(new THREE.Vector3(pl.x, pl.y, pl.z), q.clone(), new THREE.Vector3(pl.s, pl.s * (pl.sy || 1), pl.s));
  });
  gltf.scene.updateWorldMatrix(true, true);
  gltf.scene.traverse((src) => {
    if (!src.isMesh) return;
    const geo = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(src.geometry.attributes)) { // de-quantise to float before baking the node transform
      const f = new Float32Array(a.count * a.itemSize), get = ['getX', 'getY', 'getZ', 'getW'];
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a[get[c]](i);
      geo.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
    }
    if (src.geometry.index) geo.setIndex(src.geometry.index.clone ? src.geometry.index.clone() : src.geometry.index);
    geo.applyMatrix4(src.matrixWorld);
    const mats = Array.isArray(src.material) ? src.material : [src.material];
    mats.forEach((srcMat, mi) => {
      const mat = srcMat.clone();
      mat.envMapIntensity = ENVI * (opts.env || 0.9);
      if (opts.color && mat.color) mat.color = new THREE.Color(opts.color);
      if (mat.map) mat.map.anisotropy = maxAniso;
      if (opts.alpha) { mat.alphaTest = 0.5; mat.transparent = false; mat.side = THREE.DoubleSide; }
      // Multi-material primitives need groups; single-material is the norm in
      // these models, so only instance the matching group range when present.
      let g = geo;
      if (mats.length > 1 && geo.groups.length) {
        g = geo.clone();
        g.groups = geo.groups.filter((gr) => gr.materialIndex === mi);
        if (!g.groups.length) return;
      }
      const m = new THREE.InstancedMesh(g, mat, placements.length);
      matrices.forEach((mm, i) => m.setMatrixAt(i, mm));
      m.castShadow = opts.shadow !== false && Q.shadow > 0; m.receiveShadow = Q.shadow > 0;
      m.computeBoundingSphere();
      m.userData.baseCount = placements.length;
      grp.add(m);
    });
  });
  grp.userData.baseCount = placements.length;
  grp.userData.placements = placements;
  return grp;
}

// ---------------------------------------------------------------- characters
let HERO = null; const CLIP = {}; const BI = {}; const HEROS = {}; const CLIPS = {};
function prepHero(list) {
  HERO = list[0]; for (const c of HERO.animations) CLIP[c.name] = c;
  ['y', 'm'].forEach((k, i) => { const g = list[i] || list[0]; HEROS[k] = g; CLIPS[k] = {}; for (const c of g.animations) CLIPS[k][c.name] = c; if (i && list[i]) bindAttr(list[i]); });
  bindAttr(HERO, true);
}
// low-poly body (~30% tris, decimated offline) for distant front-rank soldiers; shares the 'm' clips (same skeleton)
function prepLo(g) { if (!g) return; HEROS.lo = g; CLIPS.lo = CLIPS.m; bindAttr(g); }
function bindAttr(gltf, primary) {
  const root = gltf.scene; root.updateMatrixWorld(true);
  let body = null; root.traverse((o) => { if (o.isSkinnedMesh && (MH ? o.name === 'Body' : o.geometry.attributes.position.count > 5000)) body = o; });
  root.updateMatrixWorld(true); // file rest pose = bind pose (skeleton.pose() would put bones in the quantised space)
  const pos = body.geometry.attributes.position, n = pos.count, ab = new Float32Array(n * 3), v = new THREE.Vector3();
  let minY = 1e9, maxY = -1e9;
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i); body.applyBoneTransform(i, v); v.applyMatrix4(body.matrixWorld); ab[i * 3] = v.x; ab[i * 3 + 1] = v.y; ab[i * 3 + 2] = v.z; minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y); }
  body.geometry.setAttribute('aBind', new THREE.BufferAttribute(ab, 3));
  if (!primary) return;
  BI.minY = minY; BI.maxY = maxY;
  const bp = (nm) => { const b = root.getObjectByName(nm); return b ? b.getWorldPosition(new THREE.Vector3()) : null; };
  for (const nm of ['head', 'Head', 'hand_r', 'hand_l', 'lowerarm_l', 'thigh_l', 'thigh_r', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'calf_l', 'foot_l']) BI[nm] = bp(nm);
  if (QS.has('debug')) console.log('BIND', JSON.stringify(Object.fromEntries(Object.entries(BI).map(([k, v]) => [k, v && v.toArray ? v.toArray().map((x) => +x.toFixed(3)) : v]))), Object.keys(CLIP).join(','));
}

// natural ground speed of a locomotion clip (m/s at scale 1): how fast the planted foot slides back under the body
const STRIDE = { Walk_Loop: 1.65, Jog_Fwd_Loop: 4.0, Sprint_Loop: 6.0 };
function measureStride(name) {
  const clip = CLIP[name]; if (!clip) return;
  const root = SkeletonUtils.clone(HERO.scene); const mixer = new THREE.AnimationMixer(root); mixer.clipAction(clip).play();
  const fl = root.getObjectByName('ball_l') || root.getObjectByName('foot_l'), fr = root.getObjectByName('ball_r') || root.getObjectByName('foot_r');
  const N = 120, dt = clip.duration / N, a = new THREE.Vector3(), b = new THREE.Vector3(); let prev = null; const sp = [];
  for (let i = 0; i <= N; i++) {
    mixer.setTime(i * dt); root.updateMatrixWorld(true); fl.getWorldPosition(a); fr.getWorldPosition(b);
    const lowL = a.y < b.y, cur = { z: lowL ? a.z : b.z, l: lowL, gap: Math.abs(a.y - b.y) };
    if (prev && prev.l === cur.l && cur.gap > 0.015) sp.push(-(cur.z - prev.z) / dt);
    prev = cur;
  }
  sp.sort((x, y) => x - y); const med = sp[Math.floor(sp.length / 2)];
  if (med > 0.3 && med < 9) STRIDE[name] = med;
}

// cloth / armour shells: a copy of the body skin pushed out along the normal, cut to a region of the bind pose
function shellMat(o) {
  const set = o.set;
  const cloth = (set === 'linen' || set === 'wool') && QNAME === 'high';
  const m = new (cloth ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({
    map: o.nomap ? null : TX[set + '_d'], normalMap: o.normal || TX[set + '_n'], roughnessMap: TX[set + '_r'],
    color: new THREE.Color(o.color || '#ffffff'), metalness: o.metal || 0, roughness: o.rough || 1,
    normalScale: new THREE.Vector2(o.ns || 1, o.ns || 1), envMapIntensity: ENVI * (o.env || 1), side: o.side || THREE.FrontSide,
  });
  if (cloth) { m.sheen = 0.7; m.sheenRoughness = 0.75; m.sheenColor = new THREE.Color(o.color || '#ffffff').multiplyScalar(0.55); }
  const reg = o.region || [0, 9, 9, 0];
  m.userData.u = { uInf: { value: o.inflate || 0 }, uReg: { value: new THREE.Vector4(...reg) }, uTile: { value: o.tile || 3 }, uHem: { value: new THREE.Vector4(...(o.hem || [0, 0, 0, 0])) }, uHemC: { value: new THREE.Color(o.hemColor || '#000') }, uNT: { value: o.ntile || 1 }, uFold: { value: o.fold || 0 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = 'attribute vec3 aBind;\nvarying vec3 vB;\nuniform float uInf;\n' + sh.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n transformed += normalize(objectNormal) * uInf; vB = aBind;');
    const head = `varying vec3 vB; uniform vec4 uReg; uniform float uTile; uniform float uNT; uniform vec4 uHem; uniform vec3 uHemC; uniform float uFold;\n`;
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + head);
    fs = fs.replace('void main() {', `void main() {
      if (vB.y < uReg.x || vB.y > uReg.y || abs(vB.x) > uReg.z) discard;
      if (uReg.w > 0.0 && vB.y > uReg.w && length(vB.xz - vec2(0.0, ${MH ? '0.008' : '0.02'})) < ${MH ? '0.088' : '0.115'} + (vB.y - uReg.w) * ${MH ? '0.35' : '0.6'}) discard;
        ${MH ? 'if (uReg.w > 0.0 && vB.y > 1.49 && abs(vB.x) < 0.078 && vB.z > -0.03) discard; // the neck column is never cloth' : ''}
      vec2 cUv = vec2(atan(vB.x, vB.z) * 0.16 * uTile, vB.y * uTile);`);
    fs = fs.replace('#include <map_fragment>', uvSwap(CHUNK.map_fragment, 'cUv') + `\n if (uHem.y > 0.0) { float hb = smoothstep(uHem.x - 0.004, uHem.x, vB.y) * (1.0 - smoothstep(uHem.y, uHem.y + 0.004, vB.y)); diffuseColor.rgb = mix(diffuseColor.rgb, uHemC * (0.6 + 0.4 * diffuseColor.g * 2.0), hb); }
      if (uFold > 0.0) { float a = atan(vB.x, vB.z); float f = sin(a * 13.0 + sin(a * 5.0) * 1.5 + vB.y * 1.5) * 0.5 + 0.5; diffuseColor.rgb *= 1.0 - uFold * f * smoothstep(1.2, 0.5, vB.y); }`);
    fs = fs.replace('#include <normal_fragment_begin>', uvSwap(CHUNK.normal_fragment_begin, 'cUv * uNT'));
    fs = fs.replace('#include <normal_fragment_maps>', uvSwap(CHUNK.normal_fragment_maps, 'cUv * uNT'));
    fs = fs.replace('#include <roughnessmap_fragment>', uvSwap(CHUNK.roughnessmap_fragment, 'cUv'));
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => 'shell1' + (cloth ? 'c' : '');
  return m;
}
// only the triangles inside a shell's region are drawn (the rest would be discarded anyway)
const SHELL_GEO = new Map();
function shellGeo(base, reg) {
  const key = base.uuid + reg.join(','); if (SHELL_GEO.has(key)) return SHELL_GEO.get(key);
  const ab = base.attributes.aBind.array, idx = base.index.array, out = [], m = 0.03;
  const inside = (i) => { const x = ab[i * 3], y = ab[i * 3 + 1]; return y >= reg[0] - m && y <= reg[1] + m && Math.abs(x) <= reg[2] + m; };
  for (let t = 0; t < idx.length; t += 3) if (inside(idx[t]) || inside(idx[t + 1]) || inside(idx[t + 2])) out.push(idx[t], idx[t + 1], idx[t + 2]);
  const g = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(base.attributes)) g.setAttribute(k, v);
  g.setIndex(out); SHELL_GEO.set(key, g); return g;
}
// simple material for skirts / props: same texture sets, own UVs
function propMat(set, color, o = {}) {
  return new THREE.MeshStandardMaterial({ map: set === 'metal' ? null : TX[set + '_d'], normalMap: o.normal || TX[set + '_n'], roughnessMap: TX[set + '_r'], color: new THREE.Color(color), metalness: o.metal || 0, roughness: o.rough || 1, envMapIntensity: ENVI * (o.env || 1), side: o.side || THREE.FrontSide, normalScale: new THREE.Vector2(o.ns || 1, o.ns || 1) });
}
const BRONZE = '#9c7444';
// skin: scanned-style MakeHuman diffuse + fine pore normal; sheen fakes the soft red rim light of skin (subsurface) on med/high
const MHMAT = {};
function mhSkin(o) {
  const key = (o.skinMap || 'y') + (o.tint || o.skin || '');
  if (MHMAT[key]) return MHMAT[key];
  const phys = QNAME !== 'low';
  const m = new (phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ map: TX['mh_skin_' + (o.skinMap || 'y')], normalMap: TX.mh_skin_n, normalScale: new THREE.Vector2(0.45, 0.45), color: new THREE.Color(o.tint || '#ffffff'), roughness: 0.56, metalness: 0, envMapIntensity: ENVI * 0.55 });
  if (phys) { m.sheen = 0.22; m.sheenRoughness = 0.6; m.sheenColor = new THREE.Color('#c0705a'); m.specularIntensity = 0.5; }
  return (MHMAT[key] = m);
}
function mhPart(name, o) {
  const key = name + (o.hairColor || '');
  if (MHMAT[key]) return MHMAT[key];
  let m;
  if (name === 'Eyes') m = new THREE.MeshStandardMaterial({ map: TX.mh_eye, roughness: 0.12, envMapIntensity: ENVI * 0.9 });
  else {
    const k = name === 'Eyebrows' ? 'brows' : name === 'Eyelashes' ? 'lashes' : 'hair_' + name.slice(5).toLowerCase();
    m = new THREE.MeshStandardMaterial({ map: TX['mh_' + k + '_d'], alphaMap: TX['mh_' + k + '_a'], alphaTest: Q.msaa > 0 && !QS.has('noa2c') ? 0.15 : name === 'Eyelashes' ? 0.35 : 0.45, alphaToCoverage: Q.msaa > 0 && !QS.has('noa2c'), side: THREE.DoubleSide,
      color: new THREE.Color(o.hairColor || '#2a1c12').multiplyScalar(name.startsWith('HAIR') ? 1.15 : 0.9), roughness: 0.55, envMapIntensity: ENVI * 0.5 });
  }
  return (MHMAT[key] = m);
}

class Actor {
  constructor(kind, o = {}) {
    this.kind = kind; this.o = o;
    this.root = SkeletonUtils.clone((HEROS[o.body] || HERO).scene); this.clips = CLIPS[o.body] || CLIP;
    this.g = new THREE.Group(); this.g.add(this.root); (o.scene || scene).add(this.g);
    this.root.updateMatrixWorld(true);
    this.bones = {}; this.hair = {};
    this.root.traverse((x) => {
      if (x.isBone) this.bones[x.name] = x;
      if (x.isSkinnedMesh) { x.frustumCulled = false; x.castShadow = true; if (MH ? x.name === 'Body' : x.geometry.attributes.position.count > 5000) this.body = x; }
      if (x.isMesh && x.name.startsWith('HAIR_')) this.hair[x.name] = x;
    });
    // skin
    if (MH) {
      this.body.material = mhSkin(o);
      this.root.traverse((x) => { if (!x.isMesh || x === this.body) return; x.material = mhPart(x.name, o); x.castShadow = !/Eye|lash|brow/i.test(x.name); });
    } else {
      const sm = this.body.material.clone(); sm.color = new THREE.Color(o.skin || '#ffffff'); sm.envMapIntensity = ENVI * 0.7; sm.roughness = 0.9; this.body.material = sm;
      this.root.traverse((x) => { if (x.isSkinnedMesh && x !== this.body) { x.material = x.material.clone(); x.material.envMapIntensity = ENVI * 0.35; if (x.name === 'Eyes') x.material.color = new THREE.Color('#b9b2a8'); } });
    }
    // hair: keep the chosen meshes, ride the head bone
    const head = this.bones.Head || this.bones.head;
    for (const [nm, mesh] of Object.entries(this.hair)) {
      if (!(o.hair || []).includes(nm)) { mesh.parent.remove(mesh); continue; }
      if (!MH) { const hm = mesh.material.clone(); hm.color = new THREE.Color(o.hairColor || '#2a1c12'); hm.envMapIntensity = ENVI * 0.6; mesh.material = hm; } mesh.castShadow = true;
      if (!mesh.isSkinnedMesh) head.attach(mesh);
    }
    this.shells = [];
    for (const s of o.shells || []) this.addShell(s);
    for (const s of o.skirts || []) this.addSkirt(s);
    for (const s of (MH && o.torso) || []) this.addTorso(s);
    if (MH && o.beard) { this.addBeard(o, 0.0018, 0.22); this.addBeard(o, 0.0045, 0.5); }
    if (o.props) o.props(this);
    this.root.scale.setScalar(o.scale || 1); if (o.slim) { this.root.scale.x *= o.slim; this.root.scale.z *= o.slim; }
    this.mixer = new THREE.AnimationMixer(this.root);
    this.cur = null; this.curName = '';
    this.pos = this.g.position; this.yaw = 0; this.vel = new THREE.Vector3();
    this.hp = o.hp || 2; this.dead = false; this.t = 0;
    this.play(o.idle || 'Idle_Loop');
    this.blob = new THREE.Mesh(BLOB_G, BLOB_M); this.blob.scale.setScalar((o.scale || 1) * 1.1); this.blob.renderOrder = 2; if (!o.scene) scene.add(this.blob);
  }
  addShell(s) {
    const m = new THREE.SkinnedMesh(shellGeo(this.body.geometry, s.region || [0, 9, 9, 0]), shellMat(s));
    m.bind(this.body.skeleton, this.body.bindMatrix); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true;
    this.body.parent.add(m); this.shells.push(m); return m;
  }
  // short beard: two thin layers of the face skin pushed out, alpha-cut into strands (mask baked from the same face region)
  addBeard(o, inflate, cut) {
    const base = this.body.geometry, key = 'beard' + base.uuid;
    let g = SHELL_GEO.get(key);
    if (!g) {
      const ab = base.attributes.aBind.array, idx = base.index.array, out = [];
      const inside = (i) => { const x = Math.abs(ab[i * 3]), y = ab[i * 3 + 1], z = ab[i * 3 + 2];
        const cheek = 1.672 - 0.5 * Math.max(0, z - 0.03), ytop = x < 0.036 && z > 0.13 ? Math.max(cheek, 1.634) : cheek;
        if (!(z > -0.005 && y < ytop && x < 0.085 && y > (z > 0.03 ? 1.532 : 1.548))) return false;
        if (x < 0.03 && y > 1.597 && y < 1.623 && z > 0.125) return false;
        if (x < 0.04 && y > 1.585 && y < 1.645 && z < 0.128 && z > 0) return false; return true; };
      for (let t = 0; t < idx.length; t += 3) { let c = 0; for (let k = 0; k < 3; k++) if (inside(idx[t + k])) c++; if (c >= 2) out.push(idx[t], idx[t + 1], idx[t + 2]); }
      g = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(base.attributes)) g.setAttribute(k, v); g.setIndex(out); SHELL_GEO.set(key, g);
    }
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(o.beardColor || '#3a2618'), alphaMap: TX.mh_beard_m_a, alphaTest: cut, roughness: 0.85, envMapIntensity: ENVI * 0.4 });
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>\n transformed += normalize(objectNormal) * ${inflate.toFixed(4)};`); };
    m.customProgramCacheKey = () => 'beard' + inflate;
    const mesh = new THREE.SkinnedMesh(g, m); mesh.bind(this.body.skeleton, this.body.bindMatrix); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
    this.body.parent.add(mesh); return mesh;
  }
  // loose torso garment (tunic / corslet / scale cuirass): an elliptical tube skinned to the spine, so the cloth hangs instead of hugging the chest
  addTorso(s) {
    const h = s.top - s.bottom, cz = s.cz ?? 0.02;
    const geo = new THREE.CylinderGeometry(s.rTop, s.rBot, h, 40, 12, true);
    geo.scale(1, 1, s.zs || 0.66); geo.translate(0, s.bottom + h / 2, cz);
    const pos = geo.attributes.position, n = pos.count, sk = this.body.skeleton.bones.map((b) => b.name);
    const D = new THREE.Matrix4().multiplyMatrices(this.body.skeleton.bones[0].matrixWorld, this.body.skeleton.boneInverses[0]), Dinv = D.clone().invert();
    const chain = ['pelvis', 'spine_01', 'spine_02', 'spine_03'].map((nm) => [sk.indexOf(nm), BI[nm] ? BI[nm].y : 0]).filter((c) => c[0] >= 0);
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), ab = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); ab.set([x, y, z], i * 3);
      let a = chain[0], b = chain[0], t = 0;
      for (let k = 0; k < chain.length - 1; k++) if (y >= chain[k][1]) { a = chain[k]; b = chain[k + 1]; t = clamp((y - a[1]) / Math.max(0.01, b[1] - a[1]), 0, 1); }
      if (y >= chain[chain.length - 1][1]) { a = b = chain[chain.length - 1]; t = 0; }
      si.set([a[0], b[0], 0, 0], i * 4); sw.set([1 - t, t, 0, 0], i * 4);
    }
    for (let i = 0; i < n; i++) { const v = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(Dinv); pos.setXYZ(i, v.x, v.y, v.z); }
    geo.computeVertexNormals();
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setAttribute('aBind', new THREE.BufferAttribute(ab, 3));
    const m = new THREE.SkinnedMesh(geo, shellMat({ ...s, side: THREE.DoubleSide, inflate: 0 })); m.bind(this.body.skeleton, this.body.bindMatrix); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
    this.body.parent.add(m); return m;
  }
  addSkirt(s) {
    const hipL = BI.thigh_l, hipR = BI.thigh_r, pel = BI.pelvis;
    const cz = (hipL.z + hipR.z) / 2 - 0.01;
    const h = s.top - s.bottom;
    const geo = new THREE.CylinderGeometry(s.rTop, s.rBot, h, 32, 8, true);
    geo.scale(1, 1, s.zs || 0.78); geo.translate(0, s.bottom + h / 2, cz);
    const pos = geo.attributes.position, n = pos.count;
    const sk = this.body.skeleton.bones.map((b) => b.name);
    // the body is quantised: skinning expects positions in its quantised space -> undo the dequantisation (bone world x boneInverse at rest)
    const D = new THREE.Matrix4().multiplyMatrices(this.body.skeleton.bones[0].matrixWorld, this.body.skeleton.boneInverses[0]);
    const Dinv = D.clone().invert();
    const iP = sk.indexOf('pelvis'), iL = sk.indexOf('thigh_l'), iR = sk.indexOf('thigh_r'), iLc = sk.indexOf('calf_l'), iRc = sk.indexOf('calf_r');
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), ab = new Float32Array(n * 3);
    const lx = Math.sign(hipL.x - hipR.x) || 1;
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      ab.set([x, y, z], i * 3);
      const t = clamp((s.top - y) / h, 0, 1); const legs = Math.pow(t, 1.15) * (s.legW || 0.85);
      const side = clamp(0.5 + (x * lx) / (s.rBot * 1.4), 0, 1);
      si.set([iP, iL, iR, iP], i * 4); sw.set([1 - legs, legs * side, legs * (1 - side), 0], i * 4);
    }
    for (let i = 0; i < n; i++) { const v = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(Dinv); pos.setXYZ(i, v.x, v.y, v.z); }
    geo.computeVertexNormals();
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setAttribute('aBind', new THREE.BufferAttribute(ab, 3));
    const mat = shellMat({ ...s, side: THREE.DoubleSide, inflate: 0 });
    const m = new THREE.SkinnedMesh(geo, mat); m.bind(this.body.skeleton, this.body.bindMatrix); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
    this.body.parent.add(m); return m;
  }
  attach(boneName, obj, pos, rot) {
    // pos/rot in bind-pose actor metres; parented to the bone keeping that pose
    this.root.updateMatrixWorld(true);
    obj.position.copy(pos); if (rot) obj.rotation.copy(rot);
    this.root.add(obj); obj.updateMatrixWorld(true);
    this.bones[boneName].attach(obj);
    obj.traverse((x) => { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } });
    return obj;
  }
  play(name, o = {}) {
    const clip = (this.clips || CLIP)[name]; if (!clip) return null;
    const a = this.mixer.clipAction(clip);
    if (this.cur === a && !o.restart) { a.timeScale = o.ts || 1; return a; }
    a.reset(); a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!o.once; a.timeScale = o.ts || 1;
    a.setEffectiveWeight(1); a.play();
    const f = o.fade ?? 0.22;
    if (this.cur && this.cur !== a) { this.cur.fadeOut(f); a.fadeIn(f); }
    this.cur = a; this.curName = name; this.actStart = performance.now(); return a;
  }
  // play walk/jog at the speed that keeps the planted foot still on the ground
  move(spd, fade) { const sc = this.o.scale || 1; if (spd > 2.2 * sc) this.play('Jog_Fwd_Loop', { ts: clamp(spd / (STRIDE.Jog_Fwd_Loop * sc), 0.5, 1.6), fade }); else this.play('Walk_Loop', { ts: clamp(spd / (STRIDE.Walk_Loop * sc), 0.35, 1.8), fade }); }
  progress() { return this.cur ? this.cur.time / this.cur.getClip().duration : 0; }
  update(dt) {
    this.mixer.update(dt);
    if (this.lookAt && !this.dead) this.headLook(dt);
    this.g.rotation.y = this.yaw;
    if (this.toppleT !== undefined) { // rigid forward topple ("he fell upon his face to the earth", 17:49)
      if (!this.toppleDone) { this.toppleT += dt; const u = Math.min(1, this.toppleT / 1.15); this.topple = 1.5 * u * u; if (u >= 1) { this.toppleDone = true; if (this.onTopple) this.onTopple(); } }
      this.g.rotation.order = 'YXZ'; this.g.rotation.x = this.topple;
    }
    this.blob.position.set(this.pos.x, H(this.pos.x, this.pos.z) + 0.03, this.pos.z);
  }
  headLook(dt) {
    const t = this.lookAt, a = Math.atan2(t.x - this.pos.x, t.z - this.pos.z);
    const want = clamp(angDiff(this.yaw, a), -1.0, 1.0); this.lookY = damp(this.lookY || 0, want, 6, dt);
    for (const [nm, w] of [['neck_01', 0.4], ['Head', 0.6]]) {
      const b = this.bones[nm]; if (!b || !b.parent) continue;
      const pq = b.parent.getWorldQuaternion(_q1), R = _q2.setFromAxisAngle(_up, this.lookY * w);
      b.quaternion.premultiply(_q3.copy(pq).invert().multiply(R).multiply(pq)); b.updateMatrixWorld(true);
    }
  }
  headPos(v = new THREE.Vector3()) { return (this.bones.Head || this.bones.head).getWorldPosition(v); }
}
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
const BLOB_G = new THREE.CircleGeometry(0.45, 24).rotateX(-Math.PI / 2);
const BLOB_M = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); })();

// feathered headdress: tapered reed/feather blades (alpha-cut), pivot at the band
const FEATHER_G = new THREE.PlaneGeometry(0.022, 0.12).translate(0, 0.06, 0);
const FEATHER_A = (() => { const c = document.createElement('canvas'); c.width = 32; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 32, 128); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(16, 2); g.quadraticCurveTo(31, 50, 22, 128); g.lineTo(10, 128); g.quadraticCurveTo(1, 50, 16, 2); g.fill(); return new THREE.CanvasTexture(c); })();
// props (built in bind-pose metres)
function stick(len, r, mat) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, len, 10), mat); return m; }
function headTop() { return MH ? BI.maxY - 0.02 : BI.Head ? BI.Head.y + 0.17 : BI.maxY - 0.08; }
function davidProps(a) {
  const wood = propMat('leather', '#b08a60', { rough: 0.85, ns: 0.4 });
  const hr = BI.hand_r, hl = BI.hand_l;
  const staff = stick(1.75, 0.022, wood); staff.rotation.x = Math.PI / 2;
  const grp = new THREE.Group(); grp.add(staff); staff.position.z = 0.25;
  a.attach('hand_r', grp, new THREE.Vector3(hr.x - Math.sign(hr.x) * 0.06, hr.y - 0.03, hr.z + 0.02));
  a.staff = grp;
  // shepherd's bag (scrip) on the left hip
  const bag = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), propMat('leather', '#9a7650', { ns: 1.2 })); bag.scale.set(1, 1.2, 0.55);
  a.attach('pelvis', bag, new THREE.Vector3(BI.thigh_l.x * 1.9, BI.pelvis.y - 0.12, BI.pelvis.z + 0.04));
}
function philistineProps(a) {
  const brz = propMat('metal', BRONZE, { metal: 0.9, rough: 0.55, env: 1.2 });
  const hr = BI.hand_r, hl = BI.hand_l, ht = headTop();
  // feathered headdress (Medinet Habu reliefs): bronze band + a crown of reeds
  const crown = new THREE.Group();
  const band = new THREE.Mesh(new THREE.CylinderGeometry(MH ? 0.1 : 0.112, MH ? 0.1 : 0.112, 0.04, 24, 1, true), brz); band.material.side = THREE.DoubleSide; crown.add(band);
  const fm = new THREE.MeshStandardMaterial({ color: new THREE.Color('#5e5444'), emissive: new THREE.Color('#2a241c'), roughness: 0.95, alphaTest: 0.5, alphaMap: FEATHER_A, side: THREE.DoubleSide, envMapIntensity: ENVI * 0.8 });
  for (let i = 0; i < 30; i++) { const ang = (i / 30) * Math.PI * 2; const f = new THREE.Mesh(FEATHER_G, fm); f.position.set(Math.sin(ang) * 0.097, 0.015, Math.cos(ang) * 0.097); f.rotation.set(0, ang, 0, 'YXZ'); f.rotateX(-0.28 - (i % 3) * 0.05); f.scale.y = 0.85 + (i % 4) * 0.08; crown.add(f); }
  a.attach('Head', crown, new THREE.Vector3(0, ht - (MH ? 0.06 : 0.07), MH ? 0.048 : BI.Head ? BI.Head.z : 0));
  // round shield on the left forearm
  const sh = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.03, 32), propMat('leather', '#6e4b2e', { ns: 1.5 }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.018, 8, 40), brz); rim.rotation.x = Math.PI / 2;
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), brz);
  sh.add(disc, rim, boss); sh.rotation.z = Math.PI / 2; // face outward (+x on the left side)
  a.attach('lowerarm_l', sh, new THREE.Vector3(BI.lowerarm_l.x + Math.sign(BI.lowerarm_l.x) * 0.06 + (hl.x - BI.lowerarm_l.x) * 0.35, BI.lowerarm_l.y, BI.lowerarm_l.z + 0.02));
  // straight bronze sword
  const sw = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.012), propMat('metal', '#a8804e', { metal: 1, rough: 0.42, env: 1.1 })); blade.position.y = 0.38;
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.13, 8), propMat('leather', '#3b2a1c'));
  sw.add(blade, hilt); sw.rotation.x = Math.PI / 2;
  a.attach('hand_r', sw, new THREE.Vector3(hr.x - Math.sign(hr.x) * 0.06, hr.y - 0.03, hr.z + 0.02));
}
function goliathProps(a) {
  const brz = propMat('metal', MH ? '#a07a48' : BRONZE, { metal: 0.9, rough: 0.48, env: 1.0 });
  const ht = headTop(), hz = BI.Head ? BI.Head.z : 0;
  const helm = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.128, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), brz); dome.scale.set(1, 1.08, 1.12);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 8, 32), brz); rim.rotation.x = Math.PI / 2; rim.scale.set(1, 1.12, 1); rim.position.y = -0.02;
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.028, 0.2), brz); ridge.position.y = 0.128;
  const cheekL = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.09, 0.06), brz); cheekL.position.set(MH ? 0.098 : 0.118, -0.06, 0.045);
  const cheekR = cheekL.clone(); cheekR.position.x = -0.118;
  helm.add(dome, rim, ridge, cheekL, cheekR);
  a.attach('Head', helm, new THREE.Vector3(0, ht - (MH ? 0.095 : 0.115), MH ? 0.045 : hz));
  // "a target of brass between his shoulders" (17:6)
  const tg = new THREE.Group();
  const d = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.025, 36), brz); d.rotation.x = Math.PI / 2;
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 8), brz); b2.scale.z = 0.5; b2.position.z = -0.02;
  tg.add(d, b2);
  a.attach('spine_03', tg, new THREE.Vector3(0, BI.spine_03.y + 0.02, MH ? -0.165 : BI.spine_03.z - 0.2));
  // spear "like a weaver's beam"
  const sp = new THREE.Group();
  const shaft = stick(2.6, 0.03, propMat('leather', '#6b5038', { ns: 0.5 }));
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.32, 10), propMat('metal', '#9aa0a6', { metal: 1, rough: 0.4 })); tip.position.y = 1.45;
  sp.add(shaft, tip); sp.rotation.x = Math.PI / 2; sp.children.forEach((c) => (c.position.y += 0.6));
  const hr = BI.hand_r; a.attach('hand_r', sp, new THREE.Vector3(hr.x - Math.sign(hr.x) * 0.06, hr.y - 0.03, hr.z + 0.02));
}
const LOOKS = {
  david: { scale: 0.95, slim: MH ? 1.0 : 0.92, body: MH ? 'm' : undefined, skin: '#dcc0aa', hair: MH ? [QS.get('dhair') || 'HAIR_Curly'] : ['HAIR_SimpleParted'], hairColor: '#5a3420', beard: false, skinMap: 'y', tint: '#e0cfc4', idle: 'Idle_Loop', hp: 100,
    shells: [
      { set: 'linen', color: '#c9b690', inflate: 0.014, region: [0.92, MH ? 1.6 : 1.5, 0.36, MH ? 1.465 : 1.42], tile: 4, fold: 0.06 },
      { set: 'leather', color: '#6d4a2d', inflate: 0.03, region: [0.97, 1.03, 9, 0], tile: 5 },
      { set: 'leather', color: '#8a6a4a', inflate: 0.008, region: [-1, 0.07, 9, 0], tile: 6 },
    ],
    skirts: [{ set: 'linen', color: '#c2ae88', top: 1.03, bottom: MH ? 0.6 : 0.5, rTop: MH ? 0.23 : 0.2, rBot: MH ? 0.29 : 0.3, zs: 0.85, legW: 0.72, tile: 4, fold: 0.22, hem: MH ? [0.6, 0.64, 0, 0] : [0.5, 0.54, 0, 0], hemColor: '#7a5a38' }],
    props: davidProps },
  phil: { scale: 1.0, body: 'm', skin: '#e7c3a2', hair: MH ? ['HAIR_Crop'] : ['HAIR_Buzzed'], hairColor: '#1d140e', skinMap: 'm', tint: '#d6c2b4', beard: true, idle: 'Sword_Idle', hp: 2,
    shells: [
      { set: 'leather', color: '#8a5a36', inflate: 0.014, region: [0.98, 1.43, 0.2, 1.38], tile: 4, hem: [1.16, 1.2, 0, 0], hemColor: '#d29a5a' },
      { set: 'leather', color: '#4b3322', inflate: 0.008, region: [-1, 0.09, 9, 0], tile: 6 },
    ],
    skirts: [{ set: 'linen', color: '#9a4430', top: 1.04, bottom: 0.6, rTop: 0.2, rBot: 0.28, zs: 0.85, legW: 0.72, fold: 0.2, tile: 4, hem: [0.62, 0.68, 0, 0], hemColor: '#e2c58c' }],
    props: philistineProps },
  goliath: { scale: 1.6, body: 'm', skin: '#d9ad8a', hair: MH ? [] : ['HAIR_Long', 'HAIR_Beard'], hairColor: '#120c08', skinMap: 'm', tint: '#ccb8aa', beard: true, idle: 'Sword_Idle', hp: 1,
    shells: [
      { set: 'metal', color: '#94703f', normal: TX.scales_n, ntile: 2.2, metal: 0.9, rough: 0.5, env: 1.0, inflate: 0.024, region: [0.78, 1.47, 0.3, 1.40], tile: 3, ns: 1.0 },
      { set: 'metal', color: '#9a7446', metal: 0.9, rough: 0.5, env: 1.0, inflate: 0.014, region: [0.12, 0.48, 9, 0], tile: 2 },
      { set: 'leather', color: '#3e2a1c', inflate: 0.009, region: [-1, 0.09, 9, 0], tile: 6 },
    ],
    skirts: [{ set: 'linen', color: '#5d2a1e', top: 0.98, bottom: 0.58, rTop: 0.22, rBot: 0.3, zs: 0.85, legW: 0.72, fold: 0.2, tile: 4, hem: [0.58, 0.64, 0, 0], hemColor: '#c9894a' }],
    props: goliathProps },
};


// MakeHuman bodies: tunics, corslets and the scale cuirass hang from the shoulders as loose tubes; only the yoke over the shoulders follows the skin
if (MH) {
  const sandals = (c) => ({ set: 'leather', color: c, inflate: 0.008, region: [-1, 0.075, 9, 0], tile: 6 });
  Object.assign(LOOKS.david, {
    shells: [{ set: 'linen', color: '#c9b690', inflate: 0.016, region: [1.37, 1.6, 0.36, 1.465], tile: 4, fold: 0.04 }, sandals('#8a6a4a')],
    torso: [{ set: 'linen', color: '#c9b690', top: +(QS.get('tt') || 1.5), bottom: 0.9, rTop: +(QS.get('trt') || 0.175), rBot: 0.195, zs: 0.84, tile: 4, fold: 0.1 },
      { set: 'leather', color: '#7a5434', top: 1.045, bottom: 0.99, rTop: 0.199, rBot: 0.199, zs: 0.84, tile: 6 }] });
  Object.assign(LOOKS.phil, {
    shells: [{ set: 'linen', color: '#b08458', inflate: 0.016, region: [1.3, 1.58, 0.27, 1.465], tile: 4 }, sandals('#4b3322')],
    torso: [{ set: 'linen', color: '#b08458', top: 1.45, bottom: 0.97, rTop: 0.215, rBot: 0.2, zs: 0.76, tile: 4, fold: 0.05, hem: [1.14, 1.19, 0, 0], hemColor: '#6e3a22' }] });
  Object.assign(LOOKS.goliath, {
    shells: [{ set: 'metal', color: '#94703f', normal: TX.scales_n, ntile: 2.2, metal: 0.9, rough: 0.5, env: 1.0, inflate: 0.022, region: [1.3, 1.6, 0.34, 1.465], tile: 3 },
      { set: 'metal', color: '#9a7446', metal: 0.9, rough: 0.5, env: 1.0, inflate: 0.014, region: [0.12, 0.48, 9, 0], tile: 2 }, sandals('#3e2a1c')],
    torso: [{ set: 'metal', color: '#94703f', normal: TX.scales_n, ntile: 2.2, metal: 0.9, rough: 0.5, env: 1.0, top: 1.46, bottom: 0.8, rTop: 0.222, rBot: 0.212, zs: 0.76, tile: 3 }] });
}


function bearerProps(a) {
  const brz = propMat('metal', BRONZE, { metal: 0.9, rough: 0.5, env: 1.2 });
  const sh = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.3, 0.045), propMat('leather', '#9a7048', { ns: 1.6 }));
  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.34, 0.04), brz); rim.position.z = -0.006;
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), brz); boss.rotation.x = Math.PI / 2; boss.position.z = 0.02;
  sh.add(rim, board, boss);
  // carried in front of the body ("one bearing a shield went before him", 17:7)
  a.attach('spine_01', sh, new THREE.Vector3(0.12, 0.98, 0.36));
  philistineProps.crownOnly(a);
}
philistineProps.crownOnly = (a) => {
  const brz = propMat('metal', BRONZE, { metal: 0.9, rough: 0.55, env: 1.2 }); const ht = headTop();
  const crown = new THREE.Group();
  const band = new THREE.Mesh(new THREE.CylinderGeometry(MH ? 0.1 : 0.112, MH ? 0.1 : 0.112, 0.04, 24, 1, true), brz); band.material.side = THREE.DoubleSide; crown.add(band);
  const fm = new THREE.MeshStandardMaterial({ color: new THREE.Color('#5e5444'), emissive: new THREE.Color('#2a241c'), roughness: 0.95, alphaTest: 0.5, alphaMap: FEATHER_A, side: THREE.DoubleSide, envMapIntensity: ENVI * 0.8 });
  for (let i = 0; i < 30; i++) { const ang = (i / 30) * Math.PI * 2; const f = new THREE.Mesh(FEATHER_G, fm); f.position.set(Math.sin(ang) * 0.097, 0.015, Math.cos(ang) * 0.097); f.rotation.set(0, ang, 0, 'YXZ'); f.rotateX(-0.28 - (i % 3) * 0.05); f.scale.y = 0.85 + (i % 4) * 0.08; crown.add(f); }
  a.attach('Head', crown, new THREE.Vector3(0, ht - (MH ? 0.06 : 0.07), MH ? 0.048 : BI.Head ? BI.Head.z : 0));
};
function israeliteProps(a) {
  const hr = BI.hand_r, hl = BI.hand_l;
  const sp = new THREE.Group();
  const shaft = stick(2.3, 0.017, propMat('leather', '#8a6a48', { ns: 0.4 })); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.2, 8), propMat('metal', '#a4a8aa', { metal: 1, rough: 0.4 })); tip.position.y = 1.2;
  sp.add(shaft, tip); sp.rotation.x = Math.PI / 2; sp.children.forEach((c) => (c.position.y += 0.4));
  a.attach('hand_r', sp, new THREE.Vector3(hr.x - Math.sign(hr.x) * 0.06, hr.y - 0.03, hr.z + 0.02));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.118, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), propMat('leather', '#5a3e28', { ns: 1.2 }));
  a.attach('Head', cap, new THREE.Vector3(0, headTop() - 0.1, BI.Head ? BI.Head.z : 0));
}
LOOKS.bearer = { ...LOOKS.phil, props: bearerProps, idle: 'Idle_Loop' };
LOOKS.isr = { scale: 1.0, body: 'm', skin: '#d8b598', hair: MH ? ['HAIR_Short'] : ['HAIR_Beard'], hairColor: '#24170e', skinMap: 'm', tint: '#d8c4b6', beard: true, idle: 'Idle_Loop', hp: 1,
  shells: [{ set: 'wool', color: '#8a7456', inflate: 0.013, region: [0.92, 1.45, 0.3, 1.4], tile: 3, fold: 0.05 }, { set: 'leather', color: '#4b3322', inflate: 0.008, region: [-1, 0.09, 9, 0], tile: 6 }],
  skirts: [{ set: 'wool', color: '#7d6a4e', top: 1.03, bottom: 0.5, rTop: 0.2, rBot: 0.3, zs: 0.85, legW: 0.72, fold: 0.2, tile: 3 }], props: israeliteProps };
if (MH) Object.assign(LOOKS.isr, { shells: [{ set: 'wool', color: '#8a7456', inflate: 0.016, region: [1.3, 1.58, 0.3, 1.465], tile: 3 }, { set: 'leather', color: '#4b3322', inflate: 0.008, region: [-1, 0.075, 9, 0], tile: 6 }], torso: [{ set: 'wool', color: '#8a7456', top: 1.45, bottom: 0.92, rTop: 0.21, rBot: 0.215, zs: 0.76, tile: 3, fold: 0.06 }] });

// ---------------------------------------------------------------- armies on the two mountains (17:3): baked impostors
function bakeArmyAtlas() {
  const VAR = [['phil', 'Sword_Idle', 0.1], ['phil', 'Idle_Loop', 0.6], ['isr', 'Idle_Loop', 0.2], ['isr', 'Sword_Idle', 0.9]];
  const SZ = QNAME === 'low' ? 128 : 192, rt = new THREE.WebGLRenderTarget(SZ * VAR.length, SZ * 2, { type: THREE.HalfFloatType });
  const sc = new THREE.Scene(); sc.environment = scene.environment;
  const l = new THREE.DirectionalLight('#ffe6c4', 3.2); l.position.set(2, 3, 4); sc.add(l);
  const cam = new THREE.OrthographicCamera(-0.8, 0.8, 2.15, -1.05, 0.1, 20); cam.position.set(0, 1.05, 6); cam.lookAt(0, 1.05, 0);
  const prevTM = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear();
  VAR.forEach(([look, anim, t], i) => {
    const a = new Actor('imp', { ...LOOKS[look], scene: sc, idle: anim });
    a.mixer.update(t); a.root.updateMatrixWorld(true);
    rt.viewport.set(i * SZ, 0, SZ, SZ * 2); rt.scissor.set(i * SZ, 0, SZ, SZ * 2); rt.scissorTest = true;
    renderer.setRenderTarget(rt); renderer.render(sc, cam);
    sc.remove(a.g);
  });
  rt.scissorTest = false; renderer.setRenderTarget(null); renderer.toneMapping = prevTM; renderer.setClearColor(0x000000, 1);
  return { tex: rt.texture, n: VAR.length };
}
function buildArmy(atlas, side) {
  const g = new THREE.PlaneGeometry(1.6, 3.2).translate(0, 1.6, 0);
  const pts = [];
  for (let row = 0; row < 4; row++) for (let i = 0; i < 46; i++) {
    const z = side < 0 ? -112 - row * 3.2 - rnd() * 1.2 : 104 + row * 3.2 + rnd() * 1.2;
    const x = riverX(z) + (i - 23) * 2.1 + (rnd() - 0.5) * 0.9 + (row % 2) * 1.05; if (Math.abs(x - riverX(z)) < 4.5) continue;
    pts.push([x, H(x, z) - 0.05, z, (side < 0 ? 0 : 2) + (rnd() < 0.5 ? 0 : 1), 0.95 + rnd() * 0.12]);
  }
  const mesh = new THREE.InstancedMesh(g, null, pts.length);
  const v = new Float32Array(pts.length), m4 = new THREE.Matrix4();
  pts.forEach((p, i) => { mesh.setMatrixAt(i, m4.makeScale(p[4], p[4], p[4]).setPosition(p[0], p[1], p[2])); v[i] = p[3]; });
  g.setAttribute('aVar', new THREE.InstancedBufferAttribute(v, 1));
  const mat = new THREE.MeshBasicMaterial({ map: atlas.tex, alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color(0.92, 0.9, 0.86) });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aVar;\n' + sh.vertexShader
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n vMapUv = vec2((uv.x + aVar) / ${atlas.n.toFixed(1)}, uv.y);`)
      .replace('#include <project_vertex>', `vec3 ctr = instanceMatrix[3].xyz; float scl = length(instanceMatrix[0].xyz);
        vec3 cr = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
        vec3 wp = ctr + cr * position.x * scl + vec3(0.0, position.y * scl, 0.0);
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mvPosition; vDist = -mvPosition.z;`)
      .replace('void main() {', 'varying float vDist;\nvoid main() {');
    // up close a flat card reads as a cut-out: dissolve it (screen-door) inside ~20 m
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vDist;\nvoid main() {\n if (fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) > smoothstep(9.0, 22.0, vDist)) discard;');
  };
  mesh.material = mat; mesh.frustumCulled = false; mesh.castShadow = false; return mesh;
}

// ---------------------------------------------------------------- dust puffs
const PUFF = { pool: [], i: 0 };
function initPuffs() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(214,196,164,0.75)'); gr.addColorStop(0.6, 'rgba(200,182,150,0.3)'); gr.addColorStop(1, 'rgba(200,182,150,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  for (let i = 0; i < 28; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); PUFF.pool.push({ s, t: 9, life: 1 }); }
}
function puff(p, size = 1, life = 1.4) { const q = PUFF.pool[PUFF.i++ % PUFF.pool.length]; q.s.position.copy(p); q.s.position.y += 0.2 * size; q.t = 0; q.life = life; q.size = size; q.s.visible = true; q.s.material.rotation = Math.random() * 6; }
function updatePuffs(dt) { for (const q of PUFF.pool) { if (q.t > q.life) { q.s.visible = false; continue; } q.t += dt; const k = q.t / q.life; q.s.scale.setScalar(q.size * (0.6 + k * 2.2)); q.s.position.y += dt * 0.25 * q.size; q.s.material.opacity = 0.55 * (1 - k) * Math.min(1, k * 6); } }

// ---------------------------------------------------------------- post-processing
let composer = null, bokeh = null, bloom = null, grade = null;
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uExpo: { value: 1.0 }, uVig: { value: 0.32 }, uGrain: { value: 0.035 }, uTime: { value: 0 }, uFlash: { value: 0 }, uSat: { value: 1.0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uExpo, uVig, uGrain, uTime, uFlash, uSat; varying vec2 vUv;
    vec3 RRTAndODTFit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
    vec3 aces(vec3 c){ const mat3 I = mat3(vec3(0.59719,0.07600,0.02840),vec3(0.35458,0.90834,0.13383),vec3(0.04823,0.01566,0.83777));
      const mat3 O = mat3(vec3(1.60475,-0.10208,-0.00327),vec3(-0.53108,1.10813,-0.07276),vec3(-0.07367,-0.00605,1.07602));
      c *= uExpo / 0.6; c = I * c; c = RRTAndODTFit(c); c = O * c; return clamp(c, 0.0, 1.0); }
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = aces(c);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat);
      c = mix(c, c * vec3(1.07, 1.0, 0.88), smoothstep(0.3, 0.9, l));
      c = mix(c, c * vec3(0.93, 0.98, 1.05), 1.0 - smoothstep(0.0, 0.28, l));
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.25);
      vec2 q = vUv - 0.5; c *= 1.0 - uVig * dot(q, q) * 2.2;
      c = pow(c, vec3(1.0 / 2.2));
      c += (h(vUv * 1000.0 + uTime) - 0.5) * uGrain;
      c = mix(c, vec3(1.0), uFlash);
      gl_FragColor = vec4(c, 1.0); }`,
};
let postToken = 0;
async function setupPost() {
  const token = ++postToken;
  if (composer) { composer.dispose(); composer = null; bokeh = null; bloom = null; grade = null; }
  const dpr = Math.min(devicePixelRatio, Q.dpr);
  renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false);
  $('vig').style.display = Q.post ? 'none' : 'block';
  if (!Q.post) { renderer.toneMapping = THREE.ACESFilmicToneMapping; return; }
  // Dynamic imports: Low never downloads post-processing modules; bloom and
  // bokeh modules load only on High.
  const mods = await Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'),
    import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/ShaderPass.js'),
    ...(Q.bloom ? [import('three/addons/postprocessing/UnrealBloomPass.js')] : []),
    ...(Q.dof ? [import('three/addons/postprocessing/BokehPass.js')] : []),
  ]).catch(() => null);
  if (!mods || token !== postToken || !Q.post) { renderer.toneMapping = THREE.ACESFilmicToneMapping; return; }
  const [{ EffectComposer }, { RenderPass }, { ShaderPass }] = mods;
  const UnrealBloomPass = Q.bloom ? mods[3].UnrealBloomPass : null;
  const BokehPass = Q.dof ? mods[Q.bloom ? 4 : 3].BokehPass : null;
  renderer.toneMapping = THREE.NoToneMapping;
  const rt = new THREE.WebGLRenderTarget(innerWidth * dpr, innerHeight * dpr, { type: THREE.HalfFloatType, samples: Q.msaa });
  composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(dpr); composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  bokeh = null; bloom = null;
  if (Q.dof && BokehPass) { bokeh = new BokehPass(scene, camera, { focus: 4.0, aperture: 0.0016, maxblur: 0.0055 }); composer.addPass(bokeh); }
  if (Q.bloom && UnrealBloomPass) { bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.18, 0.5, 1.6); composer.addPass(bloom); }
  grade = new ShaderPass(GradeShader); composer.addPass(grade);
}
function applyQuality(name, save) {
  const prevShadow = Q.shadow;
  QNAME = name; Q = QP[name];
  if (save) localStorage.setItem('elah-rt-q', name);
  // Shadows: Low has none at all; toggling needs material refresh.
  const shadowOn = Q.shadow > 0;
  if (renderer.shadowMap.enabled !== shadowOn) {
    renderer.shadowMap.enabled = shadowOn;
    scene.traverse((o) => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; ms.forEach((m) => { m.needsUpdate = true; }); });
  }
  renderer.shadowMap.type = name === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  sun.castShadow = shadowOn;
  if (sun.shadow.map && sun.shadow.mapSize.x !== Q.shadow) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  if (shadowOn) sun.shadow.mapSize.set(Q.shadow, Q.shadow);
  if (W.grass) W.grass.count = Math.min(W.grass.userData.max, Q.grass);
  if (W.dust) W.dust.geometry.setDrawRange(0, Q.dust);
  if (W.rocks) {
    const frac = Math.min(1, Q.rocks / (W.rockBaseR || Q.rocks));
    for (const grp of W.rocks) grp.traverse((o) => { if (o.isInstancedMesh) o.count = Math.max(1, Math.round((o.userData.baseCount || o.count) * frac)); });
  }
  if (W.trees) W.trees.count = Math.round((W.trees.userData.baseCount || W.trees.count) * (name === 'high' ? 1 : name === 'med' ? 0.7 : 0.4));
  if (W.extras) W.extras.forEach((a, i) => { a.g.visible = i < Q.army3d * 2; });
  if (W.terrain && W.terrain.userData.n !== Q.terrainN) {
    const old = W.terrain;
    W.terrain = buildTerrain(); W.terrain.userData.n = Q.terrainN;
    scene.add(W.terrain); scene.remove(old);
    old.geometry.dispose(); old.material.dispose(); // textures are shared TX, not disposed
  }
  for (const t of Object.values(TX)) { t.anisotropy = Math.min(Q.aniso, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; }
  setupPost();
  $('bq').textContent = (AUTO ? 'AUTO · ' : '') + name.toUpperCase();
  document.querySelectorAll('#qmenu button').forEach((b) => b.classList.toggle('sel', b.dataset.q === (AUTO ? 'auto' : name)));
}

// ---------------------------------------------------------------- world
const W = {};
function buildDust() {
  const n = 320, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([(rnd() - 0.5) * 40, rnd() * 6, (rnd() - 0.5) * 40], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,240,215,0.9)'); gr.addColorStop(1, 'rgba(255,240,215,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  const m = new THREE.PointsMaterial({ size: 0.07, map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.55, depthWrite: false, color: new THREE.Color('#ffe9c8') });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; g.setDrawRange(0, Q.dust); return pts;
}
function scatterWorld(gl) {
  const b2l = gl.namaqualand_boulder_02_lod1, b5l = gl.namaqualand_boulder_05_lod1;
  const b2 = gl.namaqualand_boulder_02 || b2l, b5 = gl.namaqualand_boulder_05 || b5l;
  const stones = gl.namaqualand_stones_01, shrub = gl.shrub_04;
  const trunk = gl.dead_tree_trunk, branches = gl.dry_branches_medium_01;
  const R = Q.rocks; W.rockBaseR = R;
  const pl = (n, f) => { const a = []; for (let i = 0; i < n * 8 && a.length < n; i++) { const p = f(); if (p) a.push(p); } return a; };
  const onSlope = (minS, s0, s1, sink) => () => {
    const z = -240 + rnd() * 420; const side = rnd() < 0.5 ? -1 : 1; const x = side * (14 + rnd() * 130) + riverX(z) * 0.5;
    const sl = slopeAt(x, z); if (sl < minS) return null; const s = s0 + rnd() * (s1 - s0);
    return { x, y: H(x, z) - s * sink, z, s, ry: rnd() * 6.28, rx: (rnd() - 0.5) * 0.4, rz: (rnd() - 0.5) * 0.4 };
  };
  const near = (s0, s1, sink, dmin) => () => {
    const z = -110 + rnd() * 200; const x = riverX(z) + (rnd() - 0.5) * 90; const d = Math.abs(x - riverX(z)); if (d < dmin) return null;
    if (Math.abs(x - PATH_X(z)) < 4 && z > -70) return null;
    const s = s0 + rnd() * (s1 - s0); return { x, y: H(x, z) - s * sink, z, s, ry: rnd() * 6.28 };
  };
  W.rocks = [
    instanced(b2, [...pl(Math.round(18 * R), near(0.5, 1.5, 0.3, 5))], { color: '#a0978b' }),
    instanced(b5, [...pl(Math.round(16 * R), near(0.6, 1.8, 0.3, 5)), { x: 14, y: H(14, 38) - 0.4, z: 38, s: 2.2, ry: 1 }, { x: -12, y: H(-12, 2) - 0.4, z: 2, s: 2.6, ry: 2 }], { color: '#a0978b' }),
    instanced(b2l, pl(Math.round(120 * R), onSlope(0.1, 1.5, 6.5, 0.35)), { shadow: false, color: '#b8ada0' }),
    instanced(b5l, pl(Math.round(120 * R), onSlope(0.1, 2.0, 7.5, 0.4)), { shadow: false, color: '#b8ada0' }),
  ];
  // smooth stones of the brook
  const st = pl(Math.round(34 * R), () => { const z = -120 + rnd() * 220; const side = rnd() < 0.5 ? -1 : 1; const x = riverX(z) + side * (1.6 + rnd() * 3.2); return { x, y: H(x, z) - 0.05, z, s: 0.35 + rnd() * 0.5, ry: rnd() * 6.28 }; });
  W.rocks.push(instanced(stones, st, { shadow: false }));
  W.rocks.push(instanced(shrub, pl(Math.round(62 * R), () => { const z = -190 + rnd() * 340; const x = riverX(z) + (rnd() - 0.5) * 160; const d = Math.abs(x - riverX(z)); if (d < 3.5 || Math.abs(x - PATH_X(z)) < 3) return null; const s = 0.6 + rnd() * 0.9; return { x, y: H(x, z) - 0.05, z, s, ry: rnd() * 6.28 }; }), { alpha: true, color: '#b9b08e', shadow: false }));
  if (trunk) W.rocks.push(instanced(trunk, pl(7, () => { const z = -90 + rnd() * 170; const x = riverX(z) + (rnd() < 0.5 ? -1 : 1) * (6 + rnd() * 30); return { x, y: H(x, z) - 0.1, z, s: 0.9 + rnd() * 0.6, ry: rnd() * 6.28 }; }), { color: '#8a7c6c' }));
  if (branches) W.rocks.push(instanced(branches, pl(Math.round(40 * R), () => { const z = -100 + rnd() * 190; const x = riverX(z) + (rnd() - 0.5) * 70; if (Math.abs(x - riverX(z)) < 3.5) return null; return { x, y: H(x, z) - 0.02, z, s: 0.8 + rnd() * 0.6, ry: rnd() * 6.28 }; }), { alpha: true, shadow: false }));
  // loose stones and pebbles across the valley floor (scanned brook stones, small)
  W.rocks.push(instanced(stones, pl(Math.round(55 * R), () => { const z = -130 + rnd() * 230; const x = riverX(z) + (rnd() - 0.5) * 80; if (Math.abs(x - riverX(z)) < 3) return null; return { x, y: H(x, z) - 0.03, z, s: 0.25 + rnd() * 0.45, ry: rnd() * 6.28, color: 0 }; }), { shadow: false, color: '#9a9082' }));
  W.rocks.forEach((m) => scene.add(m));
  if (!QS.has('notrees')) { W.trees = buildTrees(rnd); W.trees.userData.baseCount = W.trees.count; scene.add(W.trees); }
  // simple collision circles for big boulders
  W.colliders = [];
  for (const grp of W.rocks.slice(0, 4)) for (const pl of grp.userData.placements || []) if (pl.s > 1.0) W.colliders.push({ x: pl.x, z: pl.z, r: pl.s * 0.75 });
}
const PATH_X = (z) => riverX(z) + 8 * Math.cos(z * 0.03);

// ---------------------------------------------------------------- camera (over the shoulder)
const CAM = { yaw: Math.PI, pitch: QS.has('oldcam') ? 0.62 : 0.1, dist: QS.has('oldcam') ? 8.5 : 3.3, side: QS.has('oldcam') ? 0 : 0.62, h: 1.55, pos: new THREE.Vector3(), look: new THREE.Vector3(), lastDrag: -9, cine: null, shake: 0 };
function camUpdate(dt, p) {
  if (CAM.cine) { CAM.cine(dt); applyShake(dt); return; }
  const fwd = new THREE.Vector3(Math.sin(CAM.yaw), 0, Math.cos(CAM.yaw));
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const sc = p.o.scale || 1;
  const head = new THREE.Vector3(p.pos.x, p.pos.y + CAM.h * sc, p.pos.z);
  const cp = Math.cos(CAM.pitch), spch = Math.sin(CAM.pitch);
  const want = head.clone().addScaledVector(fwd, -CAM.dist * cp).addScaledVector(right, CAM.side).add(new THREE.Vector3(0, CAM.dist * spch + 0.15, 0));
  const gy = H(want.x, want.z) + 0.45; if (want.y < gy) want.y = gy;
  const k = 9;
  CAM.pos.set(damp(CAM.pos.x, want.x, k, dt), damp(CAM.pos.y, want.y, k, dt), damp(CAM.pos.z, want.z, k, dt));
  const lookAt = head.clone().addScaledVector(right, CAM.side * 0.9).addScaledVector(fwd, 6).add(new THREE.Vector3(0, -6 * spch, 0));
  CAM.look.lerp(lookAt, 1 - Math.exp(-14 * dt));
  camera.position.copy(CAM.pos);
  camera.lookAt(CAM.look);
  applyShake(dt);
  if (bokeh) bokeh.uniforms.focus.value = camera.position.distanceTo(head);
}

// trauma-style shake: smooth noise, squared falloff, a little roll; a kick pushes the view along the hit
function applyShake(dt) {
  if (FLASH_T > 0) { FLASH_T -= dt; if (FLASH_T <= 0) flash(0); } // frame-clocked so captures and slow devices match
  const fw = G.killcam ? 30 : 55; if (Math.abs(camera.fov - fw) > 0.05) { camera.fov += (fw - camera.fov) * (1 - Math.exp(-5 * dt)); camera.updateProjectionMatrix(); }
  const k = CAM.kick || 0; CAM.kick = k * Math.exp(-14 * dt);
  if (CAM.shake <= 0 && Math.abs(k) < 0.001) return;
  CAM.shake = Math.max(0, CAM.shake - dt * 1.6); const tr = CAM.shake * CAM.shake, t = performance.now() / 1000;
  const n = (f, o) => Math.sin(t * f + o) * 0.6 + Math.sin(t * f * 2.17 + o * 1.7) * 0.4;
  camera.rotateZ(tr * 0.05 * n(23, 1.3));
  camera.rotateX(tr * 0.035 * n(27, 4.1) - k * 0.04);
  camera.rotateY(tr * 0.035 * n(21, 7.7));
  camera.translateZ(k * 0.18);
}

// ---------------------------------------------------------------- input
const IN = { mx: 0, my: 0, atk: false, sling: false, roll: false, keys: {} };
function setupInput() {
  const stick = $('stick'), knob = $('knob'); let sid = null, sx = 0, sy = 0;
  const zl = $('zone-l'), zr = $('zone-r');
  zl.addEventListener('pointerdown', (e) => { if (sid !== null) return; sid = e.pointerId; zl.setPointerCapture(sid); sx = e.clientX; sy = e.clientY; stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; stick.style.bottom = 'auto'; stick.classList.add('on'); audioInit(); e.preventDefault(); });
  zl.addEventListener('pointermove', (e) => { if (e.pointerId !== sid) return; let dx = e.clientX - sx, dy = e.clientY - sy; const l = Math.hypot(dx, dy), mx = 50; if (l > mx) { dx *= mx / l; dy *= mx / l; } knob.style.transform = `translate(${dx}px,${dy}px)`; IN.mx = dx / mx; IN.my = dy / mx; });
  const end = (e) => { if (e.pointerId !== sid) return; sid = null; IN.mx = IN.my = 0; knob.style.transform = ''; stick.classList.remove('on'); };
  zl.addEventListener('pointerup', end); zl.addEventListener('pointercancel', end);
  let rid = null, rx = 0, ry = 0;
  zr.addEventListener('pointerdown', (e) => { if (rid !== null) return; rid = e.pointerId; zr.setPointerCapture(rid); rx = e.clientX; ry = e.clientY; audioInit(); });
  zr.addEventListener('pointermove', (e) => { if (e.pointerId !== rid) return; const dx = e.clientX - rx, dy = e.clientY - ry; rx = e.clientX; ry = e.clientY; CAM.yaw -= dx * 0.0062; CAM.pitch = clamp(CAM.pitch + dy * 0.004, -0.25, 0.7); CAM.lastDrag = T; });
  const rend = (e) => { if (e.pointerId === rid) rid = null; };
  zr.addEventListener('pointerup', rend); zr.addEventListener('pointercancel', rend);
  const btn = (id, k) => { const b = $(id); b.addEventListener('pointerdown', (e) => { IN[k] = true; b.classList.add('down'); audioInit(); e.preventDefault(); e.stopPropagation(); }); const up = () => b.classList.remove('down'); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up); };
  btn('b-atk', 'atk'); btn('b-sling', 'sling'); btn('b-roll', 'roll');
  addEventListener('keydown', (e) => { IN.keys[e.code] = true; if (e.code === 'KeyJ' || e.code === 'Space') IN.atk = true; if (e.code === 'KeyK' || e.code === 'KeyF') IN.sling = true; if (e.code === 'KeyL' || e.code === 'ShiftLeft') IN.roll = true; if (e.code === 'Escape' || e.code === 'Enter') skipCine(); audioInit(); });
  addEventListener('keyup', (e) => { IN.keys[e.code] = false; });
  if (!isTouch) { // mouse: drag anywhere to look, click = strike
    let md = false, lx = 0, ly = 0, moved = 0;
    canvas.addEventListener('pointerdown', (e) => { md = true; lx = e.clientX; ly = e.clientY; moved = 0; });
    addEventListener('pointermove', (e) => { if (!md) return; const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy); CAM.yaw -= dx * 0.005; CAM.pitch = clamp(CAM.pitch + dy * 0.003, -0.25, 0.6); CAM.lastDrag = T; });
    addEventListener('pointerup', () => { md = false; });
  }
  $('bq').onclick = () => { $('qmenu').hidden = !$('qmenu').hidden; };
  document.querySelectorAll('#qmenu button').forEach((b) => b.onclick = () => { const q = b.dataset.q; if (q === 'auto') { AUTO = true; localStorage.setItem('elah-rt-auto', '1'); localStorage.removeItem('elah-rt-q'); applyQuality(detectQuality(), false); } else { AUTO = false; localStorage.setItem('elah-rt-auto', '0'); applyQuality(q, true); } $('qmenu').hidden = true; });
  $('bm').onclick = () => { AU.muted = !AU.muted; if (AU.ctx) AU.out.gain.value = AU.muted ? 0 : 1; if (AU.music) AU.music.volume = AU.muted ? 0 : 0.32; $('bm').style.opacity = AU.muted ? 0.4 : 1; };
}

// ---------------------------------------------------------------- audio (CC0 score + Kenney CC0 samples)
const AU = { ctx: null, out: null, muted: false, buf: {}, music: null };
function audioInit() {
  if (AU.ctx || QS.has('mute') || QS.has('nomusic')) return;
  try {
    AU.ctx = new (window.AudioContext || window.webkitAudioContext)(); AU.out = AU.ctx.createGain(); AU.out.connect(AU.ctx.destination);
    // Music streams through an <audio> element instead of decoding the whole
    // track into ~13 MB of PCM. Only small SFX are decoded.
    AU.music = new Audio('audio/music_l1.mp3');
    AU.music.loop = true; AU.music.volume = AU.muted ? 0 : 0.32; AU.music.preload = 'metadata';
    AU.music.play().catch(() => {});
    const ld = (k) => fetch(`audio/${k}.mp3`).then((r) => { if (!r.ok) throw new Error(k); return r.arrayBuffer(); })
      .then((b) => AU.ctx.decodeAudioData(b)).then((d) => (AU.buf[k] = d)).catch(() => {});
    ['sfx_hit1', 'sfx_hit2', 'sfx_metal1', 'sfx_wood1', 'sfx_draw'].forEach(ld);
  } catch (e) {}
}
function sfx(k, v = 0.7, rate = 1) { if (!AU.ctx || !AU.buf[k]) return; const s = AU.ctx.createBufferSource(); s.buffer = AU.buf[k]; s.playbackRate.value = rate * (0.92 + Math.random() * 0.16); const g = AU.ctx.createGain(); g.gain.value = v; s.connect(g).connect(AU.out); s.start(); }

// ---------------------------------------------------------------- game
const G = { phase: 'load', t: 0, slow: 1, hitStop: 0, stones: 0, enemies: [], shots: [], cineT: 0, checkpoint: null, ended: false, events: [] };
let T = 0, P = null, GOL = null;
const ev = (s) => { G.events.push([+T.toFixed(1), s]); if (QS.has('debug')) console.log('EV', T.toFixed(1), s); };
let promptTimer = 0;
function prompt(s, dur = 3.5) { if (s && typeof G !== 'undefined' && (G.killcam || G.phase === 'fall')) return; const el = $('prompt'); el.textContent = s; el.classList.toggle('on', !!s); promptTimer = dur; }
let verseTimer = 0;
function verse(text, ref, dur = 6) { $('verse').innerHTML = `“${text}” <b>${ref}</b>`; $('verse').classList.add('on'); verseTimer = dur; }
function title(a, b, on) { $('title').querySelector('.tt').textContent = a; $('title').querySelector('.ts').textContent = b; $('title').classList.toggle('on', on); }
let FLASH_T = 0;
function flash(v, dur) { if (v > 0 && dur) FLASH_T = dur; if (grade) grade.uniforms.uFlash.value = v; else { $('flash').style.opacity = v; setTimeout(() => ($('flash').style.opacity = 0), 60); } }

function spawnActors() {
  const sz = 66, sx = riverX(sz) + 11;
  P = new Actor('david', LOOKS.david); P.pos.set(sx, H(sx, sz), sz); P.yaw = Math.PI; P.hp = 100; P.act = null;
  G.checkpoint = P.pos.clone();
  const spots = [[-14, 0.0], [-19, -3.0], [-22, 3.5]];
  for (const [dz, dx] of spots) {
    const z = dz, x = PATH_X(z) + dx;
    const e = new Actor('phil', LOOKS.phil); e.pos.set(x, H(x, z), z); e.yaw = 0; e.state = 'idle'; e.cd = 1 + Math.random(); e.hp = 2; G.enemies.push(e);
  }
  const gz = -62, gx = riverX(gz) - 7.5;
  GOL = new Actor('goliath', LOOKS.goliath); GOL.pos.set(gx, H(gx, gz), gz); GOL.yaw = 0; GOL.state = 'wait'; GOL.cd = 2;
  const B = new Actor('bearer', LOOKS.bearer); B.pos.set(gx + 0.8, H(gx + 0.8, gz + 2.6), gz + 2.6); B.yaw = 0; B.hp = 99; GOL.bearer = B;
}

function inputDir() {
  let mx = IN.mx, my = IN.my;
  if (IN.keys.KeyW || IN.keys.ArrowUp) my = -1; if (IN.keys.KeyS || IN.keys.ArrowDown) my = 1;
  if (IN.keys.KeyA || IN.keys.ArrowLeft) mx = -1; if (IN.keys.KeyD || IN.keys.ArrowRight) mx = 1;
  if (BOT) ({ mx, my } = botInput());
  const fwd = new THREE.Vector3(Math.sin(CAM.yaw), 0, Math.cos(CAM.yaw)), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const v = right.multiplyScalar(mx).addScaledVector(fwd, -my); const l = Math.min(1, v.length());
  if (l > 0.001) v.normalize(); return { v, l };
}
function nearestEnemy(maxD, cone, from) {
  let best = null, bd = maxD;
  const list = G.phase === 'goliath' ? [GOL] : G.enemies;
  for (const e of list) { if (e.dead) continue; const d = e.pos.distanceTo(P.pos); if (d > bd) continue;
    if (cone) { const a = Math.atan2(e.pos.x - P.pos.x, e.pos.z - P.pos.z); if (Math.abs(angDiff(from, a)) > cone) continue; }
    best = e; bd = d; }
  return best;
}
function startAct(name, o) { P.act = name; P.actT = 0; P.hitDone = false; P.play(o.clip, { once: true, ts: o.ts || 1, fade: 0.12, restart: true }); P.actDur = CLIP[o.clip].duration / (o.ts || 1); }

function updatePlayer(dt) {
  if (P.dead) { P.deadT += dt; if (P.deadT > 2.6) { P.dead = false; P.hp = 100; P.pos.copy(G.checkpoint); P.play('Idle_Loop'); ev('respawn'); } return; }
  const { v, l } = inputDir();
  let spd = 0;
  if (P.act) {
    P.actT += dt; const pr = P.actT / P.actDur;
    if (P.act === 'roll') { spd = 5.2 * (1 - pr); v.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)); }
    if (P.act === 'strike' && !P.hitDone && pr > 0.38) {
      P.hitDone = true; let hit = false;
      for (const e of [...G.enemies, GOL]) { if (e.dead) continue; const sc = e.o.scale || 1; const d = e.pos.distanceTo(P.pos); const a = Math.atan2(e.pos.x - P.pos.x, e.pos.z - P.pos.z);
        if (d < 1.9 + 0.4 * sc && Math.abs(angDiff(P.yaw, a)) < 1.2) { if (e === GOL) { sfx('sfx_metal1', 0.8, 0.8); prompt('The staff is no match for his armour. Use your SLING!', 2.5); continue; } hurt(e, 1, a); hit = true; } }
      sfx(hit ? 'sfx_wood1' : 'sfx_draw', hit ? 0.9 : 0.4, hit ? 1 : 1.4);
    }
    if (P.act === 'sling' && !P.hitDone && pr > 0.42) { P.hitDone = true; throwStone(); }
    if (pr >= 1) { P.act = null; P.curName = ''; }
  }
  if (!P.act) {
    if (IN.atk) startAct('strike', { clip: 'Sword_Attack', ts: 1.35 });
    else if (IN.sling) { if (G.stones > 0) { startAct('sling', { clip: 'Spell_Simple_Shoot', ts: 1.25 }); const t = nearestEnemy(48, 0.9, CAM.yaw) || nearestEnemy(48, 3.2, P.yaw); if (t) P.yaw = Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z); P.slingT = t; sfx('sfx_draw', 0.5, 0.8); } else prompt('No stones! Go back to the brook.', 2); }
    else if (IN.roll) { if (l > 0.1) P.yaw = Math.atan2(v.x, v.z); startAct('roll', { clip: 'Roll', ts: 1.2 }); }
  }
  IN.atk = IN.sling = IN.roll = false;
  if (!P.act) {
    if (l > 0.08) {
      spd = l < 0.72 ? 0.85 + 0.75 * l : 3.4;
      P.yaw += angDiff(P.yaw, Math.atan2(v.x, v.z)) * (1 - Math.exp(-12 * dt));
      P.move(spd);
      if (T - CAM.lastDrag > 1.4 && !BOT) CAM.yaw += angDiff(CAM.yaw, P.yaw) * (1 - Math.exp(-0.9 * dt));
    } else P.play('Idle_Loop', { fade: 0.3 });
  }
  if (spd > 0) { P.pos.x += v.x * spd * dt; P.pos.z += v.z * spd * dt; }
  collide(P, 0.45);
  P.pos.y = H(P.pos.x, P.pos.z);
  if (P.pos.y < WATER_Y - 0.25) P.pos.y = WATER_Y - 0.25; // wade
  if (BOT) CAM.yaw += angDiff(CAM.yaw, P.yaw) * (1 - Math.exp(-2.2 * dt));
  // the brook: five smooth stones
  if (Math.abs(P.pos.x - riverX(P.pos.z)) < 2.8 && G.stones < 5) {
    if (G.stones === 0 && !G.gotStones) { G.gotStones = true; verse('And he took his staff in his hand, and chose him five smooth stones out of the brook', '1 Samuel 17:40', 6); ev('stones'); }
    G.stones = 5; G.checkpoint.copy(P.pos); prompt('+5 smooth stones', 2); sfx('sfx_hit3' in AU.buf ? 'sfx_hit3' : 'sfx_wood1', 0.5, 1.6);
  }
  $('sn').textContent = G.stones;
}
function collide(a, r) {
  for (const c of W.colliders) { const dx = a.pos.x - c.x, dz = a.pos.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 0.001) { a.pos.x = c.x + dx / d * m; a.pos.z = c.z + dz / d * m; } }
  for (const e of [P, ...G.enemies, GOL, GOL && GOL.bearer]) { if (!e || e === a || e.dead) continue; const m = r + 0.42 * (e.o.scale || 1); const dx = a.pos.x - e.pos.x, dz = a.pos.z - e.pos.z, d = Math.hypot(dx, dz); if (d < m && d > 0.001) { a.pos.x = e.pos.x + dx / d * m; a.pos.z = e.pos.z + dz / d * m; } }
}
function hurt(e, dmg, ang) {
  e.hp -= dmg; CAM.shake = Math.max(CAM.shake, e.hp <= 0 ? 0.62 : 0.48); CAM.kick = -1; G.hitStop = e.hp <= 0 ? 0.11 : 0.07; puff(e.headPos().add(new THREE.Vector3(0, -0.5, 0)), 0.35, 0.5);
  sfx(Math.random() < 0.5 ? 'sfx_hit1' : 'sfx_hit2', 0.9);
  if (e.hp <= 0) { e.dead = true; setTimeout(() => puff(e.pos.clone().add(new THREE.Vector3(Math.sin(ang) * 1.2, 0, Math.cos(ang) * 1.2)), 1.4, 1.8), 700); e.play('Death01', { once: true, fade: 0.1 }); e.yaw = ang + Math.PI; ev('enemy-down'); if (G.enemies.every((x) => x.dead)) G.allDownT = T; }
  else { e.play('Hit_Chest', { once: true, fade: 0.06, restart: true }); e.stun = 0.55; e.pos.x += Math.sin(ang) * 0.5; e.pos.z += Math.cos(ang) * 0.5; }
}
function hurtPlayer(d) {
  if (P.dead || (P.act === 'roll')) return;
  P.hp -= d; CAM.shake = 0.75; CAM.kick = 1; G.hitStop = 0.06; flash(0.18, 0.09); sfx('sfx_hit2', 1, 0.8);
  if (navigator.vibrate) navigator.vibrate(40);
  if (P.hp <= 0) { P.dead = true; P.deadT = 0; P.act = null; P.play('Death01', { once: true }); prompt('You fell. Rise again…', 2.5); ev('player-down'); }
  else if (!P.act) { P.play('Hit_Chest', { once: true, fade: 0.06, restart: true }); P.act = 'hit'; P.actT = 0; P.actDur = 0.45; }
}
const stoneGeo = new THREE.SphereGeometry(0.045, 10, 8); const stoneMat = new THREE.MeshStandardMaterial({ color: '#9a9184', roughness: 0.75, map: TX.brook_d });
function throwStone() {
  if (G.stones <= 0) return; G.stones--;
  const hand = P.bones.hand_r.getWorldPosition(new THREE.Vector3());
  const t = P.slingT && !P.slingT.dead ? P.slingT : null;
  const aim = t ? (t === GOL ? t.headPos() : t.pos.clone().add(new THREE.Vector3(0, 1.45, 0))) : hand.clone().add(new THREE.Vector3(Math.sin(P.yaw), 0.02, Math.cos(P.yaw)).multiplyScalar(40));
  const m = new THREE.Mesh(stoneGeo, stoneMat); m.position.copy(hand); m.castShadow = true; scene.add(m);
  const dist = hand.distanceTo(aim), spd = 42, tt = dist / spd, gz = 6;
  const vel = aim.clone().sub(hand).divideScalar(tt); vel.y += 0.5 * gz * tt;
  const shot = { m, vel, life: 2.2, gz, target: t };
  G.shots.push(shot); sfx('sfx_draw', 0.8, 1.7); ev('sling');
  // the decisive stone: bullet-time camera rides behind it (only for Goliath, one at a time)
  if (t === GOL && G.phase === 'goliath' && !G.killcam && !QS.has('nokillcam')) {
    G.killcam = shot; shot.kc = true; G.slow = 0.16; shot.best = 1e9; document.body.classList.add('cine'); $('ctl').hidden = true; prompt('', 0);
    const side = new THREE.Vector3(-vel.z, 0, vel.x).normalize();
    CAM.cine = (dt) => {
      const d = shot.vel.clone().normalize();
      const want = shot.m.position.clone().addScaledVector(d, -1.5).addScaledVector(side, 0.4); want.y += 0.28;
      camera.position.lerp(want, 1 - Math.exp(-30 * dt)); camera.lookAt(shot.m.position.clone().addScaledVector(d, 5));
      if (bokeh) bokeh.uniforms.focus.value = 1.2;
    };
  }
}
function updateShots(dt) {
  for (const s of G.shots) {
    const steps = 4; for (let i = 0; i < steps && s.life > 0; i++) {
      const h = dt / steps; s.vel.y -= s.gz * h; s.m.position.addScaledVector(s.vel, h); s.life -= h;
      const list = G.phase === 'goliath' ? [GOL, ...G.enemies] : G.enemies;
      for (const e of list) { if (e.dead) continue; const sc = e.o.scale || 1;
        const hp = e.headPos(); const dh = s.m.position.distanceTo(hp);
        const body = e.pos.clone(); body.y = clamp(s.m.position.y, e.pos.y + 0.2 * sc, e.pos.y + 1.6 * sc); const db = s.m.position.distanceTo(body);
        if (dh < 0.32 * sc || db < 0.35 * sc) {
          s.life = 0;
          if (e === GOL) { if (G.phase === 'goliath') giantFalls(); }
          else hurt(e, 2, Math.atan2(s.vel.x, s.vel.z));
        } }
      if (s.m.position.y < H(s.m.position.x, s.m.position.z)) { s.life = 0; puff(s.m.position, 0.5, 0.9); }
    }
    if (s.kc && s.life > 0 && s.target) { const dd = s.m.position.distanceTo(s.target.headPos(_v1)); if (dd > s.best + 0.5) s.life = 0; s.best = Math.min(s.best, dd); }
    if (s.life <= 0 && s.kc && G.killcam === s) { G.killcam = null; if (G.phase !== 'fall') { CAM.cine = null; G.slow = 1; CAM.pos.copy(camera.position); document.body.classList.remove('cine'); $('ctl').hidden = !isTouch && !QS.has('touch'); } }
    if (s.life <= 0) scene.remove(s.m);
  }
  G.shots = G.shots.filter((s) => s.life > 0);
}
function updateEnemy(e, dt) {
  if (e.dead) return;
  if (e.stun > 0) { e.stun -= dt; return; }
  const d = e.pos.distanceTo(P.pos), a = Math.atan2(P.pos.x - e.pos.x, P.pos.z - e.pos.z);
  if (e.state === 'idle') { e.yaw += angDiff(e.yaw, a) * (1 - Math.exp(-2 * dt)); if (d < 24 || G.phase === 'fight') { e.state = 'chase'; if (G.phase === 'walk') { G.phase = 'fight'; prompt('Philistines! STRIKE with your staff, or SLING a stone', 3.5); ev('fight'); } } return; }
  e.yaw += angDiff(e.yaw, a) * (1 - Math.exp(-6 * dt));
  if (e.atk) {
    e.atkT += dt; const pr = e.atkT / e.atkDur;
    if (!e.atkHit && pr > 0.45) { e.atkHit = true; if (d < 2.1 && Math.abs(angDiff(e.yaw, a)) < 1) hurtPlayer(9); else sfx('sfx_draw', 0.3, 1.2); }
    if (pr >= 1) { e.atk = false; e.cd = 1.4 + Math.random() * 1.2; }
    return;
  }
  e.cd -= dt;
  if (d > 1.75) { const s = d > 6 ? 3.1 : 1.2; e.pos.x += Math.sin(e.yaw) * s * dt; e.pos.z += Math.cos(e.yaw) * s * dt; e.move(s); }
  else if (e.cd <= 0 && !P.dead) { e.atk = true; e.atkT = 0; e.atkHit = false; e.play('Sword_Attack', { once: true, ts: 1.0, restart: true, fade: 0.1 }); e.atkDur = CLIP.Sword_Attack.duration; }
  else e.play('Sword_Idle');
  collide(e, 0.42); e.pos.y = Math.max(H(e.pos.x, e.pos.z), WATER_Y - 0.25);
}
function updateGoliath(dt) {
  const g = GOL; if (g.dead) return;
  const d = g.pos.distanceTo(P.pos), a = Math.atan2(P.pos.x - g.pos.x, P.pos.z - g.pos.z);
  if (G.phase !== 'goliath') { g.yaw += angDiff(g.yaw, a) * (1 - Math.exp(-1 * dt)); return; }
  g.yaw += angDiff(g.yaw, a) * (1 - Math.exp(-2.2 * dt));
  if (g.atk) { g.atkT += dt; const pr = g.atkT / g.atkDur; if (!g.atkHit && pr > 0.5) { g.atkHit = true; CAM.shake = 0.9; if (d < 3.6 && Math.abs(angDiff(g.yaw, a)) < 0.9) hurtPlayer(40); } if (pr >= 1) { g.atk = false; g.cd = 2.2; } return; }
  g.cd -= dt;
  if (d > 3.0) { const s = 1.5; g.pos.x += Math.sin(g.yaw) * s * dt; g.pos.z += Math.cos(g.yaw) * s * dt; g.move(s); if ((g.stepT = (g.stepT || 0) + dt) > (g.cur ? g.cur.getClip().duration / Math.max(0.2, g.cur.timeScale) / 2 : 0.75)) { g.stepT = 0; g.foot = !g.foot; CAM.shake = Math.max(CAM.shake, clamp(0.5 - d / 60, 0, 0.3)); const fp = g.pos.clone().add(new THREE.Vector3(Math.cos(g.yaw) * (g.foot ? 0.3 : -0.3), 0, -Math.sin(g.yaw) * (g.foot ? 0.3 : -0.3))); puff(fp, 1.3, 1.6); } }
  else if (g.cd <= 0) { g.atk = true; g.atkT = 0; g.atkHit = false; g.play('Sword_Attack', { once: true, ts: 0.7, restart: true }); g.atkDur = CLIP.Sword_Attack.duration / 0.7; }
  else g.play('Sword_Idle');
  collide(g, 0.6); g.pos.y = Math.max(H(g.pos.x, g.pos.z), WATER_Y - 0.25);
}

const _v1 = new THREE.Vector3();
function updateBearer(dt) {
  const b = GOL.bearer; if (!b) return;
  let tx, tz, spd = 0;
  if (GOL.dead) { tx = b.pos.x + Math.sin(b.fleeYaw ?? (b.fleeYaw = Math.PI + Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z))) * 10; tz = b.pos.z + Math.cos(b.fleeYaw) * 10; spd = 4.2; }
  else { const a = Math.atan2(P.pos.x - GOL.pos.x, P.pos.z - GOL.pos.z); tx = GOL.pos.x + Math.sin(a) * 2.6 + Math.cos(a) * 0.7; tz = GOL.pos.z + Math.cos(a) * 2.6 - Math.sin(a) * 0.7; }
  const dx = tx - b.pos.x, dz = tz - b.pos.z, d = Math.hypot(dx, dz);
  if (!GOL.dead) spd = d > 0.4 ? Math.min(2.4, d * 1.6) : 0;
  if (spd > 0.05) { const a = Math.atan2(dx, dz); b.yaw += angDiff(b.yaw, a) * (1 - Math.exp(-6 * dt)); b.pos.x += Math.sin(b.yaw) * spd * dt; b.pos.z += Math.cos(b.yaw) * spd * dt; b.move(Math.max(0.6, spd)); }
  else { b.yaw += angDiff(b.yaw, Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z)) * (1 - Math.exp(-3 * dt)); b.play('Idle_Loop', { fade: 0.4 }); }
  b.pos.y = Math.max(H(b.pos.x, b.pos.z), WATER_Y - 0.25);
}

// ---------------------------------------------------------------- cinematics
const ease = (t) => t * t * (3 - 2 * t);
function runCine(dur, fn, done) { G.cineT = 0; document.body.classList.add('cine'); $('ctl').hidden = true; CAM.cine = (dt) => { G.cineT += dt; const t = clamp(G.cineT / dur, 0, 1); fn(t); if (t >= 1) endCine(done); }; G.cineDone = done; }
function endCine(done) { if (!CAM.cine) return; CAM.cine = null; document.body.classList.remove('cine'); $('ctl').hidden = !isTouch && !QS.has('touch'); CAM.pos.copy(camera.position); title('', '', false); if (done) done(); }
function skipCine() { if (CAM.cine && G.phase !== 'fall') endCine(G.cineDone); }
function introCine() {
  G.phase = 'intro'; ev('intro');
  const gp = GOL.pos.clone(), pp = P.pos.clone();
  const dir = new THREE.Vector3(pp.x - gp.x, 0, pp.z - gp.z).normalize(), side = new THREE.Vector3(-dir.z, 0, dir.x);
  const A = gp.clone().addScaledVector(dir, -7).addScaledVector(side, 4.2); A.y = gp.y + 4.6;
  const B = new THREE.Vector3(pp.x + 2.5, pp.y + 2.0, pp.z - 5.5);
  const LA = pp.clone().add(new THREE.Vector3(0, 1.2, 0));
  title('THE VALLEY OF ELAH', '1 SAMUEL 17 · REALISM TEST', true);
  runCine(QS.has('shotx') ? 14 : 8, (t) => {
    const k = ease(clamp((t - 0.35) / 0.65, 0, 1));
    camera.position.lerpVectors(A, B, k); camera.position.y += Math.sin(k * Math.PI) * 9;
    camera.position.addScaledVector(side, (1 - k) * t * 1.5);
    const look = LA.clone(); if (k < 1) look.lerp(gp.clone().addScaledVector(dir, 30).add(new THREE.Vector3(0, 1.0, 0)), 1 - k);
    camera.lookAt(look);
    if (bokeh) bokeh.uniforms.focus.value = k < 0.3 ? 9 : camera.position.distanceTo(look);
    if (t > 0.55) title('THE VALLEY OF ELAH', '1 SAMUEL 17 · REALISM TEST', false);
  }, () => { G.phase = 'walk'; CAM.yaw = Math.PI; CAM.pos.copy(camera.position); prompt('Go down to the brook', 4); ev('play'); });
}
function goliathCine() {
  G.phase = 'gintro'; ev('goliath-intro'); prompt('', 0);
  GOL.play('Idle_Talking_Loop');
  const gp = GOL.pos.clone(); const dir = new THREE.Vector3(P.pos.x - gp.x, 0, P.pos.z - gp.z).normalize();
  const side = new THREE.Vector3(-dir.z, 0, dir.x);
  verse('Am not I a Philistine, and ye servants to Saul? choose you a man for you, and let him come down to me', '1 Samuel 17:8', 7);
  title('GOLIATH OF GATH', 'SIX CUBITS AND A SPAN', true);
  runCine(QS.has('shotx') ? 12 : 6, (t) => {
    const k = ease(t);
    const p = gp.clone().addScaledVector(dir, 6.5 - k * 1.5).addScaledVector(side, 2.2 + k * 1.2); p.y = H(p.x, p.z) + 0.5 + k * 0.4;
    camera.position.copy(p);
    const look = gp.clone(); look.y += 2.3 + k * 0.4; camera.lookAt(look);
    if (bokeh) bokeh.uniforms.focus.value = p.distanceTo(look);
    if (t > 0.5) title('GOLIATH OF GATH', 'SIX CUBITS AND A SPAN', false);
  }, () => { G.phase = 'goliath'; GOL.cd = 1.5; prompt('He comes! Aim your SLING at the giant', 4); ev('goliath'); });
}
function giantFalls() {
  if (GOL.dead) return; GOL.dead = true; ev('giant-hit');
  G.phase = 'fall'; G.slow = 0.22; G.hitStop = 0.18; flash(0.4, 0.12); CAM.shake = 1.2; sfx('sfx_metal1', 1, 0.6);
  const FWD = !QS.has('oldfall');
  if (FWD) { // stunned by the stone, then he topples forward onto his face
    GOL.play('Hit_Head', { once: true, fade: 0.06, ts: 0.45 }); GOL.toppleT = -0.12; GOL.topple = 0;
    GOL.onTopple = () => { const f = new THREE.Vector3(Math.sin(GOL.yaw), 0, Math.cos(GOL.yaw)); puff(GOL.pos.clone().addScaledVector(f, 2.6 * GOL.o.scale), 3.8, 2.8); puff(GOL.pos.clone().addScaledVector(f, 1.3 * GOL.o.scale), 2.6, 2.2); CAM.shake = 1.5; sfx('sfx_hit2', 1, 0.5); };
  } else {
    GOL.play('Death01', { once: true, fade: 0.08, ts: 0.9 }); setTimeout(() => { puff(GOL.pos.clone().add(new THREE.Vector3(Math.sin(GOL.yaw + Math.PI) * 2.5, 0, Math.cos(GOL.yaw + Math.PI) * 2.5)), 3.5, 2.6); puff(GOL.pos, 2.5, 2.2); CAM.shake = 1.4; sfx('sfx_hit2', 1, 0.5); }, 1400);
  }
  const gp = GOL.pos.clone(); const dir = new THREE.Vector3(P.pos.x - gp.x, 0, P.pos.z - gp.z).normalize(); const side = new THREE.Vector3(-dir.z, 0, dir.x);
  runCine(FWD ? 5.0 : 4.2, (t) => {
    const k = ease(t);
    const p = FWD ? gp.clone().addScaledVector(side, 7.0 - k * 1.6).addScaledVector(dir, 1.2 + k * 1.4) : gp.clone().addScaledVector(side, 5.2 - k * 1.2).addScaledVector(dir, 2.2 + k * 2.2);
    p.y = Math.max(H(p.x, p.z), WATER_Y) + 0.8 + (1 - k) * 1.6;
    camera.position.copy(p); const look = gp.clone(); if (FWD) look.addScaledVector(dir, k * 2.2); look.y += FWD ? 2.0 - k * 1.6 : 1.8 - k * 1.2; camera.lookAt(look);
    if (bokeh) bokeh.uniforms.focus.value = p.distanceTo(look);
    if (t > 0.35) G.slow = damp(G.slow, 1, 2, 1 / 60);
  }, () => { G.slow = 1; G.phase = 'end'; verse('And he fell upon his face to the earth', '1 Samuel 17:49', 6); ev('end'); setTimeout(() => { $('end').hidden = false; }, 2200); });
}

// ---------------------------------------------------------------- bot (QA autoplay)
function botInput() {
  let target = null;
  if (G.phase === 'walk' && !G.gotStones) { const z = P.pos.z - 4; target = new THREE.Vector3(riverX(z), 0, z); }
  else if (G.phase === 'walk' || G.phase === 'fight') { const e = nearestEnemy(200, 0, 0); if (e) { target = e.pos; const d = e.pos.distanceTo(P.pos); if (d < 1.9) { IN.atk = Math.random() < 0.1; return { mx: 0, my: 0 }; } if (d < 14 && G.stones > 2 && Math.random() < 0.012) IN.sling = true; } }
  else if (G.phase === 'goliath') { const d = GOL.pos.distanceTo(P.pos); target = GOL.pos; if (d < 26) { if (!P.act && Math.random() < 0.05) IN.sling = true; return { mx: 0, my: 0 }; } }
  if (!target) return { mx: 0, my: 0 };
  const dx = target.x - P.pos.x, dz = target.z - P.pos.z, l = Math.hypot(dx, dz) || 1;
  const fwd = new THREE.Vector3(Math.sin(CAM.yaw), 0, Math.cos(CAM.yaw)), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const wx = dx / l, wz = dz / l; const sp = l > 6 ? 1 : 0.6;
  return { mx: (wx * right.x + wz * right.z) * sp, my: -(wx * fwd.x + wz * fwd.z) * sp };
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
const PERF = { frames: 0, acc: 0, fps: 0, hist: [], adaptT: 0, low: 0 };
let rafId = 0, disposed = false;
function frame() {
  if (QS.has('manual') || disposed) return;
  rafId = requestAnimationFrame(frame);
  const FF = +(QS.get('ff') || 0);
  for (let ffi = 0; ffi < Math.max(1, FF); ffi++) step(FF ? 1 / 30 : Math.min(clock.getDelta(), 0.05), ffi === Math.max(1, FF) - 1);
  render();
}
function step(rdt, last) {
  let dt = rdt * G.slow; T += rdt;
  if (G.hitStop > 0) { G.hitStop -= rdt; dt *= 0.04; }
  if (G.phase !== 'load') {
    if (['walk', 'fight', 'goliath', 'gintro', 'fall', 'end'].includes(G.phase)) {
      if (!CAM.cine || G.phase === 'fall') updatePlayer(G.phase === 'gintro' ? 0 : dt);
      for (const e of G.enemies) updateEnemy(e, dt);
      updateGoliath(dt); updateShots(dt);
      if (G.phase === 'fight' && G.allDownT && T - G.allDownT > 1.6) goliathCine();
    }
    updateBearer(dt);
    P.lookAt = G.phase === 'goliath' || G.phase === 'gintro' ? GOL.headPos(_v1) : (nearestEnemy(16, 0, 0) || {}).pos || null;
    for (const e of [...G.enemies, GOL, GOL.bearer]) e.lookAt = P.pos;
    for (const a of [P, ...G.enemies, GOL, GOL.bearer]) a.update(dt);
    for (const a of W.extras) { a.lookAt = null; if (a.pos.distanceToSquared(camera.position) < 4900) a.update(dt); }
    updatePuffs(dt);
    camUpdate(rdt, P);
    // sun + shadow box follow the player (snapped to texels to stop shimmer)
    const c = P.pos; const ts = 52 / Q.shadow; const sx = Math.round(c.x / ts) * ts, sz = Math.round(c.z / ts) * ts;
    sun.target.position.set(sx, c.y, sz); sun.position.set(sx, c.y, sz).addScaledVector(SUN_DIR, 90);
    W.grass.material.userData.uT.value = T; W.water.userData.tex.offset.set(T * 0.01, -T * 0.06);
    const dp = W.dust.geometry.attributes.position; for (let i = 0; i < Q.dust; i++) { let x = dp.getX(i) + 0.25 * rdt, y = dp.getY(i) + Math.sin(T * 0.7 + i) * 0.05 * rdt, z = dp.getZ(i) + 0.1 * rdt; dp.setXYZ(i, x, y, z); } dp.needsUpdate = true;
    W.dust.position.set(Math.floor(camera.position.x / 40) * 40, H(camera.position.x, camera.position.z), Math.floor(camera.position.z / 40) * 40);
    if (promptTimer > 0 && (promptTimer -= rdt) <= 0) $('prompt').classList.remove('on');
    if (verseTimer > 0 && (verseTimer -= rdt) <= 0) $('verse').classList.remove('on');
    if (last) $('hpf').style.width = clamp(P.hp, 0, 100) + '%';
  }
}
function render() {
  if (grade) { grade.uniforms.uTime.value = T % 10; }
  renderer.info.reset();
  if (composer) composer.render(); else renderer.render(scene, camera);
  // perf + adaptive quality
  const now = performance.now(); PERF.frames++; PERF.acc += (now - (PERF.last || now)) / 1000; PERF.last = now;
  if (PERF.acc >= 1) {
    PERF.fps = PERF.frames / PERF.acc; PERF.frames = 0; PERF.acc = 0; PERF.hist.push(+PERF.fps.toFixed(1)); if (PERF.hist.length > 120) PERF.hist.shift();
    const inf = renderer.info.render;
    if (!$('stats').hidden) $('stats').textContent = `${PERF.fps.toFixed(0)} fps · ${QNAME} · dpr ${renderer.getPixelRatio().toFixed(2)}\ncalls ${inf.calls} · tris ${(inf.triangles / 1000).toFixed(0)}k`;
    if (AUTO && G.phase !== 'load' && T > 3) {
      if (PERF.fps < 26) PERF.low++; else PERF.low = 0;
      if (PERF.low >= 2) { PERF.low = 0; const order = ['high', 'med', 'low']; const i = order.indexOf(QNAME); if (i < 2) { applyQuality(order[i + 1], false); ev('auto-quality ' + order[i + 1]); } }
    }
  }
}
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight, false); if (composer) composer.setSize(innerWidth, innerHeight); });

// ---------------------------------------------------------------- boot
function disposePreview() {
  if (disposed) return; disposed = true;
  cancelAnimationFrame(rafId);
  if (AU.music) { AU.music.pause(); AU.music.removeAttribute('src'); AU.music.load(); AU.music = null; }
  if (AU.ctx) { AU.ctx.close().catch(() => {}); AU.ctx = null; }
  if (composer) { composer.dispose(); composer = null; }
  const seenTex = new Set(), seenMat = new Set(), seenGeo = new Set();
  scene.traverse((o) => {
    if (o.geometry && !seenGeo.has(o.geometry.uuid)) { seenGeo.add(o.geometry.uuid); o.geometry.dispose(); }
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) {
      if (seenMat.has(m.uuid)) continue; seenMat.add(m.uuid);
      for (const v of Object.values(m)) if (v && v.isTexture && !seenTex.has(v.uuid)) { seenTex.add(v.uuid); v.dispose(); }
      if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u.value && u.value.isTexture && !seenTex.has(u.value.uuid)) { seenTex.add(u.value.uuid); u.value.dispose(); }
      m.dispose();
    }
    if (o.isLight && o.shadow && o.shadow.map) o.shadow.map.dispose();
  });
  if (scene.environment) scene.environment.dispose();
  renderer.dispose();
}
addEventListener('pagehide', disposePreview);

async function boot() {
  $('start-preview').hidden = true;
  const gateQ = $('gate-q'); if (gateQ) gateQ.hidden = true;
  setLoadStatus(`Loading ${QNAME.toUpperCase()} preview assets…`);
  const [hero, hdr, models] = await loads;
  const pm = new THREE.PMREMGenerator(renderer);
  if (hdr) {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = pm.fromEquirectangular(hdr).texture; hdr.dispose();
  } else {
    // Low/Medium: image-based light from a downscaled sky photo (PMREM cube
    // size follows the source, so cap it: 512 Low / 1024 Medium).
    const cap = QNAME === 'low' ? 512 : 1024;
    const cnv = document.createElement('canvas');
    cnv.width = cap; cnv.height = cap / 2;
    cnv.getContext('2d').drawImage(skyTex.image, 0, 0, cnv.width, cnv.height);
    const envTex = new THREE.CanvasTexture(cnv);
    envTex.mapping = THREE.EquirectangularReflectionMapping; envTex.colorSpace = THREE.SRGBColorSpace; envTex.needsUpdate = true;
    scene.environment = pm.fromEquirectangular(envTex).texture; envTex.dispose();
  }
  pm.dispose();
  W.sky = buildSky(); scene.add(W.sky); W.mtn = buildMountains(); scene.add(W.mtn);
  W.terrain = buildTerrain(); scene.add(W.terrain);
  W.water = buildWater(); scene.add(W.water);
  W.grass = buildGrass(Q.grass); W.grass.count = Math.min(W.grass.userData.max, Q.grass); scene.add(W.grass);
  W.dust = buildDust(); scene.add(W.dust);
  scatterWorld(models);
  prepHero(hero); prepLo(await LOBODY); ['Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop'].forEach(measureStride); if (QS.has('debug')) console.log('STRIDE', JSON.stringify(STRIDE)); spawnActors(); initPuffs();
  const atlas = bakeArmyAtlas(); W.armyN = buildArmy(atlas, -1); W.armyS = buildArmy(atlas, 1); scene.add(W.armyN, W.armyS);
  // a few real soldiers at the front of each battle line (full 3D, idle) so the armies hold up when the camera passes near
  W.extras = [];
  for (let i = 0; i < Q.army3d * 2; i++) {
    const north = i % 2 === 0, k = Math.floor(i / 2), z = north ? -108.5 + rnd() * 0.8 : 100.5 - rnd() * 0.8;
    const x = riverX(z) + (north ? 1 : -1) * (6 + k * 2.4 + rnd() * 0.6) * (k % 2 ? -1 : 1);
    const a = new Actor('extra', { ...LOOKS[north ? 'phil' : 'isr'], ...(HEROS.lo ? { body: 'lo' } : {}), idle: rnd() < 0.5 ? 'Sword_Idle' : 'Idle_Loop' });
    a.pos.set(x, H(x, z), z); a.yaw = north ? 0 : Math.PI; a.mixer.update(rnd() * 2); W.extras.push(a);
  }
  setupInput(); applyQuality(QNAME, false);
  camera.position.set(P.pos.x, P.pos.y + 3, P.pos.z + 5); camera.lookAt(P.pos); CAM.pos.copy(camera.position); CAM.look.copy(P.pos);
  if (QS.has('stats')) $('stats').hidden = false;
  try { renderer.compile(scene, camera); } catch (e) {}
  G.phase = 'ready';
  frame();
  const begin = () => { $('load').hidden = true; $('hud').hidden = false; $('ctl').hidden = !isTouch && !QS.has('touch'); audioInit(); if (QS.has('nointro')) { G.phase = 'walk'; CAM.yaw = Math.PI; } else introCine(); };
  setLoadStatus(`${QNAME.toUpperCase()} preview ready. Optional standalone scene — campaign progress is not affected.`);
  $('go').hidden = false; $('go').onclick = begin;
  $('again').onclick = () => { disposePreview(); location.reload(); };
  window.__rt = { camera, THREE, tick: (dt, n = 1, draw = true) => { for (let i = 0; i < n; i++) step(dt, i === n - 1); if (draw) render(); return G.phase; }, W, scene, G, PERF, get info() { const i = renderer.info; return { calls: i.render.calls, tris: i.render.triangles, geos: i.memory.geometries, texs: i.memory.textures, progs: i.programs.length, q: QNAME, dpr: renderer.getPixelRatio(), post: !!composer, shadow: Q.shadow, terrainN: Q.terrainN, grass: W.grass ? W.grass.count : 0 }; }, disposePreview, QP, begin, applyQuality, P: () => P, GOL: () => GOL, CAM, skipCine, setPhase: (p) => (G.phase = p), killAll: () => G.enemies.forEach((e) => { if (!e.dead) hurt(e, 9, 0); }), giantFalls, title, ready: true };
  if (QS.get('view') === 'army') { const z0 = -105, x0 = riverX(z0) + 6; CAM.cine = () => { camera.position.set(x0, H(x0, z0) + 2.5, z0); camera.lookAt(x0 - 5, H(x0, z0 - 40) + 4, z0 - 40); }; G.phase = 'inspect'; $('load').hidden = true; }
  else if (QS.get('inspect')) { const who = QS.get('inspect'); const a = who === 'goliath' ? GOL : who === 'phil' ? G.enemies[0] : P; const sc = a.o.scale || 1; const ang = +(QS.get('ang') || 0); a.yaw = ang;
    const v = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang)); const dist = +(QS.get('dist') || 2.6) * sc; const hy = +(QS.get('hy') || 1.15) * sc;
    CAM.cine = () => { camera.position.copy(a.pos).addScaledVector(v, dist); camera.position.y += hy; camera.lookAt(a.pos.x, a.pos.y + hy * 0.92, a.pos.z); if (bokeh) bokeh.uniforms.focus.value = dist; };
    if (QS.get('anim')) a.play(QS.get('anim')); G.phase = 'inspect'; $('load').hidden = true; }
  else if (QS.has('auto') || BOT) begin();
  ev('ready');
}
boot().catch((e) => { console.error(e); $('lprog').style.background = '#c33'; setLoadStatus('LOAD ERROR: ' + e.message + ' — check your connection, then reload or return to the full game.'); });

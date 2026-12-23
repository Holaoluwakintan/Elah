// Dev-only character quality gate: existing hero GLB vs procedural actor
// prototype, same lighting/camera, for honest close-up comparison.
// Procedural actors are mannequin prototypes — not premium human, never
// campaign-integrated without passing docs/CHARACTER-QUALITY-GATE.md.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { additiveLife, buildProceduralActor, applyPose, sampleClip } from './core/procedural-actor.js';

const dev = new URLSearchParams(location.search).get('dev') === '1';
window.__characterCompare = { locked: !dev, ready: false };
if (!dev) {
  document.getElementById('stats').textContent = 'Locked. Add ?dev=1 (dev-only prototype comparison).';
} else {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x241a10);
  const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.05, 100);
  scene.add(new THREE.HemisphereLight(0xfff2d8, 0x3a2812, 1.1));
  const key = new THREE.DirectionalLight(0xffe6b8, 2.4); key.position.set(3, 5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 1.0); rim.position.set(-4, 3, -3); scene.add(rim);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(6, 40), new THREE.MeshStandardMaterial({ color: 0x4a3820, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);

  const views = {
    full: { pos: [0, 1.5, 5.6], look: [0, 1.0, 0] },
    face: { pos: [0, 1.72, 2.7], look: [0, 1.58, 0] },
    hands: { pos: [0, 1.2, 3.1], look: [0, 1.05, 0] },
  };
  let view = 'full';
  const setView = (v) => { view = v; const { pos, look } = views[v]; camera.position.set(...pos); camera.lookAt(...look); };
  for (const v of Object.keys(views)) document.getElementById(`view-${v}`).onclick = () => setView(v);
  setView('full');

  const stats = { hero: null, procedural: null };
  const count = (root) => { let tris = 0, meshes = 0; root.traverse((o) => { if (o.isMesh) { meshes++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); return { meshes, tris: Math.round(tris) }; };

  const proc = buildProceduralActor(THREE, 'hero');
  proc.root.position.x = 1.05;
  scene.add(proc.root);
  stats.procedural = count(proc.root);

  let mixer = null;
  new GLTFLoader().load('assets/hero2.glb', (gltf) => {
    const hero = gltf.scene;
    hero.position.x = -1.05;
    scene.add(hero);
    stats.hero = { ...count(hero), animations: gltf.animations.length };
    const idle = gltf.animations.find((a) => /^idle/i.test(a.name)); // bind pose if no true idle (crouch clips misrepresent proportions)
    if (idle) { mixer = new THREE.AnimationMixer(hero); mixer.clipAction(idle).play(); }
    document.getElementById('stats').textContent =
      `hero GLB: ${stats.hero.meshes} meshes, ${stats.hero.tris} tris, ${stats.hero.animations} clips · procedural prototype: ${stats.procedural.meshes} meshes, ${stats.procedural.tris} tris`;
    window.__characterCompare = { locked: false, ready: true, stats, setView, view: () => view };
  }, undefined, (e) => { document.getElementById('stats').textContent = `hero load failed: ${e.message}`; });

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta(), t = clock.elapsedTime;
    if (mixer) mixer.update(dt);
    applyPose(proc, additiveLife(sampleClip('idle', t), t, 1, false));
    renderer.render(scene, camera);
  });
}

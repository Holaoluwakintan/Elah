import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ANIMATION_CLIPS, additiveLife, applyPose, buildProceduralActor, sampleClip } from './core/procedural-actor.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2a2118);
scene.fog = new THREE.Fog(0x2a2118, 9, 24);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 1.65, 6.4);
camera.lookAt(0, 1.05, 0);
scene.add(new THREE.HemisphereLight(0xffe0b0, 0x403020, 2.2));
const sun = new THREE.DirectionalLight(0xffd9a0, 3.2);
sun.position.set(3, 6, 4); sun.castShadow = true; scene.add(sun);
const ground = new THREE.Mesh(new THREE.CircleGeometry(5, 48), new THREE.MeshStandardMaterial({ color: 0x6a5638, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const hero = buildProceduralActor(THREE, 'hero');
hero.root.position.set(-1.15, 0, 0); hero.root.rotation.y = 0.35; scene.add(hero.root);
const enemy = buildProceduralActor(THREE, 'enemy');
enemy.root.position.set(1.15, 0, 0); enemy.root.rotation.y = -0.35; scene.add(enemy.root);
const champion = buildProceduralActor(THREE, 'champion');
champion.root.position.set(0, 0, -1.7); champion.root.scale.setScalar(0.82); scene.add(champion.root);

const select = document.getElementById('clip');
for (const name of Object.keys(ANIMATION_CLIPS)) select.add(new Option(name, name));
select.value = new URLSearchParams(location.search).get('clip') || 'attack';
let paused = false;
document.getElementById('pause').onclick = e => { paused = !paused; e.target.textContent = paused ? 'Play' : 'Pause'; };
document.getElementById('stats').textContent = `Hero ${hero.stats.meshes} meshes/${hero.stats.triangles} tris · Enemy ${enemy.stats.meshes}/${enemy.stats.triangles} · Champion ${champion.stats.meshes}/${champion.stats.triangles}`;

// Prove the generated GLBs parse in the real loader too (dev evidence only).
window.__procedural = { ready: false, hero: hero.stats, enemy: enemy.stats, champion: champion.stats, glb: {} };
const loader = new GLTFLoader();
await Promise.all(['hero', 'enemy'].map(id => loader.loadAsync(`assets/procedural/${id}-prototype.glb`).then(gltf => {
  window.__procedural.glb[id] = { animations: gltf.animations.map(a => a.name), nodes: gltf.scene.children.length };
})));
window.__procedural.ready = true;

const start = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (paused) return;
  const t = (now - start) / 1000;
  const clip = select.value;
  applyPose(hero, additiveLife(sampleClip(clip, t), t, 0.7));
  applyPose(enemy, additiveLife(sampleClip(clip === 'attack' ? 'parry' : clip, t + 0.18), t, 0.5));
  applyPose(champion, additiveLife(sampleClip('idle', t), t, 0.45));
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

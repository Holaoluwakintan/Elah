// Original procedural hero/enemy actor pipeline prototype.
//
// No external model, texture, mocap, or licence is involved: proportions,
// palette, costume parts and animation poses are authored in code. This is
// a pipeline prototype, not a claim of photoreal/COD fidelity. The builder
// receives THREE by injection so the pose/spec library stays unit-testable
// without importing the renderer into the game shell.

export const ACTOR_PRESETS = Object.freeze({
  hero: Object.freeze({
    id: 'hero', height: 1.78, build: 1.0, skin: 0x9a6844, hair: 0x1c130c,
    tunic: 0x7a5a34, trim: 0xd8a84a, armour: 0x8a6a3a, beard: 0.55,
    weapon: 'sword', shield: true, crest: 'headband',
  }),
  enemy: Object.freeze({
    id: 'enemy', height: 1.86, build: 1.12, skin: 0x8a5a3c, hair: 0x120d09,
    tunic: 0x4a3a4a, trim: 0xb84a3a, armour: 0x6a5a4a, beard: 0.8,
    weapon: 'spear', shield: true, crest: 'feathered',
  }),
  champion: Object.freeze({
    id: 'champion', height: 2.25, build: 1.35, skin: 0x7a4e34, hair: 0x0e0a07,
    tunic: 0x3a2e3e, trim: 0xd84a3a, armour: 0x9a7a44, beard: 1.0,
    weapon: 'sword', shield: true, crest: 'horned',
  }),
  witness: Object.freeze({
    id: 'witness', height: 1.74, build: 0.92, skin: 0xa06a46, hair: 0x24160e,
    tunic: 0xe8dcc0, trim: 0x9a7a44, armour: 0xe8dcc0, beard: 0.45,
    weapon: 'none', shield: false, crest: 'none',
  }),
});

export const JOINTS = Object.freeze([
  'root', 'pelvis', 'torso', 'head',
  'upperArmL', 'forearmL', 'handL', 'upperArmR', 'forearmR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR',
]);

const P = (root, pelvis, torso, head, uaL, faL, uaR, faR, thL, shL, thR, shR) => ({
  root, pelvis, torso, head,
  upperArmL: uaL, forearmL: faL, handL: [0, 0, 0],
  upperArmR: uaR, forearmR: faR, handR: [0, 0, 0],
  thighL: thL, shinL: shL, footL: [0, 0, 0],
  thighR: thR, shinR: shR, footR: [0, 0, 0],
});

// Each clip is a small keyframe library. Values are Euler radians in
// [x,y,z] order; sampleClip interpolates and loops or clamps.
export const ANIMATION_CLIPS = Object.freeze({
  idle: { duration: 2.4, loop: true, keys: [
    [0, P([0,0,0],[0,0,0],[0.03,0,0],[0,0,0],[0.08,0,0.10],[-0.18,0,0],[0.08,0,-0.10],[-0.18,0,0],[0.03,0,0.03],[0.05,0,0],[-0.03,0,-0.03],[0.05,0,0])],
    [0.5, P([0,0.012,0],[0,0.02,0],[0.055,0.02,0],[0.02,0.06,0],[0.12,0,0.13],[-0.24,0,0],[0.04,0,-0.13],[-0.14,0,0],[0.03,0,0.03],[0.05,0,0],[-0.03,0,-0.03],[0.05,0,0])],
    [1, P([0,0,0],[0,0,0],[0.03,0,0],[0,0,0],[0.08,0,0.10],[-0.18,0,0],[0.08,0,-0.10],[-0.18,0,0],[0.03,0,0.03],[0.05,0,0],[-0.03,0,-0.03],[0.05,0,0])],
  ]},
  walk: { duration: 0.9, loop: true, keys: [
    [0, P([0,0,0],[0,0.12,0],[0.08,-0.08,0],[0,0.04,0],[-0.45,0,0.08],[-0.25,0,0],[0.45,0,-0.08],[-0.35,0,0],[0.55,0,0.02],[0.15,0,0],[-0.55,0,-0.02],[0.75,0,0])],
    [0.5, P([0,0.035,0],[0,-0.12,0],[0.08,0.08,0],[0,-0.04,0],[0.45,0,0.08],[-0.35,0,0],[-0.45,0,-0.08],[-0.25,0,0],[-0.55,0,0.02],[0.75,0,0],[0.55,0,-0.02],[0.15,0,0])],
    [1, P([0,0,0],[0,0.12,0],[0.08,-0.08,0],[0,0.04,0],[-0.45,0,0.08],[-0.25,0,0],[0.45,0,-0.08],[-0.35,0,0],[0.55,0,0.02],[0.15,0,0],[-0.55,0,-0.02],[0.75,0,0])],
  ]},
  run: { duration: 0.62, loop: true, keys: [
    [0, P([0,0,0],[0,0.18,0.04],[0.22,-0.12,0],[ -0.05,0.05,0],[-0.85,0,0.12],[-1.05,0,0],[0.75,0,-0.12],[-0.75,0,0],[0.95,0,0.03],[0.25,0,0],[-0.85,0,-0.03],[1.25,0,0])],
    [0.5, P([0,0.07,0],[0,-0.18,-0.04],[0.22,0.12,0],[-0.05,-0.05,0],[0.75,0,0.12],[-0.75,0,0],[-0.85,0,-0.12],[-1.05,0,0],[-0.85,0,0.03],[1.25,0,0],[0.95,0,-0.03],[0.25,0,0])],
    [1, P([0,0,0],[0,0.18,0.04],[0.22,-0.12,0],[-0.05,0.05,0],[-0.85,0,0.12],[-1.05,0,0],[0.75,0,-0.12],[-0.75,0,0],[0.95,0,0.03],[0.25,0,0],[-0.85,0,-0.03],[1.25,0,0])],
  ]},
  attack: { duration: 0.58, loop: false, keys: [
    [0, P([0,0,0],[0,-0.25,0],[0.05,-0.35,0],[0,0.18,0],[0.25,0,0.35],[-0.45,0,0],[-2.15,0,-0.55],[-0.65,0,0],[0.25,0,0.05],[0.18,0,0],[-0.35,0,-0.05],[0.35,0,0])],
    [0.45, P([0,0,-0.08],[0,0.28,0],[0.28,0.42,0],[0,-0.18,0],[-0.55,0,0.25],[-0.35,0,0],[0.85,0,-0.18],[-0.12,0,0],[0.55,0,0.05],[0.25,0,0],[-0.45,0,-0.05],[0.45,0,0])],
    [1, P([0,0,0],[0,0,0],[0.08,0,0],[0,0,0],[0.08,0,0.10],[-0.18,0,0],[0.08,0,-0.10],[-0.18,0,0],[0.03,0,0.03],[0.05,0,0],[-0.03,0,-0.03],[0.05,0,0])],
  ]},
  parry: { duration: 0.45, loop: false, keys: [
    [0, P([0,0,0],[0,0.15,0],[0.12,0.28,0],[0,-0.12,0],[-0.95,0,0.65],[-0.75,0,0],[0.35,0,-0.25],[-0.55,0,0],[0.35,0,0.08],[0.35,0,0],[-0.30,0,-0.08],[0.35,0,0])],
    [1, P([0,0,0],[0,0,0],[0.05,0,0],[0,0,0],[0.08,0,0.10],[-0.18,0,0],[0.08,0,-0.10],[-0.18,0,0],[0.03,0,0.03],[0.05,0,0],[-0.03,0,-0.03],[0.05,0,0])],
  ]},
  dodge: { duration: 0.55, loop: false, keys: [
    [0, P([0,-0.12,0],[0.45,0,0.25],[0.65,0.2,0.2],[-0.2,0,0],[-0.7,0,0.7],[-0.9,0,0],[0.7,0,-0.7],[-0.9,0,0],[0.9,0,0.15],[1.15,0,0],[-0.4,0,-0.15],[0.9,0,0])],
    [1, P([0,0,0],[0,0,0],[0.05,0,0],[0,0,0],[0.08,0,0.10],[-0.18,0,0],[0.08,0,-0.10],[-0.18,0,0],[0.03,0,0.03],[0.05,0,0],[-0.03,0,-0.03],[0.05,0,0])],
  ]},
  hit: { duration: 0.42, loop: false, keys: [
    [0, P([0,0,0.05],[-0.12,0.18,0],[-0.28,0.28,0.12],[-0.35,0.18,0],[-0.55,0,0.75],[-0.35,0,0],[0.55,0,-0.65],[-0.35,0,0],[0.18,0,0.06],[0.28,0,0],[-0.22,0,-0.06],[0.28,0,0])],
    [1, P([0,0,0],[0,0,0],[0.05,0,0],[0,0,0],[0.08,0,0.10],[-0.18,0,0],[0.08,0,-0.10],[-0.18,0,0],[0.03,0,0.03],[0.05,0,0],[-0.03,0,-0.03],[0.05,0,0])],
  ]},
  death: { duration: 1.15, loop: false, keys: [
    [0, P([0,0,0],[0,0,0],[0.05,0,0],[0,0,0],[0.08,0,0.10],[-0.18,0,0],[0.08,0,-0.10],[-0.18,0,0],[0.03,0,0.03],[0.05,0,0],[-0.03,0,-0.03],[0.05,0,0])],
    [1, P([0,-0.72,0.25],[-1.25,0.25,0.35],[-0.45,0.35,0.25],[-0.55,0.3,0],[-1.25,0,1.15],[-0.35,0,0],[0.85,0,-1.05],[-0.25,0,0],[0.55,0,0.22],[0.75,0,0],[-0.25,0,-0.22],[0.55,0,0])],
  ]},
  victory: { duration: 1.5, loop: false, keys: [
    [0, P([0,0,0],[0,0,0],[0.05,0,0],[0,0,0],[0.08,0,0.10],[-0.18,0,0],[0.08,0,-0.10],[-0.18,0,0],[0.03,0,0.03],[0.05,0,0],[-0.03,0,-0.03],[0.05,0,0])],
    [0.55, P([0,0.06,0],[0,0,0],[-0.08,0,0],[-0.18,0,0],[-0.35,0,0.85],[-0.25,0,0],[-2.85,0,-0.25],[-0.08,0,0],[0.18,0,0.08],[0.12,0,0],[-0.18,0,-0.08],[0.12,0,0])],
    [1, P([0,0,0],[0,0,0],[-0.04,0,0],[-0.10,0,0],[-0.15,0,0.45],[-0.20,0,0],[-2.55,0,-0.18],[-0.08,0,0],[0.10,0,0.05],[0.08,0,0],[-0.10,0,-0.05],[0.08,0,0])],
  ]},
  sling: { duration: 0.75, loop: false, keys: [
    [0, P([0,0,0],[0,-0.3,0],[0.08,-0.42,0],[0,0.22,0],[0.45,0,0.55],[-0.25,0,0],[-2.45,0,-0.35],[-0.25,0,0],[0.30,0,0.06],[0.20,0,0],[-0.38,0,-0.06],[0.38,0,0])],
    [0.55, P([0,0,-0.05],[0,0.32,0],[0.22,0.48,0],[0,-0.22,0],[-0.65,0,0.35],[-0.35,0,0],[0.65,0,-0.25],[-0.08,0,0],[0.58,0,0.06],[0.28,0,0],[-0.48,0,-0.06],[0.48,0,0])],
    [1, P([0,0,0],[0,0,0],[0.05,0,0],[0,0,0],[0.08,0,0.10],[-0.18,0,0],[0.08,0,-0.10],[-0.18,0,0],[0.03,0,0.03],[0.05,0,0],[-0.03,0,-0.03],[0.05,0,0])],
  ]},
  prayer: { duration: 2.8, loop: true, keys: [
    [0, P([0,-0.18,0],[0.28,0,0],[0.38,0,0],[0.32,0,0],[-0.72,0,0.22],[-1.25,0,0],[-0.72,0,-0.22],[-1.25,0,0],[1.15,0,0.08],[1.55,0,0],[1.15,0,-0.08],[1.55,0,0])],
    [0.5, P([0,-0.16,0],[0.25,0,0],[0.34,0,0],[0.28,0,0],[-0.78,0,0.18],[-1.32,0,0],[-0.78,0,-0.18],[-1.32,0,0],[1.15,0,0.08],[1.55,0,0],[1.15,0,-0.08],[1.55,0,0])],
    [1, P([0,-0.18,0],[0.28,0,0],[0.38,0,0],[0.32,0,0],[-0.72,0,0.22],[-1.25,0,0],[-0.72,0,-0.22],[-1.25,0,0],[1.15,0,0.08],[1.55,0,0],[1.15,0,-0.08],[1.55,0,0])],
  ]},
  stagger: { duration: 0.7, loop: false, keys: [
    [0, P([0,-0.04,0.10],[-0.18,-0.25,0.18],[-0.32,-0.35,0.22],[-0.42,-0.25,0.15],[-0.85,0,0.95],[-0.45,0,0],[0.75,0,-0.85],[-0.45,0,0],[0.32,0,0.14],[0.48,0,0],[-0.42,0,-0.14],[0.58,0,0])],
    [1, P([0,0,0],[0,0,0],[0.08,0,0],[0,0,0],[0.12,0,0.14],[-0.22,0,0],[0.12,0,-0.14],[-0.22,0,0],[0.08,0,0.05],[0.10,0,0],[-0.08,0,-0.05],[0.10,0,0])],
  ]},
});

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
export function sampleClip(name, seconds = 0) {
  const clip = ANIMATION_CLIPS[name] || ANIMATION_CLIPS.idle;
  let phase = clip.duration > 0 ? seconds / clip.duration : 0;
  phase = clip.loop ? ((phase % 1) + 1) % 1 : Math.min(1, Math.max(0, phase));
  let a = clip.keys[0], b = clip.keys[clip.keys.length - 1];
  for (let i = 0; i < clip.keys.length - 1; i++) {
    if (phase >= clip.keys[i][0] && phase <= clip.keys[i + 1][0]) { a = clip.keys[i]; b = clip.keys[i + 1]; break; }
  }
  const span = Math.max(1e-6, b[0] - a[0]);
  const t = smooth(Math.min(1, Math.max(0, (phase - a[0]) / span)));
  const pose = {};
  for (const joint of JOINTS) {
    const av = a[1][joint] || [0, 0, 0], bv = b[1][joint] || [0, 0, 0];
    pose[joint] = [lerp(av[0], bv[0], t), lerp(av[1], bv[1], t), lerp(av[2], bv[2], t)];
  }
  return pose;
}
export function blendPoses(a, b, t = 0.5) {
  const k = Math.min(1, Math.max(0, t));
  const out = {};
  for (const joint of JOINTS) {
    const av = a[joint] || [0, 0, 0], bv = b[joint] || [0, 0, 0];
    out[joint] = [lerp(av[0], bv[0], k), lerp(av[1], bv[1], k), lerp(av[2], bv[2], k)];
  }
  return out;
}
export function additiveLife(pose, seconds = 0, amount = 1, reducedMotion = false) {
  if (reducedMotion || amount <= 0) return pose;
  const out = {};
  for (const joint of JOINTS) out[joint] = [...(pose[joint] || [0, 0, 0])];
  const breath = Math.sin(seconds * 1.55) * 0.018 * amount;
  out.torso[0] += breath;
  out.head[1] += Math.sin(seconds * 0.47) * 0.045 * amount;
  out.head[0] += Math.sin(seconds * 0.83) * 0.018 * amount;
  out.root[1] += Math.abs(Math.sin(seconds * 1.55)) * 0.006 * amount;
  return out;
}

export function actorSpec(presetId = 'hero', overrides = {}) {
  const base = ACTOR_PRESETS[presetId] || ACTOR_PRESETS.hero;
  return { ...base, ...overrides, id: presetId };
}

// Build a stylised parametric actor from original primitives. THREE is
// injected; returned joints can be posed with applyPose().
export function buildProceduralActor(THREE, presetId = 'hero', overrides = {}) {
  const spec = actorSpec(presetId, overrides);
  const detail = ['high','medium','low'].includes(overrides.detail) ? overrides.detail : 'high';
  const seg = detail === 'high' ? 1 : detail === 'medium' ? 0.62 : 0.38;
  const S = n => Math.max(5, Math.round(n * seg));
  const SphereGeometry = class extends THREE.SphereGeometry { constructor(r,w=12,h=8,...a){ super(r,S(w),S(h),...a); } };
  const CylinderGeometry = class extends THREE.CylinderGeometry { constructor(a,b,h,r=10,...rest){ super(a,b,h,S(r),...rest); } };
  const ConeGeometry = class extends THREE.ConeGeometry { constructor(r,h,s=10,...a){ super(r,h,S(s),...a); } };
  const TorusGeometry = class extends THREE.TorusGeometry { constructor(r,t,rs=8,ts=16,...a){ super(r,t,S(rs),S(ts),...a); } };
  const s = spec.height / 1.78, b = spec.build;
  const mat = (color, roughness = 0.82, metalness = 0.02) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const skin = mat(spec.skin, 0.68), hair = mat(spec.hair, 0.92),
    tunic = mat(spec.tunic, 0.94), trim = mat(spec.trim, 0.72, 0.18),
    armour = mat(spec.armour, 0.48, 0.55), dark = mat(0x241a12, 0.9);
  const root = new THREE.Group(); root.name = `procedural-${spec.id}`;
  const joints = {};
  const joint = (name, parent, x, y, z) => {
    const g = new THREE.Group(); g.name = name; g.position.set(x, y, z);
    parent.add(g); joints[name] = g; return g;
  };
  const mesh = (parent, geo, material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  joints.root = root;
  const pelvis = joint('pelvis', root, 0, 0.96 * s, 0);
  mesh(pelvis, new SphereGeometry(0.19 * s, 18, 12), tunic, 0, 0, 0, 1.05 * b, 0.72, 0.78);
  mesh(pelvis, new CylinderGeometry(0.20 * s * b, 0.27 * s * b, 0.34 * s, 18, 1, true), tunic, 0, -0.17 * s, 0);
  mesh(pelvis, new TorusGeometry(0.20 * s * b, 0.025 * s, 8, 24), trim, 0, 0.08 * s, 0).rotation.x = Math.PI / 2;
  const torso = joint('torso', pelvis, 0, 0.10 * s, 0);
  mesh(torso, new SphereGeometry(0.24 * s, 20, 14), armour, 0, 0.25 * s, 0, 1.08 * b, 1.18, 0.72);
  mesh(torso, new CylinderGeometry(0.13 * s * b, 0.19 * s * b, 0.24 * s, 16), tunic, 0, 0.02 * s, 0);
  for (let i = detail === 'low' ? 99 : -2; i <= 2; i++) mesh(torso, new THREE.BoxGeometry(0.055 * s, 0.20 * s, 0.018 * s), trim, i * 0.075 * s * b, 0.28 * s, 0.165 * s);
  const head = joint('head', torso, 0, 0.56 * s, 0);
  mesh(head, new SphereGeometry(0.145 * s, 24, 18), skin, 0, 0.10 * s, 0, 0.88, 1.08, 0.94);
  mesh(head, new SphereGeometry(0.148 * s, 20, 12), hair, 0, 0.16 * s, -0.018 * s, 0.92, 0.78, 0.96);
  mesh(head, new ConeGeometry(0.085 * s, 0.24 * s * spec.beard, 14), hair, 0, -0.035 * s, 0.085 * s).rotation.x = Math.PI;
  mesh(head, new SphereGeometry(0.018 * s, 10, 8), dark, -0.052 * s, 0.115 * s, 0.128 * s);
  mesh(head, new SphereGeometry(0.018 * s, 10, 8), dark, 0.052 * s, 0.115 * s, 0.128 * s);
  mesh(head, new ConeGeometry(0.026 * s, 0.075 * s, 10), skin, 0, 0.075 * s, 0.145 * s).rotation.x = Math.PI / 2;
  if (spec.crest === 'headband') mesh(head, new TorusGeometry(0.145 * s, 0.022 * s, 8, 24), trim, 0, 0.17 * s, 0).rotation.x = Math.PI / 2;
  if (spec.crest === 'feathered' || spec.crest === 'horned') {
    for (let i = -3; i <= 3; i++) {
      const f = mesh(head, new ConeGeometry(0.028 * s, 0.30 * s, 8), i % 2 ? trim : armour, i * 0.045 * s, 0.34 * s, -0.02 * s);
      f.rotation.z = -i * 0.16;
    }
  }
  const limb = (side) => {
    const sign = side === 'L' ? -1 : 1;
    const upper = joint(`upperArm${side}`, torso, sign * 0.27 * s * b, 0.43 * s, 0);
    mesh(upper, new SphereGeometry(0.105 * s, 16, 12), armour, 0, 0.01 * s, 0, 1, 0.82, 1);
    mesh(upper, new CylinderGeometry(0.062 * s * b, 0.052 * s * b, 0.30 * s, 14), skin, 0, -0.16 * s, 0);
    const fore = joint(`forearm${side}`, upper, 0, -0.31 * s, 0);
    mesh(fore, new CylinderGeometry(0.052 * s * b, 0.043 * s * b, 0.28 * s, 14), skin, 0, -0.14 * s, 0);
    mesh(fore, new CylinderGeometry(0.062 * s, 0.058 * s, 0.10 * s, 14), armour, 0, -0.20 * s, 0);
    const hand = joint(`hand${side}`, fore, 0, -0.30 * s, 0);
    mesh(hand, new SphereGeometry(0.055 * s, 14, 10), skin, 0, -0.025 * s, 0, 0.82, 1.15, 0.9);
    const thigh = joint(`thigh${side}`, pelvis, sign * 0.11 * s * b, -0.05 * s, 0);
    mesh(thigh, new CylinderGeometry(0.085 * s * b, 0.066 * s * b, 0.42 * s, 16), skin, 0, -0.21 * s, 0);
    const shin = joint(`shin${side}`, thigh, 0, -0.43 * s, 0);
    mesh(shin, new CylinderGeometry(0.064 * s * b, 0.047 * s * b, 0.40 * s, 16), skin, 0, -0.20 * s, 0);
    mesh(shin, new CylinderGeometry(0.072 * s, 0.062 * s, 0.18 * s, 14), armour, 0, -0.16 * s, 0.012 * s);
    const foot = joint(`foot${side}`, shin, 0, -0.41 * s, 0);
    mesh(foot, new THREE.BoxGeometry(0.095 * s, 0.045 * s, 0.24 * s), dark, 0, -0.025 * s, 0.055 * s);
  };
  limb('L'); limb('R');
  if (spec.shield) {
    const shield = mesh(joints.forearmL, new CylinderGeometry(0.30 * s, 0.30 * s, 0.035 * s, 28), armour, -0.10 * s, -0.18 * s, 0.08 * s);
    shield.rotation.z = Math.PI / 2;
    mesh(joints.forearmL, new SphereGeometry(0.075 * s, 16, 12), trim, -0.13 * s, -0.18 * s, 0.08 * s);
  }
  if (spec.weapon === 'sword') {
    mesh(joints.handR, new CylinderGeometry(0.018 * s, 0.022 * s, 0.18 * s, 10), dark, 0, -0.08 * s, 0);
    mesh(joints.handR, new THREE.BoxGeometry(0.16 * s, 0.025 * s, 0.035 * s), trim, 0, -0.17 * s, 0);
    mesh(joints.handR, new THREE.BoxGeometry(0.045 * s, 0.72 * s, 0.012 * s), armour, 0, -0.55 * s, 0);
  } else if (spec.weapon === 'spear') {
    mesh(joints.handR, new CylinderGeometry(0.018 * s, 0.022 * s, 1.65 * s, 10), dark, 0, -0.45 * s, 0);
    mesh(joints.handR, new ConeGeometry(0.045 * s, 0.24 * s, 12), armour, 0, -1.38 * s, 0).rotation.x = Math.PI;
  }
  let triangles = 0, meshes = 0;
  root.traverse(o => {
    if (!o.isMesh) return;
    meshes++;
    const g = o.geometry;
    triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return { root, joints, spec, detail, stats: { meshes, triangles: Math.round(triangles), detail } };
}

export function applyPose(actor, pose) {
  for (const joint of JOINTS) {
    const node = actor.joints[joint];
    if (!node) continue;
    const v = pose[joint] || [0, 0, 0];
    if (joint === 'root') node.position.y = v[1];
    else node.rotation.set(v[0], v[1], v[2]);
  }
}


export const ACTOR_LOD_DISTANCES = Object.freeze({ high: 0, medium: 9, low: 18 });
export function buildProceduralActorLOD(THREE, presetId = 'hero', overrides = {}) {
  const lod = new THREE.LOD();
  lod.name = `procedural-lod-${presetId}`;
  const levels = {};
  for (const detail of ['high', 'medium', 'low']) {
    const actor = buildProceduralActor(THREE, presetId, { ...overrides, detail });
    levels[detail] = actor;
    lod.addLevel(actor.root, ACTOR_LOD_DISTANCES[detail]);
  }
  return {
    root: lod, lod, levels,
    joints: levels.high.joints,
    stats: Object.fromEntries(Object.entries(levels).map(([k, v]) => [k, v.stats])),
    setDetail(detail) {
      const actor = levels[detail] || levels.high;
      lod.levels.forEach(level => { level.object.visible = level.object === actor.root; });
      lod.autoUpdate = false;
      return actor.stats;
    },
    setAuto() { lod.autoUpdate = true; lod.levels.forEach(level => { level.object.visible = true; }); },
  };
}
export function poseActorLOD(actorLOD, pose) {
  for (const actor of Object.values(actorLOD.levels)) applyPose(actor, pose);
}

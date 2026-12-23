// Lazy-loaded procedural biome kits for chapters 13-36 (original Three.js
// geometry only, instanced, low-quality scaled). Dynamic-imported so the
// first-fight shell does not pay for late-chapter environments.
import { biomeFor, rng } from './growth2.js';

// ---- procedural biome kit builder (instanced, low-quality scaled)
export function buildBiomeKit(THREE, ch, opts = {}) {
  const b = biomeFor(ch.run); if (!b) return null;
  const low = !!opts.lowq, hgt = opts.hgt || (() => 0), colliders = opts.colliders || null;
  const r = rng(ch.run * 104729);
  const g = new THREE.Group(); g.name = 'biome-' + b.family;
  const animated = { water: [], flames: [], spin: [], bob: [], pts: null, hazard: b.hazard, family: b.family };
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.rough ?? 0.92, metalness: o.metal ?? 0.02, flatShading: true, transparent: !!o.alpha, opacity: o.alpha ?? 1, emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 0, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
  const M = { ground: mat(b.ground), accent: mat(b.accent, { rough: 0.6 }), deep: mat(b.deep), stone: mat(0x9a8f7c), wood: mat(0x6b4a2a), cloth: mat(b.accent, { rough: 1, double: true }), water: mat(b.accent, { rough: 0.25, alpha: 0.72, emissive: b.accent, ei: 0.12, double: true }), glow: mat(b.accent, { emissive: b.accent, ei: 1.6, rough: 0.4 }), gold: mat(0xd8b050, { metal: 0.85, rough: 0.35 }), bone: mat(0xe8e0cc), crystal: mat(b.accent, { alpha: 0.66, emissive: b.accent, ei: 0.7, rough: 0.2 }) };
  const add = (mesh, x, z, y = 0, collide = 0) => { mesh.position.set(x, hgt(x, z) + y, z); mesh.castShadow = !low; mesh.receiveShadow = true; g.add(mesh); if (collide && colliders) colliders.push({ x, z, r: collide }); return mesh; };
  const inst = (geo, material, list, collide = 0) => {
    const im = new THREE.InstancedMesh(geo, material, list.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    list.forEach((p, i) => { e.set(p.rx || 0, p.ry || 0, p.rz || 0); q.setFromEuler(e); m4.compose(new THREE.Vector3(p.x, hgt(p.x, p.z) + (p.y || 0), p.z), q, new THREE.Vector3(p.sx || p.s || 1, p.sy || p.s || 1, p.sz || p.s || 1)); im.setMatrixAt(i, m4); if (collide && colliders && Math.abs(p.x) > 9) colliders.push({ x: p.x, z: p.z, r: collide }); });
    im.instanceMatrix.needsUpdate = true; im.castShadow = !low; im.receiveShadow = true; g.add(im); return im;
  };
  const ring = (n, rad, zc, jitter = 3) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 1.7 - Math.PI * 0.85; return { x: Math.sin(a) * rad + (r() - 0.5) * jitter, z: zc - Math.cos(a) * rad * 0.55 + (r() - 0.5) * jitter, ry: r() * 6.28, s: 0.8 + r() * 0.7 }; });
  const sides = (n, x0, z0, dz) => Array.from({ length: n }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (x0 + r() * 4), z: z0 - Math.floor(i / 2) * dz, ry: r() * 6.28, s: 0.85 + r() * 0.6 }));
  const N = low ? 0.55 : 1, cnt = n => Math.max(3, Math.round(n * N));

  // shared ground dressing: tinted disc + boundary stones so arena reads as this place
  const disc = new THREE.Mesh(new THREE.CircleGeometry(24, low ? 28 : 44).rotateX(-Math.PI / 2), mat(b.ground, { alpha: 0.5 }));
  add(disc, 0, -6, 0.03);
  inst(new THREE.DodecahedronGeometry(0.55, 0), M.deep, ring(cnt(26), 23, -4), 0.5);

  const P = {
    reeds: () => inst(new THREE.ConeGeometry(0.16, 2.6, 5), mat(0x3a8a4a), sides(cnt(44), 12, 12, 1.5)),
    bricks: () => inst(new THREE.BoxGeometry(1.5, 0.55, 0.9), mat(0xb46a3a), sides(cnt(26), 13, 10, 2.2).map(p => ({ ...p, y: 0.3, sy: 1 + r() * 2.4 })), 0.8),
    kilns: () => inst(new THREE.CylinderGeometry(1.1, 1.5, 2.4, 8), mat(0x8a4a2a, { emissive: 0xff5a18, ei: 0.35 }), sides(cnt(8), 16, 4, 6), 1.3),
    palm: () => { inst(new THREE.CylinderGeometry(0.16, 0.26, 5.4, 6), M.wood, sides(cnt(12), 15, 12, 4.4).map(p => ({ ...p, y: 2.7, rz: (r() - 0.5) * 0.24 })), 0.4); inst(new THREE.ConeGeometry(1.9, 0.7, 7), mat(0x2e7a3e), sides(cnt(12), 15, 12, 4.4).map(p => ({ ...p, y: 5.6 }))); },
    bush: () => { const f = add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), mat(0x2e5a22, { emissive: 0xff7a1a, ei: 1.1 })), 0, -24, 1.6, 1.6); animated.flames.push(f); add(new THREE.PointLight(0xff8a30, low ? 14 : 30, 30, 1.8), 0, -24, 3); },
    waterwalls: () => { for (const s of [-1, 1]) { const w = add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 11, 52), M.water), s * 19, -8, 5.5); animated.water.push(w); } },
    coral: () => inst(new THREE.ConeGeometry(0.5, 1.6, 6), mat(0xd87a8a), sides(cnt(30), 10, 10, 1.8)),
    chariot: () => { for (const s of [-1, 1]) { const c = new THREE.Group(); const cab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 1.1), M.gold); cab.position.y = 0.9; c.add(cab); for (const w of [-1, 1]) { const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.09, 6, 14), M.wood); wheel.position.set(w * 0.95, 0.62, 0); c.add(wheel); } add(c, s * 13, -20, 0, 1.4); } },
    foam: () => inst(new THREE.SphereGeometry(0.42, 7, 5), mat(0xffffff, { alpha: 0.8 }), sides(cnt(36), 9, 12, 1.6).map(p => ({ ...p, y: 0.18, sy: 0.45 }))),
    peak: () => { add(new THREE.Mesh(new THREE.ConeGeometry(17, 24, 7), M.deep), 0, -46, 10); add(new THREE.Mesh(new THREE.ConeGeometry(6, 8, 7), M.glow), 0, -46, 21); },
    tablets: () => { for (const s of [-1, 1]) add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.6, 0.34), M.stone), s * 2.2, -22, 1.3, 0.9); },
    calf: () => { const c = add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 1.1), M.gold), 11, -19, 2.2, 1.5); add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.5, 2), M.stone), 11, -19, 0.75, 1.6); animated.spin.push(c); },
    tents: () => inst(new THREE.ConeGeometry(2.1, 2.5, 6), mat(0xcbb490), sides(cnt(14), 15, 12, 4).map(p => ({ ...p, y: 1.25 })), 1.5),
    lightning: () => { const l = add(new THREE.PointLight(0xcdd8ff, 0, 90, 1.2), 0, -30, 18); animated.lightning = l; },
    river: () => { const w = add(new THREE.Mesh(new THREE.PlaneGeometry(9, 54).rotateX(-Math.PI / 2), M.water), -16, -8, 0.12); animated.water.push(w); const w2 = add(new THREE.Mesh(new THREE.PlaneGeometry(9, 54).rotateX(-Math.PI / 2), M.water), 16, -8, 0.12); animated.water.push(w2); },
    ark: () => { const a = new THREE.Group(); const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1, 1.5), M.gold); box.position.y = 1.7; a.add(box); for (const s of [-1, 1]) { const wing = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.6, 5), M.gold); wing.position.set(s * 1.1, 2.7, 0); wing.rotation.z = s * 1.15; a.add(wing); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5, 5).rotateX(Math.PI / 2), M.wood); pole.position.set(s * 0.8, 1.35, 0); a.add(pole); } add(a, 0, -20, 0, 1.8); animated.bob.push(a); add(new THREE.PointLight(0xffe2a0, low ? 10 : 22, 28, 1.8), 0, -20, 4); },
    stones: () => inst(new THREE.DodecahedronGeometry(0.8, 0), M.stone, sides(cnt(22), 11, 11, 2.4).map(p => ({ ...p, y: 0.4 })), 0.7),
    willows: () => { inst(new THREE.CylinderGeometry(0.22, 0.34, 4.4, 6), M.wood, sides(cnt(12), 14, 12, 4.2).map(p => ({ ...p, y: 2.2 })), 0.4); inst(new THREE.SphereGeometry(1.7, 8, 6), mat(0x4a8a4a, { alpha: 0.9 }), sides(cnt(12), 14, 12, 4.2).map(p => ({ ...p, y: 4.6, sy: 1.25 }))); },
    ruins: () => inst(new THREE.BoxGeometry(2.6, 3.4, 0.8), mat(0xa8906c), sides(cnt(16), 13, 12, 3.6).map(p => ({ ...p, y: 1.2 + r() * 1.2, sy: 0.5 + r() * 1.1, rz: (r() - 0.5) * 0.14 })), 1.2),
    arches: () => inst(new THREE.TorusGeometry(1.7, 0.34, 6, 12, Math.PI), M.stone, sides(cnt(10), 14, 8, 5).map(p => ({ ...p, y: 0.2 })), 0.8),
    rubble: () => inst(new THREE.DodecahedronGeometry(0.6, 0), mat(0x8a7a62), sides(cnt(40), 8, 13, 1.4).map(p => ({ ...p, y: 0.3 }))),
    smoke: () => { const s = add(new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), mat(0x555555, { alpha: 0.4 })), 0, -28, 7); animated.bob.push(s); },
    banners: () => { inst(new THREE.CylinderGeometry(0.07, 0.09, 5.2, 5), M.wood, sides(cnt(12), 12.5, 11, 4).map(p => ({ ...p, y: 2.6 })), 0.3); inst(new THREE.PlaneGeometry(1.5, 2.1), M.cloth, sides(cnt(12), 12.5, 11, 4).map(p => ({ ...p, x: p.x + (p.x > 0 ? -0.8 : 0.8), y: 3.9, ry: Math.PI / 2 }))); },
    banner: () => P.banners(),
    'sun-disc': () => { const s = add(new THREE.Mesh(new THREE.CircleGeometry(5.4, 36), mat(0xffdf7a, { emissive: 0xffc84a, ei: 2.2 })), 0, -52, 17); animated.spin.push(s); add(new THREE.PointLight(0xffd98a, low ? 16 : 34, 70, 1.2), 0, -26, 14); },
    hail: () => inst(new THREE.IcosahedronGeometry(0.2, 0), mat(0xeaf6ff, { alpha: 0.9 }), sides(cnt(46), 6, 13, 1.2).map(p => ({ ...p, y: 0.15 }))),
    vineyard: () => inst(new THREE.SphereGeometry(0.85, 7, 5), mat(0x4a7a34), sides(cnt(28), 13, 12, 2).map(p => ({ ...p, y: 1.0, sy: 0.8 })), 0.7),
    ridges: () => inst(new THREE.ConeGeometry(6, 11, 6), M.deep, ring(cnt(11), 34, -10, 5).map(p => ({ ...p, y: 4.4 }))),
    stronghold: () => { add(new THREE.Mesh(new THREE.BoxGeometry(11, 6.5, 4), M.stone), 0, -30, 3.2, 3); inst(new THREE.BoxGeometry(1.1, 1.5, 1.1), M.stone, Array.from({ length: cnt(9) }, (_, i) => ({ x: -5 + i * 1.25, z: -28.2, y: 7.1 }))); },
    oaks: () => { inst(new THREE.CylinderGeometry(0.3, 0.45, 3.6, 6), M.wood, sides(cnt(12), 14, 12, 4.2).map(p => ({ ...p, y: 1.8 })), 0.5); inst(new THREE.SphereGeometry(1.9, 8, 6), mat(0x3e6e2e), sides(cnt(12), 14, 12, 4.2).map(p => ({ ...p, y: 4.4 }))); },
    terraces: () => inst(new THREE.BoxGeometry(7, 0.8, 2.2), mat(0x8a9a5c), sides(cnt(12), 16, 10, 3.8).map(p => ({ ...p, y: 0.4 + (Math.abs(p.z) % 3) * 0.5 }))),
    watchtower: () => { add(new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.1, 7.5, 8), M.stone), -15, -22, 3.7, 2); add(new THREE.Mesh(new THREE.ConeGeometry(2.3, 1.8, 8), M.deep), -15, -22, 8.4); },
    cliffs: () => { for (const s of [-1, 1]) add(new THREE.Mesh(new THREE.BoxGeometry(7, 15, 44), mat(0x7c7462)), s * 20, -8, 6.5, 3); },
    pass: () => inst(new THREE.DodecahedronGeometry(1.1, 0), M.stone, sides(cnt(18), 10, 12, 2.6).map(p => ({ ...p, y: 0.6 })), 0.8),
    outpost: () => { add(new THREE.Mesh(new THREE.BoxGeometry(8, 4.6, 3.4), mat(0x8a7a5c)), 0, -27, 2.3, 2.6); P.banners(); },
    scrub: () => inst(new THREE.ConeGeometry(0.7, 1.2, 6), mat(0x5c7a3c), sides(cnt(34), 9, 13, 1.6).map(p => ({ ...p, y: 0.55 }))),
    cave: () => { add(new THREE.Mesh(new THREE.SphereGeometry(9, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), M.deep), 0, -31, 1.5); add(new THREE.Mesh(new THREE.CircleGeometry(3.6, 20), mat(0x0c0804)), 0, -24.5, 3.2); },
    fires: () => { for (const [x, z] of [[-9, 4], [9, 2], [-11, -12], [11, -14]]) { const f = add(new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.7, 7), mat(0xff8a2a, { emissive: 0xff6a12, ei: 1.8, alpha: 0.9 })), x, z, 0.95); animated.flames.push(f); } },
    barrels: () => inst(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 9), M.wood, sides(cnt(16), 11, 10, 3).map(p => ({ ...p, y: 0.55 })), 0.6),
    town: () => inst(new THREE.BoxGeometry(3.4, 3, 3), mat(0xc4a878), sides(cnt(14), 16, 10, 4.4).map(p => ({ ...p, y: 1.5, sy: 0.8 + r() * 0.9 })), 1.7),
    threshing: () => { const t = add(new THREE.Mesh(new THREE.CircleGeometry(5.5, 28).rotateX(-Math.PI / 2), mat(0xd8bc7c)), 0, -16, 0.06); animated.spin.push(t); },
    gate: () => { for (const s of [-1, 1]) add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 7, 2.4), M.stone), s * 4.4, -26, 3.5, 1.6); add(new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.8, 2.6), M.stone), 0, -26, 7.6); },
    wheat: () => inst(new THREE.ConeGeometry(0.3, 1.9, 5), mat(0xe0bc62), sides(cnt(52), 10, 13, 1.1).map(p => ({ ...p, y: 0.95 }))),
    'burnt-tents': () => inst(new THREE.ConeGeometry(2, 2.2, 6), mat(0x2c2018), sides(cnt(14), 14, 12, 4).map(p => ({ ...p, y: 1.0, rz: (r() - 0.5) * 0.5 })), 1.4),
    embers: () => { for (const [x, z] of [[-8, -2], [8, -6], [0, -18]]) { const f = add(new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.4, 7), mat(0xff6a1e, { emissive: 0xff4a08, ei: 2, alpha: 0.88 })), x, z, 1.25); animated.flames.push(f); } },
    wagon: () => { add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.8, 1.6), M.wood), 10, -15, 0.9, 1.4); inst(new THREE.TorusGeometry(0.66, 0.1, 6, 14), M.deep, [{ x: 9, z: -14.1, y: 0.66 }, { x: 11, z: -14.1, y: 0.66 }]); },
    ash: () => inst(new THREE.CircleGeometry(1.5, 12).rotateX(-Math.PI / 2), mat(0x6e6258, { alpha: 0.75 }), sides(cnt(22), 7, 12, 2.2).map(p => ({ ...p, y: 0.05 }))),
    singers: () => inst(new THREE.CapsuleGeometry(0.34, 1.05, 3, 7), mat(0xf0e6cc), Array.from({ length: cnt(12) }, (_, i) => ({ x: -8 + i * 1.45, z: -21 - (i % 2) * 1.4, y: 1.0 }))),
    harps: () => inst(new THREE.TorusGeometry(0.55, 0.08, 5, 12, Math.PI * 1.25), M.gold, Array.from({ length: cnt(8) }, (_, i) => ({ x: -7 + i * 2, z: -19.6, y: 1.35, rz: 0.5 }))),
    valley: () => inst(new THREE.ConeGeometry(7, 9, 6), mat(0x5c7a48), ring(cnt(10), 36, -8, 4).map(p => ({ ...p, y: 3.6 }))),
    lightrays: () => { for (let i = 0; i < cnt(6); i++) { const ray = add(new THREE.Mesh(new THREE.ConeGeometry(1.6, 17, 6, 1, true), mat(b.accent, { alpha: 0.13, emissive: b.accent, ei: 0.8, double: true })), -12 + i * 4.8, -22, 8); ray.rotation.z = 0.24; animated.bob.push(ray); } },
    hill: () => add(new THREE.Mesh(new THREE.SphereGeometry(15, 14, 8), mat(0x4c5e42)), 0, -34, -6),
    'fire-chariots': () => { for (let i = 0; i < cnt(7); i++) { const a = -0.9 + i * 0.3, c = new THREE.Group(); const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 1), mat(0xffa03a, { emissive: 0xff7a12, ei: 1.7 })); cab.position.y = 0.8; c.add(cab); for (const w of [-1, 1]) { const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 6, 14), M.glow); wheel.position.set(w * 0.9, 0.55, 0); c.add(wheel); } add(c, Math.sin(a) * 24, -14 - Math.cos(a) * 13, 2.6 + (i % 3)); animated.bob.push(c); } },
    columns: () => inst(new THREE.CylinderGeometry(0.55, 0.68, 8.6, 10), mat(0xe6dcc4), sides(cnt(14), 13, 12, 3.8).map(p => ({ ...p, y: 4.3 })), 0.8),
    throne: () => { add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, 2.2), M.gold), 0, -25, 1.7, 1.8); add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.6, 0.5), M.cloth), 0, -26.4, 4.2); inst(new THREE.BoxGeometry(5.4, 0.45, 3.4), M.stone, [{ x: 0, z: -24.4, y: 0.22 }, { x: 0, z: -24.9, y: 0.68, sx: 0.85 }]); },
    curtains: () => inst(new THREE.PlaneGeometry(2.6, 7.4), mat(0x8a244e, { double: true, rough: 1 }), sides(cnt(10), 15.5, 8, 5).map(p => ({ ...p, y: 3.9, ry: Math.PI / 2 }))),
    lamps: () => { inst(new THREE.CylinderGeometry(0.09, 0.14, 2.5, 6), M.gold, sides(cnt(12), 10.5, 10, 3.6).map(p => ({ ...p, y: 1.25 })), 0.3); inst(new THREE.SphereGeometry(0.3, 8, 6), M.glow, sides(cnt(12), 10.5, 10, 3.6).map(p => ({ ...p, y: 2.75 }))); },
    garden: () => inst(new THREE.SphereGeometry(0.9, 8, 6), mat(0x3e7a44), sides(cnt(20), 12, 12, 2.6).map(p => ({ ...p, y: 0.75 }))),
    wall: () => { inst(new THREE.BoxGeometry(3.2, 5.6, 1.6), mat(0xb49a6e), Array.from({ length: cnt(11) }, (_, i) => ({ x: -17 + i * 3.4, z: -27, y: 2.8, sy: i % 4 === 2 ? 0.55 : 1 })), 1.4); },
    scaffold: () => inst(new THREE.BoxGeometry(0.18, 5.4, 0.18), M.wood, sides(cnt(18), 12, 4, 2.4).map(p => ({ ...p, y: 2.7, rz: (r() - 0.5) * 0.3 }))),
    tower: () => { add(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.7, 9.5, 9), M.stone), 16, -25, 4.7, 2.4); add(new THREE.Mesh(new THREE.ConeGeometry(2.8, 2, 9), M.deep), 16, -25, 10.4); },
    furnace: () => { add(new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.4, 8.5, 10), mat(0x7a3c22, { emissive: 0xff5a12, ei: 0.5 })), 0, -29, 4.2, 3.4); const mouth = add(new THREE.Mesh(new THREE.CircleGeometry(2.1, 20), mat(0xffa03a, { emissive: 0xff6a08, ei: 2.4 })), 0, -24.4, 2.8); animated.flames.push(mouth); add(new THREE.PointLight(0xff7a26, low ? 18 : 40, 44, 1.6), 0, -21, 4); },
    ziggurat: () => inst(new THREE.BoxGeometry(9, 2.2, 7), mat(0xa87c50), [{ x: -19, z: -30, y: 1.1 }, { x: -19, z: -30, y: 3.3, sx: 0.78 }, { x: -19, z: -30, y: 5.5, sx: 0.56 }, { x: -19, z: -30, y: 7.7, sx: 0.36 }]),
    canals: () => { for (const s of [-1, 1]) { const w = add(new THREE.Mesh(new THREE.PlaneGeometry(5.5, 50).rotateX(-Math.PI / 2), M.water), s * 15.5, -8, 0.1); animated.water.push(w); } },
    bones: () => inst(new THREE.CylinderGeometry(0.09, 0.13, 1.7, 6), M.bone, sides(cnt(44), 7, 13, 1.25).map(p => ({ ...p, y: 0.18, rx: Math.PI / 2, ry: r() * 3 }))),
    ribs: () => inst(new THREE.TorusGeometry(1.5, 0.11, 5, 12, Math.PI), M.bone, sides(cnt(16), 11, 11, 3).map(p => ({ ...p, y: 0.15 }))),
    skulls: () => inst(new THREE.SphereGeometry(0.34, 8, 6), M.bone, sides(cnt(26), 8, 12, 1.9).map(p => ({ ...p, y: 0.3, sy: 1.12 }))),
    dust: () => inst(new THREE.SphereGeometry(1.1, 7, 5), mat(0xcbbfa2, { alpha: 0.35 }), sides(cnt(16), 9, 11, 3).map(p => ({ ...p, y: 0.7, sy: 0.5 }))),
    citygate: () => P.gate(),
    walls: () => P.wall(),
    ship: () => { const hull = add(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 1.1, 8.5, 8, 1, false, 0, Math.PI), M.wood), -15, -18, 1.4, 2); hull.rotation.z = Math.PI / 2; add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 7.5, 6), M.wood), -15, -18, 5); const sail = add(new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.8), mat(0xe8dcc0, { double: true })), -15, -17.7, 5.6); animated.bob.push(sail); },
    rain: () => {},
    cells: () => inst(new THREE.BoxGeometry(0.14, 4.4, 0.14), mat(0x3c4048, { metal: 0.7, rough: 0.45 }), sides(cnt(36), 13, 10, 1.15).map(p => ({ ...p, y: 2.2 }))),
    chains: () => inst(new THREE.TorusGeometry(0.34, 0.07, 5, 10), mat(0x565c66, { metal: 0.8, rough: 0.4 }), sides(cnt(20), 10, 10, 2.2).map(p => ({ ...p, y: 3.6 + r() }))),
    torches: () => { inst(new THREE.CylinderGeometry(0.07, 0.1, 1.5, 5), M.wood, sides(cnt(12), 11.5, 10, 3.8).map(p => ({ ...p, y: 2.2 }))); for (const p of sides(cnt(8), 11.5, 10, 5.4)) { const f = add(new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.95, 7), mat(0xffa03a, { emissive: 0xff7a12, ei: 1.9, alpha: 0.92 })), p.x, p.z, 3.35); animated.flames.push(f); } },
    stairs: () => inst(new THREE.BoxGeometry(4.6, 0.42, 1.1), M.stone, Array.from({ length: cnt(8) }, (_, i) => ({ x: 14, z: -8 - i * 1.05, y: 0.25 + i * 0.42 }))),
    wreck: () => { const hull = add(new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.3, 10, 8, 1, false, 0, Math.PI), mat(0x5c4028)), 0, -24, 1.2, 2.6); hull.rotation.set(0.24, 0.4, Math.PI / 2); add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 8, 6), M.wood), 1.5, -24, 4.6); },
    waves: () => { for (const s of [-1, 1]) { const w = add(new THREE.Mesh(new THREE.PlaneGeometry(11, 52).rotateX(-Math.PI / 2), M.water), s * 17, -8, 0.14); animated.water.push(w); } inst(new THREE.ConeGeometry(1.1, 2.6, 6), mat(0xdff2fa, { alpha: 0.75 }), sides(cnt(22), 13, 12, 2.4).map(p => ({ ...p, y: 0.8 }))); },
    rocks: () => inst(new THREE.DodecahedronGeometry(1.15, 0), mat(0x6e6a60), sides(cnt(24), 11, 12, 2.2).map(p => ({ ...p, y: 0.65 })), 0.9),
    sail: () => { const s = add(new THREE.Mesh(new THREE.PlaneGeometry(5, 5.4), mat(0xe2d4b4, { double: true })), 1.5, -23.6, 5.4); s.rotation.y = 0.35; animated.bob.push(s); },
    fire: () => P.fires(),
    theatre: () => { for (let i = 0; i < cnt(6); i++) { const a = -1.05 + i * 0.42; add(new THREE.Mesh(new THREE.BoxGeometry(7.5, 1.1, 2), M.stone), Math.sin(a) * 25, -8 - Math.cos(a) * 19, 0.6 + i * 0.28); } },
    statues: () => inst(new THREE.CapsuleGeometry(0.5, 1.9, 3, 8), mat(0xd8d2c2), sides(cnt(10), 14.5, 8, 4.6).map(p => ({ ...p, y: 2.1 })), 0.7),
    steps: () => inst(new THREE.BoxGeometry(16, 0.5, 1.5), M.stone, Array.from({ length: cnt(6) }, (_, i) => ({ x: 0, z: -21 - i * 1.5, y: 0.3 + i * 0.5 }))),
    citywall: () => P.wall(),
    lampstands: () => { for (let i = 0; i < 7; i++) { const a = -0.95 + i * 0.317, x = Math.sin(a) * 15, z = -12 - Math.cos(a) * 10; add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 3.4, 7), M.gold), x, z, 1.7, 0.45); const f = add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 9, 7), M.glow), x, z, 3.75); animated.flames.push(f); } add(new THREE.PointLight(0xffc86a, low ? 14 : 30, 42, 1.5), 0, -16, 5); },
    arches2: () => P.arches(),
    stars: () => {},
    scrolls: () => inst(new THREE.CylinderGeometry(0.32, 0.32, 1.7, 9), mat(0xe8dcc0), sides(cnt(14), 10, 9, 3).map(p => ({ ...p, y: 0.4, rz: Math.PI / 2 }))),
    'crystal-gates': () => { for (const s of [-1, 1]) add(new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), M.crystal), s * 5.2, -26, 5.2, 1.8); add(new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.42, 7, 28, Math.PI), M.crystal), 0, -26, 0.4); },
    'gold-street': () => add(new THREE.Mesh(new THREE.PlaneGeometry(9, 46).rotateX(-Math.PI / 2), mat(0xe8c86a, { metal: 0.75, rough: 0.3, emissive: 0x8a6414, ei: 0.35 })), 0, -8, 0.07),
    tree: () => { add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.66, 6.4, 8), M.wood), 11, -20, 3.2, 0.8); inst(new THREE.SphereGeometry(1.5, 8, 6), mat(0x3e9a5c, { emissive: 0x1e6a34, ei: 0.4 }), Array.from({ length: cnt(9) }, (_, i) => ({ x: 11 + Math.cos(i * 2.4) * 1.8, z: -20 + Math.sin(i * 2.4) * 1.8, y: 7 + (i % 3) * 0.8 }))); },
  };
  P.arches2 = P.arches;
  for (const prop of b.props) { const fn = P[prop]; if (fn) fn(); }

  // weather particles (rain/hail/embers/mist/light motes), scaled by quality
  const pn = low ? 130 : 340, pos = new Float32Array(pn * 3);
  for (let i = 0; i < pn; i++) { pos[i * 3] = (r() - 0.5) * 52; pos[i * 3 + 1] = r() * 13; pos[i * 3 + 2] = 14 - r() * 52; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const falling = /rain|hail|thunder|storm/.test(b.weather);
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ color: falling ? 0xdcecf8 : b.accent, size: low ? 0.09 : 0.12, transparent: true, opacity: falling ? 0.75 : 0.6, depthWrite: false }));
  pts.userData.fall = falling ? 9 : 0.55; g.add(pts); animated.pts = pts;

  // hazard ring: readable danger language per chapter
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(8.6, 9.05, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: b.accent, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }));
  ringMesh.position.set(0, hgt(0, -6) + 0.09, -6); g.add(ringMesh); animated.ring = ringMesh;
  const light = new THREE.PointLight(b.accent, low ? 7 : 15, 36, 1.8); light.position.set(0, hgt(0, -14) + 5.5, -14); g.add(light);

  g.userData = { ...animated, biome: b, propCount: b.props.length };
  let meshes = 0, tris = 0;
  g.traverse(o => { if (o.isMesh || o.isPoints) { meshes++; const geo = o.geometry; if (geo) { const n = (geo.index ? geo.index.count : geo.attributes.position.count) / 3; tris += n * (o.isInstancedMesh ? o.count : 1); } } });
  g.userData.stats = { meshes, tris: Math.round(tris), particles: pn };
  return g;
}

export function updateBiomeKit(g, t, dt, reduced = false) {
  if (!g || !g.userData) return;
  const u = g.userData, k = reduced ? 0.25 : 1;
  for (const w of u.water || []) { w.position.y += Math.sin(t * 1.6 + w.position.x) * 0.0016 * k; if (w.material) w.material.opacity = 0.66 + Math.sin(t * 2.1) * 0.08; }
  for (const f of u.flames || []) { const s = 1 + Math.sin(t * 9 + f.position.x * 2) * 0.1 * k; f.scale.set(s, 1 + Math.sin(t * 11 + f.position.z) * 0.16 * k, s); }
  for (const s of u.spin || []) s.rotation.y += dt * 0.14 * k;
  for (const b of u.bob || []) b.position.y += Math.sin(t * 1.3 + b.position.x) * 0.0022 * k;
  if (u.ring) u.ring.material.opacity = 0.3 + Math.sin(t * 2.4) * 0.13;
  if (u.lightning) u.lightning.intensity = (!reduced && Math.sin(t * 0.7) > 0.985) ? 160 : Math.max(0, u.lightning.intensity - dt * 900);
  if (u.pts) {
    const p = u.pts.geometry.attributes.position, fall = u.pts.userData.fall * k;
    for (let i = 0; i < p.count; i++) { let y = p.getY(i) - fall * dt; if (y < 0) y = 13; p.setY(i, y); }
    p.needsUpdate = true;
  }
}


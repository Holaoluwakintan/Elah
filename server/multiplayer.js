'use strict';
/*
 * Phase 8 multiplayer fairness rules (pure, unit-testable).
 *
 * The server — never the client — owns damage numbers, cooldowns, ranges,
 * enemy/boss HP and movement, player HP/death/respawn and victory/defeat.
 * Clients send sequenced intents ("I swung at enemy e_0_1"); everything
 * that decides an outcome is computed here or in server.js from these
 * tables. Online remains disabled by default; this is local-dev code
 * until delight's hosting/account/moderation decisions land.
 */

// Co-op content scope, honestly: the server only has authoritative waves
// for David / Valley of Elah (level 1). Advertising co-op for all 12
// campaign levels while spawning level-1 waves was a Phase 8 audit
// finding; other levels are rejected until they get server wave data.
const COOP_SUPPORTED_LEVELS = new Set([1]);

// Valley of Elah arena (js/data/config.js ARENA_BY.elah), shared by PvP
// and co-op. Positions outside it are rejected, not clamped-and-trusted.
const ARENA = { x0: -30, x1: 30, z0: -16, z1: 17, y0: -2, y1: 4.5 }; // Elah arena terrain + jump allowance; y=8 floating claims rejected

// Fastest legitimate horizontal speed: sprint/dodge bursts in game.js stay
// under ~11 u/s; 14 + slack absorbs latency jitter without allowing
// teleports. Vertical covers jumps/knockback arcs.
const MAX_SPEED = 14;
const MAX_VERTICAL_SPEED = 16;
const MOVE_SLACK = 2.5; // units of jitter allowance per state update

const PLAYER_MAX_HP = 150;
const RESPAWN_HP = 75;
const RESPAWN_MS = 8000;
const RECONNECT_GRACE_MS = 60_000;

// Server-computed damage. Client-supplied `dmg` is not part of the
// protocol any more; a forged 9999 cannot exist because there is no field.
const ATTACKS = {
  melee: { dmg: 28, range: 3.6, cooldownMs: 450 },
  melee_strong: { dmg: 42, range: 3.6, cooldownMs: 650 },
  stone: { dmg: 26, range: 38, cooldownMs: 750 },
  arrow: { dmg: 26, range: 38, cooldownMs: 750 },
  spirit: { dmg: 45, range: 9.5, cooldownMs: 8000 },
};
const PVP_DAMAGE_SCALE = 0.7; // duels last longer than horde clearing

const ENEMY_TYPES = {
  phil: { hp: 66, dmg: 9, speed: 2.9, attackRange: 2.0, attackCdMs: 1500 },
  captain: { hp: 130, dmg: 15, speed: 3.2, attackRange: 2.1, attackCdMs: 1400 },
  archer: { hp: 50, dmg: 8, speed: 2.9, attackRange: 14, attackCdMs: 2200 },
  shield: { hp: 150, dmg: 14, speed: 2.6, attackRange: 2.0, attackCdMs: 1500 },
};
const BOSS = { kind: 'goliath', hp: 500, dmg: 24, speed: 2.2, attackRange: 3.0, attackCdMs: 1900, x: 0, z: -12 };

const COOP_WAVES = {
  1: [
    { name: 'WAVE 1 · PHILISTINE ADVANCE SCOUTS', list: [['phil', -3, -12], ['phil', 3, -14], ['phil', 0, -20]] },
    { name: 'WAVE 2 · THE VANGUARD & CAPTAIN', list: [['phil', -8, -24], ['phil', 8, -24], ['captain', 0, -28], ['phil', -20, -10], ['phil', 20, -10]] },
    { name: 'WAVE 3 · THE HOST OF GATH', list: [['phil', -8, -30], ['phil', 8, -30], ['captain', -14, -32], ['captain', 14, -32], ['phil', -26, 2], ['phil', 26, 4], ['phil', 0, -36]] },
  ],
};
// Wave spawn points north of the arena walk in; clamp simulation to a
// slightly larger box so they can enter instead of sticking on the wall.
const SIM_BOUNDS = { x0: ARENA.x0 - 4, x1: ARENA.x1 + 4, z0: -40, z1: ARENA.z1 + 2 };

const ANIM_ALLOWLIST = new Set([
  'Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Sword_Idle',
  'Sword_Attack', 'Punch_Cross', 'Dodge', 'Hit_Chest', 'Hit_Head',
  'Death01', 'Spell_Simple_Shoot', 'Jump_Start', 'Jump_Loop', 'Jump_Land',
]);

function inArena(pos) {
  return pos[0] >= ARENA.x0 && pos[0] <= ARENA.x1 &&
    pos[2] >= ARENA.z0 && pos[2] <= ARENA.z1 &&
    pos[1] >= ARENA.y0 && pos[1] <= ARENA.y1;
}

/*
 * Validate a claimed position against the last server-accepted one.
 * Returns { ok, pos } — on failure pos is the authoritative position the
 * client must snap back to (correction, not silent trust).
 */
function validateMove(player, pos, nowMs) {
  if (!inArena(pos)) return { ok: false, reason: 'arena', pos: player.pos };
  if (!player.pos || !player.posAt) return { ok: true, pos };
  const dt = Math.min(2, Math.max(0, (nowMs - player.posAt) / 1000));
  const dx = pos[0] - player.pos[0];
  const dz = pos[2] - player.pos[2];
  const dy = pos[1] - player.pos[1];
  const horizontal = Math.hypot(dx, dz);
  // Movement budget refills at MAX_SPEED and caps at MOVE_SLACK, so
  // jitter slack cannot be farmed at 25 Hz into super-speed.
  if (typeof player.moveBudget !== 'number') player.moveBudget = MOVE_SLACK;
  // Refill from the last budget timestamp (updated on every attempt,
  // accepted or not) so rejected moves cannot farm refill repeatedly.
  const budgetDt = Math.min(2, Math.max(0, (nowMs - (player.budgetAt ?? player.posAt)) / 1000));
  player.budgetAt = nowMs;
  player.moveBudget = Math.min(MOVE_SLACK + MAX_SPEED * 0.5, player.moveBudget + MAX_SPEED * budgetDt); // cap = slack + 0.5s credit: lag bursts pass, idle time cannot bank a full-arena teleport
  if (horizontal > player.moveBudget + 0.25) return { ok: false, reason: 'speed', pos: player.pos };
  if (Math.abs(dy) > MAX_VERTICAL_SPEED * dt + 1) return { ok: false, reason: 'vertical', pos: player.pos };
  player.moveBudget -= horizontal; // may go negative; tolerance is not free distance
  return { ok: true, pos };
}

function dist2d(a, b) {
  const ax = Array.isArray(a) ? a[0] : a.x;
  const az = Array.isArray(a) ? a[2] : a.z;
  const bx = Array.isArray(b) ? b[0] : b.x;
  const bz = Array.isArray(b) ? b[2] : b.z;
  return Math.hypot(ax - bx, az - bz);
}

/*
 * Facing check for melee: the attacker must roughly face the target.
 * Yaw convention matches game.js: forward = (sin(yaw), cos(yaw)).
 */
function facingOk(player, targetPos, coneRad = 1.5) {
  if (!player.pos || typeof player.yaw !== 'number') return false;
  const dx = (Array.isArray(targetPos) ? targetPos[0] : targetPos.x) - player.pos[0];
  const dz = (Array.isArray(targetPos) ? targetPos[2] : targetPos.z) - player.pos[2];
  if (Math.hypot(dx, dz) < 0.9) return true; // point blank
  let diff = Math.atan2(dx, dz) - player.yaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff) <= coneRad;
}

/*
 * Decide whether an attack intent lands. Pure: caller applies damage.
 * kind: key of ATTACKS. targetPos: [x,y,z] or {x,z} server position.
 */
function resolveAttack(player, kind, targetPos, nowMs) {
  const atk = ATTACKS[kind];
  if (!atk) return { ok: false, reason: 'unknown-attack' };
  if (!player.alive) return { ok: false, reason: 'dead' };
  if (!player.pos) return { ok: false, reason: 'no-position' };
  const last = (player.cooldowns && player.cooldowns[kind]) || 0;
  if (nowMs - last < atk.cooldownMs) return { ok: false, reason: 'cooldown' };
  const d = dist2d(player.pos, targetPos);
  if (d > atk.range) return { ok: false, reason: 'range', dist: d };
  if ((kind === 'melee' || kind === 'melee_strong') && !facingOk(player, targetPos)) {
    return { ok: false, reason: 'facing' };
  }
  return { ok: true, dmg: atk.dmg, dist: d };
}


// Swept segment-to-point distance for authoritative projectiles: a fast
// stone cannot tunnel past a target between 10 Hz server ticks.
function segmentPointDistance(a, b, point) {
  const ab = [b[0]-a[0], b[1]-a[1], b[2]-a[2]];
  const len2 = ab[0]*ab[0] + ab[1]*ab[1] + ab[2]*ab[2];
  const t = len2 ? Math.max(0, Math.min(1, ((point[0]-a[0])*ab[0] + (point[1]-a[1])*ab[1] + (point[2]-a[2])*ab[2]) / len2)) : 0;
  const c = [a[0]+ab[0]*t, a[1]+ab[1]*t, a[2]+ab[2]*t];
  return Math.hypot(point[0]-c[0], point[1]-c[1], point[2]-c[2]);
}
// Parameter t of closest approach if the segment passes within radius
// of point, else null. Ordering cover vs target along one tick segment
// needs t, not just distance: a target in front of a boulder is hit,
// a target behind it is not.
function segmentPointHitT(a, b, point, radius) {
  const ab = [b[0]-a[0], b[1]-a[1], b[2]-a[2]];
  const len2 = ab[0]*ab[0] + ab[1]*ab[1] + ab[2]*ab[2];
  const t = len2 ? Math.max(0, Math.min(1, ((point[0]-a[0])*ab[0] + (point[1]-a[1])*ab[1] + (point[2]-a[2])*ab[2]) / len2)) : 0;
  const c = [a[0]+ab[0]*t, a[1]+ab[1]*t, a[2]+ab[2]*t];
  return Math.hypot(point[0]-c[0], point[1]-c[1], point[2]-c[2]) <= radius ? t : null;
}

// Authoritative Valley of Elah cover: the six visible boulders from
// js/game.js buildProps addBoulders([x,z,s]...). Radius = s (the client
// collider radius); top approximates the seated boulder height over
// sloped ground (client top is hgt(x,z)+s exactly). Small scatter rocks
// deliberately do not block chest-height shots. No invisible cover.
const ELAH_COVER = [
  [-17, -7, 1.0], [18, -5, 0.9], [-22, 9, 1.2],
  [23, 11, 1.0], [-10, 13, 0.7], [12, -12, 0.8],
].map(([x, z, s]) => ({ x, z, r: s, top: s * 1.35, bottom: -1.5 }));
// Earliest t where segment a->b enters a cover cylinder below its top,
// or null. Segment-circle entry in XZ, height checked at entry.
function segmentCoverT(a, b, cover = ELAH_COVER) {
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const len2 = dx * dx + dz * dz;
  let best = null;
  for (const c of cover) {
    const fx = a[0] - c.x, fz = a[2] - c.z;
    let t;
    if (fx * fx + fz * fz <= c.r * c.r) t = 0; // starts inside cover footprint
    else {
      if (!len2) continue;
      const bq = 2 * (fx * dx + fz * dz);
      const cq = fx * fx + fz * fz - c.r * c.r;
      const disc = bq * bq - 4 * len2 * cq;
      if (disc < 0) continue;
      t = (-bq - Math.sqrt(disc)) / (2 * len2);
      if (t < 0 || t > 1) continue;
    }
    const y = a[1] + (b[1] - a[1]) * t;
    if (y > c.top || y < c.bottom) continue; // shot passes over (or under) the boulder
    if (best === null || t < best) best = t;
  }
  return best;
}

function stampCooldown(player, kind, nowMs) {
  if (!player.cooldowns) player.cooldowns = {};
  player.cooldowns[kind] = nowMs;
  // Melee and strong melee share a swing: no alternating to double DPS.
  if (kind === 'melee') player.cooldowns.melee_strong = Math.max(player.cooldowns.melee_strong || 0, nowMs - (ATTACKS.melee_strong.cooldownMs - ATTACKS.melee.cooldownMs));
  if (kind === 'melee_strong') player.cooldowns.melee = nowMs;
  if (kind === 'stone' || kind === 'arrow') {
    player.cooldowns.stone = nowMs;
    player.cooldowns.arrow = nowMs;
  }
}

function makeEnemy(waveIndex, idx, def) {
  const t = ENEMY_TYPES[def[0]] || ENEMY_TYPES.phil;
  return {
    id: `e_${waveIndex}_${idx}`, kind: def[0], x: def[1], z: def[2],
    hp: t.hp, maxHp: t.hp, alive: true, atkReadyAt: 0, targetId: null,
  };
}

function publicEnemy(e) {
  return { id: e.id, kind: e.kind, x: +e.x.toFixed(2), z: +e.z.toFixed(2), hp: e.hp, maxHp: e.maxHp, alive: e.alive };
}

/*
 * One server simulation step for co-op enemies + boss. Enemies walk to
 * the nearest living, connected player and hit on their own cooldown;
 * damage events are returned for the caller to apply/broadcast. This is
 * deliberately simple (no navmesh; projectile cover is ELAH_COVER), but HP,
 * positions and player damage are server-decided, so clients cannot
 * forge outcomes or diverge.
 */
function tickEnemies(room, nowMs, dtMs) {
  const events = [];
  const targets = [...room.players.values()].filter(p => p.alive && p.connected && p.pos);
  const actors = [];
  if (room.enemies) for (const e of room.enemies) if (e.alive) actors.push(e);
  if (room.boss && room.boss.alive) actors.push(room.boss);
  if (!actors.length || !targets.length) return events;
  const dt = Math.min(0.5, Math.max(0.001, dtMs / 1000));
  for (const e of actors) {
    const t = e === room.boss ? BOSS : (ENEMY_TYPES[e.kind] || ENEMY_TYPES.phil);
    let best = null;
    let bestD = Infinity;
    for (const p of targets) {
      const d = Math.hypot(p.pos[0] - e.x, p.pos[2] - e.z);
      if (d < bestD) { bestD = d; best = p; }
    }
    e.targetId = best.id;
    if (bestD > t.attackRange) {
      const step = Math.min(bestD - t.attackRange * 0.8, t.speed * dt);
      e.x += ((best.pos[0] - e.x) / bestD) * step;
      e.z += ((best.pos[2] - e.z) / bestD) * step;
      e.x = Math.max(SIM_BOUNDS.x0, Math.min(SIM_BOUNDS.x1, e.x));
      e.z = Math.max(SIM_BOUNDS.z0, Math.min(SIM_BOUNDS.z1, e.z));
    } else if (nowMs >= (e.atkReadyAt || 0)) {
      e.atkReadyAt = nowMs + t.attackCdMs;
      events.push({ type: 'enemy_attack', enemyId: e.id || 'boss', targetId: best.id, dmg: t.dmg });
    }
  }
  return events;
}


// ---- Co-op Last Stand (invite/dev only): server-authoritative endless ----
// Deterministic per room seed + wave so every client sees the same plan;
// the server still owns spawns, HP, blessings, revive and score.
const ENDLESS_BLESSINGS = [
  { id: 'heal', name: 'Bread in the Wilderness', desc: 'Restore 35% health.' },
  { id: 'might', name: 'Strength to the Faint', desc: '+12% weapon damage this run.' },
  { id: 'guard', name: 'Shield of Faith', desc: '+25 max health and heal 25.' },
  { id: 'swift', name: 'Feet Like Hinds’ Feet', desc: 'Heal 18% and +6% damage.' },
  { id: 'endure', name: 'They That Wait', desc: 'Restore 25% health.' },
];
function seedHash(text) { let h = 2166136261 >>> 0; for (const c of String(text)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
function endlessWave(seed, wave, playerCount = 1) {
  let a = seedHash(`${seed}:wave:${wave}`) || 1;
  const rng = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const boss = wave % 5 === 0, elite = wave % 3 === 0 && !boss;
  const count = boss ? 4 + playerCount : Math.min(18, 4 + Math.floor(wave * 1.3) + playerCount + (elite ? 2 : 0));
  const list = [];
  for (let i = 0; i < count; i++) {
    let kind = 'phil';
    if (elite && i === 0) kind = 'captain';
    else if (wave >= 2 && i % 3 === 0) kind = 'archer';
    else if (wave >= 3 && i % 4 === 0) kind = 'shield';
    else if (wave >= 6 && rng() < 0.16) kind = 'captain';
    list.push([kind, Math.round((((i % 4) - 1.5) * 8 + (rng() - 0.5) * 6) * 10) / 10, Math.round((-24 - Math.floor(i / 4) * 8 - rng() * 6) * 10) / 10]);
  }
  const hpScale = 1 + (wave - 1) * 0.09 + (playerCount - 1) * 0.35;
  return { wave, boss, elite, list, hpScale, name: `${boss ? 'CHAMPION' : elite ? 'ELITE' : 'LAST STAND'} WAVE ${wave}` };
}
function endlessBlessingChoices(seed, wave) {
  let a = seedHash(`${seed}:blessing:${wave}`) || 1;
  const rng = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pool = [...ENDLESS_BLESSINGS], out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}
function endlessScore({ kills = 0, wave = 1, seconds = 0, revives = 0 } = {}) {
  return Math.max(0, Math.round(kills * 100 + Math.max(0, wave - 1) * 750 + seconds * 12 + revives * 250));
}

// Spawn slots assigned by the server at match start / respawn.
function spawnSlot(mode, index) {
  if (mode === 'pvp') return index === 0 ? [0, 0, 10] : [0, 0, -10];
  const slots = [[-3, 0, 10], [3, 0, 10], [-6, 0, 12], [6, 0, 12]];
  return slots[index % slots.length];
}

module.exports = {
  COOP_SUPPORTED_LEVELS, ARENA, MAX_SPEED, MOVE_SLACK, PLAYER_MAX_HP, RESPAWN_HP,
  RESPAWN_MS, RECONNECT_GRACE_MS, ATTACKS, PVP_DAMAGE_SCALE,
  ENEMY_TYPES, BOSS, COOP_WAVES, ANIM_ALLOWLIST,
  inArena, validateMove, dist2d, facingOk, resolveAttack, stampCooldown,
  makeEnemy, publicEnemy, tickEnemies, spawnSlot, segmentPointDistance,
  segmentPointHitT, segmentCoverT, ELAH_COVER,
  ENDLESS_BLESSINGS, endlessWave, endlessBlessingChoices, endlessScore,
};

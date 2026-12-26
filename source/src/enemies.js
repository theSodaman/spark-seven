// The Null King's army: stats, procedurally built models, and the host-side AI.
import { THREE, cmat, glow, lerp, angLerp } from './gfx.js';
import { GEO, mesh } from './heroes.js';

export const ETYPES = ['grunt', 'spit', 'brute', 'fly', 'maw', 'thorn', 'jammer', 'cogg', 'king'];
export const ENEMY = {
  grunt: { hp: 4, speed: 4.3, r: 0.6, h: 1.3, dmg: 1, reach: 1.7, windup: 0.5, cd: 1.3 },
  spit: { hp: 3, speed: 3.2, r: 0.5, h: 1.6, dmg: 1, keep: 9, windup: 0.55, cd: 2.6 },
  brute: { hp: 14, speed: 2.6, r: 1.0, h: 2.3, dmg: 2, reach: 3.4, windup: 0.95, cd: 2.4 },
  fly: { hp: 2, speed: 5.5, r: 0.5, h: 0.9, dmg: 1, hover: 2.3, cd: 3.2 },
  maw: { hp: 70, speed: 3.0, r: 1.7, h: 3.6, dmg: 2, boss: true, moves: ['slam', 'charge', 'slam'], cd: 2.6 },
  thorn: { hp: 85, speed: 2.4, r: 1.7, h: 3.4, dmg: 2, boss: true, moves: ['volley', 'summon', 'charge', 'volley'], cd: 2.4 },
  jammer: { hp: 100, speed: 4.0, r: 1.6, h: 2.6, dmg: 2, boss: true, hover: 1.6, moves: ['volley', 'slam', 'volley', 'charge'], cd: 2.2 },
  cogg: { hp: 120, speed: 3.2, r: 1.8, h: 3.8, dmg: 2, boss: true, moves: ['charge', 'slam', 'summon', 'volley', 'slam'], cd: 2.0 },
  king: { hp: 170, speed: 3.6, r: 1.6, h: 4.2, dmg: 2, boss: true, hover: 0.6, moves: ['volley', 'slam', 'blink', 'charge', 'summon', 'volley', 'slam'], cd: 1.8 },
};
// state codes sent over the network
export const ST = { spawn: 0, move: 1, windup: 2, recover: 3, stun: 4, charge: 5, cast: 6 };

// body materials are per-enemy so the white hit-flash never leaks onto other enemies
const shade = () => cmat(0x1b1228, { rough: 0.35, metal: 0.35, nocache: true }), shade2 = () => cmat(0x2c1c40, { rough: 0.5, metal: 0.2, nocache: true }), eyeM = () => glow(0xff3a96, 2.6);
const Gp = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p && p.add(g); return g; };

export function buildEnemy(type, accent = 0xff3a96) {
  const g = Gp(), body = Gp(g), A = shade(), B = shade2(), E = eyeM(), acc = glow(accent, 2.2), r = { g, body, type, t: Math.random() * 9, flash: 0 };
  const limb = (x, y, len, rad, m, endR) => { const p = Gp(body, x, y, 0); mesh(GEO.cap(rad, len - rad * 2), m, p, 0, -len / 2, 0); if (endR) mesh(GEO.sph(endR, 10), m, p, 0, -len, 0); return p; };
  if (type === 'grunt') {
    mesh(GEO.sph(0.5, 16), A, body, 0, 0.72, 0, 1, 0.95, 0.9); for (const s of [-1, 1]) { const h = mesh(GEO.cone(0.11, 0.36, 8), B, body, s * 0.26, 1.24, 0); h.rotation.z = -s * 0.5; mesh(GEO.sph(0.085, 8), E, body, s * 0.17, 0.84, 0.42); }
    mesh(GEO.rbox(0.36, 0.05, 0.05, 0.02), E, body, 0, 0.58, 0.44);
    r.armL = limb(-0.5, 0.86, 0.5, 0.09, B, 0.14); r.armR = limb(0.5, 0.86, 0.5, 0.09, B, 0.14); r.legL = limb(-0.2, 0.36, 0.34, 0.1, B); r.legR = limb(0.2, 0.36, 0.34, 0.1, B);
  } else if (type === 'spit') {
    mesh(GEO.cone(0.46, 1.3, 12), A, body, 0, 0.75, 0); r.eye = mesh(GEO.sph(0.3, 16), E, body, 0, 1.32, 0.12);
    r.frill = mesh(GEO.tor(0.42, 0.06, 14), B, body, 0, 1.22, 0); r.frill.rotation.x = Math.PI / 2; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; mesh(GEO.cone(0.07, 0.3, 6), B, r.frill, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0).rotation.z = a - Math.PI / 2; }
  } else if (type === 'brute') {
    mesh(GEO.rbox(1.4, 1.25, 1.0, 0.25), A, body, 0, 1.3, 0); mesh(GEO.rbox(0.5, 0.42, 0.5, 0.12), B, body, 0, 2.08, 0.1); for (const s of [-1, 1]) { mesh(GEO.sph(0.07, 8), E, body, s * 0.12, 2.1, 0.36); mesh(GEO.cone(0.16, 0.5, 6), B, body, s * 0.62, 2.0, 0).rotation.z = -s * 0.4; }
    mesh(GEO.rbox(0.7, 0.08, 0.06, 0.02), acc, body, 0, 1.45, 0.51); mesh(GEO.rbox(0.4, 0.08, 0.06, 0.02), acc, body, 0, 1.15, 0.51);
    r.armL = limb(-0.95, 1.7, 1.0, 0.2, B, 0.4); r.armR = limb(0.95, 1.7, 1.0, 0.2, B, 0.4); r.legL = limb(-0.4, 0.7, 0.66, 0.2, B); r.legR = limb(0.4, 0.7, 0.66, 0.2, B);
  } else if (type === 'fly') {
    mesh(GEO.sph(0.4, 14), A, body, 0, 0.45, 0); mesh(GEO.sph(0.16, 10), E, body, 0, 0.5, 0.32); r.wings = [];
    for (const s of [-1, 1]) { const w = Gp(body, s * 0.3, 0.55, 0); const m = mesh(GEO.cone(0.36, 1.0, 3), B, w, s * 0.5, 0, 0, 1, 1, 0.12); m.rotation.z = -s * Math.PI / 2; r.wings.push(w); }
  } else {
    // bosses
    const big = (geo, m, x, y, z, sx = 1, sy = sx, sz = sx) => mesh(geo, m, body, x, y, z, sx, sy, sz);
    if (type === 'maw' || type === 'cogg') {
      const metal = type === 'cogg' ? cmat(0x5a5e68, { rough: 0.3, metal: 0.9 }) : cmat(0x2a2024, { rough: 0.9, flat: true });
      big(type === 'cogg' ? GEO.rbox(2.6, 2.2, 1.8, 0.3) : GEO.ico(1.5, 1), metal, 0, 2.2, 0); big(GEO.rbox(0.9, 0.7, 0.8, 0.18), A, 0, 3.6, 0.2);
      for (const s of [-1, 1]) { big(GEO.sph(0.13, 10), acc, s * 0.22, 3.65, 0.6); const hn = big(GEO.cone(0.26, 0.9, 6), B, s * 0.7, 3.9, 0); hn.rotation.z = -s * 0.6; }
      for (let i = 0; i < 4; i++) big(GEO.rbox(0.9 - i * 0.12, 0.1, 0.08, 0.03), acc, 0, 2.8 - i * 0.36, type === 'cogg' ? 0.93 : 1.3);
      r.armL = limb(-1.8, 3.0, 1.8, 0.34, B, 0.66); r.armR = limb(1.8, 3.0, 1.8, 0.34, B, 0.66); r.legL = limb(-0.7, 1.2, 1.15, 0.34, B); r.legR = limb(0.7, 1.2, 1.15, 0.34, B);
      if (type === 'cogg') { r.gear = Gp(body, 0, 2.6, -1.1); mesh(GEO.tor(1.3, 0.22, 18), cmat(0xc08a30, { rough: 0.3, metal: 0.95 }), r.gear); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; mesh(GEO.rbox(0.3, 0.42, 0.3, 0.05), cmat(0xc08a30, { rough: 0.3, metal: 0.95 }), r.gear, Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0).rotation.z = a; } }
      else for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; const sp = big(GEO.cone(0.3, 1.1, 5), B, Math.cos(a) * 1.1, 3.4, Math.sin(a) * 1.1 - 0.2); sp.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7); }
    } else if (type === 'thorn') {
      big(GEO.sph(1.4, 20), cmat(0x1f3a24, { rough: 0.7 }), 0, 1.6, 0, 1, 1.15, 1); r.petals = Gp(body, 0, 2.9, 0);
      for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; const p = mesh(GEO.cone(0.36, 1.5, 4), acc, r.petals, Math.cos(a) * 0.9, 0.2, Math.sin(a) * 0.9, 1, 1, 0.3); p.rotation.set(Math.sin(a) * 0.9, -a, -Math.cos(a) * 0.9); }
      big(GEO.sph(0.5, 14), E, 0, 3.0, 0.3); for (const s of [-1, 1]) big(GEO.sph(0.12, 8), E, s * 0.5, 2.2, 1.2);
      r.armL = limb(-1.5, 2.4, 2.0, 0.2, cmat(0x2f6a34, { rough: 0.7 }), 0.4); r.armR = limb(1.5, 2.4, 2.0, 0.2, cmat(0x2f6a34, { rough: 0.7 }), 0.4);
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; big(GEO.cone(0.22, 0.7, 5), B, Math.cos(a) * 1.3, 0.35, Math.sin(a) * 1.3); }
    } else if (type === 'jammer') {
      big(GEO.sph(1.1, 20), cmat(0x20243a, { rough: 0.2, metal: 0.9 }), 0, 1.6, 0); big(GEO.sph(0.5, 16), E, 0, 1.6, 0.8);
      r.rings = []; for (let i = 0; i < 2; i++) { const rg = Gp(body, 0, 1.6, 0); mesh(GEO.tor(1.7 + i * 0.4, 0.09, 30), acc, rg); r.rings.push(rg); }
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; const sp = big(GEO.cone(0.14, 1.0, 6), B, Math.cos(a) * 1.25, 1.6 + Math.sin(a) * 1.25, -0.2); sp.rotation.z = a - Math.PI / 2; }
    } else { // king
      const cloak = cmat(0x0d0818, { rough: 0.5, metal: 0.3 });
      const c = big(GEO.cone(1.5, 3.6, 10), cloak, 0, 1.9, 0); big(GEO.sph(0.62, 16), cmat(0xe8e4f0, { rough: 0.3 }), 0, 3.9, 0.1, 0.9, 1.1, 0.85);
      for (const s of [-1, 1]) { const e = big(GEO.rbox(0.26, 0.09, 0.05, 0.02), E, s * 0.2, 3.98, 0.6); e.rotation.z = s * 0.35; }
      r.crown = Gp(body, 0, 4.5, 0); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; mesh(GEO.cone(0.12, 0.7 + (i % 2) * 0.3, 4), cmat(0x241a3a, { rough: 0.2, metal: 0.9 }), r.crown, Math.cos(a) * 0.5, 0.2, Math.sin(a) * 0.5); mesh(GEO.oct(0.08), acc, r.crown, Math.cos(a) * 0.5, 0.7 + (i % 2) * 0.3, Math.sin(a) * 0.5); }
      r.hands = []; for (const s of [-1, 1]) { const h = Gp(body, s * 2.2, 2.8, 0.6); mesh(GEO.rbox(0.7, 0.9, 0.3, 0.12), cloak, h); for (let i = 0; i < 4; i++) mesh(GEO.cap(0.08, 0.3), cloak, h, -0.26 + i * 0.17, 0.62, 0); mesh(GEO.sph(0.16, 10), E, h, 0, 0, 0.18); r.hands.push(h); }
      r.aura = big(GEO.tor(2.0, 0.07, 36), acc, 0, 0.3, 0); r.aura.rotation.x = Math.PI / 2;
    }
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  r.mats = [A, B];
  r.anim = (st, dt, moving) => {
    r.t += dt; const t = r.t, w = Math.sin(t * 9) * (moving ? 0.7 : 0.08);
    let up = 0;
    if (st === ST.windup || st === ST.cast) up = 1; if (st === ST.recover) up = -0.4;
    if (r.legL) { r.legL.rotation.x = w; r.legR.rotation.x = -w; }
    if (r.armL) { r.armL.rotation.x = lerp(r.armL.rotation.x, up > 0 ? -2.7 : up < 0 ? 0.9 : -w, 0.25); r.armR.rotation.x = lerp(r.armR.rotation.x, up > 0 ? -2.7 : up < 0 ? 0.9 : w, 0.25); r.armL.rotation.z = up > 0 ? 0.35 : 0.12; r.armR.rotation.z = up > 0 ? -0.35 : -0.12; }
    if (r.eye) r.eye.scale.setScalar(st === ST.windup ? 1.5 + Math.sin(t * 30) * 0.1 : 1);
    if (r.frill) r.frill.rotation.z = t * 1.5;
    if (r.wings) r.wings.forEach((wg, i) => { wg.rotation.z = Math.sin(t * 22) * 0.7 * (i ? -1 : 1); });
    if (r.gear) r.gear.rotation.z = t * (st === ST.charge ? 9 : 2);
    if (r.petals) { r.petals.rotation.y = t * 0.8; r.petals.scale.setScalar(st === ST.windup || st === ST.cast ? 1.35 : 1); }
    if (r.rings) r.rings.forEach((rg, i) => { rg.rotation.x = t * (1.2 + i * 0.7); rg.rotation.y = t * (0.9 - i * 0.5); });
    if (r.crown) { r.crown.rotation.y = t * 0.7; r.hands.forEach((h, i) => { h.position.y = 2.8 + Math.sin(t * 2 + i * 2) * 0.3 + (up > 0 ? 1.2 : 0); h.rotation.z = Math.sin(t * 1.7 + i) * 0.2; }); r.aura.scale.setScalar(1 + Math.sin(t * 3) * 0.08); }
    body.position.y = Math.abs(Math.sin(t * 9)) * (moving ? 0.06 : 0) + (st === ST.spawn ? -0.2 : 0);
    body.scale.setScalar(st === ST.stun ? 0.94 : 1); body.rotation.z = st === ST.stun ? Math.sin(t * 20) * 0.08 : 0;
    body.rotation.x = st === ST.charge ? 0.35 : st === ST.windup ? -0.15 : 0;
    if (r.flash > 0) { r.flash -= dt; const f = r.flash > 0 ? 0.8 : 0; A.emissive.setRGB(f, f * 0.5, f * 0.7); B.emissive.setRGB(f, f * 0.5, f * 0.7); }
  };
  return r;
}

// ---------------- host-side AI ----------------
// ctx: { players:[{x,y,z,alive}], arena, strike(e,x,z,r,dmg), shoot(e,x,y,z,dx,dy,dz,sp,dmg), ring(e,x,y,z,sp,max,dmg), summon(arena,type,n), dt, list }
export function makeEnemy(id, type, x, y, z, arena, hpMul = 1) {
  const d = ENEMY[type];
  return { id, type, d, x, y, z, yaw: Math.random() * 6.28, hp: d.hp * hpMul, maxHp: d.hp * hpMul, st: ST.spawn, t: 0.7, cd: 0.6 + Math.random() * 1.2, kx: 0, kz: 0, stun: 0, slow: 0, arena, mv: 0, tx: x, tz: z, phase: Math.random() * 6.28, moving: false, by: y };
}
function nearest(e, players) { let b = null, bd = 1e9; for (const p of players) { if (!p.alive) continue; const d = (p.x - e.x) ** 2 + (p.z - e.z) ** 2; if (d < bd) { bd = d; b = p; } } return b ? { p: b, d: Math.sqrt(bd) } : null; }

export function stepEnemy(e, ctx) {
  const dt = ctx.dt, d = e.d, a = e.arena; e.moving = false;
  // knockback + stay inside the arena, always
  e.x += e.kx * dt; e.z += e.kz * dt; const kd = Math.exp(-6 * dt); e.kx *= kd; e.kz *= kd;
  if (e.slow > 0) e.slow -= dt; if (e.cd > 0) e.cd -= dt;
  const clampA = () => { e.x = Math.max(a.x0 + d.r, Math.min(a.x1 - d.r, e.x)); e.z = Math.max(a.z0 + d.r, Math.min(a.z1 - d.r, e.z)); };
  const baseY = a.y + (d.hover ? d.hover + Math.sin(ctx.time * 2 + e.phase) * 0.3 : 0);
  if (e.st !== ST.charge || !d.hover) e.y = lerp(e.y, baseY, Math.min(1, dt * 6));
  if (e.stun > 0) { e.stun -= dt; e.st = ST.stun; clampA(); if (e.stun <= 0) { e.st = ST.move; e.cd = Math.max(e.cd, 0.4); } return; }
  const near = nearest(e, ctx.players);
  const spd = d.speed * (e.slow > 0 ? 0.4 : 1) * (d.boss && e.hp < e.maxHp * 0.4 ? 1.3 : 1);
  const face = (tx, tz, k = 8) => { e.yaw = angLerp(e.yaw, Math.atan2(tx - e.x, tz - e.z), Math.min(1, dt * k)); };
  const go = (tx, tz, s) => { const dx = tx - e.x, dz = tz - e.z, l = Math.hypot(dx, dz); if (l > 0.05) { e.x += dx / l * s * dt; e.z += dz / l * s * dt; e.moving = true; } };
  e.t -= dt;
  switch (e.st) {
    case ST.spawn: if (e.t <= 0) e.st = ST.move; break;
    case ST.move: {
      if (!near) break; const p = near.p, dist = near.d; face(p.x, p.z);
      // keep a little space from other enemies
      for (const o of ctx.list) { if (o === e) continue; const dx = e.x - o.x, dz = e.z - o.z, l2 = dx * dx + dz * dz, rr = d.r + o.d.r; if (l2 < rr * rr && l2 > 1e-4) { const l = Math.sqrt(l2); e.x += dx / l * (rr - l) * 0.5; e.z += dz / l * (rr - l) * 0.5; } }
      if (d.boss) {
        if (dist > 5) go(p.x, p.z, spd);
        if (e.cd <= 0) { const mv = d.moves[e.mv++ % d.moves.length]; e.cur = mv; e.st = mv === 'charge' ? ST.windup : ST.cast; e.t = mv === 'charge' ? 0.9 : mv === 'slam' ? 0.8 : 0.7; if (mv === 'charge') { e.tx = p.x; e.tz = p.z; ctx.tele(e, 'line', p.x, p.z, e.t); } if (mv === 'slam') ctx.tele(e, 'ring', e.x, e.z, e.t, 4.5); }
      } else if (e.type === 'grunt' || e.type === 'brute') {
        const reach = e.type === 'brute' ? 2.6 : d.reach * 0.75;
        if (dist > reach) go(p.x, p.z, spd); else if (e.cd <= 0 && Math.abs(p.y - e.y) < 2.5) { e.st = ST.windup; e.t = d.windup; if (e.type === 'brute') ctx.tele(e, 'ring', e.x, e.z, e.t, d.reach); }
      } else if (e.type === 'spit') {
        if (dist < d.keep - 3) go(e.x * 2 - p.x, e.z * 2 - p.z, spd); else if (dist > d.keep + 3) go(p.x, p.z, spd); else go(e.x + Math.cos(e.yaw) * 3, e.z - Math.sin(e.yaw) * 3, spd * 0.5);
        if (e.cd <= 0 && dist < 22) { e.st = ST.windup; e.t = d.windup; }
      } else if (e.type === 'fly') {
        const ang = ctx.time * 0.9 + e.phase; go(p.x + Math.cos(ang) * 5, p.z + Math.sin(ang) * 5, spd);
        if (e.cd <= 0 && dist < 12) { e.st = ST.windup; e.t = 0.5; e.tx = p.x; e.tz = p.z; e.ty = p.y + 0.9; }
      }
      break;
    }
    case ST.windup: {
      if (near) face(e.cur === 'charge' || e.type === 'fly' ? e.tx : near.p.x, e.cur === 'charge' || e.type === 'fly' ? e.tz : near.p.z, 12);
      if (e.t > 0) break;
      if (d.boss || e.type === 'fly') { e.st = ST.charge; const dx = e.tx - e.x, dz = e.tz - e.z, l = Math.hypot(dx, dz) || 1; e.cvx = dx / l; e.cvz = dz / l; e.t = d.boss ? Math.min(1.6, (l + 6) / 17) : 0.9; e.cvy = e.type === 'fly' ? (e.ty - e.y) / 0.45 : 0; }
      else if (e.type === 'spit') { if (near) { const p = near.p, ox = e.x, oy = e.y + 1.3, oz = e.z, dx = p.x - ox, dy = p.y + 1.0 - oy, dz = p.z - oz, l = Math.hypot(dx, dy, dz) || 1; ctx.shoot(e, ox, oy, oz, dx / l, dy / l, dz / l, 10, d.dmg); } e.st = ST.recover; e.t = 0.5; e.cd = d.cd; }
      else { const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), br = e.type === 'brute'; ctx.strike(e, e.x + (br ? 0 : fx * 1.0), e.y, e.z + (br ? 0 : fz * 1.0), br ? d.reach : 1.5, d.dmg); e.st = ST.recover; e.t = br ? 1.0 : 0.5; e.cd = d.cd; }
      break;
    }
    case ST.charge: {
      const s = d.boss ? 17 : 12; e.x += e.cvx * s * dt; e.z += e.cvz * s * dt; if (e.type === 'fly') { e.y += e.cvy * dt * (e.t > 0.45 ? 1 : -1); } e.moving = true;
      if (e.t <= 0) { e.st = ST.recover; e.t = d.boss ? 1.1 : 0.4; e.cd = d.cd * (d.boss && e.hp < e.maxHp * 0.4 ? 0.7 : 1); }
      break;
    }
    case ST.cast: {
      if (near) face(near.p.x, near.p.z);
      if (e.t > 0) break; const low = e.hp < e.maxHp * 0.5;
      if (e.cur === 'slam') { ctx.ring(e, e.x, a.y, e.z, 9, 26, d.dmg); if (low) ctx.ringLater(e, 0.7, e.x, a.y, e.z, 9, 26, d.dmg); ctx.strike(e, e.x, e.y, e.z, 4.5, d.dmg); }
      else if (e.cur === 'volley') { const n = low ? 9 : 6, oy = e.y + d.h * 0.6; for (let i = 0; i < n; i++) { const an = e.yaw + (i - (n - 1) / 2) * (low ? 0.7 : 0.32); ctx.shoot(e, e.x + Math.sin(an) * 1.6, oy, e.z + Math.cos(an) * 1.6, Math.sin(an), -0.06 - (d.hover ? 0.12 : 0), Math.cos(an), 9, 1); } }
      else if (e.cur === 'summon') ctx.summon(a, e.type === 'thorn' ? 'fly' : 'grunt', low ? 4 : 3);
      else if (e.cur === 'blink') { ctx.blink(e); e.x = a.cx + (Math.random() - 0.5) * (a.x1 - a.x0 - 8); e.z = a.cz + (Math.random() - 0.5) * (a.z1 - a.z0 - 8); ctx.blink(e); e.cd = 0.3; }
      e.st = ST.recover; e.t = 0.8; if (e.cur !== 'blink') e.cd = d.cd * (low ? 0.7 : 1);
      break;
    }
    case ST.recover: if (e.t <= 0) e.st = ST.move; break;
    case ST.stun: e.st = ST.move; break;
  }
  clampA();
}

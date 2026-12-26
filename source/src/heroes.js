// The Spark Seven: original heroes, their stats, and their procedurally built, animated models.
import { THREE, RoundedBoxGeometry, cmat, glow, lerp } from './gfx.js';

export const HEROES = [
  { id: 'koa', name: 'Koa', title: 'The Ember Titan', color: 0xff7a2a, hp: 12, speed: 7.2, dmg: 2, range: 1.9, voice: 0, special: 'Ground Slam', morph: 'Titan Form', gauge: true,
    desc: 'A little lava-rock kid with a huge heart. Fills his Spark gauge, then grows into a towering titan.', line: 'Time to rock and rumble!' },
  { id: 'pip', name: 'Pip', title: 'The Storm Fox', color: 0x5ff0ff, hp: 8, speed: 9.6, dmg: 1.5, range: 1.6, voice: 1, special: 'Spin Dash', morph: 'Thunder Form', gauge: true,
    desc: 'Tiny, fluffy and faster than lightning. In Thunder Form every hit chains to nearby enemies.', line: 'Zip, zap, catch me if you can!' },
  { id: 'kiko', name: 'Kiko', title: 'The Ribbon Ninja', color: 0xb07aff, hp: 9, speed: 8.8, dmg: 2, range: 1.8, voice: 2, special: 'Ribbon Zip', morph: 'Shadow Form', gauge: true,
    desc: 'An acrobat with an enchanted ribbon. Zips to enemies in a blink and climbs faster than anyone.', line: 'Swift as silk, sharp as steel.' },
  { id: 'rae', name: 'Rae', title: 'The Jet Ace', color: 0xffb040, hp: 9, speed: 8.0, dmg: 1.5, range: 22, voice: 3, special: 'Rocket Swarm', morph: 'Overdrive', gauge: true, ranged: true, jet: true,
    desc: 'A pilot with a home-made jetpack. Hold jump to hover, and blast enemies from far away.', line: 'Wheels up! Let\u2019s fly!' },
  { id: 'prisma', name: 'Prisma', title: 'The Living Crystal', color: 0x60ffe0, hp: 10, speed: 8.0, dmg: 2, range: 1.9, voice: 4, special: 'Form Power', morph: 'Shift Form', forms: ['Flame', 'Frost', 'Stone'],
    desc: 'A crystal spirit with three shapes. Flame throws fire, Frost freezes, Stone shrugs off hits.', line: 'Many shapes, one light.' },
  { id: 'zipp', name: 'Zipp', title: 'The Scout Bot', color: 0x40d8ff, hp: 9, speed: 8.6, dmg: 1.5, range: 1.7, voice: 5, special: 'Stun Pulse', morph: 'Rocket-Skate Mode', toggle: true,
    desc: 'A speedy little robot who folds into a rocket skate and rams straight through trouble.', line: 'Zipp online! Try to keep up!' },
  { id: 'aegis', name: 'Aegis', title: 'The Guardian Mech', color: 0xffc030, hp: 14, speed: 6.8, dmg: 2.5, range: 2.0, voice: 6, special: 'Shield Dome', morph: 'Fortress Mode', toggle: true,
    desc: 'A gentle giant with an unbreakable shield. Converts into a rolling fortress with a cannon.', line: 'Stand behind me. Nothing gets through.' },
];

// ---------- geometry helpers (cached and shared between models) ----------
const GC = new Map();
function geo(key, make) { let g = GC.get(key); if (!g) { g = make(); g.userData.shared = true; GC.set(key, g); } return g; }
const sph = (r, s = 18) => geo('s' + r + s, () => new THREE.SphereGeometry(r, s, Math.max(8, s * 0.7 | 0)));
const cap = (r, h) => geo('c' + r + '_' + h, () => new THREE.CapsuleGeometry(r, Math.max(0.01, h), 6, 14));
const rbox = (w, h, d, r = 0.06) => geo('r' + w + h + d + r, () => new RoundedBoxGeometry(w, h, d, 3, r));
const cyl = (a, b, h, s = 16) => geo('y' + a + b + h + s, () => new THREE.CylinderGeometry(a, b, h, s));
const cone = (r, h, s = 12) => geo('n' + r + h + s, () => new THREE.ConeGeometry(r, h, s));
const ico = (r, d = 0) => geo('i' + r + d, () => new THREE.IcosahedronGeometry(r, d));
const oct = (r) => geo('o' + r, () => new THREE.OctahedronGeometry(r, 0));
const tor = (r, t, s = 20, a = 6.2832) => geo('t' + r + t + s + a, () => new THREE.TorusGeometry(r, t, 8, s, a));
export const GEO = { sph, cap, rbox, cyl, cone, ico, oct, tor };
const G = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p && p.add(g); return g; };
export function mesh(g, m, p, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; p && p.add(o); return o; }
const own = (color, e, ei) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.2, emissive: e ?? 0x000000, emissiveIntensity: ei ?? 1 });

function humanoid(o) {
  const g = G(), body = G(g);
  const hipY = o.hip ?? 0.62, shY = o.sh ?? 1.2, shX = o.shx ?? 0.34, hipX = o.hipx ?? 0.16;
  const torso = mesh(o.torsoGeo, o.torsoMat, body, 0, (hipY + shY) / 2 + (o.tdy || 0), 0);
  const head = G(body, 0, o.headY ?? 1.52, 0);
  if (o.headGeo) mesh(o.headGeo, o.headMat, head);
  const limb = (x, y, len, r, m, eg, em, ez = 0) => { const p = G(body, x, y, 0); mesh(cap(r, len - 2 * r), m, p, 0, -len / 2, 0); if (eg) mesh(eg, em, p, 0, -len, ez); return p; };
  const al = o.armLen ?? 0.6, ar = o.armR ?? 0.085, lr = o.legR ?? 0.1;
  const armL = limb(-shX, shY, al, ar, o.armMat, o.handGeo, o.handMat), armR = limb(shX, shY, al, ar, o.armMat, o.handGeo, o.handMat);
  const legL = limb(-hipX, hipY, hipY - 0.05, lr, o.legMat, o.footGeo, o.footMat, 0.06), legR = limb(hipX, hipY, hipY - 0.05, lr, o.legMat, o.footGeo, o.footMat, 0.06);
  return { g, body, torso, head, armL, armR, legL, legR, freq: o.freq ?? 11, swaps: [] };
}
function eyes(head, y, z, dx, r, m, pm) { for (const s of [-1, 1]) { mesh(sph(r, 10), m, head, s * dx, y, z); if (pm) mesh(sph(r * 0.55, 8), pm, head, s * dx, y, z + r * 0.62); } }

// shared limb animation; a = {t, run, air, atk, climb, climbMove, dash, hurt}
function animate(r, a) {
  const sw = Math.sin(a.t * r.freq) * 0.95 * a.run, ease = (k) => 1 - (1 - k) * (1 - k);
  let lL = sw, lR = -sw, aL = -sw * 0.8, aR = sw * 0.8, aLz = 0.08, aRz = -0.08, by = Math.abs(Math.cos(a.t * r.freq)) * 0.05 * a.run + Math.sin(a.t * 2.2) * 0.012, lean = 0.14 * a.run, tw = 0;
  if (a.air) { lL = 0.55; lR = -0.35; aL = -2.5; aR = -2.5; aLz = 0.35; aRz = -0.35; lean = 0.05; }
  if (a.climb) { const c = Math.sin(a.t * 9) * 0.5 * a.climbMove; aL = -2.7 + c; aR = -2.7 - c; lL = 0.6 - c; lR = 0.6 + c; lean = -0.1; by = 0; }
  if (a.dash) { lean = 0.75; aL = 1.0; aR = 1.0; lL = 0.4; lR = -0.6; }
  if (a.atk >= 0) { const k = ease(a.atk); aR = lerp(-2.7, 0.9, k); aRz = lerp(-0.5, 0.3, k); tw = lerp(-0.6, 0.5, k); if (a.atkIdx === 1) { aL = lerp(-2.7, 0.9, k); aLz = lerp(0.5, -0.3, k); tw = -tw; aR = -0.3; } if (a.atkIdx === 2) { aL = aR; aLz = -aRz; tw = 0; lean = lerp(-0.3, 0.5, k); } }
  if (a.hurt) { lean = -0.4; aL = -1.2; aR = -1.2; }
  r.legL.rotation.x = lL; r.legR.rotation.x = lR; r.armL.rotation.x = aL; r.armR.rotation.x = aR; r.armL.rotation.z = aLz; r.armR.rotation.z = aRz;
  r.body.position.y = by; r.body.rotation.x = lean; r.body.rotation.y = tw;
}

// ---------- the seven builders ----------
const BUILD = {
  koa() {
    const rock = cmat(0x3d3236, { rough: 0.9, flat: true }), rock2 = cmat(0x54434a, { rough: 0.9, flat: true }), lava = own(0xff7a1a, 0xff5a00, 1.8), eye = glow(0xffe070, 3);
    const r = humanoid({ hip: 0.42, sh: 0.98, shx: 0.42, hipx: 0.2, headY: 1.3, torsoGeo: ico(0.44, 1), torsoMat: rock, headGeo: ico(0.36, 1), headMat: rock2, armLen: 0.58, armR: 0.13, armMat: rock, handGeo: ico(0.2, 0), handMat: rock2, legR: 0.14, legMat: rock, footGeo: rbox(0.26, 0.16, 0.34, 0.05), footMat: rock2, freq: 10 });
    r.torso.scale.set(1, 0.95, 0.85);
    for (const [x, y, z, ry, w] of [[0, 0.78, 0.36, 0, 0.3], [-0.2, 0.62, 0.33, 0.5, 0.18], [0.22, 0.66, 0.32, -0.6, 0.2], [0, 0.7, -0.36, 0, 0.3]]) { const c = mesh(rbox(w, 0.05, 0.05, 0.02), lava, r.body, x, y, z); c.rotation.z = ry; }
    eyes(r.head, 0.02, 0.3, 0.14, 0.075, eye);
    r.flame = G(r.head, 0, 0.3, 0); for (const [x, z, s] of [[0, 0, 1], [-0.12, 0.02, 0.7], [0.12, -0.03, 0.75]]) mesh(cone(0.1, 0.34, 7), lava, r.flame, x, 0.12 * s, z, s);
    r.spikes = G(r.body, 0, 1.02, 0); for (const s of [-1, 1]) { const c = mesh(cone(0.13, 0.42, 5), rock2, r.spikes, s * 0.5, 0.14, 0); c.rotation.z = -s * 0.5; mesh(cone(0.07, 0.2, 5), lava, r.spikes, s * 0.5, 0.36, 0).rotation.z = -s * 0.5; }
    r.spikes.visible = false;
    r.setForm = (f) => { r.g.scale.setScalar(f ? 1.75 : 1); r.spikes.visible = !!f; lava.emissiveIntensity = f ? 3.2 : 1.8; r.armL.scale.setScalar(f ? 1.25 : 1); r.armR.scale.setScalar(f ? 1.25 : 1); };
    r.extra = (a) => { r.flame.scale.y = 1 + Math.sin(a.t * 17) * 0.18 + Math.sin(a.t * 31) * 0.1; };
    return r;
  },
  pip() {
    const fur = cmat(0xf6e9cf, { rough: 0.8 }), teal = cmat(0x2fb8b0, { rough: 0.7 }), dark = cmat(0x1c2030, { rough: 0.4 }), orb = own(0x9ff8ff, 0x30e8ff, 2.2), white = cmat(0xffffff);
    const r = humanoid({ hip: 0.34, sh: 0.72, shx: 0.24, hipx: 0.12, headY: 1.0, torsoGeo: cap(0.24, 0.2), torsoMat: fur, headGeo: sph(0.31), headMat: fur, armLen: 0.36, armR: 0.07, armMat: fur, handGeo: sph(0.085, 10), handMat: teal, legR: 0.085, legMat: fur, footGeo: rbox(0.16, 0.1, 0.24, 0.04), footMat: teal, freq: 15 });
    mesh(sph(0.2, 12), teal, r.body, 0, 0.6, -0.1, 1, 1.2, 0.8);
    for (const s of [-1, 1]) { const e = G(r.head, s * 0.2, 0.26, -0.02); e.rotation.z = -s * 0.35; mesh(cone(0.12, 0.36, 10), fur, e, 0, 0.14, 0); mesh(cone(0.07, 0.16, 10), teal, e, 0, 0.26, 0); (r.ears = r.ears || []).push(e); }
    mesh(sph(0.13, 12), white, r.head, 0, -0.08, 0.24, 1, 0.8, 1); mesh(sph(0.045, 8), dark, r.head, 0, -0.05, 0.36);
    eyes(r.head, 0.06, 0.25, 0.13, 0.07, dark); for (const s of [-1, 1]) mesh(sph(0.022, 6), white, r.head, s * 0.13 + 0.02, 0.09, 0.31);
    r.tail = G(r.body, 0, 0.42, -0.2); let p = r.tail; r.tailSeg = [];
    for (let i = 0; i < 4; i++) { const s = G(p, 0, 0.06, -0.15); mesh(sph(0.09 + i * 0.012, 10), i % 2 ? teal : fur, s); r.tailSeg.push(s); p = s; }
    r.orb = mesh(sph(0.13, 14), orb, p, 0, 0.1, -0.16);
    r.setForm = (f) => { orb.emissiveIntensity = f ? 5 : 2.2; r.orb.scale.setScalar(f ? 1.6 : 1); };
    r.extra = (a) => { r.tailSeg.forEach((s, i) => { s.rotation.x = 0.35 + Math.sin(a.t * 7 - i * 0.8) * 0.22; s.rotation.y = Math.sin(a.t * 5 - i) * 0.3 * (0.3 + a.run); }); r.ears.forEach((e, i) => { e.rotation.x = -0.25 * a.run + Math.sin(a.t * 3 + i) * 0.05; }); };
    r.g.scale.setScalar(0.92);
    return r;
  },
  kiko() {
    const suit = own(0xf1eff8), vio = own(0x7a4ae0, 0x000000, 1), dark = cmat(0x14121e, { rough: 0.3 }), eye = glow(0xe8d8ff, 3);
    const r = humanoid({ hip: 0.68, sh: 1.24, shx: 0.27, hipx: 0.13, headY: 1.5, torsoGeo: cap(0.2, 0.3), torsoMat: suit, headGeo: sph(0.25), headMat: suit, armLen: 0.58, armR: 0.065, armMat: suit, handGeo: sph(0.08, 10), handMat: vio, legR: 0.08, legMat: suit, footGeo: rbox(0.15, 0.1, 0.26, 0.04), footMat: vio, freq: 13 });
    mesh(tor(0.2, 0.05, 16), vio, r.body, 0, 0.78, 0).rotation.x = Math.PI / 2;
    const hood = mesh(geo('hood', () => new THREE.SphereGeometry(0.3, 18, 12, 0, 6.2832, 0, 2.0)), vio, r.head, 0, 0.02, -0.03); hood.rotation.x = -0.35;
    mesh(sph(0.2, 14), dark, r.head, 0, -0.01, 0.1, 1, 0.8, 0.75);
    for (const s of [-1, 1]) { const e = mesh(rbox(0.09, 0.03, 0.02, 0.01), eye, r.head, s * 0.08, 0.02, 0.25); e.rotation.z = s * 0.25; }
    r.scarf = []; let p = G(r.body, 0, 1.3, -0.16);
    for (let i = 0; i < 7; i++) { const s = G(p, 0, 0, i ? -0.2 : 0); mesh(rbox(0.16 - i * 0.012, 0.025, 0.22, 0.01), vio, s, 0, 0, -0.1); r.scarf.push(s); p = s; }
    r.setForm = (f) => { suit.color.set(f ? 0x1a1630 : 0xf1eff8); vio.color.set(f ? 0xff40c0 : 0x7a4ae0); vio.emissive.set(f ? 0xff20a0 : 0x000000); vio.emissiveIntensity = f ? 1.8 : 1; };
    r.extra = (a) => { r.scarf.forEach((s, i) => { s.rotation.x = (i ? 0.1 : -0.5 + a.run * 0.45 + (a.air ? 0.5 : 0)) + Math.sin(a.t * 8 - i * 0.9) * (0.08 + a.run * 0.12); s.rotation.y = Math.sin(a.t * 5 - i * 0.7) * 0.16; }); };
    return r;
  },
  rae() {
    const jacket = cmat(0xff8a2a, { rough: 0.7 }), skin = cmat(0xe6b48c, { rough: 0.7 }), cream = cmat(0xf4ead6, { rough: 0.5 }), navy = cmat(0x26324e, { rough: 0.8 }), brown = cmat(0x6a4226, { rough: 0.8 }), tealM = cmat(0x2fc0b0, { rough: 0.7 }), steel = cmat(0xb8c0c8, { rough: 0.3, metal: 0.9 }), lens = glow(0x7fd8ff, 1.6), dark = cmat(0x20242c), fl = own(0xffc040, 0xff8a10, 4);
    const r = humanoid({ hip: 0.64, sh: 1.18, shx: 0.3, hipx: 0.14, headY: 1.48, torsoGeo: rbox(0.5, 0.54, 0.34, 0.12), torsoMat: jacket, headGeo: sph(0.26), headMat: skin, armLen: 0.56, armR: 0.08, armMat: jacket, handGeo: sph(0.09, 10), handMat: brown, legR: 0.095, legMat: navy, footGeo: rbox(0.18, 0.14, 0.3, 0.05), footMat: brown, freq: 12 });
    const helm = mesh(geo('helm', () => new THREE.SphereGeometry(0.285, 18, 12, 0, 6.2832, 0, 1.75)), cream, r.head, 0, 0.02, -0.01); helm.rotation.x = -0.2;
    mesh(rbox(0.46, 0.13, 0.1, 0.04), dark, r.head, 0, 0.06, 0.2); for (const s of [-1, 1]) { const l = mesh(cyl(0.085, 0.085, 0.06, 14), lens, r.head, s * 0.11, 0.06, 0.25); l.rotation.x = Math.PI / 2; }
    mesh(sph(0.03, 6), dark, r.head, 0, -0.1, 0.24, 2.2, 0.5, 1);
    mesh(tor(0.17, 0.06, 14), tealM, r.body, 0, 1.24, 0.02).rotation.x = Math.PI / 2;
    r.pony = G(r.head, 0, -0.02, -0.26); mesh(sph(0.1, 10), brown, r.pony, 0, 0, 0); mesh(sph(0.075, 10), brown, r.pony, 0, -0.1, -0.08);
    const pack = G(r.body, 0, 0.95, -0.26); mesh(rbox(0.36, 0.4, 0.14, 0.05), steel, pack);
    r.flames = [];
    for (const s of [-1, 1]) { mesh(cyl(0.085, 0.085, 0.46, 12), cream, pack, s * 0.15, 0, -0.08); mesh(cone(0.085, 0.14, 12), jacket, pack, s * 0.15, 0.3, -0.08); mesh(cyl(0.06, 0.09, 0.1, 12), dark, pack, s * 0.15, -0.28, -0.08); const f = mesh(cone(0.075, 0.5, 8), fl, pack, s * 0.15, -0.58, -0.08); f.rotation.x = Math.PI; f.castShadow = false; r.flames.push(f); }
    r.halo = mesh(tor(0.42, 0.03, 24), glow(0x60c8ff, 3), pack, 0, 0.05, -0.1); r.halo.visible = false;
    r.setForm = (f) => { fl.color.set(f ? 0x80d0ff : 0xffc040); fl.emissive.set(f ? 0x2090ff : 0xff8a10); r.halo.visible = !!f; };
    r.extra = (a) => { const on = a.jet ? 1 : 0; r.flames.forEach((f, i) => { f.visible = on > 0; f.scale.y = 0.8 + Math.sin(a.t * 40 + i) * 0.25; }); r.pony.rotation.x = 0.3 * a.run + Math.sin(a.t * 9) * 0.1; r.halo.rotation.z = a.t * 3; };
    return r;
  },
  prisma() {
    const cr = new THREE.MeshStandardMaterial({ color: 0xff7a3a, roughness: 0.12, metalness: 0.35, emissive: 0xff3a00, emissiveIntensity: 0.9, flatShading: true }), core = own(0xffffff, 0xffffff, 2.5), eye = glow(0xffffff, 4);
    const g = G(), body = G(g);
    const torso = mesh(oct(0.36), cr, body, 0, 1.02, 0, 1, 1.45, 0.8); mesh(sph(0.1, 10), core, body, 0, 1.05, 0.2);
    const head = G(body, 0, 1.68, 0); mesh(ico(0.25, 0), cr, head); eyes(head, 0.02, 0.2, 0.09, 0.04, eye);
    const tail = mesh(cone(0.2, 0.62, 6), cr, body, 0, 0.36, 0); tail.rotation.x = Math.PI;
    const arm = (s) => { const p = G(body, s * 0.46, 1.22, 0); mesh(oct(0.14), cr, p, 0, -0.3, 0, 0.7, 2.3, 0.7); return p; };
    const armL = arm(-1), armR = arm(1), legL = G(body), legR = G(body);
    const ring = G(body, 0, 0.82, 0), shards = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832; shards.push(mesh(oct(0.08), cr, ring, Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62, 0.7, 1.6, 0.7)); }
    const halo = mesh(tor(0.34, 0.025, 28), glow(0xc8f4ff, 3), head, 0, 0.36, 0); halo.rotation.x = Math.PI / 2;
    const r = { g, body, torso, head, armL, armR, legL, legR, freq: 6, ring, halo, shards };
    const F = [[0xff7a3a, 0xff3a00, 1.0, 0.12], [0xa8ecff, 0x2890ff, 0.9, 0.05], [0x8f9c80, 0xc89020, 0.25, 0.75]];
    r.setForm = (f) => { const c = F[f] || F[0]; cr.color.set(c[0]); cr.emissive.set(c[1]); cr.emissiveIntensity = c[2]; cr.roughness = c[3]; halo.visible = f === 1; body.scale.set(f === 2 ? 1.22 : 1, f === 0 ? 1.06 : 1, f === 2 ? 1.22 : 1); shards.forEach((s) => s.scale.set(f === 2 ? 1.5 : 0.7, f === 0 ? 2.4 : 1.6, f === 2 ? 1.5 : 0.7)); r.form = f; };
    r.extra = (a) => { ring.rotation.y = a.t * (r.form === 2 ? 0.8 : 2.2); body.position.y = 0.14 + Math.sin(a.t * 2.6) * 0.07; legL.rotation.x = legR.rotation.x = 0; tail.rotation.z = Math.sin(a.t * 3) * 0.08; if (a.atk < 0 && !a.air) { armL.rotation.x = Math.sin(a.t * 2) * 0.15 - a.run * 0.5; armR.rotation.x = Math.sin(a.t * 2 + 1) * 0.15 - a.run * 0.5; } };
    r.setForm(0);
    return r;
  },
  zipp() {
    const shell = cmat(0xf4f8fb, { rough: 0.25, metal: 0.35 }), joint = cmat(0x2a3038, { rough: 0.4, metal: 0.7 }), cy = own(0x40d8ff, 0x20c0ff, 2.4), visor = cmat(0x0c1018, { rough: 0.1, metal: 0.8 });
    const r = humanoid({ hip: 0.62, sh: 1.14, shx: 0.3, hipx: 0.14, headY: 1.44, torsoGeo: cap(0.23, 0.2), torsoMat: shell, headGeo: sph(0.25), headMat: shell, armLen: 0.54, armR: 0.06, armMat: joint, handGeo: sph(0.09, 10), handMat: shell, legR: 0.07, legMat: joint, footGeo: rbox(0.17, 0.12, 0.3, 0.05), footMat: shell, freq: 14 });
    r.head.children[0].scale.set(1.08, 0.88, 1);
    mesh(rbox(0.4, 0.13, 0.12, 0.05), visor, r.head, 0, 0.02, 0.17); mesh(rbox(0.3, 0.04, 0.02, 0.01), cy, r.head, 0, 0.02, 0.235);
    mesh(cyl(0.012, 0.012, 0.22, 6), joint, r.head, 0.1, 0.3, 0); mesh(sph(0.04, 8), cy, r.head, 0.1, 0.42, 0);
    mesh(sph(0.07, 10), cy, r.body, 0, 0.98, 0.2, 1, 1, 0.5);
    for (const p of [r.armL, r.armR]) { mesh(cap(0.08, 0.14), shell, p, 0, -0.38, 0); mesh(sph(0.075, 8), cy, p, 0, 0, 0); }
    for (const p of [r.legL, r.legR]) { mesh(cap(0.09, 0.18), shell, p, 0, -0.38, 0); const w = mesh(cyl(0.07, 0.07, 0.05, 12), joint, p, 0, -0.6, -0.1); w.rotation.z = Math.PI / 2; }
    // alt form: rocket skate
    const alt = r.alt = G(r.g); alt.visible = false;
    mesh(rbox(0.62, 0.2, 1.5, 0.09), shell, alt, 0, 0.36, 0); mesh(rbox(0.5, 0.05, 1.2, 0.02), cy, alt, 0, 0.47, 0);
    const nose = mesh(cone(0.3, 0.5, 14), shell, alt, 0, 0.36, 0.95); nose.rotation.x = Math.PI / 2; nose.scale.set(1, 1, 0.38);
    mesh(sph(0.24), shell, alt, 0, 0.62, 0.42, 1.08, 0.85, 1); mesh(rbox(0.38, 0.12, 0.12, 0.05), visor, alt, 0, 0.63, 0.6); mesh(rbox(0.28, 0.035, 0.02, 0.01), cy, alt, 0, 0.63, 0.665);
    r.wheels = []; for (const [x, z] of [[-0.38, 0.4], [0.38, 0.4], [-0.38, -0.5], [0.38, -0.5]]) { const w = mesh(cyl(0.2, 0.2, 0.12, 18), joint, alt, x, 0.2, z); w.rotation.z = Math.PI / 2; mesh(cyl(0.1, 0.1, 0.13, 12), cy, w); r.wheels.push(w); }
    mesh(cyl(0.13, 0.17, 0.3, 14), joint, alt, 0, 0.42, -0.86).rotation.x = Math.PI / 2;
    r.jetF = mesh(cone(0.13, 0.7, 10), own(0x80e8ff, 0x20b0ff, 5), alt, 0, 0.42, -1.32); r.jetF.rotation.x = -Math.PI / 2; r.jetF.castShadow = false;
    r.setForm = (f) => { alt.visible = !!f; r.body.visible = !f; };
    r.extra = (a) => { if (alt.visible) { r.wheels.forEach((w) => { w.rotation.x += a.run * 0.6; }); r.jetF.scale.y = 0.4 + a.run * 0.9 + Math.sin(a.t * 50) * 0.15; alt.rotation.x = a.air ? -0.25 : 0; alt.position.y = Math.sin(a.t * 30) * 0.008; } };
    return r;
  },
  aegis() {
    const steel = cmat(0x34373e, { rough: 0.35, metal: 0.8 }), gold = cmat(0xe0a52a, { rough: 0.25, metal: 0.95 }), dark = cmat(0x1a1c20, { rough: 0.5, metal: 0.6 }), amber = own(0xffc040, 0xffa010, 2.6);
    const r = humanoid({ hip: 0.7, sh: 1.42, shx: 0.6, hipx: 0.24, headY: 1.78, torsoGeo: rbox(0.96, 0.84, 0.62, 0.12), torsoMat: steel, headGeo: rbox(0.36, 0.3, 0.36, 0.08), headMat: steel, armLen: 0.78, armR: 0.13, armMat: dark, handGeo: rbox(0.26, 0.26, 0.26, 0.07), handMat: steel, legR: 0.15, legMat: dark, footGeo: rbox(0.32, 0.2, 0.46, 0.07), footMat: steel, freq: 8.5 });
    mesh(rbox(0.5, 0.12, 0.06, 0.03), gold, r.body, 0, 1.3, 0.31); mesh(sph(0.14, 14), amber, r.body, 0, 1.06, 0.28, 1, 1, 0.5); mesh(tor(0.16, 0.035, 18), gold, r.body, 0, 1.06, 0.3);
    mesh(rbox(0.3, 0.05, 0.03, 0.01), amber, r.head, 0, 0.02, 0.185); mesh(rbox(0.1, 0.16, 0.3, 0.03), gold, r.head, 0, 0.2, -0.02);
    for (const s of [-1, 1]) { mesh(rbox(0.42, 0.3, 0.5, 0.1), steel, r.body, s * 0.62, 1.48, 0); mesh(rbox(0.44, 0.06, 0.52, 0.02), gold, r.body, s * 0.62, 1.62, 0); }
    for (const p of [r.armL, r.armR]) mesh(rbox(0.3, 0.36, 0.3, 0.07), steel, p, 0, -0.5, 0);
    for (const p of [r.legL, r.legR]) { mesh(rbox(0.32, 0.36, 0.34, 0.07), steel, p, 0, -0.42, 0.02); mesh(rbox(0.2, 0.08, 0.06, 0.02), gold, p, 0, -0.26, 0.19); }
    const sh = r.shield = G(r.armL, -0.2, -0.5, 0.12); const pl = mesh(cyl(0.6, 0.6, 0.08, 6), steel, sh); pl.rotation.z = Math.PI / 2; const rim = mesh(tor(0.58, 0.05, 6), gold, sh); rim.rotation.y = Math.PI / 2; mesh(sph(0.16, 12), amber, sh, -0.05, 0, 0, 0.4, 1, 1);
    const alt = r.alt = G(r.g); alt.visible = false;
    mesh(rbox(1.3, 0.5, 1.9, 0.12), steel, alt, 0, 0.62, 0); mesh(rbox(1.34, 0.07, 1.6, 0.02), gold, alt, 0, 0.9, 0);
    for (const s of [-1, 1]) { mesh(rbox(0.42, 0.5, 2.1, 0.16), dark, alt, s * 0.82, 0.3, 0); for (let i = 0; i < 5; i++) { const w = mesh(cyl(0.2, 0.2, 0.44, 12), steel, alt, s * 0.82, 0.24, -0.8 + i * 0.4); w.rotation.z = Math.PI / 2; } mesh(rbox(0.06, 0.08, 1.8, 0.02), amber, alt, s * 1.04, 0.5, 0); }
    r.turret = G(alt, 0, 1.08, -0.1); mesh(cyl(0.42, 0.5, 0.36, 8), steel, r.turret); mesh(rbox(0.3, 0.05, 0.03, 0.01), amber, r.turret, 0, 0.06, 0.44);
    r.barrel = mesh(cyl(0.11, 0.13, 1.1, 12), dark, r.turret, 0, 0.04, 0.8); r.barrel.rotation.x = Math.PI / 2; mesh(tor(0.13, 0.04, 12), gold, r.turret, 0, 0.04, 1.34);
    const blade = mesh(cyl(0.75, 0.75, 0.1, 6), steel, alt, 0, 0.62, 1.04); blade.rotation.x = Math.PI / 2; mesh(tor(0.72, 0.05, 6), gold, alt, 0, 0.62, 1.1);
    r.setForm = (f) => { alt.visible = !!f; r.body.visible = !f; };
    r.extra = (a) => { if (alt.visible) { r.barrel.position.z = 0.8 - (a.atk >= 0 ? (1 - a.atk) * 0.25 : 0); alt.position.y = Math.sin(a.t * 24) * 0.006 * a.run; } else r.shield.rotation.x = a.special ? -1.2 : 0; };
    r.g.scale.setScalar(1.08);
    return r;
  },
};

export function buildHero(idx) {
  const h = HEROES[idx], r = BUILD[h.id]();
  r.hero = h; r.form = 0;
  const sf = r.setForm; r.setForm = (f) => { if (r.form !== f || !r._init) { r._init = true; r.form = f; sf && sf(f); } };
  r.anim = (a) => { animate(r, a); r.extra && r.extra(a); };
  r.g.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
  return r;
}

// Karts: cosmetic styles (no stat differences), models, and arcade driving physics that keeps every kart on the road.
import { THREE, cmat, glow, lerp, clamp, damp, angLerp } from './gfx.js';
import { GEO, mesh, buildHero } from './heroes.js';

export const BODIES = ['Scout', 'Dart', 'Tank', 'Glider', 'Wedge'];
export const PAINTS = [0xff3b3b, 0xff8a1e, 0xffd21e, 0x5fdc3c, 0x1ec8a0, 0x28b4ff, 0x3c5aff, 0x8a4bff, 0xff4fc3, 0xf4f4f8, 0x2a2e38, 0xb0803a];
export const PAINT_NAMES = ['Cherry', 'Tangerine', 'Sunbeam', 'Lime', 'Jade', 'Sky', 'Royal', 'Grape', 'Bubblegum', 'Pearl', 'Midnight', 'Bronze'];
export const WHEELS = ['Classic', 'Glow Disc', 'Off-Road'];
export const TRAILS = [0xffa030, 0x40d8ff, 0xff4fc3, 0x7dff5a, 0xb07aff, 0xffffff];
export const TRAIL_NAMES = ['Flame', 'Ice', 'Candy', 'Lime', 'Plasma', 'Star'];

export const MAXSPEED = 34;
const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const G = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p && p.add(g); return g; };

export function buildKart(cfg, heroIdx, cheapShadow) {
  const g = G(), tilt = G(g), b = G(tilt);
  const paint = cmat(PAINTS[cfg.paint % 12], { paint: true }), acc = cmat(PAINTS[cfg.accent % 12], { paint: true }), dark = cmat(0x1c1e24, { rough: 0.6, metal: 0.4 }), chrome = cmat(0xd8dde4, { rough: 0.15, metal: 1 }), tc = TRAILS[cfg.trail % 6];
  const style = cfg.body % 5; let wy = 0.36, wr = 0.36, wx = 0.86, wzf = 0.95, wzr = -0.85, seatY = 0.5, seatZ = -0.25;
  const R = GEO.rbox;
  if (style === 0) { // Scout: classic open kart
    mesh(R(1.5, 0.26, 2.5, 0.1), paint, b, 0, 0.42, 0); mesh(R(0.9, 0.3, 0.9, 0.12), paint, b, 0, 0.6, 1.0); mesh(R(1.56, 0.1, 0.3, 0.04), acc, b, 0, 0.42, 1.32);
    for (const s of [-1, 1]) mesh(R(0.3, 0.28, 1.2, 0.1), acc, b, s * 0.72, 0.56, -0.1);
    mesh(R(0.9, 0.5, 0.5, 0.12), dark, b, 0, 0.72, -0.98); for (const s of [-1, 1]) mesh(GEO.cyl(0.07, 0.09, 0.5, 10), chrome, b, s * 0.3, 0.8, -1.3).rotation.x = Math.PI / 2;
  } else if (style === 1) { // Dart: long-nosed racer with wings
    wx = 0.9; wzf = 1.2; wzr = -0.95; seatZ = -0.35;
    mesh(R(0.9, 0.3, 2.2, 0.12), paint, b, 0, 0.46, -0.2); const n = mesh(GEO.cone(0.4, 1.5, 10), paint, b, 0, 0.44, 1.5, 1, 1, 0.6); n.rotation.x = Math.PI / 2;
    mesh(R(1.9, 0.07, 0.42, 0.03), acc, b, 0, 0.3, 1.9); mesh(R(1.7, 0.07, 0.4, 0.03), acc, b, 0, 1.05, -1.25); for (const s of [-1, 1]) mesh(R(0.07, 0.6, 0.36, 0.02), acc, b, s * 0.6, 0.78, -1.25);
    for (const s of [-1, 1]) mesh(R(0.36, 0.3, 1.0, 0.1), paint, b, s * 0.62, 0.48, -0.3); mesh(R(0.5, 0.36, 0.5, 0.1), dark, b, 0, 0.74, -0.9);
  } else if (style === 2) { // Tank: chunky monster truck
    wr = 0.5; wy = 0.5; wx = 0.95; wzf = 1.0; wzr = -0.95; seatY = 0.86;
    mesh(R(1.6, 0.6, 2.5, 0.16), paint, b, 0, 0.82, 0); mesh(R(1.3, 0.3, 1.0, 0.12), acc, b, 0, 1.2, 0.72); mesh(R(1.7, 0.2, 0.26, 0.06), chrome, b, 0, 0.62, 1.36);
    for (const s of [-1, 1]) { mesh(GEO.sph(0.13, 10), glow(0xfff0b0, 2.5), b, s * 0.55, 0.92, 1.26); mesh(GEO.cyl(0.08, 0.08, 0.7, 10), chrome, b, s * 0.7, 1.4, -1.0); }
    mesh(R(1.5, 0.12, 0.8, 0.04), dark, b, 0, 1.16, -0.86);
  } else if (style === 3) { // Glider: hover pod, no wheels
    wr = 0; seatY = 0.56;
    mesh(GEO.sph(1, 24), paint, b, 0, 0.6, 0, 0.85, 0.34, 1.45); mesh(R(2.3, 0.08, 0.7, 0.03), acc, b, 0, 0.58, -0.5); for (const s of [-1, 1]) { mesh(GEO.sph(0.3, 14), acc, b, s * 1.12, 0.58, -0.5, 1, 0.6, 1.8); mesh(GEO.sph(0.2, 12), glow(tc, 2.5), b, s * 1.12, 0.4, -0.5, 1, 0.3, 1.6); }
    mesh(GEO.sph(0.5, 14), glow(tc, 1.6, 0.8), b, 0, 0.32, 0, 1.3, 0.2, 2.2); const f = mesh(R(0.08, 0.6, 0.7, 0.02), acc, b, 0, 1.0, -1.15); f.rotation.x = -0.4;
  } else { // Wedge: retro wedge car with spoiler
    wx = 0.88; wzf = 1.05; wzr = -0.9; seatZ = -0.2;
    const w = mesh(R(1.56, 0.34, 2.7, 0.1), paint, b, 0, 0.5, 0.05); const hood = mesh(R(1.5, 0.2, 1.3, 0.08), paint, b, 0, 0.6, 0.86); hood.rotation.x = 0.16;
    mesh(R(1.3, 0.34, 0.9, 0.1), dark, b, 0, 0.82, -0.72); mesh(R(1.7, 0.07, 0.36, 0.03), acc, b, 0, 1.12, -1.28); for (const s of [-1, 1]) { mesh(R(0.08, 0.3, 0.3, 0.02), acc, b, s * 0.6, 0.96, -1.28); mesh(R(0.3, 0.1, 0.05, 0.02), glow(0xfff0b0, 2.5), b, s * 0.52, 0.56, 1.41); }
    mesh(R(1.6, 0.06, 2.3, 0.02), acc, b, 0, 0.34, 0.05);
  }
  // wheels
  const wheels = [];
  if (wr > 0) for (const [x, z, front] of [[-wx, wzf, 1], [wx, wzf, 1], [-wx, wzr, 0], [wx, wzr, 0]]) {
    const piv = G(tilt, x, wy, z), wm = G(piv); const w = cfg.wheels % 3;
    const tire = mesh(GEO.cyl(wr, wr, w === 2 ? 0.44 : 0.34, 18), dark, wm); tire.rotation.z = Math.PI / 2;
    const rim = mesh(GEO.cyl(wr * 0.62, wr * 0.62, (w === 2 ? 0.44 : 0.34) + 0.02, w === 2 ? 6 : 14), w === 1 ? glow(tc, 2.2) : acc, wm); rim.rotation.z = Math.PI / 2;
    if (w === 2) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; mesh(GEO.rbox(0.44, 0.1, 0.14, 0.02), dark, wm, 0, Math.cos(a) * wr, Math.sin(a) * wr).rotation.x = a; }
    wheels.push({ piv, wm, front });
  }
  // steering wheel + seat + driver
  mesh(GEO.rbox(0.6, 0.5, 0.14, 0.05), dark, b, 0, seatY + 0.28, seatZ - 0.42);
  const sw = mesh(GEO.tor(0.17, 0.035, 14), dark, b, 0, seatY + 0.38, seatZ + 0.5); sw.rotation.x = -0.9;
  const drv = buildHero(heroIdx | 0); drv.setForm(0); drv.g.scale.multiplyScalar(0.62); drv.g.position.set(0, seatY - 0.38, seatZ); if (drv.legL) { drv.legL.visible = false; drv.legR.visible = false; } b.add(drv.g);
  drv.anim({ t: 0, run: 0, air: false, atk: -1, climb: false, dash: false }); drv.armL.rotation.x = -1.2; drv.armR.rotation.x = -1.2;
  // boost flames + shield bubble
  const flames = []; for (const s of [-1, 1]) { const f = mesh(GEO.cone(0.16, 1.1, 8), glow(tc, 4), b, s * 0.3, 0.62, -1.75); f.rotation.x = -Math.PI / 2; f.castShadow = false; f.visible = false; flames.push(f); }
  const shield = mesh(GEO.sph(1.9, 20), cmat(0x60e0ff, { e: 0x20b0ff, ei: 0.9, a: 0.22, nocache: true }), g, 0, 0.8, 0); shield.visible = false; shield.castShadow = false;
  // Other racers cast one simple blob shadow instead of one per part: far fewer draw calls on tablets.
  g.traverse((o) => { if (o.isMesh) o.castShadow = !cheapShadow && o !== shield; });
  if (cheapShadow) { const px = new THREE.Mesh(GEO.rbox(1.7, 0.7, 2.6, 0.2), SHADOW_ONLY); px.position.y = 0.6; px.castShadow = true; tilt.add(px); }
  const m = { g, tilt, b, wheels, flames, shield, drv, style, tc, t: 0 };
  m.update = (k, dt) => {
    m.t += dt; g.position.set(k.x, k.y + (k.hop > 0 ? Math.sin(k.hop / 0.28 * Math.PI) * 0.5 : 0), k.z);
    const spin = k.spinT > 0 ? (1.1 - k.spinT) * 12 : 0;
    g.rotation.set(0, k.yaw + k.drift * 0.38 * Math.min(1, k.driftT * 4) + spin, 0);
    tilt.rotation.x = damp(tilt.rotation.x, -k.pitch, 8, dt); tilt.rotation.z = damp(tilt.rotation.z, k.steer * 0.1 * Math.min(1, Math.abs(k.speed) / 15) + k.drift * 0.1, 8, dt);
    b.position.y = style === 3 ? 0.18 + Math.sin(m.t * 5) * 0.05 : Math.sin(m.t * 38) * 0.006 * Math.min(1, Math.abs(k.speed) / 10);
    for (const w of wheels) { w.wm.rotation.x += k.speed * dt / 0.36; if (w.front) w.piv.rotation.y = -k.steer * 0.42; }
    const bo = k.boostT > 0; for (const f of flames) { f.visible = bo; if (bo) f.scale.set(1, 0.8 + Math.sin(m.t * 60) * 0.3, 1); }
    shield.visible = k.shield > 0; if (shield.visible) shield.material.opacity = 0.18 + Math.sin(m.t * 6) * 0.06;
    drv.armL.rotation.z = 0.2 - k.steer * 0.3; drv.armR.rotation.z = -0.2 - k.steer * 0.3; drv.head.rotation.y = -k.steer * 0.3;
  };
  return m;
}

export function newKartState() { return { x: 0, y: 0, z: 0, yaw: 0, mAng: 0, speed: 0, steer: 0, drift: 0, driftT: 0, driftLvl: 0, boostT: 0, spinT: 0, inv: 0, shield: 0, item: null, idx: 0, frac: 0, lat: 0, lap: 0, stage: 0, prog: 0, finished: false, finishTime: 0, hop: 0, pitch: 0, onWall: false, wrongT: 0, stuckT: 0, mul: 1 }; }

// Find the nearest centre-line sample near the kart's last known one. Searching only a window keeps
// crossing sections (bridges) from confusing which piece of road the kart is on.
export function locate(k, T, back = 10, fwd = 18) {
  const N = T.n; let bi = k.idx, bd = 1e12;
  for (let o = -back; o <= fwd; o++) { const i = ((k.idx + o) % N + N) % N, dx = k.x - T.px[i], dz = k.z - T.pz[i], d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
  const dx = k.x - T.px[bi], dz = k.z - T.pz[bi];
  k.lat = dx * T.rx[bi] + dz * T.rz[bi];
  const al = (dx * T.tx[bi] + dz * T.tz[bi]) / T.step;
  const prev = k.idx; k.idx = bi; k.frac = clamp(al, -0.5, 0.5);
  return bi - prev;
}

// ctrl: { steer:-1..1 (right positive), accel:0..1, brake:0..1, drift:bool }
export function stepKart(k, ctrl, dt, T, ev) {
  if (k.spinT > 0) { k.spinT -= dt; ctrl = NOCTRL; k.speed *= Math.exp(-2.2 * dt); k.drift = 0; k.driftT = 0; }
  if (k.inv > 0) k.inv -= dt; if (k.shield > 0) k.shield -= dt; if (k.hop > 0) k.hop -= dt;
  const boosting = k.boostT > 0; if (boosting) k.boostT -= dt;
  const maxS = MAXSPEED * k.mul * (boosting ? 1.36 : 1);
  if (ctrl.accel > 0.05 || boosting) k.speed += (boosting ? 46 : 19) * Math.max(ctrl.accel, boosting ? 1 : 0) * dt * clamp(1.25 - k.speed / maxS, 0.12, 1);
  else k.speed -= Math.sign(k.speed) * Math.min(Math.abs(k.speed), 7 * dt);
  if (ctrl.brake > 0.05) k.speed -= 34 * ctrl.brake * dt;
  if (k.speed > maxS) k.speed = damp(k.speed, maxS, 2.5, dt); if (k.speed < -11) k.speed = -11;
  k.steer = damp(k.steer, ctrl.steer, 9, dt);
  const sf = Math.abs(k.speed) / (Math.abs(k.speed) + 7), rate = 1.75 * sf * (k.speed < 0 ? -1 : 1);
  // drifting: hop, slide, charge a mini-turbo, release to boost
  if (ctrl.drift && !k.drift && !k.driftLock && Math.abs(ctrl.steer) > 0.25 && k.speed > 15 && k.spinT <= 0) { k.drift = Math.sign(ctrl.steer); k.driftT = 0; k.driftLvl = 0; k.hop = 0.28; ev && ev('hop', k); }
  k.driftLock = ctrl.drift && !k.drift ? k.driftLock : false; if (!ctrl.drift) k.driftLock = false;
  if (k.drift) {
    if (!ctrl.drift || k.speed < 11) {
      if (k.driftLvl > 0) { k.boostT = Math.max(k.boostT, [0, 0.7, 1.25, 1.9][k.driftLvl]); ev && ev('turbo', k); }
      k.drift = 0; k.driftT = 0; k.driftLvl = 0; k.driftLock = ctrl.drift;
    } else {
      const eff = k.drift * 0.72 + k.steer * 0.55; k.yaw -= eff * 1.75 * sf * dt;
      k.driftT += dt * (0.75 + 0.55 * Math.max(0, k.steer * k.drift));
      const lvl = k.driftT > 2.6 ? 3 : k.driftT > 1.6 ? 2 : k.driftT > 0.75 ? 1 : 0; if (lvl !== k.driftLvl) { k.driftLvl = lvl; ev && ev('charge', k); }
      k.mAng = angLerp(k.mAng, k.yaw, 1 - Math.exp(-2.6 * dt));
    }
  }
  if (!k.drift) { k.yaw -= k.steer * rate * dt; k.mAng = angLerp(k.mAng, k.yaw, 1 - Math.exp(-10 * dt)); }
  k.x += Math.sin(k.mAng) * k.speed * dt; k.z += Math.cos(k.mAng) * k.speed * dt;
  confine(k, T, dt, ev);
  const i = k.idx, j = (i + 1) % T.n, h = (i - 1 + T.n) % T.n;
  k.y = k.frac >= 0 ? lerp(T.py[i], T.py[j], k.frac) : lerp(T.py[i], T.py[h], -k.frac);
  k.pitch = Math.atan2(T.py[j] - T.py[h], T.step * 2);
}
const NOCTRL = { steer: 0, accel: 0, brake: 0, drift: false };

// Keep the kart between the barriers: clamp sideways position and slide along the wall.
export function confine(k, T, dt, ev) {
  locate(k, T);
  const lim = T.hw - 1.05, i = k.idx;
  if (Math.abs(k.lat) > lim) {
    const s = Math.sign(k.lat), over = k.lat - s * lim; k.x -= T.rx[i] * over; k.z -= T.rz[i] * over; k.lat = s * lim;
    const dx = Math.sin(k.mAng), dz = Math.cos(k.mAng), into = (dx * T.rx[i] + dz * T.rz[i]) * s * Math.sign(k.speed || 1);
    if (into > 0) {
      if (!k.onWall) { k.speed *= 1 - 0.45 * into; if (into > 0.3) ev && ev('wall', k); if (into > 0.55) { k.drift = 0; k.driftT = 0; k.driftLvl = 0; } }
      else k.speed *= 1 - Math.min(0.9, 0.9 * into * dt);
      const fw = dx * T.tx[i] + dz * T.tz[i] >= 0 ? 1 : -1, ta = Math.atan2(T.tx[i] * fw, T.tz[i] * fw);
      k.mAng = angLerp(k.mAng, ta, Math.min(1, 14 * dt)); k.yaw = angLerp(k.yaw, ta, Math.min(1, 5 * dt));
    }
    k.onWall = true;
  } else k.onWall = false;
}

// Adventure mode: co-op action platforming through the five realms.
// Each player simulates their own hero; the host simulates enemies and decides progress; everything else is events.
import { THREE, gfx, buildEnv, buildSea, Particles, glow, cmat, lerp, clamp, damp, angLerp, disposeScene } from './gfx.js';
import { HEROES, buildHero, GEO, mesh } from './heroes.js';
import { ENEMY, ETYPES, ST, buildEnemy, makeEnemy, stepEnemy } from './enemies.js';
import { buildLevel, REALMS } from './levels.js';
import { STORY } from './story.js';
import { input } from './input.js';
import { audio } from './audio.js';
import { net } from './net.js';
import { save } from './save.js';

const GRAV = 32, JUMP = 13.2, JUMP2 = 11.5;
const SPEC_CD = [6, 4, 4, 6, 5, 7, 9];
const dist2 = (ax, az, bx, bz) => (ax - bx) ** 2 + (az - bz) ** 2;

export class Adventure {
  constructor(app, idx, t0) {
    this.app = app; this.ui = app.ui; this.idx = idx; this.t0 = t0; this.time = 0;
    const scene = this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(62, 1, 0.1, gfx.q.far);
    const lv = this.lv = buildLevel(idx, scene); this.world = lv.world;
    this.env = buildEnv(scene, lv.th); this.sea = buildSea(scene, lv.th, lv.seaY); this.fx = new Particles(scene);
    this.enemies = new Map(); this.eid = 1; this.proj = []; this.eproj = []; this.rings = []; this.teles = []; this.hearts = new Map(); this.hid = 1; this.bubbles = []; this.later = [];
    this.remotes = new Map(); this.cp = 0; this.got = 0; this.dlg = null; this.done = false; this.paused = false; this.shake = 0; this.sendT = 0; this.snapT = 0; this.hudT = 0;
    this.camYaw = Math.PI; this.camPitch = 0.42; this.camIdle = 0; this.camT = new THREE.Vector3(); this.bossId = 0; this.bot = null; this.botIn = null; this.kills = 0;
    this.d = new THREE.Object3D();
    const me = net.me() || { hero: 0, id: 0 };
    this.me = this.makePlayer(me.hero | 0); this.placeAt(this.me, lv.spawn[net.id % 3]);
    this.camT.set(this.me.x, this.me.y + 1.5, this.me.z);
    // face along the first stretch of path
    this.me.yaw = 0; this.camYaw = 0;
    this.ui.advStart(REALMS[idx].name, lv.sparks.length);
    audio.music(REALMS[idx].music);
    input.setMode('adv', true);
    this.handlers();
    if (net.isHost) this.later.push({ t: 0.6, f: () => this.startDlg('intro') });
    this.ui.toast(REALMS[idx].name, 3.5);
  }

  // ------------------------------------------------------------------ players
  makePlayer(heroIdx) {
    const h = HEROES[heroIdx], rig = buildHero(heroIdx); this.scene.add(rig.g); rig.setForm(0);
    return { hero: h, heroIdx, rig, x: 0, y: 0, z: 0, hw: 0.38, h: 1.7, vx: 0, vy: 0, vz: 0, yaw: 0, grounded: false, coy: 0, jbuf: 0, jumps: 0, hp: h.hp, maxHp: h.hp, form: 0, gauge: 0, morph: false,
      atkT: 0, atkDur: 0.3, atkIdx: 0, combo: 0, hitDone: true, specCd: 0, specT: 0, specK: null, dashT: 0, dashCd: 0, dvx: 0, dvz: 0, inv: 1.5, dead: false, respawnT: 0, climb: null, cnx: 0, cnz: 0, fuel: 1.6, jet: false,
      gsolid: null, sx: 0, sy: 0, sz: 0, safeT: 0, hurtT: 0, tfCd: 0, ram: new Map(), spun: new Set(), jumpHeld: false,
      anim: { t: 0, run: 0, air: false, atk: -1, atkIdx: 0, climb: false, climbMove: 0, dash: false, hurt: false, jet: false, special: false } };
  }
  placeAt(p, s) { p.x = s.x; p.y = s.y + 0.02; p.z = s.z; p.vx = p.vy = p.vz = 0; p.sx = p.x; p.sy = p.y; p.sz = p.z; p.climb = null; p.gsolid = null; }
  vehicle(p) { return p.hero.toggle && p.form === 1; }
  speedOf(p) { const id = p.hero.id, f = p.form; let s = p.hero.speed; if (id === 'koa' && f) s *= 0.97; if (id === 'pip' && f) s *= 1.25; if (id === 'prisma' && f === 2) s *= 0.85; if (id === 'zipp' && f) s *= 1.8; if (id === 'aegis' && f) s *= 0.9; return s; }
  dmgMul(p) { const id = p.hero.id, f = p.form; return (id === 'koa' && f) || (id === 'kiko' && f) ? 2 : id === 'prisma' && f === 2 ? 1.5 : 1; }
  armor(p) { const id = p.hero.id, f = p.form; return (id === 'koa' && f) || (id === 'prisma' && f === 2) ? 0.5 : id === 'aegis' ? (f ? 0.4 : 0.8) : 1; }
  ranged(p) { const id = p.hero.id; return id === 'rae' || (id === 'prisma' && p.form === 0) || (id === 'aegis' && p.form === 1); }

  readInput() {
    if (this.botIn) return this.botIn;
    const o = this._in || (this._in = {}), lock = this.dlg || this.done || this.paused;
    const sy = Math.sin(this.camYaw), cy = Math.cos(this.camYaw), mx = lock ? 0 : input.mx, my = lock ? 0 : input.my;
    o.x = sy * my - cy * mx; o.z = cy * my + sy * mx;
    o.jump = !lock && input.pressed.jump; o.jumpHeld = !lock && input.down.jump; o.attack = !lock && (input.pressed.attack || (input.down.attack && this.ranged(this.me)));
    o.special = !lock && input.pressed.special; o.transform = !lock && input.pressed.transform; o.dash = !lock && input.pressed.dash;
    return o;
  }

  updateMe(dt) {
    const p = this.me, W = this.world, a = p.anim, id = p.hero.id;
    if (p.dead) { p.respawnT -= dt; if (p.respawnT <= 0) this.respawn(); return; }
    const I = this.readInput();
    // timers
    p.inv -= dt; p.specCd -= dt; p.dashCd -= dt; p.combo -= dt; p.hurtT -= dt; p.tfCd -= dt; p.jbuf -= dt;
    for (const [k, v] of p.ram) { if (v - dt <= 0) p.ram.delete(k); else p.ram.set(k, v - dt); }
    // gauge forms drain while active
    if (p.hero.gauge && p.form) { p.gauge -= dt * 100 / 14; if (p.gauge <= 0) { p.gauge = 0; this.setForm(p, 0); } }
    // riding a moving platform
    if (p.gsolid && p.gsolid.mover && p.grounded) { const m = p.gsolid; p.x += m.dx; p.z += m.dz; if (p.x + p.hw > m.x0 && p.x - p.hw < m.x1 && p.z + p.hw > m.z0 && p.z - p.hw < m.z1) p.y = m.y1; }
    W.depenetrate(p);

    let ix = I.x, iz = I.z; const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
    const want = il > 0.12, veh = this.vehicle(p), speed = this.speedOf(p);
    if (I.jump) p.jbuf = 0.14;
    p.jumpHeld = I.jumpHeld;

    // ---- transform ----
    if (I.transform && p.tfCd <= 0 && !p.climb) {
      if (p.hero.forms) { this.setForm(p, (p.form + 1) % 3); p.tfCd = 0.4; }
      else if (p.hero.toggle) { this.setForm(p, p.form ? 0 : 1); p.tfCd = 0.5; }
      else if (p.form) { this.setForm(p, 0); p.tfCd = 0.5; }
      else if (p.gauge >= 35) { this.setForm(p, 1); p.tfCd = 0.5; }
      else { this.ui.toast('Spark gauge not ready: hit enemies and collect sparks to fill it', 2); audio.sfx('back'); p.tfCd = 0.6; }
    }

    // ---- climbing ----
    if (p.climb) {
      const up = -(ix * p.cnx + iz * p.cnz), tx = -p.cnz, tz = p.cnx, lat = ix * tx + iz * tz, cs = id === 'kiko' ? 6.2 : 4.2;
      p.vx = p.vz = 0; p.vy = 0; p.yaw = Math.atan2(-p.cnx, -p.cnz);
      const r = W.move(p, tx * lat * cs * 0.7 * dt - p.cnx * 2 * dt, up * cs * dt, tz * lat * cs * 0.7 * dt - p.cnz * 2 * dt, false);
      a.climbMove = Math.min(1, Math.abs(up) + Math.abs(lat));
      if (r.ground && up < 0) p.climb = null;
      else if (!r.climb) { p.climb = null; if (up > 0.1) { p.vy = 8.5; p.vx = -p.cnx * 4.5; p.vz = -p.cnz * 4.5; p.jumps = 1; } }
      else if (p.jbuf > 0) { p.jbuf = 0; p.climb = null; p.vy = JUMP * 0.85; p.vx = p.cnx * 7; p.vz = p.cnz * 7; p.jumps = 1; p.yaw = Math.atan2(p.cnx, p.cnz); audio.sfx('jump'); }
      p.grounded = false; a.t += dt; a.climb = !!p.climb; a.run = 0; a.air = false; a.atk = -1; a.dash = false;
      return;
    }

    // ---- dash ----
    if (I.dash && p.dashCd <= 0 && p.dashT <= 0 && p.specT <= 0) {
      let dx = want ? ix : Math.sin(p.yaw), dz = want ? iz : Math.cos(p.yaw); const l = Math.hypot(dx, dz) || 1;
      p.dvx = dx / l * 17; p.dvz = dz / l * 17; p.dashT = 0.22; p.dashCd = id === 'kiko' && p.form ? 0.15 : 0.7; p.inv = Math.max(p.inv, 0.3); p.yaw = Math.atan2(dx, dz);
      audio.sfx('dash'); this.fx.emit(p.x, p.y + 0.8, p.z, p.hero.color, 10, { speed: 2, life: 0.35 });
    }
    // ---- attack ----
    if (I.attack && p.atkT <= 0 && p.specT <= 0 && p.dashT <= 0) this.startAttack(p, want, ix, iz);
    if (p.atkT > 0) {
      p.atkT -= dt; const ph = 1 - p.atkT / p.atkDur;
      if (!p.hitDone && ph >= 0.38) { p.hitDone = true; this.doAttack(p); }
      if (p.atkT <= 0) p.combo = 0.5;
    }
    // ---- special ----
    if (I.special && p.specCd <= 0 && p.specT <= 0) this.startSpecial(p);
    if (p.specT > 0) { p.specT -= dt; this.tickSpecial(p, dt); }

    // ---- movement ----
    const slow = p.atkT > 0 && !this.ranged(p) && !veh ? 0.45 : 1;
    if (p.dashT > 0) { p.dashT -= dt; p.vx = p.dvx; p.vz = p.dvz; p.vy = Math.min(p.vy, 0) * 0.2; }
    else if (p.specK !== 'zip' || p.specT <= 0) {
      const acc = (p.grounded ? (veh ? 30 : 60) : 26) * dt, tvx = ix * speed * slow, tvz = iz * speed * slow;
      p.vx += clamp(tvx - p.vx, -acc, acc); p.vz += clamp(tvz - p.vz, -acc, acc);
      if (want && p.atkT <= 0) p.yaw = angLerp(p.yaw, Math.atan2(ix, iz), 1 - Math.exp(-(veh ? 7 : 14) * dt));
    }
    // jumping
    p.coy = p.grounded ? 0.12 : p.coy - dt;
    if (p.jbuf > 0) {
      if (p.coy > 0) { p.vy = JUMP * (id === 'aegis' && p.form ? 0.8 : 1); p.jbuf = 0; p.coy = 0; p.jumps = 1; p.grounded = false; audio.sfx('jump'); this.fx.emit(p.x, p.y + 0.1, p.z, 0xffffff, 5, { speed: 1.5, life: 0.3, up: 0.5 }); }
      else if (p.jumps < 2) { p.vy = JUMP2; p.jbuf = 0; p.jumps = 2; audio.sfx('jump2'); this.fx.emit(p.x, p.y + 0.1, p.z, p.hero.color, 8, { speed: 2, life: 0.35, up: -1 }); }
    }
    if (!p.jumpHeld && p.vy > 5 && !p.grounded) p.vy -= 40 * dt; // short hop when the button is released early
    // jetpack hover (Rae)
    p.jet = false;
    if (p.hero.jet && !p.grounded && p.jumpHeld && p.jumps >= 2 && p.vy < 3 && (p.fuel > 0 || p.form)) { p.vy += 62 * dt; if (p.vy > 5.5) p.vy = 5.5; if (!p.form) p.fuel -= dt; p.jet = true; if (Math.random() < 0.5) this.fx.emit(p.x - Math.sin(p.yaw) * 0.3, p.y + 0.6, p.z - Math.cos(p.yaw) * 0.3, p.form ? 0x60c0ff : 0xffa030, 2, { speed: 1, up: -4, life: 0.3, grav: 0 }); }
    if (p.grounded) p.fuel = Math.min(1.6, p.fuel + dt * 2);
    p.vy -= GRAV * dt; if (p.vy < -38) p.vy = -38;

    const wasG = p.grounded, vyBefore = p.vy;
    const r = W.move(p, p.vx * dt, p.vy * dt, p.vz * dt);
    if (r.ground) { if (!wasG && vyBefore < -9) { audio.sfx('land'); this.fx.emit(p.x, p.y + 0.1, p.z, 0xcccccc, 6, { speed: 2, life: 0.3, up: 0.6 }); } p.grounded = true; p.vy = 0; p.jumps = 0; p.gsolid = r.gsolid; }
    else { p.grounded = false; if (p.vy > 0 || !wasG) p.gsolid = null; }
    if (r.ceil && p.vy > 0) p.vy = 0;
    if (r.wall) { if (r.wnx) p.vx = 0; if (r.wnz) p.vz = 0; }
    // start climbing when pushing into a climbable wall
    if (r.climb && want && !veh && p.dashT <= 0 && (ix * -r.wnx + iz * -r.wnz) > 0.35) { p.climb = r.climb; p.cnx = r.wnx; p.cnz = r.wnz; p.vx = p.vy = p.vz = 0; p.atkT = 0; }
    else if (r.climb && veh && want) { this.setForm(p, 0); }
    // vehicle ram
    if (veh && id === 'zipp' && Math.hypot(p.vx, p.vz) > 9) for (const e of this.enemies.values()) { if (p.ram.has(e.id)) continue; if (dist2(p.x, p.z, e.x, e.z) < (e.d.r + 1.0) ** 2 && Math.abs(e.y - p.y) < 2.5) { p.ram.set(e.id, 0.6); this.hitEnemy(e, 1.5, p.vx * 0.8, p.vz * 0.8, 0.3); } }
    // remember the last safe spot
    p.safeT -= dt;
    if (p.grounded && p.gsolid && !p.gsolid.mover && p.safeT <= 0) { p.safeT = 0.25; const s = p.gsolid; if (p.x > s.x0 + 0.5 && p.x < s.x1 - 0.5 && p.z > s.z0 + 0.5 && p.z < s.z1 - 0.5) { p.sx = p.x; p.sy = p.y; p.sz = p.z; } }
    if (p.y < W.killY + 6 || W.inHazard(p)) this.fell();
    // animation state
    a.t += dt; a.run = damp(a.run, p.grounded ? Math.min(1, Math.hypot(p.vx, p.vz) / 7) : 0, 12, dt); a.air = !p.grounded; a.climb = false; a.dash = p.dashT > 0 || (p.specK === 'spin' && p.specT > 0);
    a.atk = p.atkT > 0 ? 1 - p.atkT / p.atkDur : -1; a.atkIdx = p.atkIdx; a.hurt = p.hurtT > 0; a.jet = p.jet; a.special = p.specT > 0;
  }

  setForm(p, f) {
    if (p.form === f) return; p.form = f; p.rig.setForm(f);
    audio.sfx('transform'); this.fx.emit(p.x, p.y + 1, p.z, p.hero.color, 40, { speed: 6, life: 0.7, size: 0.5 }); this.shake = Math.max(this.shake, 0.25);
    if (p === this.me) { net.send('pfx', { k: 'tf', x: p.x, y: p.y, z: p.z, c: p.hero.color }); const nm = p.hero.forms ? p.hero.forms[f] + ' Form' : f ? p.hero.morph : p.hero.name; this.ui.toast(nm + '!', 1.4); if (f && !p.hero.forms) audio.speak(p.hero.voice, p.hero.morph + '!'); }
  }

  findTarget(p, maxD, cone, fx, fz) {
    let best = null, bs = 1e9;
    for (const e of this.enemies.values()) {
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz); if (d > maxD + e.d.r || Math.abs(e.y - p.y) > 9) continue;
      const dot = d < 0.01 ? 1 : (dx * fx + dz * fz) / d; if (dot < cone) continue;
      const s = d * (1.6 - dot); if (s < bs) { bs = s; best = e; }
    }
    return best;
  }

  startAttack(p, want, ix, iz) {
    const id = p.hero.id, rg = this.ranged(p);
    p.atkIdx = p.combo > 0 ? (p.atkIdx + 1) % 3 : 0; p.hitDone = false;
    p.atkDur = rg ? (id === 'rae' ? (p.form ? 0.14 : 0.26) : id === 'aegis' ? 0.5 : 0.3) : (p.atkIdx === 2 ? 0.4 : id === 'koa' || id === 'aegis' ? 0.33 : 0.27);
    p.atkT = p.atkDur;
    let fx = want ? ix : Math.sin(p.yaw), fz = want ? iz : Math.cos(p.yaw); const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
    // aim assist: prefer what the hero is facing; ranged heroes fall back to the nearest enemy in any direction
    const t = this.findTarget(p, rg ? 24 : 5.5, rg ? 0.2 : -0.2, fx, fz) || (rg ? this.findTarget(p, 16, -1, fx, fz) : null);
    if (t) p.yaw = Math.atan2(t.x - p.x, t.z - p.z); else if (want) p.yaw = Math.atan2(fx, fz);
    p.aim = t ? t.id : 0;
    if (!rg && p.grounded && !this.vehicle(p)) { p.vx += Math.sin(p.yaw) * 4; p.vz += Math.cos(p.yaw) * 4; }
    audio.sfx(rg ? 'shoot' : 'swing', 1, 0.8 + p.atkIdx * 0.15);
  }
  doAttack(p) {
    const id = p.hero.id, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), mul = this.dmgMul(p);
    if (this.ranged(p)) {
      const t = this.enemies.get(p.aim); let dx = fx, dy = 0, dz = fz; const oy = p.y + (id === 'aegis' ? 1.3 : 1.1), ox = p.x + fx * 0.8, oz = p.z + fz * 0.8;
      if (t) { dx = t.x - ox; dy = t.y + t.d.h * 0.5 - oy; dz = t.z - oz; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; }
      const sp = id === 'aegis' ? 26 : 34;
      this.fire(ox, oy, oz, dx * sp, dy * sp, dz * sp, { dmg: id === 'aegis' ? 3 : p.hero.dmg, c: id === 'prisma' ? 0xff7020 : p.hero.color, aoe: id === 'aegis' ? 2 : 0, size: id === 'aegis' ? 0.3 : 0.18 });
      return;
    }
    const big = p.atkIdx === 2, reach = (p.hero.range + (big ? 0.5 : 0)) * (id === 'koa' && p.form ? 1.6 : 1), spin = this.vehicle(p);
    const cx = p.x + (spin ? 0 : fx * reach * 0.55), cz = p.z + (spin ? 0 : fz * reach * 0.55), rr = spin ? 2.4 : reach * 0.75;
    let any = false;
    for (const e of this.enemies.values()) {
      if (dist2(cx, cz, e.x, e.z) > (rr + e.d.r) ** 2 || e.y > p.y + 3.2 || e.y + e.d.h < p.y - 1) continue;
      const kx = e.x - p.x, kz = e.z - p.z, kl = Math.hypot(kx, kz) || 1, kb = big ? 9 : 5;
      this.hitEnemy(e, p.hero.dmg * mul * (big ? 1.5 : 1), kx / kl * kb, kz / kl * kb, 0.15, id === 'prisma' && p.form === 1 ? 2.5 : 0); any = true;
      if (id === 'pip' && p.form) this.chain(e, 2);
    }
    this.fx.emit(cx, p.y + 1, cz, p.hero.color, any ? 10 : 4, { speed: 3, life: 0.25, size: 0.3 });
    if (any) this.shake = Math.max(this.shake, big ? 0.22 : 0.1);
  }
  chain(from, n) {
    let c = 0; for (const e of this.enemies.values()) { if (e === from || c >= n) continue; if (dist2(from.x, from.z, e.x, e.z) < 49) { c++; this.hitEnemy(e, 1, 0, 0, 0.3); this.bolt(from.x, from.y + 1, from.z, e.x, e.y + 1, e.z, 0x7ff8ff); } }
  }
  bolt(x0, y0, z0, x1, y1, z1, c) { for (let i = 0; i <= 8; i++) { const k = i / 8; this.fx.emit(lerp(x0, x1, k), lerp(y0, y1, k), lerp(z0, z1, k), c, 2, { speed: 0.6, life: 0.25, grav: 0, up: 0, size: 0.4 }); } audio.sfx('zap', 0.6); }

  hitEnemy(e, dmg, kx = 0, kz = 0, stun = 0, slow = 0) {
    e.rig.flash = 0.1; this.fx.emit(e.x, e.y + e.d.h * 0.6, e.z, 0xff6ab0, 8, { speed: 4, life: 0.35 }); audio.sfx('hit', 0.8, 0.9 + Math.random() * 0.3);
    const p = this.me; if (p.hero.gauge && !p.form) p.gauge = Math.min(100, p.gauge + 5);
    net.toHost('hit', { id: e.id, d: dmg, kx, kz, st: stun, sl: slow });
  }
  fire(x, y, z, vx, vy, vz, o) {
    const m = new THREE.Mesh(GEO.sph(o.size || 0.18, 8), glow(o.c, 3)); m.position.set(x, y, z); this.scene.add(m);
    this.proj.push({ x, y, z, vx, vy, vz, life: o.life || 1.4, dmg: o.dmg, c: o.c, aoe: o.aoe || 0, home: o.home || 0, grav: o.grav || 0, mine: o.mine !== false, m, stun: o.stun || 0, slow: o.slow || 0 });
    if (o.mine !== false) net.send('pj', [x, y, z, vx, vy, vz, o.c, o.life || 1.4, o.grav || 0, o.size || 0.18]);
  }

  startSpecial(p) {
    const id = p.hero.id; p.specCd = SPEC_CD[p.heroIdx]; p.spun.clear(); audio.sfx('special');
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    if (id === 'koa') { p.specK = 'slam'; p.specT = 0.28; if (p.grounded) p.vy = 7; }
    else if (id === 'pip') { p.specK = 'spin'; p.specT = 0.55; p.dvx = fx * 18; p.dvz = fz * 18; p.dashT = 0.55; p.inv = Math.max(p.inv, 0.7); }
    else if (id === 'kiko') { const t = this.findTarget(p, 16, -1, fx, fz); p.specK = 'zip'; p.specT = 0.3; if (t) { const dx = t.x - p.x, dz = t.z - p.z, l = Math.hypot(dx, dz) || 1, go = Math.max(0, l - t.d.r - 0.9); p.vx = dx / l * go / 0.2; p.vz = dz / l * go / 0.2; p.yaw = Math.atan2(dx, dz); this.bolt(p.x, p.y + 1, p.z, t.x, t.y + 1, t.z, 0xb07aff); } else { p.vx = fx * 40; p.vz = fz * 40; } p.vy = 1; p.inv = Math.max(p.inv, 0.45); }
    else if (id === 'rae') { p.specK = 'swarm'; p.specT = 0.5; p.swarmN = 0; }
    else if (id === 'prisma') {
      if (p.form === 0) { for (let i = -2; i <= 2; i++) { const a = p.yaw + i * 0.22; this.fire(p.x + Math.sin(a), p.y + 1.1, p.z + Math.cos(a), Math.sin(a) * 26, 0, Math.cos(a) * 26, { dmg: 2.5, c: 0xff6010, size: 0.28, aoe: 1.5 }); } }
      else if (p.form === 1) this.blast(p.x, p.y, p.z, 6.5, 1, 0, 0, 4, 0x80d8ff);
      else this.blast(p.x, p.y, p.z, 5.5, 3.5, 7, 1.6, 0, 0xd0a030);
      p.specK = 'cast'; p.specT = 0.3;
    }
    else if (id === 'zipp') { this.blast(p.x, p.y, p.z, 6.5, 1, 3, 2.6, 0, 0x40d8ff); p.specK = 'cast'; p.specT = 0.3; }
    else if (id === 'aegis') {
      if (p.form) { const t = this.findTarget(p, 26, -1, fx, fz); let dx = fx * 12, dz = fz * 12; if (t) { dx = t.x - p.x; dz = t.z - p.z; } this.fire(p.x, p.y + 1.6, p.z, dx / 1.0, 12, dz / 1.0, { dmg: 4, c: 0xffb020, aoe: 3.6, grav: 24, life: 2.2, size: 0.4 }); }
      else { const until = this.time + 5; this.addBubble(p.x, p.y, p.z, 4.2, until); net.send('bub', [p.x, p.y, p.z, 4.2, until]); this.blast(p.x, p.y, p.z, 3.4, 2, 9, 0.4, 0, 0xffc030); }
      p.specK = 'cast'; p.specT = 0.35;
    }
  }
  tickSpecial(p, dt) {
    const k = p.specK;
    if (k === 'slam' && p.specT <= 0) { const big = p.form; this.blast(p.x, p.y, p.z, big ? 6.5 : 4.2, big ? 5 : 3, 8, 0.6, 0, 0xff7a2a); this.shake = 0.5; audio.sfx('bighit'); }
    else if (k === 'spin') { for (const e of this.enemies.values()) { if (p.spun.has(e.id)) continue; if (dist2(p.x, p.z, e.x, e.z) < (e.d.r + 1.3) ** 2 && Math.abs(e.y - p.y) < 2.6) { p.spun.add(e.id); this.hitEnemy(e, 2.5, p.dvx * 0.4, p.dvz * 0.4, 0.4); if (p.form) this.chain(e, 2); } } this.fx.emit(p.x, p.y + 0.6, p.z, 0x5ff0ff, 2, { speed: 1.5, life: 0.3 }); }
    else if (k === 'zip' && p.specT <= 0.1 && !p.spun.has(-1)) { p.spun.add(-1); p.vx *= 0.1; p.vz *= 0.1; this.blast(p.x, p.y, p.z, 2.6, 3 * this.dmgMul(p), 6, 0.3, 0, 0xb07aff); }
    else if (k === 'swarm') { const n = Math.floor((0.5 - p.specT) / 0.09); while (p.swarmN < Math.min(5, n + 1)) { const i = p.swarmN++, a = p.yaw + (i - 2) * 0.5, t = this.findTarget(p, 28, -1, Math.sin(p.yaw), Math.cos(p.yaw)); this.fire(p.x, p.y + 1.5, p.z, Math.sin(a) * 12, 7, Math.cos(a) * 12, { dmg: 1.5, c: 0xffa030, home: t ? t.id : 0, life: 2.4, aoe: 1.6, size: 0.22 }); audio.sfx('shoot', 0.6, 1.3); } }
  }
  // area effect centred on (x,y,z): damages every enemy within r
  blast(x, y, z, r, dmg, kb, stun, slow, color) {
    for (const e of this.enemies.values()) { const d = Math.hypot(e.x - x, e.z - z); if (d > r + e.d.r || Math.abs(e.y - y) > 4.5) continue; const k = d || 1; this.hitEnemy(e, dmg, (e.x - x) / k * kb, (e.z - z) / k * kb, stun, slow); }
    this.ringFx(x, y, z, r, color); net.send('pfx', { k: 'ring', x, y, z, r, c: color });
  }
  ringFx(x, y, z, r, c) { for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283; this.fx.emit(x + Math.cos(a) * r * 0.3, y + 0.3, z + Math.sin(a) * r * 0.3, c, 1, { speed: 0.5, vx: Math.cos(a) * r * 2.4, vz: Math.sin(a) * r * 2.4, up: 0.6, life: 0.4, grav: 2, size: 0.55 }); } this.fx.emit(x, y + 0.5, z, c, 14, { speed: 5, life: 0.5, size: 0.5 }); }
  addBubble(x, y, z, r, until) { const m = new THREE.Mesh(GEO.sph(1, 24), cmat(0xffc030, { e: 0xffa010, ei: 0.8, a: 0.22, double: true, nocache: true })); m.position.set(x, y, z); m.scale.setScalar(r); this.scene.add(m); this.bubbles.push({ x, y, z, r, until, m }); audio.sfx('shield'); }

  hurt(dmg, fx, fz) {
    const p = this.me; if (p.dead || p.inv > 0 || this.dlg || this.done || this.god) return;
    for (const b of this.bubbles) if (dist2(p.x, p.z, b.x, b.z) < b.r * b.r) { this.fx.emit(p.x, p.y + 1, p.z, 0xffc030, 6, { speed: 3, life: 0.3 }); p.inv = 0.3; return; }
    p.hp -= dmg * this.armor(p); p.inv = 0.9; p.hurtT = 0.3; this.shake = Math.max(this.shake, 0.35); audio.sfx('hurt'); this.ui.flash();
    const dx = p.x - fx, dz = p.z - fz, l = Math.hypot(dx, dz) || 1; p.vx += dx / l * 9; p.vz += dz / l * 9; p.vy = Math.max(p.vy, 5); p.climb = null; p.dashT = 0;
    this.fx.emit(p.x, p.y + 1, p.z, 0xff4040, 12, { speed: 4, life: 0.4 });
    if (p.hp <= 0) this.die();
  }
  fell() {
    const p = this.me; if (p.dead) return; audio.sfx('hurt'); this.ui.flash();
    if (!this.god) p.hp -= 1; if (p.hp <= 0) { this.die(); return; }
    p.x = p.sx; p.y = p.sy + 0.05; p.z = p.sz; p.vx = p.vy = p.vz = 0; p.inv = 1.4; p.climb = null; p.dashT = 0; p.specT = 0; p.gsolid = null;
    this.fx.emit(p.x, p.y + 1, p.z, 0xffffff, 16, { speed: 3, life: 0.5 });
  }
  die() { const p = this.me; p.dead = true; p.hp = 0; p.respawnT = 3; p.rig.g.visible = false; if (p.form && !p.hero.forms) { p.form = 0; p.rig.setForm(0); } p.gauge = 0; this.fx.emit(p.x, p.y + 1, p.z, p.hero.color, 40, { speed: 6, life: 0.8, size: 0.5 }); audio.sfx('lose', 0.7); this.ui.toast('Knocked out! Back in a moment...', 2.6); }
  respawn() { const p = this.me, c = this.lv.cps[this.cp], k = net.id % 3; p.dead = false; p.hp = p.maxHp; p.inv = 2.5; p.rig.g.visible = true; this.placeAt(p, { x: c.x + (k - 1) * 1.6, y: c.y, z: c.z }); this.fx.emit(p.x, p.y + 1, p.z, 0xffffff, 30, { speed: 4, life: 0.6 }); audio.sfx('checkpoint'); }

  // ------------------------------------------------------------------ networking
  handlers() {
    const H = (t, f) => net.on(t, f);
    H('ps', (d, from) => { if (from === net.id) return; let r = this.remotes.get(from); if (!r) r = this.addRemote(from, d[7]); if (r.heroIdx !== d[7]) { this.scene.remove(r.rig.g); this.remotes.delete(from); r = this.addRemote(from, d[7]); } r.tx = d[0]; r.ty = d[1]; r.tz = d[2]; r.tyaw = d[3]; r.flags = d[4]; if (r.form !== d[5]) { r.form = d[5]; r.rig.setForm(d[5]); } r.hp = d[6]; r.last = this.time; });
    H('pj', (d) => this.fire(d[0], d[1], d[2], d[3], d[4], d[5], { c: d[6], life: d[7], grav: d[8], size: d[9], dmg: 0, mine: false }));
    H('pfx', (d) => { if (d.k === 'ring') { this.ringFx(d.x, d.y, d.z, d.r, d.c); audio.sfx('special', 0.5); } else if (d.k === 'tf') { this.fx.emit(d.x, d.y + 1, d.z, d.c, 40, { speed: 6, life: 0.7, size: 0.5 }); audio.sfx('transform', 0.5); } });
    H('bub', (d) => this.addBubble(d[0], d[1], d[2], d[3], d[4]));
    H('hit', (d) => { if (!net.isHost) return; const e = this.enemies.get(d.id); if (!e || !e.sim) return; const boss = e.d.boss; e.hp -= d.d; e.kx += d.kx * (boss ? 0.12 : 1); e.kz += d.kz * (boss ? 0.12 : 1); if (d.st && e.st !== ST.charge) e.stun = Math.max(e.stun, d.st * (boss ? 0.25 : 1)); if (d.sl) e.slow = Math.max(e.slow, d.sl); e.rig.flash = 0.1; if (e.hp <= 0) this.kill(e); });
    H('es', (d) => { if (net.isHost) return; this.onSnap(d); });
    H('ek', (d) => this.deathFx(d));
    H('estr', (d) => { this.fx.emit(d[0], d[1] + 0.6, d[2], 0xff3a96, 14, { speed: d[3] * 1.5, life: 0.35 }); audio.sfx(d[3] > 2.5 ? 'bighit' : 'swing', 0.7); if (d[3] > 2.5) this.shake = Math.max(this.shake, 0.3); const p = this.me; if (dist2(p.x, p.z, d[0], d[2]) < (d[3] + 0.4) ** 2 && Math.abs(p.y - d[1]) < 2.4) this.hurt(d[4], d[0], d[2]); });
    H('eshot', (d) => { const m = new THREE.Mesh(GEO.sph(0.26, 10), glow(0xff3a96, 3)); m.position.set(d[0], d[1], d[2]); this.scene.add(m); this.eproj.push({ x: d[0], y: d[1], z: d[2], vx: d[3] * d[6], vy: d[4] * d[6], vz: d[5] * d[6], dmg: d[7], life: 4.5, m }); audio.sfx('shoot', 0.4, 0.6); });
    H('ering', (d) => { const m = new THREE.Mesh(GEO.tor(1, 0.06, 48), glow(0xff3a60, 3)); m.rotation.x = Math.PI / 2; m.position.set(d[0], d[1] + 0.35, d[2]); this.scene.add(m); this.rings.push({ x: d[0], y: d[1], z: d[2], sp: d[3], max: d[4], dmg: d[5], t0: d[6], m, hit: false }); audio.sfx('boom', 0.8); this.shake = Math.max(this.shake, 0.4); });
    H('tele', (d) => this.addTele(d));
    H('arin', (d) => { if (!net.isHost) return; const a = this.lv.arenas[d.i]; if (a && a.state === 'idle') this.arenaStart(a); });
    H('ar', (d) => this.onArena(d));
    H('cp', (d) => this.setCp(d.i, false));
    H('sp', (d) => this.takeSpark(d.id, false));
    H('heart', (d) => { const m = new THREE.Mesh(GEO.sph(0.3, 12), glow(0xff5a8a, 2.4)); m.position.set(d[1], d[2], d[3]); this.scene.add(m); this.hearts.set(d[0], { id: d[0], x: d[1], y: d[2], z: d[3], m }); });
    H('hget', (d) => { const h = this.hearts.get(d.id); if (h) { this.scene.remove(h.m); this.hearts.delete(d.id); } });
    H('dlg', (d) => { this.dlg = { lines: STORY[this.idx][d.k], i: 0, k: d.k }; this.showLine(); });
    H('dn', (d) => { if (net.isHost && this.dlg && d.i === this.dlg.i) { const n = this.dlg.i + 1; net.all('di', { i: n >= this.dlg.lines.length ? -1 : n }); } });
    H('di', (d) => { if (!this.dlg) return; if (d.i < 0) { this.dlg = null; this.ui.say(null); audio.hush(); const f = this.dlgEnd; this.dlgEnd = null; if (net.isHost && f) f(); } else { this.dlg.i = d.i; this.showLine(); } });
    H('fin', () => { if (net.isHost && !this.finishing && this.lv.finish.on) { this.finishing = true; net.all('finfx', {}); this.dlgEnd = () => net.all('done', { time: this.time, kills: this.kills }); this.later.push({ t: 1.2, f: () => this.startDlg('outro') }); } });
    H('finfx', () => { const f = this.lv.finish; f.gem.visible = false; f.light.intensity = 0; this.fx.emit(f.x, f.y + 2.4, f.z, this.lv.th.accent, 80, { speed: 9, life: 1.2, size: 0.6 }); this.fx.emit(f.x, f.y + 2.4, f.z, 0xffffff, 50, { speed: 5, life: 1, size: 0.5 }); audio.sfx('win'); audio.stopMusic(); });
    H('done', (d) => { if (this.done) return; this.done = true; const total = this.lv.sparks.length; const s = save.data; s.realm = Math.max(s.realm, this.idx + 1); s.sparks[this.idx] = Math.max(s.sparks[this.idx] || 0, this.got); if (!s.bestTime[this.idx] || d.time < s.bestTime[this.idx]) s.bestTime[this.idx] = Math.round(d.time); save.write(); this.app.adventureDone({ idx: this.idx, time: d.time, sparks: this.got, total, kills: d.kills }); });
    net.onLeave = (id) => { const r = this.remotes.get(id); if (r) { this.scene.remove(r.rig.g); this.remotes.delete(id); this.ui.toast((r.name || 'A hero') + ' left the game', 2.5); } };
  }
  addRemote(id, heroIdx) { const rig = buildHero(heroIdx | 0); this.scene.add(rig.g); const pl = net.players.find((p) => p.id === id); const r = { id, heroIdx: heroIdx | 0, rig, x: 0, y: 0, z: 0, yaw: 0, tx: 0, ty: 0, tz: 0, tyaw: 0, flags: 0, form: 0, hp: 100, last: this.time, first: true, name: pl ? pl.name : 'Hero', atkPh: -1, anim: { t: 0, run: 0, air: false, atk: -1, atkIdx: 0, climb: false, climbMove: 1, dash: false, hurt: false, jet: false, special: false } }; this.remotes.set(id, r); return r; }
  sendState() {
    const p = this.me, a = p.anim;
    const fl = Math.round(a.run * 7) | (a.air ? 8 : 0) | (a.atk >= 0 ? 16 : 0) | (a.climb ? 32 : 0) | (a.dash ? 64 : 0) | (p.dead ? 128 : 0) | (a.jet ? 256 : 0) | (a.atkIdx << 9);
    net.send('ps', [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.yaw.toFixed(2), fl, p.form, Math.round(p.hp / p.maxHp * 100), p.heroIdx]);
  }
  updateRemotes(dt) {
    for (const r of this.remotes.values()) {
      if (r.first) { r.x = r.tx; r.y = r.ty; r.z = r.tz; r.yaw = r.tyaw; r.first = false; }
      const k = 1 - Math.exp(-14 * dt); r.x += (r.tx - r.x) * k; r.y += (r.ty - r.y) * k; r.z += (r.tz - r.z) * k; r.yaw = angLerp(r.yaw, r.tyaw, k);
      const f = r.flags, a = r.anim; a.t += dt; a.run = (f & 7) / 7; a.air = !!(f & 8); a.climb = !!(f & 32); a.dash = !!(f & 64); a.jet = !!(f & 256); a.atkIdx = (f >> 9) & 3;
      if (f & 16) { r.atkPh = r.atkPh < 0 ? 0 : Math.min(1, r.atkPh + dt / 0.3); } else r.atkPh = -1; a.atk = r.atkPh;
      r.dead = !!(f & 128); r.rig.g.visible = !r.dead; r.rig.g.position.set(r.x, r.y, r.z); r.rig.g.rotation.y = r.yaw; r.rig.anim(a);
    }
  }
  allPlayers() { const out = this._pl || (this._pl = []); out.length = 0; const p = this.me; out.push({ x: p.x, y: p.y, z: p.z, alive: !p.dead }); for (const r of this.remotes.values()) out.push({ x: r.tx, y: r.ty, z: r.tz, alive: !r.dead }); return out; }

  // ------------------------------------------------------------------ enemies (host simulates, clients mirror)
  spawnEnemy(type, arena, x, z) {
    const n = net.count(), mul = ENEMY[type].boss ? 1 + 0.8 * (n - 1) : 1 + 0.6 * (n - 1);
    const e = makeEnemy(this.eid++, type, x, arena.y, z, arena, mul); e.sim = true; e.rig = buildEnemy(type, this.lv.th.accent); e.rig.g.position.set(x, arena.y, z); this.scene.add(e.rig.g);
    this.enemies.set(e.id, e); this.fx.emit(x, arena.y + 1, z, 0xff3a96, 22, { speed: 4, life: 0.6 });
    if (e.d.boss) { this.bossId = e.id; audio.sfx('roar'); }
    return e;
  }
  spawnWave(a, list) {
    const pl = this.allPlayers();
    for (const [type, cnt] of list) for (let i = 0; i < cnt; i++) {
      let x = 0, z = 0; for (let k = 0; k < 12; k++) { x = a.x0 + 1.5 + Math.random() * (a.x1 - a.x0 - 3); z = a.z0 + 1.5 + Math.random() * (a.z1 - a.z0 - 3); if (pl.every((p) => dist2(p.x, p.z, x, z) > 36)) break; }
      this.spawnEnemy(type, a, x, z);
    }
  }
  arenaStart(a) {
    a.state = 'active'; a.wave = 0; net.all('ar', { i: a.i, st: 1, w: 0 });
    if (a.boss) { a.pending = true; this.dlgEnd = () => { a.pending = false; this.spawnEnemy(a.boss, a, a.cx, a.cz + 0.01); }; this.startDlg('boss'); }
    else this.spawnWave(a, a.waves[0]);
  }
  arenaCheck() {
    for (const a of this.lv.arenas) {
      if (a.state !== 'active' || a.pending) continue; let alive = 0, bossAlive = false; for (const e of this.enemies.values()) if (e.arena === a) { alive++; if (e.d.boss) bossAlive = true; }
      if (a.boss) { if (!bossAlive) { for (const e of [...this.enemies.values()]) if (e.arena === a) this.kill(e, true); a.state = 'clear'; net.all('ar', { i: a.i, st: 2 }); } continue; }
      if (alive) continue;
      if (a.wave + 1 < a.waves.length) { a.wave++; net.all('ar', { i: a.i, st: 1, w: a.wave }); const w = a.waves[a.wave]; this.later.push({ t: 0.9, f: () => this.spawnWave(a, w) }); a.pending = true; this.later.push({ t: 1.0, f: () => { a.pending = false; } }); }
      else { a.state = 'clear'; net.all('ar', { i: a.i, st: 2 }); for (let i = 0; i < 2; i++) this.dropHeart(a.cx + (i ? 1.5 : -1.5), a.y + 1, a.cz); }
    }
  }
  onArena(d) {
    const a = this.lv.arenas[d.i]; if (!a) return;
    if (d.st === 1) { a.state = 'active'; a.gate.active = true; a.gateMesh.visible = true; if (d.w === 0) { audio.sfx('gate'); this.ui.toast(a.boss ? REALMS[this.idx].bossName + '!' : 'Ambush! Clear the arena!', 2.4); if (a.boss) audio.music('boss'); } else this.ui.toast('Wave ' + (d.w + 1) + '!', 1.6); }
    else { a.state = 'clear'; a.gate.active = false; a.gateMesh.visible = false; audio.sfx('checkpoint'); this.ui.toast(a.boss ? 'The shade is broken! Take the shard!' : 'Arena clear! The gate is open.', 3); this.me.hp = Math.min(this.me.maxHp, this.me.hp + 3);
      if (a.boss) { const f = this.lv.finish; f.on = true; f.gem.visible = true; f.light.intensity = 60; this.bossId = 0; this.ui.boss(null); audio.music(REALMS[this.idx].music); } }
  }
  dropHeart(x, y, z) { net.all('heart', [this.hid++, x, y, z]); }
  kill(e, quiet) {
    this.enemies.delete(e.id); this.scene.remove(e.rig.g); this.kills++;
    net.all('ek', { id: e.id, x: e.x, y: e.y, z: e.z, b: e.d.boss ? 1 : 0 });
    if (!quiet && (e.d.boss || Math.random() < 0.24)) for (let i = 0; i < (e.d.boss ? 3 : 1); i++) this.dropHeart(e.x + (i - 1) * 1.4, e.arena.y + 1, e.z);
  }
  deathFx(d) {
    const v = this.enemies.get(d.id); if (v && !v.sim) { this.scene.remove(v.rig.g); this.enemies.delete(d.id); }
    this.fx.emit(d.x, d.y + 1, d.z, 0xff3a96, d.b ? 120 : 26, { speed: d.b ? 12 : 6, life: d.b ? 1.4 : 0.6, size: d.b ? 0.8 : 0.45 }); this.fx.emit(d.x, d.y + 1, d.z, 0x8a5aff, d.b ? 60 : 10, { speed: 4, life: 0.8 });
    audio.sfx(d.b ? 'boom' : 'hit', 1, 0.6); if (d.b) this.shake = 0.9;
  }
  hostEnemies(dt) {
    const ctx = this._ctx || (this._ctx = {
      strike: (e, x, y, z, r, dmg) => net.all('estr', [+x.toFixed(2), +y.toFixed(2), +z.toFixed(2), r, dmg]),
      shoot: (e, x, y, z, dx, dy, dz, sp, dmg) => net.all('eshot', [+x.toFixed(2), +y.toFixed(2), +z.toFixed(2), +dx.toFixed(3), +dy.toFixed(3), +dz.toFixed(3), sp, dmg]),
      ring: (e, x, y, z, sp, max, dmg) => net.all('ering', [x, y, z, sp, max, dmg, this.time]),
      ringLater: (e, t, x, y, z, sp, max, dmg) => this.later.push({ t, f: () => net.all('ering', [x, y, z, sp, max, dmg, this.time]) }),
      tele: (e, k, x, z, dur, r) => net.all('tele', { k, x, z, y: e.arena.y, dur, r: r || 0, ex: e.x, ez: e.z }),
      summon: (a, type, n) => this.spawnWave(a, [[type, n]]),
      blink: (e) => net.all('pfx', { k: 'tf', x: e.x, y: e.y, z: e.z, c: 0xff3a96 }),
    });
    ctx.dt = dt; ctx.time = this.time; ctx.players = this.allPlayers(); ctx.list = [...this.enemies.values()];
    for (const e of ctx.list) stepEnemy(e, ctx);
    this.arenaCheck();
    this.snapT -= dt;
    if (net.online && this.snapT <= 0) { this.snapT = 1 / 12; const out = []; for (const e of this.enemies.values()) out.push([e.id, ETYPES.indexOf(e.type), +e.x.toFixed(2), +e.y.toFixed(2), +e.z.toFixed(2), +e.yaw.toFixed(2), Math.round(e.hp / e.maxHp * 100), e.st, e.arena.i]); net.send('es', out); }
  }
  onSnap(list) {
    const seen = this._seen || (this._seen = new Set()); seen.clear();
    for (const s of list) {
      seen.add(s[0]); let e = this.enemies.get(s[0]);
      if (!e) { const type = ETYPES[s[1]]; e = { id: s[0], type, d: ENEMY[type], x: s[2], y: s[3], z: s[4], yaw: s[5], sim: false, rig: buildEnemy(type, this.lv.th.accent), hp: 1, maxHp: 1, arena: this.lv.arenas[s[8]] }; this.scene.add(e.rig.g); this.enemies.set(e.id, e); this.fx.emit(e.x, e.y + 1, e.z, 0xff3a96, 22, { speed: 4, life: 0.6 }); if (e.d.boss) { this.bossId = e.id; audio.sfx('roar'); } }
      e.tx = s[2]; e.ty = s[3]; e.tz = s[4]; e.tyaw = s[5]; e.hp = s[6] / 100; e.maxHp = 1; e.moving = e.st === ST.move || e.st === ST.charge; e.st = s[7];
    }
    for (const [id, e] of this.enemies) if (!seen.has(id)) { this.scene.remove(e.rig.g); this.enemies.delete(id); }
  }
  drawEnemies(dt) {
    const p = this.me;
    for (const e of this.enemies.values()) {
      if (!e.sim) { const k = 1 - Math.exp(-12 * dt); e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; e.z += (e.tz - e.z) * k; e.yaw = angLerp(e.yaw, e.tyaw, k); }
      e.rig.g.position.set(e.x, e.y, e.z); e.rig.g.rotation.y = e.yaw; e.rig.anim(e.st, dt, e.moving);
      if (e.st === ST.charge && dist2(p.x, p.z, e.x, e.z) < (e.d.r + 0.7) ** 2 && p.y < e.y + e.d.h && p.y + p.h > e.y) this.hurt(e.d.dmg, e.x, e.z);
    }
    if (this.bossId) { const b = this.enemies.get(this.bossId); if (b) this.ui.boss(REALMS[this.idx].bossName, b.hp / b.maxHp); }
  }
  addTele(d) {
    let m;
    if (d.k === 'ring') { m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40), glow(0xff3040, 2.2, 0.75)); m.rotation.x = -Math.PI / 2; m.position.set(d.x, d.y + 0.08, d.z); m.scale.setScalar(0.1); }
    else { const dx = d.x - d.ex, dz = d.z - d.ez, l = Math.hypot(dx, dz) + 6; m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, l), glow(0xff3040, 1.6, 0.5)); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(dx, dz) + Math.PI; m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, Math.atan2(dx, dz), 0); m.position.set(d.ex + dx / (l - 6 || 1) * l / 2, d.y + 0.08, d.ez + dz / (l - 6 || 1) * l / 2); }
    this.scene.add(m); this.teles.push({ m, t: d.dur, dur: d.dur, r: d.r, k: d.k }); audio.sfx('warn', 0.6);
  }

  // ------------------------------------------------------------------ world objects
  updateObjects(dt) {
    const p = this.me, W = this.world;
    // my projectiles (damage) and teammates' (visual only)
    for (let i = this.proj.length - 1; i >= 0; i--) {
      const q = this.proj[i]; q.life -= dt; let dead = q.life <= 0;
      if (q.home) { const t = this.enemies.get(q.home); if (t) { const dx = t.x - q.x, dy = t.y + t.d.h * 0.5 - q.y, dz = t.z - q.z, l = Math.hypot(dx, dy, dz) || 1, s = 26; q.vx = damp(q.vx, dx / l * s, 5, dt); q.vy = damp(q.vy, dy / l * s, 5, dt); q.vz = damp(q.vz, dz / l * s, 5, dt); } }
      q.vy -= q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.m.position.set(q.x, q.y, q.z);
      if (Math.random() < 0.6) this.fx.emit(q.x, q.y, q.z, q.c, 1, { speed: 0.4, life: 0.22, grav: 0, up: 0, size: 0.3 });
      let hit = null;
      if (q.mine) for (const e of this.enemies.values()) { if (dist2(q.x, q.z, e.x, e.z) < (e.d.r + 0.35) ** 2 && q.y > e.y - 0.3 && q.y < e.y + e.d.h + 0.3) { hit = e; break; } }
      const pb = this._pb || (this._pb = { hw: 0.1, h: 0.2 }); pb.x = q.x; pb.y = q.y - 0.1; pb.z = q.z;
      if (hit || W.overlap(pb)) dead = true;
      if (dead) {
        if (q.mine) { if (q.aoe) { for (const e of this.enemies.values()) if (dist2(q.x, q.z, e.x, e.z) < (q.aoe + e.d.r) ** 2 && Math.abs(e.y - q.y) < 4) this.hitEnemy(e, q.dmg, 0, 0, q.stun, q.slow); } else if (hit) this.hitEnemy(hit, q.dmg, q.vx * 0.1, q.vz * 0.1, q.stun, q.slow); }
        this.fx.emit(q.x, q.y, q.z, q.c, q.aoe ? 20 : 8, { speed: q.aoe ? 6 : 3, life: 0.4, size: q.aoe ? 0.6 : 0.35 }); if (q.aoe) audio.sfx('boom', 0.4);
        this.scene.remove(q.m); this.proj.splice(i, 1);
      }
    }
    // enemy shots
    for (let i = this.eproj.length - 1; i >= 0; i--) {
      const q = this.eproj[i]; q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.m.position.set(q.x, q.y, q.z); q.m.scale.setScalar(1 + Math.sin(this.time * 20) * 0.15);
      let dead = q.life <= 0; const pb = this._pb || (this._pb = { hw: 0.1, h: 0.2 }); pb.x = q.x; pb.y = q.y - 0.1; pb.z = q.z; if (W.overlap(pb)) dead = true;
      if (!p.dead && dist2(q.x, q.z, p.x, p.z) < 0.75 * 0.75 && q.y > p.y - 0.2 && q.y < p.y + p.h + 0.2) { this.hurt(q.dmg, q.x - q.vx, q.z - q.vz); dead = true; }
      for (const b of this.bubbles) if (dist2(q.x, q.z, b.x, b.z) < b.r * b.r && Math.abs(q.y - b.y) < b.r) dead = true;
      if (dead) { this.fx.emit(q.x, q.y, q.z, 0xff3a96, 8, { speed: 3, life: 0.3 }); this.scene.remove(q.m); this.eproj.splice(i, 1); }
    }
    // shockwave rings: jump over them
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i], rad = Math.max(0.2, (this.time - r.t0) * r.sp); r.m.scale.set(rad, rad, 1 + rad * 0.2);
      if (!r.hit && !p.dead && Math.abs(Math.hypot(p.x - r.x, p.z - r.z) - rad) < 0.7 && p.y < r.y + 0.9 && p.y > r.y - 2) { r.hit = true; this.hurt(r.dmg, r.x, r.z); }
      if (rad > r.max) { this.scene.remove(r.m); this.rings.splice(i, 1); }
    }
    for (let i = this.teles.length - 1; i >= 0; i--) { const t = this.teles[i]; t.t -= dt; const k = 1 - t.t / t.dur; if (t.k === 'ring') t.m.scale.setScalar(Math.max(0.1, k) * t.r); t.m.material.opacity = 0.35 + 0.4 * Math.abs(Math.sin(this.time * 14)); if (t.t <= 0) { this.scene.remove(t.m); this.teles.splice(i, 1); } }
    for (let i = this.bubbles.length - 1; i >= 0; i--) { const b = this.bubbles[i]; b.m.material.opacity = 0.16 + Math.sin(this.time * 6) * 0.05; if (this.time > b.until) { this.scene.remove(b.m); this.bubbles.splice(i, 1); } }
    for (const h of this.hearts.values()) { h.m.position.y = h.y + Math.sin(this.time * 3 + h.id) * 0.2; h.m.scale.setScalar(1 + Math.sin(this.time * 7) * 0.12); if (!p.dead && p.hp < p.maxHp && dist2(p.x, p.z, h.x, h.z) < 2.2 && Math.abs(p.y - h.y) < 3) { p.hp = Math.min(p.maxHp, p.hp + 3); audio.sfx('heart'); this.fx.emit(h.x, h.y, h.z, 0xff5a8a, 14, { speed: 3, life: 0.5 }); net.all('hget', { id: h.id }); break; } }
    // sparks
    const d = this.d, sm = this.lv.sparkMesh, sp = this.lv.sparks;
    for (let i = 0; i < sp.length; i++) {
      const s = sp[i];
      if (s.taken) d.scale.setScalar(0); else { d.scale.setScalar(1); d.position.set(s.x, s.y + Math.sin(this.time * 2.5 + i) * 0.18, s.z); d.rotation.set(0, this.time * 2.4 + i, 0); if (!p.dead && dist2(p.x, p.z, s.x, s.z) < 2.0 && Math.abs(p.y + 0.9 - s.y) < 1.9) this.takeSpark(i, true); }
      d.updateMatrix(); sm.setMatrixAt(i, d.matrix);
    }
    sm.instanceMatrix.needsUpdate = true;
    // triggers
    if (!p.dead) {
      for (const c of this.lv.cps) if (c.i > this.cp && dist2(p.x, p.z, c.x, c.z) < 12 && Math.abs(p.y - c.y) < 3) this.setCp(c.i, true);
      for (const a of this.lv.arenas) if (a.state === 'idle' && p.x > a.x0 && p.x < a.x1 && p.z > a.z0 && p.z < a.z1 && p.y > a.y - 1 && p.y < a.y + 7 && !a.asked) { a.asked = true; net.toHost('arin', { i: a.i }); }
      const f = this.lv.finish; if (f.on && !this.finAsked && dist2(p.x, p.z, f.x, f.z) < 9) { this.finAsked = true; net.toHost('fin', {}); }
    }
    for (const fn of this.lv.anim) fn(this.time);
    for (const c of this.lv.cps) c.on = c.i <= this.cp;
  }
  takeSpark(id, mine) { const s = this.lv.sparks[id]; if (!s || s.taken) return; s.taken = true; this.got++; if (mine) { audio.sfx('spark', 1, 1 + (this.got % 8) * 0.04); this.fx.emit(s.x, s.y, s.z, 0xffe860, 8, { speed: 2.5, life: 0.4 }); const p = this.me; if (p.hero.gauge && !p.form) p.gauge = Math.min(100, p.gauge + 2.5); net.send('sp', { id }); } }
  setCp(i, mine) { if (i <= this.cp) return; this.cp = i; audio.sfx('checkpoint'); this.ui.toast('Checkpoint!', 1.8); this.me.hp = this.me.maxHp; if (mine) net.send('cp', { i }); }
  startDlg(k) { if (STORY[this.idx][k]) net.all('dlg', { k }); else if (this.dlgEnd) { const f = this.dlgEnd; this.dlgEnd = null; f(); } }
  showLine() { const l = this.dlg.lines[this.dlg.i], who = l[0]; const name = who < 7 ? HEROES[who].name : who === 7 ? 'Lumen' : l[2] || 'The Null King', color = who < 7 ? HEROES[who].color : who === 7 ? 0xfff2a0 : 0xff3a96; this.ui.say({ name, color, text: l[1], who }); audio.speak(who, l[1]); this.dlgT = 0.35; }

  // ------------------------------------------------------------------ test/attract-mode autopilot
  botStep(dt) {
    const p = this.me, b = this.bot, W = this.world, o = this.botIn || (this.botIn = {}); o.x = o.z = 0; o.jump = o.attack = o.special = o.transform = o.dash = false; o.jumpHeld = p.vy > 0;
    if (this.dlg) { b.dl = (b.dl || 0) + dt; if (b.dl > 0.2) { b.dl = 0; net.toHost('dn', { i: this.dlg.i }); } return; }
    if (p.dead || this.done) return;
    let tx, ty, tz, fight = null, bd = 1e9;
    for (const e of this.enemies.values()) { const d = dist2(p.x, p.z, e.x, e.z); if (d < bd) { bd = d; fight = e; } }
    const wp = this.lv.wps[b.i]; if (!wp) return;
    let mv = wp.mover || null;
    if (fight) { tx = fight.x; ty = p.y; tz = fight.z; const d = Math.sqrt(bd); o.attack = d < fight.d.r + 2.2 || this.ranged(p); o.special = d < 5; if (d < fight.d.r + 1.2) { tx = p.x; tz = p.z; } }
    else if (mv) { tx = (mv.x0 + mv.x1) / 2; ty = mv.y1; tz = (mv.z0 + mv.z1) / 2; }
    else { tx = wp.x; ty = wp.y; tz = wp.z; }
    let dx = tx - p.x, dz = tz - p.z; const d = Math.hypot(dx, dz);
    const onMover = p.grounded && p.gsolid && p.gsolid.mover;
    let hold = false;
    // fell to a lower level: go back to the last waypoint that is reachable from here
    if (!fight && !mv && !wp.climbTop && !wp.ramp && !onMover && p.grounded && wp.y - p.y > 2.2 && b.i > 0) { b.i--; b.back = (b.back || 0) + 1; return; }
    if (!fight && mv && !onMover && p.grounded && d > 8 && b.i > 0 && this.lv.wps[b.i - 1].mover) { b.i--; return; }
    if (!fight) {
      // Moving platforms: creep to the edge, then wait until the next foothold is within jumping reach.
      if ((mv && p.gsolid !== mv) || (!mv && onMover)) {
        const ok = d < (mv ? 5.4 : 6.3) && ty < p.y + 1.5 && ty > p.y - 4;
        if (!ok) { const l0 = d || 1, g = W.groundAt(p.x + dx / l0 * 0.85, p.y + 0.4, p.z + dz / l0 * 0.85, 0.2); if (g === null || g < p.y - 0.6 || !p.grounded) { hold = true; if (onMover) { dx = (p.gsolid.x0 + p.gsolid.x1) / 2 - p.x; dz = (p.gsolid.z0 + p.gsolid.z1) / 2 - p.z; if (Math.hypot(dx, dz) < 1.4) { dx = 0; dz = 0; } } else { dx = 0; dz = 0; } } else hold = 'creep'; }
      }
      const reached = mv ? p.gsolid === mv && p.grounded : wp.climbTop ? p.y >= wp.y - 0.3 && d < 3 : d < (wp.arena !== undefined ? 3 : 1.1) && Math.abs(p.y - wp.y) < 1.6 && (p.grounded || wp.finish);
      if (reached) { b.i++; b.stuck = 0; return; }
    }
    const l = Math.hypot(dx, dz); if (l > 0.15) { o.x = dx / l; o.z = dz / l; }
    if (l > 0.15 && !p.climb && !hold) {
      const gx = p.x + o.x * 1.0, gz = p.z + o.z * 1.0, g = W.groundAt(gx, p.y + 0.4, gz, 0.2), gap = g === null || g < p.y - 1.3, higher = ty > p.y + 0.55 && d < 6 && !wp.climbTop;
      if (p.grounded && (gap || higher)) o.jump = true;
      else if (!p.grounded && p.vy < 1 && p.jumps < 2) { const g2 = W.groundAt(p.x + o.x * 0.5, p.y + 0.4, p.z + o.z * 0.5, 0.2); if (g2 === null || g2 < p.y - 2.5 || ty > p.y + 0.3) o.jump = true; }
    }
    b.stuck = (b.stuck || 0) + dt; if (b.stuck > 40) { b.stuck = 0; b.fail = (b.fail || 0) + 1; }
  }

  // ------------------------------------------------------------------ frame
  update(dt) {
    const p = this.me;
    if (this.paused && !net.online) return;
    this.time = net.now() - this.t0; if (this.fixedTime !== undefined) { this.fixedTime += dt; this.time = this.fixedTime; }
    this.world.updateMovers(this.time);
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; l.t -= dt; if (l.t <= 0) { this.later.splice(i, 1); l.f(); } }
    if (this.bot) this.botStep(dt);
    if (this.dlg) { this.dlgT -= dt; if (this.dlgT <= 0 && !this.bot && (input.pressed.confirm || input.pressed.jump || input.pressed.attack)) { this.dlgT = 0.25; net.toHost('dn', { i: this.dlg.i }); } }
    this.updateMe(dt);
    p.rig.g.position.set(p.x, p.y, p.z); p.rig.g.rotation.y = p.yaw; p.rig.anim(p.anim);
    if (!p.dead) p.rig.g.visible = (this.camD === undefined || this.camD > 1.7) && (p.inv <= 0 || p.inv > 1.6 || Math.floor(this.time * 18) % 2 === 0);
    this.updateRemotes(dt);
    if (net.isHost && !this.dlg) this.hostEnemies(dt);
    this.drawEnemies(dt);
    this.updateObjects(dt);
    this.fx.update(dt);
    if (net.online) { this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 1 / 15; this.sendState(); } }
    this.updateCamera(dt);
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.1; this.hud(); }
  }
  updateCamera(dt) {
    const p = this.me, lock = this.dlg || this.done || this.paused;
    if (!lock) { this.camYaw -= input.cx; this.camPitch = clamp(this.camPitch + input.cy, -0.5, 1.3); }
    if (Math.abs(input.cx) + Math.abs(input.cy) > 0.0005) this.camIdle = 0; else this.camIdle += dt;
    // when nobody is steering the camera, drift it behind the hero so touch and keyboard-only play stays readable
    const moving = Math.hypot(p.vx, p.vz) > 2;
    if (this.camIdle > (input.locked ? 4 : 0.9) && moving && !p.climb) this.camYaw = angLerp(this.camYaw, p.yaw, 1 - Math.exp(-1.3 * dt));
    if (p.climb) this.camYaw = angLerp(this.camYaw, p.yaw, 1 - Math.exp(-2 * dt));
    const big = p.hero.id === 'koa' && p.form, ty = p.y + (big ? 2.4 : 1.5);
    this.camT.x = damp(this.camT.x, p.x, 14, dt); this.camT.z = damp(this.camT.z, p.z, 14, dt); this.camT.y = damp(this.camT.y, ty, 8, dt);
    const cp = Math.cos(this.camPitch), dx = -Math.sin(this.camYaw) * cp, dy = Math.sin(this.camPitch), dz = -Math.cos(this.camYaw) * cp, want = big ? 10.5 : 7.6;
    let d = this.world.ray(this.camT.x, this.camT.y, this.camT.z, dx, dy, dz, want + 0.4) - 0.4; d = Math.max(0.9, d);
    this.camD = this.camD === undefined ? d : d < this.camD ? d : damp(this.camD, d, 5, dt);
    const c = this.cam; c.position.set(this.camT.x + dx * this.camD, this.camT.y + dy * this.camD, this.camT.z + dz * this.camD);
    if (this.shake > 0.01 && save.data.set.shake) { c.position.x += (Math.random() - 0.5) * this.shake; c.position.y += (Math.random() - 0.5) * this.shake; this.shake *= Math.exp(-7 * dt); } else this.shake = 0;
    c.lookAt(this.camT.x, this.camT.y + 0.2, this.camT.z);
    this.env.update(c, this.camT, this.time); this.sea.update(this.time, c);
  }
  hud() {
    const p = this.me, team = [];
    for (const r of this.remotes.values()) team.push({ n: r.name, hp: r.hp / 100, c: HEROES[r.heroIdx].color, dead: r.dead });
    this.ui.advHud({ name: p.hero.name, hp: p.hp, max: p.maxHp, gauge: p.hero.gauge ? p.gauge / 100 : -1, form: p.hero.forms ? p.hero.forms[p.form] : p.form ? p.hero.morph : '', on: !!p.form, cd: Math.max(0, p.specCd) / SPEC_CD[p.heroIdx], sparks: this.got, total: this.lv.sparks.length, team, special: p.hero.special, morph: p.hero.morph, color: p.hero.color });
  }
  render() { this.cam.far = gfx.q.far; gfx.render(this.scene, this.cam, this.lv.th.bloom); }
  onQuality() { this.env.refreshQuality(); }
  dispose() { audio.hush(); this.ui.say(null); this.ui.boss(null); net.onLeave = null; disposeScene(this.scene); }
}

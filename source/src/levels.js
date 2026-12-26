// Adventure realms. Each realm is assembled from reusable sections (walkways, hop platforms, climbing walls,
// moving platforms, battle arenas, spiral towers...) laid along a path that can turn. Sections add both the
// collision boxes and the visuals, so what you see is exactly what you can stand on.
import { THREE, mergeGeometries, mat, cmat, glow, boxUV, THEMES } from './gfx.js';
import { World } from './world.js';
import { GEO } from './heroes.js';

const F = [[0, 1], [1, 0], [0, -1], [-1, 0]], R = [[1, 0], [0, -1], [-1, 0], [0, 1]];
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3();

class Builder {
  constructor(scene, world, th, thName) {
    this.scene = scene; this.world = world; this.th = th; this.thName = thName; this.seaY = -16;
    this.cur = { x: 0, y: 0, z: 0, h: 0 }; this.buckets = new Map(); this.secs = []; this.sec = null;
    this.spawn = []; this.cps = []; this.arenas = []; this.sparks = []; this.wps = []; this.mvList = []; this.anim = []; this.finish = null; this.rs = 12345;
    this.mTop = mat(th.top[0], th.top[1], th.top[2]); this.mSide = mat(th.side[0], th.side[1], th.side[2]);
    this.mWall = thName === 'neon' ? mat('panel', 0x2c3050, 0xff3ad0) : this.mSide;
    this.mTrim = glow(th.trim, thName === 'wood' ? 0.7 : 1.4); this.mClimb = mat('climb', th.accent, 0xffffff); this.mDark = cmat(0x15151c, { rough: 0.6, metal: 0.4 });
  }
  rnd() { this.rs = (this.rs * 16807) % 2147483647; return (this.rs - 1) / 2147483646; }
  w(lx, lz) { const c = this.cur, h = c.h; return [c.x + R[h][0] * lx + F[h][0] * lz, c.z + R[h][1] * lx + F[h][1] * lz]; }
  begin(name) { this.sec = { name, x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9, y0: 1e9, y1: -1e9 }; this.secs.push(this.sec); }
  geo(g, m, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) {
    const c = g.clone(); Q.setFromAxisAngle(V.set(0, 1, 0), ry); M4.compose(V.set(x, y, z), Q, S.set(sx, sy, sz)); c.applyMatrix4(M4);
    let b = this.buckets.get(m); if (!b) this.buckets.set(m, b = []); b.push(c);
  }
  // local rect centred (lx,lz) size w x d, between heights y0..y1 (relative to the path height)
  box(lx, lz, w, d, y0, y1, o = {}) {
    const a = this.w(lx - w / 2, lz - d / 2), b = this.w(lx + w / 2, lz + d / 2), c = this.cur;
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]), Y0 = c.y + y0, Y1 = c.y + y1;
    const s = this.sec; if (s && !o.nosec) { s.x0 = Math.min(s.x0, x0); s.x1 = Math.max(s.x1, x1); s.z0 = Math.min(s.z0, z0); s.z1 = Math.max(s.z1, z1); s.y0 = Math.min(s.y0, Y0); s.y1 = Math.max(s.y1, Y1); }
    let solid = null; if (!o.ghost) solid = this.world.add(x0, Y0, z0, x1, Y1, z1, o.flags || {});
    if (!o.hidden) this.geo(boxUV(x1 - x0, Y1 - Y0, z1 - z0, 4), o.mat || this.mWall, (x0 + x1) / 2, (Y0 + Y1) / 2, (z0 + z1) / 2);
    return { x0, x1, z0, z1, y0: Y0, y1: Y1, solid };
  }
  // a walkable platform: body + grassy/tiled cap + (optionally) a column down to the sea, or a floating underside
  plat(lx, lz, w, d, y = 0, o = {}) {
    const thick = o.thick ?? 1.2, r = this.box(lx, lz, w, d, y - thick, y, o);
    this.geo(boxUV(r.x1 - r.x0 + 0.24, 0.22, r.z1 - r.z0 + 0.24, 4), this.mTop, (r.x0 + r.x1) / 2, r.y1 - 0.1, (r.z0 + r.z1) / 2);
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, sx = r.x1 - r.x0, sz = r.z1 - r.z0, bot = r.y0;
    if (o.float) {
      const g = new THREE.ConeGeometry(0.5, 1, 4, 1); g.rotateY(Math.PI / 4); g.rotateX(Math.PI);
      this.geo(g, this.mSide, cx, bot - Math.min(sx, sz) * 0.3, cz, sx * 1.25, Math.min(sx, sz) * 0.6, sz * 1.25);
      this.geo(GEO.oct(0.3), this.mTrim, cx, bot - Math.min(sx, sz) * 0.62, cz);
    } else {
      const inset = this.thName === 'neon' ? 0 : 0.14, hgt = bot - (this.seaY - 2);
      const kx = sx * (1 - inset), kz = sz * (1 - inset);
      this.world.add(cx - kx / 2, this.seaY - 2, cz - kz / 2, cx + kx / 2, bot, cz + kz / 2, {});
      this.geo(boxUV(kx, hgt, kz, this.thName === 'neon' ? 8 : 6), this.mSide, cx, bot - hgt / 2, cz);
      this.geo(boxUV(kx + 0.3, 0.3, kz + 0.3, 4), this.mTrim, cx, bot - 0.5, cz);
    }
    return r;
  }
  mover(lx, lz, w, d, y, ax, ay, az, speed, phase) {
    const h = this.cur.h, c = this.w(lx, lz), a = this.w(lx - w / 2, lz - d / 2), b = this.w(lx + w / 2, lz + d / 2);
    const sx = Math.abs(a[0] - b[0]), sz = Math.abs(a[1] - b[1]), Y = this.cur.y + y;
    const wx = R[h][0] * ax + F[h][0] * az, wz = R[h][1] * ax + F[h][1] * az;
    const g = new THREE.Group();
    const body = new THREE.Mesh(boxUV(sx, 0.7, sz, 4), this.mSide); body.castShadow = body.receiveShadow = true; g.add(body);
    const top = new THREE.Mesh(boxUV(sx + 0.2, 0.16, sz + 0.2, 4), this.mTop); top.position.y = 0.3; top.receiveShadow = true; g.add(top);
    const rim = new THREE.Mesh(boxUV(sx + 0.3, 0.14, sz + 0.3, 4), this.mTrim); rim.position.y = -0.2; g.add(rim);
    this.scene.add(g);
    const s = this.world.add(c[0] - sx / 2, Y - 0.7, c[1] - sz / 2, c[0] + sx / 2, Y, c[1] + sz / 2, { mover: { bx: c[0] - sx / 2, by: Y - 0.7, bz: c[1] - sz / 2, ax: wx, ay, az: wz, speed, phase }, mesh: g });
    const sec = this.sec; sec.x0 = Math.min(sec.x0, c[0] - sx / 2 - Math.abs(wx)); sec.x1 = Math.max(sec.x1, c[0] + sx / 2 + Math.abs(wx)); sec.z0 = Math.min(sec.z0, c[1] - sz / 2 - Math.abs(wz)); sec.z1 = Math.max(sec.z1, c[1] + sz / 2 + Math.abs(wz));
    this.mvList.push(s); return s;
  }
  spark(lx, lz, y = 1.2) { const p = this.w(lx, lz); this.sparks.push({ id: this.sparks.length, x: p[0], y: this.cur.y + y, z: p[1], taken: false }); }
  wp(lx, lz, y = 0, o = {}) { const p = this.w(lx, lz); this.wps.push({ x: p[0], y: this.cur.y + y, z: p[1], ...o }); }
  adv(dz, dy = 0) { const p = this.w(0, dz); this.cur.x = p[0]; this.cur.z = p[1]; this.cur.y += dy; }
  // small themed prop with a thin collision post so nobody walks through it
  prop(lx, lz, y = 0, sc = 1) {
    const p = this.w(lx, lz), x = p[0], z = p[1], Y = this.cur.y + y, t = this.thName, rr = this.rnd() * 6.28;
    this.world.add(x - 0.35 * sc, Y, z - 0.35 * sc, x + 0.35 * sc, Y + 2.6 * sc, z + 0.35 * sc, {});
    if (t === 'ember') { this.geo(GEO.cone(0.6, 3, 6), this.mSide, x, Y + 1.5 * sc, z, sc, sc, sc, rr); this.geo(GEO.oct(0.3), this.mTrim, x, Y + 3.1 * sc, z, sc, sc * 1.6, sc); }
    else if (t === 'wood') { this.geo(GEO.cyl(0.22, 0.32, 2.2, 8), mat('wood', 0x7a5232, 0x3a2412), x, Y + 1.1 * sc, z, sc, sc, sc); for (let i = 0; i < 3; i++) this.geo(GEO.cone(1.25 - i * 0.3, 1.5, 9), cmat(i % 2 ? 0x3f9a4a : 0x2f8040, { rough: 0.9, flat: true }), x, Y + (2.2 + i * 0.85) * sc, z, sc, sc, sc, rr + i); this.geo(GEO.sph(0.14, 8), glow(0xfff0a0, 2.5), x + 0.7 * sc, Y + 2.0 * sc, z + 0.3 * sc); }
    else if (t === 'neon') { this.geo(GEO.cyl(0.08, 0.1, 3, 8), this.mDark, x, Y + 1.5 * sc, z); this.geo(GEO.rbox(1.4, 0.7, 0.12, 0.04), glow(this.rnd() < 0.5 ? 0xff3ad0 : 0x3af0ff, 2.2), x, Y + 3.1 * sc, z, sc, sc, sc, rr); }
    else if (t === 'gear') { this.geo(GEO.cyl(0.32, 0.38, 2.6, 10), mat('panel', 0x6a7078, 0xffb020), x, Y + 1.3 * sc, z, sc, sc, sc); const g = GEO.tor(0.7, 0.16, 10).clone(); this.geo(g, cmat(0xb07830, { rough: 0.35, metal: 0.9 }), x, Y + 2.9 * sc, z, sc, sc, sc, rr); this.geo(GEO.sph(0.16, 8), glow(0xffb020, 3), x, Y + 2.9 * sc, z); }
    else { for (let i = 0; i < 3; i++) { const a = rr + i * 2.1, k = 0.5 + this.rnd() * 0.8; this.geo(GEO.oct(0.4), mat('crystal', this.th.top[1], this.th.top[2]), x + Math.cos(a) * 0.35 * i, Y + 1.1 * k * sc, z + Math.sin(a) * 0.35 * i, sc * 0.9, sc * 2.8 * k, sc * 0.9, a); } }
  }

  // ---------------- sections ----------------
  start() {
    this.begin('start'); this.plat(0, 7, 16, 14);
    for (const x of [-2.2, 0, 2.2]) { const p = this.w(x, 4); this.spawn.push({ x: p[0], y: this.cur.y, z: p[1] }); }
    this.prop(-6.5, 1.5); this.prop(6.5, 1.5); this.prop(-6.5, 12.5, 0, 1.2); this.prop(6.5, 12.5, 0, 1.2);
    this.checkpointAt(0, 4); this.wp(0, 12); for (const x of [-3, 0, 3]) this.spark(x, 10);
    this.adv(14);
  }
  walk(len = 14, wd = 6) { this.begin('walk'); this.plat(0, len / 2, wd, len); for (let z = 3; z < len - 1; z += 3.5) this.spark(Math.sin(z) * 1.2, z); this.wp(0, len - 1); this.adv(len); }
  bridge(len = 14) { this.begin('bridge'); this.plat(0, len / 2, 2.4, len, 0, { thick: 0.6, float: true }); for (let z = 2; z < len; z += 3) this.spark(0, z); this.wp(0, len - 0.5); this.adv(len); }
  stairs(n = 6, wd = 6) { this.begin('stairs'); for (let i = 0; i < n; i++) this.box(0, i * 1.5 + 0.75, wd, 1.5, -1.2, (i + 1) * 0.44, { mat: this.mTop }); this.plat(0, n * 1.5 + 2, wd, 4, n * 0.44); this.wp(0, n * 1.5 + 2, n * 0.44, { ramp: true }); this.adv(n * 1.5 + 4, n * 0.44); }
  hops(n = 4, gap = 3, rise = 0.6, size = 3.6) {
    this.begin('hops'); let z = gap + size / 2, y = 0;
    for (let i = 0; i < n; i++) { y += rise; const x = (i % 2 ? 1 : -1) * 1.5; this.plat(x, z, size, size, y, { thick: 0.9, float: true }); this.spark(x, z, y + 1.2); this.spark(x, z - size / 2 - gap / 2, y + 2.2); this.wp(x, z, y); z += size + gap; }
    this.adv(z - size / 2, y); this.begin('hopland'); this.plat(0, 2.5, 6, 5); this.wp(0, 2.5); this.adv(5);
  }
  pillars(n = 6) {
    this.begin('pillars'); let z = 1.6 + 1.3;
    for (let i = 0; i < n; i++) { const x = (i % 2 ? 1.7 : -1.7) * (0.6 + this.rnd() * 0.5), y = (this.rnd() - 0.5) * 0.7; this.plat(x, z, 2.6, 2.6, y, { thick: 1 }); this.spark(x, z, y + 1.2); this.wp(x, z, y); z += 4.3; }
    this.adv(z - 1.3); this.begin('pilland'); this.plat(0, 2.5, 6, 5); this.wp(0, 2.5); this.adv(5);
  }
  climb(hgt = 8, wd = 7) {
    this.begin('climb'); this.plat(0, 2.5, wd, 5); this.wp(0, 4.3);
    this.box(0, 6.5, wd, 3, -1.2, hgt, { flags: { climb: true }, mat: this.mWall });
    const a = this.w(0, 5), h = this.cur.h; // glowing lattice on the climbable face
    const g = boxUV(h % 2 ? 0.16 : wd - 1, hgt - 0.4, h % 2 ? wd - 1 : 0.16, 3); this.geo(g, this.mClimb, a[0] - F[h][0] * 0.02, this.cur.y + hgt / 2 - 0.1, a[1] - F[h][1] * 0.02);
    for (let y = 1.5; y < hgt; y += 2) this.spark(0, 4.4, y);
    this.adv(8, hgt); this.geoCap(wd); this.begin('climbtop'); this.plat(0, 2.5, wd, 5, 0); this.wp(0, -1.5, 0, { climbTop: true }); this.wp(0, 3); this.adv(5);
  }
  geoCap(wd) { const p = this.w(0, -1.5); const h = this.cur.h; this.geo(boxUV(h % 2 ? 3.24 : wd + 0.24, 0.22, h % 2 ? wd + 0.24 : 3.24, 4), this.mTop, p[0], this.cur.y - 0.1, p[1]); }
  movers(mode = 'side', n = 3) {
    this.begin('movers'); this.plat(0, 2, 6, 4); this.wp(0, 3.2);
    if (mode === 'side') {
      for (let i = 0; i < n; i++) { const z = 7.5 + i * 6.5, m = this.mover(0, z, 4, 4, 0, 3.2, 0, 0, 0.9, i * 1.7); this.wp(0, z, 0, { mover: m }); this.spark(0, z, 1.4); }
      this.adv(7.5 + (n - 1) * 6.5 + 4.5);
    } else if (mode === 'lift') {
      for (let i = 0; i < n; i++) { const z = 7 + i * 5.6, m = this.mover(0, z, 4, 4, 1.6 + i * 3.2, 0, 2.2, 0, 0.8, i * 2.1); this.wp(0, z, 1.6 + i * 3.2, { mover: m }); this.spark(0, z, 3.4 + i * 3.2); }
      this.adv(7 + (n - 1) * 5.6 + 4.3, n * 3.2 - 0.4);
    } else {
      const m = this.mover(0, 11, 4.5, 4.5, 0, 0, 0, 4.6, 0.55, 0); this.wp(0, 11, 0, { mover: m }); for (let z = 6; z < 18; z += 3) this.spark(0, z, 1.6);
      this.adv(18.4);
    }
    this.begin('movland'); this.plat(0, 2.5, 6, 5); this.wp(0, 1.2); this.wp(0, 3.5); this.adv(5);
  }
  turn(dir) { this.begin('turn'); this.plat(0, 4, 8, 8); this.prop(-dir * 3, 7); this.spark(0, 4); this.wp(0, 4); const p = this.w(dir * 4, 4); this.cur.x = p[0]; this.cur.z = p[1]; this.cur.h = (this.cur.h + (dir > 0 ? 1 : 3)) % 4; }
  checkpointAt(lx, lz) {
    const p = this.w(lx, lz), y = this.cur.y, cp = { i: this.cps.length, x: p[0], y, z: p[1], on: false };
    this.geo(GEO.cyl(1.3, 1.5, 0.3, 20), this.mDark, p[0], y + 0.15, p[1]);
    const ring = new THREE.Mesh(GEO.tor(1.0, 0.09, 28), glow(this.th.accent, 0.5).clone()); ring.position.set(p[0], y + 1.6, p[1]); this.scene.add(ring);
    cp.ring = ring; this.cps.push(cp); this.anim.push((t) => { ring.rotation.y = t * 1.5; ring.rotation.x = Math.sin(t) * 0.4; ring.material.emissiveIntensity = cp.on ? 3 : 0.4; });
    return cp;
  }
  checkpoint() { this.begin('cp'); this.plat(0, 4, 8, 8); this.checkpointAt(0, 4); this.prop(-3.2, 6.8, 0, 0.8); this.prop(3.2, 6.8, 0, 0.8); this.wp(0, 4); this.adv(8); }
  tower(n = 5) {
    // A square pillar wrapped by rising ledges. Each ledge covers one side plus the corner leading to the next,
    // so every step of the spiral is a straight hop up, never a blind jump around a corner.
    this.begin('tower'); const H = n * 1.4;
    this.plat(0, 6, 6, 6, H, { thick: H + 1.2 });
    const side = [[1.5, 1.5, 9, 3, -1.8, 1.5, 4.5, 1.5, 0, 1.5], [4.5, 7.5, 3, 9, 4.5, 4.2, 4.5, 10.5, 4.5, 6], [-1.5, 10.5, 9, 3, 1.8, 10.5, -4.5, 10.5, 0, 10.5], [-4.5, 4.5, 3, 9, -4.5, 7.8, -4.5, 1.5, -4.5, 6]];
    for (let i = 0; i < n; i++) {
      const s = side[i % 4], y = i * 1.4; this.plat(s[0], s[1], s[2], s[3], y, { thick: 0.7, float: i > 0 }); this.spark(s[0], s[1], y + 1.2);
      if (i > 0) this.wp(s[4], s[5], y);
      if (i < n - 1) this.wp(s[6], s[7], y); else this.wp(s[8], s[9], y);
    }
    this.wp(0, 6, H); this.spark(0, 6, H + 1.2); this.wp(0, 8.4, H);
    this.plat(0, 14, 4, 4, H, { thick: 0.8, float: true }); this.wp(0, 14, H); this.adv(16, H);
    this.begin('towland'); this.plat(0, 2.5, 6, 5); this.wp(0, 2.5); this.adv(5);
  }
  arena(size, waves, boss) {
    this.begin(boss ? 'boss' : 'arena'); const hs = size / 2, wallH = 3.2;
    this.plat(0, hs, size, size);
    const wm = { mat: this.mWall };
    this.box(-hs + 0.5, hs, 1, size, 0, wallH, wm); this.box(hs - 0.5, hs, 1, size, 0, wallH, wm);
    const seg = (hs - 3.5) ; // two wall segments either side of a 7-wide doorway
    for (const s of [-1, 1]) { this.box(s * (3.5 + seg / 2), 0.5, seg, 1, 0, wallH, wm); this.box(s * (3.5 + seg / 2), size - 0.5, seg, 1, 0, wallH, wm); }
    for (const [x, z] of [[-hs + 0.5, 0.5], [hs - 0.5, 0.5], [-hs + 0.5, size - 0.5], [hs - 0.5, size - 0.5]]) { const p = this.w(x, z); this.geo(GEO.oct(0.5), this.mTrim, p[0], this.cur.y + wallH + 0.7, p[1], 1, 1.6, 1); }
    const a = this.w(-hs + 1.6, 1.6), b = this.w(hs - 1.6, size - 1.6), c = this.w(0, hs);
    const gateBox = this.box(0, size - 0.5, 7, 0.6, 0, wallH + 0.6, { hidden: true, flags: { gate: true, nocam: true } });
    const gm = new THREE.Mesh(boxUV(gateBox.x1 - gateBox.x0, wallH + 0.6, gateBox.z1 - gateBox.z0, 2), new THREE.MeshStandardMaterial({ color: this.th.accent, emissive: this.th.accent, emissiveIntensity: 1.8, transparent: true, opacity: 0.55, map: mat('stripes', 0xffffff, 0x888888).map }));
    gm.position.set((gateBox.x0 + gateBox.x1) / 2, this.cur.y + (wallH + 0.6) / 2, (gateBox.z0 + gateBox.z1) / 2); this.scene.add(gm);
    const ar = { i: this.arenas.length, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]), y: this.cur.y, cx: c[0], cz: c[1], waves, boss: boss || null, gate: gateBox.solid, gateMesh: gm, state: 'idle', wave: 0, wpIdx: this.wps.length };
    gateBox.solid.active = false; gm.visible = false;
    this.anim.push((t) => { if (gm.visible) { gm.material.map.offset.y = t * 0.6; gm.material.opacity = 0.45 + Math.sin(t * 5) * 0.12; } });
    this.arenas.push(ar);
    for (const [x, z] of [[-hs + 2.4, 2.4], [hs - 2.4, 2.4], [-hs + 2.4, size - 2.4], [hs - 2.4, size - 2.4]]) this.prop(x, z);
    this.wp(0, hs, 0, { arena: ar.i }); this.wp(0, size - 1.2, 0);
    if (boss) {
      this.adv(size); this.begin('finish'); this.plat(0, 5, 10, 10); const p = this.w(0, 5);
      this.geo(GEO.cyl(1.6, 2, 0.8, 8), this.mDark, p[0], this.cur.y + 0.4, p[1]); this.geo(GEO.tor(1.7, 0.1, 8), this.mTrim, p[0], this.cur.y + 0.82, p[1], 1, 1, 1);
      const gem = new THREE.Mesh(GEO.ico(0.8, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: this.th.accent, emissiveIntensity: 3, roughness: 0.1, metalness: 0.3, flatShading: true }));
      gem.position.set(p[0], this.cur.y + 2.4, p[1]); gem.visible = false; this.scene.add(gem);
      const light = new THREE.PointLight(this.th.accent, 0, 30); light.position.copy(gem.position); this.scene.add(light);
      this.finish = { x: p[0], y: this.cur.y, z: p[1], gem, light, on: false };
      this.anim.push((t) => { gem.rotation.y = t * 1.3; gem.rotation.x = t * 0.7; gem.position.y = this.finish.y + 2.4 + Math.sin(t * 2) * 0.25; });
      this.wp(0, 5, 0, { finish: true }); this.adv(10);
    } else this.adv(size);
  }

  // ---------------- finishing ----------------
  finalize() {
    for (const [m, list] of this.buckets) {
      const g = mergeGeometries(list.map((x) => { const y = x.index ? x.toNonIndexed() : x; for (const k of Object.keys(y.attributes)) if (!['position', 'normal', 'uv'].includes(k)) y.deleteAttribute(k); return y; }), false);
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true; this.scene.add(mesh);
    }
    this.buckets.clear();
    // sparks: one instanced mesh
    const im = this.sparkMesh = new THREE.InstancedMesh(GEO.oct(0.28), glow(0xffd23a, 1.25), this.sparks.length); im.frustumCulled = false; this.scene.add(im);
    this.scenery();
  }
  // big far-away features that make the realm feel like a place, kept clear of the playable path
  scenery() {
    const t = this.thName, th = this.th; let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
    for (const s of this.secs) { bx0 = Math.min(bx0, s.x0); bx1 = Math.max(bx1, s.x1); bz0 = Math.min(bz0, s.z0); bz1 = Math.max(bz1, s.z1); }
    const N = 170, d = new THREE.Object3D();
    const g1 = t === 'neon' ? boxUV(1, 1, 1, 0.12) : t === 'prism' ? new THREE.OctahedronGeometry(0.5, 0) : t === 'gear' ? new THREE.CylinderGeometry(0.4, 0.5, 1, 10) : t === 'wood' ? new THREE.CylinderGeometry(0.16, 0.26, 1, 8) : new THREE.ConeGeometry(0.5, 1, 7);
    const m1 = t === 'neon' ? this.mSide : t === 'prism' ? mat('crystal', th.side[1], th.side[2]) : t === 'gear' ? mat('panel', 0x565a62, 0xffb020) : t === 'wood' ? mat('wood', 0x6a4a2c, 0x33200f) : this.mSide;
    const a = new THREE.InstancedMesh(g1, m1, N); a.castShadow = false; this.scene.add(a);
    let b = null; if (t === 'wood' || t === 'ember' || t === 'gear') { b = new THREE.InstancedMesh(t === 'wood' ? new THREE.IcosahedronGeometry(0.5, 1) : t === 'gear' ? new THREE.TorusGeometry(0.5, 0.12, 8, 14) : new THREE.OctahedronGeometry(0.5, 0), t === 'wood' ? cmat(0x3d9148, { rough: 0.95, flat: true }) : t === 'gear' ? cmat(0xb07830, { rough: 0.35, metal: 0.9 }) : this.mTrim, N); this.scene.add(b); }
    let n = 0, tries = 0;
    while (n < N && tries++ < 4000) {
      const x = bx0 - 130 + this.rnd() * (bx1 - bx0 + 260), z = bz0 - 130 + this.rnd() * (bz1 - bz0 + 260); let ok = true;
      for (const s of this.secs) if (x > s.x0 - 16 && x < s.x1 + 16 && z > s.z0 - 16 && z < s.z1 + 16) { ok = false; break; }
      if (!ok) continue;
      const hgt = 14 + this.rnd() * (t === 'neon' ? 80 : 46), wdt = t === 'neon' ? 9 + this.rnd() * 12 : t === 'wood' ? 5 + this.rnd() * 5 : 6 + this.rnd() * 12;
      d.position.set(x, this.seaY + hgt / 2 - 1, z); d.rotation.set(0, t === 'neon' ? 0 : this.rnd() * 6.28, t === 'prism' ? (this.rnd() - 0.5) * 0.5 : 0); d.scale.set(wdt, hgt, wdt); d.updateMatrix(); a.setMatrixAt(n, d.matrix);
      if (b) { const k = t === 'wood' ? wdt * 3.2 : t === 'gear' ? wdt * 1.6 : 2.5; d.position.y = this.seaY + hgt + (t === 'wood' ? k * 0.2 : t === 'gear' ? -hgt * 0.3 : 0.5); d.rotation.set(t === 'gear' ? 0 : 0, this.rnd() * 6.28, 0); d.scale.set(k, t === 'wood' ? k * 0.8 : k, k); d.updateMatrix(); b.setMatrixAt(n, d.matrix); }
      n++;
    }
    a.count = n; a.instanceMatrix.needsUpdate = true; if (b) { b.count = n; b.instanceMatrix.needsUpdate = true; }
  }
}

// waves: arrays of [type, count]
const G = 'grunt', P = 'spit', B = 'brute', Y = 'fly';
export const REALMS = [
  { name: 'Emberfall Canyon', theme: 'ember', music: 'ember', boss: 'maw', bossName: 'Magmaw the Molten', tag: 'Koa\u2019s volcanic home, where rivers of lava light the night.',
    build(b) { b.start(); b.walk(12); b.stairs(5); b.hops(3, 2.8, 0.5); b.arena(22, [[[G, 3]], [[G, 4]]]); b.checkpoint(); b.climb(6); b.walk(10); b.turn(1); b.movers('side', 2); b.pillars(5); b.arena(24, [[[G, 3], [P, 2]], [[B, 1], [G, 2]]]); b.checkpoint(); b.turn(-1); b.tower(5); b.bridge(12); b.hops(4, 3, 0.4); b.checkpoint(); b.walk(8); b.arena(30, [], 'maw'); } },
  { name: 'Whisperwood', theme: 'wood', music: 'wood', boss: 'thorn', bossName: 'Thornmother', tag: 'Pip\u2019s ancient forest of giant trees and glowing mushrooms.',
    build(b) { b.start(); b.hops(4, 3, 0.6); b.walk(10); b.arena(22, [[[G, 4]], [[Y, 4], [G, 2]]]); b.checkpoint(); b.movers('lift', 3); b.turn(-1); b.bridge(14); b.climb(8); b.arena(24, [[[P, 3], [G, 3]], [[B, 1], [Y, 3]]]); b.checkpoint(); b.turn(1); b.pillars(7); b.movers('fwd'); b.tower(6); b.checkpoint(); b.arena(26, [[[G, 5], [P, 2]], [[B, 2]]]); b.checkpoint(); b.walk(8); b.arena(30, [], 'thorn'); } },
  { name: 'Neon Harbor', theme: 'neon', music: 'neon', boss: 'jammer', bossName: 'Static, the Signal Thief', tag: 'Kiko and Rae\u2019s rooftop city that never sleeps.',
    build(b) { b.start(); b.walk(10); b.climb(7); b.hops(5, 3.4, 0.5); b.arena(24, [[[G, 4], [P, 2]], [[Y, 5]], [[B, 1], [P, 2]]]); b.checkpoint(); b.movers('side', 3); b.turn(1); b.tower(6); b.bridge(16); b.arena(24, [[[P, 4]], [[B, 2], [G, 3]]]); b.checkpoint(); b.turn(-1); b.movers('lift', 4); b.pillars(8); b.climb(10); b.checkpoint(); b.arena(26, [[[G, 5], [Y, 3]], [[B, 2], [P, 3]]]); b.checkpoint(); b.walk(8); b.arena(32, [], 'jammer'); } },
  { name: 'The Gearworks', theme: 'gear', music: 'gear', boss: 'cogg', bossName: 'Overseer Cogg', tag: 'Zipp and Aegis\u2019s clockwork world of pistons and giant cogs.',
    build(b) { b.start(); b.movers('fwd'); b.stairs(6); b.arena(24, [[[G, 5]], [[B, 1], [P, 3]]]); b.checkpoint(); b.movers('lift', 3); b.movers('side', 3); b.turn(-1); b.climb(9); b.pillars(7); b.arena(26, [[[P, 3], [Y, 4]], [[B, 2], [G, 4]]]); b.checkpoint(); b.turn(1); b.tower(7); b.bridge(14); b.movers('side', 4); b.checkpoint(); b.hops(5, 3.5, 0.7); b.arena(26, [[[G, 6], [P, 2]], [[B, 3]], [[Y, 6], [P, 2]]]); b.checkpoint(); b.walk(8); b.arena(32, [], 'cogg'); } },
  { name: 'Prism Spire', theme: 'prism', music: 'prism', boss: 'king', bossName: 'The Null King', tag: 'Prisma\u2019s crystal peak, where the Heartspark once shone.',
    build(b) { b.start(); b.hops(5, 3.5, 0.8); b.climb(8); b.arena(24, [[[G, 4], [Y, 4]], [[B, 2], [P, 2]]]); b.checkpoint(); b.movers('lift', 4); b.turn(1); b.pillars(8); b.tower(7); b.arena(26, [[[P, 4], [G, 4]], [[B, 2], [Y, 4]], [[B, 3]]]); b.checkpoint(); b.turn(-1); b.movers('fwd'); b.bridge(16); b.climb(11); b.movers('side', 4); b.checkpoint(); b.hops(6, 3.6, 0.7); b.arena(28, [[[G, 6], [P, 3]], [[B, 2], [Y, 5]], [[B, 3], [P, 3]]]); b.checkpoint(); b.stairs(8, 8); b.walk(10, 8); b.arena(36, [], 'king'); } },
];

export function buildLevel(idx, scene) {
  const def = REALMS[idx], th = THEMES[def.theme], world = new World(), b = new Builder(scene, world, th, def.theme);
  b.rs = 777 + idx * 131; def.build(b); b.finalize(); world.killY = b.seaY - 0.5;
  let minY = 1e9; for (const s of b.secs) minY = Math.min(minY, s.y0);
  return { def, th, world, spawn: b.spawn, cps: b.cps, arenas: b.arenas, sparks: b.sparks, sparkMesh: b.sparkMesh, wps: b.wps, finish: b.finish, movers: b.mvList, anim: b.anim, secs: b.secs, seaY: b.seaY };
}

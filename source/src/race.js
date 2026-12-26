// Racing mode: five tracks, drift boosts, boost pads, items, CPU racers with three difficulty levels, online for three players.
import { THREE, gfx, THEMES, buildEnv, buildSea, Particles, mat, cmat, glow, ptex, boxUV, lerp, clamp, damp, angLerp, disposeScene, mergeGeometries } from './gfx.js';
import { GEO } from './heroes.js';
import { HEROES } from './heroes.js';
import { buildKart, newKartState, stepKart, confine, locate, MAXSPEED, TRAILS } from './kart.js';
import { input } from './input.js';
import { audio } from './audio.js';
import { net } from './net.js';
import { save } from './save.js';

const lem = (n, ax, az) => Array.from({ length: n }, (_, k) => { const t = k / n * Math.PI * 2; return [ax * Math.cos(t), 5 + 5 * Math.sin(t), az * Math.sin(2 * t)]; });
export const TRACKS = [
  { name: 'Ember Speedway', theme: 'ember', music: 'race0', tag: 'A fast oval around a sleeping volcano. Great for learning to drift.',
    pts: [[0, 0, 0], [80, 0, 0], [150, 0, 20], [185, 3, 75], [170, 6, 140], [110, 6, 175], [40, 3, 165], [0, 1, 120], [-50, 0, 110], [-95, 0, 70], [-100, 0, 20], [-60, 0, 0]], pads: [0.07, 0.4, 0.68], boxes: [0.16, 0.5, 0.8] },
  { name: 'Whisperwood Run', theme: 'wood', music: 'race1', tag: 'Flowing S-bends over the forest canopy.',
    pts: [[0, 0, 0], [70, 0, -10], [130, 2, 30], [110, 5, 90], [150, 8, 150], [110, 10, 210], [40, 8, 200], [10, 5, 140], [-40, 3, 160], [-100, 2, 130], [-110, 0, 60], [-70, 0, 10]], pads: [0.1, 0.36, 0.62, 0.88], boxes: [0.2, 0.47, 0.75] },
  { name: 'Harbor Lights', theme: 'neon', music: 'race2', tag: 'A figure-eight through the neon skyline, with a bridge over the crossing.',
    pts: lem(12, 140, 90), pads: [0.04, 0.3, 0.54, 0.8], boxes: [0.12, 0.38, 0.62, 0.88] },
  { name: 'Cog Canyon', theme: 'gear', music: 'race3', tag: 'Tight hairpins between giant turning gears.',
    pts: [[0, 0, 0], [90, 0, 0], [150, 0, 25], [160, 2, 80], [110, 4, 95], [60, 4, 70], [30, 6, 110], [70, 8, 150], [140, 8, 150], [170, 6, 200], [110, 4, 235], [20, 2, 220], [-50, 0, 180], [-80, 0, 110], [-60, 0, 40]], pads: [0.05, 0.47, 0.73, 0.9], boxes: [0.14, 0.4, 0.6, 0.83] },
  { name: 'Prism Skyway', theme: 'prism', music: 'race4', tag: 'A crystal road that climbs into the aurora and dives back down.',
    pts: [[0, 0, 0], [90, 0, 0], [160, 6, 50], [150, 16, 130], [80, 24, 170], [0, 28, 150], [-60, 22, 190], [-130, 14, 160], [-150, 8, 80], [-120, 3, 10], [-60, 0, -10]], pads: [0.06, 0.3, 0.55, 0.78], boxes: [0.15, 0.42, 0.66, 0.9] },
];
export const ITEMS = { nitro: { name: 'Nitro', c: 0xffa030, icon: '\u26A1' }, orb: { name: 'Zap Orb', c: 0x40d8ff, icon: '\u25CF' }, seek: { name: 'Seeker', c: 0xff4fc3, icon: '\u27A4' }, slime: { name: 'Slime', c: 0x7dff5a, icon: '\u2620' }, shield: { name: 'Bubble', c: 0x60e0ff, icon: '\u25EF' } };
ITEMS.slime.icon = '\u{1F4A7}'; ITEMS.nitro.icon = '\u{1F525}'; ITEMS.orb.icon = '\u{1F535}'; ITEMS.seek.icon = '\u{1F680}'; ITEMS.shield.icon = '\u{1F6E1}';
const DIFF = [{ mul: 0.84, corner: 34, boost: 0 }, { mul: 0.93, corner: 27, boost: 0.5 }, { mul: 1.0, corner: 21, boost: 0.9 }];
const PTS = [10, 8, 6, 5, 4, 3, 2, 1];
const DRIFTC = [0xcccccc, 0x40ffd0, 0xffc030, 0xff40c0];

// ---------------- track building ----------------
export function buildTrack(idx, scene) {
  const def = TRACKS[idx], th = THEMES[def.theme], hw = 10;
  const curve = new THREE.CatmullRomCurve3(def.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), true, 'centripetal');
  const L = curve.getLength(), n = Math.round(L / 2.5), step = L / n, sp = curve.getSpacedPoints(n);
  const T = { n, step, hw, L, px: new Float32Array(n), py: new Float32Array(n), pz: new Float32Array(n), tx: new Float32Array(n), tz: new Float32Array(n), rx: new Float32Array(n), rz: new Float32Array(n), curv: new Float32Array(n), cvA: new Float32Array(n), def, th };
  for (let i = 0; i < n; i++) { T.px[i] = sp[i].x; T.py[i] = sp[i].y; T.pz[i] = sp[i].z; }
  for (let k = 0; k < 3; k++) { const y = Float32Array.from(T.py); for (let i = 0; i < n; i++) T.py[i] = (y[(i - 2 + n) % n] + y[(i - 1 + n) % n] + y[i] + y[(i + 1) % n] + y[(i + 2) % n]) / 5; }
  for (let i = 0; i < n; i++) { const a = (i - 1 + n) % n, b = (i + 1) % n; let dx = T.px[b] - T.px[a], dz = T.pz[b] - T.pz[a]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; T.tx[i] = dx; T.tz[i] = dz; T.rx[i] = -dz; T.rz[i] = dx; }
  for (let i = 0; i < n; i++) { const a = (i - 3 + n) % n, b = (i + 3) % n; T.curv[i] = Math.abs(Math.atan2(T.tx[a] * T.tz[b] - T.tz[a] * T.tx[b], T.tx[a] * T.tx[b] + T.tz[a] * T.tz[b])) / (6 * step); }
  for (let i = 0; i < n; i++) { let m = 0; for (let k = 2; k < 22; k++) m = Math.max(m, T.curv[(i + k) % n]); T.cvA[i] = m; }
  if (!scene) return T;
  let minY = 1e9; for (let i = 0; i < n; i++) minY = Math.min(minY, T.py[i]); T.seaY = minY - 13;

  // extrude a cross-section profile [[lateral, height], ...] along the centre line
  const ribbon = (prof, m, vScale = 12, shadow = true) => {
    const pos = [], uv = [], ix = [];
    for (let s = 0; s < prof.length - 1; s++) {
      const a = prof[s], b = prof[s + 1], base = pos.length / 3, ua = s / (prof.length - 1), ub = (s + 1) / (prof.length - 1);
      for (let i = 0; i <= n; i++) { const j = i % n, v = i * step / vScale; pos.push(T.px[j] + T.rx[j] * a[0], T.py[j] + a[1], T.pz[j] + T.rz[j] * a[0], T.px[j] + T.rx[j] * b[0], T.py[j] + b[1], T.pz[j] + T.rz[j] * b[0]); uv.push(ua, v, ub, v); }
      for (let i = 0; i < n; i++) { const k = base + i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
    const me = new THREE.Mesh(g, m); me.receiveShadow = true; me.castShadow = shadow; scene.add(me); return me;
  };
  const night = def.theme === 'neon' || def.theme === 'prism' || def.theme === 'ember';
  const roadT = ptex('road', def.theme === 'prism' ? 0x3a3470 : def.theme === 'wood' ? 0x5a5650 : 0x3a3c44, 0xf4f4f4);
  const roadM = new THREE.MeshStandardMaterial({ map: roadT, roughness: def.theme === 'prism' ? 0.25 : 0.8, metalness: def.theme === 'prism' ? 0.5 : 0.05, side: THREE.DoubleSide, emissive: night ? th.accent : 0x000000, emissiveMap: night ? ptex('roadE', 0, 0) : null, emissiveIntensity: 0.55 });
  ribbon([[hw, 0], [-hw, 0]], roadM, 12, false);
  const stripe = ptex('stripes', th.trim, 0xffffff).clone(); stripe.needsUpdate = true;
  const wallM = new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.5, metalness: 0.3, emissive: th.trim, emissiveIntensity: night ? 0.5 : 0.12, side: THREE.DoubleSide });
  ribbon([[hw, 0], [hw, 1.0], [hw + 0.8, 1.0], [hw + 0.8, -0.3]], wallM, 6); ribbon([[-hw - 0.8, -0.3], [-hw - 0.8, 1.0], [-hw, 1.0], [-hw, 0]], wallM, 6);
  ribbon([[hw + 0.8, -0.3], [hw + 0.3, -1.3], [-hw - 0.3, -1.3], [-hw - 0.8, -0.3]], mat(th.side[0], th.side[1], th.side[2]), 16);

  // supports, light posts, arches (merged per material)
  const buckets = new Map(), M4 = new THREE.Matrix4(), Qn = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const add = (g, m, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) => { const c = g.clone(); Qn.setFromAxisAngle(UP, ry); M4.compose(V.set(x, y, z), Qn, S.set(sx, sy, sz)); c.applyMatrix4(M4); let b = buckets.get(m); if (!b) buckets.set(m, b = []); b.push(c); };
  const sideM = mat(th.side[0], th.side[1], th.side[2]), trimM = glow(th.trim, 2), accM = glow(th.accent, 2.2), darkM = cmat(0x1a1c24, { rough: 0.5, metal: 0.5 });
  const lowerNear = (i) => { for (let j = 0; j < n; j += 3) { if (Math.abs(((j - i + n * 1.5) % n) - n / 2) < 30) continue; if (T.py[j] < T.py[i] - 4 && (T.px[j] - T.px[i]) ** 2 + (T.pz[j] - T.pz[i]) ** 2 < 17 * 17) return true; } return false; };
  for (let i = 0; i < n; i += 14) { if (lowerNear(i)) continue; const h = T.py[i] - 1.3 - T.seaY + 1; add(GEO.cyl(1.5, 2.1, 1, 10), sideM, T.px[i], T.py[i] - 1.3 - h / 2, T.pz[i], 1, h, 1); add(GEO.cyl(2.2, 1.6, 1.2, 10), sideM, T.px[i], T.py[i] - 1.9, T.pz[i]); }
  for (let i = 0; i < n; i += 9) { const s = (i / 9) % 2 ? 1 : -1, x = T.px[i] + T.rx[i] * s * (hw + 0.4), z = T.pz[i] + T.rz[i] * s * (hw + 0.4), y = T.py[i]; add(GEO.cyl(0.09, 0.12, 4.2, 6), darkM, x, y + 3.0, z); add(GEO.sph(0.36, 8), (i / 9) % 4 < 2 ? trimM : accM, x, y + 5.2, z); }
  const ang = (i) => Math.atan2(T.tx[i], T.tz[i]);
  const arch = (i, m) => { const a = ang(i), y = T.py[i]; for (const s of [-1, 1]) add(GEO.cyl(0.45, 0.6, 9, 8), sideM, T.px[i] + T.rx[i] * s * (hw + 1.4), y + 4.2, T.pz[i] + T.rz[i] * s * (hw + 1.4)); add(boxUV(hw * 2 + 4, 1.1, 1.1, 4), sideM, T.px[i], y + 9, T.pz[i], 1, 1, 1, a); add(boxUV(hw * 2 + 3, 0.34, 1.2, 4), m, T.px[i], y + 8.3, T.pz[i], 1, 1, 1, a); };
  for (let k = 1; k < 7; k++) arch(Math.round(n * k / 7), k % 2 ? trimM : accM);
  // start / finish gantry + line
  { const y = T.py[0], a = ang(0); for (const s of [-1, 1]) add(GEO.cyl(0.6, 0.8, 11, 10), darkM, T.px[0] + T.rx[0] * s * (hw + 1.5), y + 5, T.pz[0] + T.rz[0] * s * (hw + 1.5)); const ck = new THREE.MeshStandardMaterial({ map: ptex('checker', 0xffffff, 0x111111), roughness: 0.6 }); add(boxUV(hw * 2 + 4.4, 2.2, 0.8, 2.2), ck, T.px[0], y + 10.2, T.pz[0], 1, 1, 1, a);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 3), new THREE.MeshStandardMaterial({ map: ptex('checker', 0xffffff, 0x111111), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); line.material.map = line.material.map.clone(); line.material.map.repeat.set(3, 0.45); line.material.map.needsUpdate = true; line.rotation.order = 'YXZ'; line.rotation.set(-Math.PI / 2, a, 0); line.position.set(T.px[0], y + 0.03, T.pz[0]); scene.add(line); }
  for (const [m, list] of buckets) { const g = mergeGeometries(list.map((x) => { const y = x.index ? x.toNonIndexed() : x; for (const k of Object.keys(y.attributes)) if (!['position', 'normal', 'uv'].includes(k)) y.deleteAttribute(k); return y; }), false); const me = new THREE.Mesh(g, m); me.castShadow = true; me.receiveShadow = true; scene.add(me); }

  // boost pads
  T.pads = []; const chev = ptex('chevron', th.accent, 0).clone(); chev.needsUpdate = true; chev.repeat.set(1, 1.5); T.chev = chev;
  const padM = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffffff, emissiveMap: chev, emissiveIntensity: 2.4, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  def.pads.forEach((f, pi) => { const i = Math.round(f * n) % n, lat = (pi % 3 - 1) * 4.5, m = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 9), padM); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2 + Math.atan2(T.py[(i + 2) % n] - T.py[(i - 2 + n) % n], step * 4), ang(i), 0); m.position.set(T.px[i] + T.rx[i] * lat, T.py[i] + 0.05, T.pz[i] + T.rz[i] * lat); scene.add(m); T.pads.push({ i, lat }); });
  // item boxes
  T.boxes = []; const boxM = glow(0xffe860, 2.4), shellM = cmat(0xffffff, { a: 0.16, rough: 0.1, nocache: true });
  def.boxes.forEach((f) => { const i = Math.round(f * n) % n; for (const lat of [-6, -2, 2, 6]) { const g = new THREE.Group(); g.add(new THREE.Mesh(GEO.oct(0.62), boxM)); const sh = new THREE.Mesh(GEO.rbox(1.7, 1.7, 1.7, 0.2), shellM); g.add(sh); g.position.set(T.px[i] + T.rx[i] * lat, T.py[i] + 1.5, T.pz[i] + T.rz[i] * lat); scene.add(g); T.boxes.push({ id: T.boxes.length, i, lat, x: g.position.x, y: g.position.y, z: g.position.z, g, until: 0 }); } });

  // far scenery rising out of the sea
  const N2 = 150, d = new THREE.Object3D(), t = def.theme; let rs = 99 + idx * 17; const rnd = () => ((rs = (rs * 16807) % 2147483647) - 1) / 2147483646;
  const g1 = t === 'neon' ? boxUV(1, 1, 1, 0.12) : t === 'prism' ? new THREE.OctahedronGeometry(0.5, 0) : t === 'gear' ? new THREE.CylinderGeometry(0.4, 0.5, 1, 10) : t === 'wood' ? new THREE.CylinderGeometry(0.16, 0.26, 1, 8) : new THREE.ConeGeometry(0.5, 1, 7);
  const m1 = t === 'neon' ? mat('windows', 0x1a1c2c, 0xffd070) : t === 'prism' ? mat('crystal', th.side[1], th.side[2]) : t === 'gear' ? mat('panel', 0x565a62, 0xffb020) : t === 'wood' ? mat('wood', 0x6a4a2c, 0x33200f) : sideM;
  const A = new THREE.InstancedMesh(g1, m1, N2); scene.add(A); let B = null;
  if (t === 'wood' || t === 'ember' || t === 'gear') { B = new THREE.InstancedMesh(t === 'wood' ? new THREE.IcosahedronGeometry(0.5, 1) : t === 'gear' ? new THREE.TorusGeometry(0.5, 0.12, 8, 14) : new THREE.OctahedronGeometry(0.5, 0), t === 'wood' ? cmat(0x3d9148, { rough: 0.95, flat: true }) : t === 'gear' ? cmat(0xb07830, { rough: 0.35, metal: 0.9 }) : trimM, N2); scene.add(B); T.spinners = t === 'gear' ? B : null; }
  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9; for (let i = 0; i < n; i++) { bx0 = Math.min(bx0, T.px[i]); bx1 = Math.max(bx1, T.px[i]); bz0 = Math.min(bz0, T.pz[i]); bz1 = Math.max(bz1, T.pz[i]); }
  T.bounds = [bx0, bx1, bz0, bz1];
  let c = 0, tries = 0;
  while (c < N2 && tries++ < 5000) {
    const x = bx0 - 110 + rnd() * (bx1 - bx0 + 220), z = bz0 - 110 + rnd() * (bz1 - bz0 + 220); let ok = true;
    for (let i = 0; i < n; i += 3) if ((T.px[i] - x) ** 2 + (T.pz[i] - z) ** 2 < 30 * 30) { ok = false; break; }
    if (!ok) continue;
    const hgt = 16 + rnd() * (t === 'neon' ? 80 : 50), wdt = t === 'neon' ? 9 + rnd() * 12 : t === 'wood' ? 5 + rnd() * 5 : 6 + rnd() * 12;
    d.position.set(x, T.seaY + hgt / 2 - 1, z); d.rotation.set(0, t === 'neon' ? 0 : rnd() * 6.28, t === 'prism' ? (rnd() - 0.5) * 0.5 : 0); d.scale.set(wdt, hgt, wdt); d.updateMatrix(); A.setMatrixAt(c, d.matrix);
    if (B) { const k = t === 'wood' ? wdt * 3.2 : t === 'gear' ? wdt * 1.6 : 2.5; d.position.y = T.seaY + hgt + (t === 'wood' ? k * 0.2 : t === 'gear' ? -hgt * 0.3 : 0.5); d.rotation.set(0, rnd() * 6.28, 0); d.scale.set(k, t === 'wood' ? k * 0.8 : k, k); d.updateMatrix(); B.setMatrixAt(c, d.matrix); }
    c++;
  }
  A.count = c; A.instanceMatrix.needsUpdate = true; if (B) { B.count = c; B.instanceMatrix.needsUpdate = true; }
  return T;
}

// ---------------- the race ----------------
export class Race {
  // o: { track, laps, diff, t0, bots:[{id,hero,cfg,name}], cup, round }
  constructor(app, o) {
    this.app = app; this.ui = app.ui; this.o = o; this.t0 = o.t0; this.time = 0; this.laps = o.laps;
    const scene = this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(68, 1, 0.2, gfx.q.far);
    const T = this.T = buildTrack(o.track, scene); this.env = buildEnv(scene, T.th); this.sea = buildSea(scene, T.th, T.seaY); this.fx = new Particles(scene, 1800);
    this.karts = []; this.byId = new Map(); this.proj = new Map(); this.slimes = new Map(); this.pid = 1; this.done = false; this.finList = []; this.sendT = 0; this.hudT = 0; this.mapT = 0; this.camYaw = 0; this.fov = 68; this.went = false; this.paused = false; this.firstFin = -1;
    // grid order: on Easy the CPU racers start behind you, on Hard in front
    const humans = [...net.players].sort((a, b) => a.id - b.id).map((p) => ({ id: p.id, hero: p.hero | 0, cfg: p.kart || {}, name: p.name, human: true }));
    const bots = o.bots.map((b) => ({ ...b, bot: true })), front = o.diff === 0 ? 0 : o.diff === 1 ? Math.floor(bots.length / 2) : bots.length;
    const grid = [...bots.slice(0, front), ...humans, ...bots.slice(front)];
    grid.forEach((g, s) => {
      const k = newKartState(), i = (T.n - 5 - Math.floor(s / 2) * 5 + T.n) % T.n, lat = (s % 2 ? 3.6 : -3.6);
      k.idx = i; k.x = T.px[i] + T.rx[i] * lat; k.z = T.pz[i] + T.rz[i] * lat; k.y = T.py[i]; k.yaw = k.mAng = Math.atan2(T.tx[i], T.tz[i]); k.lap = -1; k.stage = 2; k.prevIdx = i;
      const cfg = { body: 0, paint: 0, accent: 1, wheels: 0, trail: 0, ...g.cfg }, model = buildKart(cfg, g.hero, !(g.id === net.id && !g.bot)); scene.add(model.g); model.update(k, 0);
      const kt = { id: g.id, name: g.name, hero: g.hero, cfg, k, model, bot: !!g.bot, me: g.id === net.id && !g.bot, owned: false, rank: s + 1, lapStart: 0, best: 0, tg: null, ai: null, lastSeen: 0 };
      kt.owned = kt.me || (kt.bot && net.isHost);
      if (kt.bot) { const D = DIFF[o.diff]; k.mul = D.mul * (0.985 + Math.random() * 0.03); kt.ai = { lane: lat, laneCur: lat, laneT: Math.random() * 3, itemT: 0, wasCorner: false, react: 0.05 + Math.random() * 0.4, base: k.mul }; }
      if (!kt.owned) kt.tg = { x: k.x, z: k.z, yaw: k.yaw, mAng: k.yaw, speed: 0 };
      this.karts.push(kt); this.byId.set(kt.id, kt); if (kt.me) this.me = kt;
    });
    this.camYaw = this.me.k.yaw;
    this.ui.raceStart(T.def.name, this.laps); this.buildMap();
    audio.music(T.def.music); input.setMode('race', false);
    this.handlers();
  }
  ev(type, k) {
    const kt = this.kOf(k), mine = kt && kt.me;
    if (type === 'hop' && mine) audio.sfx('drift'); else if (type === 'turbo') { if (mine) audio.sfx('boost'); } else if (type === 'charge' && mine && k.driftLvl > 0) audio.sfx('turbo', 1, 0.8 + k.driftLvl * 0.25); else if (type === 'wall' && mine) { audio.sfx('wall'); this.shake = 0.25; }
  }
  kOf(k) { for (const kt of this.karts) if (kt.k === k) return kt; return null; }

  handlers() {
    const H = (t, f) => net.on(t, f);
    const apply = (d) => { const kt = this.byId.get(d[0]); if (!kt || kt.owned) return; const k = kt.k, tg = kt.tg; tg.x = d[1]; tg.z = d[2]; tg.yaw = d[3]; tg.speed = d[4]; tg.mAng = d[8]; k.idx = d[5]; k.lap = d[6]; const f = d[7]; k.drift = (f & 3) === 1 ? 1 : (f & 3) === 2 ? -1 : 0; k.driftT = k.drift ? 1 : 0; k.boostT = f & 4 ? 0.3 : 0; if (f & 8 && k.spinT <= 0) k.spinT = 1.1; k.shield = f & 16 ? 1 : 0; if (f & 32) k.finished = true; k.driftLvl = (f >> 6) & 3; k.frac = 0; kt.lastSeen = this.time; };
    H('ks', (d) => apply(d)); H('bs', (list) => { for (const d of list) apply(d); });
    H('ib', (d) => { const b = this.T.boxes[d.i]; if (b) { b.until = this.time + 4; this.fx.emit(b.x, b.y, b.z, 0xffe860, 12, { speed: 5, life: 0.4 }); } });
    H('pj', (d) => this.addProj(d));
    H('ph', (d) => { const p = this.proj.get(d.id); if (p) { this.scene.remove(p.m); this.proj.delete(d.id); } this.onHit(d.v); });
    H('sl', (d) => this.addSlime(d));
    H('slh', (d) => { const s = this.slimes.get(d.id); if (s) { this.scene.remove(s.m); this.slimes.delete(d.id); } this.onHit(d.v, true); });
    H('kfin', (d) => { if (!net.isHost) return; this.hostFinish(d.id, d.t); });
    H('rres', (d) => { if (this.done) return; this.done = true; audio.engine(false); this.app.raceDone(d, this.o); });
    net.onLeave = (id) => { const kt = this.byId.get(id); if (kt && !kt.bot) { kt.gone = true; kt.k.finished = true; kt.model.g.visible = false; this.ui.toast(kt.name + ' left the race', 2.5); if (net.isHost) this.checkEnd(); } };
  }

  // ---- items ----
  roll(kt) { const n = this.karts.length, f = n > 1 ? (kt.rank - 1) / (n - 1) : 0.5; const w = [['nitro', 2 + 3 * f], ['orb', 3], ['seek', kt.rank === 1 ? 0 : 1 + 4 * f], ['slime', 3 - 2 * f], ['shield', 2 - f]]; let tot = 0; for (const x of w) tot += x[1]; let r = Math.random() * tot; for (const x of w) { r -= x[1]; if (r <= 0) return x[0]; } return 'nitro'; }
  useItem(kt) {
    const k = kt.k, it = k.item; if (!it) return; k.item = null;
    const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
    if (it === 'nitro') { k.boostT = Math.max(k.boostT, 1.7); if (kt.me) audio.sfx('boost'); }
    else if (it === 'shield') { k.shield = 9; if (kt.me) audio.sfx('shield'); }
    else if (it === 'slime') net.all('sl', { id: kt.id * 10000 + this.pid++, o: kt.id, x: +(k.x - fx * 3).toFixed(2), z: +(k.z - fz * 3).toFixed(2), i: k.idx });
    else { let tg = -1; if (it === 'seek') { const a = this.karts.find((q) => q.rank === kt.rank - 1); tg = a ? a.id : -1; }
      net.all('pj', { id: kt.id * 10000 + this.pid++, k: tg >= 0 ? 'seek' : 'orb', o: kt.id, x: +(k.x + fx * 2.6).toFixed(2), z: +(k.z + fz * 2.6).toFixed(2), a: +k.yaw.toFixed(3), i: k.idx, lat: +k.lat.toFixed(2), tg }); }
  }
  addProj(d) {
    const c = d.k === 'seek' ? 0xff4fc3 : 0x40d8ff, m = new THREE.Mesh(d.k === 'seek' ? GEO.cone(0.45, 1.5, 8) : GEO.sph(0.6, 12), glow(c, 3.5)); this.scene.add(m);
    this.proj.set(d.id, { ...d, m, c, idx: d.i, sf: d.i + 1, life: d.k === 'seek' ? 10 : 7, bounces: 0, y: 0, age: 0 }); if (this.near(d.x, d.z)) audio.sfx('zap', 0.7);
  }
  addSlime(d) { const m = new THREE.Mesh(GEO.sph(1.1, 14), cmat(0x7dff5a, { e: 0x30c020, ei: 0.8, rough: 0.2, nocache: true })); const i = d.i; m.scale.set(1.3, 0.3, 1.3); m.position.set(d.x, this.T.py[i] + 0.25, d.z); this.scene.add(m); this.slimes.set(d.id, { ...d, m, life: 40, age: 0 }); if (this.near(d.x, d.z)) audio.sfx('slime'); }
  near(x, z) { const k = this.me.k; return (k.x - x) ** 2 + (k.z - z) ** 2 < 70 * 70; }
  onHit(vid, slime) {
    const kt = this.byId.get(vid); if (!kt) return; const k = kt.k;
    this.fx.emit(k.x, k.y + 1, k.z, slime ? 0x7dff5a : 0xffffff, 30, { speed: 8, life: 0.6, size: 0.5 });
    if (kt.owned) { if (k.shield > 0) { k.shield = 0; k.inv = 1; if (kt.me) audio.sfx('shield'); return; } k.spinT = 1.1; k.inv = 2.6; k.drift = 0; k.driftT = 0; k.driftLvl = 0; k.boostT = 0; }
    if (kt.me) { audio.sfx('spin'); this.shake = 0.6; } else if (this.near(k.x, k.z)) audio.sfx('spin', 0.4);
  }
  updateProj(dt) {
    const T = this.T, N = T.n;
    for (const p of this.proj.values()) {
      p.life -= dt; p.age += dt;
      if (p.k === 'orb') {
        p.x += Math.sin(p.a) * 60 * dt; p.z += Math.cos(p.a) * 60 * dt; locate(p, T, 6, 30);
        const lim = T.hw - 0.7; if (Math.abs(p.lat) > lim) { const i = p.idx, s = Math.sign(p.lat), over = p.lat - s * lim; p.x -= T.rx[i] * over; p.z -= T.rz[i] * over; let dx = Math.sin(p.a), dz = Math.cos(p.a); const dn = dx * T.rx[i] + dz * T.rz[i]; dx -= 2 * dn * T.rx[i]; dz -= 2 * dn * T.rz[i]; p.a = Math.atan2(dx, dz); p.bounces++; }
        p.y = T.py[p.idx] + 0.9;
      } else {
        p.sf += 78 / T.step * dt; const i = Math.floor(p.sf) % N, f = p.sf - Math.floor(p.sf), j = (i + 1) % N; p.idx = i;
        const tg = this.byId.get(p.tg); if (tg) { const ahead = ((tg.k.idx - i) % N + N) % N; if (ahead < 60) p.lat = damp(p.lat, tg.k.lat, 4, dt); else if (ahead > N - 12) p.life = Math.min(p.life, 0.3); }
        p.x = lerp(T.px[i], T.px[j], f) + T.rx[i] * p.lat; p.z = lerp(T.pz[i], T.pz[j], f) + T.rz[i] * p.lat; p.y = lerp(T.py[i], T.py[j], f) + 1.1; p.m.rotation.set(Math.PI / 2, 0, 0); p.m.rotation.order = 'YXZ'; p.m.rotation.set(Math.PI / 2, Math.atan2(T.tx[i], T.tz[i]), 0);
      }
      p.m.position.set(p.x, p.y, p.z); if (Math.random() < 0.7) this.fx.emit(p.x, p.y, p.z, p.c, 1, { speed: 0.5, life: 0.3, grav: 0, up: 0, size: 0.5 });
      for (const kt of this.karts) { if (!kt.owned || kt.id === p.o || kt.k.inv > 0 || kt.k.finished) continue; const k = kt.k; if ((k.x - p.x) ** 2 + (k.z - p.z) ** 2 < 4.4 && Math.abs(k.y - p.y) < 3) { net.all('ph', { id: p.id, v: kt.id }); break; } }
      if (p.life <= 0 || p.bounces > 5) { this.fx.emit(p.x, p.y, p.z, p.c, 10, { speed: 4, life: 0.3 }); this.scene.remove(p.m); this.proj.delete(p.id); }
    }
    for (const s of this.slimes.values()) {
      s.life -= dt; s.age += dt; s.m.scale.set(1.3 + Math.sin(this.time * 4 + s.id) * 0.1, 0.3, 1.3 + Math.cos(this.time * 4 + s.id) * 0.1);
      for (const kt of this.karts) { if (!kt.owned || kt.k.inv > 0 || kt.k.finished || (kt.id === s.o && s.age < 1.2)) continue; const k = kt.k; if ((k.x - s.x) ** 2 + (k.z - s.z) ** 2 < 3.6 && Math.abs(k.y - s.m.position.y) < 3) { net.all('slh', { id: s.id, v: kt.id }); break; } }
      if (s.life <= 0) { this.scene.remove(s.m); this.slimes.delete(s.id); }
    }
  }

  // ---- per-kart logic for karts this machine owns (me, plus CPU racers on the host) ----
  afterStep(kt, dt) {
    const k = kt.k, T = this.T, N = T.n;
    // laps: must pass both checkpoints, then cross the line going forward
    const d = k.idx - k.prevIdx; k.prevIdx = k.idx;
    if (k.stage === 0 && k.idx > N * 0.3 && k.idx < N * 0.5) k.stage = 1; else if (k.stage === 1 && k.idx > N * 0.63 && k.idx < N * 0.85) k.stage = 2;
    if (d < -N / 2 && k.stage === 2) {
      k.lap++; k.stage = 0;
      if (k.lap > 0) { const lt = this.rt - kt.lapStart; if (!kt.best || lt < kt.best) kt.best = lt; if (kt.me && !k.finished) { if (k.lap < this.laps) { audio.sfx('lap'); this.ui.toast(k.lap === this.laps - 1 ? 'Final lap!' : 'Lap ' + (k.lap + 1), 1.8); } const s = save.data; if (!s.bestLap[this.o.track] || lt < s.bestLap[this.o.track]) { s.bestLap[this.o.track] = +lt.toFixed(2); save.write(); } } }
      kt.lapStart = this.rt;
      if (k.lap >= this.laps && !k.finished) { k.finished = true; k.finishTime = this.rt; k.item = null; if (kt.me) { audio.sfx('win'); this.ui.count('FINISH!'); } net.toHost('kfin', { id: kt.id, t: +this.rt.toFixed(2) }); }
    }
    k.prog = k.lap * N + k.idx + k.frac;
    // boost pads
    for (const p of T.pads) { const di = ((k.idx - p.i + N * 1.5) % N) - N / 2; if (di >= -1 && di <= 3 && Math.abs(k.lat - p.lat) < 3.1 && k.boostT < 0.9) { k.boostT = 1.15; if (kt.me) audio.sfx('boost'); } }
    // item boxes
    if (!k.item && !k.finished) for (const b of T.boxes) { if (b.until > this.time) continue; const di = ((k.idx - b.i + N * 1.5) % N) - N / 2; if (di >= -1 && di <= 1 && Math.abs(k.lat - b.lat) < 2.1) { k.item = this.roll(kt); k.itemT = 0.9; b.until = this.time + 4; net.send('ib', { i: b.id }); this.fx.emit(b.x, b.y, b.z, 0xffe860, 12, { speed: 5, life: 0.4 }); if (kt.me) audio.sfx('item'); break; } }
    if (k.itemT > 0) k.itemT -= dt;
    // bump other karts
    for (const o of this.karts) { if (o === kt || o.gone) continue; const q = o.k, dx = k.x - q.x, dz = k.z - q.z, l2 = dx * dx + dz * dz; if (l2 < 5.3 && l2 > 1e-4 && Math.abs(k.y - q.y) < 2.5) { const l = Math.sqrt(l2), push = (2.3 - l) * (o.owned ? 0.5 : 0.8); k.x += dx / l * push; k.z += dz / l * push; if (o.owned) { q.x -= dx / l * push; q.z -= dz / l * push; } } }
    confine(k, T, dt, null);
    // stuck or going the wrong way
    const fwd = Math.sin(k.mAng) * T.tx[k.idx] + Math.cos(k.mAng) * T.tz[k.idx];
    k.wrongT = fwd < -0.3 && Math.abs(k.speed) > 5 ? k.wrongT + dt : 0;
    if (kt.bot) { k.stuckT = Math.abs(k.speed) < 3 && this.rt > 1 ? k.stuckT + dt : 0; if (k.stuckT > 2.5 || k.wrongT > 1.5) this.reset(kt); }
  }
  reset(kt) { const k = kt.k, T = this.T, i = k.idx; k.x = T.px[i]; k.z = T.pz[i]; k.y = T.py[i]; k.yaw = k.mAng = Math.atan2(T.tx[i], T.tz[i]); k.speed = 0; k.drift = 0; k.driftT = 0; k.spinT = 0; k.stuckT = 0; k.wrongT = 0; k.inv = 1.5; this.fx.emit(k.x, k.y + 1, k.z, 0xffffff, 20, { speed: 4, life: 0.5 }); }

  botCtrl(kt, dt, c) {
    const k = kt.k, ai = kt.ai, T = this.T, N = T.n, D = DIFF[this.o.diff];
    ai.laneT -= dt; if (ai.laneT <= 0) { ai.laneT = 2 + Math.random() * 3.5; ai.lane = (Math.random() * 2 - 1) * (T.hw - 3.6); }
    if (this.o.diff > 0) for (const s of this.slimes.values()) { const di = ((s.i - k.idx) % N + N) % N; if (di < 16) { const sl = (s.x - T.px[s.i]) * T.rx[s.i] + (s.z - T.pz[s.i]) * T.rz[s.i]; if (Math.abs(sl - ai.laneCur) < 3) ai.lane = clamp(sl + (sl > 0 ? -5 : 5), -(T.hw - 3), T.hw - 3); } }
    ai.laneCur = damp(ai.laneCur, ai.lane, 1.4, dt);
    const look = Math.round(4 + Math.abs(k.speed) * 0.24), i2 = (k.idx + look) % N, tx = T.px[i2] + T.rx[i2] * ai.laneCur, tz = T.pz[i2] + T.rz[i2] * ai.laneCur;
    let diff = Math.atan2(tx - k.x, tz - k.z) - k.yaw; diff = ((diff + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    c.steer = clamp(-diff * 2.6, -1, 1); c.drift = false;
    const cv = T.cvA[k.idx], safe = MAXSPEED * k.mul * (1 - clamp(cv * D.corner - 0.12, 0, 0.42));
    c.accel = k.speed < safe ? 1 : 0.2; c.brake = k.speed > safe + 5 ? 0.7 : 0;
    const corner = cv > 0.02; if (ai.wasCorner && !corner && D.boost > 0 && Math.random() < 0.7) k.boostT = Math.max(k.boostT, D.boost); ai.wasCorner = corner;
    // gentle rubber-banding so races stay close
    const mk = this.bestHuman; if (mk) { const gap = k.prog - mk.k.prog; k.mul = ai.base * (gap > 50 ? 0.94 : gap < -60 && this.o.diff > 0 ? 1.05 : 1); }
    if (k.item) { ai.itemT += dt; const it = k.item; let use = ai.itemT > 1.2 + Math.random() * 3; if (it === 'shield') use = ai.itemT > 0.5; if (it === 'nitro' && cv > 0.015) use = false; if (it === 'slime') { use = false; for (const o of this.karts) if (o !== kt && o.rank === kt.rank + 1 && k.prog - o.k.prog < 14) use = ai.itemT > 0.6; if (ai.itemT > 9) use = true; } if (use) { ai.itemT = 0; this.useItem(kt); } } else ai.itemT = 0;
  }

  hostFinish(id, t) { if (this.finList.some((f) => f.id === id)) return; this.finList.push({ id, t }); const kt = this.byId.get(id); if (kt && !kt.bot && this.firstFin < 0) this.firstFin = this.rt; this.checkEnd(); }
  checkEnd() {
    if (this.done || this.ending) return; const humans = this.karts.filter((k) => !k.bot && !k.gone);
    if (humans.every((h) => this.finList.some((f) => f.id === h.id)) || (this.firstFin >= 0 && this.rt - this.firstFin > 30)) {
      this.ending = true; this.endAt = this.rt + 2.6;
    }
  }
  postResults() {
    const rest = this.karts.filter((k) => !this.finList.some((f) => f.id === k.id)).sort((a, b) => b.k.prog - a.k.prog);
    // CPU racers still on track get a projected finishing time; only a human who ran out of time shows as DNF
    const est = (k) => +(this.rt + Math.max(1, this.laps * this.T.n - k.k.prog) * this.T.step / (MAXSPEED * 0.82 * k.k.mul)).toFixed(2);
    const order = [...this.finList.map((f) => ({ ...f })), ...rest.map((k) => ({ id: k.id, t: k.bot ? est(k) : null }))];
    net.all('rres', order.map((r, i) => { const kt = this.byId.get(r.id); return { id: r.id, name: kt.name, hero: kt.hero, bot: kt.bot, t: r.t, place: i + 1, pts: PTS[i] || 0, best: +(kt.best || 0).toFixed(2) }; }));
  }

  // ---- frame ----
  update(dt) {
    if (this.paused && !net.online) return;
    const T = this.T, me = this.me, k = me.k;
    this.time = net.now() - this.t0; if (this.fixedTime !== undefined) { this.fixedTime += dt; this.time = this.fixedTime; }
    this.rt = this.time - 3.4; // race clock: starts at GO
    const go = this.rt >= 0;
    if (!go) { const c = Math.ceil(-this.rt); if (c !== this.cnt && c <= 3) { this.cnt = c; this.ui.count(String(c)); audio.sfx('count'); } if (input.pressed.jump || (input.accel > 0.5 && !this.accWas)) this.revT = this.rt; this.accWas = input.accel > 0.5; }
    else if (!this.went) { this.went = true; this.ui.count('GO!'); audio.sfx('go'); if (this.revT !== undefined && this.revT > -0.42) { k.boostT = 1.3; audio.sfx('boost'); this.ui.toast('Rocket start!', 1.4); } for (const kt of this.karts) kt.lapStart = 0; }
    // rankings
    const order = this._ord || (this._ord = [...this.karts]); order.sort((a, b) => (b.k.finished ? 1e7 - (b.k.finishTime || 0) : b.k.prog) - (a.k.finished ? 1e7 - (a.k.finishTime || 0) : a.k.prog)); order.forEach((kt, i) => { kt.rank = i + 1; });
    this.bestHuman = null; for (const kt of order) if (!kt.bot && !kt.gone) { this.bestHuman = kt; break; }
    const c = this._c || (this._c = { steer: 0, accel: 0, brake: 0, drift: false });
    for (const kt of this.karts) {
      const q = kt.k;
      if (kt.owned) {
        if (!go) { c.steer = c.accel = c.brake = 0; c.drift = false; }
        else if (kt.bot || q.finished || this.bot) { if (!kt.ai) kt.ai = { lane: 0, laneCur: q.lat, laneT: 0, itemT: 0, wasCorner: false, react: 0, base: 0.9 }; if (q.finished && !kt.bot) q.mul = 0.8; if (this.rt < kt.ai.react) { c.steer = 0; c.accel = 0; c.brake = 0; c.drift = false; } else this.botCtrl(kt, dt, c); }
        else if (this.testIn) { const s = this.testIn; c.steer = s.steer; c.accel = s.accel; c.brake = s.brake; c.drift = s.drift; if (s.item) this.useItem(kt); }
        else { const lock = this.paused; c.steer = lock ? 0 : input.steer; c.accel = lock ? 0 : input.accel; c.brake = lock ? 0 : input.brake; c.drift = !lock && input.down.drift; if (!lock && input.pressed.item) this.useItem(kt); if (!lock && input.pressed.reset) this.reset(kt); }
        stepKart(q, c, dt, T, this._ev || (this._ev = (t, kk) => this.ev(t, kk)));
        this.afterStep(kt, dt);
      } else if (!kt.gone) {
        const tg = kt.tg; tg.x += Math.sin(tg.mAng) * tg.speed * dt; tg.z += Math.cos(tg.mAng) * tg.speed * dt;
        const s = 1 - Math.exp(-10 * dt); q.x += (tg.x - q.x) * s; q.z += (tg.z - q.z) * s; q.yaw = angLerp(q.yaw, tg.yaw, s); q.mAng = tg.mAng; q.speed = tg.speed; q.steer = damp(q.steer, 0, 4, dt);
        if (q.spinT > 0) q.spinT -= dt; const i = q.idx; q.y = damp(q.y, T.py[i], 10, dt); q.pitch = 0; q.prog = q.lap * T.n + q.idx;
      }
      kt.model.update(q, dt);
      // sparks, dust, boost trail
      if (q.drift && Math.random() < 0.8) { const bx = q.x - Math.sin(q.yaw) * 1.1, bz = q.z - Math.cos(q.yaw) * 1.1; this.fx.emit(bx, q.y + 0.25, bz, DRIFTC[q.driftLvl], 2, { speed: 2.5, life: 0.3, up: 1.5, size: 0.3 }); }
      if (q.boostT > 0 && Math.random() < 0.9) this.fx.emit(q.x - Math.sin(q.yaw) * 1.8, q.y + 0.6, q.z - Math.cos(q.yaw) * 1.8, kt.model.tc, 2, { speed: 1.5, life: 0.35, up: 0.2, grav: 0, size: 0.5 });
    }
    this.updateProj(dt);
    for (const b of T.boxes) { const on = b.until <= this.time; b.g.visible = on; if (on) { b.g.rotation.y = this.time * 1.8 + b.id; b.g.position.y = b.y + Math.sin(this.time * 2.5 + b.id) * 0.2; } }
    T.chev.offset.y = -this.time * 1.6;
    this.fx.update(dt);
    if (net.online) { this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 1 / 15; const st = (kt) => { const q = kt.k; return [kt.id, +q.x.toFixed(2), +q.z.toFixed(2), +q.yaw.toFixed(3), +q.speed.toFixed(1), q.idx, q.lap, (q.drift > 0 ? 1 : q.drift < 0 ? 2 : 0) | (q.boostT > 0 ? 4 : 0) | (q.spinT > 0 ? 8 : 0) | (q.shield > 0 ? 16 : 0) | (q.finished ? 32 : 0) | (q.driftLvl << 6), +q.mAng.toFixed(3)]; }; net.send('ks', st(me)); if (net.isHost) { const bl = this.karts.filter((x) => x.bot).map(st); if (bl.length) net.send('bs', bl); } } }
    if (net.isHost && this.firstFin >= 0) this.checkEnd();
    if (net.isHost && this.ending && !this.posted && this.rt >= this.endAt) { this.posted = true; this.postResults(); }
    // camera
    this.camYaw = angLerp(this.camYaw, k.mAng, 1 - Math.exp(-5.5 * dt));
    const sf = clamp(Math.abs(k.speed) / MAXSPEED, 0, 1.4), dist = 7.4 + sf * 1.4, cx = Math.sin(this.camYaw), cz = Math.cos(this.camYaw), cam = this.cam;
    this.camY = this.camY === undefined ? k.y : damp(this.camY, k.y, 9, dt);
    cam.position.set(k.x - cx * dist, this.camY + 3.3, k.z - cz * dist);
    if (this.shake > 0.01 && save.data.set.shake) { cam.position.x += (Math.random() - 0.5) * this.shake; cam.position.y += (Math.random() - 0.5) * this.shake; this.shake *= Math.exp(-7 * dt); } else this.shake = 0;
    cam.lookAt(k.x + cx * 5, this.camY + 1.3, k.z + cz * 5);
    this.fov = damp(this.fov, 66 + (k.boostT > 0 ? 15 : 0) + sf * 5, 5, dt); if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    this._f = this._f || new THREE.Vector3(); this._f.set(k.x, k.y, k.z); this.env.update(cam, this._f, this.time); this.sea.update(this.time, cam);
    audio.engine(!this.done, sf, k.boostT > 0 ? 1 : 0);
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.08; this.ui.raceHud({ pos: me.rank, n: this.karts.length, lap: clamp(k.lap + 1, 1, this.laps), laps: this.laps, item: k.item, roll: k.itemT > 0, speed: Math.round(Math.abs(k.speed) * 4.2), boost: k.boostT > 0, drift: k.drift ? k.driftLvl : -1, wrong: k.wrongT > 1, time: Math.max(0, this.rt), fin: k.finished }); }
    this.mapT -= dt; if (this.mapT <= 0) { this.mapT = 0.07; this.drawMap(); }
  }
  buildMap() { const [x0, x1, z0, z1] = this.T.bounds, T = this.T, cv = this.ui.mapCanvas(), s = Math.min((cv.width - 24) / (x1 - x0), (cv.height - 24) / (z1 - z0)); this.mp = { cv, g: cv.getContext('2d'), s, ox: (cv.width - (x1 - x0) * s) / 2 - x0 * s, oy: (cv.height - (z1 - z0) * s) / 2 - z0 * s }; const p = new Path2D(); for (let i = 0; i <= T.n; i += 2) { const j = i % T.n, x = cv.width - (T.px[j] * s + this.mp.ox), y = T.pz[j] * s + this.mp.oy; i ? p.lineTo(x, y) : p.moveTo(x, y); } p.closePath(); this.mp.path = p; }
  drawMap() { const m = this.mp, g = m.g, W = m.cv.width; g.clearRect(0, 0, W, m.cv.height); g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 9; g.stroke(m.path); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 4; g.stroke(m.path);
    for (const kt of [...this.karts].sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0))) { if (kt.gone) continue; const x = W - (kt.k.x * m.s + m.ox), y = kt.k.z * m.s + m.oy; g.beginPath(); g.arc(x, y, kt.me ? 7 : 5, 0, 7); g.fillStyle = '#' + (kt.bot ? 0x9aa0aa : HEROES[kt.hero].color).toString(16).padStart(6, '0'); g.fill(); g.lineWidth = 2; g.strokeStyle = kt.me ? '#fff' : '#000'; g.stroke(); } }
  render() { this.cam.far = gfx.q.far; gfx.render(this.scene, this.cam, this.T.th.bloom * 0.8); }
  onQuality() { this.env.refreshQuality(); }
  dispose() { audio.engine(false); net.onLeave = null; disposeScene(this.scene); }
}

export function makeBots(n, humans) {
  const used = new Set(humans.map((h) => h.hero)), out = []; let hi = 0;
  for (let i = 0; i < n; i++) { while (used.has(hi % 7) && used.size < 7) hi++; const hero = hi % 7; used.add(hero); hi++; out.push({ id: 10 + i, hero, name: 'CPU ' + HEROES[hero].name, cfg: { body: Math.floor(Math.random() * 5), paint: Math.floor(Math.random() * 12), accent: Math.floor(Math.random() * 12), wheels: Math.floor(Math.random() * 3), trail: Math.floor(Math.random() * 6) } }); if (used.size >= 7) used.clear(); }
  return out;
}

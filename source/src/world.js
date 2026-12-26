// Collision world for adventure mode: axis-aligned solid boxes in a spatial grid, with swept, sub-stepped movement.
// Everything a character can stand on or bump into is a box here, so "walls hold" is a property of this one file.
const CELL = 8, EPS = 1e-4, MAXSTEP = 0.24;
const key = (ix, iz) => ix * 73856093 ^ iz * 19349663;

export class World {
  constructor() { this.solids = []; this.dyn = []; this.grid = new Map(); this.hazards = []; this._stamp = 0; this._out = []; this.killY = -30; }

  // flags: climb (can be climbed), gate (toggle with .active), mover (moving platform), nocam (camera ignores it)
  add(x0, y0, z0, x1, y1, z1, flags = {}) {
    const s = { x0: Math.min(x0, x1), y0: Math.min(y0, y1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), z1: Math.max(z0, z1), active: true, stamp: 0, ...flags };
    if (s.mover) { s.dx = s.dy = s.dz = 0; this.dyn.push(s); } else {
      this.solids.push(s);
      for (let ix = Math.floor(s.x0 / CELL); ix <= Math.floor(s.x1 / CELL); ix++) for (let iz = Math.floor(s.z0 / CELL); iz <= Math.floor(s.z1 / CELL); iz++) {
        const k = key(ix, iz); let c = this.grid.get(k); if (!c) this.grid.set(k, c = []); c.push(s);
      }
    }
    return s;
  }
  addHazard(x0, y0, z0, x1, y1, z1) { this.hazards.push({ x0, y0, z0, x1, y1, z1 }); }

  // all active solids whose XZ footprint may touch the given range
  query(x0, z0, x1, z1) {
    const out = this._out; out.length = 0; const st = ++this._stamp;
    for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) for (let iz = Math.floor(z0 / CELL); iz <= Math.floor(z1 / CELL); iz++) {
      const c = this.grid.get(key(ix, iz)); if (!c) continue;
      for (let i = 0; i < c.length; i++) { const s = c[i]; if (s.stamp !== st && s.active) { s.stamp = st; out.push(s); } }
    }
    for (let i = 0; i < this.dyn.length; i++) if (this.dyn[i].active) out.push(this.dyn[i]);
    return out;
  }
  static hit(e, s) { return e.x + e.hw > s.x0 + EPS && e.x - e.hw < s.x1 - EPS && e.z + e.hw > s.z0 + EPS && e.z - e.hw < s.z1 - EPS && e.y + e.h > s.y0 + EPS && e.y < s.y1 - EPS; }
  overlap(e) { const c = this.query(e.x - e.hw, e.z - e.hw, e.x + e.hw, e.z + e.hw); for (let i = 0; i < c.length; i++) if (World.hit(e, c[i])) return c[i]; return null; }

  // Move entity e {x,y,z (feet), hw, h} by (dx,dy,dz). Returns contact info. Sub-stepped so nothing can tunnel.
  move(e, dx, dy, dz, canStep = true) {
    const r = this._res || (this._res = {}); r.ground = false; r.ceil = false; r.wall = null; r.gsolid = null; r.climb = null; r.wnx = 0; r.wnz = 0;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / MAXSTEP));
    const sx = dx / n, sy = dy / n, sz = dz / n;
    for (let i = 0; i < n; i++) {
      const c = this.query(e.x - e.hw - 0.5, e.z - e.hw - 0.5, e.x + e.hw + 0.5, e.z + e.hw + 0.5);
      if (sx) { e.x += sx; for (let k = 0; k < c.length; k++) { const s = c[k]; if (!World.hit(e, s)) continue; if (canStep && this._stepUp(e, s, c)) continue; e.x = sx > 0 ? s.x0 - e.hw : s.x1 + e.hw; r.wall = s; r.wnx = sx > 0 ? -1 : 1; r.wnz = 0; if (s.climb) r.climb = s; } }
      if (sz) { e.z += sz; for (let k = 0; k < c.length; k++) { const s = c[k]; if (!World.hit(e, s)) continue; if (canStep && this._stepUp(e, s, c)) continue; e.z = sz > 0 ? s.z0 - e.hw : s.z1 + e.hw; r.wall = s; r.wnz = sz > 0 ? -1 : 1; r.wnx = 0; if (s.climb) r.climb = s; } }
      if (sy) { e.y += sy; for (let k = 0; k < c.length; k++) { const s = c[k]; if (!World.hit(e, s)) continue; if (sy < 0) { e.y = s.y1; r.ground = true; r.gsolid = s; } else { e.y = s.y0 - e.h; r.ceil = true; } } }
    }
    return r;
  }
  // walk up small ledges (stairs) instead of stopping dead
  _stepUp(e, s, c) {
    const rise = s.y1 - e.y; if (rise <= 0 || rise > 0.5 || !e.grounded) return false;
    const oy = e.y; e.y = s.y1 + EPS * 2;
    for (let k = 0; k < c.length; k++) if (World.hit(e, c[k])) { e.y = oy; return false; }
    return true;
  }
  // Safety net: if something (a moving platform, a spawn) left e inside a solid, push it out the shortest way.
  depenetrate(e) {
    for (let it = 0; it < 4; it++) {
      const s = this.overlap(e); if (!s) return it > 0;
      const px0 = e.x + e.hw - s.x0, px1 = s.x1 - (e.x - e.hw), pz0 = e.z + e.hw - s.z0, pz1 = s.z1 - (e.z - e.hw), py0 = e.y + e.h - s.y0, py1 = s.y1 - e.y;
      const m = Math.min(px0, px1, pz0, pz1, py0, py1 * 0.8);
      if (m === py1 * 0.8) e.y = s.y1; else if (m === px0) e.x = s.x0 - e.hw; else if (m === px1) e.x = s.x1 + e.hw; else if (m === pz0) e.z = s.z0 - e.hw; else if (m === pz1) e.z = s.z1 + e.hw; else e.y = s.y0 - e.h;
    }
    return true;
  }
  // highest surface at (x,z) that is at or below y (+tolerance); null if nothing below
  groundAt(x, y, z, tol = 0.6) {
    const c = this.query(x, z, x, z); let best = null;
    for (let i = 0; i < c.length; i++) { const s = c[i]; if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && s.y1 <= y + tol && (best === null || s.y1 > best)) best = s.y1; }
    return best;
  }
  // distance along a ray to the first solid (camera collision); returns maxD when clear
  ray(ox, oy, oz, dx, dy, dz, maxD) {
    const ex = ox + dx * maxD, ez = oz + dz * maxD;
    const c = this.query(Math.min(ox, ex), Math.min(oz, ez), Math.max(ox, ex), Math.max(oz, ez)); let best = maxD;
    for (let i = 0; i < c.length; i++) {
      const s = c[i]; if (s.nocam) continue; let t0 = 0, t1 = best, ok = true;
      for (let a = 0; a < 3; a++) {
        const o = a === 0 ? ox : a === 1 ? oy : oz, d = a === 0 ? dx : a === 1 ? dy : dz, lo = a === 0 ? s.x0 : a === 1 ? s.y0 : s.z0, hi = a === 0 ? s.x1 : a === 1 ? s.y1 : s.z1;
        if (Math.abs(d) < 1e-8) { if (o < lo || o > hi) { ok = false; break; } }
        else { let a0 = (lo - o) / d, a1 = (hi - o) / d; if (a0 > a1) { const q = a0; a0 = a1; a1 = q; } if (a0 > t0) t0 = a0; if (a1 < t1) t1 = a1; if (t0 > t1) { ok = false; break; } }
      }
      if (ok && t0 < best) best = t0;
    }
    return best;
  }
  inHazard(e) { for (let i = 0; i < this.hazards.length; i++) { const s = this.hazards[i]; if (e.x + e.hw > s.x0 && e.x - e.hw < s.x1 && e.z + e.hw > s.z0 && e.z - e.hw < s.z1 && e.y + e.h > s.y0 && e.y < s.y1) return true; } return false; }
  // moving platforms follow a deterministic path of shared time t, so every player sees them in the same place
  updateMovers(t) {
    for (let i = 0; i < this.dyn.length; i++) {
      const s = this.dyn[i], m = s.mover, k = Math.sin(t * m.speed + m.phase);
      const nx = m.bx + m.ax * k, ny = m.by + m.ay * k, nz = m.bz + m.az * k;
      s.dx = nx - s.x0; s.dy = ny - s.y0; s.dz = nz - s.z0;
      const w = s.x1 - s.x0, h = s.y1 - s.y0, d = s.z1 - s.z0;
      s.x0 = nx; s.y0 = ny; s.z0 = nz; s.x1 = nx + w; s.y1 = ny + h; s.z1 = nz + d;
      if (s.mesh) s.mesh.position.set(nx + w / 2, ny + h / 2, nz + d / 2);
    }
  }
}

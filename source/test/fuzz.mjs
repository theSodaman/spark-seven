// Collision stress test: random, frantic input (and deliberate high-speed launches into walls and floors)
// for every hero in every realm. Fails if a hero ever ends a frame inside a solid, gets NaN coordinates,
// or leaves the world without being rescued.
import { launch, open } from './lib.mjs';
const levels = (process.argv[2] || '0,1,2,3,4').split(',').map(Number), heroes = (process.argv[3] || '0,1,2,3,4,5,6').split(',').map(Number), mins = +(process.argv[4] || 3);
const b = await launch(); let bad = 0;
for (const lv of levels) for (const hero of heroes) {
  const p = await open(b, `auto=adv&level=${lv}&hero=${hero}`, 480, 270, true);
  const r = await p.evaluate((mins) => {
    const m = G.mode, P = m.me, W = m.world; m.fixedTime = 0; m.god = false; m.dlg = null; G.ui.say(null);
    let seed = 12345; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const inp = m.botIn = { x: 0, z: 0, jump: false, jumpHeld: false, attack: false, special: false, transform: false, dash: false };
    const out = { frames: 0, inside: 0, nan: 0, launches: 0, falls: 0, deaths: 0, maxPen: 0, minY: 1e9, tele: 0, climbs: 0, first: null };
    let hold = 0, lastHp = P.hp, run = 0; out.touch = 0;
    const total = mins * 3600;
    for (let f = 0; f < total; f++) {
      if (m.dlg) { m.dlg = null; G.ui.say(null); }
      if (hold-- <= 0) { hold = 6 + Math.floor(rnd() * 50); const a = rnd() * 6.283, l = rnd() < 0.15 ? 0 : 1; inp.x = Math.cos(a) * l; inp.z = Math.sin(a) * l; inp.jumpHeld = rnd() < 0.6; }
      inp.jump = rnd() < 0.06; inp.attack = rnd() < 0.08; inp.special = rnd() < 0.02; inp.transform = rnd() < 0.006; inp.dash = rnd() < 0.03;
      if (P.hero.gauge) P.gauge = 100;
      // every few seconds: teleport somewhere on the path and/or launch at very high speed in a random direction
      if (f % 240 === 120) { const w = m.lv.wps[Math.floor(rnd() * m.lv.wps.length)]; P.x = w.x + (rnd() - 0.5) * 3; P.y = w.y + 0.05 + rnd() * 4; P.z = w.z + (rnd() - 0.5) * 3; P.vx = P.vy = P.vz = 0; P.climb = null; P.gsolid = null; W.depenetrate(P); out.tele++; }
      if (f % 240 === 200) { const a = rnd() * 6.283; P.vx = Math.cos(a) * 90; P.vz = Math.sin(a) * 90; P.vy = (rnd() - 0.6) * 120; P.dashT = 0; out.launches++; }
      const dt = rnd() < 0.05 ? 1 / 20 : rnd() < 0.3 ? 1 / 30 : 1 / 60; // include slow frames
      G.frame(dt); out.frames++;
      if (!isFinite(P.x + P.y + P.z + P.vx + P.vy + P.vz)) { out.nan++; break; }
      if (P.climb) out.climbs++;
      if (!P.dead) { const s = W.overlap(P); if (s) { run++; out.touch++; if (run >= 2) { out.inside++; if (!out.first) out.first = { f, pos: [P.x, P.y, P.z], solid: [s.x0, s.x1, s.y0, s.y1, s.z0, s.z1], mover: !!s.mover, gate: !!s.gate }; } } else run = 0; }
      if (P.y < out.minY) out.minY = P.y;
      if (P.hp < lastHp - 0.5 && P.y === P.sy + 0.05) out.falls++;
      if (P.dead) { out.deaths++; P.respawnT = 0; }
      lastHp = P.hp; if (P.hp < 4) P.hp = P.maxHp;
    }
    out.killY = W.killY; out.minY = +out.minY.toFixed(1);
    return out;
  }, mins);
  const ok = !r.inside && !r.nan && r.minY > r.killY - 2 && !p.errors.length; if (!ok) bad++;
  console.log((ok ? 'PASS' : 'FAIL') + ` realm ${lv} hero ${hero}:`, JSON.stringify(r), p.errors.slice(0, 2).join(' || '));
  await p.close();
}
await b.close(); process.exit(bad ? 1 : 0);

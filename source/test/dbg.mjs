import { launch, open } from './lib.mjs';
const [lv, hero, secs, shot] = process.argv.slice(2);
const b = await launch(); const p = await open(b, `auto=adv&level=${lv}&hero=${hero}&bot=1`, 1280, 720, true);
const r = await p.evaluate((secs) => {
  const m = G.mode; m.fixedTime = 0; m.god = true; const P = m.me; let lastI = -1, lastT = 0, trace = [];
  for (let i = 0; i < secs * 60; i++) { G.frame(1 / 60); if (m.bot.i !== lastI) { lastI = m.bot.i; lastT = m.time; trace.push([lastI, +m.time.toFixed(1), +P.x.toFixed(1), +P.y.toFixed(1), +P.z.toFixed(1)]); } if (m.time - lastT > 20) break; if (m.done) break; }
  const near = []; for (const s of [...m.world.solids, ...m.world.dyn]) { if (s.x1 > P.x - 9 && s.x0 < P.x + 9 && s.z1 > P.z - 9 && s.z0 < P.z + 9 && s.y1 > P.y - 6) near.push([s.x0, s.x1, s.y0, s.y1, s.z0, s.z1].map((v) => +v.toFixed(1)).join(',') + (s.climb ? ' C' : '') + (s.mover ? ' M' : '') + (s.gate ? ' G' + s.active : '')); }
  const wp = m.lv.wps[m.bot.i] || {}, sec = m.lv.secs.filter((s) => P.x >= s.x0 - 1 && P.x <= s.x1 + 1 && P.z >= s.z0 - 1 && P.z <= s.z1 + 1).map((s) => s.name);
  G.draw();
  return { t: m.time, i: m.bot.i, P: [P.x, P.y, P.z, P.grounded, P.climb ? 'climb' : '', P.vx, P.vy, P.vz].map((v) => typeof v === 'number' ? +v.toFixed(2) : v), wp: [wp.x, wp.y, wp.z, wp.mover ? 'M' : '', wp.climbTop ? 'CT' : ''], prev: m.lv.wps.slice(Math.max(0, m.bot.i - 3), m.bot.i + 2).map((w) => [w.x, w.y, w.z].map((v) => +v.toFixed(1)).join(',')), sec, trace: trace.slice(-8), near, botIn: m.botIn };
}, +secs);
console.log(JSON.stringify(r, null, 1));
if (shot) await p.screenshot({ path: shot, type: 'jpeg', quality: 85 });
await b.close();

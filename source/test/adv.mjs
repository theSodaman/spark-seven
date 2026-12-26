// Autopilot play-through of adventure realms: checks every realm can be finished and nothing breaks on the way.
import { launch, open } from './lib.mjs';
const levels = (process.argv[2] || '0,1,2,3,4').split(',').map(Number), heroes = (process.argv[3] || '0').split(',').map(Number), maxMin = +(process.argv[4] || 14);
const b = await launch(); let bad = 0;
for (const lv of levels) for (const hero of heroes) {
  const p = await open(b, `auto=adv&level=${lv}&hero=${hero}&bot=1`, 640, 360, true);
  await p.evaluate(() => { const m = G.mode; m.fixedTime = 0; m.god = true; window.__log = []; window.__last = { i: -1, t: 0 }; });
  let res = null;
  for (let chunk = 0; chunk < maxMin * 60 / 20; chunk++) {
    res = await p.evaluate(() => {
      const m = G.mode, p = m.me;
      for (let i = 0; i < 1200; i++) {
        G.frame(1 / 60);
        if (!isFinite(p.x + p.y + p.z)) return { err: 'NaN position', t: m.time };
        if (m.world.overlap(p) && !p.dead) window.__log.push('inside solid at t=' + m.time.toFixed(1));
        if (m.done) break;
      }
      const wp = m.lv.wps[m.bot.i] || {};
      return { done: m.done, t: +m.time.toFixed(1), wp: m.bot.i, of: m.lv.wps.length, fail: m.bot.fail || 0, pos: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)], tgt: [wp.x, wp.y, wp.z].map((v) => v === undefined ? null : +v.toFixed(1)), mover: !!wp.mover, ct: !!wp.climbTop, en: m.enemies.size, cp: m.cp, sparks: m.got + '/' + m.lv.sparks.length, kills: m.kills, log: window.__log.slice(0, 5), nlog: window.__log.length, arenas: m.lv.arenas.map((a) => a.state[0]).join('') };
    });
    if (res.err || res.done) break;
  }
  const ok = res.done && !res.nlog && !p.errors.length; if (!ok) bad++;
  console.log((ok ? 'PASS' : 'FAIL') + ` realm ${lv} hero ${hero}:`, JSON.stringify(res), p.errors.slice(0, 3).join(' || '));
  await p.close();
}
await b.close(); process.exit(bad ? 1 : 0);

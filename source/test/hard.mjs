// Difficulty check: the (not very clever) autopilot plays WITHOUT invincibility. Reports knock-outs and time.
import { launch, open } from './lib.mjs';
const levels = (process.argv[2] || '0,4').split(',').map(Number), heroes = (process.argv[3] || '0,1').split(',').map(Number);
const b = await launch();
for (const lv of levels) for (const hero of heroes) {
  const p = await open(b, `auto=adv&level=${lv}&hero=${hero}&bot=1`, 480, 270, true);
  const r = await p.evaluate(() => { const m = G.mode, P = m.me; m.fixedTime = 0; let deaths = 0, wasDead = false, hits = 0, lastHp = P.hp, falls = 0; const of = m.fell.bind(m); m.fell = () => { falls++; of(); };
    for (let i = 0; i < 60 * 600; i++) { G.frame(1 / 60); if (P.dead && !wasDead) deaths++; wasDead = P.dead; if (P.hp < lastHp - 0.01) hits++; lastHp = P.hp; if (m.done) break; }
    return { done: m.done, t: +m.time.toFixed(0), deaths, hits, falls, wp: m.bot.i + '/' + m.lv.wps.length, kills: m.kills, hero: P.hero.name }; });
  console.log(`realm ${lv}`, JSON.stringify(r), p.errors.slice(0, 2).join('|'));
  await p.close();
}
await b.close();

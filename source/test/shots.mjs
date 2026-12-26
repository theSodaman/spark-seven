import { launch, open } from './lib.mjs';
// usage: node test/shots.mjs "lv:hero:secs,..." 
const jobs = process.argv[2].split(',').map((j) => j.split(':').map(Number));
const b = await launch();
for (const [lv, hero, secs, form] of jobs) {
  const p = await open(b, `auto=adv&level=${lv}&hero=${hero}&bot=1`, 1280, 720, true);
  await p.evaluate((secs, form) => { const m = G.mode; m.fixedTime = 0; m.god = true; for (let i = 0; i < secs * 60; i++) { G.frame(1 / 60); if (m.done) break; } if (form) { m.me.gauge = 100; m.setForm(m.me, form); } m.bot = null; m.botIn = { x: 0, z: 0 }; for (let i = 0; i < 20; i++) G.frame(1 / 60); m.camPitch = 0.34; for (let i = 0; i < 30; i++) G.frame(1 / 60); G.draw(); }, secs, form || 0);
  await p.screenshot({ path: `tmp/a${lv}_${hero}_${secs}.jpg`, type: 'jpeg', quality: 86 });
  await p.close();
}
await b.close();

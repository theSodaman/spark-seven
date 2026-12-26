import { launch, open } from './lib.mjs';
const jobs = process.argv[2].split(',').map((j) => j.split(':').map(Number));
const b = await launch();
for (const [tr, secs, hero] of jobs) {
  const p = await open(b, `auto=race&track=${tr}&bots=7&diff=1&hero=${hero || 0}`, 1280, 720, true);
  await p.evaluate((secs) => { const m = G.mode; m.fixedTime = 0; m.bot = true; for (let i = 0; i < secs * 60; i++) G.frame(1 / 60); G.draw(); }, secs);
  await p.screenshot({ path: `tmp/r${tr}_${secs}.jpg`, type: 'jpeg', quality: 86 });
  await p.close();
}
await b.close();

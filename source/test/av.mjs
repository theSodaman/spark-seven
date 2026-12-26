// Audio engine + render statistics.
import { launch, open } from './lib.mjs';
const b = await launch();
let p = await open(b, '', 640, 360, true);
const a = await p.evaluate(async () => {
  const A = AUDIO; A.init(); const out = { ready: A.ready, state: A.ctx && A.ctx.state, songs: 0, sfx: 0 };
  const names = ['jump', 'jump2', 'land', 'swing', 'hit', 'bighit', 'hurt', 'spark', 'heart', 'shoot', 'zap', 'transform', 'special', 'dash', 'checkpoint', 'gate', 'win', 'lose', 'click', 'select', 'back', 'count', 'go', 'boost', 'drift', 'turbo', 'item', 'spin', 'boom', 'slime', 'shield', 'lap', 'wall', 'roar', 'warn'];
  for (const n of names) { A.sfx(n); out.sfx++; }
  for (const s of ['menu', 'ember', 'wood', 'neon', 'gear', 'prism', 'boss', 'race0', 'race1', 'race2', 'race3', 'race4']) { A.music(s); await new Promise((r) => setTimeout(r, 700)); if (A.song && A.song.step > 4) out.songs++; }
  A.engine(true, 0.5, 1); await new Promise((r) => setTimeout(r, 200)); A.engine(false); A.speak(1, 'Zip zap'); A.blip(2); A.stopMusic();
  return out;
});
console.log('audio', JSON.stringify(a), p.errors.slice(0, 3));
await p.close();
for (const q of ['auto=adv&level=0', 'auto=adv&level=2', 'auto=adv&level=4', 'auto=race&track=2&bots=7', 'auto=race&track=3&bots=7']) {
  p = await open(b, q + '&bot=1', 1280, 720, true);
  const r = await p.evaluate(() => { const m = G.mode; m.fixedTime = 0; if (m.T) m.bot = true; for (let i = 0; i < 600; i++) G.frame(1 / 60); const t0 = performance.now(); for (let i = 0; i < 600; i++) G.frame(1 / 60); const simMs = (performance.now() - t0) / 600; GFX.renderer.info.autoReset = false; GFX.renderer.info.reset(); G.draw(); const i = GFX.renderer.info; return { calls: i.render.calls, tris: i.render.triangles, geos: i.memory.geometries, tex: i.memory.textures, simMsPerFrame: +simMs.toFixed(3), q: GFX.qName }; });
  console.log(q, JSON.stringify(r)); await p.close();
}
await b.close();

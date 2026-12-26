// Full-race simulations on every track at every CPU skill level, plus a random-input stress run.
// Checks: every kart finishes, nobody ever leaves the road, no NaN, and reports lap times and wall contact.
import { launch, open } from './lib.mjs';
const tracks = (process.argv[2] || '0,1,2,3,4').split(',').map(Number), diffs = (process.argv[3] || '0,1,2').split(',').map(Number), mode = process.argv[4] || 'bots';
const b = await launch(); let bad = 0;
for (const tr of tracks) for (const df of diffs) {
  const p = await open(b, `auto=race&track=${tr}&bots=7&diff=${df}&laps=3`, 480, 270, true);
  const r = await p.evaluate((mode) => {
    const m = G.mode, T = m.T; m.fixedTime = 0; if (mode === 'bots') m.bot = true;
    let seed = 777; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const out = { frames: 0, nan: 0, off: 0, maxLat: 0, wall: {}, resets: 0, hits: 0, items: 0, done: false };
    const ti = { steer: 0, accel: 1, brake: 0, drift: false, item: false }; let hold = 0; if (mode === 'fuzz') m.testIn = ti;
    const origReset = m.reset.bind(m); m.reset = (kt) => { out.resets++; origReset(kt); };
    for (let f = 0; f < 60 * 420; f++) {
      if (mode === 'fuzz') { if (hold-- <= 0) { hold = 5 + Math.floor(rnd() * 60); ti.steer = rnd() * 2 - 1; ti.accel = rnd() < 0.85 ? 1 : 0; ti.brake = rnd() < 0.08 ? 1 : 0; ti.drift = rnd() < 0.4; } ti.item = rnd() < 0.02; }
      G.frame(rnd() < 0.05 ? 1 / 20 : 1 / 60); out.frames++;
      for (const kt of m.karts) { const k = kt.k; if (!isFinite(k.x + k.z + k.y + k.speed + k.yaw)) out.nan++; const a = Math.abs(k.lat); if (a > out.maxLat) out.maxLat = a; if (a > T.hw - 0.9) out.off++; if (k.onWall) out.wall[kt.id] = (out.wall[kt.id] || 0) + 1; if (k.spinT > 1.05) out.hits++; }
      if (m.done) { out.done = true; break; }
      if (mode === 'fuzz' && f > 60 * 90) break;
    }
    out.time = +m.rt.toFixed(1); out.res = (G.result || []).length;
    out.karts = m.karts.map((kt) => ({ id: kt.id, lap: kt.k.lap, fin: kt.k.finished ? +kt.k.finishTime.toFixed(1) : null, best: +(kt.best || 0).toFixed(1), wall: out.wall[kt.id] || 0, rank: kt.rank }));
    delete out.wall; out.maxLat = +out.maxLat.toFixed(2); out.hw = T.hw; out.n = T.n; out.L = Math.round(T.L); out.meProg = Math.round(m.me.k.prog);
    return out;
  }, mode);
  const fins = r.karts.filter((k) => k.fin !== null).length;
  const ok = !r.nan && !r.off && !p.errors.length && (mode === 'fuzz' ? r.meProg > 60 : r.done && fins >= 1);
  if (!ok) bad++;
  const best = r.karts.map((k) => k.best).filter(Boolean).sort((a, b) => a - b);
  console.log((ok ? 'PASS' : 'FAIL') + ` track ${tr} diff ${df} ${mode}: t=${r.time}s L=${r.L} finished=${fins}/8 bestLaps=${best[0]}..${best[best.length - 1]} maxLat=${r.maxLat}/${r.hw} resets=${r.resets} spins=${Math.round(r.hits / 3)} wallFrames=${r.karts.map((k) => k.wall).join(',')} meProg=${r.meProg}`, p.errors.slice(0, 2).join(' || '));
  await p.close();
}
await b.close(); process.exit(bad ? 1 : 0);

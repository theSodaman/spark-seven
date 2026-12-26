// Three-player online session test (three pages talking through the game's own network layer).
// Runs a full co-op realm and a full race, then compares what each player saw.
import { launch, open } from './lib.mjs';
const what = process.argv[2] || 'adv', extra = process.argv[3] || 'net=local', level = +(process.argv[4] || 0);
const b = await launch();
const pages = [];
for (let i = 0; i < 3; i++) pages.push(await open(b, extra + '&hero=' + [0, 3, 5][i], 480, 270, true));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const code = await pages[0].evaluate(async () => { G.showMain(); G.cancelled = false; const c = await NET.host(G.me()); G.showLobby(); return c; });
console.log('room', code);
for (let i = 1; i < 3; i++) { const r = await pages[i].evaluate(async (code, i) => { G.showMain(); try { await NET.join(code, { ...G.me(), name: 'P' + (i + 1) }); G.showLobby(); return 'ok id=' + NET.id; } catch (e) { return 'ERR ' + e.message; } }, code, i); console.log('join', i, r); }
await sleep(400);
console.log('lobby sizes', await Promise.all(pages.map((p) => p.evaluate(() => NET.players.length + ':' + NET.players.map((x) => x.name + '/' + x.hero).join(',')))));
// a 4th player must be refused
const p4 = await open(b, extra, 480, 270, true); console.log('4th player:', await p4.evaluate(async (code) => { try { await NET.join(code, G.me()); return 'JOINED (bad)'; } catch (e) { return 'refused: ' + e.message; } }, code)); await p4.close();
await pages[0].evaluate((what, level) => { const L = NET.lobby; if (what === 'adv') { L.mode = 'adv'; G.save = 1; L.level = level; NET.all('go', { m: 'adv', level, t0: NET.now() + 0.3 }); } else { L.mode = 'race'; L.track = level; L.bots = 5; L.diff = 1; L.laps = 2; G.startGame(); } }, what, level);
await sleep(600);
await Promise.all(pages.map((p) => p.evaluate((what) => { const m = G.mode; if (!m) return; if (what === 'adv') { m.bot = { i: 0 }; m.god = true; } else m.bot = true; }, what)));
const t0 = Date.now(); let last = 0, st = [];
while (Date.now() - t0 < 520000) {
  for (const p of pages) await p.evaluate(() => { for (let i = 0; i < 3; i++) G.frame(1 / 60); });
  if (Date.now() - last > 15000) {
    last = Date.now();
    st = await Promise.all(pages.map((p) => p.evaluate((what) => { const m = G.mode; if (!m) return { none: true, state: G.state, done: true }; if (what === 'adv') return { done: m.done, t: +m.time.toFixed(0), wp: m.bot.i + '/' + m.lv.wps.length, cp: m.cp, got: m.got, en: m.enemies.size, rem: m.remotes.size, hp: +m.me.hp.toFixed(1), ar: m.lv.arenas.map((a) => a.state[0]).join('') }; return { done: m.done, rt: +m.rt.toFixed(0), rank: m.me.rank, lap: m.me.k.lap, fin: m.me.k.finished, karts: m.karts.length }; }, what)));
    console.log(Math.round((Date.now() - t0) / 1000) + 's', JSON.stringify(st));
    if (st.every((s) => s.done)) break;
  }
}
const fin = await Promise.all(pages.map((p) => p.evaluate((what) => { const m = G.mode; if (!m) return { state: G.state }; if (what === 'adv') return { done: m.done, got: m.got, cp: m.cp, kills: m.kills, screen: document.querySelector('#screen h2')?.textContent, save: JSON.parse(localStorage.getItem('spark7.save.v1') || '{}').realm }; return { done: m.done, order: [...document.querySelectorAll('#screen table.res tr')].slice(0, 8).map((r) => r.children[1].textContent + '=' + r.children[2].textContent).join(' | '), view: m.karts.map((k) => k.id + ':' + Math.round(k.k.prog)).join(',') }; }, what)));
fin.forEach((f, i) => console.log('player', i, JSON.stringify(f)));
pages.forEach((p, i) => { if (p.errors.length) console.log('errors p' + i, p.errors.slice(0, 5)); });
const ok = fin.every((f) => f.done) && pages.every((p) => !p.errors.length);
console.log(ok ? 'MP PASS' : 'MP FAIL');
await b.close(); process.exit(ok ? 0 : 1);

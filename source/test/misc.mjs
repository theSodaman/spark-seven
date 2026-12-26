// Menus, save codes, audio engine, touch layout.
import { launch, open } from './lib.mjs';
const b = await launch();
let p = await open(b, '', 1280, 720, true);
const r = await p.evaluate(async () => {
  const out = {};
  // audio: start the context and let the soundtrack scheduler + every effect run
  G.frame(1 / 60); const A = (await import('data:text/javascript,export default 1')).default; 
  out.screens = [];
  for (const f of ['showMain', 'showJoin', 'showMain']) { G[f](); out.screens.push(document.querySelector('#screen').innerText.slice(0, 40).replace(/\n/g, ' ')); }
  NET.solo(G.me()); G.showLobby(); NET.lobby.mode = 'race'; G.showLobby(true); out.lobbyRace = document.querySelectorAll('#screen .card').length;
  G.showGarage('lobby'); out.garage = document.querySelectorAll('#screen .sw').length; document.querySelector('[data-a="rand"]').click(); document.querySelector('[data-a="body"][data-v="3"]').click();
  G.showSettings('main'); out.settings = document.querySelectorAll('#screen .btn').length; document.querySelector('[data-a="quality"][data-v="ultra"]').click(); out.q = [G.mode, document.querySelector('[data-a="quality"].sel').textContent];
  document.querySelector('[data-a="quality"][data-v="low"]').click(); for (let i = 0; i < 3; i++) { G.frame(1 / 60); G.draw(); }
  document.querySelector('[data-a="quality"][data-v="auto"]').click();
  return out;
});
console.log('menus', JSON.stringify(r));
const sv = await p.evaluate(() => { const S = JSON.parse(localStorage.getItem('spark7.save.v1')); return { kart: S.kart, q: S.set.quality }; });
console.log('saved', JSON.stringify(sv));
await p.evaluate(() => { G.showGarage('main'); for (let i = 0; i < 40; i++) G.frame(1 / 60); G.draw(); }); await p.screenshot({ path: 'tmp/m_garage.jpg', type: 'jpeg', quality: 85 });
await p.evaluate(() => { NET.solo(G.me()); NET.lobby.mode = 'race'; G.showLobby(); for (let i = 0; i < 60; i++) G.frame(1 / 60); G.draw(); }); await p.screenshot({ path: 'tmp/m_lobby.jpg', type: 'jpeg', quality: 85 });
await p.evaluate(() => { G.showSettings('main'); for (let i = 0; i < 5; i++) G.frame(1 / 60); G.draw(); }); await p.screenshot({ path: 'tmp/m_settings.jpg', type: 'jpeg', quality: 85 });
await p.close();
// touch tablet layout
p = await b.newPage(); await p.emulate({ viewport: { width: 1180, height: 820, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
p.on('pageerror', (e) => console.log('[pageerror]', e.message));
await p.goto('http://localhost:8765/index.html?test=1&auto=adv&level=1&hero=2', { waitUntil: 'domcontentloaded' }); await p.waitForFunction('window.READY === true');
console.log('touch', await p.evaluate(() => { const m = G.mode; m.fixedTime = 0; for (let i = 0; i < 30; i++) G.frame(1 / 60); m.dlg = null; G.ui.say(null); for (let i = 0; i < 30; i++) G.frame(1 / 60); G.draw(); return { touch: document.body.classList.contains('touch'), q: [...document.querySelectorAll('#touch .tb')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.textContent).join(',') }; }));
await p.screenshot({ path: 'tmp/m_touch_adv.jpg', type: 'jpeg', quality: 85 });
await p.goto('http://localhost:8765/index.html?test=1&auto=race&track=3&hero=6', { waitUntil: 'domcontentloaded' }); await p.waitForFunction('window.READY === true');
await p.evaluate(() => { const m = G.mode; m.fixedTime = 0; m.bot = true; for (let i = 0; i < 700; i++) G.frame(1 / 60); G.draw(); });
await p.screenshot({ path: 'tmp/m_touch_race.jpg', type: 'jpeg', quality: 85 });
await b.close();

// Spark Seven: boot, menus, lobby, and the hand-off between adventure and racing.
import { THREE, gfx, THEMES, buildEnv, mat, cmat, glow, boxUV, damp } from './gfx.js';
import { input } from './input.js';
import { audio } from './audio.js';
import { save } from './save.js';
import { net } from './net.js';
import { ui, esc, fmtT, hexc } from './ui.js';
import { HEROES, buildHero, GEO } from './heroes.js';
import { REALMS } from './levels.js';
import { Adventure } from './adventure.js';
import { Race, TRACKS, makeBots } from './race.js';
import { buildKart, BODIES, PAINTS, PAINT_NAMES, WHEELS, TRAILS, TRAIL_NAMES, newKartState } from './kart.js';

const qs = new URLSearchParams(location.search), TEST = qs.get('test') === '1';
const $ = (s) => document.querySelector(s);

// 3D backdrop behind the menus: your hero and kart on a pedestal.
class MenuScene {
  constructor() {
    const s = this.scene = new THREE.Scene(), th = this.th = { ...THEMES.wood, fog: [0xb9dcf0, 0.006], top: THEMES.prism.top, side: THEMES.prism.side, trim: 0x8fe0ff }; this.env = buildEnv(s, th);
    this.cam = new THREE.PerspectiveCamera(38, 1, 0.1, 400); this.t = 0; this.focus = 0; this.fx = 0;
    const p = new THREE.Mesh(GEO.cyl(5.2, 5.8, 0.6, 48), mat('crystal', th.top[1], th.top[2])); p.position.y = -0.3; p.receiveShadow = true; s.add(p);
    const ring = new THREE.Mesh(GEO.tor(5.3, 0.07, 64), glow(th.trim, 1.1)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.02; s.add(ring);
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, r = 16 + (i * 7 % 11) * 3, m = new THREE.Mesh(GEO.oct(0.5), mat('crystal', th.side[1], th.side[2])); m.position.set(Math.cos(a) * r, -4 + (i % 5) * 1.5, Math.sin(a) * r); m.scale.set(2 + i % 3, 8 + (i * 5 % 9) * 2, 2 + i % 3); m.rotation.z = (i % 7 - 3) * 0.08; s.add(m); }
    this.spin = new THREE.Group(); s.add(this.spin);
  }
  set(heroIdx, kart) {
    const key = heroIdx + JSON.stringify(kart); if (key === this.key) return; this.key = key;
    this.spin.clear(); this.rig = buildHero(heroIdx); this.rig.setForm(0); this.rig.g.position.set(-1.5, 0, 0.6); this.spin.add(this.rig.g);
    this.kart = buildKart(kart, heroIdx); const k = newKartState(); k.x = 1.9; k.z = -0.3; k.yaw = 0.5; this.kk = k; this.kart.update(k, 0); this.spin.add(this.kart.g);
    this.demo = 0;
  }
  update(dt) {
    this.t += dt; const a = this.t * 0.22;
    this.spin.rotation.y = Math.sin(this.t * 0.3) * 0.5 + 0.2;
    if (this.rig) { this.demo += dt; const cyc = this.demo % 7; const f = HEROES[this.rig.hero ? HEROES.indexOf(this.rig.hero) : 0]; if (f.forms) this.rig.setForm(Math.floor(this.demo / 2.4) % 3); else this.rig.setForm(cyc > 4.2 ? 1 : 0); this.rig.anim({ t: this.t, run: 0, air: false, atk: cyc > 3.2 && cyc < 3.5 ? (cyc - 3.2) / 0.3 : -1, atkIdx: 0, climb: false, dash: false, jet: false }); }
    if (this.kart) this.kart.update(this.kk, dt);
    const wide = gfx.w / gfx.h, want = wide < 1.4 ? 0 : [2.7, 3.1, 4.9][this.focus] || 0;
    this.fx = damp(this.fx, want, 3, dt);
    const c = this.cam; c.position.set(Math.sin(a * 0.3) * 1.2 + this.fx * 0.5, 2.5, 12.5 + (wide < 1.4 ? 5 : 0)); c.lookAt(this.fx, 1.25, 0);
    this.env.update(c, new THREE.Vector3(0, 0, 0), this.t);
  }
  render() { gfx.render(this.scene, this.cam, 0.3); }
}

const app = {
  ui, mode: null, kind: null, menu: null, state: 'title', cup: null, tab: 'adv', lastT: 0, result: null,

  // ?nettest=host / ?nettest=join&room=CODE : a text-only check of online play that needs no 3D graphics
  netTest(mode) {
    const l = $('#load'); l.innerHTML = '<pre id="nt" style="font:16px/1.5 monospace;white-space:pre-wrap;max-width:90vw;user-select:text"></pre>'; const log = (t) => { $('#nt').textContent += t + '\n'; };
    log('SPARK SEVEN ONLINE TEST (' + mode + ')'); const me = { name: mode === 'host' ? 'TestHost' : 'TestGuest', hero: 0, kart: {} };
    net.debug = log;
    net.on('tping', (d, from) => { log('PING FROM PLAYER ' + from); net.toPlayer(from, 'tpong', d); }); net.on('tpong', (d) => log('ROUND TRIP OK ' + Math.round(performance.now() - d) + ' ms'));
    net.onJoin = (id) => log('PLAYER JOINED ' + id + ' (players: ' + net.count() + ')'); net.onLeave = (id) => log('PLAYER LEFT ' + id); net.onLost = () => log('HOST LOST');
    if (mode === 'host') net.host(me).then((c) => log('ROOM ' + c + ' OPEN'), (e) => log('HOST FAILED: ' + e.message));
    else net.join(qs.get('room') || '', me).then(() => { log('JOINED AS PLAYER ' + net.id + ' (players: ' + net.count() + ')'); setInterval(() => net.toHost('tping', performance.now()), 1500); }, (e) => log('JOIN FAILED: ' + e.message));
    window.READY = true;
  },
  boot() {
    if (qs.get('nettest')) return this.netTest(qs.get('nettest'));
    const d = save.load(), cv = $('#c');
    try { gfx.init(cv); } catch (e) { window.__fail && window.__fail('This browser could not start 3D graphics (WebGL). Turn on hardware acceleration in the browser settings, or try another browser or device.'); throw e; }
    input.init(cv); ui.init();
    if (input.touch) document.body.classList.add('touch');
    this.applySettings(true);
    this.menu = new MenuScene(); this.menu.set(d.hero, d.kart);
    gfx.onQuality = () => { this.menu.env.refreshQuality(); this.mode && this.mode.onQuality(); };
    this.regNet();
    net.onLobby = () => { if (this.state === 'lobby') this.showLobby(true); };
    net.onLost = () => { this.endMode(); this.showMain(); ui.toast('The host left. The room has closed.', 4); };
    net.onJoin = () => audio.sfx('select');
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.mode && this.kind === 'adv' && !ui.open() && !this.mode.dlg && !this.mode.done && input.device === 'kbm' && !TEST) this.showPause(); });
    addEventListener('beforeunload', () => { save.write(); net.leave(); });
    const first = () => { audio.init(); }; addEventListener('pointerdown', first); addEventListener('keydown', first);
    $('#load').classList.add('off'); setTimeout(() => $('#load').remove(), 600);
    this.showTitle();
    window.G = this; window.NET = net; window.AUDIO = audio; window.GFX = gfx; window.READY = true;
    if (qs.get('auto')) this.autoStart();
    if (!TEST) requestAnimationFrame((t) => this.loop(t));
  },
  applySettings(first) {
    const s = save.data.set; audio.musicVol = s.music; audio.sfxVol = s.sfx; audio.voiceOn = s.voice; audio.setVol(); input.sens = s.sens; input.invertY = s.invertY; input.autoAccel = s.autoAccel;
    const q = s.quality === 'auto' ? (input.touch ? 'med' : 'high') : s.quality; gfx.auto = s.quality === 'auto';
    if (first || gfx.qName !== q) gfx.setQuality(q);
  },
  loop(t) {
    const dt = Math.min(0.05, Math.max(0.001, (t - this.lastT) / 1000)); this.lastT = t;
    this.frame(dt); this.draw(); gfx.monitor(dt);
    requestAnimationFrame((x) => this.loop(x));
  },
  frame(dt) {
    input.update(dt);
    if (this.mode) { if (input.pressed.pause && !this.mode.done) { if (ui.open()) this.resume(); else this.showPause(); } this.mode.update(dt); }
    else { this.menu.update(dt); if (this.state === 'title' && input.anyPressed) { audio.init(); this.afterTitle(); } }
    ui.nav();
  },
  draw() { if (this.mode) this.mode.render(); else this.menu.render(); },
  me() { const d = save.data; return { name: d.name, hero: d.hero, kart: d.kart }; },

  // ------------------------------------------------------------ menus
  showTitle() { this.state = 'title'; ui.showHud(null); $('#screen').classList.remove('dim'); audio.music('menu'); input.setMode('none', false);
    ui.screen(`<div class="col ctr" style="gap:3vh"><div class="logo">SPARK<br>SEVEN</div><div class="sub">Heroes of the Shattered Realms</div><button class="btn big blink" data-a="go" data-focus>Press any button</button><div class="tag">Co-op adventure and kart racing for 1 to 3 players \u00b7 keyboard, controller, or touch</div></div>`, { go: () => this.afterTitle() }); },
  afterTitle() { const room = qs.get('room'); if (room && !this.triedRoom) { this.triedRoom = true; this.joinOnline(room); } else this.showMain(); },
  showMain() { this.state = 'main'; ui.showHud(null); $('#screen').classList.remove('dim'); this.menu.focus = 0; audio.music('menu'); input.setMode('none', false); const d = save.data;
    ui.screen(`<div class="panel col" style="width:min(460px,92vw);margin-left:auto"><h2 style="font-size:clamp(22px,4.4vh,40px);color:#ffe860">SPARK SEVEN</h2>
      <div class="lbl">Your name</div><input type="text" maxlength="14" value="${esc(d.name)}" data-i="name" data-f="name">
      <button class="btn big" data-a="solo" data-f="solo" data-focus>Play Solo</button>
      <button class="btn go" data-a="host" data-f="host">Host Online Game (up to 3)</button>
      <button class="btn" data-a="join" data-f="join">Join with Room Code</button>
      <div class="row"><button class="btn alt grow" data-a="garage" data-f="garage">Kart Garage</button><button class="btn alt grow" data-a="settings" data-f="set">Settings</button></div>
      <div class="tag">Story progress: ${d.realm >= 5 ? 'Complete! All five realms restored' : 'Realm ' + (d.realm + 1) + ' of 5'} \u00b7 Sparks: ${d.sparks.reduce((a, b) => a + b, 0)} \u00b7 Race wins: ${d.wins}<br>Progress saves automatically on this device.</div></div>`,
    { name: (v) => { d.name = v.trim().slice(0, 14) || 'Hero'; save.write(); }, solo: () => { net.solo(this.me()); this.showLobby(); }, host: () => this.hostOnline(), join: () => this.showJoin(), garage: () => this.showGarage('main'), settings: () => this.showSettings('main') }); },
  busy(msg) { ui.screen(`<div class="panel col ctr"><div class="spin" style="margin:0 auto"></div><h3>${esc(msg)}</h3><button class="btn alt sm" data-a="back">Cancel</button></div>`, { back: () => { this.cancelled = true; net.leave(); this.showMain(); } }); this.cancelled = false; },
  err(msg) { ui.screen(`<div class="panel col ctr" style="max-width:520px"><h3 style="color:#ff7ab8">Hmm, that didn\u2019t work</h3><div>${esc(msg)}</div><button class="btn" data-a="back" data-focus>OK</button></div>`, { back: () => this.showMain() }); },
  async hostOnline() { this.busy('Opening your room...'); try { await net.host(this.me()); if (this.cancelled) { net.leave(); return; } this.showLobby(); } catch (e) { if (!this.cancelled) this.err(e.message); } },
  showJoin() { this.state = 'join'; let code = '';
    ui.screen(`<div class="panel col ctr" style="width:min(440px,92vw)"><h3>Join a room</h3><div class="tag">Ask the host for their 4-letter room code</div><input type="text" class="code" maxlength="4" data-i="code" data-focus autocomplete="off" autocapitalize="characters" spellcheck="false"><div class="row ctr"><button class="btn alt" data-a="back">Back</button><button class="btn go" data-a="ok">Join</button></div></div>`,
    { code: (v, el) => { code = v.toUpperCase().replace(/[^A-Z]/g, ''); el.value = code; }, ok: () => { if (code.length === 4) this.joinOnline(code); else ui.toast('Room codes are 4 letters', 2); }, back: () => this.showMain() });
    const el = $('#screen input'); el && el.focus(); },
  async joinOnline(code) { this.busy('Joining room ' + code.toUpperCase() + '...'); try { await net.join(code, this.me()); if (this.cancelled) { net.leave(); return; } this.showLobby(); } catch (e) { if (!this.cancelled) this.err(e.message); } },

  showLobby(keep) {
    this.state = 'lobby'; ui.showHud(null); $('#screen').classList.remove('dim'); this.menu.focus = 2; input.setMode('none', false); if (!keep) audio.music('menu');
    const d = save.data, L = net.lobby, host = net.isHost, me = net.me(), h = HEROES[d.hero]; this.menu.set(d.hero, d.kart);
    const slots = [0, 1, 2].map((i) => { const p = net.players[i]; return p ? `<div class="slot3${p.id === net.id ? ' me' : ''}"><b style="color:${hexc(HEROES[p.hero | 0].color)}">${esc(p.name)}${p.id === 0 && net.online ? ' \u2605' : ''}</b><small>${HEROES[p.hero | 0].name} \u00b7 ${HEROES[p.hero | 0].title}</small></div>` : `<div class="slot3 empty"><b>${net.online ? 'Open slot' : '\u2014'}</b><small>${net.online ? 'Share the code' : 'Solo game'}</small></div>`; }).join('');
    const link = location.origin + location.pathname + '?room=' + net.code;
    const heroes = HEROES.map((x, i) => `<button class="btn alt hbtn${i === d.hero ? ' sel' : ''}" data-a="hero" data-v="${i}" data-f="h${i}"><i style="background:${hexc(x.color)}"></i>${x.name}</button>`).join('');
    const dis = host ? '' : ' dis';
    const realms = REALMS.map((r, i) => { const lock = host && i > d.realm; return `<button class="btn alt card${L.level === i ? ' sel' : ''}${lock || !host ? ' dis' : ''}" data-a="level" data-v="${i}" data-f="lv${i}">${lock ? '\u{1F512} ' : ''}${i + 1}. ${r.name}<small>${d.sparks[i] ? '\u2726 ' + d.sparks[i] : lock ? 'Locked' : 'New'}</small></button>`; }).join('');
    const tracks = TRACKS.map((r, i) => `<button class="btn alt card${!L.cup && L.track === i ? ' sel' : ''}${dis}" data-a="track" data-v="${i}" data-f="tr${i}">${r.name}<small>${d.bestLap[i] ? 'Best lap ' + fmtT(d.bestLap[i]) : THEMES[r.theme].name}</small></button>`).join('');
    const maxBots = 8 - net.count(), bots = Math.min(L.bots, maxBots);
    const opt = (a, v, cur, label) => `<button class="btn alt sm${cur === v ? ' sel' : ''}${dis}" data-a="${a}" data-v="${v}" data-f="${a}${v}">${label}</button>`;
    const modePanel = L.mode === 'adv'
      ? `<div class="lbl">Choose a realm</div><div class="cards">${realms}</div><div class="tag">${esc(REALMS[L.level].tag)} Team up, beat the guardian, and win back its shard.</div>`
      : `<div class="lbl">Choose a track</div><div class="cards">${tracks}</div><div class="row"><button class="btn alt sm${L.cup ? ' sel' : ''}${dis}" data-a="cup" data-f="cup">\u{1F3C6} Grand Prix: all 5 tracks</button><span class="tag grow">${esc(L.cup ? 'Race all five tracks for points.' : TRACKS[L.track].tag)}</span></div>
         <div class="row"><span class="lbl">CPU racers</span>${[0, 2, 4, maxBots].filter((v, i, a) => a.indexOf(v) === i && v <= maxBots).map((v) => opt('bots', v, bots, v)).join('')}<span class="lbl" style="margin-left:8px">Skill</span>${['Easy', 'Medium', 'Hard'].map((n, i) => opt('diff', i, L.diff, n)).join('')}<span class="lbl" style="margin-left:8px">Laps</span>${[2, 3, 5].map((v) => opt('laps', v, L.laps, v)).join('')}</div>`;
    ui.screen(`<div class="lobby" style="margin-left:auto"><div class="panel col">
      <div class="row">${net.online ? `<div><div class="lbl">Room code</div><div class="codebox">${net.code}</div></div><div class="col grow" style="gap:4px"><div class="tag">Friends: open this site, pick \u201cJoin with Room Code\u201d, type the code. Or send them the link.</div><div class="row"><button class="btn sm" data-a="copy" data-f="copy">Copy invite link</button>${navigator.share ? '<button class="btn sm alt" data-a="share" data-f="share">Share</button>' : ''}</div></div>` : '<h3 class="grow">Solo game</h3>'}<button class="btn alt sm" data-a="garage" data-f="garage">Kart Garage</button><button class="btn alt sm" data-a="back" data-f="leave">Leave</button></div>
      <div class="slots">${slots}</div>
      <div class="lbl">Pick your hero</div><div class="heroes">${heroes}</div>
      <div><b style="color:${hexc(h.color)};font-size:1.15em">${h.name}, ${h.title}</b> <span class="tag">${esc(h.desc)} <b>Power:</b> ${h.special}. <b>Morph:</b> ${h.forms ? h.forms.join(' / ') : h.morph}.</span></div>
      <div class="row"><button class="btn sm${L.mode === 'adv' ? ' sel' : ' alt'}${dis}" data-a="mode" data-v="adv" data-f="madv">Adventure</button><button class="btn sm${L.mode === 'race' ? ' sel' : ' alt'}${dis}" data-a="mode" data-v="race" data-f="mrace">Racing</button><span class="tag grow">${host ? '' : 'The host chooses the mode and starts the game.'}</span></div>
      ${modePanel}
      <div class="row ctr">${host ? `<button class="btn big go" data-a="start" data-f="start" data-focus>${L.mode === 'adv' ? 'Start Adventure' : L.cup ? 'Start Grand Prix' : 'Start Race'}</button>` : '<div class="dsp blink" style="font-size:1.3em;color:#ffe860">Waiting for the host to start...</div>'}</div></div></div>`,
    {
      hero: (v) => { d.hero = +v.v; save.write(); net.setMe(this.me()); audio.speak(HEROES[d.hero].voice, HEROES[d.hero].line); this.showLobby(true); },
      mode: (v) => { L.mode = v.v; net.syncLobby(); if (!net.online) this.showLobby(true); }, level: (v) => { L.level = +v.v; net.syncLobby(); if (!net.online) this.showLobby(true); },
      track: (v) => { L.track = +v.v; L.cup = false; net.syncLobby(); if (!net.online) this.showLobby(true); }, cup: () => { L.cup = !L.cup; net.syncLobby(); if (!net.online) this.showLobby(true); },
      bots: (v) => { L.bots = +v.v; net.syncLobby(); if (!net.online) this.showLobby(true); }, diff: (v) => { L.diff = +v.v; net.syncLobby(); if (!net.online) this.showLobby(true); }, laps: (v) => { L.laps = +v.v; net.syncLobby(); if (!net.online) this.showLobby(true); },
      copy: () => { (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => ui.toast('Invite link copied!', 2), () => ui.toast('Room code: ' + net.code, 4)); }, share: () => { navigator.share({ title: 'Spark Seven', text: 'Join my Spark Seven room ' + net.code, url: link }).catch(() => { }); },
      garage: () => this.showGarage('lobby'), back: () => { net.leave(); this.showMain(); }, start: () => this.startGame(),
    }, keep);
    if (host && L.level > d.realm) { L.level = d.realm > 4 ? 4 : d.realm; }
  },

  showGarage(from) {
    this.state = 'garage'; this.menu.focus = 1; const d = save.data, k = d.kart; this.menu.set(d.hero, k);
    const sw = (a, list, cur, names) => list.map((c, i) => `<button class="btn sw${cur === i ? ' sel' : ''}" style="background:${hexc(c)}" title="${names ? names[i] : ''}" data-a="${a}" data-v="${i}" data-f="${a}${i}"></button>`).join('');
    const op = (a, list, cur) => list.map((n, i) => `<button class="btn alt sm${cur === i ? ' sel' : ''}" data-a="${a}" data-v="${i}" data-f="${a}${i}">${n}</button>`).join('');
    ui.screen(`<div class="panel col" style="width:min(520px,94vw);margin-left:auto"><h3>Kart Garage</h3><div class="tag">Every style drives exactly the same. Pick what looks coolest!</div>
      <div class="lbl">Body</div><div class="row">${op('body', BODIES, k.body)}</div>
      <div class="lbl">Paint: ${PAINT_NAMES[k.paint]}</div><div class="row">${sw('paint', PAINTS, k.paint, PAINT_NAMES)}</div>
      <div class="lbl">Trim: ${PAINT_NAMES[k.accent]}</div><div class="row">${sw('accent', PAINTS, k.accent, PAINT_NAMES)}</div>
      <div class="lbl">Wheels</div><div class="row">${op('wheels', WHEELS, k.wheels)}</div>
      <div class="lbl">Boost trail: ${TRAIL_NAMES[k.trail]}</div><div class="row">${sw('trail', TRAILS, k.trail, TRAIL_NAMES)}</div>
      <div class="row ctr"><button class="btn alt" data-a="rand" data-f="rand">Surprise me</button><button class="btn go" data-a="back" data-f="done" data-focus>Done</button></div></div>`,
    Object.fromEntries([...['body', 'paint', 'accent', 'wheels', 'trail'].map((a) => [a, (v) => { k[a] = +v.v; save.write(); net.setMe(this.me()); this.showGarage(from); }]),
      ['rand', () => { k.body = Math.floor(Math.random() * 5); k.paint = Math.floor(Math.random() * 12); k.accent = Math.floor(Math.random() * 12); k.wheels = Math.floor(Math.random() * 3); k.trail = Math.floor(Math.random() * 6); save.write(); net.setMe(this.me()); this.showGarage(from); }],
      ['back', () => { from === 'lobby' ? this.showLobby(true) : this.showMain(); }]]), true);
    this.state = 'garage';
  },

  showSettings(from) {
    const s = save.data.set, inGame = from === 'pause';
    const op = (a, vals, cur, names) => vals.map((v, i) => `<button class="btn alt sm${cur === v ? ' sel' : ''}" data-a="${a}" data-v="${v}" data-f="${a}${i}">${names ? names[i] : v}</button>`).join('');
    ui.screen(`<div class="panel col" style="width:min(600px,94vw)"><h3>Settings</h3><div class="set">
      <span class="lbl">Graphics</span><div class="row">${op('quality', ['auto', 'low', 'med', 'high', 'ultra'], s.quality, ['Auto', 'Low', 'Medium', 'High', 'Ultra 4K'])}</div>
      <span class="lbl">Music</span><input type="range" min="0" max="1" step="0.05" value="${s.music}" data-i="music" data-f="music">
      <span class="lbl">Sound</span><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-i="sfx" data-f="sfx">
      <span class="lbl">Look speed</span><input type="range" min="0.3" max="2.5" step="0.1" value="${s.sens}" data-i="sens" data-f="sens">
      <span class="lbl">Options</span><div class="row">${[['voice', 'Hero voices'], ['invertY', 'Invert look'], ['shake', 'Screen shake'], ['autoAccel', 'Touch auto-gas']].map(([k, n]) => `<button class="btn alt sm${s[k] ? ' sel' : ''}" data-a="tog" data-v="${k}" data-f="t${k}">${n}: ${s[k] ? 'On' : 'Off'}</button>`).join('')}</div>
      <span class="lbl">Screen</span><div class="row"><button class="btn alt sm" data-a="full" data-f="full">Toggle fullscreen</button></div>
      ${inGame ? '' : `<span class="lbl">Save data</span><div class="row"><button class="btn alt sm" data-a="exp" data-f="exp">Copy save code</button><button class="btn alt sm" data-a="imp" data-f="imp">Load save code</button><button class="btn alt sm" data-a="wipe" data-f="wipe">Reset progress</button></div>`}
      </div><div class="tag">Ultra renders at your screen\u2019s full resolution (4K on a 4K display). Auto lowers detail if the frame rate drops.</div><div class="row ctr"><button class="btn go" data-a="back" data-f="back" data-focus>Done</button></div></div>`,
    {
      quality: (v) => { s.quality = v.v; save.write(); this.applySettings(); this.showSettings(from); }, tog: (v) => { s[v.v] = !s[v.v]; save.write(); this.applySettings(); this.showSettings(from); },
      music: (v) => { s.music = +v; this.applySettings(); save.write(); }, sfx: (v) => { s.sfx = +v; this.applySettings(); save.write(); audio.sfx('spark'); }, sens: (v) => { s.sens = +v; this.applySettings(); save.write(); },
      full: () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => { }); },
      exp: () => { const c = save.exportCode(); (navigator.clipboard ? navigator.clipboard.writeText(c) : Promise.reject()).then(() => ui.toast('Save code copied. Paste it on another device to move your progress.', 4), () => prompt('Copy your save code:', c)); },
      imp: () => { const c = prompt('Paste a save code:'); if (c) { if (save.importCode(c)) { this.applySettings(); ui.toast('Progress loaded!', 2); this.showSettings(from); } else ui.toast('That code was not valid', 2); } },
      wipe: () => { if (confirm('Erase all story progress, sparks and records on this device?')) { save.reset(); ui.toast('Progress reset', 2); } },
      back: () => { inGame ? this.showPause() : this.showMain(); },
    }, true);
  },

  showPause() {
    if (!this.mode) return; this.mode.paused = true; input.setMode('none', false); $('#screen').classList.add('dim');
    ui.screen(`<div class="panel col ctr" style="width:min(400px,92vw)"><h3>Paused</h3>${net.online ? '<div class="tag">Online games keep running while this menu is open.</div>' : ''}
      <button class="btn big" data-a="resume" data-focus>Resume</button><button class="btn alt" data-a="settings">Settings</button>
      ${net.isHost ? '<button class="btn alt" data-a="lobby">Back to Lobby' + (net.online ? ' (everyone)' : '') + '</button>' : '<button class="btn alt" data-a="leave">Leave Game</button>'}</div>`,
    { resume: () => this.resume(), back: () => this.resume(), settings: () => this.showSettings('pause'), lobby: () => net.all('lob', {}), leave: () => { net.leave(); this.endMode(); this.showMain(); } });
  },
  resume() { if (!this.mode) return; this.mode.paused = false; ui.clear(); $('#screen').classList.remove('dim'); input.setMode(this.kind, this.kind === 'adv'); if (this.kind === 'adv' && input.device === 'kbm' && !input.touch) $('#c').requestPointerLock?.(); },

  // ------------------------------------------------------------ starting and ending games
  regNet() {
    net.handlers = {};
    net.on('go', (d) => this.launch(d));
    net.on('lob', () => { this.endMode(); if (net.isHost) { net.lobby.state = 'lobby'; net.syncLobby(); } this.showLobby(); });
  },
  startGame() {
    const L = net.lobby; if (!net.isHost) return; L.state = 'play'; net.syncLobby();
    if (L.mode === 'adv') net.all('go', { m: 'adv', level: Math.min(L.level, save.data.realm, 4), t0: net.now() + 0.4 });
    else this.startRace(L.cup ? 0 : L.track, L.cup ? { round: 0 } : null);
  },
  startRace(track, cup) { const L = net.lobby, n = Math.min(L.bots, 8 - net.count()); net.all('go', { m: 'race', track, laps: L.laps, diff: L.diff, bots: makeBots(n, net.players), t0: net.now() + 0.6, cup }); },
  launch(d) {
    this.endMode(true); ui.clear(); $('#screen').classList.remove('dim'); this.state = 'play'; net.lobby.state = 'play'; this.result = null;
    if (d.m === 'adv') { this.kind = 'adv'; this.mode = new Adventure(this, d.level, d.t0); }
    else { this.kind = 'race'; if (d.cup && d.cup.round === 0) this.cup = { pts: {} }; if (!d.cup) this.cup = null; this.mode = new Race(this, d); }
    this.go = d;
  },
  endMode(keepNet) { if (this.mode) { this.mode.dispose(); this.mode = null; } this.kind = null; ui.showHud(null); this.regNet(); input.setMode('none', false); },

  adventureDone(st) {
    input.setMode('none', false); $('#screen').classList.add('dim'); const last = st.idx >= 4, host = net.isHost;
    audio.music('menu');
    ui.screen(`<div class="panel col ctr" style="width:min(560px,94vw)"><h2 style="color:#ffe860;font-size:clamp(22px,4.6vh,42px)">${last ? 'The Heartspark shines again!' : 'Realm restored!'}</h2>
      <div class="dsp" style="font-size:1.2em">${REALMS[st.idx].name}</div>
      <table class="res"><tr><td>Time</td><td>${fmtT(st.time)}</td></tr><tr><td>Sparks collected</td><td>\u2726 ${st.sparks} / ${st.total}</td></tr><tr><td>Shadows defeated</td><td>${st.kills}</td></tr></table>
      <div class="tag">${last ? 'You finished the story! Thank you for playing. Every realm can be replayed, and the race tracks are waiting.' : 'Progress saved. Next: ' + REALMS[st.idx + 1].name + '.'}</div>
      <div class="row ctr">${host ? (last ? '' : '<button class="btn big go" data-a="next" data-focus>Next Realm</button>') + '<button class="btn alt" data-a="lobby"' + (last ? ' data-focus' : '') + '>Back to Lobby</button>' : '<div class="dsp blink" style="color:#ffe860">Waiting for the host...</div>'}</div></div>`,
    { next: () => { net.lobby.level = st.idx + 1; net.all('go', { m: 'adv', level: st.idx + 1, t0: net.now() + 0.4 }); }, lobby: () => net.all('lob', {}) });
  },
  raceDone(res, o) {
    input.setMode('none', false); $('#screen').classList.add('dim'); audio.music('menu'); const host = net.isHost, mine = res.find((r) => r.id === net.id && !r.bot), cup = o.cup && this.cup;
    if (mine && mine.place === 1) { save.data.wins++; audio.sfx('win'); }
    if (cup) for (const r of res) cup.pts[r.id] = (cup.pts[r.id] || 0) + r.pts;
    const lastRound = cup && o.cup.round >= 4;
    let final = '';
    if (cup) { const st = res.map((r) => ({ ...r, tot: cup.pts[r.id] })).sort((a, b) => b.tot - a.tot); const myPlace = st.findIndex((r) => r.id === net.id && !r.bot) + 1;
      final = `<div class="lbl">${lastRound ? 'Final standings' : 'Standings after race ' + (o.cup.round + 1) + ' of 5'}</div><table class="res">${st.map((r, i) => `<tr class="${r.id === net.id && !r.bot ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${r.tot} pts</td></tr>`).join('')}</table>`;
      if (lastRound && myPlace >= 1) { const key = ['easy', 'medium', 'hard'][o.diff], t = save.data.trophies; if (!t[key] || myPlace < t[key]) t[key] = myPlace; final += `<div class="dsp" style="color:#ffe860;font-size:1.3em">${myPlace <= 3 ? ['\u{1F947} Gold trophy!', '\u{1F948} Silver trophy!', '\u{1F949} Bronze trophy!'][myPlace - 1] : 'You finished ' + myPlace + 'th overall'}</div>`; } }
    save.write();
    ui.screen(`<div class="panel col ctr" style="width:min(620px,94vw)"><h2 style="color:#ffe860;font-size:clamp(20px,4.2vh,38px)">${TRACKS[o.track].name}</h2>
      <table class="res">${res.map((r) => `<tr class="${r.id === net.id && !r.bot ? 'me' : ''}"><td>${r.place}</td><td style="color:${r.bot ? '' : hexc(HEROES[r.hero].color)}">${esc(r.name)}</td><td>${r.t === null ? 'DNF' : fmtT(r.t)}</td>${cup ? `<td>+${r.pts}</td>` : ''}</tr>`).join('')}</table>${final}
      <div class="row ctr">${host ? (cup && !lastRound ? '<button class="btn big go" data-a="next" data-focus>Next Race</button>' : '<button class="btn big go" data-a="again" data-focus>Race Again</button>') + '<button class="btn alt" data-a="lobby">Back to Lobby</button>' : '<div class="dsp blink" style="color:#ffe860">Waiting for the host...</div>'}</div></div>`,
    { next: () => this.startRace(o.track + 1, { round: o.cup.round + 1 }), again: () => this.startRace(o.cup ? 0 : o.track, o.cup ? { round: 0 } : null), lobby: () => net.all('lob', {}) });
  },

  // quick-start for automated tests: ?auto=adv&level=0&hero=2&bot=1 or ?auto=race&track=1&bots=5&diff=1
  autoStart() {
    const d = save.data; if (qs.get('hero')) d.hero = +qs.get('hero'); if (qs.get('realm')) d.realm = +qs.get('realm');
    net.solo(this.me()); const L = net.lobby;
    if (qs.get('auto') === 'adv') { d.realm = 5; this.launch({ m: 'adv', level: +(qs.get('level') || 0), t0: net.now() }); }
    else { L.bots = +(qs.get('bots') ?? 5); L.diff = +(qs.get('diff') ?? 1); L.laps = +(qs.get('laps') ?? 3); this.launch({ m: 'race', track: +(qs.get('track') || 0), laps: L.laps, diff: L.diff, bots: makeBots(L.bots, net.players), t0: net.now(), cup: null }); }
    if (qs.get('bot')) this.mode.bot = { i: 0 };
  },
};

if (document.readyState === 'loading') addEventListener('DOMContentLoaded', () => app.boot()); else app.boot();

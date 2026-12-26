// Menus and HUD (DOM overlay). Menus work with mouse, touch, keyboard, and controller.
import { input } from './input.js';
import { audio } from './audio.js';
import { ITEMS } from './race.js';

const $ = (s, p = document) => p.querySelector(s);
const hexc = (c) => '#' + c.toString(16).padStart(6, '0');
const fmtT = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };
export { fmtT, hexc };

export const ui = {
  handlers: {}, toastT: 0, countT: 0,
  init() {
    this.scr = $('#screen'); this.hud = $('#hud');
    this.hud.innerHTML = `
      <div id="h-adv" class="hide">
        <div class="pl"><div class="hname"></div><div class="bar hp"><i></i><span></span></div><div class="bar gauge"><i></i><span>SPARK</span></div><div class="form"></div></div>
        <div class="sparks"><em>\u2726</em> <b>0</b><small>/0</small></div>
        <div class="team"></div>
        <div class="abil"><div class="ab"><i></i><span class="k"></span><span class="n"></span></div><div class="ab2"><span class="k"></span><span class="n"></span></div></div>
        <div class="bossbar hide"><span></span><div class="bar"><i></i></div></div>
        <div class="hint hide"></div>
      </div>
      <div id="h-race" class="hide">
        <div class="pos"><b>1</b><sup>st</sup><small>/8</small></div>
        <div class="lap">LAP <b>1</b>/<span>3</span></div>
        <div class="rtime">0:00.00</div>
        <div class="item"><div class="slot"></div><small></small></div>
        <div class="speed"><b>0</b><small>km/h</small><div class="dm"><i></i></div></div>
        <canvas id="map" width="260" height="260"></canvas>
        <div class="wrong hide">WRONG WAY</div>
      </div>
      <div id="toast"></div><div id="count"></div>
      <div id="dlg" class="hide"><div class="port"></div><div class="box"><div class="who"></div><div class="txt"></div><div class="more"></div></div></div>
      <div id="flash"></div>`;
    this.scr.addEventListener('click', (e) => { const el = e.target.closest('[data-a]'); if (!el || el.disabled || el.classList.contains('dis')) return; audio.init(); const h = this.handlers[el.dataset.a]; if (h) { audio.sfx(el.dataset.a === 'back' ? 'back' : 'select'); h(el.dataset, el); } });
    this.scr.addEventListener('input', (e) => { const el = e.target.closest('[data-i]'); if (el && this.handlers[el.dataset.i]) this.handlers[el.dataset.i](el.value, el); });
  },
  // show a menu screen. handlers: {action: fn(dataset, el)}
  screen(html, handlers = {}, keepFocus) {
    const prev = keepFocus && document.activeElement ? document.activeElement.dataset.f : null;
    this.scr.innerHTML = html; this.handlers = handlers; this.scr.classList.remove('hide');
    let f = prev ? $(`[data-f="${prev}"]`, this.scr) : null; if (!f) f = $('[data-focus]', this.scr) || $('.btn:not(.dis)', this.scr);
    if (f && input.device !== 'touch') f.focus({ preventScroll: true });
  },
  clear() { this.scr.innerHTML = ''; this.handlers = {}; this.scr.classList.add('hide'); },
  open() { return !this.scr.classList.contains('hide'); },
  // spatial focus navigation for controller / keyboard
  nav() {
    if (!this.open()) return; const p = input.pressed;
    const cur = document.activeElement && this.scr.contains(document.activeElement) ? document.activeElement : null;
    if (cur && /INPUT/.test(cur.tagName) && cur.type === 'text') { if (p.down || p.up) cur.blur(); else return; }
    const dir = p.up ? [0, -1] : p.down ? [0, 1] : p.left ? [-1, 0] : p.right ? [1, 0] : null;
    if (dir) {
      if (cur && cur.type === 'range' && dir[0]) { cur.value = +cur.value + dir[0] * (+cur.step || 1) * 2; cur.dispatchEvent(new Event('input', { bubbles: true })); return; }
      const els = [...this.scr.querySelectorAll('.btn:not(.dis), input, select')].filter((e) => e.offsetParent);
      if (!els.length) return; if (!cur) { els[0].focus(); return; }
      const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = null, bs = 1e9;
      for (const e of els) { if (e === cur) continue; const q = e.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy, along = dx * dir[0] + dy * dir[1], across = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]); if (along < 6) continue; const s = along + across * 2.2; if (s < bs) { bs = s; best = e; } }
      if (best) { best.focus({ preventScroll: false }); best.scrollIntoView({ block: 'nearest' }); audio.sfx('click'); }
    }
    if (p.confirm && cur && input.device === 'pad') cur.click();
    if (p.back) { const b = $('[data-a="back"]', this.scr); if (b) b.click(); }
  },
  toast(t, dur = 2) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(this._tt); this._tt = setTimeout(() => e.classList.remove('on'), dur * 1000); },
  count(t) { const e = $('#count'); e.textContent = t; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); },
  flash() { const e = $('#flash'); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); },
  say(l) {
    const d = $('#dlg'); this.hud.classList.toggle('talk', !!l); if (!l) { d.classList.add('hide'); clearInterval(this._ty); return; }
    d.classList.remove('hide'); $('.who', d).textContent = l.name; $('.who', d).style.color = hexc(l.color); $('.port', d).style.background = `radial-gradient(circle at 35% 30%, #fff, ${hexc(l.color)} 45%, #000 130%)`; $('.port', d).textContent = l.name[0];
    const tx = $('.txt', d); let i = 0; tx.textContent = ''; clearInterval(this._ty);
    this._ty = setInterval(() => { i += 2; tx.textContent = l.text.slice(0, i); if (i % 6 === 0) audio.blip(l.who); if (i >= l.text.length) clearInterval(this._ty); }, 24);
    $('.more', d).textContent = input.device === 'pad' ? 'A \u25B6' : input.device === 'touch' ? 'TAP JUMP \u25B6' : 'SPACE \u25B6';
  },
  boss(name, f) { const b = $('.bossbar'); if (name === null) { b.classList.add('hide'); return; } b.classList.remove('hide'); $('span', b).textContent = name; $('i', b).style.width = Math.max(0, f * 100) + '%'; },
  showHud(k) { $('#h-adv').classList.toggle('hide', k !== 'adv'); $('#h-race').classList.toggle('hide', k !== 'race'); if (!k) { this.say(null); $('#count').textContent = ''; } },
  advStart(name, total) {
    this.showHud('adv'); this.boss(null); $('#h-adv .sparks small').textContent = '/' + total;
    const h = $('#h-adv .hint'), dev = input.device;
    h.innerHTML = dev === 'pad' ? '<b>Left stick</b> move \u00b7 <b>Right stick</b> look \u00b7 <b>A</b> jump (x2) \u00b7 <b>X</b> attack \u00b7 <b>RB</b> power \u00b7 <b>Y</b> morph \u00b7 <b>B</b> dash'
      : dev === 'touch' ? 'Left side: move \u00b7 Right side: drag to look \u00b7 Push into glowing walls to climb'
        : '<b>WASD</b> move \u00b7 <b>Mouse</b> look (click to lock) \u00b7 <b>Space</b> jump (x2) \u00b7 <b>Click / J</b> attack \u00b7 <b>Right-click / E</b> power \u00b7 <b>Q</b> morph \u00b7 <b>Shift</b> dash';
    h.classList.remove('hide'); clearTimeout(this._ht); this._ht = setTimeout(() => h.classList.add('hide'), 14000);
  },
  advHud(o) {
    const a = $('#h-adv'); $('.hname', a).textContent = o.name || ''; $('.hp i', a).style.width = Math.max(0, o.hp / o.max * 100) + '%'; $('.hp span', a).textContent = Math.max(0, Math.ceil(o.hp)) + ' / ' + o.max;
    const g = $('.gauge', a); g.classList.toggle('hide', o.gauge < 0); if (o.gauge >= 0) { $('i', g).style.width = o.gauge * 100 + '%'; g.classList.toggle('ready', o.gauge >= 0.35 && !o.on); g.classList.toggle('active', o.on); }
    $('.form', a).textContent = o.form; $('.form', a).style.color = hexc(o.color);
    $('.sparks b', a).textContent = o.sparks;
    const ab = $('.ab', a); $('i', ab).style.height = o.cd * 100 + '%'; ab.classList.toggle('rdy', o.cd <= 0); $('.n', ab).textContent = o.special; $('.k', ab).textContent = input.device === 'pad' ? 'RB' : input.device === 'touch' ? '' : 'E';
    const a2 = $('.ab2', a); $('.n', a2).textContent = o.morph; $('.k', a2).textContent = input.device === 'pad' ? 'Y' : input.device === 'touch' ? '' : 'Q';
    const tm = $('.team', a); const html = o.team.map((t) => `<div class="tm${t.dead ? ' dead' : ''}"><span style="color:${hexc(t.c)}">${esc(t.n)}</span><div class="bar"><i style="width:${Math.max(0, t.hp * 100)}%"></i></div></div>`).join(''); if (tm._h !== html) { tm.innerHTML = html; tm._h = html; }
  },
  raceStart(name, laps) { this.showHud('race'); $('#h-race .lap span').textContent = laps; this.toast(name, 3); },
  mapCanvas() { return $('#map'); },
  raceHud(o) {
    const r = $('#h-race'), suf = ['st', 'nd', 'rd'][o.pos - 1] || 'th';
    $('.pos b', r).textContent = o.pos; $('.pos sup', r).textContent = suf; $('.pos small', r).textContent = '/' + o.n; $('.pos', r).dataset.p = o.pos;
    $('.lap b', r).textContent = o.lap; $('.rtime', r).textContent = fmtT(o.time);
    const sl = $('.slot', r), it = o.item ? ITEMS[o.item] : null; sl.textContent = o.roll ? '\u2753' : it ? it.icon : ''; sl.classList.toggle('has', !!it && !o.roll); $('.item small', r).textContent = it && !o.roll ? it.name : '';
    $('.speed b', r).textContent = o.speed; $('.speed', r).classList.toggle('boost', o.boost);
    const dm = $('.dm', r); dm.classList.toggle('hide', o.drift < 0); if (o.drift >= 0) { $('i', dm).style.width = [18, 45, 72, 100][o.drift] + '%'; $('i', dm).style.background = ['#ccc', '#40ffd0', '#ffc030', '#ff40c0'][o.drift]; }
    $('.wrong', r).classList.toggle('hide', !o.wrong);
  },
};
export function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

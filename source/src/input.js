// Unified input: keyboard + mouse, gamepad (standard mapping), and touch.
const ACTIONS = ['jump', 'attack', 'special', 'transform', 'dash', 'pause', 'drift', 'item', 'confirm', 'back', 'up', 'down', 'left', 'right', 'reset'];
const KEYMAP = {
  Space: ['jump', 'drift', 'confirm'], KeyJ: ['attack'], KeyK: ['special'], KeyL: ['transform'], KeyQ: ['transform'], KeyF: ['special'],
  ShiftLeft: ['dash', 'drift'], ShiftRight: ['dash', 'drift'], KeyE: ['item', 'special'], ControlLeft: ['item'], Enter: ['confirm'], Escape: ['pause', 'back'], KeyP: ['pause'],
  ArrowUp: ['up'], ArrowDown: ['down'], ArrowLeft: ['left'], ArrowRight: ['right'], KeyR: ['reset'], Backspace: ['back'],
};
const PADMAP = { 0: ['jump', 'confirm'], 1: ['dash', 'back'], 2: ['attack', 'drift'], 3: ['transform', 'item'], 4: ['transform', 'item'], 5: ['special', 'drift'], 7: ['attack'], 9: ['pause'], 8: ['reset'], 12: ['up'], 13: ['down'], 14: ['left'], 15: ['right'] };

export const input = {
  mx: 0, my: 0, cx: 0, cy: 0, accel: 0, brake: 0, steer: 0,
  down: {}, pressed: {}, released: {}, device: 'kbm', touch: false, locked: false, wantLock: false, layout: 'none', autoAccel: true,
  _keys: {}, _kl: {}, _ml: {}, _tl: {}, _kd: {}, _pd: {}, _td: {}, _prev: {}, _mdx: 0, _mdy: 0, _rep: {}, sens: 1, invertY: false, anyPressed: false,

  init(canvas) {
    this.canvas = canvas;
    this.touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    addEventListener('keydown', (e) => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      this._keys[e.code] = true; this._kl[e.code] = true; this.device = 'kbm'; this._any = true;
      if (/^(Arrow|Space|Tab)/.test(e.code) && !(e.code === 'Space' && e.target && e.target.tagName === 'BUTTON')) e.preventDefault();
    });
    addEventListener('keyup', (e) => { this._keys[e.code] = false; });
    addEventListener('blur', () => { this._keys = {}; this._mb = {}; });
    this._mb = {};
    canvas.addEventListener('mousedown', (e) => { this._mb[e.button] = true; this._ml[e.button] = true; this.device = 'kbm'; this._any = true; if (this.wantLock && !this.locked && !this.touch) canvas.requestPointerLock?.(); });
    addEventListener('mouseup', (e) => { this._mb[e.button] = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (this.locked) { this._mdx += e.movementX; this._mdy += e.movementY; } });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
    addEventListener('gamepadconnected', () => { this.device = 'pad'; });
    this._buildTouch();
  },

  setMode(layout, lock) {
    this.layout = layout; this.wantLock = !!lock;
    if (!lock && this.locked) document.exitPointerLock?.();
    if (this.tEl) { this.tEl.style.display = (this.touch && layout !== 'none') ? 'block' : 'none'; this.tEl.dataset.layout = layout; }
  },

  _buildTouch() {
    const el = this.tEl = document.createElement('div'); el.id = 'touch'; el.style.display = 'none';
    el.innerHTML = `<div id="tstick"><div id="tknob"></div></div>
      <div class="tb adv" data-a="jump" style="right:3vw;bottom:5vh">JUMP</div>
      <div class="tb adv" data-a="attack" style="right:19vw;bottom:5vh">HIT</div>
      <div class="tb adv" data-a="special" style="right:11vw;bottom:25vh">POWER</div>
      <div class="tb adv sm" data-a="transform" style="right:3vw;bottom:44vh">MORPH</div>
      <div class="tb adv sm" data-a="dash" style="right:26vw;bottom:25vh">DASH</div>
      <div class="tb race" data-a="drift" style="right:3vw;bottom:5vh">DRIFT</div>
      <div class="tb race" data-a="item" style="right:19vw;bottom:5vh">ITEM</div>
      <div class="tb race sm" data-a="brakeBtn" style="right:11vw;bottom:25vh">BRAKE</div>
      <div class="tb sm any" data-a="pause" style="right:2vw;top:2vh">II</div>`;
    document.body.appendChild(el);
    const stick = el.querySelector('#tstick'), knob = el.querySelector('#tknob');
    let sid = null, sx = 0, sy = 0, cid = null, lx = 0, ly = 0;
    const setStick = (x, y) => { this._tmx = x; this._tmy = y; knob.style.transform = `translate(${x * 42}px,${-y * 42}px)`; };
    setStick(0, 0);
    el.addEventListener('touchstart', (e) => {
      this.device = 'touch'; this._any = true;
      for (const t of e.changedTouches) {
        const b = t.target.closest?.('.tb');
        if (b) { this._td[b.dataset.a] = true; this._tl[b.dataset.a] = true; b.classList.add('on'); b._tid = t.identifier; continue; }
        if (t.clientX < innerWidth * 0.45 && sid === null) { sid = t.identifier; sx = t.clientX; sy = t.clientY; stick.style.left = (sx - 60) + 'px'; stick.style.top = (sy - 60) + 'px'; stick.style.opacity = 1; }
        else if (cid === null) { cid = t.identifier; lx = t.clientX; ly = t.clientY; }
      }
      e.preventDefault();
    }, { passive: false });
    el.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === sid) { let dx = (t.clientX - sx) / 55, dy = (sy - t.clientY) / 55; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } setStick(dx, dy); }
        else if (t.identifier === cid) { this._mdx += (t.clientX - lx) * 2.2; this._mdy += (t.clientY - ly) * 2.2; lx = t.clientX; ly = t.clientY; }
      }
      e.preventDefault();
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === sid) { sid = null; setStick(0, 0); stick.style.opacity = 0.35; }
        if (t.identifier === cid) cid = null;
        el.querySelectorAll('.tb').forEach((b) => { if (b._tid === t.identifier) { this._td[b.dataset.a] = false; b.classList.remove('on'); b._tid = null; } });
      }
    };
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  },

  update(dt) {
    // latches: a key or button tapped and released between two frames still registers for one frame
    const K = this._kl2 || (this._kl2 = {}), d = {}; for (const k in K) delete K[k]; for (const k in this._keys) if (this._keys[k]) K[k] = true; for (const k in this._kl) { K[k] = true; delete this._kl[k]; }
    const MB = { 0: this._mb[0] || this._ml[0], 2: this._mb[2] || this._ml[2] }; this._ml = {};
    let mx = 0, my = 0, cx = 0, cy = 0, accel = 0, brake = 0;
    for (const a of ACTIONS) d[a] = false;
    for (const code in KEYMAP) if (K[code]) for (const a of KEYMAP[code]) d[a] = true;
    if (K.KeyW || K.ArrowUp) my += 1; if (K.KeyS || K.ArrowDown) my -= 1;
    if (K.KeyA || K.ArrowLeft) mx -= 1; if (K.KeyD || K.ArrowRight) mx += 1;
    if (K.KeyW || K.ArrowUp) accel = 1; if (K.KeyS || K.ArrowDown) brake = 1;
    if (MB[0]) { d.attack = true; d.item = true; } if (MB[2]) d.special = true;
    // gamepads: take the first connected pad
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const dz = (v) => Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82;
      const ax = dz(p.axes[0] || 0), ay = dz(p.axes[1] || 0), rx = dz(p.axes[2] || 0), ry = dz(p.axes[3] || 0);
      let used = ax || ay || rx || ry;
      mx += ax; my -= ay; cx += rx * 2.6 * dt; cy += ry * 1.8 * dt;
      for (const i in PADMAP) if (p.buttons[i] && p.buttons[i].pressed) { used = true; for (const a of PADMAP[i]) d[a] = true; }
      const rt = p.buttons[7] ? p.buttons[7].value : 0, lt = p.buttons[6] ? p.buttons[6].value : 0;
      accel = Math.max(accel, rt, p.buttons[0] && p.buttons[0].pressed ? 1 : 0);
      brake = Math.max(brake, lt, p.buttons[1] && p.buttons[1].pressed ? 1 : 0);
      if (ay < -0.6) d.up = true; if (ay > 0.6) d.down = true; if (ax < -0.6) d.left = true; if (ax > 0.6) d.right = true;
      if (used) { this.device = 'pad'; this._any = true; }
      break;
    }
    // touch
    if (this.touch) {
      mx += this._tmx || 0; my += this._tmy || 0;
      for (const a in this._tl) this._td[a] = this._td[a] || 'tap';
      for (const a in this._td) if (this._td[a]) { if (a === 'brakeBtn') brake = 1; else d[a] = true; if (this._td[a] === 'tap') this._td[a] = false; }
      this._tl = {};
      if (this.layout === 'race' && this.device === 'touch' && this.autoAccel && !brake) accel = 1;
    }
    const s = 0.0024 * this.sens;
    cx += this._mdx * s; cy += this._mdy * s * (this.invertY ? -1 : 1); this._mdx = this._mdy = 0;
    const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
    this.mx = mx; this.my = my; this.cx = cx; this.cy = cy; this.accel = accel; this.brake = brake; this.steer = Math.max(-1, Math.min(1, mx));
    for (const a of ACTIONS) { this.pressed[a] = d[a] && !this._prev[a]; this.released[a] = !d[a] && this._prev[a]; this.down[a] = d[a]; this._prev[a] = d[a]; }
    // auto-repeat for menu navigation
    for (const a of ['up', 'down', 'left', 'right']) {
      if (d[a]) { this._rep[a] = (this._rep[a] || 0) + dt; if (this._rep[a] > 0.42) { this._rep[a] = 0.3; this.pressed[a] = true; } } else this._rep[a] = 0;
    }
    this.anyPressed = !!this._any; this._any = false;
  },
};

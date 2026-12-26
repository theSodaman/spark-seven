// Progress + settings, kept in the browser's local storage on each player's own device.
const KEY = 'spark7.save.v1';
const DEF = () => ({
  name: 'Hero' + Math.floor(100 + Math.random() * 900), hero: 0,
  kart: { body: 0, paint: 0, accent: 1, wheels: 0, trail: 0 },
  realm: 0,             // highest realm unlocked (0-4), 5 = story finished
  sparks: [0, 0, 0, 0, 0], bestTime: [0, 0, 0, 0, 0],
  trophies: {},         // cup results: {easy: place, medium: place, hard: place}
  bestLap: [0, 0, 0, 0, 0], wins: 0,
  set: { quality: 'auto', music: 0.6, sfx: 0.8, voice: true, sens: 1, invertY: false, autoAccel: true, shake: true },
});
export const save = {
  data: DEF(),
  load() {
    try { const raw = localStorage.getItem(KEY); if (raw) { const d = JSON.parse(raw), def = DEF(); this.data = { ...def, ...d, kart: { ...def.kart, ...(d.kart || {}) }, set: { ...def.set, ...(d.set || {}) } }; } } catch (e) { this.data = DEF(); }
    return this.data;
  },
  write() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* private mode: progress lasts for this visit only */ } },
  exportCode() { return btoa(unescape(encodeURIComponent(JSON.stringify(this.data)))); },
  importCode(code) { try { const d = JSON.parse(decodeURIComponent(escape(atob(code.trim())))); if (typeof d !== 'object' || !d.kart) return false; this.data = { ...DEF(), ...d }; this.write(); return true; } catch (e) { return false; } },
  reset() { const n = this.data.name, s = this.data.set; this.data = DEF(); this.data.name = n; this.data.set = s; this.write(); },
};

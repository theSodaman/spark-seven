// Rendering core: renderer, quality presets, post-processing, sky, lights, procedural textures.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export { THREE, mergeGeometries, RoundedBoxGeometry };

export const QUALITY = {
  low:   { pr: 1,   shadow: 0,    bloom: false, msaa: 0, fx: 0.4, far: 260 },
  med:   { pr: 1.5, shadow: 1024, bloom: true,  msaa: 0, fx: 0.7, far: 340 },
  high:  { pr: 2,   shadow: 2048, bloom: true,  msaa: 4, fx: 1.0, far: 460 },
  ultra: { pr: 4,   shadow: 4096, bloom: true,  msaa: 4, fx: 1.5, far: 600 },
};

export const gfx = {
  renderer: null, composer: null, bloom: null, rpass: null, q: QUALITY.high, qName: 'high',
  w: 1, h: 1, auto: true, slowT: 0, onQuality: null,

  init(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.pmrem = new THREE.PMREMGenerator(r);
    addEventListener('resize', () => this.resize());
    this.setQuality(this.qName);
  },

  setQuality(name) {
    if (!QUALITY[name]) name = 'high';
    this.qName = name; this.q = QUALITY[name];
    const r = this.renderer; if (!r) return;
    r.shadowMap.enabled = this.q.shadow > 0;
    if (this.composer) { this.composer.dispose?.(); this.composer = null; }
    if (this.q.bloom) {
      const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.q.msaa });
      const c = this.composer = new EffectComposer(r, rt);
      this.rpass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.55, 0.9);
      c.addPass(this.rpass); c.addPass(this.bloom); c.addPass(new OutputPass());
    }
    this.resize();
    if (this.onQuality) this.onQuality(this.q);
  },

  resize() {
    const r = this.renderer; if (!r) return;
    this.w = innerWidth; this.h = innerHeight;
    const pr = Math.min(devicePixelRatio || 1, this.q.pr);
    r.setPixelRatio(pr); r.setSize(this.w, this.h, false);
    if (this.composer) { this.composer.setPixelRatio(pr); this.composer.setSize(this.w, this.h); }
  },

  // Called every frame with the frame time; steps quality down when the device cannot keep up.
  monitor(dt) {
    if (!this.auto) return;
    if (dt > 1 / 26) this.slowT += dt; else this.slowT = Math.max(0, this.slowT - dt * 0.5);
    if (this.slowT > 3.5) {
      this.slowT = 0;
      const order = ['ultra', 'high', 'med', 'low'], i = order.indexOf(this.qName);
      if (i < order.length - 1) this.setQuality(order[i + 1]);
    }
  },

  render(scene, camera, bloomAmt = 0.55) {
    if (camera.aspect !== this.w / this.h) { camera.aspect = this.w / this.h; camera.updateProjectionMatrix(); }
    if (this.composer) {
      this.rpass.scene = scene; this.rpass.camera = camera; this.bloom.strength = bloomAmt;
      this.composer.render();
    } else this.renderer.render(scene, camera);
  },
};

// ---------- themes (shared by adventure realms and race tracks) ----------
export const THEMES = {
  ember: { name: 'Emberfall', sky: [0x140812, 0x8a2d18, 0xffa040], fog: [0x6a2416, 0.0105], sun: [0xffc090, 2.6, [0.5, 0.55, 0.35]], hemi: [0xffa070, 0x2a0c0c, 0.75],
    sea: [0x2a0800, 0xff5a10, 1.6, 'lava'], top: ['rock', 0x4a3a3a, 0x2a2020], side: ['rock', 0x33262a, 0x1a1214], trim: 0xff7a2a, bloom: 0.8, stars: 0.4, clouds: 0.35, cloudCol: 0xff8050, accent: 0xff6a1a },
  wood: { name: 'Whisperwood', sky: [0x2f6fc4, 0x9fd6ee, 0xe6f7d8], fog: [0xa9dccb, 0.0075], sun: [0xfff2d0, 3.0, [0.45, 0.75, 0.25]], hemi: [0xcfeaff, 0x3a5a2a, 0.9],
    sea: [0x2a7a8a, 0x105060, 0.25, 'water'], top: ['grass', 0x5fae4a, 0x3f8a3a], side: ['rock', 0x7a6248, 0x4a3a2a], trim: 0x8fe0ff, bloom: 0.45, stars: 0, clouds: 0.8, cloudCol: 0xffffff, accent: 0x6fe0ff },
  neon: { name: 'Neon Harbor', sky: [0x04051a, 0x1c1450, 0x6a1f8a], fog: [0x1a1146, 0.0085], sun: [0x9ab0ff, 1.3, [-0.4, 0.7, 0.3]], hemi: [0x6a5aff, 0x10081e, 0.85],
    sea: [0x050818, 0x2a1a8a, 0.9, 'city'], top: ['tile', 0x3a3f58, 0x2a2e44], side: ['windows', 0x1a1c2c, 0xffd070], trim: 0xff3ad0, bloom: 0.7, stars: 1, clouds: 0.15, cloudCol: 0x6a4ad0, accent: 0x3af0ff },
  gear: { name: 'Gearworks', sky: [0x27323f, 0xd08a40, 0x4a3020], fog: [0x8a6038, 0.0085], sun: [0xffd0a0, 2.5, [0.6, 0.45, -0.3]], hemi: [0xffc890, 0x2a2420, 0.8],
    sea: [0x1a1410, 0xff8a20, 0.8, 'lava'], top: ['panel', 0x7a8088, 0xffb020], side: ['panel', 0x4a4e56, 0x30343a], trim: 0xffb020, bloom: 0.7, stars: 0, clouds: 0.6, cloudCol: 0xe0a060, accent: 0xffc030 },
  prism: { name: 'Prism Spire', sky: [0x080626, 0x4a2aa0, 0x20c8c8], fog: [0x2a1f70, 0.008], sun: [0xc0d0ff, 2.0, [0.3, 0.7, -0.45]], hemi: [0x9a8aff, 0x102040, 0.9],
    sea: [0x081030, 0x20d0e0, 1.0, 'aurora'], top: ['crystal', 0x8a7ae0, 0x40e0e0], side: ['crystal', 0x4a3aa0, 0x7a50e0], trim: 0x60ffe0, bloom: 0.8, stars: 1, clouds: 0.3, cloudCol: 0x60e0ff, accent: 0xb080ff },
};

// ---------- procedural textures ----------
const texCache = new Map();
const hex = (c) => '#' + new THREE.Color(c).getHexString();
function shade(c, f) { const k = new THREE.Color(c); k.multiplyScalar(f); return '#' + k.getHexString(); }
let seed = 1337;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

export function ptex(kind, c1 = 0x888888, c2 = 0x444444) {
  const key = kind + c1 + '_' + c2;
  if (texCache.has(key)) return texCache.get(key);
  seed = 4242 + kind.length * 77;
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = hex(c1); g.fillRect(0, 0, S, S);
  const blot = (n, rmin, rmax, a) => { for (let i = 0; i < n; i++) { const x = rnd() * S, y = rnd() * S, r = rmin + rnd() * (rmax - rmin); g.globalAlpha = a * (0.4 + rnd() * 0.6); g.fillStyle = rnd() < 0.5 ? shade(c1, 0.7) : shade(c1, 1.35); for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.beginPath(); g.arc(x + ox, y + oy, r, 0, 7); g.fill(); } } g.globalAlpha = 1; };
  if (kind === 'rock') {
    blot(90, 6, 34, 0.35); blot(300, 1, 4, 0.5);
    g.strokeStyle = hex(c2); g.lineWidth = 1.5; g.globalAlpha = 0.55;
    for (let i = 0; i < 14; i++) { let x = rnd() * S, y = rnd() * S; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 50; y += (rnd() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
  } else if (kind === 'grass') {
    blot(70, 8, 30, 0.3);
    for (let i = 0; i < 1800; i++) { const x = rnd() * S, y = rnd() * S; g.strokeStyle = rnd() < 0.5 ? hex(c2) : shade(c1, 1.3); g.globalAlpha = 0.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 4, y - 3 - rnd() * 5); g.stroke(); }
  } else if (kind === 'panel') {
    blot(40, 10, 40, 0.12);
    for (let y = 0; y < S; y += 128) for (let x = 0; x < S; x += 128) {
      const gr = g.createLinearGradient(x, y, x + 128, y + 128); gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0.14)');
      g.fillStyle = gr; g.fillRect(x + 3, y + 3, 122, 122);
      g.strokeStyle = shade(c1, 0.45); g.lineWidth = 4; g.strokeRect(x + 1, y + 1, 126, 126);
      g.fillStyle = shade(c1, 1.5); for (const [rx, ry] of [[10, 10], [118, 10], [10, 118], [118, 118]]) { g.beginPath(); g.arc(x + rx, y + ry, 3, 0, 7); g.fill(); }
    }
    g.fillStyle = hex(c2); g.globalAlpha = 0.85; g.fillRect(0, 60, S, 6);
  } else if (kind === 'tile') {
    for (let y = 0; y < S; y += 64) for (let x = 0; x < S; x += 64) { g.fillStyle = shade(c1, 0.85 + rnd() * 0.3); g.fillRect(x + 2, y + 2, 60, 60); }
    g.strokeStyle = hex(c2); g.lineWidth = 3; for (let i = 0; i <= S; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
  } else if (kind === 'windows' || kind === 'windowsE') {
    if (kind === 'windowsE') { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); }
    for (let y = 8; y < S; y += 32) for (let x = 6; x < S; x += 26) {
      const lit = rnd() < 0.42;
      if (kind === 'windowsE') { if (lit) { g.fillStyle = rnd() < 0.7 ? hex(c2) : '#7fd8ff'; g.fillRect(x, y, 14, 18); } }
      else { g.fillStyle = lit ? hex(c2) : shade(c1, 0.45); g.fillRect(x, y, 14, 18); }
    }
  } else if (kind === 'crystal') {
    for (let i = 0; i < 26; i++) { const x = rnd() * S, w = 20 + rnd() * 60; g.globalAlpha = 0.25; g.fillStyle = rnd() < 0.5 ? hex(c2) : shade(c1, 1.5); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w - 90, S); g.lineTo(x - 90, S); g.fill(); g.beginPath(); g.moveTo(x + S, 0); g.lineTo(x + w + S, 0); g.lineTo(x + w - 90 + S, S); g.lineTo(x - 90 + S, S); g.fill(); }
    g.globalAlpha = 0.9; g.fillStyle = '#fff'; for (let i = 0; i < 60; i++) g.fillRect(rnd() * S, rnd() * S, 1.5, 1.5);
  } else if (kind === 'lava') {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 46; i++) { let x = rnd() * S, y = rnd() * S; g.strokeStyle = rnd() < 0.5 ? hex(c1) : hex(c2); g.lineWidth = 2 + rnd() * 7; g.globalAlpha = 0.75; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (rnd() - 0.5) * 80; y += (rnd() - 0.5) * 80; g.lineTo(x, y); } g.stroke(); }
    blot(30, 10, 40, 0.2);
  } else if (kind === 'road') {
    for (let i = 0; i < 2600; i++) { g.globalAlpha = 0.25; g.fillStyle = rnd() < 0.5 ? shade(c1, 0.7) : shade(c1, 1.4); g.fillRect(rnd() * S, rnd() * S, 2, 2); }
    g.globalAlpha = 1; g.fillStyle = hex(c2); g.fillRect(124, 20, 8, 90); g.fillRect(6, 0, 7, S); g.fillRect(S - 13, 0, 7, S);
  } else if (kind === 'roadE') {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.fillStyle = '#fff'; g.fillRect(124, 20, 8, 90); g.fillRect(6, 0, 7, S); g.fillRect(S - 13, 0, 7, S);
  } else if (kind === 'climb') {
    g.fillStyle = shade(c1, 0.35); g.fillRect(0, 0, S, S);
    g.strokeStyle = hex(c1); g.lineWidth = 9; g.lineCap = 'round';
    for (let x = 32; x < S; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); }
    for (let y = 32; y < S; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
    g.strokeStyle = hex(c2); g.lineWidth = 6; for (let y = 60; y < S; y += 128) for (let x = 64; x < S; x += 128) { g.beginPath(); g.moveTo(x - 16, y + 10); g.lineTo(x, y - 10); g.lineTo(x + 16, y + 10); g.stroke(); }
  } else if (kind === 'stripes') {
    g.fillStyle = hex(c2); for (let i = -S; i < S * 2; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 32, 0); g.lineTo(i + 32 - S, S); g.lineTo(i - S, S); g.fill(); }
  } else if (kind === 'chevron') {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.strokeStyle = hex(c1); g.lineWidth = 26; g.lineJoin = 'miter';
    for (let y = -20; y < S + 60; y += 85) { g.beginPath(); g.moveTo(20, y + 60); g.lineTo(128, y); g.lineTo(236, y + 60); g.stroke(); }
  } else if (kind === 'checker') {
    g.fillStyle = hex(c2); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) & 1) g.fillRect(x * 32, y * 32, 32, 32);
  } else if (kind === 'wood') {
    for (let x = 0; x < S; x += 64) { g.fillStyle = shade(c1, 0.8 + rnd() * 0.4); g.fillRect(x + 2, 0, 60, S); g.strokeStyle = hex(c2); g.globalAlpha = 0.35; for (let k = 0; k < 9; k++) { const xx = x + 6 + rnd() * 52; g.beginPath(); g.moveTo(xx, 0); g.bezierCurveTo(xx + 8, 80, xx - 8, 170, xx, S); g.stroke(); } g.globalAlpha = 1; }
  } else if (kind === 'sea') {
    g.fillStyle = hex(c1); g.fillRect(0, 0, S, S); blot(80, 10, 46, 0.3);
    g.strokeStyle = hex(c2); g.globalAlpha = 0.5; g.lineWidth = 3;
    for (let i = 0; i < 26; i++) { const x = rnd() * S, y = rnd() * S; g.beginPath(); g.arc(x, y, 8 + rnd() * 30, rnd() * 6, rnd() * 6 + 2); g.stroke(); }
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  texCache.set(key, t); return t;
}

const matCache = new Map();
export function mat(kind, c1, c2, o = {}) {
  const key = kind + c1 + c2 + JSON.stringify(o);
  if (matCache.has(key)) return matCache.get(key);
  const t = ptex(kind, c1, c2);
  const p = { map: t, bumpMap: t, bumpScale: o.bump ?? 1.2, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0.05 };
  if (kind === 'panel') { p.roughness = 0.45; p.metalness = 0.75; }
  if (kind === 'crystal') { p.roughness = 0.18; p.metalness = 0.35; p.emissive = new THREE.Color(c2); p.emissiveIntensity = 0.28; p.emissiveMap = t; }
  if (kind === 'windows') { p.emissiveMap = ptex('windowsE', c1, c2); p.emissive = new THREE.Color(0xffffff); p.emissiveIntensity = 0.95; p.roughness = 0.5; p.metalness = 0.4; p.bumpScale = 0; }
  if (kind === 'climb') { p.emissive = new THREE.Color(c1); p.emissiveMap = t; p.emissiveIntensity = 0.9; }
  if (o.emissive !== undefined) { p.emissive = new THREE.Color(o.emissive); p.emissiveIntensity = o.ei ?? 1; if (o.emap) p.emissiveMap = t; }
  const m = new THREE.MeshStandardMaterial(p);
  matCache.set(key, m); return m;
}
// plain colored material (cached)
export function cmat(color, o = {}) {
  const key = 'c' + color + JSON.stringify(o);
  if (matCache.has(key)) return matCache.get(key);
  const m = o.paint
    ? new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.12 })
    : new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0.1, emissive: o.e ?? 0x000000, emissiveIntensity: o.ei ?? 1, transparent: !!o.a, opacity: o.a ?? 1, flatShading: !!o.flat, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
  if (o.nocache) return m;
  matCache.set(key, m); return m;
}
export function glow(color, i = 2, a) { return cmat(color, { e: color, ei: i, rough: 0.4, a }); }

// Box whose UVs repeat every `s` world units, so textures never stretch.
export function boxUV(w, h, d, s = 4) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / s, uv.getY(k) * dims[f][1] / s); }
  return g;
}

// ---------- sky + lights ----------
const SKY_VS = `varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`;
const SKY_FS = `
uniform vec3 top, mid, bot, sunDir, sunCol, cloudCol; uniform float stars, time, clouds;
varying vec3 vDir;
float h3(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  float a=h3(vec3(i,1.0)), b=h3(vec3(i+vec2(1,0),1.0)), c=h3(vec3(i+vec2(0,1),1.0)), d=h3(vec3(i+vec2(1,1),1.0));
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*n2(p); p*=2.03; a*=0.5; } return v; }
void main(){
  vec3 d = normalize(vDir); float h = d.y;
  vec3 c = mix(mid, top, smoothstep(0.0, 0.65, h));
  c = mix(c, bot, smoothstep(0.02, -0.3, h));
  c = mix(c, bot, pow(1.0-abs(h), 6.0)*0.6);
  float s = max(dot(d, normalize(sunDir)), 0.0);
  c += sunCol * (pow(s, 900.0)*6.0 + pow(s, 40.0)*0.35 + pow(s, 6.0)*0.12);
  if (stars > 0.0) { vec3 g = floor(d*430.0); float r = h3(g); c += vec3(step(0.9984, r)) * stars * smoothstep(0.0,0.25,h) * (0.55+0.45*sin(time*2.0+r*90.0)); }
  if (clouds > 0.0 && h > 0.01) { vec2 uv = d.xz/(h+0.12)*1.4 + vec2(time*0.012, 0.0); float f = smoothstep(0.52, 0.85, fbm(uv)); c = mix(c, cloudCol*(0.75+0.5*s), f*clouds*smoothstep(0.01,0.18,h)); }
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function buildEnv(scene, th) {
  const C = (x) => new THREE.Color(x);
  scene.fog = new THREE.FogExp2(th.fog[0], th.fog[1]);
  const sunDir = new THREE.Vector3(...th.sun[2]).normalize();
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: C(th.sky[0]) }, mid: { value: C(th.sky[1]) }, bot: { value: C(th.sky[2]) }, sunDir: { value: sunDir }, sunCol: { value: C(th.sun[0]) },
      cloudCol: { value: C(th.cloudCol) }, stars: { value: th.stars }, time: { value: 0 }, clouds: { value: th.clouds } },
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -10;
  // image-based lighting from the sky itself, so metal and paint pick up the realm's colors
  try {
    const es = new THREE.Scene(); es.add(sky);
    const rt = gfx.pmrem.fromScene(es, 0.02, 0.1, 200);
    scene.environment = rt.texture; scene.environmentIntensity = 0.55;
  } catch (e) { /* environment lighting is optional */ }
  scene.add(sky);
  const hemi = new THREE.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2]); scene.add(hemi);
  const sun = new THREE.DirectionalLight(th.sun[0], th.sun[1]);
  sun.castShadow = gfx.q.shadow > 0;
  const sc = sun.shadow.camera; sc.left = -42; sc.right = 42; sc.top = 42; sc.bottom = -42; sc.near = 1; sc.far = 220;
  sun.shadow.mapSize.set(gfx.q.shadow || 512, gfx.q.shadow || 512); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun); scene.add(sun.target);
  return {
    sky, sun, hemi, sunDir,
    update(camera, focus, t) {
      sky.position.copy(camera.position); skyMat.uniforms.time.value = t;
      // snap the shadow frustum to texels so shadows do not shimmer while moving
      const step = 84 / (gfx.q.shadow || 512) * 4;
      const fx = Math.round(focus.x / step) * step, fz = Math.round(focus.z / step) * step;
      sun.target.position.set(fx, focus.y, fz);
      sun.position.set(fx + sunDir.x * 90, focus.y + sunDir.y * 90, fz + sunDir.z * 90);
    },
    refreshQuality() {
      sun.castShadow = gfx.q.shadow > 0;
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      sun.shadow.mapSize.set(gfx.q.shadow || 512, gfx.q.shadow || 512);
    },
  };
}

// The glowing "sea" far below a realm (lava, water, city lights, aurora).
export function buildSea(scene, th, y, size = 1400) {
  const t = ptex('sea', th.sea[0], th.sea[1]).clone(); t.needsUpdate = true; t.repeat.set(size / 40, size / 40);
  const e = ptex('lava', th.sea[1], th.trim).clone(); e.needsUpdate = true; e.repeat.set(size / 55, size / 55);
  const m = new THREE.MeshStandardMaterial({ color: th.sea[0], map: t, emissive: 0xffffff, emissiveMap: e, emissiveIntensity: th.sea[2], roughness: th.sea[3] === 'water' ? 0.15 : 0.6, metalness: th.sea[3] === 'water' ? 0.6 : 0.1 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = y; mesh.receiveShadow = false; scene.add(mesh);
  return { mesh, update(t2, cam) { e.offset.set(t2 * 0.006, t2 * 0.004); t.offset.set(-t2 * 0.004, t2 * 0.002); mesh.position.x = Math.round(cam.position.x / 55) * 55; mesh.position.z = Math.round(cam.position.z / 55) * 55; } };
}

// ---------- particles (one pooled, additive point cloud per scene) ----------
export class Particles {
  constructor(scene, max = 1400) {
    this.max = Math.floor(max * gfx.q.fx); this.n = 0; this.i = 0;
    const M = this.max;
    this.pos = new Float32Array(M * 3); this.col = new Float32Array(M * 3); this.size = new Float32Array(M);
    this.vel = new Float32Array(M * 3); this.life = new Float32Array(M); this.maxLife = new Float32Array(M); this.grav = new Float32Array(M); this.s0 = new Float32Array(M); this.c0 = new Float32Array(M * 3);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, fog: false,
      vertexShader: `attribute float size; varying vec3 vC; void main(){ vC = color; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = size * (300.0 / max(1.0,-mv.z)); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; void main(){ vec2 p = gl_PointCoord-0.5; float d = length(p); if (d>0.5) discard; float a = smoothstep(0.5,0.0,d); gl_FragColor = vec4(vC*a*1.6, a); }`,
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);
    this._c = new THREE.Color();
  }
  emit(x, y, z, color, n = 8, o = {}) {
    n = Math.max(1, Math.round(n * gfx.q.fx));
    const sp = o.speed ?? 4, up = o.up ?? 2, life = o.life ?? 0.6, size = o.size ?? 0.35, grav = o.grav ?? 9, spread = o.spread ?? 0.2;
    this._c.set(color);
    for (let k = 0; k < n; k++) {
      const i = this.i; this.i = (this.i + 1) % this.max;
      const a = Math.random() * 6.283, e = Math.random() * 2 - 1, r = Math.sqrt(1 - e * e), s = sp * (0.4 + Math.random() * 0.6);
      this.pos[i * 3] = x + (Math.random() - 0.5) * spread; this.pos[i * 3 + 1] = y + (Math.random() - 0.5) * spread; this.pos[i * 3 + 2] = z + (Math.random() - 0.5) * spread;
      this.vel[i * 3] = Math.cos(a) * r * s + (o.vx || 0); this.vel[i * 3 + 1] = e * s * 0.6 + up + (o.vy || 0); this.vel[i * 3 + 2] = Math.sin(a) * r * s + (o.vz || 0);
      this.life[i] = this.maxLife[i] = life * (0.6 + Math.random() * 0.6); this.grav[i] = grav; this.s0[i] = size * (0.6 + Math.random() * 0.8);
      this.c0[i * 3] = this._c.r; this.c0[i * 3 + 1] = this._c.g; this.c0[i * 3 + 2] = this._c.b;
    }
  }
  update(dt) {
    const M = this.max;
    for (let i = 0; i < M; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt; const f = Math.max(0, this.life[i] / this.maxLife[i]);
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.s0[i] * (0.3 + 0.7 * f);
      this.col[i * 3] = this.c0[i * 3] * f; this.col[i * 3 + 1] = this.c0[i * 3 + 1] * f; this.col[i * 3 + 2] = this.c0[i * 3 + 2] * f;
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true; this.geo.attributes.size.needsUpdate = true;
  }
}

export function disposeScene(scene) {
  scene.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
  if (scene.environment) scene.environment.dispose();
}
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export function angLerp(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; }

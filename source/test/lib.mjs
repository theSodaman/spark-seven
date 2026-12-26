import puppeteer from 'puppeteer-core';
export const BASE = process.env.BASE || 'http://localhost:8765/index.html';
export async function launch() {
  return puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files', '--disable-web-security', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
}
export async function open(b, query, w = 1280, h = 720, quiet) {
  const p = await b.newPage(); await p.setViewport({ width: w, height: h });
  p.errors = [];
  p.on('console', (m) => { const t = m.text(); if (/GPU stall|Automatic fallback|GroupMarkerNotSet|fonts.g|ERR_|Failed to load resource/.test(t)) return; if (m.type() === 'error' || m.type() === 'warn' || m.type() === 'warning') p.errors.push(t); if (!quiet || m.type() === 'error') console.log('[page]', t.slice(0, 300)); });
  p.on('pageerror', (e) => { p.errors.push(e.message); console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); });
  await p.goto(BASE + '?test=1&' + query, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction('window.READY === true', { timeout: 90000 });
  return p;
}

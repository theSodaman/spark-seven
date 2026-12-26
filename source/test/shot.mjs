// usage: node test/shot.mjs <url> <out.jpg> [js to eval before screenshot] [width] [height]
import puppeteer from 'puppeteer-core';
const [url, out, js, w, h] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: +(w || 1280), height: +(h || 720) });
p.on('console', (m) => { const t = m.text(); if (!/GPU stall|Automatic fallback|GroupMarkerNotSet/.test(t)) console.log('[page]', t); });
p.on('pageerror', (e) => console.log('[pageerror]', e.message));
await p.goto(url, { waitUntil: 'load' });
await p.waitForFunction('window.READY === true', { timeout: 60000 });
if (js) { const r = await p.evaluate(js); if (r !== undefined) console.log('eval:', JSON.stringify(r)); }
await p.screenshot({ path: out, type: 'jpeg', quality: 88 });
await b.close();

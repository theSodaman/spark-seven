import { launch } from './lib.mjs';
const b = await launch(); const a = await b.newPage(), c = await b.newPage();
await a.goto('http://localhost:8765/index.html?nettest=host&net=local&code=ABCD'); await new Promise((r) => setTimeout(r, 800));
await c.goto('http://localhost:8765/index.html?nettest=join&room=ABCD&net=local'); await new Promise((r) => setTimeout(r, 2500));
console.log('HOST PAGE:\n' + await a.$eval('#nt', (e) => e.textContent)); console.log('GUEST PAGE:\n' + await c.$eval('#nt', (e) => e.textContent));
await b.close();

import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errores = [];
p.on('pageerror', (e) => errores.push(String(e).slice(0, 200)));
p.on('console', (m) => { if (m.type() === 'error') errores.push('console: ' + m.text().slice(0, 160)); });
await p.goto('http://127.0.0.1:8899/demo/voz/?e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 2500));
const hay = await p.evaluate(() => typeof window.__asist);
console.log('__asist:', hay);
const casos = [
  'Aqui tienes la rutina:\n\nVOZ ; ---\n S X=1\n Q',
  'VOZ ; ---\n S X=1\n Q',
  'Claro. Te explico:\n- usa rag\n```\nVOZ ; ---\n Q',
];
for (const c of casos) {
  const r = await p.evaluate((t) => (window.__asist ? window.__asist.comentar(t) : 'SIN GANCHO'), c);
  console.log('---\n' + r);
}
if (errores.length) console.log('ERRORES: ' + errores.slice(0, 3).join(' | '));
await b.close();

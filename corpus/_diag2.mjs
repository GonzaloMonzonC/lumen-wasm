import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERROR: ' + String(e.message).slice(0, 220)));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text().slice(0, 220)); });
p.on('requestfailed', (r) => errs.push('REQ: ' + r.url().slice(0, 110)));
const u = (process.env.VOZ_URL || 'http://127.0.0.1:8899') + '/demo/voz/?e2e=1';
await p.goto(u, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 2500));
console.log('meta:', JSON.stringify(await p.evaluate(() => document.querySelector('#meta').textContent.slice(0, 90))));
const mod = await p.evaluate(async () => {
  try { const m = await import('/demo/voz/html-seguro.js'); return 'html-seguro OK: ' + Object.keys(m).join(','); }
  catch (e) { return 'IMPORT FALLA: ' + String(e.message); }
});
console.log(mod);
console.log('errores:'); for (const e of errs.slice(0, 5)) console.log('  ' + e);
await b.close();

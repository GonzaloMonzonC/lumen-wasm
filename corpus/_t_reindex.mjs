// ¿El corpus nuevo está de verdad en el RAG de la demo? Se pregunta algo que SOLO
// aparece en DEMO-DE-VOZ.md (el modo eco y la rampa) y se miran las citas.
// node _t_reindex.mjs
import puppeteer from 'puppeteer-core';
const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.goto(BASE + '/demo/voz/?e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 3500));
await p.$eval('#dicho', (el) => { el.value = '¿qué es el modo eco y por qué se pierde media palabra al hablar?'; });
await p.click('#va');
const t0 = Date.now();
let d = null;
while (Date.now() - t0 < 150000) {
  const s = await p.evaluate(() => ({
    r: (document.querySelector('#resp').textContent || '').trim(),
    citas: (document.querySelector('#citas').textContent || '').trim(),
    via: document.querySelector('#via').textContent || '',
  }));
  if (s.r.length > 40 && /llamada/.test(s.via)) { d = s; break; }
  await new Promise((r) => setTimeout(r, 900));
}
console.log('vía    :', d ? d.via.replace(/\s+/g, ' ').slice(0, 90) : '—');
console.log('citas  :', d ? d.citas.replace(/\s+/g, ' ').slice(0, 220) : '—');
console.log('respuesta:', d ? d.r.slice(0, 260) : '—');
const ok = !!d && /demo de voz/i.test(d.citas + ' ' + d.via);
console.log('\ncita el documento nuevo:', ok ? 'SÍ' : 'NO');
await b.close();
process.exit(ok ? 0 : 1);

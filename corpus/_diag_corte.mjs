// Diagnóstico: una pregunta larga de verdad y se lee qué vio el callback del modelo.
// node _diag_corte.mjs
import puppeteer from 'puppeteer-core';
const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR: ' + String(e).slice(0, 200)));
await p.goto(BASE + '/demo/voz/?e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 3500));
await p.evaluate(() => {
  const lg = document.getElementById('largo');
  if (lg) { lg.value = 'extensa'; lg.dispatchEvent(new Event('change')); }
});
await p.$eval('#dicho', (el) => { el.value = '¿qué piezas tiene el diseño de reconvergencia y para qué sirve cada una?'; });
await p.click('#va');
const t0 = Date.now();
let d = null;
while (Date.now() - t0 < 150000) {
  const s = await p.evaluate(() => ({ r: (document.querySelector('#resp').textContent || '').trim(), via: document.querySelector('#via').textContent || '', diag: window.__voz.corte.diag() }));
  if (s.r.length > 40 && /llamada/.test(s.via)) { d = s; break; }
  await new Promise((r) => setTimeout(r, 900));
}
console.log('respuesta mostrada:', d ? d.r.length + ' chars · final: …' + d.r.slice(-50) : 'ninguna');
console.log('cbDiag           :', JSON.stringify(d && d.diag));
console.log('chips            :', d ? d.via.replace(/\s+/g, ' ').slice(0, 140) : '');
const log = await p.evaluate(() => { try { const l = JSON.parse(localStorage.getItem('lw_voz_log') || '[]'); return l[l.length - 1] || null; } catch { return null; } });
if (log) console.log('log "a"          :', String(log.a).length + ' chars · final: …' + String(log.a).slice(-40));
const pintado = await p.evaluate(() => (document.querySelector('#resp').textContent || '').length);
console.log('pintado          :', pintado + ' chars');
await b.close();

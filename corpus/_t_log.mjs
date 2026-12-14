// Verifica el REGISTRO de punta a punta en producción: una pregunta real y se mira
// qué ha quedado en lw_voz_log (la demo no lo dice en pantalla; el informe sí).
// node _t_log.mjs
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));

const NL = String.fromCharCode(10);
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

await page.goto(BASE + '/demo/voz/?e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 3500));
await page.evaluate(() => { try { localStorage.removeItem('lw_voz_log'); } catch {} });

await page.evaluate(() => {
  document.querySelector('#resp').textContent = '';
  document.querySelector('#via').textContent = '';
});
await page.$eval('#dicho', (el) => { el.value = '¿qué es el digest recalculable?'; });
await page.click('#va');

const esperar = async (fn, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = await page.evaluate(fn);
    if (v) return v;
    await new Promise((r) => setTimeout(r, 800));
  }
  return null;
};
await esperar(() => (String(document.getElementById('via').textContent || '').includes('llamada') ? true : null), 90000);
await new Promise((r) => setTimeout(r, 1200));

const log = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('lw_voz_log') || '[]'); } catch { return null; } });
console.log('  registro: ' + (log ? log.length + ' turno(s)' : 'null'));
if (log && log.length) {
  const t = log[0];
  console.log('  turno 1: ' + JSON.stringify({ via: t.via, ms: t.ms, modelo: t.modelo, docs: (t.docs || []).length, voz: t.voz, loc: t.locuciones }));
  prueba('guarda la pregunta', t.u.includes('digest'));
  prueba('guarda la respuesta íntegra', String(t.a).length > 100);
  prueba('guarda la vía', !!t.via);
  prueba('guarda la latencia', Number(t.ms) > 0);
  prueba('guarda el modelo usado', !!t.modelo);
  prueba('guarda los trozos citados con %', (t.docs || []).length > 0 && t.docs.every((d) => d.slug && typeof d.pct === 'number'));
  prueba('guarda la voz y las locuciones', !!t.voz);
}
if (log && log.length) {
  // de punta a punta: el informe lee ese mismo registro
  await page.goto(BASE + '/demo/voz/informe.html?nivel=medio&e2e=1', { waitUntil: 'domcontentloaded' });
  await new Promise((r) => setTimeout(r, 900));
  const t = await page.evaluate(() => document.getElementById('cuerpo').innerText);
  console.log('  informe: ' + JSON.stringify(t.slice(0, 120).split(NL).join(' | ')));
  prueba('el informe pinta el turno real', t.includes('digest'));
  prueba('el informe enseña la vía y la latencia', /\d s/.test(t) && /rag/i.test(t));
}
prueba('sin errores de página', errores.length === 0, errores[0] || '');
console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);
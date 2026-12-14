// Banco de la SÍNTESIS del informe (I3): la rutina informe.m corre en el MVM (wasm)
// y el JS solo pinta. Comprueba también que la página NO llama al modelo al cargar.
// node _t_sintesis.mjs        (local: VOZ_URL=http://127.0.0.1:8148 — ese origen está
//                              en la lista del worker; 8899 daría 403)
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));

let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const LARGA = 'El digest recalculable es la segunda pieza del diseño de reconvergencia. Existe para detectar que dos réplicas materializaron distinto, y se publica cada minuto.';

// 1) registro de prueba desde la demo (mismo origen)
await page.goto(BASE + '/demo/voz/', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 1200));
await page.evaluate((LARGA) => {
  const log = [
    { i: 1, t: '2026-12-14T10:00:00.000Z', u: '¿qué es el digest recalculable?', a: LARGA,
      via: 'rag + modelo', tono: 'neutral', modelo: 'frontera', ms: 8067, msLLM: 1003,
      llamadas: 1, error: '', html: false, voz: 'navegador', locuciones: 7,
      docs: [{ slug: 'adr/adr-006', titulo: 'ADR-006 — El faro', pct: 100 }] },
    { i: 2, t: '2026-12-14T10:01:00.000Z', u: '¿cuál es la capital de Francia?', a: 'París.',
      via: 'sin documentación · a mi criterio', tono: 'neutral', modelo: 'free', ms: 6900, msLLM: 2100,
      llamadas: 1, error: '', html: false, voz: 'ecos', locuciones: 3, docs: [] },
    { i: 3, t: '2026-12-14T10:02:00.000Z', u: 'compárame PDB y SQL en una tabla', a: 'Aquí va.',
      via: 'rag + modelo', tono: 'neutral', modelo: 'free', ms: 9100, msLLM: 3400,
      llamadas: 2, error: '', html: true, voz: 'silencio', locuciones: 0, docs: [{ slug: 'adr/adr-006', titulo: 'ADR-006 — El faro', pct: 100 }] },
  ];
  localStorage.setItem('lw_voz_log', JSON.stringify(log));
}, LARGA);

// 2) cargar el informe: CERO llamadas a modelos hasta que se pulsa
let llamadasModelo = 0;
page.on('request', (r) => { if (r.method() !== 'OPTIONS' && /chat\/completions/.test(r.url())) llamadasModelo++; });
await page.goto(BASE + '/demo/voz/informe.html?e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 800));
prueba('al cargar NO llama al modelo', llamadasModelo === 0, 'llamadas=' + llamadasModelo);
const boton = await page.evaluate(() => ({ hay: !!document.getElementById('sintetizar'), dis: document.getElementById('sintetizar')?.disabled }));
prueba('hay botón y está habilitado con registro', boton.hay && boton.dis === false);

// 3) los datos que se le pasan a la rutina son los del registro (no inventa la página)
const datos = await page.evaluate(() => window.__informe.datosParaSintesis(window.__informe.leerLog()));
prueba('datos: dice 3 turnos', /turnos: 3/.test(datos), datos.slice(0, 80));
prueba('datos: 2 de 3 con documentación y 1 sin ella', /con documentacion: 2 de 3/.test(datos) && /1 turno\(s\) sin documentacion/.test(datos), datos);
prueba('datos: incluye el documento citado', /ADR-006/.test(datos));

// 4) pulsar: corre la rutina en wasm y llama al modelo una vez
await page.evaluate(() => document.getElementById('sintetizar').click());
let texto = '';
for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  texto = await page.evaluate(() => (document.getElementById('sintesisTxt').textContent || '').trim());
  if (texto.length > 40) break;
}
const nota = await page.evaluate(() => document.getElementById('sintesisNota').textContent || '');
console.log('  síntesis: ' + JSON.stringify(texto.slice(0, 260)));
console.log('  nota    : ' + JSON.stringify(nota.slice(0, 120)));
prueba('la síntesis tiene texto del modelo', texto.length > 80, 'largo=' + texto.length);
prueba('llamó al modelo exactamente una vez', llamadasModelo === 1, 'llamadas=' + llamadasModelo);
prueba('la nota dice que es del modelo', /Redactada por el modelo/i.test(nota), nota.slice(0, 80));
prueba('la síntesis habla de los turnos', /tres|3/.test(texto));
prueba('la síntesis menciona el documento citado', /ADR-006|faro/i.test(texto), texto.slice(0, 120));
prueba('sin errores de página', errores.length === 0, errores.join(' | '));

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);

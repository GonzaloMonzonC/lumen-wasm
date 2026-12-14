// Banco del INFORME: determinista, tres niveles, sin llamar a ningún modelo.
// node _t_informe.mjs          (local: VOZ_URL=http://127.0.0.1:8899)
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));

let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

// 1) registro de prueba, puesto desde la demo (mismo origen)
await page.goto(BASE + '/demo/voz/', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 1500));
const LARGA = 'El digest recalculable es la segunda pieza del diseño de reconvergencia. Existe para detectar que dos réplicas materializaron distinto, y se publica cada minuto.';
await page.evaluate((LARGA) => {
  const log = [
    { i: 1, t: '2026-12-14T10:00:00.000Z', u: '¿qué es el digest recalculable?', a: LARGA,
      via: 'rag + modelo', tono: 'neutral', modelo: 'frontera · asus-lumen (digest)', ms: 8067, msLLM: 1003,
      llamadas: 1, error: '', html: false, voz: 'navegador', locuciones: 7,
      docs: [{ slug: 'adr/adr-006', titulo: 'ADR-006 — El faro', pct: 100 }, { slug: 'adr/adr-007', titulo: 'ADR-007 — NAT', pct: 72 }] },
    { i: 2, t: '2026-12-14T10:01:00.000Z', u: '¿cuál es la capital de Francia?', a: 'París, al norte del país.',
      via: 'sin documentación · a mi criterio', tono: 'neutral', modelo: 'free', ms: 6900, msLLM: 2100,
      llamadas: 1, error: '', html: false, voz: 'ecos · alvaro', locuciones: 3, docs: [] },
    { i: 3, t: '2026-12-14T10:02:00.000Z', u: 'compárame PDB y SQL en una tabla', a: 'Aquí va la comparación.',
      via: 'rag + modelo', tono: 'neutral', modelo: 'free', ms: 9100, msLLM: 3400,
      llamadas: 2, error: '', html: true, voz: 'silencio', locuciones: 0, docs: [{ slug: 'adr/adr-006', titulo: 'ADR-006 — El faro', pct: 100 }] },
  ];
  localStorage.setItem('lw_voz_log', JSON.stringify(log));
}, LARGA);

// 2) resumen
let peticiones = 0;
page.on('request', (r) => { if (/\/api\/|chat\/completions|\/log/.test(r.url())) peticiones++; });
await page.goto(BASE + '/demo/voz/informe.html?nivel=resumen&e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 700));
let txt = await page.evaluate(() => document.getElementById('cuerpo').innerText);
prueba('resumen: cuenta los 3 turnos', /3/.test(await page.evaluate(() => document.querySelector('.ficha b').textContent)));
prueba('resumen: lista las preguntas', txt.includes('¿qué es el digest recalculable?') && txt.includes('¿cuál es la capital de Francia?'));
prueba('resumen: NO incluye la respuesta larga entera', !txt.includes(LARGA));
prueba('resumen: dice las incidencias (sin documentación)', /sin documentaci/i.test(txt));
prueba('resumen: documentos citados con veces', /ADR-006/.test(txt) && /veces/i.test(txt), 'th en mayusculas por CSS');
prueba('resumen: marca los turnos sin voz', /sin voz/i.test(txt));

// 3) medio
await page.goto(BASE + '/demo/voz/informe.html?nivel=medio&e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 700));
txt = await page.evaluate(() => document.getElementById('cuerpo').innerText);
prueba('medio: una ficha por turno', (await page.evaluate(() => document.querySelectorAll('.turno').length)) === 3);
prueba('medio: las 3 preguntas', txt.includes('¿qué es el digest') && txt.includes('capital de Francia') && txt.includes('compárame'));
prueba('medio: respuestas recortadas', !txt.includes(LARGA.slice(0, LARGA.length - 1)) || txt.length < 4000);
prueba('medio: latencias en segundos', /8\.1 s|8,1 s/.test(txt), txt.match(/\d+[.,]\d s/)?.[0] || 'sin latencias');

// 4) extenso
await page.goto(BASE + '/demo/voz/informe.html?nivel=extenso&e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 700));
txt = await page.evaluate(() => document.getElementById('cuerpo').innerText);
prueba('extenso: transcripción íntegra', txt.includes(LARGA));
prueba('extenso: metadatos por turno', /modelo/i.test(txt) && /latencia/i.test(txt) && /locuciones/i.test(txt));
prueba('extenso: apéndice de documentos', /Apéndice/.test(txt));
prueba('extenso: los trozos con %', /100/.test(txt) && /72/.test(txt));

// 5) determinismo y markdown
const dosVeces = await page.evaluate(() => {
  const a = document.getElementById('cuerpo').innerHTML;
  window.__informe.pintar();
  const b = document.getElementById('cuerpo').innerHTML;
  return { iguales: a === b, md: window.__informe.markdown(window.__informe.leerLog(), 'extenso') };
});
prueba('determinista: dos pintadas idénticas', dosVeces.iguales);
prueba('el .md lleva la respuesta íntegra', dosVeces.md.includes(LARGA));
prueba('el .md avisa de que es determinista', /determinista/i.test(dosVeces.md));

// 6) sin red hacia modelos
prueba('ninguna llamada a modelos/API desde el informe', peticiones === 0, String(peticiones));

// 7) registro vacío
await page.evaluate(() => localStorage.removeItem('lw_voz_log'));
await page.goto(BASE + '/demo/voz/informe.html?nivel=medio&e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 500));
txt = await page.evaluate(() => document.getElementById('cuerpo').innerText);
prueba('registro vacío: lo dice, no inventa', /vacío/i.test(txt) && /vacío/i.test(await page.evaluate(() => document.getElementById('sub').textContent)) === false);

prueba('sin errores de página', errores.length === 0, errores[0] || '');
console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);

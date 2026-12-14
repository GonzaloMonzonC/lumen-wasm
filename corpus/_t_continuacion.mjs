// ¿Se corta la respuesta a media frase? Pregunta larga (extensa, tope 700 tokens) y
// se comprueba: (a) acaba en signo de cierre, (b) si hubo corte, el chip lo dice.
// node _t_continuacion.mjs
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));
await page.goto(BASE + '/demo/voz/?e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 3500));

let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

// longitud extensa (la que más se corta) y modelo automático
await page.evaluate(() => {
  const lg = document.getElementById('largo') || document.querySelector('[id*="largo"]');
  if (lg) { lg.value = 'extensa'; lg.dispatchEvent(new Event('change')); }
  document.querySelector('#resp').textContent = '';
  document.querySelector('#via').textContent = '';
});
const pregs = ['¿qué piezas tiene el diseño de reconvergencia y para qué sirve cada una?', 'resume qué es el faro de la flota y qué problema resuelve'];
for (const q of pregs) {
  await page.$eval('#dicho', (el, v) => { el.value = v; }, q);
  await page.click('#va');
  const t0 = Date.now();
  const listo = async () => {
    while (Date.now() - t0 < 150000) {
      const v = await page.evaluate(() => ({
        r: (document.querySelector('#resp').textContent || '').trim(),
        via: (document.querySelector('#via').textContent || ''),
      }));
      if (v.r.length > 40 && /llamada/.test(v.via)) return v;
      await new Promise((r) => setTimeout(r, 900));
    }
    return null;
  };
  const d = await listo();
  if (!d) { prueba('responde a «' + q.slice(0, 30) + '…»', false, 'sin respuesta'); continue; }
  await new Promise((r) => setTimeout(r, 1500));
  const chips = await page.evaluate(() => document.querySelector('#via').textContent);
  const fin = d.r.slice(-60).replace(/\s+/g, ' ');
  const acaba = /[.!?…»”")\]]\s*$/.test(d.r);
  console.log('  · «' + q.slice(0, 34) + '…» ' + d.r.length + ' chars · final: …' + fin);
  console.log('    chips: ' + chips.replace(/\s+/g, ' ').slice(0, 120));
  prueba('la respuesta acaba en signo de cierre', acaba, fin);
  prueba('no acaba a mitad de palabra rara', !/\b(y|el|la|de|que|con|sin|por)\s*$/.test(d.r), fin);
  if (/continuada/.test(chips)) console.log('    (hubo que continuar: ' + (chips.match(/continuada ×\d/) || [''])[0] + ')');
}
prueba('sin errores de página', errores.length === 0, errores[0] || '');
console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);

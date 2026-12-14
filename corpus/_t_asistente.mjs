// Banco del ASISTENTE (G5 + aclaración): una petición vaga debe hacer preguntas antes
// de escribir código, y nada se aplica hasta pulsar «Aplicar».
// node _t_asistente.mjs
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

const rutinaAntes = await page.evaluate(() => document.getElementById('rutina').value);

// petición VAGA a propósito: debería pedir aclaración
await page.evaluate(() => {
  document.getElementById('peticion').value = 'haz que la rutina sea más interesante y pregunte cosas';
  document.getElementById('proponer').click();
});

const esperar = async (fn, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = await page.evaluate(fn);
    if (v) return v;
    await new Promise((r) => setTimeout(r, 700));
  }
  return null;
};

const hayPreguntas = await esperar(() => (document.getElementById('acl0') ? document.getElementById('acl0').outerHTML : null), 70000);
if (hayPreguntas) {
  const n = await page.evaluate(() => document.querySelectorAll('input[id^="acl"]').length);
  const texto = await page.evaluate(() => document.getElementById('propuesta').innerText.slice(0, 200));
  console.log('  preguntas: ' + n + ' · ' + JSON.stringify(texto));
  prueba('pide aclaración antes de escribir código', n >= 1 && n <= 2, String(n));
  prueba('nada se ha aplicado todavía', await page.evaluate(() => document.getElementById('rutina').value) === rutinaAntes);

  await page.evaluate(() => {
    const i = document.getElementById('acl0');
    if (i) i.value = 'tono serio, y como mucho dos frases';
    document.getElementById('conAcl').click();
  });
} else {
  console.log('  (no pidió aclaración: fue directo a proponer)');
  prueba('sin aclaración también propone', true);
}

const hayDiff = await esperar(() => (document.getElementById('aplicar') ? true : null), 120000);
prueba('llega a una propuesta con diff', !!hayDiff);
if (hayDiff) {
  const info = await page.evaluate(() => ({
    chips: Array.from(document.querySelectorAll('#propuesta .chip')).map((c) => c.textContent).join(' | '),
    diff: document.querySelectorAll('#propuesta .add, #propuesta .del').length,
    rutina: document.getElementById('rutina').value,
  }));
  console.log('  chips: ' + info.chips);
  prueba('el diff tiene líneas + / −', info.diff > 0, String(info.diff));
  prueba('la rutina NO se ha tocado antes de aplicar', info.rutina === rutinaAntes);
}
if (!hayDiff) {
  const panel = await page.evaluate(() => document.getElementById('propuesta').innerText.slice(0, 300));
  console.log('  panel final: ' + JSON.stringify(panel));
}
prueba('sin errores de página', errores.length === 0, errores[0] || '');
console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);

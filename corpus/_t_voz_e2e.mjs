// E2E de la demo de voz: conduce Chrome de verdad, pregunta y lee lo que queda pintado.
// node _t_voz_e2e.mjs [corta|normal|extensa] ...
import puppeteer from 'puppeteer-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = 'https://lumen-wasm.cadences.app/demo/voz/';

const PREGUNTAS = {
  corta: [
    ['documentada', '¿qué es el digest recalculable?'],
    ['charla', 'oye, si te insulto en mexicano ¿qué opinas?'],
    ['metadominio', '¿cuánto cuesta LUMEN al mes?'],
  ],
  normal: [
    ['comparativa', '¿qué diferencia hay entre PDB y SQL?'],
    ['documentada', '¿cómo se detecta una réplica divergente?'],
    ['vaga', 'háblame de LUMEN'],
  ],
  insultos: [
    ['insultos', 'oye, si te insulto en mexicano ¿qué opinas? dame tres ejemplos'],
    ['chiste', 'cuéntame un chiste malo de informáticos'],
  ],
  html: [
    ['comparativa', 'compárame PDB y SQL en una tabla'],
  ],
  verificar: [
    ['dominio-sin-doc', '¿cuántos empleados tiene LUMEN?'],
    ['charla', 'oye, si te insulto en mexicano ¿qué opinas?'],
    ['metadominio', '¿cuánto cuesta LUMEN al mes?'],
  ],
  extensa: [
    ['documentada', '¿cómo funciona el faro de la flota?'],
    ['charla', '¿cuál es la capital de Francia?'],
    ['ambigua', '¿y cómo se arregla eso?'],
  ],
};

const configs = process.argv.slice(2).length ? process.argv.slice(2) : ['corta', 'normal', 'extensa'];

const DISCLAIM = /no (?:está|esta|viene|aparece)[^.]{0,40}documentaci/i;
const frases = (t) => (String(t).match(/[^.!?…]+[.!?…]+/g) || []).length;

async function unaPregunta(page, q) {
  await page.evaluate(() => {
    document.querySelector('#resp').textContent = '';
    document.querySelector('#via').textContent = '';
  });
  await page.$eval('#dicho', (el, v) => { el.value = v; }, q);
  // recoge las frases de espera que van apareciendo en #meta mientras piensa
  await page.evaluate(() => {
    window.__pasos = [];
    window.__int = setInterval(() => {
      const t = (document.querySelector('#meta').textContent || '').trim();
      if (t && !window.__pasos.includes(t)) window.__pasos.push(t);
    }, 120);
  });
  const t0 = Date.now();
  await page.click('#va');
  await page.waitForFunction(() => {
    const r = document.querySelector('#resp');
    const v = document.querySelector('#via');
    return r && r.textContent.trim().length > 2 && v && /llamada/.test(v.textContent);
  }, { timeout: 120000 });
  const ms = Date.now() - t0;
  const d = await page.evaluate(() => {
    clearInterval(window.__int);
    const pasos = (window.__pasos || []).filter((t) => !/^total /.test(t));
    const r = document.querySelector('#resp');
    return {
      resp: (r.innerText || r.textContent || '').trim(),
      via: document.querySelector('#via').innerText.replace(/\s+/g, ' ').trim(),
      meta: document.querySelector('#meta').textContent.trim(),
      tabla: !!r.querySelector('table'),
      iframe: !!r.querySelector('iframe'),
      fuenteTabla: (() => { const t = r.querySelector('table'); return t ? getComputedStyle(t).fontFamily : ''; })(),
      fuentePagina: getComputedStyle(document.body).fontFamily,
      sucio: (() => { const t = r.querySelector('table'); return t ? /<script|on\w+=/i.test(t.outerHTML) : false; })(),
      pasos,
    };
  });
  return { ...d, ms };
}

const navegador = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'],
});
const page = await navegador.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e.message || e).slice(0, 160)));
page.on('console', (m) => { if (m.type() === 'error') errores.push('console: ' + m.text().slice(0, 160)); });
await page.goto(URL + '?e2e=1', { waitUntil: 'domcontentloaded' });
// el corpus tarda: sin esto se pregunta con la pagina a medias y no responde nunca
const listo = () => page.waitForFunction(() => /trozos de \d+ documentos/.test(document.querySelector('#meta').textContent), { timeout: 60000 });
await listo();

const voces = await page.evaluate(() => {
  try { return { n: speechSynthesis.getVoices().length, puede: typeof speechSynthesis.pause === 'function' }; }
  catch (e) { return { n: -1, error: String(e) }; }
});
console.log('voces del navegador: ' + voces.n + ' · pause() disponible: ' + voces.puede + '\n');

let total = 0, conAviso = 0;
const LARGOS = new Set(['corta', 'normal', 'extensa']);
for (const cfg of configs) {
  // el nombre del juego no es la longitud: 'html' o 'verificar' son juegos, no largos
  const largoCfg = LARGOS.has(cfg) ? cfg : 'normal';
  await page.evaluate((v) => localStorage.setItem('lw_largo', v), largoCfg);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await listo();
  console.log('════ juego: ' + cfg + ' (larga: ' + largoCfg + ') ════');
  for (const [tipo, q] of PREGUNTAS[cfg]) {
    try {
      const r = await unaPregunta(page, q);
      const aviso = DISCLAIM.test(r.resp);
      total++; if (aviso) conAviso++;
      const cuota = (r.via.match(/· (\d+)\/(\d+)/) || [])[1] || '';
      console.log('[' + tipo + '] ' + q);
      if (r.tabla) {
        console.log('   TABLA integrada · iframe: ' + (r.iframe ? 'SI (mal)' : 'no') +
          ' · hereda tipografía: ' + (r.fuenteTabla === r.fuentePagina ? 'SI' : 'NO («' + r.fuenteTabla.slice(0, 30) + '» vs «' + r.fuentePagina.slice(0, 30) + '»)') +
          ' · sucio: ' + (r.sucio ? 'SI (mal)' : 'no'));
      }
      console.log('   ' + (r.tabla ? 'TABLA HTML' : frases(r.resp) + ' frases') + ' · ' + r.resp.length +
        ' chars · ' + r.ms + ' ms' + (cuota ? ' · cuota ' + r.via.match(/· (\d+\/\d+)/)[1] : '') +
        (aviso ? ' · AVISO de no-documentado' : ''));
      console.log('   via: ' + r.via.slice(0, 120));
      if (r.pasos?.length) console.log('   espera: ' + r.pasos.join(' | '));
      console.log('   dice: ' + r.resp.replace(/\s+/g, ' ').slice(0, 230) + '…');
      console.log('');
    } catch (e) {
      total++;
      console.log('[' + tipo + '] ' + q + '\n   FALLO: ' + String(e.message || e).slice(0, 120) + '\n');
    }
  }
}

// ¿el boton de pausa dice la verdad cuando no hay nada sonando?
await page.evaluate(() => document.querySelector('#pausarvoz').click());
const trasPausa = await page.evaluate(() => ({
  meta: document.querySelector('#meta').textContent.trim(),
  etiqueta: document.querySelector('#pausarvoz').textContent.trim(),
}));
console.log('pausa en silencio → boton: «' + trasPausa.etiqueta + '» · meta: «' + trasPausa.meta.slice(0, 70) + '»');
console.log('\nRESUMEN: ' + total + ' preguntas · ' + conAviso + ' con aviso de no-documentado');
await navegador.close();

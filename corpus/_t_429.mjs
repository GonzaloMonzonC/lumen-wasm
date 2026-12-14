// Banco del 429: el endpoint de voz limita por IP. Antes, un 429 a mitad de respuesta
// tiraba a la voz del navegador (la que corta palabras). Ahora: cola + reintento + tope.
// Se falsea fetch SOLO para la URL del TTS, así no se gasta cuota ni se depende de red.
// node _t_429.mjs        (local: VOZ_URL=http://127.0.0.1:8899)
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 160)));
await page.goto(BASE + '/demo/voz/?e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 3000));

let ok = 0, mal = 0;
const prueba = (nombre, cond, extra) => {
  if (cond) { ok++; console.log('  ok   ' + nombre); }
  else { mal++; console.log('  MAL  ' + nombre + (extra ? ' · ' + extra : '')); }
};

// el endpoint siempre responde 429
const res = await page.evaluate(async () => {
  window.__llamadas = 0;
  const fetchReal = window.fetch;
  window.fetch = (url, opciones) => {
    if (String(url).includes('/api/ecos/voz')) {
      window.__llamadas++;
      return Promise.resolve(new Response('limite', { status: 429 }));
    }
    return fetchReal(url, opciones);
  };
  // modo mp3
  const sel = document.getElementById('motorvoz');
  sel.value = 'ecos';
  sel.dispatchEvent(new Event('change'));
  window.__voz.hablar('Primera frase de la prueba. Segunda frase de la prueba.', 'neutral');
  await new Promise((r) => setTimeout(r, 14000));      // 3 intentos (0 s, 3 s, 6 s) + margen
  return { llamadas: window.__llamadas, estado: window.__voz.estado() };
});

console.log('  llamadas al TTS: ' + res.llamadas + ' · estado: ' + JSON.stringify(res.estado));
prueba('reintenta en vez de rendirse (2+ llamadas)', res.llamadas >= 2, String(res.llamadas));
prueba('el tope de reintentos frena (no más de 4)', res.llamadas <= 4, String(res.llamadas));
prueba('un 429 NO desactiva el mp3 para siempre', res.estado.ttsReal !== false, String(res.estado.ttsReal));
prueba('el motivo queda registrado', /429|limite/.test(String(res.estado.motivoTTS)), String(res.estado.motivoTTS));
prueba('sin errores de página', errores.length === 0, errores[0] || '');

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);

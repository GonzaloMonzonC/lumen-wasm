// Banco del /demo/voz/live: streaming SSE de punta a punta (nodo + worker + core)
// y voz que empieza ANTES de que la respuesta esté completa.
// node _t_live.mjs        (local: VOZ_URL=http://127.0.0.1:8148)
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e.message || e).slice(0, 200)));

let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

// speechSynthesis de mentira: apunta CUÁNDO se manda cada frase (para medir «en vivo»)
await page.evaluateOnNewDocument(() => {
  window.__dichos = [];
  const fake = {
    paused: false, speaking: false, onvoiceschanged: null,
    getVoices: () => [],   // sin voces: u.voice no se asigna (un objeto plano lanza en SpeechSynthesisUtterance)
    speak: (u) => {
      window.__dichos.push({ t: Math.round(performance.now()), texto: String(u.text || '').slice(0, 80) });
      try { if (u.onstart) u.onstart(); } catch { /* nada */ }
      setTimeout(() => { try { if (u.onend) u.onend(); } catch { /* nada */ } }, 40);
    },
    cancel: () => {}, pause: () => {}, resume: () => {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
});

await page.goto(BASE + '/demo/voz/live/?e2e=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => /trozos de \d+ documentos/.test(document.getElementById('meta').textContent), { timeout: 60000 });
prueba('la página /live carga con el corpus', true);

await page.evaluate(() => {
  document.getElementById('dicho').value = '¿qué es el digest recalculable?';
  document.getElementById('va').click();
});

/* muestreo: longitud de #resp, si terminó (clase .lleno), frases mandadas a la voz */
const muestras = [];
let fin = false;
for (let i = 0; i < 500; i++) {               // hasta 30 s
  await new Promise((r) => setTimeout(r, 60));
  const e = await page.evaluate(() => ({
    t: Math.round(performance.now()),
    len: (document.getElementById('resp').textContent || '').length,
    lleno: document.getElementById('resp').classList.contains('lleno'),
    dichos: window.__dichos.length,
    trozos: window.__dichos.map((d) => d.texto),
  }));
  muestras.push(e);
  if (e.lleno) { fin = true; break; }
}
const ultima = muestras[muestras.length - 1] || { len: 0, dichos: 0, t: 0 };
const texto = await page.evaluate(() => document.getElementById('resp').textContent || '');
const via = await page.evaluate(() => document.getElementById('via').innerText || '');
console.log('  FIN: ' + JSON.stringify({ fin, len: texto.length, via: via.slice(0, 90) }));
console.log('  VOZ: ' + JSON.stringify(ultima.trozos.slice(0, 4)));

/* crecimiento: ¿llegó a trozos o de golpe? */
const longitudes = [];
for (const m of muestras) {
  if (!longitudes.length || m.len !== longitudes[longitudes.length - 1]) longitudes.push(m.len);
}
prueba('la respuesta termina', fin);
prueba('el texto llega en VARIOS pasos (streaming, no de golpe)', longitudes.length >= 3, 'pasos=' + longitudes.length + ' ' + JSON.stringify(longitudes.slice(0, 8)));
prueba('la respuesta es la esperada', /digest/i.test(texto), texto.slice(0, 80));
// OJO: el texto pasa por limpiarTodo (quita citas [slug#n] y etiquetas), así que la
// longitud puede BAJAR en algún delta; y el texto final es la salida de la rutina, que
// puede diferir del stream limpiado en decenas de chars. Lo que se exige: el final está
// completo (>=80 % del máximo visto) y no se queda en un fragmento.
const maxVisto = Math.max(...longitudes);
const largoFinal = longitudes[longitudes.length - 1];
prueba('el texto final está completo (>=80 % del máximo visto)', largoFinal >= Math.max(300, Math.round(maxVisto * 0.8)),
  JSON.stringify({ final: largoFinal, maxVisto }));

/* la voz: ¿empezó antes de que el texto estuviera completo? */
const primeroConTexto = muestras.find((m) => m.len > 0);
const primeroConVoz = muestras.find((m) => m.dichos > 0);
const antesDeTerminar = muestras.some((m) => m.dichos > 0 && !m.lleno);
prueba('la voz se activó durante la respuesta', Boolean(primeroConVoz));
prueba('la voz empezó ANTES de terminar (en vivo)', antesDeTerminar && primeroConVoz && primeroConTexto
  && primeroConVoz.t < ultima.t - 300,
  JSON.stringify({ voz: primeroConVoz && primeroConVoz.t, fin: ultima.t }));
prueba('se mandaron varias frases a la voz', ultima.dichos >= 2, 'frases=' + ultima.dichos);
prueba('sin errores de página', errores.length === 0, errores.slice(0, 2).join(' | '));

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);

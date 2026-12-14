// Experimento: ¿el motor de voz se come palabras en las fronteras?
//
// MEDIDO el 14-dic: en Chrome headless TODOS los modos dan 21/21 palabras y la misma
// duración (0/40/120 ms de separación no cambian nada). O sea que este instrumento NO
// reproduce el defecto que Gonzalo oía (media palabra perdida en cada frontera): ese
// fallo es de AUDIO/RENDER en su máquina, no de la línea de tiempo de síntesis.
// Sirve para lo otro: comprobar que no se pierde texto por el camino (boundary por
// palabra) y que las pausas existen. Para la dicción, el juez es el oído.
// Cuenta los eventos `boundary` (una por palabra) y mide la duración en dos modos:
//   A) todo en UNA locución
//   B) una locución por frase, encoladas de golpe (lo que hace la demo)
//   C) una locución por frase, con 0 ms / 40 ms / 120 ms de separación
// node _t_fronteras.mjs
import puppeteer from 'puppeteer-core';

const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await nav.newPage();
await page.goto('https://lumen-wasm.cadences.app/demo/voz/?e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 2500));   // voces cargadas + calentamiento

const FRASES = ['Primero va esta frase.', 'Segunda frase con coma, y algo más.', 'Tercera, otra vez con coma.', 'Y la cuarta para cerrar.'];

const res = await page.evaluate(async (FRASES) => {
  const ss = window.speechSynthesis;
  const voz = (ss.getVoices() || []).find((v) => /Helena/.test(v.name)) || ss.getVoices()[0];
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

  // Habla una locución y devuelve {palabras, ms}
  const una = (texto) => new Promise((res) => {
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = 'es-ES'; u.rate = 1; u.pitch = 1; u.volume = 1;
    if (voz) u.voice = voz;
    let palabras = 0, t0 = 0;
    u.onstart = () => { t0 = performance.now(); };
    u.onboundary = (e) => { if (e.name === 'word' || e.name === undefined) palabras++; };
    u.onend = () => res({ palabras, ms: Math.round(performance.now() - t0), esperadas: texto.trim().split(/\s+/).length });
    u.onerror = () => res({ palabras, ms: 0, esperadas: 0, error: true });
    ss.speak(u);
  });

  const salida = {};
  // A) todo en una
  ss.cancel(); await dormir(120);
  salida.unaSola = await una(FRASES.join(' '));

  // B) una por frase, encoladas de golpe
  ss.cancel(); await dormir(120);
  salida.encoladas = await Promise.all(FRASES.map((f) => una(f)));

  // C) una por frase, esperando a que acabe (con separación)
  for (const gap of [0, 40, 120]) {
    ss.cancel(); await dormir(150);
    const r = [];
    for (const f of FRASES) {
      const x = await una(f);
      r.push(x);
      if (gap) await dormir(gap);
    }
    salida['secuencial_' + gap] = r;
  }
  return salida;
}, FRASES);

const suma = (arr) => arr.reduce((s, x) => s + x.palabras, 0);
const esperadas = (arr) => arr.reduce((s, x) => s + x.esperadas, 0);
const ms = (arr) => arr.reduce((s, x) => s + x.ms, 0);

console.log('A) TODO EN UNA LOCUCIÓN');
console.log('   palabras: ' + res.unaSola.palabras + '/' + res.unaSola.esperadas + ' · ' + res.unaSola.ms + ' ms');
console.log('B) UNA POR FRASE, ENCOLADAS DE GOLPE (lo que hace la demo)');
console.log('   palabras: ' + suma(res.encoladas) + '/' + esperadas(res.encoladas) + ' · ' + ms(res.encoladas) + ' ms');

const palabra = res.unaSola.palabras ? res.unaSola.ms / res.unaSola.palabras : 0;
console.log('\n   (referencia: ' + Math.round(palabra) + ' ms por palabra en A)');
for (const k of ['secuencial_0', 'secuencial_40', 'secuencial_120']) {
  const arr = res[k];
  const p = suma(arr), e = esperadas(arr), t = ms(arr);
  const porPalabra = p ? t / p : 0;
  const ETIQUETA = { secuencial_0: 'C) UNA POR FRASE, SIN separación', secuencial_40: 'C) UNA POR FRASE, 40 ms entre', secuencial_120: 'C) UNA POR FRASE, 120 ms entre' };
  console.log((ETIQUETA[k] || k) +
    ': ' + p + '/' + e + ' palabras · ' + t + ' ms · ' + Math.round(porPalabra) + ' ms/palabra' +
    (porPalabra && palabra ? ' · ' + Math.round(100 * porPalabra / palabra) + '% de A' : ''));
  console.log('   por frase: ' + arr.map((x) => x.palabras + '/' + x.esperadas + '@' + x.ms + 'ms').join(' · '));
}

await nav.close();

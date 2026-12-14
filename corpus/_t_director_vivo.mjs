// Banco del DIRECTOR en el navegador: sustituye speechSynthesis por uno falso que
// apunta CUÁNDO se encola cada frase, y comprueba que las pausas caen donde deben.
// Aísla la prueba con palabras marcador: la página también habla (calentamiento,
// prueba de audio) y eso no puede colarse en las medidas.
// node _t_director_vivo.mjs      (VOZ_URL=http://127.0.0.1:8899 para local)
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
let ok = 0, mal = 0;
const prueba = (n, cond, extra = '') => { if (cond) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 160)));
await page.goto(BASE + '/demo/voz/?e2e=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => /trozos de \d+ documentos/.test(document.querySelector('#meta').textContent), { timeout: 60000 });
await new Promise((r) => setTimeout(r, 1800));   // que la página termine sus ruidos de arranque

await page.evaluate(() => {
  window.__log = [];
  const ss = window.speechSynthesis;
  ss.speak = (u) => {
    window.__log.push({ t: performance.now(), texto: u.text, rate: Number(u.rate.toFixed(3)),
      pitch: Number(u.pitch.toFixed(3)), voz: u.voice ? u.voice.name : '' });
    setTimeout(() => { try { u.onend && u.onend(); } catch {} }, 40);
  };
  ss.cancel = () => {};
  Object.defineProperty(ss, 'speaking', { get: () => true, configurable: true });
  Object.defineProperty(ss, 'paused', { get: () => false, configurable: true });
  Object.defineProperty(ss, 'pause', { value: () => {}, configurable: true });
  Object.defineProperty(ss, 'resume', { value: () => {}, configurable: true });
});

const habla = async (texto, espera = 2200) => {
  await page.evaluate((t) => { window.__log = []; window.__voz.hablar(t, 'neutral'); }, texto);
  await new Promise((r) => setTimeout(r, espera));
  return await page.evaluate(() => window.__log);
};

// ── dos bloques de párrafo ────────────────────────────────────────────────
const log = await habla('ALFA uno. ALFA dos.\n\nBRAVO uno. BRAVO dos.');
console.log('  locuciones: ' + log.length);
for (const l of log) console.log('   +' + String(Math.round(l.t - log[0].t)).padStart(5) + ' ms · rate ' + l.rate + ' · «' + l.texto.slice(0, 46) + '»');

prueba('se dicen las 4 frases de la prueba', log.length === 4, String(log.length));
prueba('la 1ª es ALFA uno', /ALFA uno/.test(log[0]?.texto || ''), log[0]?.texto);
prueba('dentro del bloque no hay espera (ALFA dos sigue)', log.length > 1 && (log[1].t - log[0].t) < 150,
  log.length > 1 ? Math.round(log[1].t - log[0].t) + ' ms' : '');
if (log.length >= 3) {
  const hueco = log[2].t - log[1].t;
  prueba('entre bloques hay pausa (~520 ms)', hueco > 380 && hueco < 950, Math.round(hueco) + ' ms');
  prueba('la pausa no es desmesurada', hueco < 1300, Math.round(hueco) + ' ms');
}
prueba('la 1ª frase del bloque entra más lenta', log.length > 2 && log[0].rate < log[1].rate,
  log.map((l) => l.rate).join(','));
prueba('el 2º bloque empieza otra vez más lento', log.length > 3 && log[2].rate < log[3].rate,
  log.map((l) => l.rate).join(','));

// ── lista: pausa más corta y ritmo más rápido ─────────────────────────────
const lista = await habla('CHARLIE texto normal del párrafo.\n\n- DELTA uno\n- ECHO dos', 2600);
console.log('  lista: ' + lista.map((l) => '«' + l.texto.slice(0, 18) + '»@' + l.rate).join(' '));
if (lista.length >= 3) {
  const h = lista[2].t - lista[1].t;
  prueba('entre puntos de lista la pausa es más corta que entre párrafos', h > 120 && h < 500, Math.round(h) + ' ms');
  prueba('los puntos de lista van algo más rápidos', lista[2].rate > lista[0].rate,
    lista.map((l) => l.rate).join(','));
}

// ── citas « »: otra voz (o, si solo hay una, más graves) ──────────────────
const cita = await habla('El faro es «un nodo público donde los demás se registran». Y eso permite saltar el NAT.', 2600);
console.log('  cita: ' + cita.map((l) => '«' + l.texto.slice(0, 16) + '» voz=' + (l.voz || '-') + ' pitch=' + l.pitch).join(' | '));
const iCita = cita.findIndex((l) => /nodo público/.test(l.texto));
prueba('la cita se dice', iCita > 0, String(iCita));
if (iCita > 0) {
  const antes = cita[0];
  const enCita = cita[iCita];
  const otraVoz = enCita.voz && antes.voz && enCita.voz !== antes.voz;
  const masGrave = enCita.pitch < antes.pitch - 0.02;
  prueba('la cita va con otra voz o más grave', !!(otraVoz || masGrave),
    'voz ' + antes.voz + ' -> ' + enCita.voz + ' · pitch ' + antes.pitch + ' -> ' + enCita.pitch);
  prueba('las comillas no se dicen', !/[«»]/.test(cita.map((l) => l.texto).join(' ')));
}

// ── texto para el OÍDO ────────────────────────────────────────────────────
const oido = await habla('Está en lumen-nodo/src/digest.rs y usa M-Light. Ver https://x.y/z', 900);
const dicho = oido.map((l) => l.texto).join(' ');
prueba('no se dice ninguna ruta de fichero', !/digest\.rs|lumen-nodo/.test(dicho), dicho.slice(0, 90));
prueba('no se dice ninguna URL', !/https?:/.test(dicho), dicho.slice(0, 90));
prueba('M-Light se dice «M Light»', /M Light/.test(dicho), dicho.slice(0, 90));

if (errs.length) console.log('  errores: ' + errs.slice(0, 2).join(' | '));
console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);

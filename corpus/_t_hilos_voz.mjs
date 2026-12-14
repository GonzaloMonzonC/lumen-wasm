// Batería larga de la demo de voz: HILOS de conversación (con memoria entre turnos).
// node _t_hilos_voz.mjs [h1 h2 h3 h4]     VOZ_URL=... para apuntar a local
import puppeteer from 'puppeteer-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app/demo/voz/?e2e=1';

// cada hilo: se recarga la página (memoria a cero) y se encadenan los turnos
const HILOS = {
  tecnico: { largo: 'normal', turnos: [
    '¿qué es el digest recalculable?',
    '¿y para qué sirve en la práctica?',
    '¿cómo se detecta un fallo con eso?',
  ] },
  negocio: { largo: 'normal', turnos: [
    '¿cuánto cuesta LUMEN al mes?',
    '¿y si somos cincuenta personas en la empresa?',
    '¿qué pasa si se cae internet?',
  ] },
  charla: { largo: 'normal', turnos: [
    'oye, si te insulto en mexicano ¿qué opinas? dame dos ejemplos',
    'cuéntame un chiste malo de informáticos',
    'y otro más corto',
  ] },
  herencia: { largo: 'normal', turnos: [
    '¿qué es el digest recalculable?',
    '¿qué pasa si se cae internet?',
    '¿cuál es la capital de Francia?',
    '¿y si somos cincuenta personas?',
  ] },
  mixto: { largo: 'extensa', turnos: [
    '¿qué es M-Light?',
    'cambiemos de tema: ¿cuál es la capital de Francia?',
    'volviendo a lo de antes, ¿M-Light corre en el navegador?',
  ] },
};

const pedidos = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(HILOS);
const DISCLAIM = /no (?:está|esta|viene|aparece|consta)[^.]{0,45}documentaci/i;
const JERGA = /\[\s*[\w./-]+#\d+\s*\]|PASO:|\[datos:|TROZOS|LLM_ERROR/;
const frases = (t) => (String(t).match(/[^.!?…]+[.!?…]+/g) || []).length;
const apertura = (t) => String(t).replace(/\s+/g, ' ').trim().slice(0, 34).toLowerCase();

const nav = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e.message || e).slice(0, 140)));

const listo = () => page.waitForFunction(
  () => /trozos de \d+ documentos/.test(document.querySelector('#meta').textContent), { timeout: 60000 });

async function unTurno(q) {
  await page.evaluate(() => {
    document.querySelector('#resp').textContent = '';
    document.querySelector('#via').textContent = '';
    window.__pasos = [];
    window.__int = setInterval(() => {
      const t = (document.querySelector('#meta').textContent || '').trim();
      if (t && !window.__pasos.includes(t)) window.__pasos.push(t);
    }, 120);
  });
  await page.$eval('#dicho', (el, v) => { el.value = v; }, q);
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
    const r = document.querySelector('#resp');
    return {
      resp: (r.innerText || r.textContent || '').trim(),
      via: document.querySelector('#via').innerText.replace(/\s+/g, ' ').trim(),
      pasos: (window.__pasos || []).filter((t) => !/^total /.test(t)),
      memoria: (document.querySelector('#memchip') || {}).textContent || '',
      tabla: !!r.querySelector('iframe'),
    };
  });
  return { ...d, q, ms };
}

const todos = [];
for (const h of pedidos) {
  const hilo = HILOS[h];
  if (!hilo) { console.log('hilo desconocido: ' + h); continue; }
  await page.evaluate((v) => localStorage.setItem('lw_largo', v), hilo.largo).catch(() => {});
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.evaluate((v) => localStorage.setItem('lw_largo', v), hilo.largo);
  // memoria, notas y foco a cero: cada hilo es un hilo NUEVO (si no, el segundo
  // arrastraba los turnos del primero: se vio «memoria: 4 turnos» en su turno 1)
  await page.evaluate(() => {
    for (const k of ['lw_voz_mem', 'lw_notas', 'lw_voz_foco']) localStorage.removeItem(k);
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await listo();
  console.log('\n════ HILO ' + h + ' (larga: ' + hilo.largo + ') ════');
  for (const q of hilo.turnos) {
    try {
      const r = await unTurno(q);
      todos.push({ hilo: h, ...r });
      const flags = [];
      if (DISCLAIM.test(r.resp)) flags.push('AVISO');
      if (JERGA.test(r.resp)) flags.push('JERGA!');
      if (r.tabla) flags.push('TABLA');
      console.log('· ' + q);
      console.log('   ' + frases(r.resp) + ' frases · ' + r.resp.length + ' ch · ' + r.ms + ' ms · ' +
        (r.via.match(/^[^0-9]*/) || [''])[0].trim().slice(0, 26) + (flags.length ? ' · ' + flags.join(' ') : ''));
      console.log('   espera: ' + (r.pasos.slice(0, 3).join(' | ') || '—'));
      console.log('   dice: ' + r.resp.replace(/\s+/g, ' ').slice(0, 200));
      console.log('   memoria: ' + r.memoria.replace(/\s+/g, ' ').slice(0, 40));
    } catch (e) {
      todos.push({ hilo: h, q, fallo: String(e.message || e).slice(0, 90) });
      console.log('· ' + q + '\n   FALLO: ' + String(e.message || e).slice(0, 90));
      if (errores.length) console.log('   errores: ' + errores.slice(-2).join(' | '));
    }
  }
}

// ── resumen ──────────────────────────────────────────────────────────────
const ok = todos.filter((t) => !t.fallo);
const ms = ok.map((t) => t.ms).sort((a, b) => a - b);
const mediana = ms.length ? ms[Math.floor(ms.length / 2)] : 0;
const conAviso = ok.filter((t) => DISCLAIM.test(t.resp)).length;
const conJerga = ok.filter((t) => JERGA.test(t.resp)).length;
const aperturas = new Map();
for (const t of ok) { const a = apertura(t.resp).split(' ').slice(0, 3).join(' '); aperturas.set(a, (aperturas.get(a) || 0) + 1); }
const repetidas = [...aperturas].filter(([, n]) => n > 1);

console.log('\n═══ RESUMEN ═══');
console.log('turnos: ' + todos.length + ' · ok ' + ok.length + ' · fallos ' + (todos.length - ok.length));
console.log('latencia: mediana ' + mediana + ' ms · min ' + (ms[0] || 0) + ' · max ' + (ms[ms.length - 1] || 0));
console.log('avisos de no-documentado: ' + conAviso + '/' + ok.length);
console.log('jerga interna o citas en la respuesta: ' + conJerga + '/' + ok.length);
console.log('aperturas repetidas: ' + (repetidas.length ? repetidas.map(([a, n]) => '«' + a + '…» ×' + n).join(', ') : 'ninguna'));
console.log('por hilo: ' + [...new Set(ok.map((t) => t.hilo))].map((h) => {
  const xs = ok.filter((t) => t.hilo === h);
  return h + ' ' + Math.round(xs.reduce((s, t) => s + t.ms, 0) / xs.length) + 'ms med';
}).join(' · '));
if (errores.length) console.log('errores de página: ' + errores.slice(0, 3).join(' | '));

await nav.close();
process.exit((todos.length - ok.length) || conJerga ? 1 : 0);

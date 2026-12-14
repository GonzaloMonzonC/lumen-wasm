// Prueba A FONDO de /demo/voz/live: UI (capturas) + TTS simulado con duración por frase
// + guiones de STT (dictado: sin acentos, sin signos) + parar voz + seguimiento + doble clic.
// node _t_live_fondo.mjs      (local: VOZ_URL=http://127.0.0.1:8148)
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'http://127.0.0.1:8148';
const OUT = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/corpus/_caps';
fs.mkdirSync(OUT, { recursive: true });

let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n + (extra ? ' · ' + extra : '')); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
await page.setViewport({ width: 1280, height: 900 });
const errores = [];
page.on('pageerror', (e) => errores.push(String(e.message || e).slice(0, 200)));
let nWorker = 0;
page.on('request', (r) => {   // solo las peticiones con stream:true (un fallback va sin stream y no debe contar)
  if (r.method() === 'POST' && r.url().includes('/v1/chat/completions') && r.url().includes('workers.dev')) {
    try { if (JSON.parse(r.postData() || '{}').stream === true) nWorker++; } catch { /* nada */ }
  }
});

await page.evaluateOnNewDocument(() => {
  window.__vozLog = []; window.__vozCancel = 0;
  const fake = {
    paused: false, speaking: false, onvoiceschanged: null,
    getVoices: () => [],
    speak: (u) => {
      const txt = String(u.text || '');
      const dur = 400 + 55 * txt.length;                 // duración proporcional (simula TTS real)
      window.__vozLog.push({ t: Math.round(performance.now()), texto: txt, dur });
      setTimeout(() => { try { u.onstart && u.onstart(); } catch { /* nada */ } }, 10);
      setTimeout(() => { try { u.onend && u.onend(); } catch { /* nada */ } }, dur);
    },
    cancel: () => { window.__vozCancel++; }, pause: () => {}, resume: () => {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
});

const resp = () => page.evaluate(() => ({
  texto: document.getElementById('resp').textContent || '',
  lleno: document.getElementById('resp').classList.contains('lleno'),
  via: document.getElementById('via').innerText || '',
  estado: document.getElementById('estado').textContent || '',
  voz: window.__vozLog.slice(),
  cancel: window.__vozCancel,
}));

await page.goto(BASE + '/demo/voz/live/?e2e=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => /trozos de \d+ documentos/.test(document.getElementById('meta').textContent), { timeout: 60000 });
await page.screenshot({ path: OUT + '/01-inicio.png' });
prueba('carga y meta del corpus', true, await page.evaluate(() => document.getElementById('meta').textContent));

/* ── Q1: pregunta normal, enviada con Enter; captura a mitad de stream ────────────── */
await page.evaluate(() => { document.getElementById('dicho').value = '¿Qué es el digest recalculable?'; document.getElementById('dicho').focus(); });
await page.keyboard.press('Enter');
await page.waitForFunction(() => (document.getElementById('resp').textContent || '').length > 0, { timeout: 60000 });
await page.screenshot({ path: OUT + '/02-durante.png' });
const durante = await resp();
await page.waitForFunction(() => document.getElementById('resp').classList.contains('lleno'), { timeout: 60000 });
await page.screenshot({ path: OUT + '/03-final.png' });
const q1 = await resp();
console.log('  DURANTE: len=' + durante.texto.length + ' · voz=' + durante.voz.length + ' · via=' + JSON.stringify(durante.via.slice(0, 40)));
console.log('  FINAL:   len=' + q1.texto.length + ' · voz=' + q1.voz.length + ' · via=' + JSON.stringify(q1.via.slice(0, 60)));
console.log('  FRASES:  ' + JSON.stringify(q1.voz.map((v) => v.texto.slice(0, 42))));
prueba('Q1: texto completo', q1.texto.length > 400, 'len=' + q1.texto.length);
prueba('Q1: el chip dice rag+modelo', /rag\+modelo/.test(q1.via), q1.via.slice(0, 60));
prueba('Q1: contestó ya en la 1ª llamada (sin reintento)', /1 llamada/.test(q1.via));
const habladas = q1.voz.filter((v) => v.texto.length > 20);
const enTexto = habladas.filter((v) => q1.texto.toLowerCase().includes(v.texto.slice(0, 30).toLowerCase().replace(/\.$/, '')));
prueba('Q1: frases dichas salen del texto final', habladas.length >= 2 && enTexto.length >= Math.min(2, habladas.length - 1),
  enTexto.length + '/' + habladas.length);
prueba('Q1: la primera frase hay que oirla ANTES del fin', durante.voz.length >= 1 || q1.voz[0].t < 1,
  'voz[0] t=' + (q1.voz[0] && q1.voz[0].t));
prueba('Q1: memoria guardó el turno', await page.evaluate(() => (JSON.parse(localStorage.getItem('lw_voz_mem') || '{"turnos":[]}').turnos || []).length) >= 1);

/* ── Q2: parar la voz a mitad (click en #parar) ──────────────────────────────────── */
await page.evaluate(() => { document.getElementById('dicho').value = '¿Cómo se recalcula el digest?'; });
await page.click('#va');
await page.waitForFunction(() => window.__vozLog.length > 2, { timeout: 60000 });
await page.click('#parar');
await page.waitForFunction(() => document.getElementById('resp').classList.contains('lleno'), { timeout: 60000 });
const q2 = await resp();
prueba('Q2: #parar llama a speechSynthesis.cancel', q2.cancel >= 1, 'cancel=' + q2.cancel);
prueba('Q2: termina igual (el texto no depende de la voz)', q2.texto.length > 200, 'len=' + q2.texto.length);

/* ── Q3: seguimiento anafórico (memoria de conversación) ─────────────────────────── */
await page.evaluate(() => { document.getElementById('dicho').value = '¿Y dónde se guarda?'; });
await page.click('#va');
await page.waitForFunction(() => document.getElementById('resp').classList.contains('lleno'), { timeout: 60000 });
const q3 = await resp();
console.log('  Q3: len=' + q3.texto.length + ' · ...' + JSON.stringify(q3.texto.slice(0, 90)));
prueba('Q3: responde al seguimiento', q3.texto.length > 60);

/* ── Q4: STT simulado (dictado sin acentos ni signos) ────────────────────────────── */
await page.evaluate(() => { document.getElementById('dicho').value = 'que es el digest recalculable'; });
await page.click('#va');
await page.waitForFunction(() => document.getElementById('resp').classList.contains('lleno'), { timeout: 60000 });
const q4 = await resp();
console.log('  Q4: len=' + q4.texto.length + ' · ...' + JSON.stringify(q4.texto.slice(0, 70)));
prueba('Q4: entiende el dictado sin acentos ni «?»', q4.texto.length > 100 && /digest/i.test(q4.texto));

/* ── Q5: en vacío no hace nada ───────────────────────────────────────────────────── */
const viaAntes = (await resp()).via;
await page.evaluate(() => { document.getElementById('dicho').value = '   '; });
await page.click('#va');
await new Promise((r) => setTimeout(r, 500));
const q5 = await resp();
prueba('Q5: entrada vacía no dispara nada', q5.via === viaAntes && q5.lleno);

/* ── Q6: doble clic en #va mientras se pregunta ──────────────────────────────────── */
const antesQ6 = nWorker;
await page.evaluate(() => {
  document.getElementById('dicho').value = '¿Qué dos piezas tiene el diseño de reconvergencia?';
  const b = document.getElementById('va');
  b.click(); b.click(); b.click();
});
await page.waitForFunction(() => document.getElementById('resp').classList.contains('lleno'), { timeout: 60000 });
const q6 = await resp();
prueba('Q6: triple clic no rompe (solo UNA petición al worker)', nWorker - antesQ6 === 1, 'peticiones=' + (nWorker - antesQ6));
prueba('Q6: llegó texto', q6.texto.length > 20, 'len=' + q6.texto.length);

/* ── móvil ───────────────────────────────────────────────────────────────────────── */
await page.setViewport({ width: 390, height: 844 });
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: OUT + '/04-movil.png' });
const mov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
prueba('móvil: sin scroll horizontal', mov.sw <= mov.iw + 2, JSON.stringify(mov));

prueba('sin pageerrors en todo el guion', errores.length === 0, errores.slice(0, 2).join(' | '));
console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);

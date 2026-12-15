// Banco LOCAL de /demo/voz/live: ANTI-ECO (el micro oye al altavoz) y barge-in.
// SSE falso → sin modelo, sin cuota, sin red.  Uso:
//   (en site/) python3 -m http.server 8148 --bind 127.0.0.1
//   VOZ_URL=http://127.0.0.1:8148 node corpus/_t_live_eco.mjs
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'http://127.0.0.1:8148';
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const RESPUESTA = 'El precio lo fija la regla, no el modelo. Eso dice la documentacion de LUMEN.';

const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e.message || e).slice(0, 200)));

// voz de mentira: cada frase dura lo suficiente para poder "oír" encima
await page.evaluateOnNewDocument(() => {
  window.__vozLog = []; window.__vozCancel = 0;
  const fake = {
    paused: false, speaking: false, onvoiceschanged: null, getVoices: () => [],
    speak: (u) => {
      const txt = String(u.text || '');
      window.__vozLog.push({ t: Math.round(performance.now()), texto: txt });
      setTimeout(() => { try { u.onstart && u.onstart(); } catch { /* nada */ } }, 10);
      setTimeout(() => { try { u.onend && u.onend(); } catch { /* nada */ } }, 4000 + 40 * txt.length);
    },
    cancel: () => { window.__vozCancel++; }, pause: () => {}, resume: () => {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });

  // reconocedor de mentira: los eventos se disparan a mano desde el banco
  window.__rec = { inst: null, inicios: 0, paradas: 0 };
  window.webkitSpeechRecognition = class {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; window.__rec.inst = this; }
    start() { window.__rec.inicios++; try { this.onstart && this.onstart(); } catch { /* nada */ } }
    stop() { window.__rec.paradas++; try { this.onend && this.onend(); } catch { /* nada */ } }
  };
  window.SpeechRecognition = window.webkitSpeechRecognition;
});

let nStream = 0;
await page.setRequestInterception(true);
page.on('request', (req) => {
  const u = req.url();
  const alWorker = u.includes('/v1/chat/completions') && u.includes('workers.dev');
  if (alWorker && req.method() === 'OPTIONS') {
    return req.respond({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,x-nodo,x-lumen-session', 'Access-Control-Allow-Methods': 'POST' } });
  }
  if (alWorker && req.method() === 'POST') {
    let stream = false;
    try { stream = JSON.parse(req.postData() || '{}').stream === true; } catch { /* nada */ }
    if (stream) nStream++;
    const cuerpo = 'data: {"choices":[{"delta":{"content":"El precio lo fija la regla, no el modelo."}}]}\n\n' +
      'data: {"choices":[{"delta":{"content":" Eso dice la documentacion de LUMEN."},"finish_reason":"stop"}]}\n\n' +
      'data: [DONE]\n\n';
    return req.respond({ status: 200, headers: { 'Content-Type': 'text/event-stream', 'Access-Control-Allow-Origin': '*' }, body: cuerpo });
  }
  req.continue();
});

const dicta = (texto, esFinal) => page.evaluate((t, fin) => {
  const r = window.__rec && window.__rec.inst;
  if (!r || !r.onresult) return false;
  const res = [{ 0: { transcript: t } }];
  res[0].isFinal = fin;
  r.onresult({ resultIndex: 0, results: res });
  return true;
}, texto, esFinal);

await page.goto(BASE + '/demo/voz/live/?e2e=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => /trozos de \d+ documentos/.test(document.getElementById('meta').textContent), { timeout: 60000 });
prueba('la página /live carga con el corpus (local)', true, await page.evaluate(() => document.getElementById('meta').textContent));

await page.click('#mic');
await page.evaluate(() => { document.getElementById('dicho').value = '¿Qué es el digest recalculable?'; document.getElementById('va').click(); });

// esperar a que la voz esté sonando con texto real y lineaDicha poblada
await page.waitForFunction(() => (window.__vozLog || []).length >= 1
  && document.getElementById('resp').classList.contains('oyendo')
  && ((window.__live.nucleo.voz.estado.lineaDicha) || '').length > 10, { timeout: 60000 });
await new Promise((r) => setTimeout(r, 120));

const antes = await page.evaluate(() => ({
  voces: window.__vozLog.length, cancel: window.__vozCancel,
  eco: (window.__live.nucleo.voz.estado.lineaDicha || '').split(' ').slice(0, 12).join(' '),
  dicho: document.getElementById('dicho').value,
}));
console.log('  eco que "oye" el micro: ' + JSON.stringify(antes.eco));

/* A) el micro oye NUESTRA propia voz: NI se pinta, NI calla la voz, NI pregunta */
await dicta(antes.eco, false);
const trasParcial = await page.evaluate(() => ({
  cancel: window.__vozCancel, dicho: document.getElementById('dicho').value,
  oyendo: document.getElementById('resp').classList.contains('oyendo'),
}));
prueba('A1 eco parcial NO calla la voz (barge-in)', trasParcial.cancel === antes.cancel && trasParcial.oyendo, JSON.stringify({ antes, trasParcial }));
prueba('A2 eco parcial NO se pinta en la casilla', trasParcial.dicho === antes.dicho, JSON.stringify(trasParcial.dicho));

await dicta(antes.eco, true);
await new Promise((r) => setTimeout(r, 800));
const trasFinal = await page.evaluate(() => ({
  cancel: window.__vozCancel,
  via: document.getElementById('via').textContent || '',
}));
prueba('A3 eco FINAL no lanza otra pregunta', !/preguntando/.test(trasFinal.via), JSON.stringify(trasFinal));

/* B) barge-in de verdad: el usuario habla encima → la voz se calla y al final pregunta */
const antesB = await page.evaluate(() => ({
  cancel: window.__vozCancel, oyendo: document.getElementById('resp').classList.contains('oyendo'),
}));
await dicta('quiero parar la voz', false);
// ahora el corte es al acabar la palabra en curso (o 700 ms de red si no hay boundary)
await page.waitForFunction((c) => window.__vozCancel > c, { timeout: 5000 }, antesB.cancel).catch(() => {});
await page.waitForFunction(() => (window.__vozLog || []).some((v) => /ah|ok|vale/i.test(v.texto)), { timeout: 3000 }).catch(() => {});
const trasB = await page.evaluate(() => ({
  cancel: window.__vozCancel, oyendo: document.getElementById('resp').classList.contains('oyendo'),
  pend: ((document.querySelector('#resp .pend') || {}).textContent || '').length,
  ultima: ((window.__vozLog || []).slice(-1)[0] || {}).texto || '',
}));
// ojo: tras el corte suena el RELLENO de escucha → `oyendo` vuelve a estar activo (es el relleno)
prueba('B1 el usuario habla encima → la voz se calla (barge-in)', trasB.cancel > antesB.cancel && trasB.pend > 0, JSON.stringify({ antesB, trasB }));
prueba('B1b y se dice un relleno de escucha', /ah|ok|vale/i.test(trasB.ultima), JSON.stringify(trasB.ultima));

await dicta('¿Qué dos piezas tiene el diseño de reconvergencia?', true);
await page.waitForFunction(() => document.getElementById('resp').classList.contains('lleno'), { timeout: 60000 });
const trasBfin = await page.evaluate(() => ({ via: document.getElementById('via').innerText || '' }));
prueba('B2 el dictado del usuario pregunta y contesta', /llamada/.test(trasBfin.via), trasBfin.via.slice(0, 80));

/* C) la VENTANA del eco: justo al parar (≤2 s) sí se reconoce; pasada, NO se filtra nada
 *    — antes con 8 s una pregunta del usuario se comía como eco y no se oía.      */
const c2 = await page.evaluate(() => {
  document.getElementById('parar').click();                    // cortarVoz → hablando=false, finVoz=ahora
  const linea = window.__live.nucleo.voz.estado.lineaDicha || '';
  const eco = linea.split(' ').slice(0, 6).join(' ');
  const r = window.__live.separarEco(eco, false);
  return { eco, n: r.n, resto: r.resto };
});
prueba('C1 justo al parar (dentro de los 2 s) el eco sí se reconoce', c2.n > 0 && c2.resto === '', JSON.stringify(c2));
// esperar a que la voz pare DE VERDAD y venza la ventana de 2 s (tras «parar», el core
// puede seguir con una frase de espera; con la voz falsa cada frase dura varios segundos)
for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 250));
  const listo = await page.evaluate(() => {
    const e = window.__live.estado();
    return !document.getElementById('resp').classList.contains('oyendo')
      && e.hablando === false && performance.now() - (e.finVoz || 0) > 2300;
  });
  if (listo) break;
}
const c3 = await page.evaluate(() => {
  const r = window.__live.separarEco('el precio lo fija la regla no el modelo', false);
  return { n: r.n, resto: r.resto, oyendo: document.getElementById('resp').classList.contains('oyendo') };
});
prueba('C2 pasada la ventana de 2 s NO se filtra (tu pregunta se toma entera)', c3.n === 0 && c3.resto.length > 20, JSON.stringify(c3));

/* D) RECIEN TERMINADA LA VOZ (dentro de los 2 s): el eco contiguo de la cola se reconoce,
 *    pero una pregunta nueva NO se recorta ni se traga (regla de copia contigua).   */
await page.evaluate(() => { document.getElementById('dicho').value = '¿Qué es el digest recalculable?'; document.getElementById('va').click(); });
await page.waitForFunction(() => document.getElementById('resp').classList.contains('lleno'), { timeout: 60000 });
await page.waitForFunction(() => !document.getElementById('resp').classList.contains('oyendo'), { timeout: 60000 });
const d = await page.evaluate(() => {
  const linea = window.__live.nucleo.voz.estado.lineaDicha || '';
  const ws = linea.split(' ').filter(Boolean);
  const cola = ws.slice(Math.max(0, ws.length - 6)).join(' ');
  const rEco = window.__live.separarEco(cola, false);
  // pregunta con palabras sueltas/en orden dentro de la respuesta (el caso que la regla
  // vieja de subsecuencia se tragaba o recortaba)
  const rQ = window.__live.separarEco('el modelo dice la documentacion', false);
  return { cola, rEco: { n: rEco.n, resto: rEco.resto }, rQ: { n: rQ.n, resto: rQ.resto } };
});
prueba('D1 recien callado, el eco contiguo de la cola se reconoce', d.rEco.n > 0 && d.rEco.resto === '', JSON.stringify(d.rEco));
prueba('D2 recien callado, una pregunta con palabras de la respuesta NO se traga/recorta', d.rQ.n === 0 && d.rQ.resto === 'el modelo dice la documentacion', JSON.stringify(d.rQ));

prueba('sin pageerrors', errores.length === 0, errores.join('|'));
console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);

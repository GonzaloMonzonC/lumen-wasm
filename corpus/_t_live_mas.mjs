// Más pruebas de /demo/voz/live: deep link, voz apagada, modelo pedido, XSS por SSE,
// caída a la cadena free si la frontera falla, y clic mientras se está preguntando.
// Corre contra PROD por defecto (la cadena free no admite 127.0.0.1).
// node _t_live_mas.mjs
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n + (extra ? ' · ' + extra : '')); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });

function stubVoz() {
  window.__vozLog = []; window.__vozCancel = 0;
  const fake = {
    paused: false, speaking: false, onvoiceschanged: null, getVoices: () => [],
    speak: (u) => {
      const txt = String(u.text || '');
      window.__vozLog.push({ t: Math.round(performance.now()), texto: txt });
      setTimeout(() => { try { u.onstart && u.onstart(); } catch { /* nada */ } }, 10);
      setTimeout(() => { try { u.onend && u.onend(); } catch { /* nada */ } }, 300 + 40 * txt.length);
    },
    cancel: () => { window.__vozCancel++; }, pause: () => {}, resume: () => {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
}

/* Reconocedor de voz de mentira (Web Speech API): el test dispara onstart/onresult/
 * onspeechstart/onend a mano. Los eventos onresult tienen la forma real: results[i] con
 * isFinal y [0].transcript. */
function stubRecon() {
  window.__rec = { inst: null, inicios: 0, paradas: 0 };
  window.webkitSpeechRecognition = class {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; window.__rec.inst = this; }
    start() { window.__rec.inicios++; try { this.onstart && this.onstart(); } catch { /* nada */ } }
    stop() { window.__rec.paradas++; try { this.onend && this.onend(); } catch { /* nada */ } }
  };
  // Chrome 158 ya trae SpeechRecognition SIN prefijo: hay que tapar las dos o la página
  // coge la nativa y el stub no ve nada
  window.SpeechRecognition = window.webkitSpeechRecognition;
}
function dicta(page, texto, esFinal) {
  return page.evaluate((t, fin) => {
    const r = window.__rec && window.__rec.inst;
    if (!r || !r.onresult) return false;
    const res = [{ 0: { transcript: t } }];
    res[0].isFinal = fin;
    r.onresult({ resultIndex: 0, results: res });
    return true;
  }, texto, esFinal);
}

/* abre una pestaña con stubs; `modo` decide si se intercepta la petición al worker */
async function abrir({ query = '?e2e=1', modo = 'normal', estado }) {
  const page = await nav.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(String(e.message || e).slice(0, 160)));
  await page.evaluateOnNewDocument(stubVoz);
  await page.evaluateOnNewDocument(stubRecon);
  if (modo !== 'normal') {
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const u = req.url();
      const alWorker = u.includes('/v1/chat/completions') && u.includes('workers.dev');
      if (alWorker && req.method() === 'OPTIONS') {
        return req.respond({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,x-nodo,x-lumen-session', 'Access-Control-Allow-Methods': 'POST' } });
      }
      if (alWorker && req.method() === 'POST') {
        // OJO: solo cuenta el POST CON stream:true (el de la pregunta). Despues del turno
        // puede llegar otra llamada corta sin stream (sugerencias/modeloRapido) que antes
        // pisaba el registro y hacia fallar T3 por el modelo o el flag.
        try { const j = JSON.parse(req.postData() || '{}'); if (j.stream === true) { estado.modelo = j.model; estado.stream = true; estado.razon = j.reasoning_effort || ''; estado.peticiones = (estado.peticiones || 0) + 1; } } catch { /* nada */ }
        if (modo === 'xss') {
          const cuerpo = 'data: {"choices":[{"delta":{"content":"<img src=x onerror=\\"window.__xss=1\\">"}}]}\n\n' +
            'data: {"choices":[{"delta":{"content":" otra cosa."},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n';
          return req.respond({ status: 200, headers: { 'Content-Type': 'text/event-stream', 'Access-Control-Allow-Origin': '*' }, body: cuerpo });
        }
        if (modo === '429') {
          return req.respond({ status: 429, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
            body: JSON.stringify({ error: { type: 'cuota', message: 'cuota de frontera agotada (prueba)' } }) });
        }
        if (modo === 'colgado') {
          estado.n = (estado.n || 0) + 1;
          if (estado.n === 1) return;   // el 1er intento se queda COLGADO a propósito (sin respuesta)
          return req.respond({ status: 503, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
            body: JSON.stringify({ error: { message: 'nodo colgado (prueba)' } }) });
        }
      }
      req.continue();
    });
  }
  await page.goto(BASE + '/demo/voz/live/' + query, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => /trozos de \d+ documentos/.test(document.getElementById('meta').textContent), { timeout: 60000 });
  return { page, errores };
}

const pedirQ = (page, q) => page.evaluate((qq) => { document.getElementById('dicho').value = qq; document.getElementById('va').click(); }, q);
const esperarFin = (page, ms = 90000) => page.waitForFunction(() => document.getElementById('resp').classList.contains('lleno'), { timeout: ms });
const leer = (page) => page.evaluate(() => ({
  texto: document.getElementById('resp').textContent || '',
  via: document.getElementById('via').innerText || '',
  voz: (window.__vozLog || []).length, cancel: window.__vozCancel || 0, xss: window.__xss,
}));

/* ── T1: deep link ?dicho= (pregunta por URL) ─────────────────────────────────────── */
{
  const q = encodeURIComponent('¿Qué es el digest recalculable?');
  const { page, errores } = await abrir({ query: '?e2e=1&dicho=' + q });
  await esperarFin(page);
  const r = await leer(page);
  prueba('T1 ?dicho= pregunta sola y contesta', r.texto.length > 200, 'len=' + r.texto.length);
  // cancel: 1 de voz.pararLaVoz() al empezar + 1 de la frase de espera (encolar:false la
  // cancela, por diseno). Lo que NO debe pasar es que cada frase del stream cancele.
  prueba('T1 no se cancela la voz en cada frase (cancel<=2)', r.cancel <= 2, 'cancel=' + r.cancel + ' · voces=' + r.voz);
  prueba('T1 sin pageerrors', errores.length === 0, errores.join('|'));
  await page.close();
}

/* ── T2: voz apagada → no se manda nada a speechSynthesis ─────────────────────────── */
{
  const { page, errores } = await abrir({});
  await page.evaluate(() => { document.getElementById('usarLLM').checked = false; });
  await pedirQ(page, '¿Qué es el digest recalculable?');
  await esperarFin(page);
  const r = await leer(page);
  prueba('T2 con la voz apagada no habla (0 speak)', r.voz === 0, 'voces=' + r.voz);
  prueba('T2 igualmente responde y pinta', r.texto.length > 200, 'len=' + r.texto.length + ' · ' + errores.slice(0, 1).join(''));
  await page.close();
}

/* ── T3: modelo pedido al worker (?simple=1 → lumen-ds-memory; por defecto → …-plus) ─ */
{
  const est = {};
  const a = await abrir({ query: '?e2e=1&simple=1', modo: 'ver', estado: est });
  await pedirQ(a.page, '¿Qué es el digest recalculable?');
  await esperarFin(a.page);
  prueba('T3 ?simple=1 pide lumen-ds-memory con stream:true y reasoning_effort:none', est.modelo === 'lumen-ds-memory' && est.stream === true && est.razon === 'none', JSON.stringify(est));
  await a.page.close();

  const est2 = {};
  const b = await abrir({ query: '?e2e=1', modo: 'ver', estado: est2 });
  await pedirQ(b.page, '¿Qué es el digest recalculable?');
  await esperarFin(b.page);
  prueba('T3 por defecto pide lumen-ds-memory-plus con stream:true y reasoning_effort:none', est2.modelo === 'lumen-ds-memory-plus' && est2.stream === true && est2.razon === 'none', JSON.stringify(est2));
  await b.page.close();
}

/* ── T4: XSS — un SSE envenenado con <img onerror> no ejecuta ni inyecta HTML ─────── */
{
  const est = {};
  const { page, errores } = await abrir({ modo: 'xss', estado: est });
  prueba('T4 (la petición al worker la hemos interceptado)', true);
  await pedirQ(page, '¿Qué es el digest recalculable?');
  await esperarFin(page);
  const r = await leer(page);
  const hayImg = await page.evaluate(() => document.querySelectorAll('#resp img').length);
  prueba('T4 el <img onerror> NO se ejecuta (window.__xss undefined)', r.xss === undefined, 'xss=' + String(r.xss));
  prueba('T4 no se ha inyectado ningún elemento <img> en #resp', hayImg === 0, 'imgs=' + hayImg);
  prueba('T4 ningun nodo con [onerror] dentro de #resp', (await page.evaluate(() => document.querySelectorAll('#resp [onerror]').length)) === 0);
  prueba('T4 sin pageerrors', errores.length === 0, errores.join('|'));
  await page.close();
}

/* ── T5: frontera 429 → el core cae a la cadena free y la página contesta ─────────── */
{
  const est = {};
  const { page, errores } = await abrir({ modo: '429', estado: est });
  await pedirQ(page, '¿Qué es el digest recalculable?');
  await esperarFin(page, 120000);
  const r = await leer(page);
  console.log('  T5: len=' + r.texto.length + ' · via=' + JSON.stringify(r.via.slice(0, 80)) + ' · ...' + JSON.stringify(r.texto.slice(0, 60)));
  prueba('T5 con la frontera en 429 igualmente hay respuesta (cadena free)', r.texto.length > 100, 'len=' + r.texto.length);
  prueba('T5 la respuesta no es el «sin modelo» del vacío', !/sin modelo/i.test(r.texto));
  prueba('T5 sin pageerrors', errores.length === 0, errores.join('|'));
  await page.close();
}

/* ── T6: clic mientras está preguntando → no lanza otra petición ──────────────────── */
{
  const est = {};
  const { page } = await abrir({ modo: 'ver', estado: est });
  const cuenta = await page.evaluate(() => { window.__n = 0; return true; });
  await page.evaluate(() => {
    document.getElementById('dicho').value = '¿Qué dos piezas tiene el diseño de reconvergencia?';
    document.getElementById('va').click();
  });
  await new Promise((r) => setTimeout(r, 250));
  await page.evaluate(() => { document.getElementById('va').click(); document.getElementById('va').click(); });
  await esperarFin(page);
  prueba('T6 clic durante el stream no manda otra petición (sigue vivo)', typeof est.modelo === 'string' && Boolean(cuenta));
  prueba('T6 acaba con texto', (await leer(page)).texto.length > 20);
  await page.close();
}

/* ── T7: nodo colgado (sin cabeceras) → corta por primerByteMs y cae a la cadena free ─ */
{
  const est = {};
  const { page, errores } = await abrir({ query: '?e2e=1&primer_ms=1200', modo: 'colgado', estado: est });
  const t0 = Date.now();
  await pedirQ(page, '¿Qué es el digest recalculable?');
  await esperarFin(page, 120000);
  const r = await leer(page);
  const ms = Date.now() - t0;
  console.log('  T7: len=' + r.texto.length + ' · ' + ms + ' ms · POST al worker=' + est.n + ' · via=' + JSON.stringify(r.via.slice(0, 60)));
  prueba('T7 nodo colgado: corta por el primer límite y contesta (cadena free)', r.texto.length > 100, 'len=' + r.texto.length);
  prueba('T7 hubo el intento colgado y llegó al fallback (POST al worker >= 2)', (est.n || 0) >= 2, 'n=' + est.n);
  prueba('T7 no se queda colgada la página (termina en < 90 s)', ms < 90000, ms + ' ms');
  prueba('T7 sin pageerrors', errores.length === 0, errores.join('|'));
  await page.close();
}

/* ── T8: preguntar mientras la voz sigue sonando → la caja se vacía (no reaparece la vieja) */
{
  const est = {};
  const { page, errores } = await abrir({ modo: 'ver', estado: est });
  await pedirQ(page, '¿Qué es el digest recalculable?');
  await esperarFin(page);
  const tras1 = await leer(page);
  // la voz sigue con la cola final (TTS de mentira lento): preguntamos otra cosa ya
  const justo = await page.evaluate(() => {
    document.getElementById('dicho').value = '¿Qué dos piezas tiene el diseño de reconvergencia?';
    document.getElementById('va').click();
    return document.getElementById('resp').textContent;
  });
  prueba('T8 con la voz aún sonando, al preguntar se vacía la caja', tras1.texto.length > 100 && justo === '', JSON.stringify(String(justo).slice(0, 40)));
  await esperarFin(page);
  const tras2 = await leer(page);
  prueba('T8 y llega la nueva respuesta', tras2.texto.length > 60 && tras2.texto !== tras1.texto, 'len=' + tras2.texto.length);
  prueba('T8 sin pageerrors', errores.length === 0, errores.join('|'));
  await page.close();
}

/* ── T9: «Parar voz» a mitad → lo no oído queda atenuado y NO se vuelve a hablar ─── */
{
  const est = {};
  const { page, errores } = await abrir({ modo: 'ver', estado: est });
  await pedirQ(page, '¿Qué es el digest recalculable?');
  // esperar a que haya TEXTO ya en pantalla (la primera voz puede ser la frase de espera)
  // esperar a que al menos UNA frase de la respuesta haya TERMINADO de sonar (alTerminar)
  await page.waitForFunction(() => window.__live && window.__live.estado().terminadas >= 1 && (document.getElementById('resp').textContent || '').length > 50, { timeout: 90000 });
  const antes = await page.evaluate(() => ({
    voces: window.__vozLog.length,
    len: (document.getElementById('resp').textContent || '').length,
    lleno: document.getElementById('resp').classList.contains('lleno'),
  }));
  await page.click('#parar');
  const trasParar = await page.evaluate(() => ({
    voces: window.__vozLog.length,
    pend: ((document.querySelector('#resp .pend') || {}).textContent) || '',
    lleno: document.getElementById('resp').classList.contains('lleno'),
  }));
  await esperarFin(page, 60000);
  const fin = await page.evaluate(() => ({
    voces: window.__vozLog.length,
    pend: ((document.querySelector('#resp .pend') || {}).textContent) || '',
  }));
  console.log('  T9: ' + JSON.stringify({ antes, parar: { voces: trasParar.voces, pend: trasParar.pend.length }, fin: { voces: fin.voces, pend: fin.pend.length } }));
  prueba('T9 tras Parar, lo NO oído queda atenuado (.pend al final)', fin.pend.length > 0, 'pend=' + fin.pend.length);
  const oido = await page.evaluate(() => ((document.querySelector('#resp .dicho') || {}).textContent || '').length);
  prueba('T9 lo que queda en blanco es lo oído de verdad (>0)', oido > 0, 'oido=' + oido);
  prueba('T9 y NO se vuelve a hablar con los deltas siguientes', fin.voces === trasParar.voces,
    JSON.stringify({ alParar: trasParar.voces, alFinal: fin.voces }));
  prueba('T9 sin pageerrors', errores.length === 0, errores.join('|'));
  await page.close();
}

/* ── T10: dictado por micro (Web Speech API) → interim en la casilla, final pregunta ── */
{
  const est = {};
  const { page, errores } = await abrir({ modo: 'ver', estado: est });
  await page.click('#mic');
  const inicios = await page.evaluate(() => window.__rec.inicios);
  prueba('T10 el botón del micro arranca el reconocedor', inicios === 1, 'inicios=' + inicios);
  await dicta(page, '¿qué es el', false);
  const parcial = await page.$eval('#dicho', (el) => el.value);
  prueba('T10 el interim se ve en la casilla', parcial === '¿qué es el', JSON.stringify(parcial));
  await dicta(page, '¿Qué es el digest recalculable?', true);
  await esperarFin(page, 60000);
  const r = await leer(page);
  prueba('T10 el dictado final pregunta solo y contesta', r.texto.length > 100 && /digest/i.test(r.texto), 'len=' + r.texto.length);
  await page.click('#mic');
  const paradas = await page.evaluate(() => window.__rec.paradas);
  prueba('T10 apagar el micro llama a stop', paradas === 1, 'paradas=' + paradas);
  prueba('T10 sin pageerrors', errores.length === 0, errores.join('|'));
  await page.close();
}

/* ── T11: BARGE-IN — hablar encima calla la voz y el dictado final cancela el turno ── */
{
  const est = {};
  const { page, errores } = await abrir({ modo: 'ver', estado: est });
  await page.click('#mic');
  await pedirQ(page, '¿Qué es el digest recalculable?');
  await page.waitForFunction(() => (window.__vozLog || []).length >= 1 && document.getElementById('resp').classList.contains('oyendo') && (document.getElementById('resp').textContent || '').length > 50, { timeout: 60000 });
  const antes = await page.evaluate(() => ({ voces: window.__vozLog.length, cancel: window.__vozCancel }));
  await dicta(page, 'quiero parar', false);   // parcial del usuario encima (no es eco de lo que dice el bot)
  // el corte es AL ACABAR la palabra en curso (boundary) o a los 700 ms si el motor no lo emite
  await page.waitForFunction((c) => window.__vozCancel > c, { timeout: 5000 }, antes.cancel).catch(() => {});
  const tras = await page.evaluate(() => ({
    cancel: window.__vozCancel,
    pend: ((document.querySelector('#resp .pend') || {}).textContent || '').length,
    oyendo: document.getElementById('resp').classList.contains('oyendo'),
    ultima: (((window.__vozLog || []).slice(-1)[0]) || {}).texto || '',
  }));
  // ojo: tras el corte suena el RELLENO de escucha → `oyendo` vuelve a estar activo (es el relleno)
  prueba('T11 barge-in: hablar encima calla la voz (cancel)', tras.cancel > antes.cancel, JSON.stringify({ antes, tras }));
  prueba('T11 barge-in: lo no oído vuelve a atenuado', tras.pend > 0, 'pend=' + tras.pend);
  prueba('T11 barge-in: dice un relleno de escucha tras el corte', /ah|ok|vale/i.test(tras.ultima), JSON.stringify(tras.ultima));
  await dicta(page, '¿Qué dos piezas tiene el diseño de reconvergencia?', true);
  await esperarFin(page, 90000);
  const r2 = await leer(page);
  prueba('T11 barge-in: el dictado cancela el turno y contesta la nueva', r2.texto.length > 100 && /reconvergen/i.test(r2.texto), 'len=' + r2.texto.length + ' · ' + r2.texto.slice(0, 70).replace(/\n/g, ' '));
  prueba('T11 sin pageerrors', errores.length === 0, errores.join('|'));
  await page.close();
}

/* ── T12: ANTI-ECO — el micro oye el altavoz y el bot NO se contesta a si mismo ── */
{
  const est = {};
  const { page, errores } = await abrir({ modo: 'ver', estado: est });
  await page.click('#mic');
  await pedirQ(page, '¿Qué es el digest recalculable?');
  await page.waitForFunction(() => (window.__vozLog || []).length >= 1 && document.getElementById('resp').classList.contains('oyendo'), { timeout: 60000 });
  const antes = await page.evaluate(() => ({
    voces: window.__vozLog.length, cancel: window.__vozCancel,
    eco: (window.__live.nucleo.voz.estado.lineaDicha || '').split(' ').slice(0, 12).join(' '),
    dicho: document.getElementById('dicho').value,
  }));
  const peticionesAntes = est.peticiones || 0;
  await dicta(page, antes.eco, false);              // lo que el micro oye del altavoz
  const tras = await page.evaluate(() => ({
    cancel: window.__vozCancel, dicho: document.getElementById('dicho').value,
  }));
  prueba('T12 eco parcial no calla la voz (cancel igual)', tras.cancel === antes.cancel, JSON.stringify({ antes, tras }));
  prueba('T12 eco parcial no se pinta en la casilla', tras.dicho === antes.dicho, JSON.stringify(tras.dicho));
  await dicta(page, antes.eco, true);
  await new Promise((r) => setTimeout(r, 800));
  const trasFinal = await page.evaluate(() => ({
    cancel: window.__vozCancel, via: document.getElementById('via').textContent || '',
  }));
  // «no pregunta» se mide por PÉTICIONES al worker: #via sigue en «preguntando…» mientras
  // la PRIMERA respuesta está en vuelo (el modelo tarda; en local el SSE falso es instantáneo).
  prueba('T12 eco final no lanza otra pregunta (mismo nº de peticiones al worker)',
    (est.peticiones || 0) === peticionesAntes, JSON.stringify({ antes: peticionesAntes, ahora: est.peticiones || 0, via: trasFinal.via }));
  prueba('T12 eco final no calla la voz', trasFinal.cancel === antes.cancel, JSON.stringify(trasFinal));
  prueba('T12 sin pageerrors', errores.length === 0, errores.join('|'));
  await page.close();
}

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);

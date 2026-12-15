// Banco: iOS Safari — la voz tiene que sonar aunque llegue tras un await.
// Simula iPhone (User-Agent + ontouchend) con la voz y el reconocedor de mentira.
//   node _t_ios_voz.mjs
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n + (extra ? ' · ' + extra : '')); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });

const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

function stubs() {
  window.__vozLog = []; window.__vozCancel = 0;
  const fake = {
    paused: false, speaking: false,
    onvoiceschanged: null, getVoices: () => [],
    speak: (u) => {
      const txt = String(u.text || '');
      window.__vozLog.push({ t: Math.round(performance.now()), texto: txt.slice(0, 60) });
      // habla DESPUÉS de un tick: así se pisa lo que hace un setTimeout(60) del código
      setTimeout(() => { try { u.onstart && u.onstart(); } catch { /* nada */ } }, 5);
      setTimeout(() => { try { u.onend && u.onend(); } catch { /* nada */ } }, 300);
    },
    cancel: () => { window.__vozCancel++; }, pause: () => {}, resume: () => {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
  // ontouchend en document → iPadOS/iPhone detectado
  Object.defineProperty(document, 'ontouchend', { value: null, configurable: true });
  // reconocedor de mentira (cuenta start/stop)
  window.__rec = { inst: null, inicios: 0, paradas: 0 };
  window.webkitSpeechRecognition = class {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; window.__rec.inst = this; }
    start() { window.__rec.inicios++; try { this.onstart && this.onstart(); } catch { /* nada */ } }
    stop() { window.__rec.paradas++; try { this.onend && this.onend(); } catch { /* nada */ } }
  };
  window.SpeechRecognition = window.webkitSpeechRecognition;
  // getUserMedia (el canal del VAD): en iOS NO debe abrirse (2º permiso + tapa la voz)
  window.__gum = 0;
  try {
    if (navigator.mediaDevices) {
      navigator.mediaDevices.getUserMedia = () => { window.__gum++; return Promise.reject(new Error('sin micro (banco)')); };
    }
  } catch { /* nada */ }
}

async function abrir(path, query = '?e2e=1') {
  const page = await nav.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(String(e.message || e).slice(0, 160)));
  await page.setUserAgent(UA_IPHONE);
  await page.evaluateOnNewDocument(stubs);
  await page.goto(BASE + path + query, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => /trozos de \d+ documentos/.test((document.querySelector('#meta') || {}).textContent || ''), { timeout: 60000 });
  return { page, errores };
}

async function esperarRespuesta(page) {
  await page.waitForFunction(() => {
    const t = (document.querySelector('#resp') || {}).textContent || '';
    return t.length > 120 && !/pensando/.test(t);
  }, { timeout: 90000 });
}

/* ── T1: demo normal en iPhone — la respuesta se manda a speak ─────────────── */
{
  const { page, errores } = await abrir('/demo/voz/');
  // gesto: tocar la pantalla (desbloquea / arma la sesión de voz)
  await page.evaluate(() => { document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
  await page.evaluate(() => {
    document.getElementById('dicho').value = '¿Qué es el digest recalculable?';
    document.getElementById('va').click();
  });
  await esperarRespuesta(page);
  await new Promise((r) => setTimeout(r, 2500));
  const v = await page.evaluate(() => ({ speaks: (window.__vozLog || []).map((s) => s.texto) }));
  const dijo = Array.isArray(v.speaks) && v.speaks.some((t) => /digest/i.test(t));
  prueba('T1 (iPhone) la respuesta llega a speak', dijo, (v.speaks ? v.speaks.length + ' loc.: ' + JSON.stringify(v.speaks.slice(-3)) : 'sin log') + '');
  prueba('T1 sin pageerrors', errores.length === 0, errores.join('|'));
  await page.close();
}

/* ── T2: /live en iPhone — el micro se suelta mientras suena la voz ────────── */
{
  const { page, errores } = await abrir('/demo/voz/live/');
  await page.click('#mic');                       // gesto real: arranca el micro
  const gum = await page.evaluate(() => window.__gum || 0);
  prueba('T2 (iPhone) NO se abre getUserMedia (un solo permiso de microfono)', gum === 0, 'getUserMedia=' + gum);
  const r0 = await page.evaluate(() => ({ ...window.__rec }));
  await page.evaluate(() => {
    document.getElementById('dicho').value = '¿Qué es el digest recalculable?';
    document.getElementById('va').click();
  });
  await esperarRespuesta(page);
  await new Promise((r) => setTimeout(r, 2500));
  const r = await page.evaluate(() => ({ ...window.__rec, escuchando: window.__rec.inst ? true : false }));
  prueba('T2 (iPhone) el micro se suelta al hablar (paradas > 0)', r.paradas > r0.paradas, 'paradas=' + r.paradas);
  prueba('T2 (iPhone) y se reanuda al terminar (inicios > 1)', r.inicios > 1, 'inicios=' + r.inicios);
  prueba('T2 sin pageerrors', errores.length === 0, errores.join('|'));
  await page.close();
}

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);

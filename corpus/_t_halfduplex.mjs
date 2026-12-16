// ?halfduplex=1: mientras el bot habla se PARA el dictado (recon.stop) y al acabar se reanuda.
import puppeteer from 'puppeteer-core';
const BASE = process.env.VOZ_URL || 'http://127.0.0.1:8148';
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };
const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e.message || e).slice(0, 200)));
await page.evaluateOnNewDocument(() => {
  window.__rec = { inicios: 0, paradas: 0 };
  window.webkitSpeechRecognition = class {
    start() { window.__rec.inicios++; try { this.onstart && this.onstart(); } catch { /* nada */ } }
    stop() { window.__rec.paradas++; try { this.onend && this.onend(); } catch { /* nada */ } }
    abort() { window.__rec.paradas++; try { this.onend && this.onend(); } catch { /* nada */ } }
  };
  window.SpeechRecognition = window.webkitSpeechRecognition;
  const fake = {
    paused: false, speaking: false, onvoiceschanged: null, getVoices: () => [],
    speak: (u) => {
      setTimeout(() => { try { u.onstart && u.onstart(); } catch { /* nada */ } }, 10);
      setTimeout(() => { try { u.onend && u.onend(); } catch { /* nada */ } }, 700);
    },
    cancel: () => {}, pause: () => {}, resume: () => {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
  if (navigator.mediaDevices) { try { navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error('sin micro (banco)')); } catch { /* nada */ } }
});
await page.setRequestInterception(true);
page.on('request', (req) => {
  const u = req.url();
  if (u.includes('/v1/chat/completions') && u.includes('workers.dev')) {
    if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,x-nodo,x-lumen-session', 'Access-Control-Allow-Methods': 'POST' } });
    if (req.method() === 'POST') {
      const cuerpo = 'data: {"choices":[{"delta":{"content":"Respuesta de prueba del banco, para que hable."},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n';
      return req.respond({ status: 200, headers: { 'Content-Type': 'text/event-stream', 'Access-Control-Allow-Origin': '*' }, body: cuerpo });
    }
  }
  req.continue();
});
await page.goto(BASE + '/demo/voz/live/?e2e=1&halfduplex=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => /trozos de \d+ documentos/.test(document.getElementById('meta').textContent), { timeout: 60000 });
await page.click('#mic');
await new Promise((r) => setTimeout(r, 200));
await page.evaluate(() => { document.getElementById('dicho').value = 'hola'; document.getElementById('va').click(); });
// esperar a que empiece a hablar y luego acabe
await page.waitForFunction(() => window.__live.estado().hablando === true, { timeout: 20000 }).catch(() => {});
const durante = await page.evaluate(() => ({ ...window.__rec, hablando: window.__live.estado().hablando }));
await page.waitForFunction(() => window.__live.estado().hablando === false && window.__live.estado().preguntando === false, { timeout: 30000 }).catch(() => {});
await new Promise((r) => setTimeout(r, 300));
const despues = await page.evaluate(() => ({ ...window.__rec }));
console.log('  durante:', JSON.stringify(durante), 'despues:', JSON.stringify(despues));
prueba('mientras el bot habla el dictado está PARADO (paradas>=1)', durante.paradas >= 1, JSON.stringify(durante));
prueba('al acabar la voz el dictado se REANUDA (inicios>=2)', despues.inicios >= 2, JSON.stringify(despues));
prueba('sin pageerrors', errores.length === 0, errores.join(' | '));
console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);

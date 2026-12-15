// Porte del live a la demo completa (/demo/voz/): ?dicho= pregunta sola y «parar la voz»
// mientras piensa no vuelve a sonar (ni el aviso tardío ni la respuesta).
//   node _t_demo_voz.mjs        (VOZ_URL=http://127.0.0.1:8148)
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
      setTimeout(() => { try { u.onend && u.onend(); } catch { /* nada */ } }, 400 + 30 * txt.length);
    },
    cancel: () => { window.__vozCancel++; }, pause: () => {}, resume: () => {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
}

async function abrir(query) {
  const page = await nav.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(String(e.message || e).slice(0, 160)));
  await page.evaluateOnNewDocument(stubVoz);
  await page.goto(BASE + '/demo/voz/' + query, { waitUntil: 'domcontentloaded' });
  // #meta se llena al cargar el corpus; con ?dicho= la pregunta automática lo PISA luego
  // con «total … ms · modelo …», así que basta con que no esté vacío
  await page.waitForFunction(() => ((document.querySelector('#meta') || {}).textContent || '').length > 0, { timeout: 60000 });
  return { page, errores };
}

/* ── T1: ?dicho= pregunta sola y contesta ────────────────────────────────── */
{
  const { page, errores } = await abrir('?e2e=1&dicho=' + encodeURIComponent('¿Qué es el digest recalculable?'));
  await page.waitForFunction(() => {
    const t = (document.querySelector('#resp') || {}).textContent || '';
    return t.length > 100 && !/pensando/.test(t);
  }, { timeout: 90000 });
  const r = await page.evaluate(() => ({
    texto: document.getElementById('resp').textContent || '',
    dicho: document.getElementById('dicho').value,
  }));
  prueba('T1 ?dicho= rellena la casilla y pregunta sola', r.dicho === '¿Qué es el digest recalculable?' && r.texto.length > 100 && /digest/i.test(r.texto), 'len=' + r.texto.length);
  prueba('T1 sin pageerrors', errores.length === 0, errores.join('|'));
  await page.close();
}

/* ── T2: parar la voz mientras piensa no vuelve a sonar ─────────────────── */
{
  const { page, errores } = await abrir('?e2e=1');
  await page.$eval('#dicho', (el) => { el.value = '¿Qué es el digest recalculable?'; });
  await page.click('#va');
  // esperar a que la voz haya empezado (relleno de espera)
  await page.waitForFunction(() => (window.__vozLog || []).length >= 1, { timeout: 30000 });
  // «Parar la voz» vive ahora en <details> «Ajustes avanzados»: el usuario lo abre primero
  await page.evaluate(() => { document.getElementById('ajustes').open = true; });
  await page.click('#pararvoz');
  const trasParar = await page.evaluate(() => ({ voces: window.__vozLog.length, cancel: window.__vozCancel }));
  // esperar a que llegue la respuesta a la pantalla y un margen para el aviso tardío (2,6 s)
  await page.waitForFunction(() => {
    const t = (document.querySelector('#resp') || {}).textContent || '';
    return t.length > 100 && !/pensando/.test(t);
  }, { timeout: 90000 });
  await new Promise((r) => setTimeout(r, 3500));
  const fin = await page.evaluate(() => ({ voces: window.__vozLog.length, texto: (document.getElementById('resp').textContent || '').length }));
  console.log('  T2: ' + JSON.stringify({ trasParar, fin }));
  if (fin.voces !== trasParar.voces) console.log('  T2 log: ' + JSON.stringify(await page.evaluate(() => (window.__vozLog || []).map((x) => ({ t: x.t, tx: String(x.texto).slice(0, 40) })))));
  prueba('T2 parar la voz cortó (cancel)', trasParar.cancel >= 1, 'cancel=' + trasParar.cancel);
  prueba('T2 tras parar, NINGUNA voz más en el turno (ni aviso tardío ni respuesta)', fin.voces === trasParar.voces, JSON.stringify({ alParar: trasParar.voces, alFinal: fin.voces }));
  prueba('T2 la respuesta llega a la pantalla igualmente', fin.texto > 100, 'len=' + fin.texto);
  prueba('T2 sin pageerrors', errores.length === 0, errores.join('|'));
  await page.close();
}

await nav.close();
console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
process.exit(mal ? 1 : 0);

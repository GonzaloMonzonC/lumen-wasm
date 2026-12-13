// E2E del modal «preguntar sobre esto»: tamaño, sugerencias por LLM y que una
// sugerencia NO lance la pregunta (fallo real: usaba data-tema → $('va').click()).
// node _t_modal.mjs [slug]
import puppeteer from 'puppeteer-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app/demo/voz/?e2e=1';
const SLUG = process.argv[2] || 'architecture/que-es-lumen';

let ok = 0, mal = 0;
const prueba = (n, cond, extra = '') => { if (cond) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const nav = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e.message || e).slice(0, 140)));
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => /trozos de \d+ documentos/.test(document.querySelector('#meta').textContent), { timeout: 60000 });

await page.evaluate((s) => window.__mb.abrir(s), SLUG);
await page.waitForFunction(() => document.querySelector('#mb') && !document.querySelector('#mb').hidden, { timeout: 5000 });

const forma = await page.evaluate(() => {
  const c = document.querySelector('.mb-card').getBoundingClientRect();
  return { ancho: Math.round(c.width), alto: Math.round(c.height), origen: (document.querySelector('#mb-origen').textContent || '').slice(0, 60), chips: document.querySelectorAll('#mb-temas .mb-sug').length, esTextarea: document.querySelector('#mb-q').tagName };
});
console.log('  modal: ' + forma.ancho + '×' + forma.alto + ' px · campo: ' + forma.esTextarea);
prueba('el modal es más grande que antes (560)', forma.ancho > 700, String(forma.ancho));
prueba('enseña el texto de origen', forma.origen.length > 30, forma.origen);
prueba('hay sugerencias estáticas al abrir', forma.chips >= 2, String(forma.chips));
prueba('el campo es textarea (preguntas largas)', forma.esTextarea === 'TEXTAREA');

// ── el fallo del usuario: pulsar una sugerencia NO debe preguntar ─────────
await page.evaluate(() => {
  document.querySelector('#mb-q').value = '';
  document.querySelector('#mb-temas .mb-sug').click();
});
await new Promise((r) => setTimeout(r, 400));
const trasClick = await page.evaluate(() => ({
  valor: document.querySelector('#mb-q').value,
  modalAbierto: !document.querySelector('#mb').hidden,
  resp: document.querySelector('#resp').textContent.trim(),
  via: document.querySelector('#via').textContent.trim(),
}));
prueba('la sugerencia RELLENA el campo', trasClick.valor.length > 6, JSON.stringify(trasClick.valor.slice(0, 40)));
prueba('el modal sigue abierto (no pregunta)', trasClick.modalAbierto);
// #resp arranca con «—»: lo que importa es que no haya chips de respuesta ni texto nuevo
prueba('no se ha lanzado ninguna respuesta', trasClick.via === '' && /^[—\s]*$/.test(trasClick.resp),
  'resp=' + JSON.stringify(trasClick.resp.slice(0, 30)) + ' via=' + JSON.stringify(trasClick.via.slice(0, 20)));

// ── sugerencias del modelo (asíncronas) ───────────────────────────────────
console.log('  esperando sugerencias del modelo (puede tardar: cuota de frontera)…');
let ia = 0;
try {
  await page.waitForFunction(() => document.querySelectorAll('#mb-temas .mb-sug.ia').length >= 2, { timeout: 90000 });
  ia = await page.evaluate(() => document.querySelectorAll('#mb-temas .mb-sug.ia').length);
} catch { /* se valora abajo */ }
prueba('llegan preguntas del modelo (clase .ia)', ia >= 2, String(ia) + ' sugerencias IA');
const hint = await page.evaluate(() => document.querySelector('#mb-hint').textContent.trim());
console.log('  hint: «' + hint + '»');

// ── cambiar el texto y volver a sugerir ───────────────────────────────────
await page.evaluate(() => {
  const q = document.querySelector('#mb-q');
  q.value = '¿cómo se guarda el estado en disco?';
  q.dispatchEvent(new Event('input', { bubbles: true }));
});
const hint2 = await page.evaluate(() => document.querySelector('#mb-hint').textContent.trim());
prueba('al cambiar el texto avisa de que hay que volver a sugerir', /cambiado/.test(hint2), hint2);
const viejas = await page.evaluate(() => document.querySelectorAll('#mb-temas .mb-sug.vieja').length);
prueba('las sugerencias viejas se marcan', viejas >= 2, String(viejas));

await page.evaluate(() => document.querySelector('#mb-sugerir').click());
let ia2 = 0;
try {
  // hay que esperar a que las NUEVAS sustituyan a las viejas (antes se leia a mitad
  // de vuelo y se veian las viejas todavia marcadas)
  await page.waitForFunction(() => document.querySelectorAll('#mb-temas .mb-sug.ia').length >= 2
    && document.querySelectorAll('#mb-temas .mb-sug.vieja').length === 0, { timeout: 90000 });
  ia2 = await page.evaluate(() => document.querySelectorAll('#mb-temas .mb-sug.ia').length);
} catch { /* se valora abajo */ }
const marcadas = await page.evaluate(() => document.querySelectorAll('#mb-temas .mb-sug.vieja').length);
prueba('tras «sugerir» las nuevas ya no están marcadas como viejas', marcadas === 0, String(marcadas));
prueba('«sugerir» trae preguntas para el texto nuevo', ia2 >= 2, String(ia2));

if (errores.length) console.log('  errores de la página: ' + errores.slice(0, 3).join(' | '));
console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);

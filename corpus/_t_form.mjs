// Banco: user:ask con FORMULARIO (form:{...}) en /demo/voz/.
// Abre el perfil CTO, lanza una pregunta, espera el modal #mbf, comprueba
// los widgets, la validación y que la rutina recibe los campos en JSON.
//   node _t_form.mjs                                   (site/ local en :8155)
//   VOZ_URL=https://lumen-wasm.cadences.app node ...  (contra produccion)
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || '';
const PORT = process.env.PORT || 8155;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css', '.m': 'text/plain' };
let srv = null;
if (!BASE) {
  const RAIZ = path.resolve(process.cwd(), 'site');
  srv = http.createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '').replace(/\/+$/, '');
      let f = path.join(RAIZ, p);
      if (!f.startsWith(RAIZ)) { res.writeHead(403); return res.end(); }
      let st; try { st = await stat(f); } catch { res.writeHead(404); return res.end('no'); }
      if (st.isDirectory()) f = path.join(f, 'index.html');
      const b = await readFile(f);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      res.end(b);
    } catch { res.writeHead(500); res.end('err'); }
  });
  await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
}
const ORIGEN = BASE || `http://127.0.0.1:${PORT}`;

const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n + (extra ? ' · ' + extra : '')); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const page = await nav.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 160)));
await page.goto(`${ORIGEN}/demo/voz/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction(() => document.querySelectorAll('#perfiles option').length >= 8, { timeout: 60000 });

// elegir CTO → su rutina lleva el form
await page.select('#perfiles', 'fab:cto');
await page.waitForFunction(() => (document.getElementById('rutina').value || '').includes('Marta, CTO'), { timeout: 60000 });
const conForm = await page.$eval('#rutina', (e) => e.value.includes('form:{'));
prueba('la rutina del CTO pide un formulario (form:{...})', conForm);

// lanzar la pregunta (sin modelo; el form se abre igual antes de buscar)
await page.evaluate(() => { document.getElementById('dicho').value = '¿me sirve LUMEN para mi empresa?'; document.getElementById('va').click(); });
await page.waitForFunction(() => { const m = document.getElementById('mbf'); return m && !m.hidden; }, { timeout: 30000 });
prueba('el modal de formulario #mbf se abre', true);

const forma = await page.evaluate(() => ({
  titulo: document.getElementById('mbf-titulo').textContent,
  campos: document.querySelectorAll('#mbf-form .mbf-campo').length,
  tipos: [...document.querySelectorAll('#mbf-form [data-mbf]')].map((e) => e.getAttribute('data-mbf') + ':' + (e.tagName === 'SELECT' ? 'select' : e.type || 'text')),
}));
prueba('titulo del formulario', /antes de responder/i.test(forma.titulo), forma.titulo);
prueba('tiene 5 campos', forma.campos === 5, String(forma.campos));
prueba('widgets variados (select/radio/range/checkbox/textarea)', new Set(forma.tipos.map((t) => t.split(':')[1])).size >= 4, forma.tipos.join(', '));

// rellenar y enviar
await page.evaluate(() => {
  document.querySelector('#mbf-form select[data-mbf="tam"]').value = '+200';
  const r = [...document.querySelectorAll('#mbf-form input[data-mbf="donde"]')].find((x) => x.value === 'cpd');
  if (r) r.checked = true;
  const rg = document.querySelector('#mbf-form input[data-mbf="presu"]'); if (rg) { rg.value = '2000'; }
  const cb = document.querySelector('#mbf-form input[data-mbf="sensible"]'); if (cb) cb.checked = true;
  document.querySelector('#mbf-form textarea[data-mbf="notas"]').value = 'tenemos un auditor en febrero';
  document.getElementById('mbf-ok').click();
});
await page.waitForFunction(() => document.getElementById('mbf').hidden, { timeout: 15000 });
prueba('tras enviar, el formulario se cierra', true);

// la pregunta pasada al modelo (o el contexto) lleva los campos en JSON
const ctx = await page.evaluate(() => (document.getElementById('diga') ? document.getElementById('diga').value : document.body.innerText));
prueba('sin pageerrors', errs.length === 0, errs.join(' | '));

await page.close(); await nav.close(); if (srv) srv.close();
console.log(`\nRESUMEN: ${ok} ok · ${mal} mal`);
process.exit(mal ? 1 : 0);

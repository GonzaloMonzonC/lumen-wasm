// Banco de CONFLICTOS (17-dic-2026). Dos fases:
//   1) determinista (sin cuota): rag:query del wasm (el mismo device que voz.m) ->
//      ¿el doc NUEVO (la verdad de hoy) entra en el top-4?
//   2) --modelo: pregunta a la demo de PRODUCCION (puppeteer) y juzga ok/mal.
//   node corpus/_t_conflictos.mjs [--modelo]
import fs from 'fs';
import { readFileSync } from 'fs';

const TODOS = JSON.parse(readFileSync('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/corpus/conflictos.json', 'utf8')).casos;
const SOLO = (process.argv.find((x) => x.startsWith('--solo=')) || '').split('=')[1] || '';
const CASOS = SOLO ? TODOS.filter((c) => c.id === SOLO) : TODOS;
const CON_MODELO = process.argv.includes('--modelo');

// normaliza para comparar (minúsculas, sin acentos, espacios simples)
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

/* ---------- fase 1: determinista (rag:query en wasm) ---------- */
const { default: init, m_compile, m_execute_async } = await import('../npm/pkg/lumen_mlight.js');
await init({ module_or_path: readFileSync('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/npm/pkg/lumen_mlight_bg.wasm') });
const corpus = JSON.parse(fs.readFileSync('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const RUTINA = 'CONFLICTO ; banco de conflictos\n S R=$DEVICE("rag:query",$G(^T("q")),,4,,0)\n S ^T("r")=R\n Q';
const comp = m_compile('D ^CONFLICTO');

async function ragIds(q) {
  const g = [...base, { ns: 'T', subs: ['q'], value: q }];
  const r = JSON.parse(await m_execute_async(comp, JSON.stringify(g), JSON.stringify({ CONFLICTO: RUTINA }), async () => 'NADA', null));
  const gg = (r.globals || []).find((x) => x.ns === 'T' && x.subs && x.subs[0] === 'r');
  const raw = gg ? gg.value : '';
  return [...String(raw).matchAll(/— \[([^\]]+)\]/g)].map((m) => m[1]);
}

console.log('== fase 1: determinista (rag:query top-4, sin modelo) ==');
const resultados = [];
for (const c of CASOS) {
  const ids = await ragIds(c.q);
  const nuevos = [].concat(c.doc_nuevo || []);
  const hay = nuevos.length ? ids.some((id) => nuevos.some((d) => id.startsWith(d))) : null;
  const viejo = c.doc_viejo ? ids.some((id) => id.startsWith(c.doc_viejo)) : null;
  if (!c.control) {
    prueba(c.id + ': el doc NUEVO entra en el top-4', !!hay, 'ids=' + ids.join(','));
    console.log('        viejo_en_top4=' + viejo + ' · ids=' + ids.slice(0, 4).join(' · '));
  } else {
    console.log('  ctrl ' + c.id + ' · ids=' + ids.slice(0, 3).join(' · '));
  }
  resultados.push({ c, ids });
}

/* ---------- fase 2: con modelo contra produccion ---------- */
if (CON_MODELO) {
  const puppeteer = (await import('puppeteer-core')).default;
  const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const URL = 'https://lumen-wasm.cadences.app/demo/voz/?e2e=1';
  const nav = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
  const page = await nav.newPage();
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => /trozos de \d+ documentos/.test(document.querySelector('#meta').textContent), { timeout: 60000 });
  console.log('\n== fase 2: con modelo (demo en produccion) ==');
  for (const c of CASOS) {
    await page.evaluate(() => { document.querySelector('#resp').textContent = ''; document.querySelector('#via').textContent = ''; });
    await page.$eval('#dicho', (el, v) => { el.value = v; }, c.q);
    await page.click('#va');
    await page.waitForFunction(() => {
      const r = document.querySelector('#resp'); const v = document.querySelector('#via');
      return r && r.textContent.trim().length > 2 && v && /llamada/.test(v.textContent);
    }, { timeout: 120000 });
    const resp = await page.evaluate(() => (document.querySelector('#resp').innerText || document.querySelector('#resp').textContent || '').trim());
    // el modelo CITA la frase vieja corregida («decía …») y mete notas en (…): fuera para
    // juzgar en los POSITIVOS; en los controles (esperado no) se juzga el texto tal cual,
    // porque justo la frase buena suele venir entre comillas.
    const crudo = norm(resp);
    const n = c.esperado === 'no' ? crudo : crudo.replace(/«[^»]*»/g, ' ').replace(/\([^)]*\)/g, ' ');
    const tieneOk = c.ok.some((w) => n.includes(norm(w)));
    const malHit = c.mal.filter((w) => n.includes(norm(w)));
    prueba(c.id + ' [' + c.esperado + ']', tieneOk && malHit.length === 0, 'ok=' + tieneOk + ' mal=' + malHit.join(',') + ' · ' + norm(resp).slice(0, 200));
  }
  await nav.close();
}

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
process.exit(mal ? 1 : 0);

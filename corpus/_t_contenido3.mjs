/* FASE 2 — mismo banco, ahora con el MODELO real de la cadena free.
   Por cada pregunta: se recuperan los trozos con el motor (como hace la rutina),
   se arma el mismo prompt y se comprueba si la respuesta CONTIENE el dato.
   Mide el conjunto: recuperación + prompt + modelo.                              */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { BANCO } from './banco_contenido.mjs';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const RUTINA = `T N Q,X S Q=$G(^T("q")) S X=$DEVICE("rag:query",Q,,4,,0) S ^T("out")=X Q`;
const NL = String.fromCharCode(10);

const CAB = {
  'Content-Type': 'application/json', 'Origin': 'https://lumen-wasm.cadences.app',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
  Accept: 'application/json, text/event-stream',
};
const HOST = 'https://cadences.app';

async function post(url, cuerpo, extra = {}) {
  const r = await fetch(url, { method: 'POST', headers: { ...CAB, ...extra }, body: JSON.stringify(cuerpo) });
  return r.text();
}

async function trozos(q) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^T'),
    JSON.stringify([...base, { ns: 'T', subs: ['q'], value: q }]), JSON.stringify({ T: RUTINA }), null, null));
  return (r.globals.find((x) => x.ns === 'T' && x.subs?.[0] === 'out') || {}).value || '';
}

const tok = JSON.parse(await post(HOST + '/api/session', {})).token;
let llamadas = 0;

async function responde(ctx, q) {
  const prompt = 'Responde en espanol, en una o dos frases, con los TROZOS. Si los trozos no responden la pregunta, dilo en media frase.'
    + ' TROZOS DEL RESTO DE LA DOCUMENTACION:' + ctx + ' PREGUNTA:' + q;
  const crudo = await post(HOST + '/api/ai-providers/chat-stream-demos', {
    email: 'ecos-free@cadences.ai', provider: 'openrouter',
    model: 'nvidia/nemotron-3-ultra-550b:free',
    messages: [{ role: 'user', content: String(prompt).replace(/^\[PASO:[A-Z]+\]/, '') }], max_tokens: 300, temperature: 0.2, freeOnly: true,
  }, { 'X-ECOS-Session': tok });
  llamadas++;
  let t = '';
  for (const l of crudo.split('\n')) {
    if (!l.startsWith('data: ')) continue;
    try { const d = JSON.parse(l.slice(6)); if (d.text) t += d.text; } catch {}
  }
  return t.trim();
}

let ok = 0;
const filas = [];
for (const b of BANCO) {
  const ctx = await trozos(b.q);
  let resp = '', err = '';
  try { resp = await responde(ctx, b.q); } catch (e) { err = String(e.message || e).slice(0, 60); }
  const limpio = resp.toLowerCase();
  // el dato puede venir con separador de miles o sin el
  const variantes = [b.dato.toLowerCase(), b.dato.replace(/\./g, '').toLowerCase()];
  const acierta = variantes.some((v) => limpio.includes(v));
  if (acierta) ok++;
  filas.push({ q: b.q, dato: b.dato, acierta, resp: resp.replace(/\s+/g, ' ').slice(0, 120), err });
}

for (const f of filas) {
  console.log((f.acierta ? ' ' : 'X'), f.q.slice(0, 40).padEnd(40), '| dato', f.dato.padEnd(10), '|', f.resp || f.err);
}
console.log('');
console.log('la respuesta CONTIENE el dato:', ok + '/' + BANCO.length, '(' + Math.round(ok / BANCO.length * 100) + '%)');
console.log('llamadas al modelo:', llamadas);

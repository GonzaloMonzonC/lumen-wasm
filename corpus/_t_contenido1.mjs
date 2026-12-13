/* FASE 1 — ¿recupera el documento correcto y el dato literal? Sin modelo: mide
   corpus + BM25. Es la parte que se puede medir sin gastar llamadas ni depender
   de que el modelo tenga el día bueno.                                          */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { BANCO } from './banco_contenido.mjs';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const RUTINA = `T N Q,X S Q=$G(^T("q")) S X=$DEVICE("rag:query",Q,,4,,0) S ^T("out")=X Q`;

async function recupera(q) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^T'),
    JSON.stringify([...base, { ns: 'T', subs: ['q'], value: q }]), JSON.stringify({ T: RUTINA }), null, null));
  const out = (r.globals.find((x) => x.ns === 'T' && x.subs?.[0] === 'out') || {}).value || '';
  const ids = [...out.matchAll(/\[([a-z0-9/_-]+#[0-9]+)\]/g)].map((x) => x[1]);
  return { ids, texto: out };
}

let docsOk = 0, datosOk = 0;
const fallos = [];
console.log('pregunta'.padEnd(44), 'esperado'.padEnd(34), 'trae');
for (const b of BANCO) {
  const { ids, texto } = await recupera(b.q);
  const validos = [b.doc, ...(b.alt || [])];
  const doc = ids.some((id) => validos.some((v) => id.startsWith(v + '#')));
  const dato = texto.toLowerCase().includes(b.dato.toLowerCase());
  if (doc) docsOk++;
  if (dato) datosOk++;
  if (!doc || !dato) fallos.push({ ...b, ids, doc, dato });
  console.log((doc ? ' ' : 'X'), b.q.slice(0, 42).padEnd(42), (b.doc + (b.alt ? ' (+alt)' : '')).padEnd(34),
    doc ? 'doc' : '--', dato ? 'dato' : '----', '|', ids[0] || '(nada)');
}
console.log('');
console.log('documento correcto en el top-4:', docsOk + '/' + BANCO.length);
console.log('dato literal en los trozos    :', datosOk + '/' + BANCO.length);
if (fallos.length) {
  console.log('\nFALLOS, uno a uno:');
  for (const f of fallos) {
    console.log(' - «' + f.q + '»');
    console.log('   esperaba', f.doc, '| dato:', JSON.stringify(f.dato));
    console.log('   trajo   ', f.ids.slice(0, 3).join(' , '));
    console.log('   doc:', f.doc ? 'si' : 'NO', '· dato:', f.dato ? 'si' : 'NO');
  }
}

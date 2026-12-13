/* FASE 1b — mismo banco, pero con un ENCABEZADO DE DATOS al principio de cada trozo.
   El device devuelve solo ~260 chars de cada trozo: si el número está al final, se
   pierde. Si va delante (extraído del propio trozo, no inventado), sobrevive.
   Esto es una SIMULACIÓN: no toca el corpus, solo mide si el arreglo serviría.     */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { BANCO } from './banco_contenido.mjs';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;

// datos que merece la pena rescatar: cifras con unidad o con ×
const RE_DATO = /(\d[\d.,]*\s*(?:ms|s\b|%|×|x\b|nodos|docs|documentos|devices|trozos|veces))|(\d+\s*×)/gi;
function encabezado(txt) {
  const vistos = new Set();
  for (const m of txt.matchAll(RE_DATO)) {
    const s = m[0].trim().replace(/\s+/g, ' ');
    if (s.length > 2) vistos.add(s);
  }
  const datos = [...vistos].slice(0, 6);
  return datos.length ? '[datos: ' + datos.join(' · ') + '] ' : '';
}

function conEncabezado(con) {
  return corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: encabezado(d.x) + d.x }));
}

const RUTINA = `T N Q,X S Q=$G(^T("q")) S X=$DEVICE("rag:query",Q,,4,,0) S ^T("out")=X Q`;

async function recupera(base, q) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^T'),
    JSON.stringify([...base, { ns: 'T', subs: ['q'], value: q }]), JSON.stringify({ T: RUTINA }), null, null));
  const out = (r.globals.find((x) => x.ns === 'T' && x.subs?.[0] === 'out') || {}).value || '';
  return { ids: [...out.matchAll(/\[([a-z0-9/_-]+#[0-9]+)\]/g)].map((x) => x[1]), texto: out };
}

const baseNormal = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const baseDatos = conEncabezado();

for (const [nombre, base] of [['SIN encabezado', baseNormal], ['CON encabezado', baseDatos]]) {
  let doc = 0, dato = 0;
  const fallan = [];
  for (const b of BANCO) {
    const { ids, texto } = await recupera(base, b.q);
    const validos = [b.doc, ...(b.alt || [])];
    const okDoc = ids.some((id) => validos.some((v) => id.startsWith(v + '#')));
    const okDato = texto.toLowerCase().includes(b.dato.toLowerCase());
    if (okDoc) doc++;
    if (okDato) dato++;
    if (!okDato) fallan.push(b.q);
  }
  console.log(nombre.padEnd(16), 'doc', doc + '/' + BANCO.length, '| dato', dato + '/' + BANCO.length,
    fallan.length ? '| sin dato: ' + fallan.join(' ; ') : '');
}

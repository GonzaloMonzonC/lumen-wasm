/* ¿Reglas o RAG de intenciones? Se miden las dos y se comparan sobre el MISMO banco.
   RAG: segunda instancia del wasm con un corpus de ejemplos de pregunta; se pide
   rag:query y gana la familia del mejor trozo (con su score).
   REGLAS: palabras clave, en el orden en que las escribiría en M.                  */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { BANCO } from './banco_intenciones.mjs';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const INT = JSON.parse(readFileSync(RAIZ + 'demo/voz/intenciones.json', 'utf8'));

// corpus de intenciones: cada ejemplo es un doc, con la familia delante y sus sinonimos
const docs = [];
for (const [fam, ejemplos] of Object.entries(INT.familias)) {
  ejemplos.forEach((ej, i) => {
    docs.push({
      id: 'intent/' + fam + '#' + i,
      x: 'INTENCION ' + fam + '. ' + INT.sinonimos[fam] + '. ' + ej,
    });
  });
}
const base = docs.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));

const RUTINA = `T ; busca la intencion y devuelve el top-k crudo
 N Q,X
 S Q=$G(^T("q"))
 S X=$DEVICE("rag:query",Q,,3,,0)
 S ^T("out")=X Q`;

async function rag(q) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const g = [...base, { ns: 'T', subs: ['q'], value: q }];
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^T'), JSON.stringify(g),
    JSON.stringify({ T: RUTINA }), null, null));
  const out = (r.globals.find((x) => x.ns === 'T' && x.subs?.[0] === 'out') || {}).value || '';
  // primera linea: "— [intent/fam#0] (s=1.23) ..."
  const m1 = out.match(/\[intent\/([a-z]+)#/);
  const score = out.match(/\(s=([\d.]+)\)/);
  return { fam: m1 ? m1[1] : '(nada)', score: score ? Number(score[1]) : 0, crudo: out };
}

const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function reglas(q) {
  const t = norm(q);
  // el orden importa: lo mas especifico primero
  if (/\b(diferencia|mejor|peor|frente a|comparado|ventaja|versus)\b/.test(t)) return 'comparacion';
  if (/\b(te parece|opinas|crees|merece la pena|buena idea|convence|recomendarias)\b/.test(t)) return 'opinion';
  if (/\b(como|pasos|procedimiento|manera)\b/.test(t)) return 'procedimiento';
  if (/\b(cuantos|cuantas|cuanto|cuanta|cifra|tarda|pesa|mide|numero)\b/.test(t)) return 'dato';
  if (/\b(que es|en que consiste|explicame|significa|define|a que se dedica)\b/.test(t)) return 'definicion';
  return 'fueracorpus';
}

const filas = [];
for (const { q, fam } of BANCO) {
  const r = await rag(q);
  const reg = reglas(q);
  filas.push({ q, esperada: fam, rag: r.fam, score: r.score, reglas: reg });
}

const aciertoRag = filas.filter((f) => f.rag === f.esperada).length;
const aciertoReg = filas.filter((f) => f.reglas === f.esperada).length;

console.log('pregunta'.padEnd(46), 'esperada'.padEnd(13), 'rag'.padEnd(13), 's', ' reglas');
for (const f of filas) {
  const okR = f.rag === f.esperada ? ' ' : 'X';
  const okG = f.reglas === f.esperada ? ' ' : 'X';
  console.log(okR, f.q.slice(0, 44).padEnd(44), f.esperada.padEnd(13), f.rag.padEnd(13),
    String(f.score.toFixed(2)).padEnd(5), okG, f.reglas);
}
console.log('');
console.log('RAG de intenciones:', aciertoRag + '/' + filas.length, '(' + Math.round(aciertoRag / filas.length * 100) + '%)');
console.log('REGLAS            :', aciertoReg + '/' + filas.length, '(' + Math.round(aciertoReg / filas.length * 100) + '%)');

// McNemar: casos donde discrepan
let soloRag = 0, soloReg = 0;
for (const f of filas) {
  const r = f.rag === f.esperada, g = f.reglas === f.esperada;
  if (r && !g) soloRag++;
  if (g && !r) soloReg++;
}
console.log('discrepan -> solo RAG acierta:', soloRag, '| solo REGLAS acierta:', soloReg);

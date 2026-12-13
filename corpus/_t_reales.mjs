/* Mismo experimento con PREGUNTAS REALES de la sesión: fuera de mi distribución.
   Aquí es donde un banco hecho por mí se queda corto y se ve la verdad.           */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const INT = JSON.parse(readFileSync(RAIZ + 'demo/voz/intenciones.json', 'utf8'));

const docs = [];
for (const [fam, ejemplos] of Object.entries(INT.familias)) {
  ejemplos.forEach((ej, i) => docs.push({
    id: 'intent/' + fam + '#' + i,
    x: 'INTENCION ' + fam + '. ' + INT.sinonimos[fam] + '. ' + ej,
  }));
}
const base = docs.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const RUTINA = `T N Q,X S Q=$G(^T("q")) S X=$DEVICE("rag:query",Q,,3,,0) S ^T("out")=X Q`;

async function rag(q) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^T'),
    JSON.stringify([...base, { ns: 'T', subs: ['q'], value: q }]), JSON.stringify({ T: RUTINA }), null, null));
  const out = (r.globals.find((x) => x.ns === 'T' && x.subs?.[0] === 'out') || {}).value || '';
  const m1 = out.match(/\[intent\/([a-z]+)#/);
  const sc = out.match(/\(s=([\d.]+)\)/);
  return { fam: m1 ? m1[1] : '(nada)', score: sc ? Number(sc[1]) : 0 };
}

const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function reglas(q) {
  const t = norm(q);
  if (/\b(diferencia|mejor|peor|frente a|comparado|ventaja|versus)\b/.test(t)) return 'comparacion';
  if (/\b(te parece|opinas|crees|merece la pena|buena idea|convince|recomendarias)\b/.test(t)) return 'opinion';
  if (/\b(como|pasos|procedimiento|manera)\b/.test(t)) return 'procedimiento';
  if (/\b(cuantos|cuantas|cuanto|cuanta|cifra|tarda|pesa|mide|numero)\b/.test(t)) return 'dato';
  if (/\b(que es|en que consiste|explicame|significa|define|a que se dedica)\b/.test(t)) return 'definicion';
  return 'fueracorpus';
}

// preguntas REALES (transcritas de la sesión), con la familia que yo habría esperado
const REALES = [
  { q: 'háblame de un chiste', fam: 'fueracorpus' },
  { q: 'realmente no sabes lo que es lumen protocol', fam: 'definicion' },
  { q: 'qué es el digest recalculable', fam: 'definicion' },
  { q: 'y para que sirve eso', fam: 'seguimiento' },      // <- familia que NO existe
  { q: 'háblame de Lumen', fam: 'definicion' },
  { q: 'háblame sobre las virtudes de Lumen en flotas de barcos', fam: 'opinion' },
  { q: 'que es un digest', fam: 'definicion' },
  { q: 'como se detecta una replica divergente', fam: 'procedimiento' },
  { q: 'cuanto tarda el motor', fam: 'dato' },
  { q: 'dame una receta de tortilla', fam: 'fueracorpus' },
];

let okR = 0, okG = 0;
console.log('pregunta'.padEnd(50), 'esperada'.padEnd(14), 'rag'.padEnd(14), 's', ' reglas');
for (const { q, fam } of REALES) {
  const r = await rag(q);
  const g = reglas(q);
  if (r.fam === fam) okR++;
  if (g === fam) okG++;
  console.log((r.fam === fam ? ' ' : 'X'), q.slice(0, 48).padEnd(48), fam.padEnd(14),
    r.fam.padEnd(14), String(r.score.toFixed(2)).padEnd(5), (g === fam ? ' ' : 'X'), g);
}
console.log('');
console.log('RAG   :', okR + '/' + REALES.length);
console.log('REGLAS:', okG + '/' + REALES.length);

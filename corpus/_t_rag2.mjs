import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const g = JSON.stringify(corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x })));
const porId = new Map(corpus.map((d) => [d.id, d]));

const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });

for (const q of ['que es lumen protocol', 'realmente no sabes lo que es lumen protocol', 'hablame de Lumen', 'oye hablame de Lumen', 'que es LUMEN', 'digest recalculable', 'como se detecta una replica divergente']) {
  const prog = 'W $DEVICE("rag:query","' + q + '",,6,,0),!';
  const out = m.m_execute(m.m_compile(prog), g).toString();
  const filas = [];
  for (const l of out.split('\n')) {
    const mm = l.match(/^\u2014\s+\[([^\]]+)\]\s+\(s=([\d.]+)\)\s*(.*)$/);
    if (mm) filas.push({ id: mm[1], s: parseFloat(mm[2]), x: mm[3] });
  }
  // dedupe por documento: un trozo por documento, como mucho
  const vistos = new Set();
  const dedup = filas.filter((f) => {
    const doc = f.id.split('#')[0];
    if (vistos.has(doc)) return false;
    vistos.add(doc); return true;
  });
  console.log('\n== ' + q);
  for (const f of dedup.slice(0, 4)) {
    console.log('  ' + f.s.toFixed(2) + '  ' + f.id.padEnd(42) + ' | ' + f.x.slice(0, 80).replace(/\s+/g, ' '));
  }
}

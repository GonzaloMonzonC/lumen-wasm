// ¿Trunca el device lo que devuelve? Medir el largo de cada trozo en la respuesta.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const RUTINA = `T N Q,X S Q=$G(^T("q")) S X=$DEVICE("rag:query",Q,,2,,0) S ^T("out")=X Q`;

console.log('docs con mlight en el id:', corpus.filter((d) => d.id.includes('mlight')).map((d) => d.id).slice(0, 4));

for (const q of ['cuántos devices tiene el motor', 'cuánto tarda el motor en el navegador']) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^T'),
    JSON.stringify([...base, { ns: 'T', subs: ['q'], value: q }]), JSON.stringify({ T: RUTINA }), null, null));
  const out = (r.globals.find((x) => x.ns === 'T' && x.subs?.[0] === 'out') || {}).value || '';
  console.log('\n== «' + q + '» -> respuesta de', out.length, 'chars');
  for (const linea of out.split('\n').filter(Boolean)) {
    const id = (linea.match(/\[([^\]]+)\]/) || [])[1] || '?';
    const original = (corpus.find((d) => d.id === id) || {}).x || '';
    console.log('  ', id.padEnd(38), 'devuelto', String(linea.length).padStart(4), 'chars | original', String(original.length).padStart(4),
      '| el dato esta en el original:', original.includes(q.includes('devices') ? '92' : '11 ms'));
  }
}

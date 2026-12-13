// ¿El fallo es de recuperación o del modelo? Mira qué trozos trae cada pregunta.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const R = 'T N Q,X S Q=$G(^T("q")) S X=$DEVICE("rag:query",Q,,4,,0) S ^T("out")=X Q';

const QS = ['cómo se autentica un nodo', 'esto cumple el RGPD', 'en qué se diferencia de LangChain',
  'qué cifrado usáis', 'habéis auditado el código', 'cuánto se tarda en implantar esto en un cliente'];

for (const q of QS) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^T'),
    JSON.stringify([...base, { ns: 'T', subs: ['q'], value: q }]), JSON.stringify({ T: R }), null, null));
  const txt = (r.globals.find((x) => x.ns === 'T' && x.subs?.[0] === 'out') || {}).value || '';
  const ids = txt.split('\n').filter(Boolean).map((l) => l.replace('— [', '').split(']')[0]);
  console.log(q.padEnd(46) + ' -> ' + (ids.length ? ids.join(' | ') : '(NADA)'));
}

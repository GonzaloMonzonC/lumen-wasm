import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const rutina = readFileSync(RAIZ + 'demo/voz/voz.m', 'utf8').replace(/\r/g, '');
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const v = (g, k) => (g.find((x) => x.ns === 'VOZ' && x.subs?.[0] === k) || {}).value ?? '';

async function corre(pregunta, extra, cb) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const globals = [...base, { ns: 'VOZ', subs: ['in'], value: pregunta },
    { ns: 'VOZ', subs: ['gen'], value: '0' }, ...extra];
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^VOZ'),
    JSON.stringify(globals), JSON.stringify({ VOZ: rutina }), cb, null));
  return { via: v(r.globals, 'via'), out: v(r.globals, 'out'), tono: v(r.globals, 'tono'), error: r.error };
}

const focoTxt = '[protocol/digest-recalculable] Digest recalculable: detecta que dos replicas materializaron distinto. Se recalcula la huella y se compara.';
let prompt = '';
const conFoco = await corre('y como se compara', [
  { ns: 'VOZ', subs: ['focotxt'], value: focoTxt },
  { ns: 'VOZ', subs: ['focon'], value: '1' },
], async (id, p, m2, pr) => { prompt = String(pr); return 'TONO: serio\nSe recalcula la huella y se compara.'; });

console.log('con foco ->', { via: conFoco.via, tono: String(conFoco.tono).trim(), error: conFoco.error });
console.log('  prompt lleva FOCO:', prompt.includes('DOCUMENTOS EN FOCO (1)'));
console.log('  prompt lleva el texto:', prompt.includes('Se recalcula la huella'));
console.log('  prompt pide prioridad:', prompt.includes('responde con ellos primero'));
console.log('  se pronuncia sin el TONO:', JSON.stringify(String(conFoco.out).slice(0, 50)));

const sinFoco = await corre('y como se compara', [], async () => 'TONO: neutral\nSin foco.');
console.log('sin foco ->', { via: sinFoco.via, error: sinFoco.error });

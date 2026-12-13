import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const rutina = readFileSync(RAIZ + 'demo/voz/voz.m', 'utf8').replace(/\r/g, '');
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));

const v = (g, k) => (g.find((x) => x.ns === 'VOZ' && x.subs?.[0] === k) || {}).value ?? '';

async function turno(pregunta, memoria, prompts) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const globals = [...base, { ns: 'VOZ', subs: ['in'], value: pregunta },
    { ns: 'VOZ', subs: ['gen'], value: '0' }, ...memoria];
  const cb = async (id, prov, model, prompt) => {
    prompts.push(String(prompt));
    return 'TONO: entusiasta\nRESPUESTA a: ' + pregunta;
  };
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^VOZ'),
    JSON.stringify(globals), JSON.stringify({ VOZ: rutina }), cb, null));
  const g = r.globals;
  return {
    out: v(g, 'out'), tono: v(g, 'tono'), via: v(g, 'via'), turno: v(g, 'turno'),
    hist: v(g, 'hist'), error: r.error,
    memoria: g.filter((x) => x.ns === 'VOZ' && ['hist', 'turno'].includes(x.subs?.[0])),
  };
}

const prompts = [];
const t1 = await turno('que es el digest recalculable', [], prompts);
console.log('turno 1:', { via: t1.via, tono: t1.tono, turno: t1.turno, out: String(t1.out).slice(0, 40), error: t1.error });
console.log('  hist:', String(t1.hist).replace(/\n/g, ' | ').slice(0, 90));

const t2 = await turno('y para que sirve eso', t1.memoria, prompts);
console.log('turno 2:', { via: t2.via, tono: t2.tono, turno: t2.turno, error: t2.error });
const p2 = prompts[prompts.length - 1] || '';
console.log('  el 2º prompt lleva HISTORIAL:', p2.includes('HISTORIAL DE LA CONVERSACION'));
console.log('  el 2º prompt lleva el turno 1:', p2.includes('U: que es el digest recalculable'));
console.log('  tono separado de la respuesta:', JSON.stringify(String(t2.out).slice(0, 45)));

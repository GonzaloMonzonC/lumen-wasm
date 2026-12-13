// Prueba del motor: RAG + regla + cesión, en una sola rutina M, sin navegador.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const rutina = readFileSync(RAIZ + 'demo/voz/voz.m', 'utf8').replace(/\r/g, '');
const rutinas = JSON.stringify({ VOZ: rutina });
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const globalsBase = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));

async function instancia() {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  return m;
}

const buscar = (globals, ns, clave) =>
  (globals.find((g) => g.ns === ns && g.subs?.[0] === clave) || {}).value;

async function pregunta(q, respuestaModelo) {
  const m = await instancia();
  let globals = [...globalsBase, { ns: 'VOZ', subs: ['in'], value: q }];
  const comp = m.m_compile('D ^VOZ');
  const pasos = [];
  let vioContexto = null;
  const cb = async (id, prov, model, prompt, system) => {
    pasos.push('llm');
    vioContexto = String(prompt || '').includes('TROZOS:') && String(prompt || '').includes('[adr') || String(prompt||'').includes('[');
    if (respuestaModelo === null) throw new Error('modelo caido');
    return respuestaModelo(prompt);
  };
  const r = JSON.parse(await m.m_execute_async(comp, JSON.stringify(globals), rutinas, cb, null));
  globals = r.globals || globals;
  return {
    error: r.error,
    out: buscar(globals, 'VOZ', 'out'),
    via: buscar(globals, 'VOZ', 'via'),
    ctx: (buscar(globals, 'VOZ', 'ctx') || '').split('\n').filter(Boolean).length,
    pasos,
    vioContexto,
  };
}

const casos = [
  ['hablame de Lumen', (p) => 'RESUMEN: ' + p.slice(0,40)],
  ['precio del envio', () => 'no deberia llamarse'],
  ['como se detecta una replica divergente', (p) => 'MOCK: ' + (p.includes('[adr') || p.includes('[') ? 'con-contexto' : 'sin-contexto')],
  ['que es el digest recalculable', () => null],   // modelo caido
  ['xyzzy plugh foobar', () => 'no deberia llamarse'],
];
for (const [q, modelo] of casos) {
  const r = await pregunta(q, modelo);
  console.log(
    `${q.padEnd(42)} via=${String(r.via).padEnd(15)} ctx=${String(r.ctx).padEnd(3)} pasos=${r.pasos.join(',').padEnd(10)} out="${String(r.out).slice(0, 70)}"${r.error ? ' ERROR=' + r.error : ''}`
  );
}

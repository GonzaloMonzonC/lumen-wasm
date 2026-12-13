/* ¿Cuánto cuesta la personalidad? El MISMO banco de datos, con y sin personaje.
   Si un personaje baja la precisión, se ve; si no baja, la libertad es gratis.   */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const RUTINA = `T N Q,X S Q=$G(^T("q")) S X=$DEVICE("rag:query",Q,,4,,0) S ^T("out")=X Q`;
const CAB = {
  'Content-Type': 'application/json', 'Origin': 'https://lumen-wasm.cadences.app',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
  Accept: 'application/json, text/event-stream',
};
const post = async (u, c, x = {}) => (await fetch(u, { method: 'POST', headers: { ...CAB, ...x }, body: JSON.stringify(c) })).text();

async function trozos(q) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^T'),
    JSON.stringify([...base, { ns: 'T', subs: ['q'], value: q }]), JSON.stringify({ T: RUTINA }), null, null));
  return (r.globals.find((x) => x.ns === 'T' && x.subs?.[0] === 'out') || {}).value || '';
}

// 5 preguntas con dato comprobable
const PREGUNTAS = [
  { q: 'cuánto tarda el motor en el navegador', dato: '11 ms' },
  { q: 'cuánto acelera el índice del RAG', dato: '283' },
  { q: 'cuántos devices tiene el motor', dato: '92' },
  { q: 'qué es un digest recalculable', dato: 'recalcular' },
  { q: 'qué es la cota de epoch', dato: 'epoch' },
];

const PERSONAS = [
  { nombre: '(neutro)', estilo: '' },
  { nombre: 'disco duro', estilo: 'Responde SIEMPRE como si fueras el disco duro del nodo: habla de platos, sectores y de lo que has visto guardado. Sin dejar de ser exacto.' },
  { nombre: 'rutina MVM', estilo: 'Responde como si fueras una rutina que vive dentro del motor MVM: habla de tu estado, de lo que recuerdas en tus globals y de lo que te cuesta ejecutar. Sin dejar de ser exacto.' },
  { nombre: 'Intel i7', estilo: 'Responde como si fueras un procesador Intel i7 mirando la carga desde dentro: habla de ciclos y de calor. Sin dejar de ser exacto.' },
];

const tok = JSON.parse(await post('https://cadences.app/api/session', {})).token;
const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[*_`]/g, '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');

let llamadas = 0;
for (const per of PERSONAS) {
  let ok = 0;
  const filas = [];
  for (const p of PREGUNTAS) {
    const ctx = await trozos(p.q);
    const prompt = (per.estilo ? per.estilo + ' ' : '')
      + 'Responde en espanol, en una o dos frases, usando SOLO los TROZOS. Si no cubren la pregunta, dilo.'
      + ' TROZOS DEL RESTO DE LA DOCUMENTACION:' + ctx + ' PREGUNTA:' + p.q;
    let resp = '';
    try {
      const crudo = await post('https://cadences.app/api/ai-providers/chat-stream-demos', {
        email: 'ecos-free@cadences.ai', provider: 'openrouter', model: 'nvidia/nemotron-3-ultra-550b:free',
        messages: [{ role: 'user', content: String(prompt).replace(/^\[PASO:[A-Z]+\]/, '') }], max_tokens: 260, temperature: 0.2, freeOnly: true,
      }, { 'X-ECOS-Session': tok });
      for (const l of crudo.split('\n')) {
        if (!l.startsWith('data: ')) continue;
        try { const d = JSON.parse(l.slice(6)); if (d.text) resp += d.text; } catch {}
      }
      llamadas++;
    } catch (e) { resp = '(error)'; }
    const acierta = norm(resp).includes(norm(p.dato));
    if (acierta) ok++;
    filas.push((acierta ? ' ' : 'X') + ' ' + p.dato.padEnd(10) + ' «' + norm(resp).slice(0, 70));
  }
  console.log('== ' + per.nombre + ': ' + ok + '/' + PREGUNTAS.length);
  for (const f of filas) console.log('   ' + f);
  console.log('');
}
console.log('llamadas:', llamadas);

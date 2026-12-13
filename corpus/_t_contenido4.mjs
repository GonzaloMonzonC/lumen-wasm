// Los dos casos que el comprobador marcó y la respuesta SÍ traía: normalizar y repetir.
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

const tok = JSON.parse(await post('https://cadences.app/api/session', {})).token;
// normaliza: minusculas, sin acentos, sin NBSP, sin markdown, espacios simples
const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[*_`]/g, '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');

const CASOS = [
  { q: 'cuánto acelera tener índice en el RAG', dato: '283' },
  { q: 'cuánto tarda el motor en el navegador', dato: '11 ms' },
  { q: 'cuántos devices tiene el motor', dato: '92' },
];

for (const c of CASOS) {
  const ctx = await trozos(c.q);
  const prompt = 'Responde en espanol, en una o dos frases, con los TROZOS. TROZOS DEL RESTO DE LA DOCUMENTACION:'
    + ctx + ' PREGUNTA:' + c.q;
  const crudo = await post('https://cadences.app/api/ai-providers/chat-stream-demos', {
    email: 'ecos-free@cadences.ai', provider: 'openrouter', model: 'nvidia/nemotron-3-ultra-550b:free',
    messages: [{ role: 'user', content: String(prompt).replace(/^\[PASO:[A-Z]+\]/, '') }], max_tokens: 300, temperature: 0.2, freeOnly: true,
  }, { 'X-ECOS-Session': tok });
  let t = '';
  for (const l of crudo.split('\n')) {
    if (!l.startsWith('data: ')) continue;
    try { const d = JSON.parse(l.slice(6)); if (d.text) t += d.text; } catch {}
  }
  const n = norm(t);
  const variantes = [norm(c.dato), norm(c.dato).replace(/\./g, '')];
  console.log((variantes.some((v) => n.includes(v)) ? 'PASA' : 'FALLA'), '«' + c.q + '» | dato', JSON.stringify(c.dato));
  console.log('   respuesta normalizada:', n.slice(0, 150));
}

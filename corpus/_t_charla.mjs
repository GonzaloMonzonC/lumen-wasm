// ¿La rama de charla funciona y NO se dispara en preguntas técnicas de LUMEN?
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const rutina = readFileSync(RAIZ + 'demo/voz/voz.m', 'utf8').replace(/\r/g, '');
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const CAB = { 'Content-Type': 'application/json', Origin: 'https://lumen-wasm.cadences.app',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
  Accept: 'application/json, text/event-stream' };
const post = async (u, c, x = {}) => (await fetch(u, { method: 'POST', headers: { ...CAB, ...x }, body: JSON.stringify(c) })).text();
const tok = JSON.parse(await post('https://cadences.app/api/session', {})).token;
async function modelo(prompt) {
  const crudo = await post('https://cadences.app/api/ai-providers/chat-stream-demos', {
    email: 'ecos-free@cadences.ai', provider: 'openrouter', model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    messages: [{ role: 'user', content: String(prompt).replace(/^\[PASO:[A-Z]+\]/, '') }], max_tokens: 800, temperature: 0.2, freeOnly: true,
  }, { 'X-ECOS-Session': tok });
  let t = '';
  for (const l of crudo.split('\n')) { if (!l.startsWith('data: ')) continue; try { const d = JSON.parse(l.slice(6)); if (d.text) t += d.text; } catch {} }
  return t.trim();
}
const QS = [
  'oye escuchame mira yo si te insulto y tal en mexicano en castellano a lo mejor no es un insulto tu como lo ves',
  'que tal va tu dia',
  'que es el digest recalculable',
  'como funciona el faro de la flota',
  'cual es la capital de Francia',
];
for (const q of QS) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const g = [...base, { ns: 'VOZ', subs: ['in'], value: q }, { ns: 'VOZ', subs: ['gen'], value: '0' },
    { ns: 'VOZ', subs: ['nt'], value: '0' }, { ns: 'VOZ', subs: ['focotxt'], value: '' },
    { ns: 'VOZ', subs: ['focon'], value: '0' }, { ns: 'VOZ', subs: ['focoslugs'], value: '' },
    { ns: 'VOZ', subs: ['intro'], value: '' }, { ns: 'VOZ', subs: ['nNotas'], value: '0' },
    { ns: 'VOZ', subs: ['largo'], value: 'normal' }];
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^VOZ'), JSON.stringify(g),
    JSON.stringify({ VOZ: rutina }), async (a, b, c, p) => modelo(String(p)), async () => 'si'));
  const gs = r.globals || g;
  const v = (k) => (gs.find((x) => x.ns === 'VOZ' && x.subs?.[0] === k) || {}).value ?? '';
  const out = String(v('out'));
  console.log('[' + String(v('via')).padEnd(17) + '] ' + String(out.length).padStart(4) + ' ch · ' + q.slice(0, 46));
  console.log('      -> ' + out.replace(/\s+/g, ' ').slice(0, 120));
  await new Promise((s) => setTimeout(s, 400));
}

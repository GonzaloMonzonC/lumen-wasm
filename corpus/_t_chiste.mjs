// Reproduce el caso que falló: 4 documentos en foco + una pregunta fuera del corpus.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const rutina = readFileSync(RAIZ + 'demo/voz/voz.m', 'utf8').replace(/\r/g, '');
const rutinas = JSON.stringify({ VOZ: rutina });
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));

const FOCO = ['protocol/devices-catalogo', 'adr/adr-006-faro-foro',
              'research/democratizacion-lumen-home-radio', 'adr/adr-004-descubrimiento'];

function textoFoco() {                       // igual que el host
  const partes = [];
  for (const slug of FOCO) {
    const docs = corpus.filter((d) => d.id.split('#')[0] === slug).slice(0, 2);
    if (!docs.length) continue;
    const limpio = docs.map((d) => d.x).join(' ').replace(/\s*\|\s*/g, ' · ').replace(/\s+/g, ' ');
    partes.push('[' + slug + '] ' + limpio.slice(0, 450));
  }
  return { txt: partes.join('\n\n').slice(0, 900), n: partes.length };
}

const v = (gs, k) => (gs.find((g) => g.ns === 'VOZ' && g.subs?.[0] === k) || {}).value;

async function pregunta(q, modelo, focoTxt) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const globals = [...base, { ns: 'VOZ', subs: ['in'], value: q }, { ns: 'VOZ', subs: ['gen'], value: '0' },
    { ns: 'VOZ', subs: ['focotxt'], value: focoTxt.txt }, { ns: 'VOZ', subs: ['focon'], value: String(focoTxt.n) },
    { ns: 'VOZ', subs: ['hist'], value: '' }, { ns: 'VOZ', subs: ['intro'], value: '' }];
  let llamadas = 0; let promptVisto = '';
  const cb = async (id, prov, model, prompt) => { llamadas++; promptVisto = String(prompt); return modelo(String(prompt)); };
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^VOZ'), JSON.stringify(globals), rutinas, cb, null));
  const gs = r.globals || globals;
  return { error: r.error, out: v(gs, 'out'), via: v(gs, 'via'), ctx: v(gs, 'ctx'), llamadas, prompt: promptVisto };
}

const F = textoFoco();
console.log('foco:', F.n, 'documentos ·', F.txt.length, 'caracteres\n');

// A) el caso que falló: pregunta fuera del corpus CON foco puesto
const a = await pregunta('hablame de un chiste', () => 'NO DEBERIA LLAMARSE', F);
console.log('A) "hablame de un chiste" con foco');
console.log('   via:', a.via, '| llamadas al modelo:', a.llamadas);
console.log('   out:', String(a.out).slice(0, 130));

// A2) el caso real: el host la marca GENERICA por el verbo "hablame"
const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
let llam2 = 0;
const g2 = [...base, { ns: 'VOZ', subs: ['in'], value: 'hablame de un chiste' },
  { ns: 'VOZ', subs: ['gen'], value: '1' }, { ns: 'VOZ', subs: ['focotxt'], value: F.txt },
  { ns: 'VOZ', subs: ['focon'], value: String(F.n) }];
const r2 = JSON.parse(await m.m_execute_async(m.m_compile('D ^VOZ'), JSON.stringify(g2), rutinas,
  async () => { llam2++; return 'x'; }, null));
const gs2 = r2.globals || g2;
console.log("");
console.log('A2) "hablame de un chiste" marcado GENERICO');
console.log('   via:', v(gs2, 'via'), '| llamadas:', llam2);
console.log('   out:', String(v(gs2, 'out')).slice(0, 110));

// B) pregunta del corpus con foco
const b = await pregunta('que es un digest recalculable', (p) => 'TONO: serio\nEl digest es una huella que se recalcula.', F);
console.log('\nB) pregunta con respuesta en el corpus, con foco');
console.log('   via:', b.via, '| error:', b.error, '| llamadas:', b.llamadas, '| prompt', b.prompt.length, 'chars');
console.log('   out:', String(b.out).slice(0, 90));

// C) un modelo flojo que devuelve el prompt entero
const c = await pregunta('que es un digest recalculable', (p) => p, F);
console.log('\nC) modelo que hace ECO del prompt');
console.log('   via:', c.via, '| error:', c.error);
console.log('   out:', String(c.out).slice(0, 120));

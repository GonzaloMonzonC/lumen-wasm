// ¿La memoria elige los turnos PERTINENTES o los últimos sin más?
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const rutina = readFileSync(RAIZ + 'demo/voz/voz.m', 'utf8').replace(/\r/g, '');
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));

// conversación: 5 turnos de flores, luego 3 de otra cosa (los últimos son de PDB)
const TURNOS = [
  { u: 'que flores aguantan el sol', a: 'Los geranios y la lavanda aguantan sol directo.' },
  { u: 'y las flores de sombra', a: 'Las hortensias y los helechos prefieren sombra.' },
  { u: 'cuando riego las flores', a: 'Riega por la mañana temprano, cada dos días.' },
  { u: 'que abono para flores', a: 'Un abono líquido cada quince días en primavera.' },
  { u: 'las flores se me secan', a: 'Suele ser exceso de riego o falta de drenaje.' },
  { u: 'que es un digest', a: 'Un valor que se recalcula desde cero.' },
  { u: 'que es la PDB', a: 'Una base jerárquica sobre SQLite.' },
  { u: 'y el epoch', a: 'Un sello que impide estados irreversibles.' },
];

const Q = process.argv[2] || 'que flores aguantan mejor el sol y el calor';

const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
const g = [...base,
  { ns: 'VOZ', subs: ['in'], value: Q }, { ns: 'VOZ', subs: ['gen'], value: '0' },
  { ns: 'VOZ', subs: ['nt'], value: String(TURNOS.length) },
  ...TURNOS.flatMap((t, i) => ([
    { ns: 'VOZ', subs: ['turno', String(i + 1), 'u'], value: t.u },
    { ns: 'VOZ', subs: ['turno', String(i + 1), 'a'], value: t.a }])),
  { ns: 'VOZ', subs: ['focotxt'], value: '' }, { ns: 'VOZ', subs: ['focon'], value: '0' },
  { ns: 'VOZ', subs: ['focoslugs'], value: '' }, { ns: 'VOZ', subs: ['intro'], value: '' },
  { ns: 'VOZ', subs: ['nNotas'], value: '0' }];

let prompt = '';
const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^VOZ'), JSON.stringify(g),
  JSON.stringify({ VOZ: rutina }), async (a, b, c, p) => { prompt = String(p); return 'TONO: neutral' + String.fromCharCode(10) + 'ok'; }, null));

const hist = (prompt.split('HISTORIAL DE LA CONVERSACION')[1] || '').split('PREGUNTA:')[0];
const lineas = hist.split('\n').filter((l) => l.startsWith('U: ')).map((l) => l.slice(3));
console.log('pregunta:', Q);
console.log('prompt len:', prompt.length, '| tiene HISTORIAL:', prompt.includes('HISTORIAL'));
console.log('TAIL:', JSON.stringify(prompt.slice(-200)));
console.log('error:', r.error || 'ninguno');
console.log('turnos que viajan (' + lineas.length + '):');
for (const l of lineas) console.log('   ' + l);
const flores = lineas.filter((l) => /flor/i.test(l)).length;
console.log('de flores:', flores + '/' + lineas.length);

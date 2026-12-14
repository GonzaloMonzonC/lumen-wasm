// ¿Recorta el motor M lo que devuelve el modelo? Se le da un texto LARGO falso y se
// mira qué llega a ^VOZ("out"). Sin red, sin cuota.
// node _t_largo_motor.mjs
import fs from 'fs';
import path from 'path';
const { default: init, m_compile, m_execute_async } = await import('../npm/pkg/lumen_mlight.js');
await init({ module_or_path: fs.readFileSync('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/npm/pkg/lumen_mlight_bg.wasm') });

const dir = path.resolve('../demo');
const corpus = JSON.parse(fs.readFileSync(path.join(dir, 'rag/corpus.json'), 'utf8'));
const voz = fs.readFileSync(path.join(dir, 'voz/voz.m'), 'utf8');

// texto largo: 120 frases numeradas, acaba en punto
const LARGO = Array.from({ length: 120 }, (_, i) => 'Frase numero ' + (i + 1) + ' del texto de prueba.').join(' ');

const base = corpus.docs.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const g = [...base,
  { ns: 'VOZ', subs: ['in'], value: 'que es el digest recalculable' },
  { ns: 'VOZ', subs: ['gen'], value: '0' },
  { ns: 'VOZ', subs: ['nt'], value: '0' },
  { ns: 'VOZ', subs: ['focotxt'], value: '' },
  { ns: 'VOZ', subs: ['focon'], value: '0' },
  { ns: 'VOZ', subs: ['focoslugs'], value: '' },
  { ns: 'VOZ', subs: ['intro'], value: '' },
  { ns: 'VOZ', subs: ['dominio'], value: '1' },
  { ns: 'VOZ', subs: ['dominioq'], value: '1' },
  { ns: 'VOZ', subs: ['largo'], value: 'normal' }];

let devuelto = 0;
const cb = async () => { devuelto = LARGO.length; return LARGO; };
const r = JSON.parse(await m_execute_async(m_compile('D ^VOZ'), JSON.stringify(g), JSON.stringify({ VOZ: voz }), cb, null));
const v = (k) => (r.globals.find((x) => x.ns === 'VOZ' && x.subs?.[0] === k) || {}).value ?? '';
const out = String(v('out'));

console.log('el modelo "devuelve":', devuelto, 'chars');
console.log('^VOZ("out") guarda  :', out.length, 'chars');
console.log('acaba en           :', JSON.stringify(out.slice(-40)));
console.log('via                :', v('via'));
console.log('¿recortado?        :', out.length < devuelto ? 'SI, se pierden ' + (devuelto - out.length) + ' chars' : 'no');

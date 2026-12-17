// Banco DETERMINISTA de la seleccion de HISTORIAL en voz.m (17-dic): sin modelo ni cuota.
// El callback falso captura el prompt; se comprueba si lleva "HISTORIAL DE LA CONVERSACION".
//   node corpus/_t_historial.mjs
import fs from 'fs';
import path from 'path';
import { readFileSync } from 'fs';
const { default: init, m_compile, m_execute_async } = await import('../npm/pkg/lumen_mlight.js');
await init({ module_or_path: readFileSync('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/npm/pkg/lumen_mlight_bg.wasm') });
const dir = path.resolve('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/demo');
const corpus = JSON.parse(fs.readFileSync(path.join(dir, 'rag/corpus.json'), 'utf8'));
const voz = fs.readFileSync(path.join(dir, 'voz/voz.m'), 'utf8');
const base = corpus.docs.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));

const TURNOS = [
  { u: 'que es el digest recalculable de lumen', a: 'Es una huella del estado de la PDB; se recalcula al escribir.' },
  { u: 'y como se calcula', a: 'Se recalcula en cada escritura de la PDB.' },
];

async function prompt(q, { anafora = '0', cambiatema = '0' } = {}) {
  let primero = '';
  const cb = async (id, prov, model, p) => { if (!primero) primero = String(p); return 'NADA'; };
  const g = [...base,
    { ns: 'VOZ', subs: ['in'], value: q },
    { ns: 'VOZ', subs: ['gen'], value: '0' },
    { ns: 'VOZ', subs: ['dominio'], value: '1' },
    { ns: 'VOZ', subs: ['dominioq'], value: '1' },
    { ns: 'VOZ', subs: ['nt'], value: String(TURNOS.length) },
    ...TURNOS.flatMap((t, i) => ([
      { ns: 'VOZ', subs: ['turno', String(i + 1), 'u'], value: t.u },
      { ns: 'VOZ', subs: ['turno', String(i + 1), 'a'], value: t.a },
    ])),
    { ns: 'VOZ', subs: ['anafora'], value: anafora },
    { ns: 'VOZ', subs: ['cambiatema'], value: cambiatema },
    { ns: 'VOZ', subs: ['focotxt'], value: '' },
    { ns: 'VOZ', subs: ['focon'], value: '0' },
    { ns: 'VOZ', subs: ['focoslugs'], value: '' },
    { ns: 'VOZ', subs: ['intro'], value: '' },
    { ns: 'VOZ', subs: ['largo'], value: 'normal' }];
  const r = JSON.parse(await m_execute_async(m_compile('D ^VOZ'), JSON.stringify(g), JSON.stringify({ VOZ: voz }), cb, null));
  return { p: primero, err: r.error || '' };
}

let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };
const tieneHist = (p) => p.includes('HISTORIAL DE LA CONVERSACION');

// 1) otro tema, pregunta larga sin anáfora -> NO viaja historial
let r = await prompt('cual es la capital de Francia', { anafora: '0' });
prueba('A) tema nuevo largo (ANA=0) -> sin HISTORIAL', !tieneHist(r.p), r.err || r.p.slice(0, 120));

// 2) la misma con seguimiento/anáfora -> viaja (ultimos 2)
r = await prompt('cual es la capital de Francia', { anafora: '1' });
prueba('B) con ANA=1 -> viaja HISTORIAL con los ultimos turnos', tieneHist(r.p) && r.p.includes('digest recalculable'), r.err);

// 3) comparte palabra con un turno (MX>0) aunque ANA=0 -> viaja
r = await prompt('que es el digest recalculable', { anafora: '0' });
prueba('C) comparte palabra (digest) -> viaja HISTORIAL', tieneHist(r.p) && r.p.includes('U: que es el digest'), r.err);

// 4) cambio de tema explicito -> NO viaja aunque ANA=1
r = await prompt('cambiemos de tema: cual es la capital de Francia', { anafora: '1', cambiatema: '1' });
prueba('D) cambiatema=1 -> sin HISTORIAL (gana a ANA)', !tieneHist(r.p), r.err);

// 5) seguimiento corto tipico
r = await prompt('y cuanto tarda', { anafora: '1' });
prueba('E) «y cuanto tarda» (ANA=1) -> viaja HISTORIAL', tieneHist(r.p), r.err);

// 6) sin flag (host viejo) y tema nuevo: no viaja (regresion: antes SI viajaba)
r = await prompt('cual es la capital de Francia', { anafora: '0', cambiatema: '0' });
prueba('F) sin senales -> no viaja historial', !tieneHist(r.p), r.err);

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
process.exit(mal ? 1 : 0);

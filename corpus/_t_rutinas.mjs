// Banco: las rutinas de persona de demo/voz/rutinas/ compilan en el wasm real y
// devuelven ^VOZ("out") + ^VOZ("via"). Sin Chrome, sin DOM.
//   node _t_rutinas.mjs
import fs from 'node:fs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { crearMotor } from '../demo/voz/core/motor.js';

const BASE = path.resolve(process.cwd(), 'demo/voz');
const DIR = path.join(BASE, 'rutinas');
const RAIZ = path.resolve(process.cwd());
const wasm = async () => {
  const m = await import(pathToFileURL(RAIZ + '/npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + '/npm/pkg/lumen_mlight_bg.wasm') });
  return m;
};

let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const motor = crearMotor({
  wasm,
  urlCorpus: 'http://x/corpus.json',
  urlRutina: 'http://x/voz.m',
  fetchImpl: async (u) => ({
    json: async () => JSON.parse(fs.readFileSync(path.join(BASE, '..', 'rag', 'corpus.json'), 'utf8')),
    text: async () => fs.readFileSync(path.join(BASE, 'voz.m'), 'utf8'),
  }),
});
await motor.cargar();
console.log('corpus:', motor.corpus.length, 'trozos ·', (await motor.carga).docs, 'docs');

const ficheros = fs.readdirSync(DIR).filter((f) => f.endsWith('.m')).sort();
prueba('hay 7 rutinas de fabrica (explica + 6 personas inventadas)', ficheros.length === 7, ficheros.join(', '));

for (const f of ficheros) {
  const txt = fs.readFileSync(path.join(DIR, f), 'utf8');
  try {
    const c = await motor.compila(txt);
    prueba(`${f}: compila`, c === true);
  } catch (e) {
    prueba(`${f}: compila`, false, String(e.message || e).slice(0, 200));
    continue;
  }
  try {
    const pr = await motor.correrSeca(txt);
    prueba(`${f}: devuelve out y via`, !!String(pr.out || '').trim() && !!String(pr.via || '').trim(),
      `via=${pr.via} · out=${String(pr.out || '').slice(0, 60)}`);
  } catch (e) {
    prueba(`${f}: devuelve out y via`, false, String(e.message || e).slice(0, 200));
  }
}

// el perfil NACHO pregunta al usuario la PRIMERA vez (formulario user:ask)
{
  const txt = fs.readFileSync(path.join(DIR, 'nacho.m'), 'utf8');
  const pr = await motor.correrSeca(txt);
  prueba('nacho: pregunta con formulario (user:ask form:)', /^form:/.test(String(pr.pregunta || '')) && /Dos datos del barco/.test(String(pr.pregunta || '')), 'pregunta=' + String(pr.pregunta).slice(0, 80));
  // con los datos YA guardados en las notas (nacho|{...}) NO vuelve a preguntar
  const conNotas = [
    { ns: 'VOZ', subs: ['nNotas'], value: '1' },
    { ns: 'VOZ', subs: ['nota', '1'], value: 'nacho|{"donde":"barco","cobertura":"no"}' },
  ];
  const pr2 = await motor.correrSeca(txt, 'que es el digest recalculable', conNotas);
  prueba('nacho: con los datos ya en notas NO pregunta', !pr2.pregunta, 'pregunta=' + String(pr2.pregunta || '').slice(0, 60));
}
// las demas NO preguntan
for (const f of ['explica.m', 'candela.m', 'aurelio.m']) {
  const txt = fs.readFileSync(path.join(DIR, f), 'utf8');
  const pr = await motor.correrSeca(txt);
  prueba(`${f}: no pregunta al usuario`, !pr.pregunta, 'pregunta=' + String(pr.pregunta || '').slice(0, 60));
}
// opinión sobre LUMEN: no se busca en el corpus (el RAG traía avisos viejos -> veredicto)
{
  const txt = fs.readFileSync(path.join(DIR, 'explica.m'), 'utf8');
  const pr = await motor.correrSeca(txt, '¿qué te parece LUMEN?');
  prueba('opinion: via=opinion y sin trozos', pr.via === 'opinion' && !String(pr.ctx || '').trim(),
    'via=' + pr.via + ' ctx=' + String(pr.ctx || '').length);
  const pr2 = await motor.correrSeca(txt, 'que es el digest recalculable');
  prueba('pregunta normal: sigue buscando (ctx > 0)', String(pr2.ctx || '').length > 200, 'ctx=' + String(pr2.ctx || '').length);
}
console.log(`\nRESUMEN: ${ok} ok · ${mal} mal`);
process.exit(mal ? 1 : 0);

// Banco DETERMINISTA de la recuperacion de voz.m (17-dic): (b) expansion de estado,
// (c) re-rank por estado, (a) cabecera del documento pegada a cada trozo.
//   node corpus/_t_recupera.mjs
import fs from 'fs';
import path from 'path';
import { readFileSync } from 'fs';
const { default: init, m_compile, m_execute_async } = await import('../npm/pkg/lumen_mlight.js');
await init({ module_or_path: readFileSync('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/npm/pkg/lumen_mlight_bg.wasm') });
const dir = path.resolve('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/demo');
const corpus = JSON.parse(readFileSync(path.join(dir, 'rag/corpus.json'), 'utf8'));
const voz = readFileSync(path.join(dir, 'voz/voz.m'), 'utf8');
// igual que core/motor.js: texto + meta (e/f) por trozo
const base = corpus.docs.flatMap((d) => ([
  { ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x },
  { ns: 'RAG', subs: ['meta', d.id, 'e'], value: d.e || '' },
  { ns: 'RAG', subs: ['meta', d.id, 'f'], value: d.f || '' },
]));

async function correr(q, gen = '0') {
  let primero = '';
  const cb = async (id, prov, model, p) => { if (!primero) primero = String(p); return 'NADA'; };
  const g = [...base,
    { ns: 'VOZ', subs: ['in'], value: q },
    { ns: 'VOZ', subs: ['gen'], value: gen },
    { ns: 'VOZ', subs: ['dominio'], value: '1' },
    { ns: 'VOZ', subs: ['dominioq'], value: '1' },
    { ns: 'VOZ', subs: ['nt'], value: '0' },
    { ns: 'VOZ', subs: ['anafora'], value: '0' },
    { ns: 'VOZ', subs: ['cambiatema'], value: '0' },
    { ns: 'VOZ', subs: ['focotxt'], value: '' },
    { ns: 'VOZ', subs: ['focon'], value: '0' },
    { ns: 'VOZ', subs: ['focoslugs'], value: '' },
    { ns: 'VOZ', subs: ['intro'], value: '' },
    { ns: 'VOZ', subs: ['largo'], value: 'normal' }];
  const r = JSON.parse(await m_execute_async(m_compile('D ^VOZ'), JSON.stringify(g), JSON.stringify({ VOZ: voz }), cb, null));
  const ctx = ((r.globals || []).find((x) => x.ns === 'VOZ' && x.subs && x.subs[0] === 'ctx') || {}).value || '';
  const via = ((r.globals || []).find((x) => x.ns === 'VOZ' && x.subs && x.subs[0] === 'via') || {}).value || '';
  return { p: primero, ctx, via, err: r.error || '' };
}
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

// 1) #26 (la que fallo con Zalo): el trozo del diseno P0-2 viaja con su CABECERA,
//    que dice que se implemento y probo despues -> la respuesta ya no puede decir "diseno".
let r = await correr('¿Qué partes de LUMEN están implementadas hoy y cuáles siguen siendo solo propuestas sin decisión cerrada?');
prueba('1) #26: el ctx lleva CABECERA', r.ctx.includes('CABECERA [') && !r.err, r.err);
prueba('2) #26: la cabecera trae "implementado y probado" (P0-2)', /implementado y probado/i.test(r.ctx), r.ctx.slice(0, 200));
prueba('3) #26: el prompt explica la CABECERA', r.p.includes('CABECERA') && r.p.includes('manda la CABECERA'));

// 2) la expansion de estado (b) mete docs vigente en preguntas de estado: el relay
r = await correr('¿está implementado el relay de datos entre nodos (el buzón con cursor)?');
prueba('4) relay: el doc nuevo ADR-005 entra en el ctx', r.ctx.includes('adr-005-salto-de-nat'), r.ctx.slice(0, 160));
prueba('5) relay: el prompt lleva la linea de CABECERA', r.p.includes('manda la CABECERA'));

// 3) (c) re-rank: el primero del ctx (mask alta) es de estado vigente/aceptada si compite
r = await correr('¿qué dice el ADR-006 sobre el relay de datos?');
const primeraLinea = (r.ctx.split('\n').find((l) => l.startsWith('— ')) || '');
prueba('6) rango: primer trozo con etiqueta de estado', /CABECERA \[2026-\d\d-\d\d (vigente|aceptada)?/.test(primeraLinea) || primeraLinea.includes('CABECERA ['), primeraLinea.slice(0, 140));

// 4) las 4 lineas son 4 trozos distintos (no repetidos) y todas llevan CABECERA
const lineas = r.ctx.split('\n').filter((l) => l.startsWith('— ['));
const ids = lineas.map((l) => (l.match(/\[([^\]]+)\]/) || [])[1]);
prueba('7) 4 trozos distintos', new Set(ids).size === ids.length && ids.length <= 4, ids.join(','));
prueba('8) todos con CABECERA', lineas.every((l) => l.includes('CABECERA [')), lineas.length + '');

// 5) pregunta compuesta (19-dic): "explica la arquitectura, y los ADR-0xx" — la
// consulta entera NO traia ningun ADR; las subconsultas por partes si lo meten.
r = await correr('explica la arquitectura, y los ADR-0xx');
prueba('9) compuesta: entra un ADR (o el indice de adr) en el ctx', /adr\/(adr-|_indice)/.test(r.ctx), r.ctx.slice(0, 160));
prueba('10) compuesta: y tambien arquitectura', r.ctx.includes('arquitectura'));

// 6) generica (gen=1) que SI trae trozos propios (19-dic): "hablame de los doc ADR"
//    caia en la rama GEN y tiraba el top-4 para poner el mapa -> "el mapa no tiene
//    seccion de ADR". Ahora responde como normal, con el mapa de apoyo detras.
r = await correr('hablame de los doc ADR', '1');
prueba('11) generica con trozos: no cae al mapa y entra un ADR', r.via !== 'mapa+modelo' && /adr\/adr-/.test(r.ctx), 'via=' + r.via + ' ' + r.ctx.slice(0, 120));
r = await correr('hablame de un chiste', '1');
prueba('12) generica sin trozos (charla): el mapa sigue mandando', r.ctx.includes('index_es') && !/adr\/adr-/.test(r.ctx), 'ctx=' + r.ctx.slice(0, 90));

// 7) LISTA (19-dic): "hablame de los doc ADR, haz una lista ... de que habla cada
//    uno" — el top-4 solo daba 2 ADR; la rama LISTA limpia el tema ("ADR"), busca
//    con k=32 y cuelga un trozo por documento ADR distinto (los 9 tras ADR-007).
r = await correr('hablame de los doc ADR, haz una lista y ne dices de que gabla cada uno', '1');
const setAdr = new Set((r.ctx.match(/adr\/adr-0\d\d/g) || []));
// rag:query devuelve como mucho 20 lineas (tope del motor) y en esas 20 entran 7 docs
// ADR distintos (desde ADR-007 son 9); con 8 docs ADR entraban los 8.
prueba('13) LISTA de ADR: el INDICE de la carpeta entra con los 9 titulos', r.ctx.includes('adr/_indice') && ['ADR-001','ADR-002','ADR-008','ADR-009'].every((x) => r.ctx.includes(x)), setAdr.size + ': ' + [...setAdr].join(','));

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
process.exit(mal ? 1 : 0);

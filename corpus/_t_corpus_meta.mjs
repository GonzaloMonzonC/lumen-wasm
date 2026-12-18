// Banco de METADATOS del corpus (17-dic): fecha/estado por trozo y su etiqueta en el texto.
//   node corpus/_t_corpus_meta.mjs
import fs from 'fs';
const d = JSON.parse(fs.readFileSync('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/demo/rag/corpus.json', 'utf8')).docs;
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const conF = d.filter((x) => x.f);
prueba('hay trozos con fecha y con estado', conF.length > 500 && d.some((x) => x.e), `f=${conF.length} e=${d.filter((x) => x.e).length}`);
prueba('todas las f son ISO validas', conF.every((x) => /^20\d\d-\d\d-\d\d$/.test(x.f)));
const estados = new Set(d.filter((x) => x.e).map((x) => x.e));
prueba('estados solo de las clases esperadas', [...estados].every((e) => ['vigente', 'aceptada', 'propuesta', 'obsoleta'].includes(e)), [...estados].join(','));

// la etiqueta [fecha estado] va DELANTE del texto indexado de cada trozo con fecha
const malEtq = conF.filter((x) => !x.x.includes(`[${x.f}${x.e ? ' ' + x.e : ''}]`));
prueba('cada trozo con fecha lleva su etiqueta en x', malEtq.length === 0, JSON.stringify(malEtq.slice(0, 2).map((x) => x.id)));

// casos conocidos de los docs
const adr1 = d.find((x) => x.id === 'adr/adr-001-lumen-tasks-proyeccion#0');
prueba('ADR-001: 2026-10-19 aceptada', adr1 && adr1.f === '2026-10-19' && adr1.e === 'aceptada', JSON.stringify(adr1 && { f: adr1.f, e: adr1.e }));
const adr9 = d.find((x) => x.id.startsWith('adr/adr-009'));
prueba('ADR-009: propuesto (clasificado propuesta)', adr9 && adr9.e === 'propuesta', JSON.stringify(adr9 && { f: adr9.f, e: adr9.e }));
const adr4 = d.find((x) => x.id.startsWith('adr/adr-004'));
prueba('ADR-004: implementado y verificado -> vigente', adr4 && adr4.e === 'vigente', JSON.stringify(adr4 && { f: adr4.f, e: adr4.e }));
const mapa = d.find((x) => x.id === 'mapa#0');
prueba('mapa#0 con fecha 2026-12-04', mapa && mapa.f === '2026-12-04', JSON.stringify(mapa && { f: mapa.f, e: mapa.e }));

// git (--follow) registrado: gf/gl/gn; y fecha de creacion de respaldo si no habia Fecha
prueba('todos los trozos con fecha (0 sin f)', d.every((x) => x.f), d.filter((x) => !x.f).length + ' sin f');
prueba('gf/gl presentes en casi todos', d.filter((x) => x.gf && x.gl).length >= 700, String(d.filter((x) => x.gf && x.gl).length));
const queEs = d.find((x) => x.id === 'architecture/que-es-lumen#0');
prueba('que-es-lumen (sin Fecha:) usa la de git: 2026-12-13', queEs && queEs.f === '2026-12-13' && queEs.gf === '2026-12-13', JSON.stringify(queEs && { f: queEs.f, gf: queEs.gf }));
// split-brain: el doc se actualizo el 17-dic y la fecha del trozo pasa a la del cambio
// (es lo que queremos: "gana el mas nuevo"); gf sigue siendo la creacion (25-nov).
const sb = d.find((x) => x.id.startsWith('protocol/ddp-split-brain-diseno'));
prueba('split-brain actualizado: f 2026-12-17 (nota), gf 2026-11-25, gl 2026-12-17', sb && sb.f === '2026-12-17' && sb.gf === '2026-11-25' && sb.gl === '2026-12-17', JSON.stringify(sb && { f: sb.f, gf: sb.gf, gl: sb.gl }));

// ADR-010 D6 / ADR-011: meta con hash_docs y la familia cambios/ (commits)
const _j = JSON.parse(fs.readFileSync('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/demo/rag/corpus.json', 'utf8'));
prueba('meta: hash_docs de 16 hex y fecha_gen', /^[0-9a-f]{16}$/.test(((_j.meta || {}).hash_docs) || '') && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(((_j.meta || {}).fecha_gen) || ''), JSON.stringify(_j.meta));
const _c = _j.docs.filter((x) => x.id.startsWith('cambios/'));
prueba('cambios: >=100 trozos con fecha de los dos repos', _c.length >= 100 && _c.every((x) => /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(x.f || '')) && _c.some((x) => x.id.startsWith('cambios/lumen-protocol/')) && _c.some((x) => x.id.startsWith('cambios/lumen-wasm/')), String(_c.length));

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
process.exit(mal ? 1 : 0);

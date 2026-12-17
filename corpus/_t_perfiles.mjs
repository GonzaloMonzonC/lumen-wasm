// Banco DETERMINISTA de los PERFILES (demo/voz/rutinas/*.m) — sin cuota.
//   node corpus/_t_perfiles.mjs
// Comprueba: (1) los 6 compilan y dan respuesta en seco con modelo falso;
// (2) cada algoritmo hace lo suyo: vera 2a llamada critica, candela siempre corta,
// damian sin jerga, aurelio cita la fuente, rita 2a busqueda adversarial.
import fs from 'fs';
import path from 'path';
import { readFileSync } from 'fs';
const { default: init, m_compile, m_execute_async } = await import('../npm/pkg/lumen_mlight.js');
await init({ module_or_path: readFileSync('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/npm/pkg/lumen_mlight_bg.wasm') });
const dir = path.resolve('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/demo/voz/rutinas');
const corpus = JSON.parse(readFileSync('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/demo/rag/corpus.json', 'utf8'));
const base = corpus.docs.flatMap((d) => ([
  { ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x },
  { ns: 'RAG', subs: ['meta', d.id, 'e'], value: d.e || '' },
  { ns: 'RAG', subs: ['meta', d.id, 'f'], value: d.f || '' },
]));
const INDEX = JSON.parse(readFileSync(path.join(dir, 'index.json'), 'utf8')).perfiles;

async function correr(rutina, q, largo = 'normal', respUsuario = null, texto = null, extraG = null) {
  const llamadas = [];
  const cb = async (id, prov, model, prompt) => { llamadas.push(String(prompt)); return texto || 'TONO: neutral\nRespuesta de prueba del perfil con texto suficiente para la revision critica.'; };
  const g = [...base,
    { ns: 'VOZ', subs: ['in'], value: q },
    { ns: 'VOZ', subs: ['gen'], value: '0' },
    { ns: 'VOZ', subs: ['dominio'], value: '1' },
    { ns: 'VOZ', subs: ['dominioq'], value: '1' },
    { ns: 'VOZ', subs: ['nt'], value: '0' },
    { ns: 'VOZ', subs: ['anafora'], value: '0' },
    { ns: 'VOZ', subs: ['cambiatema'], value: '0' },
    { ns: 'VOZ', subs: ['focotxt'], value: '' },
    { ns: 'VOZ', subs: ['focon'], value: '0' },
    { ns: 'VOZ', subs: ['focoslugs'], value: '' },
    { ns: 'VOZ', subs: ['intro'], value: '' },
    { ns: 'VOZ', subs: ['largo'], value: largo }, ...(extraG || [])];
  const r = JSON.parse(await m_execute_async(m_compile('D ^VOZ'), JSON.stringify(g), JSON.stringify({ VOZ: rutina }), cb, respUsuario ? (async () => respUsuario) : null));
  const val = (k) => { const x = (r.globals || []).find((y) => y.ns === 'VOZ' && y.subs && y.subs[0] === k); return x ? x.value : ''; };
  return { p: llamadas, out: val('out'), via: val('via'), ctx: val('ctx'), html: val('html'), aviso: val('aviso'), err: r.error || '' };
}
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const Q = '¿qué está implementado del relay entre nodos?';
const textos = {};
for (const p of INDEX) textos[p.id] = readFileSync(path.join(dir, p.id + '.m'), 'utf8');
prueba('1) index.json: 7 perfiles con su .m', INDEX.length === 7 && Object.values(textos).every((t) => t.length > 3000), INDEX.map((p) => p.id).join(','));

for (const p of INDEX) {
  let compila = true; try { m_compile(textos[p.id]); } catch (e) { compila = false; }
  const r = await correr(textos[p.id], Q);
  prueba('2) ' + p.id + ': compila y responde', compila && !r.err && r.out.length > 10 && r.via.length > 0, r.err || r.via);
}

let r = await correr(textos.vera, Q);
prueba('3) vera: 2a llamada CRITICA con los trozos', r.p.length >= 2 && r.p[r.p.length - 1].includes('RESPUESTA A REVISAR') && r.p[r.p.length - 1].includes('TROZOS'), 'llamadas=' + r.p.length);
prueba('4) vera: la 1a respuesta ya es de Vera (persona)', r.p[0].includes('Vera Lloret'));

r = await correr(textos.candela, Q, 'normal');
prueba('5) candela: SIEMPRE corta aunque largo=normal', r.p[0].includes('una o dos frases cortas'), r.p[0].slice(0, 120));

r = await correr(textos.damian, Q);
prueba('6) damian: prohibicion de siglas sin traducir', r.p[0].includes('sigla sin traducir'), r.p[0].slice(0, 120));

r = await correr(textos.aurelio, Q);
prueba('7) aurelio: exige fuente/fichero', /fichero/i.test(r.p[0]) && /(fuente|par[eé]ntesis)/i.test(r.p[0]));

r = await correr(textos.rita, Q);
const nTrozos = (c) => (c.match(/^— \[/gm) || []).length;
r = await correr(textos.rita, '¿qué está implementado del relay entre nodos?');
prueba('8) rita: 2a busqueda adversarial anade trozos', nTrozos(r.ctx) > 4, 'trozos=' + nTrozos(r.ctx));

// 9) nacho: el formulario (user:ask form:) pide datos y la respuesta llega al prompt
r = await correr(textos.nacho, Q, 'normal', '{"donde":"barco","cobertura":"no"}');
prueba('9) nacho: pide por formulario y la respuesta llega al prompt', r.p.length >= 1 && r.p[0].includes('datos del barco') && r.p[0].includes('barco'), 'llamadas=' + r.p.length);

// 10-11) tabla html: la piden aurelio/damian/rita; una respuesta <table> va a ^VOZ(html)
prueba('10) aurelio/damian/rita piden TABLA html', ['aurelio', 'damian', 'rita'].every((k) => textos[k].includes('<table')));
r = await correr(textos.aurelio, Q, 'normal', null, 'TONO: neutral\n<table><tr><td>afirmacion</td><td>fuente</td></tr></table>');
prueba('11) respuesta <table> va a ^VOZ(html) y out dice la frase corta', r.html.includes('<table') && r.out.includes('tabla'), 'out=' + r.out.slice(0, 60));

// 12) vera con respuesta HTML (comparativa): la critica NO se lanza y la tabla sobrevive
r = await correr(textos.vera, 'compara PDB y SQL con una tabla', 'normal', null, 'TONO: neutral\n<table><tr><td>a</td><td>b</td></tr></table>');
prueba('12) vera: si la 1a respuesta es HTML no la pisa la critica', r.p.length === 1 && r.html.includes('<table') && r.out.includes('tabla'), 'llamadas=' + r.p.length + ' out=' + r.out.slice(0, 40));

// 13) nacho con la nota ya guardada: NO vuelve a preguntar
const notasN = [{ ns: 'VOZ', subs: ['nNotas'], value: '1' }, { ns: 'VOZ', subs: ['nota', '1'], value: 'nacho|{"donde":"nas","cobertura":"si"}' }];
r = await correr(textos.nacho, Q, 'normal', null, null, notasN);
prueba('13) nacho: si ya hay nota nacho|... no repregunta y usa los datos', r.p[0].includes('datos ya sabidos') && r.p[0].includes('cobertura'), r.p[0].slice(-160));

// 14) rita con pregunta de OPINION: no busca ni lanza la 2a busqueda
r = await correr(textos.rita, '¿qué te parece LUMEN?');
prueba('14) rita: en OPINION no hay trozos ni 2a busqueda', (r.ctx.match(/^— \[/gm) || []).length === 0, 'ctx=' + r.ctx.slice(0, 60));

// 15) rita: el chip de aviso se rellena con los trozos de fallo
r = await correr(textos.rita, Q);
prueba('15) rita: aviso "2a busqueda de fallo: +N trozo(s)"', r.aviso.includes('2a busqueda de fallo: +'), r.aviso);

// 16) nacho con pregunta de OPINION: NO pide el formulario
r = await correr(textos.nacho, '¿qué te parece LUMEN?');
prueba('16) nacho: en OPINION no abre el formulario', r.p[0].includes('pregunta de OPINION') && !r.p[0].includes('datos del barco'), r.p[0].slice(-80));

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
process.exit(mal ? 1 : 0);

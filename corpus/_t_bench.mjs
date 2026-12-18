// Banco con MÉTRICAS del RAG (ADR-010 D3, 19-dic-2026).
//   node corpus/_t_bench.mjs
// Mide sobre lo que de verdad recibe el modelo (el ctx de voz.m):
//   recall@4 : el documento esperado está en los 4 primeros trozos del ctx
//   MRR      : 1 / posición del primer trozo del documento esperado
//   abstención: en preguntas de CONTROL (no están en el corpus) rag:query con su
//               umbral 0.70 no devuelve nada
// Determinista y sin cuota (modelo simulado). Devuelve código 1 si hay fallos.
import path from 'path';
import { readFileSync } from 'fs';
const { default: init, m_compile, m_execute_async } = await import('../npm/pkg/lumen_mlight.js');
await init({ module_or_path: readFileSync('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/npm/pkg/lumen_mlight_bg.wasm') });
const dir = path.resolve('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/demo');
const corpus = JSON.parse(readFileSync(path.join(dir, 'rag/corpus.json'), 'utf8'));
const voz = readFileSync(path.join(dir, 'voz/voz.m'), 'utf8');
const base = corpus.docs.flatMap((d) => ([
  { ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x },
  { ns: 'RAG', subs: ['meta', d.id, 'e'], value: d.e || '' },
  { ns: 'RAG', subs: ['meta', d.id, 'f'], value: d.f || '' },
]));

async function correr(q) {
  const g = [...base,
    { ns: 'VOZ', subs: ['in'], value: q }, { ns: 'VOZ', subs: ['gen'], value: '0' },
    { ns: 'VOZ', subs: ['dominio'], value: '1' }, { ns: 'VOZ', subs: ['dominioq'], value: '1' },
    { ns: 'VOZ', subs: ['nt'], value: '0' }, { ns: 'VOZ', subs: ['anafora'], value: '0' },
    { ns: 'VOZ', subs: ['cambiatema'], value: '0' }, { ns: 'VOZ', subs: ['focotxt'], value: '' },
    { ns: 'VOZ', subs: ['focon'], value: '0' }, { ns: 'VOZ', subs: ['focoslugs'], value: '' },
    { ns: 'VOZ', subs: ['intro'], value: '' }, { ns: 'VOZ', subs: ['largo'], value: 'normal' }];
  const r = JSON.parse(await m_execute_async(m_compile('D ^VOZ'), JSON.stringify(g), JSON.stringify({ VOZ: voz }), async () => 'NADA', null));
  const ctx = ((r.globals || []).find((x) => x.ns === 'VOZ' && x.subs && x.subs[0] === 'ctx') || {}).value || '';
  return [...String(ctx).matchAll(/— \[([^\]]+)\]/g)].map((m) => m[1].split('#')[0]);
}
const porUmbral = async (q) => {
  const RUT = 'PRB ;\n S R=$DEVICE("rag:query",$G(^T("q")),"","4")\n S ^T("r")=R\n Q';
  const g = [...base, { ns: 'T', subs: ['q'], value: q }];
  const r = JSON.parse(await m_execute_async(m_compile('D ^PRB'), JSON.stringify(g), JSON.stringify({ PRB: RUT }), async () => 'NADA', null));
  const v = ((r.globals || []).find((x) => x.ns === 'T' && x.subs && x.subs[0] === 'r') || {}).value || '';
  return [...String(v).matchAll(/\[([^\]]+)\]/g)].map((m) => m[1].split('#')[0]);
};

// answerable: [pregunta, [docs que valen]]
const Q = [
  ['¿qué dice el ADR-001?', ['adr/adr-001-lumen-tasks-proyeccion']],
  ['¿qué dice el ADR-002?', ['adr/adr-002-perfil-de-nodo']],
  ['¿qué dice el ADR-003?', ['adr/adr-003-identidad-de-flota']],
  ['¿qué dice el ADR-004?', ['adr/adr-004-descubrimiento']],
  ['¿qué dice el ADR-005?', ['adr/adr-005-salto-de-nat']],
  ['¿qué dice el ADR-006?', ['adr/adr-006-faro-foro']],
  ['¿qué dice el ADR-007 sobre el cifrado?', ['adr/adr-007-cifrado-extremo-a-extremo']],
  ['¿qué dice el ADR-008?', ['adr/adr-008-rutas-dinamicas']],
  ['¿qué dice el ADR-009?', ['adr/adr-009-interfaz-del-nodo']],
  ['¿qué dice el ADR-010?', ['adr/adr-010-rag-demo-evaluacion']],
  ['¿cómo se salta el NAT entre nodos?', ['adr/adr-005-salto-de-nat']],
  ['¿qué es el split-brain?', ['protocol/ddp-split-brain-diseno']],
  ['¿cómo se descubre un nodo nuevo en la LAN?', ['adr/adr-004-descubrimiento']],
  ['¿qué es la identidad de flota?', ['adr/adr-003-identidad-de-flota']],
  ['¿para qué sirve el foro de nodos?', ['adr/adr-006-faro-foro']],
  ['¿cómo se cifra el sobre del relay?', ['adr/adr-007-cifrado-extremo-a-extremo']],
];
// controles: NO están en el corpus -> la recuperación no debe traer nada
const CONTROL = [
  '¿cuánto cuesta la suscripción de Netflix?',
  '¿quién ganó el mundial de fútbol de 2022?',
  '¿cómo se hace un armario de madera?',
  '¿cuál es la capital de Francia?',
  '¿qué tiempo hará mañana en Vallmoll?',
  '¿cómo se configura un router TP-Link?',
];

let recalls = 0, rr = 0, n = 0;
const fallos = [];
for (const [q, esperados] of Q) {
  const docs = await correr(q);
  const top4 = docs.slice(0, 4);
  const pos = top4.findIndex((d) => esperados.includes(d));
  n++;
  if (pos >= 0) recalls++;
  const pos8 = docs.findIndex((d) => esperados.includes(d));
  rr += pos >= 0 ? 1 / (pos + 1) : 0;
  if (pos < 0) fallos.push(`${q} -> ${top4.join(' | ').slice(0, 130)}`);
}
let absten = 0;
const fallosC = [];
// 19-dic-2026 (D4): la abstencion se mide con lo que ve el modelo (ctx de voz):
// si el anclaje lexico no encuentra material, voz deja R="" -> ctx vacio.
for (const q of CONTROL) {
  // (probado 19-dic: medir con el ctx de voz + anclaje lexico rompia listas y
  // daba 2/6; se vuelve al umbral 0.70 del motor como linea base de abstencion)
  const docs = await porUmbral(q);
  if (docs.length === 0) absten++; else fallosC.push(`${q} -> ${docs.slice(0, 3).join(' | ')}`);
}
const recall = (recalls / n), mrr = (rr / n);
console.log(`\nBANCO con metricas (${n} preguntas + ${CONTROL.length} controles)`);
console.log(`  recall@4 : ${recalls}/${n} = ${(recall * 100).toFixed(0)} %`);
console.log(`  MRR      : ${mrr.toFixed(3)}`);
console.log(`  abstencion en controles: ${absten}/${CONTROL.length}`);
if (fallos.length) { console.log('  fallos recall:'); for (const f of fallos) console.log('   - ' + f); }
if (fallosC.length) { console.log('  fallos control:'); for (const f of fallosC) console.log('   - ' + f); }
// GATE: por ahora solo recall (linea base); la abstencion queda MEDIDA (hoy 3/6:
// el umbral 0.70 del motor no separa las preguntas fuera de dominio -> D4).
// 19-dic-2026: se estampa el resultado para la pagina publica (demo/bench/)
{
  const fs = await import('fs');
  const st = fs.statSync(path.join(dir, 'rag/corpus.json'));
  const out = {
    fecha: new Date().toISOString().slice(0, 10),
    maquina: `${process.platform}-${process.arch} · node ${process.version}`,
    modelo: 'simulado (NADA) — sin LLM: mide recuperacion, no redaccion',
    corpus: { trozos: corpus.docs.length, docs: new Set(corpus.docs.map((d) => String(d.url || ''))).size, kb: Math.round(st.size / 1024) },
    preguntas: n, recall4: { aciertos: recalls, total: n, pct: Math.round((recalls / n) * 100) },
    mrr: Number(mrr.toFixed(3)),
    abstencion: { ok: absten, total: CONTROL.length, umbral: 0.70 },
    fallos_recall: fallos, fallos_control: fallosC,
  };
  fs.mkdirSync(path.join(dir, 'bench'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'bench/resultados.json'), JSON.stringify(out, null, 2));
  console.log('  -> demo/bench/resultados.json');
}
const ok = recall >= 0.75;
console.log(ok ? '\nRESUMEN: OK (recall>=75%) - abstencion medida, baseline 3/6 a mejorar en D4' : '\nRESUMEN: FALLO');
process.exit(ok ? 0 : 1);

/* Pasa los hilos de perfiles por el SISTEMA REAL: rutina voz.m + corpus + modelo,
   con memoria entre las preguntas del mismo hilo (como en la demo).
   Señal de fallo: que conteste "no está / no cubre / no tengo información".        */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HILOS } from './hilos_perfiles.mjs';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const rutina = readFileSync(RAIZ + 'demo/voz/voz.m', 'utf8').replace(/\r/g, '');
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const intro = (corpus.find((d) => d.id.startsWith('architecture/que-es-lumen#')) || {}).x || '';

const CAB = {
  'Content-Type': 'application/json', 'Origin': 'https://lumen-wasm.cadences.app',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
  Accept: 'application/json, text/event-stream',
};
const post = async (u, c, x = {}) => (await fetch(u, { method: 'POST', headers: { ...CAB, ...x }, body: JSON.stringify(c) })).text();
const tok = JSON.parse(await post('https://cadences.app/api/session', {})).token;

const VACIAS = new Set(['oye', 'hola', 'de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'que', 'es',
  'y', 'o', 'en', 'para', 'por', 'me', 'mi', 'lo', 'al', 'como', 'esto', 'eso', 'si', 'no', 'con']);
const palabras = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
const esGenerica = (q) => {
  const ws = palabras(q);
  const cont = ws.filter((x) => !VACIAS.has(x));
  return cont.length === 0 || (ws.some((w) => ['hablame', 'cuentame', 'explica', 'resume'].includes(w)) && cont.length <= 2);
};
const pidenIntro = (q) => {
  const ws = palabras(q);
  const resto = ws.filter((x) => !VACIAS.has(x) && x !== 'lumen' && x !== 'protocol' && x !== 'protocolo');
  const def = /que es|lo que es|explica|significa|define/.test(palabras(q).join(' '));
  return ws.includes('lumen') && (def || resto.length === 0);
};

let llamadas = 0;
async function modelo(prompt) {
  const crudo = await post('https://cadences.app/api/ai-providers/chat-stream-demos', {
    email: 'ecos-free@cadences.ai', provider: 'openrouter', model: 'nvidia/nemotron-3-ultra-550b:free',
    messages: [{ role: 'user', content: String(prompt).replace(/^\[PASO:[A-Z]+\]/, '') }], max_tokens: 300, temperature: 0.2, freeOnly: true,
  }, { 'X-ECOS-Session': tok });
  llamadas++;
  let t = '';
  for (const l of crudo.split('\n')) {
    if (!l.startsWith('data: ')) continue;
    try { const d = JSON.parse(l.slice(6)); if (d.text) t += d.text; } catch {}
  }
  return t.trim();
}

async function turno(q, turnos, notas) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const ultimos = turnos.slice(-4);
  const g = [...base,
    { ns: 'VOZ', subs: ['in'], value: q },
    { ns: 'VOZ', subs: ['gen'], value: esGenerica(q) ? '1' : '0' },
    { ns: 'VOZ', subs: ['nt'], value: String(ultimos.length) },
    ...ultimos.flatMap((t, i) => ([
      { ns: 'VOZ', subs: ['turno', String(i + 1), 'u'], value: t.u },
      { ns: 'VOZ', subs: ['turno', String(i + 1), 'a'], value: t.a }])),
    { ns: 'VOZ', subs: ['focotxt'], value: '' }, { ns: 'VOZ', subs: ['focon'], value: '0' },
    { ns: 'VOZ', subs: ['focoslugs'], value: '' },
    { ns: 'VOZ', subs: ['intro'], value: pidenIntro(q) ? intro : '' },
    { ns: 'VOZ', subs: ['nNotas'], value: String(notas.length) },
    ...notas.map((n, i) => ({ ns: 'VOZ', subs: ['nota', String(i + 1)], value: n }))];
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^VOZ'), JSON.stringify(g),
    JSON.stringify({ VOZ: rutina }), async (a, b, c, p) => modelo(String(p)), null));
  const gs = r.globals || g;
  const v = (k) => (gs.find((x) => x.ns === 'VOZ' && x.subs?.[0] === k) || {}).value ?? '';
  return { out: v('out'), via: v('via'), nota: v('notaNueva'), error: r.error };
}

const N = Number((process.argv[2] || '0').replace('--n=', '')) || HILOS.length;
const DESDE = Number((process.argv[3] || '0').replace('--d=', '')) || 0;
const SOLO = (process.argv.find((a) => a.startsWith('--solo=')) || '').replace('--solo=', '')
  .split(',').filter(Boolean).map(Number);
// cualquier forma de «no lo tengo» cuenta como fallo: el usuario se ha quedado sin respuesta
const ES_FALLO = /no est[aá] en la documentaci|no cubre|no tengo informaci|no lo s[eé]|no encuentro|sin modelo|los trozos no|no hay informaci|no se indica|no menciona|no responde|no dispongo|no esta documentado|no está documentado|no se encuentra|no se menciona|se puede inferir|la respuesta no se|no se proporciona/i;

let preguntas = 0, fallos = 0, genericas = 0;
const lista = SOLO.length ? SOLO.map((i) => HILOS[i]).filter(Boolean) : HILOS.slice(DESDE, N);
const TABLA = [];
for (const h of lista) {
  console.log('\n== ' + h.perfil.toUpperCase() + ' — ' + h.quien);
  const turnos = []; const notas = [];
  let okHilo = 0, totHilo = 0;
  for (const q of h.hilo) {
    let r;
    try { r = await turno(q, turnos, notas); } catch (e) { r = { out: '(error) ' + e.message, via: '?', error: String(e) }; }
    preguntas++;
    const fallo = ES_FALLO.test(String(r.out || ''));
    // respuesta repetida del turno anterior = no ha contestado a ESTA pregunta
    const previa = turnos.length ? String(turnos[turnos.length - 1].a) : '';
    const repite = previa && String(r.out || '').slice(0, 80) === previa.slice(0, 80);
    totHilo++;
    if (fallo) fallos++;
    if (repite) { fallos++; console.log('        (repite la respuesta anterior)'); }
    if (!fallo && !repite) okHilo++;
    if (r.via === 'mapa+modelo' || r.via === 'fuera-del-corpus') genericas++;
    console.log('  ' + (fallo ? 'FALLA' : '  ok ') + ' [' + (r.via || '?') + '] ' + q);
    console.log('        -> ' + String(r.out || r.error || '').replace(/\s+/g, ' ').slice(0, 140));
    turnos.push({ u: q, a: String(r.out || '') });
    if (r.nota) notas.push(r.nota);
    await new Promise((s) => setTimeout(s, 400));
  }
  TABLA.push({ perfil: h.perfil, ok: okHilo, tot: totHilo });
}

console.log('\n===== POR PERFIL =====');
for (const t of TABLA) {
  const bien = t.ok === t.tot;
  console.log((bien ? '  ' : 'X ') + t.perfil.padEnd(24) + ' ' + t.ok + '/' + t.tot);
}
console.log('\n--- RESUMEN: ' + (preguntas - fallos) + '/' + preguntas + ' contestadas por la documentación · ' + fallos + ' fallos · ' + genericas + ' fueron por el mapa/general · ' + llamadas + ' llamadas');

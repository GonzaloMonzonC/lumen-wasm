// Banco del VAD ligero (demo/voz/vad.js) — puro, sin navegador ni microfono.
//   node corpus/_t_vad.mjs
import { analizar, crearDetector } from '../demo/voz/vad.js';

const SR = 48000, N = 2048;
const senal = (fn) => { const a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = fn(i / SR); return a; };

const SILENCIO = senal(() => 0);
// tos / ruido: banda ancha, sin periodo (generador pseudoaleatorio con semilla)
let semilla = 7;
const rnd = () => { semilla = (semilla * 1103515245 + 12345) & 0x7fffffff; return (semilla / 0x7fffffff) * 2 - 1; };
// fondo de sala REALISTA (un micro nunca da silencio digital): ruido muy bajo ~-65 dB
const SALA = senal(() => rnd() * 0.001);
// voz: tono fundamental 150 Hz + armonicos (pitch humano, periodico)
const VOZ = senal((t) => 0.25 * Math.sin(2 * Math.PI * 150 * t) + 0.12 * Math.sin(2 * Math.PI * 300 * t) + 0.06 * Math.sin(2 * Math.PI * 450 * t));
const RUIDO = senal(() => rnd() * 0.2);
// voz muy baja (fondo): deberia quedar por debajo del umbral
const VOZ_BAJA = senal((t) => 0.002 * Math.sin(2 * Math.PI * 150 * t));

let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n + (extra ? ' · ' + extra : '')); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const aSil = analizar(SILENCIO, SR);
const aVoz = analizar(VOZ, SR);
const aRui = analizar(RUIDO, SR);
console.log('  silencio: ' + JSON.stringify(aSil));
console.log('  voz:      ' + JSON.stringify(aVoz));
console.log('  ruido:    ' + JSON.stringify(aRui));

prueba('voz: armonico alto (>=0.45)', aVoz.armonico >= 0.45, aVoz.armonico.toFixed(2));
prueba('ruido: armonico bajo (<0.45)', aRui.armonico < 0.45, aRui.armonico.toFixed(2));
prueba('silencio: db muy bajo (<-60)', aSil.db < -60, aSil.db.toFixed(1));
prueba('voz: db claramente arriba del silencio', aVoz.db > -30, aVoz.db.toFixed(1));

/* ── detector: silencio → voz sostenida → dispara una vez a los ~240 ms ─────────── */
{
  const d = crearDetector();
  const F = analizar(SALA, SR);
  for (let i = 0; i < 10; i++) d.push(F, 50);          // 0.5 s de sala en silencio
  const disparos = [];
  for (let i = 0; i < 10; i++) disparos.push(d.push(aVoz, 50));
  const i0 = disparos.indexOf(true);
  prueba('voz sostenida dispara', i0 >= 0, 'frame=' + i0);
  prueba('no dispara antes de ~240 ms (>=4 frames)', i0 >= 4, 'frame=' + i0);
  prueba('dispara UNA sola vez por racha', disparos.filter(Boolean).length === 1, disparos.join(','));
  // silencio → se rearma → segunda racha vuelve a disparar
  for (let i = 0; i < 5; i++) d.push(F, 50);
  const otro = [];
  for (let i = 0; i < 8; i++) otro.push(d.push(aVoz, 50));
  prueba('tras silencio se rearma y vuelve a disparar', otro.includes(true), otro.join(','));
}

/* ── tos: golpe corto y ruidoso → NO dispara ────────────────────────────────────── */
{
  const d = crearDetector();
  const F = analizar(SALA, SR);
  for (let i = 0; i < 10; i++) d.push(F, 50);
  const dis = [];
  for (let i = 0; i < 3; i++) dis.push(d.push(aRui, 50));   // tos de 150 ms
  for (let i = 0; i < 3; i++) dis.push(d.push(F, 50));
  prueba('tos (150 ms de ruido) NO dispara', !dis.includes(true), dis.join(','));
}

/* ── ruido sostenido (secador, ventilador): energia pero sin armonico → NO dispara ─ */
{
  const d = crearDetector();
  const F = analizar(SALA, SR);
  for (let i = 0; i < 10; i++) d.push(F, 50);
  const dis = [];
  for (let i = 0; i < 16; i++) dis.push(d.push(aRui, 50));  // 800 ms de ruido
  prueba('ruido sostenido sin armonico NO dispara', !dis.includes(true), dis.join(','));
}

/* ── voz muy baja (fondo, no es para hablarle): por debajo del umbral → NO dispara ─ */
{
  const d = crearDetector();
  const F = analizar(SALA, SR);
  const baja = analizar(VOZ_BAJA, SR);
  for (let i = 0; i < 10; i++) d.push(F, 50);
  const dis = [];
  for (let i = 0; i < 10; i++) dis.push(d.push(baja, 50));
  prueba('voz muy baja no supera el umbral → no dispara', !dis.includes(true), 'db=' + baja.db.toFixed(1) + ' piso=' + (d.piso || 0).toFixed(1));
}

/* ── histeresis + silencio minimo (ideas de silero-vad, MIT) ────────────────────── */
{
  const d = crearDetector();
  const F = analizar(SALA, SR);
  for (let i = 0; i < 10; i++) d.push(F, 50);
  const dis = [];
  for (let i = 0; i < 6; i++) dis.push(d.push(aVoz, 50));   // dispara en el 5º
  dis.push(d.push(F, 50));                                  // hueco de 50 ms (< silencioMs)
  for (let i = 0; i < 5; i++) dis.push(d.push(aVoz, 50));   // sigue hablando
  prueba('un hueco de 50 ms NO rearma ni vuelve a disparar', dis.filter(Boolean).length === 1, dis.join(','));
}
{
  const d = crearDetector();
  const F = analizar(SALA, SR);
  for (let i = 0; i < 10; i++) d.push(F, 50);
  const dis = [];
  for (let i = 0; i < 6; i++) dis.push(d.push(aVoz, 50));
  for (let i = 0; i < 4; i++) dis.push(d.push(F, 50));      // 200 ms de silencio (>= 120)
  for (let i = 0; i < 6; i++) dis.push(d.push(aVoz, 50));   // nueva racha → dispara otra vez
  prueba('silencio de 200 ms rearma y vuelve a disparar', dis.filter(Boolean).length === 2, dis.join(','));
}

console.log('\n' + ok + '/' + (ok + mal) + ' correctos');
process.exit(mal ? 1 : 0);

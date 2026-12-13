// G6 — ¿cuánto tarda el PRIMER token del SSE de la cadena free?
// Si el primer token llega casi al final, el streaming no aporta nada y se descarta.
import { readFileSync } from 'node:fs';
const CAB = { 'Content-Type': 'application/json', Origin: 'https://lumen-wasm.cadences.app',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36' };

const post = async (u, c, x = {}) => (await fetch(u, { method: 'POST', headers: { ...CAB, ...x }, body: JSON.stringify(c) })).text();
const tok = JSON.parse(await post('https://cadences.app/api/session', {})).token;

async function medir(pregunta, i) {
  const t0 = Date.now();
  const r = await fetch('https://cadences.app/api/ai-providers/chat-stream-demos', {
    method: 'POST',
    headers: { ...CAB, 'X-ECOS-Session': tok },
    body: JSON.stringify({
      email: 'ecos-free@cadences.ai', provider: 'openrouter', model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
      messages: [{ role: 'user', content: pregunta }], max_tokens: 800, temperature: 0.2, freeOnly: true,
    }),
  });
  const lector = r.body.getReader();
  const dec = new TextDecoder();
  let buf = '', primero = 0, trozos = 0, ultimo = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lineas = buf.split('\n');
    buf = lineas.pop();
    for (const l of lineas) {
      if (!l.startsWith('data: ')) continue;
      try {
        const d = JSON.parse(l.slice(6));
        if (d.text) { trozos++; if (!primero) primero = Date.now() - t0; ultimo = Date.now() - t0; }
      } catch {}
    }
  }
  const total = Date.now() - t0;
  return { i, primero, total, trozos };
}

const QS = ['explica que es la PDB en LUMEN con detalle', 'resume el protocolo DDP en 5 puntos', 'que es un digest recalculable'];
const filas = [];
for (let i = 0; i < QS.length; i++) {
  const f = await medir(QS[i], i + 1);
  filas.push(f);
  console.log(`  #${f.i}  primer token ${String(f.primero).padStart(5)} ms · total ${String(f.total).padStart(5)} ms · ${f.trozos} trozos`);
  await new Promise((s) => setTimeout(s, 500));
}
const med = (a) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
console.log(`\n  mediana: primer token ${med(filas.map((f) => f.primero))} ms · total ${med(filas.map((f) => f.total))} ms`);
const ganancia = med(filas.map((f) => f.total)) - med(filas.map((f) => f.primero));
console.log(`  el streaming ahorraria ${ganancia} ms de silencio (${Math.round((ganancia / med(filas.map((f) => f.total))) * 100)}% del total)`);

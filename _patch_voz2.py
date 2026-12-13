import pathlib

p = pathlib.Path('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/demo/voz/index.html')
s = p.read_text(encoding='utf-8')

# ── 1) un fallo del mp3 ya no lo desactiva para siempre ───────────────────────
s = s.replace("let ttsReal = true;\nconst cacheTTS = new Map();",
"""let ttsReal = true;
let fallosTTS = 0;          // se desactiva tras 3 fallos SEGUIDOS, no al primero
let motivoTTS = '';         // por qué se cayó al navegador (se muestra)
let motorUsado = '';
const cacheTTS = new Map();""")

s = s.replace("""      try {
        if (!opciones.encolar) pararAudio();
        await hablarReal(dicho, tono);
      } catch (e) {
        ttsReal = false;                     // una vez que falla, no se reintenta en balde
        hablarNavegador(dicho, tono, { ...opciones, forzarNavegador: true });
      }""","""      try {
        if (!opciones.encolar) pararAudio();
        await hablarReal(dicho, tono);
        motorUsado = 'mp3'; fallosTTS = 0; motivoTTS = '';
      } catch (e) {
        fallosTTS++; motivoTTS = String(e && e.message ? e.message : e);
        if (fallosTTS >= 3) ttsReal = false;      // tres seguidos: se deja el mp3
        motorUsado = 'navegador';
        hablarNavegador(dicho, tono, { ...opciones, forzarNavegador: true });
      }""")

# ── 2) el botón de probar la voz rearma el mp3 (gesto de usuario de verdad) ────
s = s.replace("$('probadvoz').onclick = () => hablar('Uno, dos, tres. Esta es la voz del motor, frase a frase.', 'entusiasta');",
'''$('probadvoz').onclick = () => {
  ttsReal = true; fallosTTS = 0; motivoTTS = '';   // rearmar: el clic es un gesto válido
  hablar('Uno, dos, tres. Esta es la voz del motor, frase a frase.', 'entusiasta');
};''')

# ── 3) decir QUÉ motor habló (y por qué, si cayó) ──────────────────────────────
s = s.replace("    '<span class=\"chip\">' + r.prompts.length + ' llamada(s)</span>' +",
              "    '<span class=\"chip\">' + r.prompts.length + ' llamada(s)</span>' +\n"
              "    '<span class=\"chip ' + (motorUsado === 'mp3' ? 'ok' : 'amb') + '\">voz: ' + (motorUsado || '—') +\n"
              "      (motorUsado === 'navegador' && motivoTTS ? ' (' + motivoTTS + ')' : '') + '</span>' +")

# ── 4) memoria: un solo contador (el del historial) ───────────────────────────
s = s.replace("const m = { hist: String(hist ?? ''), turno: Number(turno ?? 0) };",
              "const lineas = String(hist ?? '').split(NL).filter((x) => x.startsWith('A: ')).length;\n"
              "    const m = { hist: String(hist ?? ''), turno: lineas };")
s = s.replace("    llamadas + ' llamada(s) · memoria ' + leerMemoria().turno + ' turno(s)';",
              "    'memoria ' + leerMemoria().turno + ' turno(s) · host ' +\n"
              "    String(hostBueno || HOSTS[0]).replace('https://', '') + ' · llamadas ' + llamadas;")

p.write_text(s, encoding='utf-8')
print('mp3 con reintento, motor visible y contadores cuadrados')

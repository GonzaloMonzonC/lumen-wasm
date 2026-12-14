import pathlib

H = pathlib.Path('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/demo/voz/index.html')
s = H.read_text(encoding='utf-8')
hecho = []


def rep(viejo, nuevo, nombre):
    global s
    n = s.count(viejo)
    assert n == 1, f'{nombre}: {n} ocurrencias'
    s = s.replace(viejo, nuevo, 1)
    hecho.append(nombre)


# 1) modo de locución por URL (?tts=frase|bloque|bloque-lead) para comparar de oído
rep("""let cadenaVoz = 0;""",
    """let cadenaVoz = 0;
/* CÓMO SE MANDA CADA BLOQUE AL MOTOR DE VOZ (se elige por URL para comparar de oído):
   · frase       = una locución por frase (lo de antes; más arranques de audio)
   · bloque      = TODO el bloque en UNA locución (menos arranques)
   · bloque-lead = igual, pero con «… » delante: la pausa del principio se come la
                   rampa del dispositivo y la primera palabra entra entera.
   Cada arranque de audio en Windows reinicia una rampa que se come el principio:
   menos arranques = menos palabras a medias. */
const MODO_TTS = (() => {
  const q = new URLSearchParams(location.search).get('tts');
  if (q && /^(frase|bloque|bloque-lead)$/.test(q)) { try { localStorage.setItem('lw_tts', q); } catch {} return q; }
  try { const g = localStorage.getItem('lw_tts'); if (g) return g; } catch {}
  return 'frase';
})();
let nLocuciones = 0;      // cuántas locuciones se han mandado (se enseña en los chips)""",
    'modo TTS')

# 2) hablarBloques construye las locuciones según el modo
rep("""  const ultima = b.frases.length - 1;
  b.frases.forEach((f, k) => {""",
    """  // según el modo: una locución por frase, o todo el bloque de una vez
  const piezas = MODO_TTS === 'frase'
    ? b.frases.slice()
    : [b.frases.join(' ')];
  if (MODO_TTS === 'bloque-lead' && piezas[0]) piezas[0] = '… ' + piezas[0];
  nLocuciones += piezas.length;
  const ultima = piezas.length - 1;
  piezas.forEach((f, k) => {""",
    'piezas por modo')

rep("""  b.frases.forEach((f, k) => {
    const pr = prosodiaFrase(b, k);""",
    """  piezas.forEach((f, k) => {
    const pr = prosodiaFrase(b, k > 0 && MODO_TTS !== 'frase' ? 1 : k);""",
    'prosodia con piezas')

# 3) contador por respuesta en los chips (para que se pueda reportar)
rep("""  $('via').innerHTML = '<span class="chip on">' + etiqueta + '</span>' +""",
    """  $('via').innerHTML = '<span class="chip on">' + etiqueta + '</span>' +
    '<span class="chip" title="locuciones mandadas al motor de voz (menos = menos arranques)">tts: ' + MODO_TTS + ' · ' + nLocuciones + ' loc.</span>' +""",
    'chip del modo tts')

# 4) reiniciar el contador en cada respuesta
rep("""  const t0 = performance.now();
  /* Si la rutina pregunta, se abre el modal y se ESPERA (el motor cede aquí).""",
    """  const t0 = performance.now();
  nLocuciones = 0;
  /* Si la rutina pregunta, se abre el modal y se ESPERA (el motor cede aquí).""",
    'contador a cero')

H.write_text(s, encoding='utf-8')
print('index.html:', ' · '.join(hecho))

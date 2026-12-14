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


# 1) selector de voz del ecosistema
rep("""      <option value="ecos">voz del ecosistema (mp3 · sin cortes de rampa)</option>""",
    """      <option value="ecos">voz del ecosistema (mp3 · sin cortes de rampa)</option>""",
    'noop ecos')

rep("""      <label class="nota" for="proveedor" style="margin:0">modelo</label>""",
    """      <label class="nota" for="vozecos" style="margin:0" title="voz del ecosistema (Aura-2)">voz mp3</label>
      <select id="vozecos" class="sel">
        <option value="nestor">Néstor</option>
        <option value="alvaro">Álvaro</option>
        <option value="javier">Javier</option>
        <option value="sirio">Sirio</option>
        <option value="aquila">Aquila</option>
        <option value="celeste">Celeste</option>
        <option value="estrella">Estrella</option>
        <option value="diana">Diana</option>
        <option value="selena">Selena</option>
        <option value="carina">Carina</option>
      </select>
      <label class="nota" for="proveedor" style="margin:0">modelo</label>""",
    'selector de voz mp3')

# 2) el tono YA NO cambia de voz: sorprendia con otro acento ("tropical")
rep("""const VOZ_POR_TONO = { entusiasta: 'carina', serio: 'nestor', duda: 'aquila' };""",
    """/* Antes el TONO cambiaba de voz (entusiasta -> carina, duda -> aquila): la misma
   respuesta podía sonar con acento distinto según el tono, y sonaba a sorpresa
   ("va tropical"). Ahora manda SIEMPRE la voz elegida; el tono solo cambia ritmo. */
const VOZ_POR_TONO = {};""",
    'casting fijo')

# 3) ritmo del mp3 (se oía pausado): se puede subir sin tocar el servidor
rep("""const COLCHON_MS = (() => {""",
    """/* Ritmo de reproducción del mp3: se oía pausado. 1.0 = como viene del servidor.
   ?rate=1.15 lo cambia y se recuerda (por encima de 1.25 empieza a sonar a pito). */
const RATE_ECOS = (() => {
  const q = Number(new URLSearchParams(location.search).get('rate'));
  if (q >= 0.8 && q <= 1.3) { try { localStorage.setItem('lw_rate_ecos', String(q)); } catch {} return q; }
  try { const g = Number(localStorage.getItem('lw_rate_ecos')); if (g >= 0.8 && g <= 1.3) return g; } catch {}
  return 1.12;
})();
const COLCHON_MS = (() => {""",
    'ritmo del mp3')

rep("""  const rate = Math.max(0.9, Math.min(1.1, t.rate));
  const vozBloque = b.voz === 'cita' ? vozParaTono('serio') : vozParaTono(tt);""",
    """  const rate = Math.max(0.85, Math.min(1.2, t.rate)) * RATE_ECOS;
  const vozBloque = vozEco;          // la voz que ha elegido el usuario, sin sorpresas""",
    'rate y voz en ecos')

# 4) el ';' hacía esperar mucho: en el texto para el oído pasa a coma
rep("""  s = s.replace(/\\brag:query\\b/g, 'la búsqueda');""",
    """  s = s.replace(/;/g, ',');                       // el ';' mete una pausa larguísima
  s = s.replace(/\\brag:query\\b/g, 'la búsqueda');""",
    'punto y coma a coma')

# 5) el selector guarda la voz
rep("""$('cultura').value = cultura;""",
    """$('vozecos').value = VOCES.includes(vozEco) || vozEco ? vozEco : 'nestor';
$('vozecos').onchange = () => {
  vozEco = $('vozecos').value;
  try { localStorage.setItem('lw_voz_eco', vozEco); } catch {}
};
$('cultura').value = cultura;""",
    'handler de voz mp3')

H.write_text(s, encoding='utf-8')
print('index.html:', ' · '.join(hecho))

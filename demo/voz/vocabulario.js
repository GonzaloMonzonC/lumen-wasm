/* Correccion del DICTADO (STT) con el vocabulario del corpus (vocabulario.json).
 *
 * Lo inverso de pronunciacion.json: alli «como se DICE» un termino (para el TTS); aqui
 * «que termino es» cuando el reconocedor lo transcribe mal («salo» → «Zalo»,
 * «lumen» → «LUMEN», «pdebe» → «PDB»...).
 *
 * Reglas CONSERVADORAS (no queremos tocar palabras normales):
 *   - si la palabra ya es un termino (sin mirar caja/acentos) → se pone la forma canonica;
 *   - si su CLAVE FONETICA espanola coincide con un termino (s/z/c→s, b/v, j/g, ll/y,
 *     h muda, qu→k...) → es ese termino;
 *   - si esta a distancia 1 (2 en palabras >=8) de un termino y no hay empate → ese;
 *   - en cualquier otro caso se deja tal cual.
 * Todo puro (sin DOM): medible en Node — corpus/_t_vocab.mjs.
 */

export function normalizar(w) {
  return String(w || '').toLowerCase()
    .normalize('NFD').split('')
    .filter((c) => { const n = c.codePointAt(0); return n < 0x300 || n > 0x36f; })
    .join('');
}

/* Clave fonetica para castellano (lo que el STT confunde). */
export function claveFonetica(w) {
  let s = normalizar(w).replace(/[^a-z0-9]/g, '');
  s = s.replace(/h/g, '');
  s = s.replace(/qu/g, 'k');
  s = s.replace(/c(?=[ei])/g, 's');
  s = s.replace(/c/g, 'k');
  s = s.replace(/z/g, 's');
  s = s.replace(/v/g, 'b');
  s = s.replace(/ll/g, 'y');
  s = s.replace(/g(?=[ei])/g, 'j');
  return s;
}

/* Levenshtein (la que usaremos para las distancias cortas). */
export function distancia(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = new Array(n + 1);
  let cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      const coste = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + coste);
    }
    const t = prev; prev = cur; cur = t;
  }
  return prev[n];
}

/* crearCorrector(terminos) → { corregir(texto), terminos } */
export function crearCorrector(terminos = []) {
  const mapa = new Map();       // normalizado → canonico
  const porClave = new Map();   // clave fonetica → [canonico]
  const lista = [];
  for (const t of terminos) {
    const tt = String(t || '');
    const n = normalizar(tt).replace(/[^a-z0-9]/g, '');
    if (!n) continue;
    mapa.set(n, tt);
    const k = claveFonetica(tt);
    if (!porClave.has(k)) porClave.set(k, []);
    const arr = porClave.get(k);
    if (!arr.includes(tt)) arr.push(tt);
    lista.push(tt);
  }

  function corregirToken(tok) {
    const n = normalizar(tok).replace(/[^a-z0-9]/g, '');
    if (n.length < 3) return tok;
    if (mapa.has(n)) return mapa.get(n);                 // ya es un termino → forma canonica
    const ck = claveFonetica(tok);
    const cands = porClave.get(ck);
    if (cands && cands.length) {
      if (cands.length === 1) return cands[0];
      // varias con la misma clave: la mas parecida; si empatan, no se toca
      let best = null, bd = 99, empate = false;
      for (const c of cands) {
        const d = distancia(n, normalizar(c).replace(/[^a-z0-9]/g, ''));
        if (d < bd) { bd = d; best = c; empate = false; }
        else if (d === bd) empate = true;
      }
      if (best && !empate) return best;
      return tok;
    }
    if (n.length >= 5) {
      let best = null, bd = 99, empate = false;
      for (const t of lista) {
        const tn = normalizar(t).replace(/[^a-z0-9]/g, '');
        if (Math.abs(tn.length - n.length) > 1) continue;
        const d = distancia(n, tn);
        if (d < bd) { bd = d; best = t; empate = false; }
        else if (d === bd) empate = true;
      }
      const tope = n.length >= 8 ? 2 : 1;
      if (best && !empate && bd <= tope) return best;
    }
    return tok;
  }

  function corregir(texto) {
    const s = String(texto || '');
    // separa palabras y conserva separadores (espacios, puntuacion...)
    const partes = s.split(/([A-Za-z\u00c0-\u024f0-9]+)/);
    for (let i = 1; i < partes.length; i += 2) partes[i] = corregirToken(partes[i]);
    return partes.join('');
  }

  return { corregir, terminos: lista.slice() };
}

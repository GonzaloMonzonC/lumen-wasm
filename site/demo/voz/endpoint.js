/* Endpointing semántico ligero — la idea de `semantic_vad` de OpenAI (Realtime API)
 * traída a nuestro live sin modelo ni servidor.
 *
 * OpenAI: un clasificador puntúa si el usuario TERMINÓ de hablar; si es probable que
 * sí → no espera; si la frase "se deja caer" → espera más. Además `eagerness`
 * (low/auto/high) fija la espera MÁXIMA.
 *
 * Aquí se hace con el texto del dictado (parcial o final):
 *   - acaba en ? ! .            → frase cerrada → espera CORTA   (250 ms / 400 ms iOS)
 *   - acaba en conector/artículo → va a seguir    → espera LARGA  (1000 ms / 1600 ms iOS)
 *   - cualquier otra cosa       → espera MEDIA    (500 ms / 1100 ms iOS)
 *   - eagerness: high ×0.6 · low ×1.5 (como OpenAI: high corta antes, low deja hablar)
 *
 * Todo puro (sin DOM ni timers): se mide en Node — corpus/_t_endpoint.mjs.
 */

/* Palabras que, en castellano hablado, dejan la frase "abierta" (esperando algo más). */
export const CONECTORES = new Set([
  'y', 'e', 'o', 'u', 'ni', 'que', 'pero', 'porque', 'pues', 'sino', 'aunque', 'mientras',
  'cuando', 'como', 'donde', 'si', 'a', 'al', 'de', 'del', 'en', 'con', 'sin', 'para',
  'por', 'los', 'las', 'un', 'una', 'unos', 'unas', 'el', 'la', 'lo', 'mi', 'mis', 'tu',
  'tus', 'su', 'sus', 'este', 'esta', 'ese', 'esa', 'esto', 'eso', 'mas', 'más',
  'tambien', 'también', 'ademas', 'además', 'entre', 'hacia', 'hasta', 'segun', 'según',
  'sobre', 'tras', 'me', 'te', 'le', 'nos', 'os', 'se',
]);

/* Palabras con las que empieza una pregunta en castellano (cuando el STT no pone «?»). */
export const INTERROGATIVAS = new Set([
  'que', 'como', 'cuando', 'donde', 'cual', 'cuales', 'cuanto', 'cuanta', 'cuantos',
  'cuantas', 'quien', 'quienes', 'cómo', 'cuándo', 'dónde', 'cuál', 'cuáles', 'cuánto',
  'cuánta', 'cuántos', 'cuántas', 'quién', 'quiénes',
]);

const FIN_FRASE = /[?!.…]$/;
const ULTIMA_PALABRA = /[a-z\u00e1\u00e9\u00ed\u00f3\u00fa\u00fc\u00f10-9]+$/;
const PRIMERA_PALABRA = /^[a-z\u00e1\u00e9\u00ed\u00f3\u00fa\u00fc\u00f10-9]+/;

function esPregunta(t) {
  if (/^¿/.test(t)) return true;
  const low = t.toLowerCase();
  if (/^por\s+qu[e\u00e9]\b/.test(low)) return true;
  const m = low.match(PRIMERA_PALABRA);
  return !!(m && INTERROGATIVAS.has(m[0]));
}

/* esperaSemantica(texto, { esIOS, eagerness }) → milisegundos de silencio a esperar */
export function esperaSemantica(texto, opciones = {}) {
  const esIOS = !!opciones.esIOS;
  const eagerness = opciones.eagerness || 'auto';
  const CORTA = esIOS ? 400 : 250;
  const MEDIA = esIOS ? 1100 : 500;
  const LARGA = esIOS ? 1600 : 1000;

  const t = String(texto || '').trim();
  // plano = minúsculas y SIN acentos — igual que hace la rutina M (demo/voz/espera.m)
  const plano = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let ms = MEDIA;
  if (t) {
    if (FIN_FRASE.test(plano)) {
      ms = CORTA;                                   // frase cerrada: ya está
    } else {
      const m = plano.match(ULTIMA_PALABRA);
      if (m && CONECTORES.has(m[0])) ms = LARGA;    // "…quiero saber de" → va a seguir
      else if (esPregunta(plano)) ms = CORTA;       // "qué es el protocolo" sin «?» → pregunta cerrada
    }
  }
  if (eagerness === 'high') ms = Math.round(ms * 0.6);
  else if (eagerness === 'low') ms = Math.round(ms * 1.5);
  return ms;
}

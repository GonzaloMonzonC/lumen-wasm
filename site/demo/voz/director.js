/* DIRECTOR DE VOZ para la demo — ideas portadas de `gen_director_audio.py`
 * (el director de los audiolibros de LUMEN: pausas reales entre segmentos, prosodia
 * por tipo de texto y texto arreglado PARA EL OÍDO).
 *
 * Lo que NO se puede portar: el énfasis palabra a palabra (edge-tts lleva SSML; aquí
 * solo hay rate/pitch/volume por locución) y el silencio medido (aquí son temporizadores).
 *
 * Lo que sí, y es lo que se nota:
 *  1) PAUSAS de verdad entre bloques (antes las frases se pisaban unas a otras);
 *  2) PROSODIA por tipo: los títulos más lentos y graves, las listas algo más rápidas,
 *     y la PRIMERA frase del párrafo más lenta (es la que peor se entiende si entra rápido);
 *  3) TEXTO PARA EL OÍDO (`paraElOido`): fuera URLs y rutas, siglas separadas, símbolos
 *     que el sintetizador lee fatal.
 */

const ROMANOS = { i: 'uno', ii: 'dos', iii: 'tres', iv: 'cuatro', v: 'cinco', vi: 'seis',
  vii: 'siete', viii: 'ocho', ix: 'nueve', x: 'diez', xi: 'once', xii: 'doce' };

/* ── texto para el OÍDO (no para la pantalla) ────────────────────────────── */

/* ── DICCIONARIO DE PRONUNCIACIÓN ──────────────────────────────────────────
 * Cómo se DICE cada término del corpus (demo/voz/pronunciacion.json). Se aplica por
 * TOKEN, no con una expresión regular gigante: así «RAG,» conserva la coma y no hay
 * escapes que se rompan. Sensible a mayúsculas a propósito: «rag» en minúscula puede
 * ser otra cosa.
 */
const SIGNOS = '¿¡"“”()[]{}«»,.;:!?…—–-';
let DICC = null;

export function configurarDiccionario(mapa) {
  DICC = (mapa && typeof mapa === 'object') ? mapa : null;
  return DICC ? Object.keys(DICC).length : 0;
}

export function aplicarDiccionario(t) {
  if (!DICC) return String(t == null ? '' : t);
  return String(t).split(' ').map((w) => {
    let ini = 0;
    let fin = w.length;
    while (ini < fin && SIGNOS.indexOf(w[ini]) >= 0) ini++;
    while (fin > ini && SIGNOS.indexOf(w[fin - 1]) >= 0) fin--;
    const nucleo = w.slice(ini, fin);
    const rep = DICC[nucleo];
    if (rep === undefined) return w;
    return w.slice(0, ini) + rep + w.slice(fin);
  }).join(' ');
}

/** Arregla lo que el sintetizador lee mal. Conservador: solo lo que está medido. */
export function paraElOido(t) {
  let s = aplicarDiccionario(String(t == null ? '' : t));   // primero el diccionario
  s = s.replace(/https?:\/\/\S+/gi, ' ');                       // URLs
  s = s.replace(/\b[\w.-]+\/[\w./-]+\.(?:rs|js|mjs|py|json|md|html|css|astro)\b/gi, ' ');  // rutas de fichero
  s = s.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:h|am|pm)?\b/gi, (m) => m.replace(':', ' y ')); // 3:45 → 3 y 45
  s = s.replace(/\s*->\s*|\s*→\s*/g, ', ');                     // flechas
  s = s.replace(/(\d)\s*%/g, '$1 por ciento');
  /* UNIDADES: se dicen como se hablan. «5254 ms» sonaba a «emes» (Gonzalo, 14-dic).
     Solo cuando van pegadas a un número: así «ms» no toca palabras normales. */
  s = s.replace(/(\d)\s*ms\b/gi, '$1 milisegundos');
  s = s.replace(/(\d)\s*s\b/g, '$1 segundos');
  s = s.replace(/(\d)\s*MB\b/g, '$1 megas');
  s = s.replace(/(\d)\s*GB\b/g, '$1 gigas');
  s = s.replace(/(\d)\s*TB\b/g, '$1 teras');
  s = s.replace(/(\d)\s*KB\b/g, '$1 kilobytes');
  s = s.replace(/(\d)\s*kg\b/g, '$1 kilos');
  s = s.replace(/(\d)\s*km\b/g, '$1 kilómetros');
  s = s.replace(/(\d)\s*cm\b/g, '$1 centímetros');
  s = s.replace(/(\d)\s*mm\b/g, '$1 milímetros');
  s = s.replace(/(\d)\s*Hz\b/g, '$1 hercios');
  s = s.replace(/(\d)\s*€/g, '$1 euros');
  s = s.replace(/(\d)\.(\d)/g, '$1,$2');                        // 2.5 -> 2,5 (se dice «coma»)
  s = s.split('etc.').join('etcétera');   // sin regex: los escapes se rompen
  s = s.replace(/\bp\.\s*ej\./gi, 'por ejemplo');
  s = s.replace(/\bn[º°]\s*/gi, 'número ');
  s = s.replace(/\bvs\.?\s/gi, 'frente a ');
  s = s.replace(/\bM-Light\b/gi, 'M Light');                    // «em light», no «eme-guión-light»
  s = s.replace(/\bMVM\b/g, 'M V M');
  s = s.replace(/\bPDB\b/g, 'P D B');
  s = s.replace(/\bLLM\b/g, 'L L M');
  s = s.replace(/\bRAG\b/g, 'RAG');
  s = s.replace(/\bLUMEN OS\b/g, 'Lumen OS');
  s = s.replace(/;/g, ',');                       // el ';' mete una pausa larguisima
  s = s.replace(/\brag:query\b/g, 'la búsqueda');
  s = s.replace(/\bllm:call\b/g, 'la llamada al modelo');
  s = s.replace(/\b[A-Z]\.[A-Z]\.\b/g, (m) => m.replace(/\./g, ' ')); // J.M. → J M
  s = s.replace(/[`*_#>]+/g, ' ');
  // OJO: solo espacios y tabuladores. Colapsar todo el espacio en blanco se comia
  // los saltos dobles y el director perdia los parrafos (medido: 2 bloques -> 1).
  // Sin escapes en el fuente: con fromCharCode no hay forma de que se rompa.
  const nl = String.fromCharCode(10), tab = String.fromCharCode(9);
  s = s.split(nl).map((l) => l.split(tab).join(" ").replace(/ {2,}/g, " ").trim()).join(nl).trim();
  return s;
}

/* ── segmentación con prosodia y pausas ──────────────────────────────────── */

const PAUSA = { parrafo: 520, titulo: 420, lista: 260, corto: 300, cita: 380 };
/* Si el navegador solo tiene UNA voz en español, la cita se distingue bajando el tono:
   sin esto, la cita sonaría igual que la respuesta y no se notaría dónde empieza. */
export const PITCH_CITA_SIN_VOZ = 0.82;

/** Corta un párrafo en frases (respeta abreviaturas corrientes). */
function frases(texto) {
  const trozos = String(texto).match(/[^.!?…]+[.!?…]+["»)]*|[^.!?…]+$/g) || [];
  return trozos.map((f) => f.trim()).filter((f) => f.length > 1);
}

/** Parte un texto en trozos alternos: lo de fuera de « » y lo de dentro (cita). */
function trozosConCita(texto) {
  const partes = String(texto).split(/[«“]([^»”]*)[»”]/g);
  const salida = [];
  for (let i = 0; i < partes.length; i++) {
    const t = (partes[i] || '').trim();
    if (!t) continue;
    salida.push({ cita: i % 2 === 1, texto: t });   // los impares son el contenido citado
  }
  return salida;
}

/**
 * Devuelve los BLOQUES que hay que decir, cada uno con su prosodia y la pausa
 * que va DESPUÉS. Dentro de un bloque las frases se encolan de golpe (sin huecos).
 * `voz`: 'principal' o 'cita' (lo que va entre « » — la «voz de máquina» de los libros).
 * @returns {{tipo:string, voz:string, frases:string[], rate:number, pitch:number, pausaMs:number}[]}
 */
export function segmentar(texto, opciones = {}) {
  const base = Number(opciones.rate) || 1;
  const pitchBase = Number(opciones.pitch) || 1;
  const crudo = String(texto == null ? '' : texto).replace(/\r/g, '');
  const bloques = [];

  for (const trozo of crudo.split(/\n{2,}/)) {
    const limpio = trozo.trim();
    if (!limpio) continue;

    const esTitulo = /^#{1,6}\s/.test(limpio);
    const lineas = limpio.split('\n').map((l) => l.trim()).filter(Boolean);

    if (esTitulo) {
      const t = frases(limpio.replace(/^#{1,6}\s*/, '').replace(/\s*#+\s*$/, ''));
      if (t.length) bloques.push({ tipo: 'titulo', voz: 'principal', frases: t, rate: base * 0.95, pitch: pitchBase * 0.95, pausaMs: PAUSA.titulo });
      continue;
    }

    // bloque de lista: cada elemento es un bloque corto (respira entre puntos)
    const esLista = lineas.every((l) => /^[-*•]\s+/.test(l) || /^\d+[.)]\s+/.test(l));
    if (esLista) {
      for (const l of lineas) {
        const t = frases(l.replace(/^[-*•]\s+/, '').replace(/^\d+[.)]\s+/, ''));
        if (t.length) bloques.push({ tipo: 'lista', voz: 'principal', frases: t, rate: base * 1.05, pitch: pitchBase, pausaMs: PAUSA.lista });
      }
      continue;
    }

    // párrafo normal: puede llevar CITAS « » dentro -> se parten en bloques aparte,
    // que la página lee con otra voz (la «voz de máquina» de los audiolibros).
    for (const trozo of trozosConCita(lineas.join(' '))) {
      const t = frases(trozo.texto);
      if (!t.length) continue;
      if (trozo.cita) {
        bloques.push({ tipo: 'cita', voz: 'cita', frases: t, rate: base * 0.96, pitch: pitchBase * 0.92, pausaMs: PAUSA.cita });
      } else {
        bloques.push({ tipo: 'parrafo', voz: 'principal', frases: t, rate: base, pitch: pitchBase, pausaMs: PAUSA.parrafo });
      }
    }
  }

  return bloques;
}

/** Ajusta el rate de la PRIMERA frase de cada bloque (más lenta: entra mejor). */
export function prosodiaFrase(bloque, indiceFrase) {
  const rate = indiceFrase === 0 ? bloque.rate * 0.95 : bloque.rate;
  return { rate: Number(rate.toFixed(3)), pitch: bloque.pitch };
}

export { PAUSA };

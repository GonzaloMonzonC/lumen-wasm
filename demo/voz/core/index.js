/* Núcleo de voz LUMEN — fachada.
 *
 * Uso mínimo (cualquier proyecto, en navegador o en Node con almacén en memoria):
 *
 *   import { crearNucleo, crearAlmacen, almacenDeMemoria } from './core/index.js';
 *   const nucleo = crearNucleo({
 *     almacen: crearAlmacen(localStorage),
 *     wasm: () => import('../pkg/lumen_mlight.js?n=' + Math.random()),
 *     urlCorpus: '../rag/corpus.json',
 *     urlRutina: './voz.m',
 *   });
 *   await nucleo.cargar();
 *   const r = await nucleo.preguntar('¿qué es el digest recalculable?');
 *   // r = { out, ctx, via, tono, html, error, total, tLLM, prompts, errorModelo, continuaciones }
 *
 * Piezas (todas sin DOM y con dependencias inyectadas):
 *   almacen.js  crearAlmacen / almacenDeMemoria   (JSON get/set seguro)
 *   memoria.js  crearMemoria · crearNotas · crearActa
 *   cadena.js   crearCadena   frontera → free → continuación
 *   motor.js    crearMotor    corpus RAG + wasm + ejecutar rutina
 *   voz.js      crearVoz      TTS (mp3/navegador), bloques, eco, pausa, pasos
 *   sesion.js   crearSesion   el turno: preguntar()
 */
import { crearAlmacen, almacenDeMemoria } from './almacen.js';
import { crearMemoria, crearNotas, crearActa } from './memoria.js';
import { crearCadena } from './cadena.js';
import { crearMotor } from './motor.js';
import { crearVoz } from './voz.js';
import { crearSesion } from './sesion.js';

export { crearAlmacen, almacenDeMemoria, crearMemoria, crearNotas, crearActa, crearCadena, crearMotor, crearVoz, crearSesion };
export { NL, palabras } from './util.js';
export { esDominio, esDominioHilo, esGenerica, pidenIntro, esAnafora } from './sesion.js';

export function crearNucleo({
  almacen,
  wasm, urlCorpus, urlRutina, fetchImpl,
  worker, hosts, modelos, frontera, razonamiento = '',
  voz: opVoz = {},
  memoria: opMemoria = {}, notas: opNotas = {}, acta: opActa = {},
  cadena: opCadena = {},
  foco, largo, usarLLM, rutina, preguntarUsuario, registrarHueco, alPrompt,
} = {}) {
  const al = almacen || crearAlmacen(almacenDeMemoria());
  const motor = crearMotor({ wasm, urlCorpus, urlRutina, fetchImpl });
  const cadena = crearCadena({ almacen: al, fetchImpl, worker, hosts, modelos, frontera, razonamiento, ...opCadena });
  const voz = crearVoz({ almacen: al, pideApi: cadena.pideApi, ...opVoz });
  cadena.alPaso = voz.decirPaso;
  const memoria = crearMemoria({ almacen: al, ...opMemoria });
  const notas = crearNotas({ almacen: al, ...opNotas });
  const acta = crearActa({ almacen: al, docsDe: (id) => motor.porId.get(id), ...opActa });
  const sesion = crearSesion({ motor, cadena, memoria, notas, acta, voz, foco, largo, usarLLM, rutina, preguntarUsuario, registrarHueco, alPrompt });
  return {
    almacen: al, motor, cadena, voz, memoria, notas, acta, sesion,
    cargar: () => motor.cargar(),
    preguntar: (entrada, opciones) => sesion.preguntar(entrada, opciones),
  };
}

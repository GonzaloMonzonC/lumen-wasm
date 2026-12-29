/* tslint:disable */
/* eslint-disable */

/**
 * Compile M code into an opaque binary bytecode (JSON-serialized Program).
 * Returns a `Uint8Array` that you pass to `m_execute`.
 * Throws a JS error if compilation fails.
 */
export function m_compile(code: string): Uint8Array;

/**
 * Execute compiled bytecode against in-memory ^GLOBALes.
 *
 * `compiled`: output of `m_compile` (Uint8Array)
 * `globals_json`: JSON array of global entries to preload, e.g.
 *   `[{"ns":"VENTAS","subs":["total"],"value":5000}]`
 *
 * Returns the M `WRITE` output as a string.
 */
export function m_execute(compiled: Uint8Array | number[], globals_json: string): string;

/**
 * Ejecuta M y resuelve todas las esperas (LLM y usuario) por sí sola.
 *
 * Parámetros:
 *   - `compiled`: bytecode de `m_compile`.
 *   - `globals_json`: globals de la ejecución anterior (`[]` la primera vez).
 *   - `routines_json`: mapa `{"NOMBRE": "fuente M"}` o `{}`.
 *   - `llm_cb`: `async (id, provider, model, prompt, system) => string`.
 *     Si es `null`, cualquier `llm:call` devuelve un error M en vez de colgar.
 *   - `user_cb`: `async (id, pregunta) => string`. Opcional.
 *
 * Devuelve el JSON `{state, globals, error}` de la última reanudación, o sea
 * el mismo contrato que `m_execute_routines_out` — así el consumidor no
 * cambia nada más.
 */
export function m_execute_async(compiled: Uint8Array | number[], globals_json: string, routines_json: string, llm_cb?: Function | null, user_cb?: Function | null): Promise<any>;

/**
 * Execute M code with preloaded ^GLOBAL data from a DDP server.
 * Detects writes by comparing before/after snapshots.
 */
export function m_execute_ddp(compiled: Uint8Array | number[], globals_json: string, writable_ns: string): string;

/**
 * Execute and return full result: output + all variables + ^GLOBAL state.
 * Returns JSON: `{"output": "...", "vars": {...}, "globals": [...]}`
 */
export function m_execute_raw(compiled: Uint8Array | number[], globals_json: string): string;

/**
 * Ejecuta (o REANAUDA con `state_json`) hasta yield o fin. Para el device
 * $DEVICE("llm:call") en WASM: cuando el M pide LLM, run_slice devuelve
 * Yielded; el JS procesa el job con el gateway e inyecta el resultado, luego
 * vuelve a llamar con el state devuelto. Devuelve JSON:
 * {"ok":bool,"yielded":bool,"state":{...}|null,"output":"...","globals":[...],"error":null}
 */
export function m_execute_resume(compiled: Uint8Array | number[], globals_json: string, state_json?: string | null): string;

/**
 * Reanuda una ejecución cedida, con RUTINAS cargadas, y devuelve
 * `{state, globals, error}`.
 *
 * `m_execute_resume` no acepta rutinas: al retomar un agente que hace
 * `D ETIQUETA^RUTINA` daría MROUTINE. Esta versión cierra el ciclo completo
 * del navegador: ejecutar -> cede (llm:call) -> m_llm_inject -> reanudar.
 */
export function m_execute_resume_routines(compiled: Uint8Array | number[], globals_json: string, routines_json: string, state_json: string): string;

/**
 * Ejecuta bytecode M con GLOBALS y RUTINAS.
 *
 * `routines_json` es `{"NOMBRE":"source M", ...}`. Sin esto el navegador solo
 * puede ejecutar código inline: `D ETIQUETA^RUTINA` da MROUTINE porque
 * `from_entries()` no carga rutinas.
 *
 * Devuelve el mismo JSON de estado que `m_execute`.
 */
export function m_execute_routines(compiled: Uint8Array | number[], globals_json: string, routines_json: string): string;

/**
 * Ejecuta bytecode M con GLOBALS + RUTINAS y devuelve `{state, globals}`.
 *
 * `globals` es el array de `GlobalEntry` resultante: el JS debe guardarlo y
 * pasarlo como `globals_json` en la siguiente llamada. Sin esto la PDB del
 * navegador no persiste entre ejecuciones (cada `m_execute*` crea host nuevo).
 *
 * Uso desde JS:
 *   let { state, globals } = JSON.parse(m.m_execute_routines_out(prog, g, r));
 *   // ... siguiente llamada con JSON.stringify(globals)
 */
export function m_execute_routines_out(compiled: Uint8Array | number[], globals_json: string, routines_json: string): string;

/**
 * Inyecta el resultado de un job LLM (lo llama el JS tras llamar al gateway).
 * El id se acepta como f64 (JS Number) para evitar BigInt en el glue.
 */
export function m_llm_inject(id: number, result: string): void;

/**
 * Jobs LLM pendientes que el JS debe procesar (device WASM sin threads).
 * Devuelve JSON: [[id, provider, model, prompt, system], ...] y los marca como enviados.
 */
export function m_llm_pending(): string;

/**
 * Inyecta la respuesta del humano al job user id.
 */
export function m_user_inject(id: bigint, answer: string): void;

/**
 * Jobs USER pendientes: $DEVICE("user:ask", pregunta) → el JS debe mostrar
 * la pregunta al humano. JSON: [[id, pregunta], ...]
 */
export function m_user_pending(): string;

/**
 * Version string.
 */
export function m_version(): string;

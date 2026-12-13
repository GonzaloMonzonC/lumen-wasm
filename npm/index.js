/**
 * lumen-wasm — el motor de reglas de LUMEN en tu proceso.
 *
 *   import { crearMotor } from "lumen-wasm";
 *   const motor = await crearMotor();
 *   const r = await motor.ejecutar('S ^total=100*1.21');
 *   r.salida    // lo que el programa escribió (W)
 *   r.globals   // ^total = 121
 *   r.digest    // huella canónica del estado (v1)
 *
 * El motor es PURO: no guarda nada entre llamadas. El estado entra y sale en
 * `globals`, así que la persistencia la decides tú (memoria, fichero, IndexedDB).
 */

const VERSION_DIGEST = "v1";
const SIG = 12;

let _mod = null;
let _n = 0;

/* Instancia NUEVA. El motor guarda el estado de ejecución DENTRO del módulo:
   reanudar sobre uno ya usado reproduce el estado final de la vez anterior en
   lugar de ejecutar. Una ejecución = una instancia (medido: ~11 ms). */
async function cargarFresco() {
  _n++;
  const mod = await import(`./pkg/lumen_mlight.js?n=${_n}`);
  const esNode = typeof process !== "undefined" && process.versions && process.versions.node;
  if (esNode) {
    const { readFile } = await import("node:fs/promises");
    const { fileURLToPath } = await import("node:url");
    const bytes = await readFile(fileURLToPath(new URL("./pkg/lumen_mlight_bg.wasm", import.meta.url)));
    await mod.default({ module_or_path: bytes });
  } else {
    await mod.default();
  }
  return mod;
}

async function cargar() {
  if (_mod) return _mod;
  const mod = await import("./pkg/lumen_mlight.js");
  const esNode = typeof process !== "undefined" && process.versions && process.versions.node;
  if (esNode) {
    const { readFile } = await import("node:fs/promises");
    const { fileURLToPath } = await import("node:url");
    const bytes = await readFile(fileURLToPath(new URL("./pkg/lumen_mlight_bg.wasm", import.meta.url)));
    await mod.default({ module_or_path: bytes });
  } else {
    await mod.default();
  }
  _mod = mod;
  return mod;
}

/* ── digest canónico v1 (idéntico a digest_canonico.py) ─────────────────── */
function num(v) {
  if (typeof v !== "number") return String(v);
  if (Number.isNaN(v)) return "nan";
  if (v === Infinity) return "inf";
  if (v === -Infinity) return "-inf";
  if (v === 0) return "0";
  if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
  let s = v.toPrecision(SIG);
  if (s.includes(".")) s = s.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  return s;
}
function valor(v) {
  if (v === null || v === undefined) return "\u0000none";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return num(v);
  if (typeof v === "string") return v;
  return JSON.stringify(v);
}
function subs(s) {
  if (!s || !s.length) return "";
  return s.map((x) => (typeof x === "number" ? num(x) : String(x))).join("|");
}

export async function digest(globals) {
  const lineas = (globals || []).map((g) => g.ns + "\x1f" + subs(g.subs) + "\x1f" + valor(g.value));
  lineas.sort();
  let texto = VERSION_DIGEST + "\x1e";
  for (const l of lineas) texto += l + "\x1e";
  const h = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* ── motor ──────────────────────────────────────────────────────────────── */
export async function crearMotor() {
  const mod = await cargar();

  const ejecutarCompilado = async (compilado, globals = []) => {
    const r = JSON.parse(mod.m_execute_raw(compilado, JSON.stringify(globals)));
    return {
      ok: r.ok !== false,
      salida: r.output || "",
      globals: r.globals || [],
      error: r.error ? String(r.error) : null,
      digest: await digest(r.globals || []),
    };
  };

  return {
    version: () => mod.m_version(),

    /** Compila M a bytecode (cacheable). */
    compilar: (codigo) => {
      const c = mod.m_compile(codigo);
      return c instanceof Uint8Array ? c : new Uint8Array(c);
    },

    ejecutarCompilado,

    /** Compila y ejecuta en un paso. */
    ejecutar: (codigo, globals = []) => ejecutarCompilado(compilar(codigo), globals),

    digest,
  };

  function compilar(codigo) {
    const c = mod.m_compile(codigo);
    return c instanceof Uint8Array ? c : new Uint8Array(c);
  }
}

/**
 * Resuelve los yields de un programa: el motor pide (`llm:call`) y esta función
 * llama a `llamarLLM(prompt)`, inyecta la respuesta y reanuda. Las cinco trampas
 * del bucle ya están resueltas aquí:
 *   1. volcar globals ANTES de mirar `yielded` (si no, se pierden las escrituras)
 *   2. `m_llm_pending()` se llama UNA vez por vuelta: VACÍA la cola
 *   3. se inyecta "1^"+texto, o "1^NADA" cuando no hay respuesta
 *   4. el `state` se arrastra entre iteraciones
 *   5. tope de iteraciones, y contadores separados (llamadas/fallbacks/apagado)
 *
 * Sin `llamarLLM` funciona en modo determinista: no toca la red, inyecta el
 * valor por defecto y lo cuenta como `apagado` (no como fallo).
 */
export async function resolverYields(compilado, globals = [], opciones = {}) {
  const mod = await cargarFresco();
  const { llamarLLM, maxIteraciones = 30, porDefecto = "1^NADA", estado: estadoIni } = opciones;
  const stats = { iteraciones: 0, llamadas: 0, fallbacks: 0, apagado: 0, sinResolver: 0 };

  let g = globals || [];
  // null = ejecución NUEVA. Con "" sobre un módulo ya usado, el motor
  // reanuda el estado final de la vez anterior y no ejecuta nada.
  let estado = estadoIni === undefined ? null : estadoIni;
  let r = JSON.parse(mod.m_execute_resume(compilado, JSON.stringify(g), estado));

  for (;;) {
    if (r.error) break;
    g = r.globals || g;              // (1) antes de mirar yielded
    estado = r.state;
    if (!r.yielded) break;
    if (++stats.iteraciones > maxIteraciones) { stats.sinResolver++; break; }

    const jobs = JSON.parse(mod.m_llm_pending());   // (2) una sola vez
    if (!jobs.length) {
      r = JSON.parse(mod.m_execute_resume(compilado, JSON.stringify(g), estado));
      continue;
    }

    for (const [id, , , prompt] of jobs) {
      let texto = "";
      if (!llamarLLM) {
        stats.apagado++;
      } else {
        try {
          texto = await llamarLLM(String(prompt));
          if (texto) stats.llamadas++; else stats.fallbacks++;
        } catch {
          texto = "";
          stats.fallbacks++;
        }
      }
      mod.m_llm_inject(id, texto ? "1^" + texto : porDefecto);
    }
    r = JSON.parse(mod.m_execute_resume(compilado, JSON.stringify(g), estado));
  }

  return {
    ok: !r.error,
    error: r.error || null,
    salida: r.output || "",
    globals: g,
    estado,
    stats,
    digest: await digest(g),
  };
}

# Límites: qué NO corre en el navegador

Un módulo wasm no tiene sistema operativo. Estas son las cosas que **no** están y
cómo se resuelven, en vez de disimularlas.

## Lo que no compila o no existe en wasm

| Pieza | Por qué no | Qué se hace |
|---|---|---|
| `minreq` (HTTP) | arrastra `rustls → ring → getrandom`, que no compilan en `wasm32-unknown-unknown` sin backend JS | se excluye del build (`--no-default-features --features wasm`) y **la red la pone el host** |
| SQLite / LMDB | necesitan sistema de ficheros y mmap | el estado viaja como JSON; la persistencia la elige el host |
| GPU | no hay acceso a Vulkan/DirectML desde wasm | el motor funciona en CPU; la GPU es cosa del nodo nativo |
| Sockets, procesos, SSH | no existen en el sandbox del navegador | no se usan en las rutinas que van al cliente |
| `py:call` / `py:status` | necesita un proceso Python y memoria compartida | no compila en wasm (`#[cfg(not(target_arch="wasm32"))]`); el device existe pero devuelve error claro |
| `ext:call` / `ext:list` / `ext:info` | `dlopen` de `.dll`/`.so` | igual: fuera de wasm. El resto de devices nuevos **sí** están: `json:set`/`json:del`, `pdb:json*`, `shell:exec`, `file:*` (75 devices en `sys:devices`) |

## Lo que sí hay, y es lo que importa

- **El lenguaje completo**: `$ORDER`, `$PIECE`, `$GET`, `X` (xecute), `D`/`G`/`I`/`F`,
  subíndices anidados y varios espacios de nombres.
- **El juego de rutinas del sistema** (`^%GL`, `^%SS`, `^%GS`…), cargado con
  `m_execute_routines`.
- **El mecanismo de cesión**: `llm:*` y la entrada de usuario se resuelven
  pidiendo al host y reanudando (`m_llm_pending` / `m_llm_inject`).

## La consecuencia de diseño

El motor en el navegador **no es autónomo a propósito**. Todo lo que necesita
permiso (red, claves, disco) pasa por el host, que es quien decide. Eso es lo que
permite ejecutar lógica de negocio en el cliente sin repartir credenciales y sin
que el wasm pueda hablar con el exterior por su cuenta.

Si lo que buscas es un nodo completo —PDB en disco, MCP, flota, cron, RAG— eso es
el nodo nativo: [lumen-mvm](https://lumen-mvm.cadences.app). El wasm es la misma
lógica, sin la máquina alrededor.

## Tamaño, con honestidad

1,4 MB de `.wasm` más 33 KB de glue. Es un módulo grande para una página de
marketing y pequeño para un intérprete con aritmética decimal, ordenación de
subíndices y un compilador dentro. Se sirve una vez y queda en caché; no hay
ida y vuelta al servidor por ejecución.

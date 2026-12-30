# Limits: what does NOT run in the browser

A wasm module has no operating system. These are the things that are **not** there
and how they are handled, instead of pretending otherwise.

[Español](06-limites_ES.md)

## What does not compile or does not exist in wasm

| Piece | Why not | What is done |
|---|---|---|
| `minreq` (HTTP) | drags in `rustls → ring → getrandom`, which do not compile on `wasm32-unknown-unknown` without a JS backend | excluded from the build (`--no-default-features --features wasm`) and **the host provides the network** |
| SQLite / LMDB | they need a filesystem and mmap | the state travels as JSON; persistence is the host's choice |
| GPU | no access to Vulkan/DirectML from wasm | the engine works on the CPU; the GPU is the native node's business |
| Sockets, processes, SSH | they do not exist in the browser sandbox | not used in the routines that go to the client |
| `py:call` / `py:status` | needs a Python process and shared memory | does not compile in wasm (`#[cfg(not(target_arch="wasm32"))]`); the device exists but returns a clear error |
| `ext:call` / `ext:list` / `ext:info` | `dlopen` of `.dll`/`.so` | same: out of wasm. The rest of the new devices **are** there: `json:set`/`json:del`, `pdb:json*`, `shell:exec`, `file:*` (75 devices in `sys:devices`) |

## What there is, and it is what matters

- **The complete language**: `$ORDER`, `$PIECE`, `$GET`, `X` (xecute), `D`/`G`/`I`/`F`,
  nested subscripts and several namespaces.
- **The system routines** (`^%GL`, `^%SS`, `^%GS`…), loaded with
  `m_execute_routines`.
- **The yield mechanism**: `llm:*` and user input are resolved by asking the host and
  resuming (`m_llm_pending` / `m_llm_inject`).

## The design consequence

The engine in the browser **is not autonomous on purpose**. Everything that needs
permission (network, keys, disk) goes through the host, which is the one that decides.
That is what makes it possible to run business logic in the client without handing out
credentials and without the wasm being able to talk outside on its own.

If what you are looking for is a complete node —PDB on disk, MCP, fleet, cron, RAG— that
is the native node: [lumen-mvm](https://lumen-mvm.cadences.app). The wasm is the same
logic, without the machine around it.

## Size, honestly

1.4 MB of `.wasm` plus 33 KB of glue. It is a large module for a marketing page and a
small one for an interpreter with decimal arithmetic, subscript sorting and a compiler
inside. It is served once and stays cached; there is no round trip to the server per
execution.

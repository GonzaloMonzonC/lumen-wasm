# The M engine in the browser

**1.4 MB of WebAssembly that really execute M.** The same interpreter that runs
on a LUMEN node, compiled for `wasm32-unknown-unknown`, with no server behind and
no API key at all.

[**Open the console**](demo/index.html) — type `W "hola",!` and hit ▶.

[Español](01-que-es_ES.md)

---

## What this is

`lumen-m-light` is the node's engine: it interprets M, keeps globals, evaluates
expressions and talks to *devices* (LLM, HTTP, PDB). Compiled to WebAssembly, that
same engine runs in a browser tab and in any runtime that knows how to instantiate
a wasm module.

| | |
|---|---|
| Module | `lumen_mlight_bg.wasm` · **1,456,093 bytes** |
| JS glue | `lumen_mlight.js` · 32,880 bytes |
| Types | `lumen_mlight.d.ts` · 8,275 bytes |
| Source | `lumen-protocol/implementations/rust/lumen-m-light` (MIT) |
| Build | `cargo build --release --target wasm32-unknown-unknown --no-default-features --features wasm` |

## What it is NOT

- **It is not a reimplementation.** It is the node's engine, the same code.
- **It is not a service.** There is no backend, no network request to execute M.
- **It is not a toy playground.** It runs the system routines (`^%GL`, `^%SS`,
  `^%GS`…), with subscripts, `$ORDER`, `$PIECE`, `X` (xecute) and named globals.

## Why it matters

An interpreter that fits in 1.4 MB and starts up in the client changes where logic
can live:

- **In the tab**: run rules or routines without sending the data anywhere.
- **At the edge**: the same routine that validates a file or computes a rule,
  running close to the user.
- **Without installing anything**: the browser already is the runtime.

And with a property that is unusual at this size: **the result is identical to the
native engine**, byte for byte. It is measured, not promised — see
[determinism](05-determinismo.md).

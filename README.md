# lumen-wasm

**The LUMEN M engine, compiled to WebAssembly.** 1.4 MB running the same
interpreter that runs inside a node, in the browser or in any runtime that can
instantiate a wasm module.

[Español](README_ES.md)

- **Web:** [lumen-wasm.cadences.app](https://lumen-wasm.cadences.app)
- **Live console:** [/demo/index.html](https://lumen-wasm.cadences.app/demo/index.html)
- **Engine:** [`lumen-protocol`](https://github.com/GonzaloMonzonC/lumen-protocol), crate `lumen-m-light` (MIT)
- **Engine docs (WASM/JS):** [M-LIGHT-WASM-JS.md](https://github.com/GonzaloMonzonC/lumen-protocol/blob/main/docs/architecture/M-LIGHT-WASM-JS.md)
- **Full node (the same, with a machine around it):** [lumen-mvm.cadences.app](https://lumen-mvm.cadences.app)

## What is in here

This repository is **the site and the demo**, not the engine. The interpreter
code lives in `lumen-protocol`; here you will find:

| Path | What it is |
|---|---|
| `docs/` | the published documentation (6 documents, written in Spanish) |
| `demo/` | real M console + `pkg/` with the `.wasm` and its glue |
| `tools/site_gen.py` | generates `site/` from `docs/` and copies the demo |
| `site/` | **the generated site, versioned** (this is what gets deployed) |

The `.wasm` in `demo/pkg/` is a **copied** artifact: it is rebuilt in
`lumen-protocol` with `bash scripts/build_wasm.sh` and copied back. It is
versioned here so the site is self-contained and does not depend on a build.

## Regenerate and publish

```bash
python tools/site_gen.py
wrangler pages deploy site --project-name lumen-wasm --branch main
```

The Cloudflare Pages project is **not connected to git**: a `push` does not
deploy, you have to run the `wrangler`. Without `--branch main` the deploy goes
to a preview and production stays behind.

## The story, in one line

An M interpreter that fits in 1.4 MB, yields **the same digest** as the native
engine (11 cases, including `0.1+0.2`), and does networking by **yielding the
turn** to the host: the page provides the fire, not the wasm.

## Documentation language

The site landing and the interface are bilingual (EN/ES button). The six
documents under `docs/` are written in Spanish; each page states that on its
language notice.

## License

MIT OR Apache-2.0, same as `lumen-protocol`.

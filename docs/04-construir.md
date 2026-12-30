# Building it

Compiling the MVM wasm (the `lumen-m-light` engine) **is not the default build**,
and the error it prints does not say so. This page exists so you do not lose the
afternoon on it: when the MVM wasm does not compile, it is almost always the chain
`minreq → rustls → ring → getrandom` explained below.

[Español](04-construir_ES.md)

## The command

```bash
cd lumen-protocol/implementations/rust/lumen-m-light
cargo build --release --lib --target wasm32-unknown-unknown \
  --no-default-features --features wasm
```

`--lib` is mandatory: without it cargo also compiles the crate's **binaries**
(`mvm-mcp-serve` uses `rusqlite`) and the build dies there.

And for the browser (glue with `--target web`, which is what the demo uses):

```bash
bash scripts/build_wasm.sh          # release
bash scripts/build_wasm.sh --debug  # debug
```

The script leaves **two** packages: `pkg/` (`--target nodejs`, for Node/tests) and
`pkg-web/` (`--target web`, ESM, the one that goes to the websites). **Do not mix
them**: the nodejs one uses `require('fs')` and `module.exports` → in a page it gives
`exports is not defined`. What gets copied to `lumen-wasm/demo/pkg` and to
`lumen-site/site/console/pkg` is **`pkg-web/`**.

## The stumble: `minreq → rustls → ring → getrandom`

With the default features (`sqlite`, `minreq`, `dll`) the build **fails**, and the
message talks about something else:

```
error: the wasm*-unknown-unknown targets are not supported by default,
       you may need to enable the "js" feature.
error: failed to run custom build command for `ring v0.17.14`
error: failed to run custom build command for `libsqlite3-sys v0.28.0`
```

The cause is a **chain**, not a loose dependency: `minreq` drags in `rustls`,
`rustls` drags in `ring`, and `ring` needs `getrandom` with a JS backend.

**The solution is not adding `getrandom = { features = ["js"] }`.** It is enough to
**exclude `minreq` from the build** with `--no-default-features --features wasm`: the
whole chain leaves the graph and no dependency has to be touched. Verified.

## The `wasm-bindgen` version has to match

The JS glue and the `.wasm` talk through an internal contract that changes between
versions. If `wasm-bindgen-cli` is not the same as the one in `Cargo.lock`, the module
**fails to instantiate** with an imports error that does not mention versions.

`scripts/build_wasm.sh` installs the CLI with the lock's version on purpose.

## How to know the build went well

```bash
cd implementations/rust/lumen-m-light
LUMEN_REPO=<ruta-del-repo> python test_wasm_vs_nativo.py
```

- `PASS: 11 casos, mismo digest` → correct.
- `NO EJECUTABLE: pkg/ no construido` → **exit 2**, it is not an engine failure.
- `FALLO: N casos con digest DISTINTO` → real divergence.

That distinction matters: before, if `pkg/` was missing, the 11 cases ended in
`ERR_MODULE_NOT_FOUND` and were counted as "determinism divergence". A false red that
scares you and sends you hunting a bug that does not exist.

## Sizes

| Artifact | Bytes |
|---|---|
| `lumen_mlight_bg.wasm` | 1,456,093 |
| `lumen_mlight.js` | 32,880 |
| `lumen_mlight.d.ts` | 8,275 |

`pkg/` is an artifact: it does not go in git, it is regenerated.

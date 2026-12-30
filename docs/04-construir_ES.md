# Construirlo

Compilar el wasm del MVM (el motor `lumen-m-light`) **no es el build por defecto**,
y el error que sale no lo dice. Esta página existe para que no se pierda la tarde
en eso: cuando el wasm del MVM no compila, casi siempre es la cadena
`minreq → rustls → ring → getrandom` que se explica más abajo.

## El comando

```bash
cd lumen-protocol/implementations/rust/lumen-m-light
cargo build --release --lib --target wasm32-unknown-unknown \
  --no-default-features --features wasm
```

`--lib` es obligatorio: sin él cargo compila también los **binarios** del crate
(`mvm-mcp-serve` usa `rusqlite`) y el build muere ahí.

Y para el navegador (glue con `--target web`, que es el que usa la demo):

```bash
bash scripts/build_wasm.sh          # release
bash scripts/build_wasm.sh --debug  # debug
```

El script deja **dos** paquetes: `pkg/` (`--target nodejs`, para Node/tests) y
`pkg-web/` (`--target web`, ESM, el que va a las webs). **No mezclarlos**: el de
nodejs usa `require('fs')` y `module.exports` → en una página da
`exports is not defined`. Lo que se copia a `lumen-wasm/demo/pkg` y a
`lumen-site/site/console/pkg` es **`pkg-web/`**.

## El tropiezo: `minreq → rustls → ring → getrandom`

Con los features por defecto (`sqlite`, `minreq`, `dll`) el build **falla**, y el
mensaje habla de otra cosa:

```
error: the wasm*-unknown-unknown targets are not supported by default,
       you may need to enable the "js" feature.
error: failed to run custom build command for `ring v0.17.14`
error: failed to run custom build command for `libsqlite3-sys v0.28.0`
```

La causa es una **cadena**, no una dependencia suelta: `minreq` arrastra `rustls`,
`rustls` arrastra `ring`, y `ring` necesita `getrandom` con backend JS.

**La solución no es añadir `getrandom = { features = ["js"] }`.** Basta con
**excluir `minreq` del build** con `--no-default-features --features wasm`: toda
la cadena sale del grafo y no hay que tocar ninguna dependencia. Verificado.

## La versión de `wasm-bindgen` tiene que casar

El glue JS y el `.wasm` se hablan por un contrato interno que cambia entre
versiones. Si `wasm-bindgen-cli` no es la misma que la del `Cargo.lock`, el módulo
**falla al instanciar** con un error de imports que no menciona versiones.

`scripts/build_wasm.sh` instala la CLI con la versión del lock a propósito.

## Cómo saber que el build salió bien

```bash
cd implementations/rust/lumen-m-light
LUMEN_REPO=<ruta-del-repo> python test_wasm_vs_nativo.py
```

- `PASS: 11 casos, mismo digest` → correcto.
- `NO EJECUTABLE: pkg/ no construido` → **exit 2**, no es un fallo del motor.
- `FALLO: N casos con digest DISTINTO` → divergencia real.

Esa distinción importa: antes, si faltaba `pkg/`, los 11 casos acababan en
`ERR_MODULE_NOT_FOUND` y se contaban como "divergencia de determinismo". Un falso
rojo que asusta y hace buscar un bug que no existe.

## Tamaños

| Artefacto | Bytes |
|---|---|
| `lumen_mlight_bg.wasm` | 1.456.093 |
| `lumen_mlight.js` | 32.880 |
| `lumen_mlight.d.ts` | 8.275 |

`pkg/` es un artefacto: no va en git, se regenera.

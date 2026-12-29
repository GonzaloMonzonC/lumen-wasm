# lumen-wasm

**El motor M de LUMEN, compilado a WebAssembly.** 1,4 MB que ejecutan el mismo
intérprete que corre dentro de un nodo, en el navegador o en cualquier runtime que
sepa instanciar un módulo wasm.

- **Web:** [lumen-wasm.cadences.app](https://lumen-wasm.cadences.app)
- **Consola en vivo:** [/demo/index.html](https://lumen-wasm.cadences.app/demo/index.html)
- **Motor:** [`lumen-protocol`](https://github.com/GonzaloMonzonC/lumen-protocol), crate `lumen-m-light` (MIT)
- **Doc del motor en WASM/JS:** [M-LIGHT-WASM-JS.md](https://github.com/GonzaloMonzonC/lumen-protocol/blob/main/docs/architecture/M-LIGHT-WASM-JS.md)
- **Nodo completo (lo mismo, con máquina alrededor):** [lumen-mvm.cadences.app](https://lumen-mvm.cadences.app)

## Qué hay aquí

Este repositorio es **el sitio y la demo**, no el motor. El código del intérprete
vive en `lumen-protocol`; aquí están:

| Ruta | Qué es |
|---|---|
| `docs/` | la documentación que se publica (6 documentos) |
| `demo/` | consola M real + `pkg/` con el `.wasm` y su glue |
| `tools/site_gen.py` | genera `site/` desde `docs/` y copia la demo |
| `site/` | **el sitio generado, versionado** (es lo que se despliega) |

El `.wasm` de `demo/pkg/` es un artefacto **copiado**: se regenera en
`lumen-protocol` con `bash scripts/build_wasm.sh` y se vuelve a copiar. Aquí se
versiona para que el sitio sea autocontenido y no dependa de un build.

## Regenerar y publicar

```bash
python tools/site_gen.py
wrangler pages deploy site --project-name lumen-wasm
```

El proyecto de Cloudflare Pages **no está conectado a git**: un `push` no
despliega, hay que lanzar el `wrangler`.

## La historia, en una línea

Un intérprete de M que cabe en 1,4 MB, da **el mismo digest** que el motor nativo
(11 casos, incluido `0.1+0.2`) y resuelve la red **cediendo el turno** al host:
el fuego lo pone la página, no el wasm.

## Licencia

MIT OR Apache-2.0, igual que `lumen-protocol`.

# El motor M en el navegador

**1,4 MB de WebAssembly que ejecutan M de verdad.** El mismo intérprete que corre
en un nodo LUMEN, compilado para `wasm32-unknown-unknown`, sin servidor detrás y
sin ninguna clave de API.

[**Abrir la consola**](demo/index.html) — escribe `W "hola",!` y dale a ▶.

---

## Qué es esto

`lumen-m-light` es el motor del nodo: interpreta M, mantiene globals, evalúa
expresiones y habla con *devices* (LLM, HTTP, PDB). Compilado a WebAssembly, ese
mismo motor funciona en una pestaña del navegador y en cualquier runtime que sepa
instanciar un módulo wasm.

| | |
|---|---|
| Módulo | `lumen_mlight_bg.wasm` · **1.456.093 bytes** |
| Glue JS | `lumen_mlight.js` · 32.880 bytes |
| Tipos | `lumen_mlight.d.ts` · 8.275 bytes |
| Origen | `lumen-protocol/implementations/rust/lumen-m-light` (MIT) |
| Build | `cargo build --release --target wasm32-unknown-unknown --no-default-features --features wasm` |

## Qué NO es

- **No es una reimplementación.** Es el motor del nodo, el mismo código.
- **No es un servicio.** No hay backend, no hay petición de red para ejecutar M.
- **No es un playground de juguete.** Ejecuta el juego de rutinas del sistema
  (`^%GL`, `^%SS`, `^%GS`…), con subíndices, `$ORDER`, `$PIECE`, `X` (xecute) y
  globals con nombre.

## Por qué importa

Un intérprete que cabe en 1,4 MB y arranca en el cliente cambia dónde puede vivir
la lógica:

- **En la pestaña**: ejecutar reglas o rutinas sin mandar los datos a ningún sitio.
- **En el borde**: la misma rutina que valida un expediente o calcula una regla,
  corriendo cerca del usuario.
- **Sin instalar nada**: el navegador ya es el runtime.

Y con una propiedad que no es habitual en este tamaño: **el resultado es
idéntico al del motor nativo**, byte a byte. Está medido, no prometido — ver
[determinismo](05-determinismo.md).

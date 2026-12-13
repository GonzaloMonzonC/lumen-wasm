# lumen-wasm

Motor de reglas **determinista** en WebAssembly. El mismo intérprete que corre en
un nodo LUMEN, en tu proceso. El resultado es idéntico al del motor nativo,
comprobado por **digest canónico**.

```bash
npm install @gonzalomonzonc/lumen-wasm
```

```js
import { crearMotor } from "@gonzalomonzonc/lumen-wasm";

const motor = await crearMotor();

// 1,4 MB de intérprete, sin servidor y sin clave
const r = await motor.ejecutar(`
  S importe=42.10,peso=7.4
  S envio=3.5
  I peso>5 S envio=3.5+(peso-5)*0.8
  I importe>=50 S envio=0
  S ^PEDIDO("total")=importe+envio
  W "total ",importe+envio,!
`, []);

r.salida     // "total 47.52"
r.globals    // [{ ns: "PEDIDO", subs: ["total"], value: 47.52 }]
r.digest     // "75be…"  ← huella del estado, reproducible
```

## Por qué

- **Determinista**: mismo programa, mismo digest, en el navegador y en nativo.
  Si dos implementaciones coinciden en el digest, han calculado lo mismo.
- **Sin servidor**: la regla se ejecuta donde está el dato. No hay ida y vuelta
  ni clave de API.
- **Puro**: el motor no guarda nada entre llamadas. El estado entra y sale en
  `globals`; la persistencia la decides tú.
- **MIT**: el motor viene de `lumen-protocol` (`lumen-m-light`).

## La API

| | |
|---|---|
| `crearMotor()` | instancia el wasm (una vez) |
| `motor.compilar(codigoM)` | compila a bytecode, cacheable |
| `motor.ejecutar(codigoM, globals)` | compila + ejecuta → `{ok, salida, globals, digest, error}` |
| `motor.ejecutarCompilado(bytecode, globals)` | igual, sin recompilar |
| `motor.digest(globals)` | digest canónico v1 de un estado |
| `motor.version()` | versión del motor |
| `resolverYields(bytecode, globals, {llamarLLM})` | ejecuta un programa que pide turno (`$DEVICE("llm:call")`), llama al modelo y reanuda. Sin `llamarLLM` no toca la red |

`globals` es un array `[{ns, subs, value}]`. Un objeto `{}` **no** vale: el motor
espera una secuencia (`invalid type: map, expected a sequence`).

## El motor pide, tú resuelves

```js
import { crearMotor, resolverYields } from "@gonzalomonzonc/lumen-wasm";

const motor = await crearMotor();
const r = await resolverYields(
  motor.compilar('S ^x=$DEVICE("llm:call","resume esto") S ^t=$P(^x,"^",2) W ^t,!'),
  [],
  { llamarLLM: async (prompt) => (await fetch("/mi-endpoint", {
      method: "POST", body: JSON.stringify({ prompt }) })).text() }
);

r.salida   // el texto del modelo ya dentro del flujo M
r.stats    // {iteraciones, llamadas, fallbacks, apagado, sinResolver}
```

`stats` separa **respondió** (`llamadas`), **cayó** (`fallbacks`) y **estaba
apagado** (`apagado`). Un fallo disfrazado de respuesta es peor que un fallo
declarado.

## Lo que descubrí midiendo (y está resuelto dentro)

| Trampa | Qué pasaba |
|---|---|
| `m_llm_pending()` **vacía la cola** | llamarla dos veces pierde el job: se pide una vez y se guarda |
| El device devuelve `"1^texto"` **entero** | el `1` es el estado; en M se parte con `$P(x,"^",2)` |
| Reanudar sobre un módulo **ya usado** | con `estado=""` reproduce el estado final y no ejecuta: hace falta instancia nueva (~11 ms) |
| Volcar globals **antes** de mirar `yielded` | si no, se pierden las escrituras de esa vuelta |

## Cómo sé que no me miente

La demo pública ejecuta 11 casos y compara su digest con el del motor nativo:
[lumen-wasm.cadences.app](https://lumen-wasm.cadences.app). Los digests nativos
están en el repo, con su fecha, y cualquiera puede recomputarlos.

## Lo que no es

- **No es un sandbox de LLM.** Es un intérprete de reglas: sin red, sin disco.
  Para llamar a un modelo, el motor cede el turno y el host resuelve la llamada.
- **No trae persistencia.** No toca disco a propósito.
- **No es MUMPS completo**: es M-Light, un subconjunto (ver la documentación del
  nodo para las diferencias).

## Licencia

MIT. El `.wasm` de `pkg/` es artefacto de `lumen-m-light` (MIT OR Apache-2.0).

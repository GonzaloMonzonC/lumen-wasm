# En el navegador: la consola y el device que cede

La [demo](demo/index.html) es una consola M real: escribes una línea, el motor la
compila y la ejecuta, y devuelve las globals como JSON.

## Cómo funciona por dentro

```js
import * as wasm from "./pkg/lumen_mlight.js";
await wasm.default();                       // instancia el módulo

const compilado = wasm.m_compile(codigo);   // M -> bytecode (Uint8Array)
const salida    = wasm.m_execute(compilado, JSON.stringify(estado));
                                            // ejecuta y devuelve la salida
const sobre     = wasm.m_execute_ddp(compilado, JSON.stringify(estado), "*");
                                            // ...o el sobre con las escrituras
```

`m_compile` separa compilar de ejecutar. Eso permite compilar una rutina **una
vez** (o traerla ya compilada) y ejecutarla muchas, que es lo que hace la consola
con `^%GL` y `^%SS` al arrancar.

## El detalle que hace esto interesante: el motor CEDE

Un `$DEVICE("llm:call",…)` dentro de una rutina no puede resolver dentro del
wasm: no hay red. En vez de fallar, el motor **se suspende y devuelve el control**:

```
m_execute(...)      → "" (nada: el motor se detuvo) y sin excepción
m_llm_pending()     → la petición, estructurada:
                      [[1,"deepseek","deepseek-v4-flash","di hola",""]]
   ...la página hace el fetch al LLM que ella quiera...
m_llm_inject(id, respuesta)
m_execute_resume(...) → sigue donde se quedó, ya con la respuesta
```

Lo mismo con la entrada del usuario (`m_user_pending` / `m_user_inject`). Eso
convierte al navegador en el **host**: el wasm pone la lógica, la página pone la
red, la clave y el modelo. El motor nunca necesita red, ni credenciales, ni
permiso de nada.

Es la misma idea que en el nodo, donde el device LLM también cede el turno para
no bloquear: allí lo reanuda el servidor, aquí lo reanuda el JavaScript.

## La consola, en la práctica

| Escribes | Qué pasa |
|---|---|
| `W "hola",!` | escribe en la salida |
| `S ^a=1 W ^a,!` | crea una global y la lee |
| `CD ^NS` | cambia de espacio de nombres |
| `D ^%GL` | lista las globals con su tamaño |
| `D ^%SS` | estado del motor |

Las globals persisten **en la página** (se pasan al motor en cada ejecución y se
recuperan al terminar). No hay base de datos en disco: si quieres persistencia,
la pones tú — `localStorage`, IndexedDB, o un `POST` a donde quieras.

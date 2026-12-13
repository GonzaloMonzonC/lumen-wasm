# Casos de uso

Qué se puede hacer con un intérprete determinista de 1,4 MB en el cliente — y, en
cada caso, **en qué punto está**: medido, prototipo o sólo idea. Sin mezclarlos.

---

## 1. La misma regla, en el cliente y en el servidor · **medido**

Un `if` de negocio que decide sobre dinero no puede dar dos respuestas según dónde
se ejecute. Con el motor en wasm, la rutina que valida en el nodo se ejecuta igual
en la pestaña: **mismo digest, 11 casos**, incluido `0.1+0.2` y los decimales de
`1/3`.

Para qué sirve: previsualizar en el cliente lo que el servidor va a decidir, sin
mandar los datos, y que el resultado sea el mismo número.

→ [Determinismo](05-determinismo.md)

---

## 2. Un nodo con dos cerebros: local y borde · **en producción**

El nodo guarda y decide en local; un worker en el borde atiende lo que necesita
respuesta inmediata. Se sincronizan por **DDP**: `push` firmado (macaroon) del
local al borde y `pull` en sentido contrario, con `source_tag` por entrada para
que dos nodos no se reenvíen lo mismo en bucle.

Lo que lo hace viable: el mismo motor en los dos lados y un journal con cursor,
no un montón de endpoints a mano.

---

## 3. Base de datos en el navegador · **prototipo (jul-2026)**

La PDB compila a wasm y el motor también, así que un nodo completo puede vivir en
la pestaña: lectura local en microsegundos frente a la ida y vuelta al borde.
Se prototipó con un dashboard 3D (Three.js + WebGPU) que consulta datos locales y
sincroniza en segundo plano por DDP.

Cifras del prototipo, **de la medición de julio, no de hoy**: lectura local
&lt;1 ms frente a ~25 ms de red, y un `FOR` de 100 iteraciones en wasm en ~70 µs.

Builds que quedaron de aquello (más viejas que el `pkg` de esta web):

| Dónde | Tamaño |
|---|---|
| `29n-cadences/mvm-29n/pkg/lumen_mlight_bg.wasm` | 1,20 MB |
| `cadencia/web/dist/wasm/lumen_mlight_bg.wasm` | — |

Lo que falta para que sea producto: persistencia del lado cliente (IndexedDB o
REDB vía wasm) y una política clara de qué namespace es escribible.

---

## 4. Flota de nodos que se cuentan cosas · **diseño**

N nodos, cada uno con su PDB y su motor, intercambiando hechos. La consistencia
es eventual y el conflicto se resuelve por reloj vectorial (pendiente): hoy hay
push/pull y anti-bucle, no resolución de escrituras concurrentes.

Se puede enseñar la forma sin prometer el final: el foro entre nodos ya existe
(presencia, salas, mensajes con cursor) y la auditoría de flota por MCP también.

---

## 5. Verificación en el navegador, tipo «minero» · **idea**

La idea que salió en una conversación y **no está escrita ni construida**: usar el
motor determinista para que un cliente verifique trabajo —recomputar y comparar un
digest— sin fiarse del servidor. Un «minero» aquí no sería proof-of-work con
hashrate, sino **verificación replicable**: cualquiera recalcula el mismo resultado
y coincide.

Lo que ya existe y lo haría posible: el digest idéntico entre wasm y nativo, y las
primitivas de prueba verificable sobre la PDB. Lo que no existe: nada de esto
empaquetado como demo.

Si se hace, el criterio sería el de siempre: **una demo que se pueda abrir y
comprobar en el navegador**, no un diagrama.

---

## Cómo leer esto

| Nivel | Significa |
|---|---|
| **medido** | hay una cifra o un test que lo respalda, y se puede repetir |
| **prototipo** | funcionó una vez, con fecha; no es producto |
| **en producción** | corre en nodos reales |
| **diseño / idea** | no hay código que lo demuestre todavía |

Poner un caso en la portada sin decir en qué nivel está es la forma más rápida de
que la web mienta. Esta lista se revisa cuando un caso cambia de nivel.

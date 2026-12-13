# Casos de uso

Cinco cosas que se pueden enseñar a alguien que acaba de llegar, en el orden en
que le importan. Cada una dice **si se puede probar hoy** o qué falta.

---

## 1. Tu lógica corre en el navegador, sin backend · **se prueba ya**

Una regla de negocio —un descuento, una validación, una tarifa— ejecutándose en la
pestaña. Sin servidor, sin clave, sin latencia de red y sin desplegar nada.

```m
W "descuento: ",100*0.15,!
```

Es lo primero que entiende un desarrollador: *lógica determinista en el cliente*.

## 2. El motor le pide al LLM y sigue donde estaba · **mecanismo verificado**

```m
S ^r=$DEVICE("llm:call","clasifica esto")
```

No falla ni bloquea: deja la petición pendiente y devuelve el control. La página
hace su `fetch` al modelo que quiera, inyecta la respuesta y el programa continúa
con sus propias reglas. Es el patrón que todo el mundo está buscando —LLM +
lógica determinista— y aquí se ve el traspaso, no un dibujo.

Lo que falta para que sea un botón: cablear un endpoint real en la demo y enseñar
el ida y vuelta con su latencia.

## 3. Una base de datos que vive en la pestaña · **por construir**

Escribir registros, recargar y que sigan ahí. «App con estado y sin backend» es
una frase que se compra en cinco segundos.

Cómo se haría: el motor no toca disco a propósito (ver [límites](06-limites.md));
la persistencia la pone el host, así que el paso es conectar las globals a
IndexedDB. **No está hecho**: hoy la consola pierde el estado al recargar.

## 4. Mismo código, mismo resultado: wasm = nativo · **artefacto listo, falta el botón**

Un botón que ejecute los 11 casos de verificación y muestre dos digests iguales:
el del módulo wasm y el del motor nativo. No es marketing, es una comparación que
cualquiera puede repetir.

El test existe (`test_wasm_vs_nativo.py`, 11 casos, mismo digest). Lo que falta es
exponerlo en la página.

## 5. Escribe M en el navegador y ejecútalo · **se prueba ya**

La consola es un intérprete real: sintaxis M, errores M, globals reales. Para
quien viene del mundo MUMPS es el caso más fuerte de todos; para el resto,
curiosidad inmediata en la primera línea.

---

## Lo que no vas a encontrar aquí

Cuatro ideas que estuvieron en esta página y se han ido: **flota de nodos**,
**consistencia eventual**, **«minero» de verificación** y **nodo con dos cerebros
(local + borde)**.

No es que sean falsas —dos están en producción en los nodos— es que **no son
demostrables en una pestaña y no le dan a nadie una razón para pulsar nada**. Son
arquitectura interna: su sitio es la documentación del nodo, no la vitrina del
motor.

La regla que queda: si un caso no se puede enseñar funcionando en el navegador,
no es un caso de uso, es una nota técnica.

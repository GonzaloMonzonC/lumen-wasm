# PENDIENTES — estado real a 13-dic-2026

> Anotado para no perderlo entre sesiones. Lo hecho está en el historial de commits;
> aquí solo lo que **queda**, con lo que falta para cerrarlo.

## 1. Producto: nodos de conocimiento (un experto por dominio)

Diseño en `lumen-protocol/docs/operations/nodos-experto-diseno.md` (publicado).

| # | pieza | falta |
|---|---|---|
| P1 | **corpus por nodo en la demo** | hoy la página sirve un solo corpus; cada nodo necesita `/rag/<nodo>.json` y elegirlo por `?nodo=` |
| P2 | **comando de ingesta** | `npm run nodo -- <url-repo>`: clonar → filtrar (md + docstrings) → trocear (cabecera de sección + `[datos:]`) → indexar. Es la mitad que falta del «nodo experto en tu repo» |
| P3 | **claves por organización** | emitir/revocar/ver consumo (la cuota y `/huecos` ya son por nodo) |
| P4 | **widget incrustable** | `<script>` de una línea para la web de un repo OSS |
| P5 | **facturación** | sin esto es infraestructura, no negocio |
| P6 | **perfil del owner** | documento de entrada con las reglas de quien manda (prioridades, qué está obsoleto, qué no se dice) |
| P7 | **multi-instancia en el Asus** | varias instancias (`asus-nutrinen`, `asus-tpv23`, `asus-gh_owner_repo`): el registro en KV ya lo soporta; falta levantar cada una con su PDB y su hostname |

## 2. Demo de voz (lo que estamos depurando)

| # | cosa | estado |
|---|---|---|
| D3b | **dicción**: se perdía media palabra en las fronteras (comas, cambios de voz, puntos) | **resuelto (14-dic, confirmado por Gonzalo de oído)** al meter el director: antes se encolaban TODAS las frases seguidas y las colas se pisaban; ahora cada bloque termina y hay pausa antes del siguiente. ⚠️ `corpus/_t_fronteras.mjs` mide palabras por `boundary`: en headless da 21/21 en todos los modos, así que **el defecto NO se reproduce sin audio real** — el juez es el oído |
| D0 | herencia del dominio solo para seguimientos con **anáfora** (`eso/esto/¿y si…?`); una pregunta con tema propio no hereda | **hecho (14-dic)** — hilo `herencia` del banco: «¿la capital de Francia?» sin aviso · «¿qué pasa si se cae internet?» contestado con la doc (NAT/faro) · «¿y si somos cincuenta?» sí hereda |
| D1 | **director de voz, fase 1** (`demo/voz/director.js`): bloques con pausa real (520 ms párrafo · 260 lista · 420 título), prosodia por tipo y `paraElOido` (fuera rutas/URLs, siglas separadas, `%` en palabras) | **hecho (14-dic)**: portado de `gen_director_audio.py` de los audiolibros. Bancos: `_t_director.mjs` 25/25 · `_t_director_vivo.mjs` 12/12 (mide la línea de tiempo con un motor de voz falso) |
| D2 | director fase 2: segunda voz para las citas `« »` (como la máquina de los libros) | **hecho (14-dic)**: el director parte el párrafo por `« »` (bloque `voz='cita'`, pitch 0.92, pausa 380 ms) y la página elige una segunda voz distinta de la principal (prefiere masculina/latinoamericana); si solo hay una voz en español, la cita baja el tono a 0.82. El prompt pide citar entre `« »` lo literal, y ahora el modelo lo hace. Bancos: `_t_director` 31/31 · `_t_director_vivo` 15/15 (traza real Helena → Microsoft Pablo → Helena) |
| L1 | **live**: hablar mientras llega la respuesta (streaming SSE de punta a punta) | **hecho**: nodo `stream:true` real (`llm_call_stream_json` con `minreq::send_lazy` + `sse_cabecera/delta/fin` con flush por delta; `leer_sse` con 2 tests) · worker pasa el SSE tal cual · core `responderFlujo` + `sesion.preguntar(..., {alTrozo})` · página `demo/voz/live/` (pinta cada delta y manda a la VOZ las frases completas conforme se cierran) · `_t_live` 9/9 (texto en varios pasos; la voz empieza antes de terminar) · `_t_nucleo` 29/29 · medido: 317 deltas, primero a 5,6 s, ultimo 7,5 s |
| G6 | primer token del SSE de la cadena free | **medido (13-dic)**: 659 ms de mediana frente a 4.878 ms totales → el streaming ahorraría el **86 %** del silencio. **Pero el nodo no hace streaming de verdad**: manda todo en un solo `chunk` a los ~7 s, así que hoy solo valdría para el camino free |
| E8 | confirmar **de oído** la expresividad y que no se come la primera palabra | pendiente (requiere oído de Gonzalo) |
| D3 | **rotar el token de npm** que se pegó en el chat (caduca 20-dic-2026) | pendiente |
| V1 | **HTML integrado con lista blanca** (que las tarjetas hereden el estilo, en vez de iframe) | **hecho (14-dic)**: `demo/voz/html-seguro.js` (lista blanca; fuera script/style/svg/form; solo colspan/rowspan; solo http(s) en enlaces) y CSS del tema en `#resp`. Medido en producción: iframe no · hereda tipografía sí · sin nada sucio. Banco `_t_htmlseguro.mjs` 19/19 |
| V2 | **`/mejora` por voz natural** («mejórate, responde más corto») sin que el dictado lo confunda con una pregunta | pendiente |
| V3 | pasos intermedios hablados (`^VOZ("paso")` por fase) | **hecho** (marca `[PASO:…]` en el prompt) |
| V4 | huecos: `/log` + `/huecos` por nodo | **hecho** |
| V5 | trozos: relevancia en % respecto al mejor (antes los 4 decían «puesto 20/90») | **hecho** |
| V6 | corpus: fuera las páginas de MENÚ (index/README), que ganaban a los documentos (11/12 → 12/12) | **hecho** |
| V7 | una sola rama en la rutina: se contestan los trozos y, si no cubren, el modelo lo dice y contesta por su cuenta | **hecho** (37/47 vs 35/47 y todas contestan) |
| V8 | marcas `[PASO:…]` del prompt: la página y los bancos las quitan antes de llamar al modelo | **hecho** |
| G5 | asistente de rutina: enseñar el DIFF antes de aplicar | **hecho (14-dic)**: se enseña y se espera el visto bueno; el diff es **por LCS** (`demo/voz/diff.js`), no por índice — el viejo marcaba 93 líneas cambiadas donde hay 1 al insertar. Banco: `corpus/_t_diff.mjs` (10/10) |
| M1 | modal «preguntar sobre esto»: más grande, texto de origen y sugerencias del **modelo** | **hecho (14-dic)**: 560→860 px, textarea, botón «sugerir» (usa el texto que hay ahora), y arreglado que una sugerencia **lanzaba la pregunta** sin pasar por «Preguntar» (usaba `data-tema`, cuyo handler hace `$('va').click()`). Banco: `corpus/_t_modal.mjs` (12/12) |
| M2 | **cuota de frontera temporal a 120/día** para poder depurar (era 60; el diseño público es ~5 por visitante) | ⚠️ **bajar antes de abrir al público** |
| G4 | «lo que ha buscado el motor» sin formato interno | **hecho**: ficha con título, % respecto al mejor trozo y enlace; el id interno no se enseña |

## 2b. IDEA: componente reutilizable de CÓDIGO M (visor + editor)

> Idea de Gonzalo (14-dic): un «módulo» HTML para enseñar código M con colores, como en
> ecos (`/play/` y `/sim/`), que se pueda editar — pero sin los mil problemas según
> resolución que dio. En `lumen-wasm` de momento se queda la caja simple.

Estado: **solo anotada, no empezar** sin decidir el enfoque.

El problema real a resolver (por eso el de ecos daba guerra): el patrón actual es
`<pre>` con el resaltado + `<textarea>` transparente encima, y hay que sincronizar
scroll, saltos de línea, `white-space`, tamaño de fuente y zoom del navegador. En
cuanto cambia la resolución o el zoom, el texto de debajo y el de encima se desalinean
y el cursor «cae» en otro sitio. Un componente nuevo debería evitar el overlay:
  · opción A: contenteditable con resaltado pintado en el propio DOM (sin overlay),
  · opción B: canvas/WebGL (como CodeMirror 6 o Monaco hacen por dentro),
  · opción C: solo lectura con colores + «editar en un textarea aparte» (lo más barato
    y lo que menos rompe; para demos públicas suele bastar).
Requisitos mínimos si se hace: resaltador M propio (comentario `;`, global `^`, string,
función `$$`, comando `S/I/F/D/K/Q/N/E`, etiqueta), números de línea opcionales,
búsqueda, y que no dependa de fuentes con métricas distintas (usar la misma familia y
`font-variant-ligatures:none`).

## 3. Infraestructura

- **Asus**: nodo en LMDB (604 rutinas) servido por la tarea `\lumen-nodo` → `nodo_serve.bat`
  que ahora delega en `nodo_lmdb.bat` (copia del original en `.sqlite.bak`).
- **Túnel** `asus-llm` desacoplado + acceso directo en Inicio. Si se reinicia el PC y no
  arranca, comprobar el `.lnk` de Startup.
- **El nodo Asus sigue con el motor viejo en su RAG** (`RAG_TROZO=220`): recompilar allí
  cuando se use su `lumen-memory` de verdad (la demo no lo usa: su RAG es el wasm).
- **Neferu: descartado por falta de recursos** (Gonzalo, 13-dic). Su clave no se pide.

## 4. Decisiones tomadas (para no re-discutirlas)

- **Un nodo por dominio**, no un namespace: un filtro compite dentro del mismo índice.
- **Reparto entre nodos por turnos, no carrera**: la carrera dobla el coste.
- **El personaje es una voz, no una fuente**: los datos salen de los trozos.
- **MP3 fuera**: el TTS es el del navegador (orden de Gonzalo).
- **No inventar**: si no está, se dice; y si es charla, se avisa y se contesta por cuenta propia.

### 14-dic (tarde) — voz: diccionario y 429

| id | cosa | estado |
|---|---|---|
| D4 | **diccionario de pronunciación** (`demo/voz/pronunciacion.json`) + extractor (`tools/diccionario_voz.py`, 889 candidatos del corpus) | **hecho, 49 términos curados**. Correcciones de oído de Gonzalo: JSON→*yeison*, SQL→*ese ku ele*, WASM→*uve doble a ese eme*. **Pendiente**: revisar tandas 2-3 (32 términos) algún día |
| D5 | **429 del endpoint de voz**: la respuesta se caía a la voz del navegador a mitad | **hecho**: peticiones en cola con 700 ms de separación + reintento con espera (máx 4 intentos/bloque) y un 429 ya NO desactiva el mp3. Banco `_t_429` 5/5 (fetch falseado, sin gastar cuota) |
| G4 | **formato interno en «lo que ha buscado el motor»** | **hecho**: fichas con título y % relativo; los chips de cita ya no enseñan el `id` |

### 14-dic (noche) — informe determinista

| id | cosa | estado |
|---|---|---|
| I1 | **registro por turno** (`lw_voz_log`, 50 turnos): pregunta, respuesta íntegra, vía, tono, modelo, latencia total y del modelo, llamadas, error, html, voz y locuciones, y los trozos citados (slug, título, % respecto al mejor de ese turno) | **hecho** — banco `_t_log` 10/10 de punta a punta en producción (pregunta real → informe) |
| I2 | **`/demo/voz/informe.html`** determinista con 3 niveles (resumen / medio / extenso), imprimir a PDF, descargar `.md`, borrar registro, botón «📄 informe» en la demo | **hecho** — banco `_t_informe` 20/20 (doble pintada idéntica, **cero** peticiones a modelos, registro vacío) |
| I3 | síntesis narrativa del informe por **rutina MVM** (el JS solo pinta) | **hecho** (`demo/voz/informe.m` + botón «redactar síntesis»; el JS solo calcula los datos y pinta; el prompt prohibe inventar cifras/documentos; sesión propia `informe-<ts>` para que no se cuele el historial; banco `_t_sintesis` 11/11 y `_t_informe` 20/20). **Bug arreglado de paso**: `esDocumentada` contaba «sin-documentar» como documentado (regex `/document/i`) |
| I4 | **extraer el core** (motor + RAG + memoria + voz) antes de hacer `/demo/voz/live` | **hecho**: `demo/voz/core/` (util, almacen, memoria, cadena, motor, voz, sesion, index·fachada `crearNucleo`), sin DOM y con dependencias inyectadas; `index.html` baja de 2.394 a ~1.345 líneas y solo hace de UI. Bancos en local: `_t_log` 10/10 · `_t_corte` 8/8 · `_t_borrar` 7/7 · `_t_informe` 20/20 · `_t_htmlseguro` 19/19 · `_t_sintesis` 11/11 · `_t_modal` 12/12 · `_t_429` 5/5 · `_t_director_vivo` 15/15 · `_t_hilos_voz` 16/16 · **`_t_nucleo` (Node, sin navegador) 23/23** |
| I5 | actualizar documentación de LUMEN y **reindexar el corpus del Asus** | pendiente (siguiente sesión, con el Asus delante) |

### 14-dic (noche, 2) — respuestas cortadas

| id | cosa | estado |
|---|---|---|
| I6 | **respuesta cortada a media frase** (se veía «…y me cae bien el» y acababa en el registro con la firma del nodo) | **hecho**. Tres causas encadenadas, medidas: (a) el modelo corta a media palabra por el tope de tokens; (b) el NODO le pega su firma detrás «(… PDB 785 ms)» y el detector de corte veía el `)` final y creía la respuesta completa; (c) la continuación se pedía siempre a la cadena free aunque la respuesta viniera de la frontera. Ahora: `sinFirma()` antes de medir, `completar()` continúa con el MISMO motor (frontera→free) hasta 2 veces, y `unirSinSolape()` no duplica la palabra del empalme. Chip «continuada ×N». Bancos: `_t_corte` 8/8 · `_t_continuacion` (2 preguntas largas reales: 2.165 y 2.494 chars, ambas cerradas) · `_t_largo_motor` (el motor NO recorta: 4.451 chars pasan) |

### 14-dic (noche, 3) — documentacion LUMEN + reindexado (hecho)

| id | cosa | estado |
|---|---|---|
| I5a | **`lumen-protocol/docs/architecture/DEMO-DE-VOZ.md`** | **hecho** (`dbbb9df`): el bucle, director, rampa y modo eco, diccionario curado, unidades para el oido, firma del nodo y su trampa, continuaciones, informe determinista, limites y lo que NO se ha hecho. Entradas en `architecture/README(.md/_ES.md)`, recuento 20->21 en `INDEX(.md/_ES.md)` y puntero desde ADR-009 |
| I5b | **corpus de la demo** (`tools/corpus_rag.py`) | **hecho**: 735 trozos de 116 documentos (antes 727/115). Verificado preguntando por el modo eco: cita «Demo de voz: el bucle cognitivo hablando» |
| I5c | **corpus del nodo Asus** (`tools/indexar_repo.py`) | **hecho**: 188.037 lineas `S ^RAG` (1.336 ficheros, 36 MB), copiado a `C:\LUMEN\corpus-lumen-protocol.m` con md5 identico y copia `.bak-20261214` |
| I5d | **carga en la PDB del nodo** | **hecho y verificado**: el lanzador NO carga el corpus (solo abre la PDB), asi que se para el nodo, se copia la PDB y se ejecuta el `.m`. **31,3 s con `LUMEN_DURABILIDAD=nosync`** (en `sync` seguia a los 10 min: 71 ms de fsync por escritura). Comprobado dentro de la PDB: `^RAG("doc","docs/architecture/DEMO-DE-VOZ.md#5181","texto")` devuelve el documento. Nodo arriba (PID 6560, HTTP 401 = sirviendo) |
| I5e | trampas aprendidas | anotadas en la skill **`lumen-pdb-lmdb-operations`**: (1) el lanzador no reindexa, (2) `set VAR=valor &` deja un espacio final y el valor no casa (usar `set "VAR=valor"`), (3) verificar con una rutina de 3 lineas, no con `findstr` sobre 1 GB |

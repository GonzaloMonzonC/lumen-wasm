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
| G6 | primer token del SSE de la cadena free | **medido (13-dic)**: 659 ms de mediana frente a 4.878 ms totales → el streaming ahorraría el **86 %** del silencio. **Pero el nodo no hace streaming de verdad**: manda todo en un solo `chunk` a los ~7 s, así que hoy solo valdría para el camino free |
| E8 | confirmar **de oído** la expresividad y que no se come la primera palabra | pendiente (requiere oído de Gonzalo) |
| D3 | **rotar el token de npm** que se pegó en el chat (caduca 20-dic-2026) | pendiente |
| V1 | **HTML integrado con lista blanca** (que las tarjetas hereden el estilo, en vez de iframe) | pendiente |
| V2 | **`/mejora` por voz natural** («mejórate, responde más corto») sin que el dictado lo confunda con una pregunta | pendiente |
| V3 | pasos intermedios hablados (`^VOZ("paso")` por fase) | **hecho** (marca `[PASO:…]` en el prompt) |
| V4 | huecos: `/log` + `/huecos` por nodo | **hecho** |
| V5 | trozos: relevancia en % respecto al mejor (antes los 4 decían «puesto 20/90») | **hecho** |
| V6 | corpus: fuera las páginas de MENÚ (index/README), que ganaban a los documentos (11/12 → 12/12) | **hecho** |
| V7 | una sola rama en la rutina: se contestan los trozos y, si no cubren, el modelo lo dice y contesta por su cuenta | **hecho** (37/47 vs 35/47 y todas contestan) |
| V8 | marcas `[PASO:…]` del prompt: la página y los bancos las quitan antes de llamar al modelo | **hecho** |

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

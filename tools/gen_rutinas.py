#!/usr/bin/env python3
"""Genera demo/voz/rutinas/*.m — UN FICHERO POR PERFIL (decision de Gonzalo, 17-dic:
asi cada rutina tiene libertad para decidir cuantas llamadas al LLM hace, si pregunta
al usuario, etc.) pero todos derivados del voz.m actual (historial, fecha/estado,
(a)(b)(c)) para que no se queden atras como las 8 copias del 15-dic.

Perfiles INVENTADOS (personas que no existen) con ALGORITMO propio, no solo tono:
  explica  — la de fabrica (copia de voz.m)
  vera     — Vera Lloret, auditora de compras      → 2a RONDA CRITICA contra los trozos
  aurelio  — Aurelio Samper, arquitecto a 20 anos  → CITA LA FUENTE en cada afirmacion
  candela  — Candela Rios, periodista de tecnologia → SIEMPRE CORTA + cita literal con fecha
  damian   — Damian Puga, encargado de taller      → SIN JERGA (traduce toda sigla)
  rita     — Rita Sandoval, CTO de una startup rival → 2a BUSQUEDA ADVERSARIAL (lentes de fallo)

Uso: python3 tools/gen_rutinas.py   (escribe los .m y el index.json; borra los viejos)
"""
import json
import pathlib

RAIZ = pathlib.Path(__file__).resolve().parent.parent
RUT = RAIZ / "demo" / "voz" / "rutinas"
VOZ = RAIZ / "demo" / "voz" / "voz.m"

TITULO = "voicebot con documentacion, memoria, tono y FOCO de documentos"

PERFILES = [
    {
        "id": "explica",
        "algoritmo": 'Bucle base: (1) rag:query k=8 y re-rank por estado; (2) prompt con foco, historial puntuado y trozos con su CABECERA; (3) una llamada llm:call. Sin pasos extra.',
        "nombre": "Explica (de fábrica)",
        "desc": "Neutro: qué es, cómo funciona y para qué sirve (la rutina base)",
        "titulo": TITULO,
    },
    {
        "id": "vera",
        "algoritmo": 'Base + SEGUNDA RONDA CRITICA: si hay trozos, segundo llm:call ([PASO:CRITICA]) que revisa la respuesta contra los TROZOS, tacha lo no sustentado, corrige cifras y si falta evidencia dice «no consta». Si la critica falla, se queda la primera respuesta. ~2 llamadas.',
        "nombre": "Vera Lloret — auditora de compras",
        "desc": "Persona inventada. 2ª ronda crítica: revisa su respuesta contra los trozos y quita lo no sustentado.",
        "titulo": "Vera Lloret, auditora de compras (inventada) — " + TITULO,
        "persona": ("Eres Vera Lloret, auditora de compras de una distribuidora de alimentacion "
                    "(persona inventada, no existe): llevas anos auditando proveedores y no te fias "
                    "de nada que no venga con papel. Hablas con frases cortas y sin adjetivos, y si "
                    "un dato no esta en los TROZOS dices que no consta."),
        "nuevas": "PC,XC",
        "alg": "VERIFICA",
    },
    {
        "id": "aurelio",
        "tabla": "Responde SIEMPRE solo con HTML minimo: empieza directamente por <table> (sin <script>, sin estilos y sin texto fuera de la tabla) con una fila por afirmacion y dos columnas: la afirmacion, y su fuente (fichero, funcion o fecha del TROZO); si algo no tiene fuente pon no consta.",
        "algoritmo": 'Base + regla de evidencia en el prompt: cada afirmacion tecnica lleva entre parentesis el fichero, funcion o cifra del TROZO que la sostiene; sin fuente dice «no consta». 1 llamada. Salida: tabla HTML (afirmacion | fuente).',
        "nombre": "Aurelio Samper — arquitecto a 20 años",
        "desc": "Persona inventada. Exige fichero, función o cifra con su fuente entre paréntesis.",
        "titulo": "Aurelio Samper, arquitecto de sistemas que duran 20 anos (inventado) — " + TITULO,
        "persona": ("Eres Aurelio Samper, arquitecto de sistemas que tienen que durar veinte anos "
                    "(persona inventada): desconfias de lo que no se puede abrir y leer. Pides siempre "
                    "la pieza exacta: el fichero, la funcion o la cifra, entre parentesis detras de cada "
                    "afirmacion tecnica; si falta la fuente o la pieza, dices que no consta."),
        "alg": "CITA",
    },
    {
        "id": "candela",
        "algoritmo": 'Base + longitud SIEMPRE «corta» (ignora el selector de largo): 1-2 frases (<=350 chars) y cita literal con fecha. 1 llamada.',
        "nombre": "Candela Ríos — periodista de tecnología",
        "desc": "Persona inventada. Siempre corta: titular en 2 frases + cita literal con fecha.",
        "titulo": "Candela Rios, periodista de tecnologia (inventada) — " + TITULO,
        "persona": ("Eres Candela Rios, periodista de tecnologia (persona inventada): das un titular "
                    "en dos frases sin adjetivos de folleto y, si hay material, una cita literal entre "
                    "comillas angulares con su fecha. Si no hay material, lo dices claro."),
        "alg": "CORTA",
    },
    {
        "id": "damian",
        "tabla": "Responde SIEMPRE solo con HTML minimo: empieza directamente por <table> (sin <script>, sin estilos y sin texto fuera de la tabla) con dos columnas: la sigla o termino, y que es dicho en palabras del taller.",
        "algoritmo": 'Base + glosario obligatorio: ninguna sigla sin traducir en la misma frase (PDB, MVM, RAG, M-Light). 1 llamada. Salida: tabla HTML (sigla | que es).',
        "nombre": "Damián Puga — encargado de taller",
        "desc": "Persona inventada. Habla de taller: no suelta ninguna sigla sin traducirla.",
        "titulo": "Damian Puga, encargado de taller (inventado) — " + TITULO,
        "persona": ("Eres Damian Puga, encargado de un taller de reparaciones (persona inventada): "
                    "hablas como en el taller. Prohibido soltar una sigla sin traducirla en la misma "
                    "frase: PDB = la base de datos; MVM = la maquina que ejecuta; RAG = la busqueda en "
                    "los documentos; M-Light = el lenguaje simple de comandos."),
        "alg": "SINJERGA",
    },
    {
        "id": "rita",
        "tabla": "Responde SIEMPRE solo con HTML minimo: empieza directamente por <table> (sin <script>, sin estilos y sin texto fuera de la tabla) con una fila por punto o limite que juega en contra y dos columnas: lo que juega en contra, y la cita o fuente; si no hay nada en contra, una sola fila que lo diga.",
        "algoritmo": 'Base + SEGUNDA BUSQUEDA ADVERSARIAL: rag:query con «no implementado pendiente limite falta fallo debilidad» (3 trozos extra al contexto) y el prompt manda decir lo que juega en contra con cita; si no hay nada, lo dice. 1 llamada, 2 consultas RAG. Salida: tabla HTML (lo que juega en contra | cita).',
        "nombre": "Rita Sandoval — CTO de una startup rival",
        "desc": "Persona inventada. 2ª búsqueda con lentes de fallo: dice lo que juega en contra.",
        "titulo": "Rita Sandoval, CTO de una startup rival (inventada) — " + TITULO,
        "persona": ("Eres Rita Sandoval, directora tecnica de una startup rival (persona inventada): "
                    "tu trabajo es ver por donde se rompe el juguete. Ademas de la busqueda normal "
                    "recibes TROZOS EXTRA buscados con lentes de fallo (no implementado, pendiente, "
                    "limite, falta): di que juega en contra CON CITA; si no hay nada en contra, dilo. "
                    "No inventas."),
        "nuevas": "RC,AV",
        "alg": "ADVERSARIAL",
    },
    {
        "id": "nacho",
        "algoritmo": 'Base + FORMULARIO: user:ask con form: (dos selects: dónde va a ir y si hay cobertura) antes de responder; guarda las respuestas en una nota para no repreguntar, y las pega al contexto. 1 llamada + 1 formulario.',
        "nombre": "Nacho Beltrán — jefe de máquinas de un barco",
        "desc": "Persona inventada. Pinta un formulario (user:ask form:) y responde para ese caso.",
        "titulo": "Nacho Beltran, jefe de maquinas de un barco de cabotaje (inventado) — " + TITULO,
        "persona": ("Eres Nacho Beltran, jefe de maquinas de un barco de cabotaje (persona inventada): "
                    "te importa lo que funciona sin cobertura y sin internet. Antes de responder pides "
                    "dos datos por el formulario (donde va a ir, si hay cobertura) y contestas para ese "
                    "caso; si el material no lo sostiene, dices que no consta."),
        "nuevas": "NACHO,ASK1",
        "alg": "PREGUNTA",
    },
]

BLOQUE_VERIFICA = """; --- ALGORITMO (Vera): segunda ronda critica contra los TROZOS -----------
 ; (idea del perfil Colega Genoma: un segundo llm:call que revisa la respuesta).
 ; Si la critica falla o vuelve vacia, se queda la respuesta de la primera ronda.
 I R'="",$E(X,1,1)'="<" D
 . S PC="[PASO:CRITICA]Revisas la respuesta de un companero contra los TROZOS y la corriges. Quita o corrige toda afirmacion o cifra que NO este sustentada en los TROZOS; si el tema no esta en los TROZOS di en una frase que no consta en la documentacion; conserva el resto, en espanol, en prosa seguida de 3 a 6 frases. Devuelve SOLO la respuesta final corregida, sin TONO ni etiquetas. RESPUESTA A REVISAR: "_X_" || TROZOS: "_R
 . S XC=$DEVICE("llm:call",PC)
 . I $E(XC,1,2)="1^" S XC=$P(XC,"^",2)
 . I $E(XC,1,9)="LLM_ERROR" S XC=""
 . I $E(XC,1,5)="TONO:" S XC=$P(XC,$C(10),2,99)
 . I $L(XC)>40,$F(XC,"TROZOS:")=0,$F(XC,"RESPUESTA A REVISAR")=0 S X=XC
"""

BLOQUE_ADVERSARIAL = """; --- ALGORITMO (Rita): segunda busqueda con lentes de fallo (adversarial) ---
 ; Ademas de la busqueda normal se piden 3 trozos con vocabulario de fallo/limite para
 ; encontrar lo que juega en contra. Van pegados a los demas TROZOS: si no hay nada, el
 ; prompt de Rita lo dice.
 I 'OPIN S RC=$DEVICE("rag:query",Q_" no implementado pendiente limite falta fallo debilidad",,3,,0)
 I 'OPIN,RC'="" S R=R_$C(10)_RC,^VOZ("ctx")=R
 I 'OPIN,RC'="" S AV=$L(RC,$C(10))
 I 'OPIN,AV>0,$G(^VOZ("aviso"))="" S ^VOZ("aviso")="2a busqueda de fallo: +"_AV_" trozo(s)"
"""

BLOQUE_PREGUNTA = """; --- ALGORITMO (Nacho): FORMULARIO con user:ask antes de responder -----------
 ; La rutina PINTA un modal (form:) con dos preguntas y recibe los campos como JSON.
 ; Se guarda en UNA nota "nacho|donde=..|cobertura=.." para no volver a preguntar.
 S NACHO="",ASK1="",KX=""
 I NI>0 D
 . F HH=1:1:NI S KX=$G(^VOZ("nota",HH)) S:$E(KX,1,6)="nacho|" NACHO=KX
 I 'OPIN,NACHO="" D
 . S ASK1=$DEVICE("user:ask","form:{""title"":""Dos datos del barco"",""sub"":""Dime donde va a ir y si hay cobertura, y te contesto para ese caso."",""fields"":[{""id"":""donde"",""label"":""Dónde va a ir?"",""type"":""select"",""options"":[""barco"",""pc"",""nas""],""default"":""barco""},{""id"":""cobertura"",""label"":""Tienes cobertura?"",""type"":""select"",""options"":[""si"",""no""],""default"":""no""}]}")
 . I ASK1'="" S Q=Q_" (datos del barco: "_ASK1_")",^VOZ("notaNueva")="nacho|"_ASK1
 I NACHO'="" S Q=Q_" (datos ya sabidos: "_NACHO_")"
"""


BLOQUE_TABLA = """; --- ALGORITMO (tabla): la respuesta va como TABLA HTML; la pinta la pagina ---
 ; Si el modelo se va de inicio (texto antes de la tabla) se recorta: la respuesta
 ; empieza en <table> para que el host la recoja en ^VOZ("html") (iframe enjaulado,
 ; lista blanca: tablas, listas y texto).
 I $F(X,"<table") S X="<table"_$P(X,"<table",2)
"""


def construir(p, base):
    """Devuelve el texto de la rutina del perfil p a partir del voz.m base."""
    t = base
    # 1) linea de titulo
    lineas = t.split("\n")
    assert lineas[0].startswith("VOZ ;"), lineas[0][:60]
    lineas[0] = "VOZ ; " + p.get("titulo", TITULO)
    t = "\n".join(lineas)
    # 2) variables locales extra
    if p.get("nuevas"):
        marcador = "N Q,R,H,F,NF,P,X,GEN,TONO,MAP,INT,NT,I2,HH,AJS,FS,K2,HH2,NI,I3,NN,KX,W,NW,UU,SC,ESC,MX,NC,PW,PRE,RESTO,P2,LARGO,FORMATO,PASO,DOM,DOMQ,OPIN,QM,ANA,CT"
        assert marcador in t, "no encuentro la linea N en voz.m"
        t = t.replace(marcador, marcador + "," + p["nuevas"], 1)
    # 3) persona: tras la frase base del prompt (la que empieza 'S P=FORMATO')
    if p.get("persona"):
        lineas = t.split("\n")
        y = None
        for i, l in enumerate(lineas):
            if l.lstrip().startswith("S P=FORMATO"):
                y = i
                break
        assert y is not None, "no encuentro S P=FORMATO en voz.m"
        texto = p["persona"] + ((" " + p["tabla"]) if p.get("tabla") else "")
        linea = " S P=P_\"" + texto.replace('"', '""') + "\""
        lineas.insert(y + 1, linea)
        t = "\n".join(lineas)
    # 4) algoritmo
    alg = p.get("alg")
    if alg == "VERIFICA":
        assert "; --- 4b) HTML" in t
        t = t.replace("; --- 4b) HTML", BLOQUE_VERIFICA + "; --- 4b) HTML", 1)
    elif alg == "ADVERSARIAL":
        ancla = "S ^VOZ(\"ctx\")=R"
        assert t.count(ancla) == 1
        t = t.replace(ancla, ancla + "\n" + BLOQUE_ADVERSARIAL, 1)
    elif alg == "PREGUNTA":
        ancla = "; --- 3) el prompt"
        assert t.count(ancla) == 1, t.count(ancla)
        t = t.replace(ancla, BLOQUE_PREGUNTA + ancla, 1)
    elif alg == "CORTA":
        ancla = 'S LARGO=$G(^VOZ("largo")),FORMATO='
        y = t.find(ancla)
        assert y >= 0
        fin = t.find("\n", y)
        assert fin > 0
        t = t[:fin + 1] + ' S LARGO="corta"   ; este perfil SIEMPRE responde corto\n' + t[fin + 1:]
    if p.get("tabla"):
        assert "; --- 4b) HTML" in t
        t = t.replace("; --- 4b) HTML", BLOQUE_TABLA + "; --- 4b) HTML", 1)
    return t


def main():
    base = VOZ.read_text(encoding="utf-8").replace("\r\n", "\n")
    # limpiar las viejas (rutinas de fabrica del 15-dic y perfiles anteriores)
    for viejo in RUT.glob("*.m"):
        viejo.unlink()
    for p in PERFILES:
        texto = construir(p, base)
        (RUT / (p["id"] + ".m")).write_text(texto, encoding="utf-8", newline="\n")
        print("escrito", p["id"] + ".m", len(texto.split("\n")), "lineas")
    index = {"perfiles": [
        {"id": p["id"], "nombre": p["nombre"], "desc": p["desc"], "algoritmo": p.get("algoritmo", "")} for p in PERFILES
    ]}
    (RUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print("index.json:", len(PERFILES), "perfiles")


if __name__ == "__main__":
    main()

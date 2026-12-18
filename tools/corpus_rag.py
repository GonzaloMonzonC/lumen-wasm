#!/usr/bin/env python3
"""Genera el corpus del RAG en el navegador a partir de lumen-protocol/docs.

Salida: demo/rag/corpus.json
    { "docs": [ {"id","url","t","x"} ] }   x = trozo de texto

El motor lo consume como globals ^RAG("doc", id, "texto").

Troceado: por párrafos, agrupando hasta ~1100 caracteres. Un documento largo da
varios trozos con ids "<slug>#0", "<slug>#1"...; la url es la misma, así que al
citar se puede enlazar al documento.
"""
from __future__ import annotations

import argparse
import json
import pathlib
import re
import subprocess
import unicodedata

MAX = 1100

# Los documentos viven en OTRO sitio: los enlaces tienen que ser absolutos, o
# desde lumen-wasm apuntan a rutas que alli no existen.
# Cuando el dominio propio este enganchado, cambiar esta linea por
#   https://lumen-protocol.cadences.app
BASE_DOCS = "https://lumen-protocol-site.pages.dev"


def slug(rel: str) -> str:
    rel = rel[:-3] if rel.endswith(".md") else rel
    partes = rel.split("/")
    if partes[-1] in ("README", "INDEX"):
        partes = partes[:-1] + ["index"]
    out = []
    for p in partes:
        p = unicodedata.normalize("NFKD", p).encode("ascii", "ignore").decode()
        p = re.sub(r"[^A-Za-z0-9._-]+", "-", p).strip("-").lower()
        out.append(p or "doc")
    return "/".join(out)


def limpia(t: str) -> str:
    t = re.sub(r"```.*?```", " ", t, flags=re.S)      # código fuera: no aporta a la búsqueda
    t = re.sub(r"<!--.*?-->", " ", t, flags=re.S)
    t = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", t)       # imágenes
    t = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", t)    # enlaces -> texto
    t = re.sub(r"^#{1,6}\s*", "", t, flags=re.M)
    t = re.sub(r"[*_`>|]", " ", t)
    return re.sub(r"[ \t]+", " ", t).strip()


# ---------------------------------------------------------------------------
# Fecha y estado del DOCUMENTO (17-dic-2026)
# El git log del repo NO sirve (todo lumen-protocol es de dic-2026) y el propio
# .md trae la fecha buena en la cabecera (**Fecha:** / **Estado:** ...). De ahi:
#   fecha_de()  -> 'AAAA-MM-DD' (la mas reciente citada en la cabecera) o ''
#   estado_de() -> vigente | aceptada | propuesta | obsoleta | ''
# Cada trozo lleva delante "[fecha estado] " (lo ve el modelo y el indice) y el
# prompt manda: si dos trozos se contradicen, gana el de fecha mas reciente.
MESES = {"ene": 1, "feb": 2, "mar": 3, "abr": 4, "may": 5, "jun": 6,
         "jul": 7, "ago": 8, "sep": 9, "set": 9, "oct": 10, "nov": 11, "dic": 12}
RE_FECHA_ISO = re.compile(r"\b(20\d\d)-(\d\d)-(\d\d)\b")
RE_FECHA_ES = re.compile(r"\b(\d{1,2})[-/ ]([A-Za-z]{3})[-/ ](20\d\d)\b")


def _sinacentos(s: str) -> str:
    return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()


def fecha_de(cab: str) -> str:
    cand = []
    for m in RE_FECHA_ISO.finditer(cab):
        cand.append((int(m.group(1)), int(m.group(2)), int(m.group(3))))
    for m in RE_FECHA_ES.finditer(cab):
        mes = MESES.get(m.group(2).lower()[:3])
        if mes:
            cand.append((int(m.group(3)), mes, int(m.group(1))))
    cand = [c for c in cand if 1 <= c[1] <= 12 and 1 <= c[2] <= 31]
    if not cand:
        return ""
    y, mo, d = max(cand)
    return f"{y:04d}-{mo:02d}-{d:02d}"


def estado_de(cab: str) -> str:
    """Clase de estado del campo **Estado:** / **Status:** (con dos puntos: en tablas
    hay 'Estado observable de...' que NO es el campo). Orden: obsoleta; 'no
    implementado' es propuesta (no vigente); luego vigente; propuesta; aceptada."""
    m = re.search(r"\*\*(?:Estado|Status)\*\*\s*:\s*([^\n|]{0,120})", cab, re.I)
    if not m:
        m = re.search(r"\*\*(?:Estado|Status)\s*:\*\*\s*([^\n|]{0,120})", cab, re.I)
    if not m:
        return ""
    v = _sinacentos(m.group(1).strip().lower())
    if re.search(r"obsolet|descart|superad|sustituid|deprecat", v):
        return "obsoleta"
    # 17-dic: "Nada implementado" / "no implementado" / "sin codigo" casaban con
    # 'implementad' y salian VIGENTE (2 docs: propuesta-transporte, mvm-host-agentico).
    # Las negativas van ANTES que las positivas.
    if re.search(r"nada implementad|nada hecha|no implementad|sin implementar|sin codigo|"
                 r"sin escribir|sin empezar|no existe|no hay codigo|no hay nada|pendiente de", v):
        return "propuesta"
    if re.search(r"implementad|vigente|verificad|en produccion|funciona", v):
        return "vigente"
    if re.search(r"propuest|disen|estudio|roadmap|plan|borrador|pendiente|idea", v):
        return "propuesta"
    if re.search(r"aceptad|aprobad|decidid", v):
        return "aceptada"
    return ""


def git_fechas(raiz: pathlib.Path, rel: str) -> tuple[str, str, int]:
    """Historia del documento en git (--follow para atravesar el 'organize' del 4-dic):
    (creado, ultimo_cambio, n_commits). ('', '', 0) si no hay git o el fichero no tiene historia.
    Se usa para: (a) registrar gf/gl/gn en el corpus; (b) fecha de respaldo cuando el .md no
    trae **Fecha:** en la cabecera."""
    try:
        out = subprocess.run(
            ["git", "-C", str(raiz), "log", "--follow", "--format=%cs", "--", rel],
            capture_output=True, text=True, timeout=15)
        if out.returncode != 0:
            return ("", "", 0)
        fechas = [x.strip() for x in out.stdout.splitlines() if x.strip()]
        if not fechas:
            return ("", "", 0)
        return (min(fechas), max(fechas), len(fechas))
    except Exception:
        return ("", "", 0)


# El device rag:query devuelve solo ~260 caracteres de cada trozo (medido el
# 13-dic-2026): si el numero esta al final del trozo, se pierde y el modelo
# contesta que no lo sabe aunque el documento lo diga. Se adelantan los datos
# que YA estan en el trozo (no se inventa nada): fase 1 paso de 9/12 a 11/12.
RE_DATO = re.compile(
    r"(\d[\d.,]*\s*(?:ms|s|%|×|nodos|docs|documentos|devices|trozos|veces|MB|KB))|(\d+\s*×)|(×\s*\d+)",
    re.I,
)


def datos_de(t: str, tope: int = 8) -> str:
    vistos = []
    for m in RE_DATO.finditer(t):
        d = re.sub(r"\s+", " ", m.group(0)).strip()
        if len(d) > 2 and d.lower() not in (v.lower() for v in vistos):
            vistos.append(d)
    return ("[datos: " + " · ".join(vistos[:tope]) + "] ") if vistos else ""


def trozos(texto: str, tope: int = MAX) -> list[str]:
    """Parte en trozos y CADA TROZO lleva delante la cabecera de su seccion.

    Sin esto, el trozo 5 de un documento largo pierde de que habla: la FAQ tenia
    'en que se diferencia de LangChain' y el trozo que llegaba al modelo hablaba de
    auditoria, sin titulo que lo situara. La cabecera viaja con el trozo, se indexa
    y el modelo ve el tema.                                                        """
    parrafos = [p.strip() for p in re.split(r"\n\s*\n", texto) if p.strip()]
    salida, buf, seccion = [], "", ""
    for p in parrafos:
        cab = re.match(r"^(#{1,6})\s+(.+)$", p.split("\n")[0]) if p.startswith("#") else None
        if cab:
            seccion = cab.group(2).strip()
        etiqueta = (seccion + ". ") if seccion and not p.startswith("#" + " ") else ""
        bloque = etiqueta + p
        if len(buf) + len(bloque) + 2 <= tope:
            buf = (buf + "\n\n" + bloque).strip()
        else:
            if buf:
                salida.append(buf)
            buf = bloque[:tope]
    if buf:
        salida.append(buf)
    return salida


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--docs", default="../lumen-protocol/docs")
    ap.add_argument("--out", default="demo/rag/corpus.json")
    a = ap.parse_args()
    raiz = pathlib.Path(a.docs).resolve()
    docs = []
    por_carpeta = {}
    for f in sorted(raiz.rglob("*.md")):
        rel = f.relative_to(raiz).as_posix()
        if rel.startswith(("history/", "archive/")):
            continue  # no es guía vigente: fuera del corpus
        # Las páginas de índice/README de una sección son MENÚS: repiten los temas en
        # una lista ("... split-brain y comportamiento de flota") y ganan a los
        # documentos de verdad. Medido: 10 trozos de 733, mediana 184 chars, y eran los
        # que se comían «qué es un split-brain» (11/12 en el banco).
        if f.name.lower() in ("index.md", "readme.md", "readme_es.md"):
            continue
        crudo = f.read_text(encoding="utf-8", errors="replace")
        texto = limpia(crudo)
        if len(texto) < 200:
            continue
        m = re.search(r"^#\s+(.+)$", crudo, re.M)   # del ORIGINAL: limpia() quita los #
        titulo = re.sub(r"[*_`◆]", "", m.group(1)).strip() if m else rel
        titulo = titulo[:90]
        s = slug(rel)
        # 17-dic: fecha y estado del propio documento (cabecera) -> prefijo del trozo.
        # git (--follow) da la historia del fichero: si el .md no trae Fecha, se usa la
        # fecha de creacion; gf/gl/gn quedan registrados en el corpus.
        cabecera = crudo[:1200]
        fecha = fecha_de(cabecera)
        estado = estado_de(cabecera)
        gf, gl, gn = git_fechas(raiz, rel)
        if not fecha and gf:
            fecha = gf
        etq = (f"[{fecha} {estado}] " if (fecha and estado)
               else f"[{fecha}] " if fecha
               else f"[{estado}] " if estado else "")
        por_carpeta.setdefault(rel.split("/", 1)[0] if "/" in rel else "(raiz)", []).append((s, titulo, fecha, estado))
        # Un indice o un README troceado es una lista de rutas, no contenido:
        # gana BM25 por repetir nombres de fichero y arruina la respuesta.
        def sopa(t: str) -> bool:
            return t.count(".md") >= 5 or t.count("]( ") >= 5

        for i, t in enumerate(trozos(texto)):
            if sopa(t):
                continue
            # El titulo va DENTRO del texto indexado: para una pregunta generica
            # ("hablame de Lumen") la unica senal util es el titulo del documento;
            # "lumen" aparece en todos y su IDF no discrimina nada.
            cab = datos_de(t)
            cuerpo = (titulo + ". " + etq + cab + t) if i == 0 else (etq + cab + t)
            d = {"id": f"{s}#{i}", "url": f"{BASE_DOCS}/{s}.html", "t": titulo, "x": cuerpo}
            if fecha:
                d["f"] = fecha
            if estado:
                d["e"] = estado
            if gf:
                d["gf"] = gf
                d["gl"] = gl
                if gn > 1:
                    d["gn"] = gn
            docs.append(d)
        # (probado y DESCARTADO: una "ficha" con todos los datos del documento por
        # separado mejora la recuperacion pero el modelo MEZCLA las cifras — contesto
        # "tarda 11 ms, 5,5 ms y 1.548 ms" —. Las cifras deben viajar con su etiqueta.)

    # Trozo "mapa": el INDEX de la documentacion. Una pregunta general ("hablame
    # de Lumen") no es una busqueda: con esto el modelo puede decir que cubre la
    # documentacion en vez de inventar o rendirse.
    for nombre in ("INDEX_ES.md", "INDEX.md"):
        fmapa = raiz / nombre
        if fmapa.exists():
            crudo_mapa = fmapa.read_text(encoding="utf-8", errors="replace")
            limpio = limpia(crudo_mapa)
            fm = fecha_de(crudo_mapa[:1200])
            docs.append({"id": "mapa#0", "url": BASE_DOCS + "/",
                         "t": "Mapa de la documentacion de LUMEN",
                         "x": ((f"[{fm}] " if fm else "") + "Mapa de la documentacion de LUMEN. " + limpio)[:1600]})
            if fm:
                docs[-1]["f"] = fm
            break

    # 19-dic-2026: INDICE POR CARPETA (trozo sintetico): id <carpeta>/_indice#0.
    # Las listas ("lista de los documentos ADR") no caben en un top-4 ni en las 20
    # lineas que devuelve rag:query, y el README de la seccion (el menu) se excluye
    # a proposito. Un trozo-indice por carpeta da la familia entera en UNA consulta;
    # la rama LISTA de voz.m lo prefiere (su slug lleva el nombre de la carpeta).
    # Lineas secas (titulo + fecha + estado), sin descripciones: no debe ganar a las
    # respuestas de verdad.
    for carpeta in sorted(por_carpeta):
        if carpeta == "(raiz)":
            continue
        filas = sorted(por_carpeta[carpeta])
        if len(filas) < 2:
            continue
        partes = []
        for _s, tit, fe, es in filas:
            cola = (" " + " ".join(x for x in (fe, es) if x)).strip()
            partes.append(f"{tit} ({cola})" if cola else tit)
        fechas = [fe for _s, _t, fe, _e in filas if fe]
        fmax = max(fechas) if fechas else ""
        texto = ((f"[{fmax}] " if fmax else "")
                 + f"Indice de la carpeta {carpeta}: {len(filas)} documentos. "
                 + " || ".join(partes))
        docs.append({"id": f"{carpeta}/_indice#0", "url": f"{BASE_DOCS}/{carpeta}/",
                     "t": f"Indice de la carpeta {carpeta} (documentos)",
                     "x": texto[:3500]})
        if fmax:
            docs[-1]["f"] = fmax

    # ── ADR-011 (19-dic-2026): indice de CAMBIOS (git log) en el MISMO corpus.json ──
    # ids "cambios/<repo>/<hash>#0" (otro indice, separado por filtro en voz.m).
    # Tope: ultimos 250 commits de cada repo para no engordar el corpus.
    import subprocess
    repos = [("lumen-protocol", raiz.parent), ("lumen-wasm", pathlib.Path.cwd())]
    for nombre, rdir in repos:
        try:
            out_g = subprocess.run(["git", "-C", str(rdir), "log", "-n", "250", "--date=short",
                                    "--format=@@%h|%ad|%an|%s", "--name-only"],
                                   capture_output=True, text=True, timeout=120).stdout
        except Exception:
            continue
        for blk in out_g.split("@@"):
            ls = [l for l in blk.splitlines() if l.strip()]
            if not ls:
                continue
            head = ls[0].split("|", 3)
            if len(head) < 4:
                continue
            h, fe, au, asu = head
            files = " ".join(x.split("/")[-1] for x in ls[1:6])
            txt = f"[{fe}] cambios {nombre} {h} — {asu[:180]} · toca: {files[:110]}"
            docs.append({"id": f"cambios/{nombre}/{h}#0", "url": f"../{nombre}/commit/{h}",
                         "t": f"cambio {nombre} {h}", "x": txt, "f": fe})

    # anclaje repo<->corpus: hash de los .md de los que salio el corpus (ADR-010 D6)
    import hashlib
    hm = hashlib.sha1()
    for f in sorted(raiz.rglob("*.md")):
        hm.update(f.relative_to(raiz).as_posix().encode())
        hm.update(str(f.stat().st_size).encode())
    meta = {"hash_docs": hm.hexdigest()[:16], "fecha_gen": __import__("datetime").date.today().isoformat()}

    destino = pathlib.Path(a.out)
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(json.dumps({"docs": docs, "meta": meta}, ensure_ascii=False),
                       encoding="utf-8")
    kb = destino.stat().st_size / 1024
    print(f"corpus: {len(docs)} trozos de {len({d['url'] for d in docs})} documentos -> {destino} ({kb:.0f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

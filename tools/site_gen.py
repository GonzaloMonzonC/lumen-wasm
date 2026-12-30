#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Genera el sitio de lumen-wasm a partir de los .md y copia la demo.

Sin framework y sin build: markdown -> HTML con una plantilla común. El resultado
es un directorio `site/` que se sirve tal cual en Cloudflare Pages.

    python tools/site_gen.py --src . --out site

Decisiones de diseño:

- **Una página por documento**, con su ancla y navegación lateral por bloques.
- **El índice es una portada de verdad**, no una lista de ficheros: qué es, qué
  pieza buscas y a dónde ir.
- **Sin JavaScript**: no hay buscador que dependa de red; el CSS resuelve el
  móvil con un `<details>` nativo.
- **Los enlaces internos .md se reescriben** a .html; si un enlace apunta a un
  fichero que no existe, se marca en la salida (no se deja roto en silencio).
"""
import argparse
import html
import pathlib
import posixpath
import re
import shutil
from urllib.parse import quote

import markdown

# (bloque, [(ruta_md_EN, título EN, título ES)]). La convención es X.md = EN y
# X_ES.md = ES (30-dic-2026): de cada ítem salen DOS páginas, una por idioma, y
# cada una enlaza a la otra. El sitio es bilingüe de verdad, no una mezcla.
BLOQUES = [
    ("Empezar", [
        ("docs/01-que-es.md", "What it is", "Qué es esto"),
        ("docs/02-en-el-navegador.md", "In the browser", "En el navegador"),
    ]),
    ("El motor", [
        ("docs/03-api.md", "The module API", "La API del módulo"),
        ("docs/04-construir.md", "Building it", "Construirlo"),
        ("docs/05-determinismo.md", "Determinism", "Determinismo"),
        ("docs/06-limites.md", "Limits", "Límites"),
    ]),
]

CSS = """
:root{--bg:#0a0a0f;--card:#111118;--line:#1a1a24;--tx:#f3f4f6;--tx2:#d1d5db;
--dim:#9ca3af;--faint:#6b7280;--cyan:#22d3ee;--purple:#a855f7}
*{box-sizing:border-box}
/* barras de desplazamiento: las del tema, no las nativas del sistema.
   Las nativas claras (con flechas) rompian el negro del resto de la pagina. */
html{scrollbar-color:#2b2b3b var(--bg);scrollbar-width:thin}
::-webkit-scrollbar{width:11px;height:11px}
::-webkit-scrollbar-track{background:transparent}
::-webkit-scrollbar-thumb{background:#262634;border:3px solid transparent;border-radius:99px;
 background-clip:content-box}
::-webkit-scrollbar-thumb:hover{background:#3a3a52;border:3px solid transparent;
 background-clip:content-box}
::-webkit-scrollbar-corner{background:transparent}
pre::-webkit-scrollbar,pre::-webkit-scrollbar-track{background:transparent}
pre::-webkit-scrollbar{height:9px}
pre::-webkit-scrollbar-thumb{background:#2a2a3a;border:2px solid transparent;
 background-clip:content-box}
pre::-webkit-scrollbar-thumb:hover{background:#3d3d55;border:2px solid transparent;
 background-clip:content-box}
body{margin:0;background:var(--bg);color:var(--tx2);min-height:100vh;
 font:16px/1.7 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;
 background-image:radial-gradient(ellipse 80% 50% at 50% -20%,rgba(34,211,238,.05),transparent 70%),
  linear-gradient(to right,rgba(26,26,36,.55) 1px,transparent 1px),
  linear-gradient(to bottom,rgba(26,26,36,.55) 1px,transparent 1px);
 background-size:100% 100%,64px 64px,64px 64px;background-attachment:fixed}
a{color:var(--cyan);text-decoration:none}a:hover{text-decoration:underline}
.mono{font-family:"JetBrains Mono",ui-monospace,SFMono-Regular,Consolas,monospace}
.wrap{display:grid;grid-template-columns:264px minmax(0,1fr);max-width:1260px;margin:0 auto;
 gap:2.4rem;padding:0 1.4rem}
header.top{grid-column:1/-1;display:flex;align-items:center;gap:.9rem;flex-wrap:wrap;
 padding:1.3rem 0 1rem;border-bottom:1px solid var(--line);position:relative}
header.top::before{content:"";position:absolute;left:0;right:0;top:0;height:3px;
 background:linear-gradient(90deg,var(--cyan),var(--purple))}
header.top .brand{font:600 1.02rem/1 Inter,sans-serif;letter-spacing:-.01em;color:var(--tx);text-decoration:none}
header.top .brand span{color:var(--cyan)}
header.top .sub{font:.72rem/1 "JetBrains Mono",monospace;letter-spacing:.16em;
 text-transform:uppercase;color:var(--faint)}
nav.side{position:sticky;top:1rem;align-self:start;max-height:calc(100vh - 2rem);
 overflow:auto;padding:1.1rem 0 3rem;font-size:.92rem}
/* .idx vale para el indice lateral Y para el desplegable de movil: antes solo
   se estilaba "nav.side a", asi que en pantallas pequenas los enlaces del
   <details> salian en linea, pegados unos a otros, sin separacion. */
.idx h4{margin:1.4rem 0 .45rem;font:.68rem/1 "JetBrains Mono",monospace;
 letter-spacing:.16em;text-transform:uppercase;color:var(--faint)}
.idx a{display:block;padding:.26rem 0;color:var(--tx2);border-left:2px solid transparent;
 padding-left:.7rem;margin-left:-.7rem;transition:color .2s,border-color .2s}
.idx a:hover{color:var(--tx);text-decoration:none;border-color:var(--line)}
.idx a.on{color:var(--cyan);border-color:var(--cyan);font-weight:500}
main{padding:1.7rem 0 6rem;min-width:0}
main h1{font:600 2rem/1.2 Inter,sans-serif;letter-spacing:-.02em;color:var(--tx);margin:.1rem 0 1.5rem}
main h2{font:600 1.28rem/1.3 Inter,sans-serif;letter-spacing:-.01em;color:var(--tx);
 margin:2.6rem 0 .8rem;padding-top:.9rem;border-top:1px solid var(--line)}
main h3{font:600 1.02rem/1.4 Inter,sans-serif;color:var(--tx);margin:1.8rem 0 .5rem}
main p,main li{max-width:76ch;color:var(--tx2)}
main strong{color:var(--tx)}
main ul,main ol{padding-left:1.2rem}
main li::marker{color:var(--faint)}
code{font-family:"JetBrains Mono",monospace;background:#0e0e14;border:1px solid var(--line);
 border-radius:5px;padding:.1em .38em;font-size:.86em;color:var(--cyan)}
pre{background:#08080c;border:1px solid var(--line);border-radius:12px;padding:1rem 1.15rem;
 overflow:auto;font-size:.845rem;line-height:1.65;position:relative}
pre code{background:none;border:0;padding:0;color:var(--tx2);font-size:inherit}
blockquote{margin:1.3rem 0;padding:.7rem 1.1rem;border-left:2px solid var(--cyan);
 background:rgba(34,211,238,.045);border-radius:0 10px 10px 0;color:var(--dim)}
blockquote p{margin:.35rem 0;max-width:76ch}
blockquote strong{color:var(--tx)}
.tabla{overflow:auto;margin:1.2rem 0;border:1px solid var(--line);border-radius:12px}
table{border-collapse:collapse;font-size:.9rem;width:100%}
th,td{padding:.55rem .8rem;text-align:left;vertical-align:top;border-bottom:1px solid var(--line)}
th{background:#0e0e15;color:var(--tx);font:600 .78rem/1.4 "JetBrains Mono",monospace;
 letter-spacing:.06em;text-transform:uppercase}
tr:last-child td{border-bottom:0}
tbody tr:hover{background:rgba(34,211,238,.03)}
footer.nav{grid-column:1/-1;display:flex;justify-content:space-between;gap:1rem;
 border-top:1px solid var(--line);padding:1.5rem 0 3rem;font-size:.92rem}
.hero{padding:3.2rem 0 2rem;max-width:72ch}
.hero .kicker{font:.72rem/1 "JetBrains Mono",monospace;letter-spacing:.18em;text-transform:uppercase;
 color:var(--cyan);margin-bottom:1.1rem}
.hero h1{font:600 2.7rem/1.12 Inter,sans-serif;letter-spacing:-.03em;margin:0 0 1.1rem;color:var(--tx)}
.hero p{font-size:1.06rem;color:var(--dim);max-width:66ch}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:.85rem;margin:2.2rem 0}
.card{display:block;border:1px solid var(--line);background:rgba(17,17,24,.8);border-radius:14px;
 padding:1rem 1.1rem;transition:transform .25s cubic-bezier(.4,0,.2,1),border-color .25s}
.card:hover{transform:translateY(-4px);border-color:rgba(34,211,238,.35);text-decoration:none}
.card b{display:block;font:600 .98rem/1.35 Inter,sans-serif;color:var(--tx);margin-bottom:.3rem}
.card span{color:var(--faint);font-size:.85rem;line-height:1.5}
details.mob{display:none}
footer.site{grid-column:1/-1;display:flex;flex-wrap:wrap;justify-content:space-between;
 align-items:baseline;gap:.5rem 1.6rem;border-top:1px solid var(--line);margin-top:2rem;
 padding:1.3rem 0 2.6rem;font-size:.86rem;color:var(--faint)}
footer.site .quien{max-width:34ch}
footer.site a{color:var(--dim)}
footer.site a:hover{color:var(--cyan);text-decoration:none}
footer.site .acciones{display:flex;flex-wrap:wrap;gap:.4rem 1.2rem}
footer.site .acciones a{white-space:nowrap}
@media(max-width:880px){
 .wrap{grid-template-columns:1fr;gap:0}
 nav.side{position:static;max-height:none;display:none;border-bottom:1px solid var(--line)}
 nav.side.open{display:block}
 details.mob{display:block;margin:.9rem 0;color:var(--dim);font-size:.95rem}
 details.mob summary{cursor:pointer;padding:.55rem 0;color:var(--tx2)}
 /* el indice desplegable: misma separacion por entrada que en escritorio,
    pero con mas area de toque */
 details.mob .idx{padding-bottom:.9rem;border-bottom:1px solid var(--line);margin-bottom:1.1rem}
 details.mob .idx h4:first-child{margin-top:.7rem}
 details.mob .idx a{padding:.45rem 0}
 .hero h1{font-size:2rem}
 main h1{font-size:1.6rem}
 footer.site{font-size:.82rem}
}
"""

BASE = "https://lumen-wasm.cadences.app"
CONTACTO = "gonzalo@cadenceslab.com"
REPO = "https://github.com/GonzaloMonzonC/lumen-wasm"

PLANTILLA = """<!doctype html><html lang="{lang_pg}" data-par="{par}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{titulo} · LUMEN</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#0a0a0f">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%230a0a0f'/><path d='M11.5 7.5v17h10' fill='none' stroke='%2322d3ee' stroke-width='3.4' stroke-linecap='round'/></svg>">
<meta property="og:type" content="article">
<meta property="og:site_name" content="LUMEN">
<meta property="og:locale" content="{og_locale}">
<meta property="og:title" content="{titulo} · LUMEN">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta name="twitter:card" content="{tarjeta}">
<meta name="twitter:title" content="{titulo} · LUMEN">
<meta name="twitter:description" content="{desc}">
{og_image}
<style>{css}</style></head><body><div class="wrap" id="top">
<header class="top"><a class="brand" href="/">LUMEN <span>WASM</span></a>
<div class="sub">{sub}</div>
<span class="lang" style="margin-left:auto;display:inline-flex;gap:2px;border:1px solid var(--line,#1e1e2a);border-radius:8px;padding:3px"><button id="len" style="background:transparent;border:none;color:var(--faint,#6b7280);font:600 11.5px monospace;padding:5px 9px;cursor:pointer;border-radius:6px">EN</button><button id="les" class="on" style="background:var(--cyan,#22d3ee);border:none;color:#06121a;font:600 11.5px monospace;padding:5px 9px;cursor:pointer;border-radius:6px">ES</button></span></header>
<details class="mob"><summary data-en="Index" data-es="Índice">Índice</summary><div class="idx">{nav}</div></details>
<nav class="side"><div class="idx">{nav}</div></nav>
<main>{cuerpo}</main>
{pie}
{pie_sitio}
</div><script src="/i18n.js"></script></body></html>"""


def pie_sitio(url: str, titulo: str) -> str:
    """Pie común: procedencia, contacto y acciones de compartir."""
    texto = quote("%s · LUMEN WASM" % titulo)
    enlace = quote(url, safe="")
    return ('<footer class="site">'
            '<div class="quien">LUMEN es un proyecto de Cadences Lab. '
            '¿Dudas, ideas o algo que no cuadra? '
            '<a href="mailto:%s">%s</a></div>'
            '<div class="acciones">'
            '<a href="https://x.com/intent/post?text=%s&amp;url=%s" '
            'target="_blank" rel="noopener">Compartir en X</a>'
            '<a href="%s" target="_blank" rel="noopener">Código en GitHub</a>'
            '<a href="#top">Volver arriba</a>'
            '</div></footer>') % (CONTACTO, CONTACTO, texto, enlace, REPO)


def genera_og(out: pathlib.Path) -> bool:
    """Tarjeta 1200x630 para cuando alguien comparte un enlace.

    Opcional a propósito: si no hay Pillow, el sitio se genera igual y sin
    og:image. El binario no arrastra la dependencia sólo por una imagen.
    """
    try:
        from PIL import Image, ImageDraw, ImageFont
    except Exception:
        return False

    def fuente(px):
        for ruta in ("C:/Windows/Fonts/arialbd.ttf",
                     "C:/Windows/Fonts/seguisb.ttf",
                     "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
                     "/System/Library/Fonts/Supplemental/Arial Bold.ttf"):
            try:
                return ImageFont.truetype(ruta, px)
            except Exception:
                continue
        return ImageFont.load_default()

    W, H = 1200, 630
    im = Image.new("RGB", (W, H), "#0a0a0f")
    d = ImageDraw.Draw(im)
    for x in range(0, W, 64):
        d.line([(x, 0), (x, H)], fill="#111119")
    for y in range(0, H, 64):
        d.line([(0, y), (W, y)], fill="#111119")
    for i in range(W):                                   # barra cian -> morado
        t = i / (W - 1)
        d.line([(i, 0), (i, 6)],
               fill=(int(34 + 134 * t), int(211 - 126 * t), int(238 + 9 * t)))
    d.text((80, 120), "LUMEN", font=fuente(104), fill="#f3f4f6")
    d.text((80, 250), "· en el navegador", font=fuente(64), fill="#22d3ee")
    d.text((80, 370), "El intérprete M del nodo, compilado a WebAssembly.",
           font=fuente(36), fill="#9ca3af")
    d.text((80, 420), "1,4 MB, sin servidor, mismo resultado que el motor nativo.",
           font=fuente(36), fill="#9ca3af")
    d.text((80, 526), "lumen-wasm.cadences.app  ·  Cadences Lab",
           font=fuente(34), fill="#7b8494")
    im.save(out / "og.png", optimize=True)
    return True


bloque_en = {"Empezar": "Getting started", "El motor": "The engine"}


def nav_html(slugs, actual=None, lang="en"):
    """Navegacion lateral. 30-dic-2026: solo los enlaces del idioma activo."""
    out = []
    en = (lang == "en")
    # 19-dic-2026: las demos van arriba (voz = protagonista; laboratorio y banco detras)
    out.append("<h4>%s</h4>" % ("Demos" if en else "Demos"))
    out.append('<a href="/demo/voz/">%s</a>' % ("Voice demo" if en else "Demo de voz"))
    out.append('<a href="/demo/bench/">%s</a>' % ("Bench with metrics" if en else "Banco con metricas"))
    out.append('<a href="/demo/regla/">%s</a>' % ("Lab (M, digest)" if en else "Laboratorio (M, digest)"))
    out.append('<a href="/demo/ejemplos/">%s</a>' % ("Examples (routines)" if en else "Ejemplos (rutinas)"))
    out.append('<a href="/demo/">%s</a>' % ("MVM console" if en else "Consola MVM"))
    for bloque, items in BLOQUES:
        etq = bloque_en.get(bloque, bloque) if en else bloque
        for ruta, t_en, t_es in items:
            r = ruta if en else ruta.replace(".md", "_ES.md")
            if r not in slugs:
                continue
            slug = slugs[r]
            cls = ' class="on"' if slug == actual else ""
            out.append('<a href="/%s.html"%s>%s</a>' % (slug, cls, html.escape(t_en if en else t_es)))
    return "\n".join(out)


def slug_de(ruta: str) -> str:
    s = ruta.removesuffix(".md").replace("docs/", "")
    s = s.replace("/README", "").replace("README", "index")
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=".")
    ap.add_argument("--out", default="site")
    a = ap.parse_args()
    src, out = pathlib.Path(a.src), pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    # 30-dic-2026: el generador borra los .html de la raiz que el hizo antes, para
    # que no queden paginas huerfanas (p. ej. al renombrar un slug). Solo .html
    # sueltos en site/; las carpetas (demo/) se resuelven aparte.
    for _viejo in out.glob("*.html"):
        if _viejo.name != "index.html" or _viejo.is_file():
            _viejo.unlink()

    # la demo es estática y NO se genera: consola + pkg wasm se copian tal cual
    demo_src = src / "demo"
    if demo_src.is_dir():
        demo_dst = out / "demo"
        if demo_dst.exists():
            shutil.rmtree(demo_dst)
        # 'lab' es el banco de experimentos (ASR wasm ~48 MB: wasm+data) — no va al sitio
        shutil.copytree(demo_src, demo_dst, ignore=shutil.ignore_patterns("lab"))
        print("demo copiada: %s" % demo_dst)

    # 30-dic-2026: de cada item salen dos rutas (X.md EN y X_ES.md ES)
    pares = []          # [(ruta_en, ruta_es)]
    for _, items in BLOQUES:
        for ruta, _en, _es in items:
            re_es = ruta.replace(".md", "_ES.md")
            if (src / ruta).exists():
                pares.append((ruta, re_es))
    slugs = {}
    titulos = {}
    for bloque, items in BLOQUES:
        for ruta, t_en, t_es in items:
            r_es = ruta.replace(".md", "_ES.md")
            if (src / ruta).exists():
                slugs[ruta] = slug_de(ruta)
            if (src / r_es).exists():
                slugs[r_es] = slug_de(r_es)
            titulos[ruta] = t_en
            titulos[r_es] = t_es
    descs = {}

    hay_og = genera_og(out)
    og_image = ("" if not hay_og else
                '<meta property="og:image" content="%s/og.png">\n'
                '<meta property="og:image:width" content="1200">\n'
                '<meta property="og:image:height" content="630">\n'
                '<meta name="twitter:image" content="%s/og.png">' % (BASE, BASE))
    tarjeta = "summary_large_image" if hay_og else "summary"

    orden = []
    for r_en, r_es in pares:
        if r_en in slugs:
            orden.append(r_en)
        if r_es in slugs:
            orden.append(r_es)
    todas = [(r, titulos[r]) for r in orden]
    faltan = []

    for i, ruta in enumerate(orden):
        md_txt = (src / ruta).read_text(encoding="utf-8", errors="replace")
        # 30-dic-2026: idioma de ESTA pagina y su pareja
        es_es = ruta.endswith("_ES.md")
        lang_pg = "es" if es_es else "en"
        _r_en, _r_es = ("", "")
        for a_, b_ in pares:
            if ruta == a_:
                _r_en, _r_es = a_, b_
            elif ruta == b_:
                _r_en, _r_es = a_, b_
        pareja_md = _r_es if not es_es else _r_en
        pareja_slug = slugs.get(pareja_md, "") if pareja_md else ""
        # enlaces .md -> .html resolviendo la ruta RELATIVA al documento
        def _resolver(m):
            enlace, ancla = m.group(1), m.group(2) or ""
            base = posixpath.dirname(ruta)
            destino = posixpath.normpath(posixpath.join(base, enlace))
            # 30-dic: un doc ES enlaza a la version ES del destino
            if es_es and destino.endswith(".md") and destino.replace(".md", "_ES.md") in slugs:
                destino = destino.replace(".md", "_ES.md")
            if destino in slugs:
                return "](/%s.html%s)" % (slugs[destino], ancla)
            faltan.append((ruta, enlace))
            return m.group(0)

        md_txt = re.sub(r"\]\(([^)#]+\.md)(#[^)]*)?\)", _resolver, md_txt)

        cuerpo = markdown.markdown(
            md_txt, extensions=["tables", "fenced_code", "toc", "sane_lists"],
            output_format="html5")
        # las tablas, envueltas para que hagan scroll en móvil
        cuerpo = cuerpo.replace("<table>", '<div class="tabla"><table>').replace("</table>", "</table></div>")
        # quitar el H1 del markdown: ya lo pone la plantilla
        cuerpo = re.sub(r"<h1[^>]*>.*?</h1>", "", cuerpo, count=1, flags=re.S)

        titulo = titulos.get(ruta, ruta)
        # descripción: primera frase de prosa del documento
        # Descripcion: primer parrafo de PROSA de verdad (sin citas, tablas,
        # codigo, titulos ni fechas). Si no hay, la tarjeta va sin descripcion:
        # mejor vacia que con un recorte del encabezado.
        NL = chr(10)
        limpio = re.sub(r'<!--.*?-->', ' ', md_txt, flags=re.S)
        limpio = re.sub(r'```.*?```', ' ', limpio, flags=re.S)
        limpio = re.sub(r'^\s*(#{1,6}|>|\||\*\s|-\s|\d+\.\s).*$', ' ', limpio, flags=re.M)
        limpio = limpio.replace('---', ' ')
        frase = ''
        for parrafo in re.split(NL + r'\s*' + NL, limpio):
            t = re.sub(r'\s+', ' ', re.sub(r'[`*|#[\]\]]', ' ', parrafo)).strip()
            if len(t) < 60 or re.search(r'\b(19|20)\d{2}\b', t):
                continue
            corte = t.find('. ')
            if 40 < corte < 200:
                frase = t[:corte + 1]
            elif len(t) > 150:
                frase = t[:150].rsplit(' ', 1)[0] + '…'
            else:
                frase = t
            break
        descs[ruta] = frase

        # 30-dic-2026: prev/next DENTRO del mismo idioma (el pie no mezcla)
        mismo = [r for r in orden if r.endswith("_ES.md") == es_es]
        j = mismo.index(ruta) if ruta in mismo else 0
        prev_r = mismo[j - 1] if j else None
        next_r = mismo[j + 1] if j + 1 < len(mismo) else None
        pie = ['<footer class="nav">']
        pie.append('<a href="/%s.html">← %s</a>' % (slugs[prev_r], html.escape(titulos[prev_r])) if prev_r else "<span></span>")
        pie.append('<a href="/%s.html">%s →</a>' % (slugs[next_r], html.escape(titulos[next_r])) if next_r else "<span></span>")
        pie.append("</footer>")

        # canonical sin .html: Pages redirige .html -> ruta limpia (308), y la
        # URL canonica debe ser la final, no la que redirige.
        url = "%s/%s" % (BASE, slugs[ruta])
        _og_loc = "es_ES" if es_es else "en_US"
        _par_html = ""
        if pareja_slug:
            _par_html = ('<a class="idioma" href="/%s.html">%s</a>'
                         % (pareja_slug, "ES" if not es_es else "EN"))
        (out / (slugs[ruta] + ".html")).write_text(PLANTILLA.format(
            titulo=html.escape(titulo), desc=html.escape(descs[ruta]), css=CSS,
            sub=html.escape(titulo), nav=nav_html(slugs, slugs[ruta], lang_pg),
            lang_pg=lang_pg, par=("" if not pareja_slug else "/%s.html" % pareja_slug), og_locale=_og_loc,
            cuerpo="<h1>%s</h1>%s" % (html.escape(titulo), cuerpo),
            url=url, pie_sitio=pie_sitio(url, titulo), og_image=og_image, tarjeta=tarjeta,
            pie="\n".join(pie)), encoding="utf-8", newline="\n")

    # portada
    tarjetas = []
    for bloque, items in BLOQUES:
        for ruta, corto, corto_es in items:
            if ruta in slugs:
                tarjetas.append('<a class="card" href="/%s.html"><b>%s</b><span>%s</span></a>'
                                % (slugs[ruta], html.escape(corto), html.escape(descs[ruta][:110] + "…")))
    # La portada ES la demo. Un solo lugar canónico (demo/regla/index.html):
    # se copia reescribiendo sus rutas relativas y se le pone la franja de nav.
    # 19-dic-2026: la portada nueva (reorientada: voz protagonista) vive en
    # demo/portada/; si no existe, se cae a la consola de siempre (demo/regla).
    demo_home = src / "demo" / "portada" / "index.html"
    if not demo_home.exists():
        demo_home = src / "demo" / "regla" / "index.html"
    if demo_home.exists():
        h = demo_home.read_text(encoding="utf-8")
        h = h.replace('"../pkg/', '"./demo/pkg/').replace('"../casos-digest.json"', '"./demo/casos-digest.json"')
        enlaces = " · ".join(
            '<a href="/%s.html" style="color:#9ca3af;text-decoration:none">%s</a>'
            % (slugs[r], html.escape(corto)) for r, corto in todas)
        franja = ('<div style="max-width:1280px;margin:0 auto 14px;display:flex;gap:12px;'
                  'align-items:center;flex-wrap:wrap;font-size:12.5px">'
                  '<span class="brand" style="font-weight:600;color:#f3f4f6">LUMEN '
                  '<span style="color:#22d3ee">WASM</span></span>'
                  '<span style="color:#4b5563">·</span>' + enlaces +
                  ' · <a href="https://lumen-protocol.cadences.app/architecture/m-light-wasm-js" '
                  'style="color:#9ca3af;text-decoration:none">doc del motor (M-Light)</a>'
                  ' · <a href="https://github.com/GonzaloMonzonC/lumen-wasm" '
                  'style="color:#9ca3af;text-decoration:none">MIT</a></div>')
        # 19-dic-2026: la portada nueva (demo/portada) YA trae su cabecera y su nav:
        # no se le injerta la franja (salia LUMEN WASM y los enlaces dos veces).
        if (src / "demo" / "portada" / "index.html").exists():
            pass
        else:
            h = h.replace("<h1>", franja + "<h1>", 1)
        (out / "index.html").write_text(h, encoding="utf-8", newline="\n")

    # robots y sitemap: baratos, y hacen que el sitio se pueda descubrir
    # OJO 29-dic-2026: las URLs del sitemap van SIN .html A PROPOSITO. Cloudflare
    # Pages responde 308 (redirect) a /x.html -> /x, asi que la URL canonica es
    # la sin extension. Poner .html en el sitemap apunta a la forma que redirige.
    rutas = [""] + [slugs[r] for r in orden] + (["demo/index"] if (src / "demo").is_dir() else [])
    (out / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join('  <url><loc>%s/%s</loc></url>\n' % (BASE, r) for r in rutas)
        + "</urlset>\n", encoding="utf-8", newline="\n")
    (out / "robots.txt").write_text(
        "User-agent: *\nAllow: /\nSitemap: %s/sitemap.xml\n" % BASE, encoding="utf-8", newline="\n")
    # 29-dic-2026: i18n.js (boton EN/ES) - vive en tools/ y se copia a site/
    _i = pathlib.Path(__file__).resolve().parent / "i18n.js"
    if _i.exists():
        (out / "i18n.js").write_text(_i.read_text(encoding="utf-8"), encoding="utf-8", newline="\n")

    print("sitio: %d documentos + portada -> %s" % (len(orden), out))
    if faltan:
        print("enlaces a .md que no existen (revisar):")
        for origen, objetivo in faltan[:10]:
            print("  %s -> %s" % (origen, objetivo))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

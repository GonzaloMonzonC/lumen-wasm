# Sonda: fechas y estado en los docs de lumen-protocol/docs (cabecera y texto).
import pathlib, re, collections
raiz = pathlib.Path(r"C:/Users/gonzalo/Documents/GitHub/lumen-protocol/docs")
MES = {"ene":1,"feb":2,"mar":3,"abr":4,"may":5,"jun":6,"jul":7,"ago":8,"sep":9,"set":9,"oct":10,"nov":11,"dic":12}
def fecha_iso(txt: str):
    """Mejor fecha (la más reciente) citada en el texto de cabecera."""
    cand = []
    for m in re.finditer(r"\b(20\d\d)-(\d\d)-(\d\d)\b", txt):
        cand.append((int(m.group(1)), int(m.group(2)), int(m.group(3))))
    for m in re.finditer(r"\b(\d{1,2})[-/ ](\w{3})[-/ ](20\d\d)\b", txt, re.I):
        mes = MES.get(m.group(2).lower()[:3])
        if mes: cand.append((int(m.group(3)), mes, int(m.group(1))))
    if not cand: return None
    cand.sort()
    y, mo, d = cand[-1]
    return f"{y:04d}-{mo:02d}-{d:02d}"

def estado_de(cab: str):
    m = re.search(r"\*\*Estado\*?\*?:?\s*\*?\*?\s*([^\n·|]+)", cab, re.I)
    if not m: m = re.search(r"\*\*Status\*\*:?\s*([^\n·|]+)", cab, re.I)
    if m: return re.sub(r"[*_`]", "", m.group(1)).strip()[:60]
    return ""

tot = collections.Counter(); sin_fecha = []; estados = collections.Counter(); ej = []
for f in sorted(raiz.rglob("*.md")):
    rel = f.relative_to(raiz).as_posix()
    t = f.read_text(encoding="utf-8", errors="replace")
    cab = t[:1200]
    fe = fecha_iso(cab)
    es = estado_de(cab)
    if fe: tot["con_fecha_cab"] += 1
    else: sin_fecha.append(rel)
    if es: estados[es.lower()[:28]] += 1
    if len(ej) < 8 and (fe or es): ej.append((rel, fe, es))
print("docs:", sum(1 for _ in raiz.rglob("*.md")))
print("con fecha en cabecera:", tot["con_fecha_cab"], "| sin fecha:", len(sin_fecha))
print("sin fecha (muestra):", sin_fecha[:14])
print("estados top:")
for k, v in estados.most_common(18): print(f"  {v:3d}  {k}")
print("ejemplos:")
for e in ej: print("  ", e)

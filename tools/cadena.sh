#!/usr/bin/env bash
# cadena.sh — de corpus a sitio, con los bancos como freno (ADR-010 D6, 19-dic-2026).
#   bash tools/cadena.sh            -> corpus + bancos + site (sin commit ni deploy)
#   bash tools/cadena.sh deploy     -> ademas commit + push + wrangler pages deploy
# Si un banco falla, para (set -e): no se publica nada.
set -euo pipefail
cd "$(dirname "$0")/.."
echo "== corpus (docs + cambios)"
python3 tools/corpus_rag.py
echo "== rutinas de perfil"
python3 tools/gen_rutinas.py >/dev/null
echo "== bancos deterministas"
for t in _t_recupera _t_corpus_meta _t_conflictos _t_perfiles _t_rutinas _t_historial; do
  node "corpus/$t.mjs" | grep -E "RESUMEN" | sed "s/^/  $t: /"
done
echo "== banco con metricas (escribe demo/bench/resultados.json)"
node corpus/_t_bench.mjs | grep -E "recall|MRR|abstencion|RESUMEN"
echo "== sitio"
python3 tools/site_gen.py
if [ "${1:-}" = "deploy" ]; then
  echo "== deploy"
  git add -A
  git commit -q -m "cadena: corpus + bancos verdes + sitio"
  git push origin main
  wrangler pages deploy site --project-name lumen-wasm | tail -1
fi
echo "== OK"

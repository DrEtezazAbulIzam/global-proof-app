#!/usr/bin/env bash
# Start the whole stack locally for the end-to-end tests: the web app (fresh build), the API with its worker,
# a stand-in for the language model, the dashboard, and Nginx in front, as on the server.
#   app  http://127.0.0.1:18080/app/   API http://127.0.0.1:18080/api/   dashboard http://127.0.0.1:18082/
# Needs: nginx, Python with the API's requirements, Node. Paths can be changed with these variables:
#   GP_API (API repo), GP_DASH (dashboard repo), GP_MODELS (folder with gector-roberta-base-5k), GP_WORK (scratch)
# Usage: bash e2e/up.sh [--rebuild]   ·   bash e2e/up.sh --stop
set -euo pipefail
APP=$(cd "$(dirname "$0")/.." && pwd)
API=${GP_API:-$APP/../global-proof-api}
DASH=${GP_DASH:-$APP/../global-proof-dashboard}
MODELS=${GP_MODELS:-$APP/../global-proof-lab/engines/models}
WORK=${GP_WORK:-/tmp/gp-stack}
DB=$WORK/e2e.db
PY=${PYTHON:-python3}
ENVV=(DATABASE_URL=sqlite:///$DB SECRET_KEY=e2e-secret-key-that-is-long-enough-123456 PUBLIC_URL=http://127.0.0.1:18080
      ADMIN_EMAIL=owner@example.com "ADMIN_PASSWORD=owner pass 123" LLM_URL=http://127.0.0.1:8099/v1
      LIBRARY_DIR=$WORK/library RELEASES_DIR=$WORK/releases CHECKER_URL=http://127.0.0.1:8090)

stop() {
  [ -f "$WORK/ng.pid" ] && kill "$(cat "$WORK/ng.pid")" 2>/dev/null || true
  pkill -f "uvicorn app.main:app --host 127.0.0.1 --port 8000" 2>/dev/null || true
  pkill -f "gp-e2e-worker" 2>/dev/null || true
  pkill -f "e2e/fakellm.py" 2>/dev/null || true
  pkill -f "gp-e2e-checkworker" 2>/dev/null || true
  pkill -f "gp-e2e-checker" 2>/dev/null || true
}
if [ "${1:-}" = "--stop" ]; then stop; echo stopped; exit 0; fi
stop
mkdir -p "$WORK/site/models/v1" "$WORK/library" "$WORK/releases"

if [ "${1:-}" = "--rebuild" ] || [ ! -f "$WORK/site/app/index.html" ]; then
  (cd "$APP/packages/i18n" && npm run build >/dev/null)
  (cd "$APP/packages/core" && npm run build >/dev/null)
  (cd "$APP/apps/web" && node scripts/copy-assets.mjs >/dev/null && npx vite build --base /app/ --outDir "$WORK/site/app" --emptyOutDir >/dev/null)
  (cd "$DASH" && npx vite build >/dev/null)
  # the server's checker (levels 1-2 when online), as in global-proof-api/checker
  (cd "$APP/apps/checker" && node build.mjs >/dev/null)
  rm -rf "$WORK/checker" && cp -r "$APP/apps/checker/out" "$WORK/checker"
  (cd "$WORK/checker" && npm install --omit=dev --ignore-scripts --no-audit --no-fund >/dev/null)
fi
M=$MODELS/gector-roberta-base-5k
if [ ! -e "$WORK/site/models/v1/gector-roberta-base-5k" ] && [ -d "$M" ]; then
  mkdir -p "$WORK/site/models/v1/gector-roberta-base-5k"
  for f in "$M"/*; do case $f in *model.onnx) ;; *) ln -sf "$f" "$WORK/site/models/v1/gector-roberta-base-5k/";; esac; done
  ln -sf "$MODELS/../data/verb-form-vocab.txt" "$WORK/site/models/v1/gector-roberta-base-5k/" 2>/dev/null || true
fi

cat > "$WORK/nginx.conf" <<EOF
pid $WORK/ng.pid; error_log $WORK/ng.err; events {}
http { include /etc/nginx/mime.types; access_log off; client_body_temp_path $WORK/ngtmp;
  server { listen 127.0.0.1:18080; client_max_body_size 50m;
    location /api/ { proxy_pass http://127.0.0.1:8000/; proxy_set_header Host \$host; }
    location /verify/ { proxy_pass http://127.0.0.1:8000; proxy_set_header Host \$host; }
    location /models/ { root $WORK/site; add_header Access-Control-Allow-Origin "*"; }
    location ~* ^/app/.+\.mjs\$ { root $WORK/site; types { } default_type text/javascript;
      add_header Cross-Origin-Opener-Policy "same-origin"; add_header Cross-Origin-Embedder-Policy "require-corp"; }
    location /app/ { root $WORK/site; try_files \$uri \$uri/ /app/index.html;
      add_header Cross-Origin-Opener-Policy "same-origin"; add_header Cross-Origin-Embedder-Policy "require-corp"; } }
  server { listen 127.0.0.1:18082; root $DASH/dist;
    location /api/ { proxy_pass http://127.0.0.1:8000/; }
    location / { try_files \$uri \$uri/ /index.html; } } }
EOF
mkdir -p "$WORK/ngtmp"
nginx -c "$WORK/nginx.conf" </dev/null >/dev/null 2>&1
setsid nohup $PY "$APP/e2e/fakellm.py" </dev/null >"$WORK/fakellm.log" 2>&1 &
(cd "$API" && env "${ENVV[@]}" setsid nohup $PY -m uvicorn app.main:app --host 127.0.0.1 --port 8000 >"$WORK/api.log" 2>&1 &)
(cd "$API" && env "${ENVV[@]}" setsid nohup $PY -c "import sys; sys.argv[0]='gp-e2e-worker'; from app.style import run_worker; run_worker()" >"$WORK/worker.log" 2>&1 &)
# the checker reads the model from the same folder the site serves (verb-form-vocab.txt linked in above)
(cd "$WORK/checker" && MODEL_DIR="$WORK/site/models/v1/gector-roberta-base-5k" DICT_DIR="$WORK/checker/dict" PORT=8090 \
  setsid nohup node server.mjs gp-e2e-checker </dev/null >"$WORK/checker.log" 2>&1 &)
(cd "$API" && env "${ENVV[@]}" setsid nohup $PY -c "import sys; sys.argv[0]='gp-e2e-checkworker'; from app.checks import run_worker; run_worker()" >"$WORK/checkworker.log" 2>&1 &)
for i in $(seq 1 60); do curl -sf http://127.0.0.1:8090/health | grep -q '"model":true' && break; sleep 1; done
for i in $(seq 1 30); do curl -sf http://127.0.0.1:18080/api/health >/dev/null && break; sleep 1; done
curl -sf http://127.0.0.1:18080/api/health && echo && echo "stack up (logs in $WORK)"

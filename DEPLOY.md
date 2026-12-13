# Tadqeeq App — deployment (for the server admin)

This repo runs as **its own Docker container**, served by Nginx inside it:
- `/`, `/en/`, `/tr/` — the public site (Arabic, English, Turkish) with privacy, terms, sitemap and robots
- `/app/` — the web app (PWA, installable on Android/iPhone from the browser)
- `/models/v1/` — model files (downloaded once by each device, then used offline)
It contains everything it needs, including the model bundle
(`models/tadqeeq-models-v1.tar.gz`).

## First time
```bash
git clone https://github.com/DrEtezazAbulIzam/tadqeeq-app.git /opt/tadqeeq-app
cd /opt/tadqeeq-app
docker compose up -d --build
```
The container listens on `127.0.0.1:8081` (server only, not public).
The public domain `tadqeeq.elcdt.com` is connected to it by the server's Nginx:
see `DEPLOY.md` in the **tadqeeq-server** repo (step 1 and 2, done once).

Check:
```bash
curl http://127.0.0.1:8081/healthz          # -> ok
curl -I http://127.0.0.1:8081/app/           # -> 200, with Cross-Origin-Opener-Policy / Embedder-Policy headers
curl -I http://127.0.0.1:8081/models/v1/gector-roberta-base-5k/model.int8.onnx   # -> 200, ~129 MB
```

## Updating (every new version)
```bash
cd /opt/tadqeeq-app && git pull && docker compose up -d --build
```

## Notes
- The build checks the model files against `SHA256SUMS`; a damaged file stops the build.
- The GECToR weights in the model bundle are for **non-commercial use only** (see NOTICE.txt in the bundle).

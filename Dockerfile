# Web container: landing page, web app (PWA) and model files, served by Nginx.
#   docker compose up -d --build      ->  http://SERVER:8081

# ---- 1. build the TypeScript packages and the web apps
FROM node:22-slim AS build
WORKDIR /src
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps
# --ignore-scripts: native add-ons pulled in by libraries (sharp, onnxruntime-node)
# are not needed to build the web app
RUN npm ci --ignore-scripts --no-audit --no-fund
RUN npm run build

# ---- 2. unpack the model bundle and check it is intact
FROM alpine:3.20 AS models
WORKDIR /m
COPY models/tadqeeq-models-v1.tar.gz .
RUN tar -xzf tadqeeq-models-v1.tar.gz \
 && cd tadqeeq-models-v1 && sha256sum -c SHA256SUMS

# ---- 3. serve
FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
# landing page at /, web app (PWA) at /app/
COPY --from=build /src/apps/landing/public /usr/share/nginx/html
COPY --from=build /src/apps/web/dist /usr/share/nginx/html/app
COPY --from=models /m/tadqeeq-models-v1/ /usr/share/nginx/html/models/v1/
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/healthz || exit 1

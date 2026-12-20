FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:alpine
# Pull in Alpine package fixes published since the upstream image was
# last rebuilt (the Trivy gate fails on known-fixed CVEs otherwise).
USER root
RUN apk -U upgrade --no-cache
USER 101
# This image is also the /api router: nginx proxies /api/* to the API
# service with the prefix stripped, so the deployment's load balancer
# needs a single backend and no rewrite support. API_UPSTREAM is set per
# environment; the default matches the docker-compose service name.
# SITE_ENVIRONMENT/ROBOTS_TAG default to the fail-safe posture: the site
# presents itself as a test site and refuses indexing unless a
# deployment explicitly says production.
ENV API_UPSTREAM=api:8080 \
    ROBOTS_TAG="noindex, nofollow" \
    SITE_ENVIRONMENT=development
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080

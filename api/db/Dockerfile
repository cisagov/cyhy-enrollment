# Dual-purpose image:
# - docker compose: Postgres with the migrations applied on first boot
#   (the stock initdb mechanism).
# - Kubernetes: a migrations runner -- the Job overrides the command
#   with `apply-migrations`, targeting the database in DATABASE_URL.
FROM postgres:17-alpine
# Pull in Alpine package fixes published since the upstream image was
# last rebuilt (the Trivy gate fails on known-fixed CVEs otherwise).
RUN apk -U upgrade --no-cache
COPY migrations/ /docker-entrypoint-initdb.d/
COPY --chmod=755 apply-migrations /usr/local/bin/apply-migrations

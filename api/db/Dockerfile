# Dual-purpose image:
# - docker compose: Postgres with the migrations applied on first boot
#   (the stock initdb mechanism).
# - Kubernetes: a migrations runner -- the Job overrides the command
#   with `apply-migrations`, targeting the database in DATABASE_URL.
FROM postgres:17-alpine
# Pull in Alpine package fixes published since the upstream image was
# last rebuilt (the Trivy gate fails on known-fixed CVEs otherwise).
# Upstream's gosu (a Go binary used only for the root->postgres
# step-down) ships a stale Go stdlib that trips the gate indefinitely;
# su-exec is the argument-compatible C replacement from the Alpine
# repos. The deletion must not be paired with recreating the same path
# in this layer, or scanners keep attributing the old binary's contents.
RUN apk -U upgrade --no-cache \
  && apk add --no-cache su-exec \
  && rm /usr/local/bin/gosu \
  && sed -i 's/exec gosu /exec su-exec /' \
       /usr/local/bin/docker-entrypoint.sh \
       /usr/local/bin/docker-ensure-initdb.sh
COPY migrations/ /docker-entrypoint-initdb.d/
COPY --chmod=755 apply-migrations /usr/local/bin/apply-migrations

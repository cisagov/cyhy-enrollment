# Local-dev database: Postgres with the migrations applied on first boot.
FROM postgres:17-alpine
COPY migrations/ /docker-entrypoint-initdb.d/

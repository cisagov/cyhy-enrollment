# cyhy-enrollment #

The CyHy self-enrollment application: a form that captures Cyber Hygiene
enrollment requests (organization, contacts, scan targets) into
PostgreSQL. Everything downstream of the database is out of scope and
owned elsewhere.

This repo holds the application only. Deployment state lives in the GitOps
config repo; AWS substrate lives in the Terraform repo. This repo's output
is versioned container images -- merging here deploys nothing.

## Layout ##

- `api/` -- Python/FastAPI service: `POST /enrollments`, `GET /healthz`.
  Owns the database: `api/openapi.yaml` is the wire contract and
  `api/db/migrations/` is the schema. Self-contained (own pyproject,
  Dockerfile, tests).
- `frontend/` -- Vue 3 + Vite form. Self-contained (own package.json,
  Dockerfile). Consumes the API only through TypeScript types generated
  from `api/openapi.yaml` (`npm run gen:api`) -- no shared code.
- `docs/` -- product documentation. `data-requirements.md` is the
  field-level data contract and the list of open questions/assumptions.

The `api/`-`frontend/` seam is deliberate: nothing is shared except the
OpenAPI file, so splitting into two repos later means moving a directory
and pointing the type generator at a released spec artifact instead of a
relative path.

## Quick start ##

```console
docker compose up -d --build   # migrated Postgres + API on :8484
curl -s localhost:8484/healthz
curl -s -X POST localhost:8484/enrollments \
  -H 'Content-Type: application/json' -d @api/examples/submission.json
cd frontend && npm install && npm run dev   # UI on :5173, /api proxied to :8484
docker compose down            # discard everything (no volumes)
```

Inspect stored data: `psql postgresql://postgres:x@127.0.0.1:55432/postgres`
(tables are in the `enrollment` schema).

## Development ##

API (requires Python 3.13+ and a PostgreSQL with
`api/db/migrations/0001_init.sql` applied):

```console
cd api
python3 -m venv .venv && .venv/bin/pip install -e ".[test]"
DATABASE_URL=postgresql://postgres:x@localhost/postgres \
  .venv/bin/uvicorn cyhy_enrollment_api.main:app --reload
.venv/bin/pytest          # unit tests; integration tests run when DATABASE_URL is set
```

Frontend:

```console
cd frontend
npm install
npm run gen:api           # regenerate src/api/types.ts from ../api/openapi.yaml
npm run dev
```

## Validation model ##

The client validates for UX (including "Verify Format"); the server is
authoritative and re-checks everything, returning RFC 9457 problem+json
with per-field JSON Pointer paths and per-line asset errors. The rules are
specified in `api/openapi.yaml` (cross-field rules are numbered in the
`POST /enrollments` description) and implemented in
`api/src/cyhy_enrollment_api/validation.py`.

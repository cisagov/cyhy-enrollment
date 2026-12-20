# cyhy-enrollment #

The CyHy self-enrollment application: a form that captures Cyber Hygiene
enrollment requests (organization, contacts, scan targets) into
PostgreSQL. Everything downstream of the database is out of scope and
owned elsewhere.

This repo holds the application only. Deployment state lives in a private
GitOps configuration repository; AWS substrate lives in the Terraform repo
([cisagov/cyhy-eks-tf-root](https://github.com/cisagov/cyhy-eks-tf-root)).
This repo's output is versioned container images; see
[Deployment](#deployment) for what a merge here sets in motion.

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
docker compose up -d --build   # migrated Postgres + API on :8484 + UI on :8080
curl -s localhost:8484/healthz
curl -s -X POST localhost:8484/enrollments \
  -H 'Content-Type: application/json' -d @api/examples/submission.json
cd frontend && npm install && npm run dev   # UI on :5173, /api proxied to :8484
docker compose down            # discard everything (no volumes)
```

The compose `frontend` service is the production-shaped image (static
site plus nginx `/api` proxy); `npm run dev` is the hot-reload loop.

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

## Deployment ##

CI ([`build.yml`](.github/workflows/build.yml), built on
[felddy/reusable-workflows](https://github.com/felddy/reusable-workflows))
publishes three images to ghcr.io -- the registry of record, holding
digests, attestations, and signatures -- and mirrors immutable tags by
digest to ECR, which the EKS cluster pulls from:

| flavor | context | ghcr.io | ECR |
| ------ | ------- | ------- | --- |
| api | `api/` | `cisagov/cyhy-enrollment/api` | `cyhy-enrollment-api` |
| frontend | `frontend/` | `cisagov/cyhy-enrollment/frontend` | `cyhy-enrollment-frontend` |
| db | `api/db/` | `cisagov/cyhy-enrollment/db` | `cyhy-enrollment-db` |

- **Development (tight loop):** merging to `main` publishes `sha-*`
  images, mirrors them to ECR, and pins the development overlay in the
  configuration repository to the new digests (the `deploy-dev` job,
  gated by the `development` GitHub environment). Flux rolls the
  cluster within about a minute of the pin.
- **Staging/production (PR-driven):** merging the release-please PR
  publishes a release, which publishes semver images; promotion is a
  reviewed PR in the configuration repository bumping that
  environment's pins.

Repository settings the workflow expects: `secrets.ECR_PUSH_ROLE_ARN`
and `secrets.ECR_REGISTRY` (from cyhy-eks-tf-root outputs; secrets so
account identifiers stay masked in public run logs), `vars.AWS_REGION`,
a `development` environment holding `secrets.CONFIG_REPO` (owner/name
of the configuration repository) and `secrets.CONFIG_REPO_TOKEN` (write
access to it), and `secrets.RELEASE_PLEASE_TOKEN` (a PAT,
so published releases trigger the build pipeline).

## Validation model ##

The client validates for UX (including "Verify Format"); the server is
authoritative and re-checks everything, returning RFC 9457 problem+json
with per-field JSON Pointer paths and per-line asset errors. The rules are
specified in `api/openapi.yaml` (cross-field rules are numbered in the
`POST /enrollments` description) and implemented in
`api/src/cyhy_enrollment_api/validation.py`.

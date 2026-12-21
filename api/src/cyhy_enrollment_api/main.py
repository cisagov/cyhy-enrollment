"""FastAPI application: POST /enrollments and GET /healthz.

The wire contract is api/openapi.yaml (FastAPI's generated schema is
disabled so there is exactly one source of truth). Errors are RFC 9457
problem+json with per-field JSON Pointer paths.
"""

# Standard Python Libraries
import hashlib
import json

# Third-Party Libraries
from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from . import db
from .models import EnrollmentReceipt, EnrollmentSubmission
from .validation import validate_submission

PROBLEM = "application/problem+json"

app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)


def _problem(status: int, title: str, errors: list | None = None) -> JSONResponse:
    body: dict = {"title": title, "status": status}
    if errors is not None:
        body["errors"] = errors
    return JSONResponse(body, status_code=status, media_type=PROBLEM)


@app.exception_handler(RequestValidationError)
async def on_validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    """Render FastAPI request-validation errors as problem+json."""
    errors = [
        {
            "path": "/" + "/".join(str(p) for p in err["loc"] if p != "body"),
            "code": err["type"],
            "message": err["msg"],
        }
        for err in exc.errors()
    ]
    return _problem(400, "Validation failed", errors)


@app.post(
    "/enrollments",
    status_code=201,
    response_model=EnrollmentReceipt,
    response_model_by_alias=True,
)
def create_enrollment(sub: EnrollmentSubmission, response: Response):
    """Validate and persist a submission; replay idempotent repeats."""
    canonical = json.dumps(
        sub.model_dump(by_alias=True, mode="json"),
        sort_keys=True,
        separators=(",", ":"),
    )
    payload_sha256 = hashlib.sha256(canonical.encode()).hexdigest()

    with db.connect() as conn:
        try:
            existing = db.find_by_idempotency_key(
                conn, sub.idempotency_key, payload_sha256
            )
        except db.IdempotencyConflictError:
            return _problem(
                409, "Idempotency key was already used with a different payload"
            )
        if existing is not None:
            response.status_code = 200
            return EnrollmentReceipt(**existing)

        sector_row = db.fetch_sector(conn, sub.organization.sector)
        asset_kinds = db.fetch_service_asset_kinds(conn)
        errors = validate_submission(sub, sector_row, asset_kinds)
        if errors:
            return _problem(400, "Validation failed", [e.as_dict() for e in errors])

        receipt = db.insert_enrollment(conn, sub, payload_sha256, asset_kinds)
    return EnrollmentReceipt(**receipt)


@app.get("/healthz")
def healthz() -> dict:
    """Confirm liveness: round-trip the database."""
    with db.connect() as conn:
        conn.execute("SELECT 1")
    return {"status": "ok"}

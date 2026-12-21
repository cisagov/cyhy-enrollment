"""End-to-end API tests; run only when DATABASE_URL points at a migrated DB."""

# Standard Python Libraries
import os
import uuid

# Third-Party Libraries
import pytest

pytestmark = pytest.mark.skipif(
    "DATABASE_URL" not in os.environ,
    reason="integration tests need DATABASE_URL (migrated database)",
)


@pytest.fixture()
def client():
    # Third-Party Libraries
    from cyhy_enrollment_api.main import app
    from fastapi.testclient import TestClient

    return TestClient(app)


def body(key: str) -> dict:
    return {
        "idempotencyKey": key,
        "attestation": {"confirmed": True, "version": "draft-1"},
        "acceptanceLetterVersion": "draft-1",
        "submitter": {
            "firstName": "Pat",
            "lastName": "Doe",
            "jobTitle": "CISO",
            "email": "pat@example.org",
            "phone": "555-555-0100",
        },
        "organization": {
            "name": "Example Water District",
            "website": "https://example.org",
            "employeeSize": "50-249",
            "customerSegment": "LOCAL",
            "address": {
                "line1": "1 Main St",
                "city": "Springfield",
                "county": "Sangamon",
                "stateTerritory": "IL",
                "zipPostal": "62701",
                "country": "United States of America",
            },
            "sector": "water-wastewater",
        },
        "services": [
            {
                "service": "VS",
                "scanStart": {"option": "right_away", "timezone": "America/Chicago"},
                "assets": {
                    "entryMethod": "manual",
                    "rawText": "8.8.8.0/24, 1.1.1.1",
                    "entries": ["8.8.8.0/24", "1.1.1.1/32"],
                },
            },
            {
                "service": "WAS",
                "scanStart": {"option": "right_away", "timezone": "America/Chicago"},
                "assets": {
                    "entryMethod": "manual",
                    "rawText": "https://portal.example.org",
                    "entries": ["https://portal.example.org"],
                },
            },
        ],
        "technicalPocs": [
            {
                "firstName": "Sam",
                "lastName": "Roe",
                "email": "sam@example.org",
                "phone": "555-555-0101",
                "appliesTo": ["all"],
            }
        ],
        "distributionEmails": [{"email": "reports@example.org", "appliesTo": ["all"]}],
        "passwordDeliveryMethod": "distribution_email",
        "signature": {"method": "typed", "typedName": "Pat Doe"},
    }


def test_healthz(client):
    assert client.get("/healthz").json() == {"status": "ok"}


def test_submit_replay_conflict(client):
    key = str(uuid.uuid4())
    first = client.post("/enrollments", json=body(key))
    assert first.status_code == 201, first.text
    receipt = first.json()
    assert receipt["referenceNumber"].startswith("CYHY-")

    replay = client.post("/enrollments", json=body(key))
    assert replay.status_code == 200
    assert replay.json() == receipt

    tampered = body(key)
    tampered["submitter"]["firstName"] = "Mallory"
    assert client.post("/enrollments", json=tampered).status_code == 409


def test_missing_job_title_rejected(client):
    bad = body(str(uuid.uuid4()))
    del bad["submitter"]["jobTitle"]
    resp = client.post("/enrollments", json=bad)
    assert resp.status_code == 400
    errs = resp.json()["errors"]
    assert any(e["path"] == "/submitter/jobTitle" for e in errs)


def test_validation_failure_shape(client):
    bad = body(str(uuid.uuid4()))
    bad["services"][0]["assets"]["rawText"] = "8.8.8.0/24\n10.0.0.1"
    resp = client.post("/enrollments", json=bad)
    assert resp.status_code == 400
    assert resp.headers["content-type"].startswith("application/problem+json")
    errs = resp.json()["errors"]
    assert any(e["code"] == "asset_format_invalid" and e.get("line") == 2 for e in errs)


def test_structural_failure_is_problem_json(client):
    bad = body(str(uuid.uuid4()))
    bad["submitter"]["phone"] = "nope"
    resp = client.post("/enrollments", json=bad)
    assert resp.status_code == 400
    assert any(e["path"] == "/submitter/phone" for e in resp.json()["errors"])

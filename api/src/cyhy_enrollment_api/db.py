"""PostgreSQL persistence: one transaction per submission, append-only."""

# Standard Python Libraries
from collections.abc import Sequence
import os
from uuid import UUID

# Third-Party Libraries
import psycopg
from psycopg.rows import dict_row

from .models import EnrollmentSubmission
from .validation import split_raw


class IdempotencyConflictError(Exception):
    """Same idempotency key, different payload."""


def connect() -> psycopg.Connection:
    """Open a connection using DATABASE_URL."""
    return psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row)


def fetch_sector(conn: psycopg.Connection, sector_id: str) -> dict | None:
    """Look up a sector row (group_label, is_other) or None."""
    return conn.execute(
        "SELECT group_label, is_other FROM enrollment.sector WHERE id = %s",
        (sector_id,),
    ).fetchone()


def fetch_service_asset_kinds(conn: psycopg.Connection) -> dict[str, str]:
    """Map service id -> asset_kind from the service lookup."""
    rows = conn.execute("SELECT id, asset_kind FROM enrollment.service").fetchall()
    return {r["id"]: r["asset_kind"] for r in rows}


def find_by_idempotency_key(
    conn: psycopg.Connection, key: UUID, payload_sha256: str
) -> dict | None:
    """Return the original receipt for a replay, or raise on key reuse."""
    row = conn.execute(
        "SELECT id, reference_number, submitted_at, payload_sha256"
        " FROM enrollment.enrollment WHERE idempotency_key = %s",
        (str(key),),
    ).fetchone()
    if row is None:
        return None
    if row["payload_sha256"] != payload_sha256:
        raise IdempotencyConflictError(str(key))
    return {k: row[k] for k in ("id", "reference_number", "submitted_at")}


def insert_enrollment(
    conn: psycopg.Connection,
    sub: EnrollmentSubmission,
    payload_sha256: str,
    service_asset_kinds: dict[str, str],
) -> dict:
    """Insert the full enrollment graph; returns the receipt row.

    `service_asset_kinds` maps service id -> the primary asset set's
    kind (from the service lookup); VS's optional domain set is always
    kind "domain".
    """
    org = sub.organization
    with conn.transaction():
        receipt = conn.execute(
            """
            INSERT INTO enrollment.enrollment (
                idempotency_key, payload_sha256,
                attestation_confirmed, attestation_version,
                acceptance_letter_version,
                submitter_first_name, submitter_last_name,
                submitter_job_title, submitter_email, submitter_phone,
                signature_method, signature_typed_name, signature_drawn_data,
                signed_at, password_delivery_method, signed_locale
            ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s, now(), %s, %s)
            RETURNING id, reference_number, submitted_at
            """,
            (
                str(sub.idempotency_key),
                payload_sha256,
                sub.attestation.confirmed,
                sub.attestation.version,
                sub.acceptance_letter_version,
                sub.submitter.first_name,
                sub.submitter.last_name,
                sub.submitter.job_title,
                sub.submitter.email,
                sub.submitter.phone,
                sub.signature.method,
                sub.signature.typed_name,
                sub.signature.drawn_data,
                sub.password_delivery_method,
                sub.signed_locale,
            ),
        ).fetchone()
        eid = receipt["id"]

        conn.execute(
            """
            INSERT INTO enrollment.organization (
                enrollment_id, name, website, employee_size_id,
                customer_segment_id, address_line1, address_line2, city,
                county, state_territory, zip_postal, country,
                sector_id, sector_other_description
            ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
            """,
            (
                eid,
                org.name,
                org.website,
                org.employee_size,
                org.customer_segment,
                org.address.line1,
                org.address.line2,
                org.address.city,
                org.address.county,
                org.address.state_territory,
                org.address.zip_postal,
                org.address.country,
                org.sector,
                org.sector_other_description,
            ),
        )

        selected = {s.service for s in sub.services}
        for svc in sub.services:
            domain = svc.domain_assets
            conn.execute(
                """
                INSERT INTO enrollment.enrollment_service (
                    enrollment_id, service_id, scan_start_option,
                    scan_start_date, scan_timezone,
                    asset_entry_method, asset_source_file_name, asset_raw_text,
                    domain_entry_method, domain_source_file_name,
                    domain_raw_text
                ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                """,
                (
                    eid,
                    svc.service,
                    svc.scan_start.option,
                    svc.scan_start.date,
                    svc.scan_start.timezone,
                    svc.assets.entry_method,
                    svc.assets.source_file_name,
                    svc.assets.raw_text,
                    domain.entry_method if domain else None,
                    domain.source_file_name if domain else None,
                    domain.raw_text if domain else None,
                ),
            )
            asset_sets = [(service_asset_kinds[svc.service], svc.assets)]
            if domain is not None:
                asset_sets.append(("domain", domain))
            for kind, assets in asset_sets:
                raw_lines = split_raw(assets.raw_text)
                for pos, (raw, value) in enumerate(
                    zip(raw_lines, assets.entries, strict=True), start=1
                ):
                    conn.execute(
                        """
                        INSERT INTO enrollment.asset (
                            enrollment_id, service_id, kind, position,
                            value_raw, value
                        ) VALUES (%s,%s,%s,%s,%s,%s)
                        """,
                        (eid, svc.service, kind, pos, raw, value),
                    )

        def expand(applies_to: Sequence[str]) -> set[str]:
            return set(selected) if "all" in applies_to else set(applies_to)

        for poc in sub.technical_pocs:
            poc_id = conn.execute(
                """
                INSERT INTO enrollment.technical_poc (
                    enrollment_id, first_name, last_name, job_title, email, phone
                ) VALUES (%s,%s,%s,%s,%s,%s) RETURNING id
                """,
                (
                    eid,
                    poc.first_name,
                    poc.last_name,
                    poc.job_title,
                    poc.email,
                    poc.phone,
                ),
            ).fetchone()["id"]
            for svc_id in sorted(expand(poc.applies_to)):
                conn.execute(
                    "INSERT INTO enrollment.technical_poc_service VALUES (%s,%s,%s)",
                    (poc_id, eid, svc_id),
                )

        for de in sub.distribution_emails:
            de_id = conn.execute(
                "INSERT INTO enrollment.distribution_email (enrollment_id, email)"
                " VALUES (%s,%s) RETURNING id",
                (eid, de.email),
            ).fetchone()["id"]
            for svc_id in sorted(expand(de.applies_to)):
                conn.execute(
                    "INSERT INTO enrollment.distribution_email_service"
                    " VALUES (%s,%s,%s)",
                    (de_id, eid, svc_id),
                )

    return receipt

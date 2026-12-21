"""Pydantic request/response models mirroring api/openapi.yaml.

Wire format is camelCase; Python attributes are snake_case. Structural
rules live here; cross-field rules live in validation.py.
"""

# Standard Python Libraries
from datetime import date as _date  # aliased: ScanStart.date would shadow it
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

# Third-Party Libraries
from email_validator import EmailNotValidError, validate_email
from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints
from pydantic.alias_generators import to_camel


def _ascii_email(value: str) -> str:
    """Validate and store the ASCII (punycode-domain) form of an email.

    IDN domains are accepted and normalized like asset domains. A
    non-ASCII mailbox name (before the @) has no ASCII form and would
    need SMTPUTF8 end-to-end to receive mail, so it is rejected.
    """
    try:
        result = validate_email(value, check_deliverability=False)
    except EmailNotValidError as exc:
        raise ValueError(str(exc)) from None
    if result.ascii_email is None:
        raise ValueError("the mailbox name (before the @) must be ASCII")
    return result.ascii_email


Str250 = Annotated[str, StringConstraints(min_length=1, max_length=250)]
Phone = Annotated[str, StringConstraints(pattern=r"^\d{3}-\d{3}-\d{4}$")]
Email250 = Annotated[
    str, StringConstraints(min_length=3, max_length=250), AfterValidator(_ascii_email)
]
ServiceId = Literal["VS", "WAS"]
AppliesTo = Annotated[list[Literal["all", "VS", "WAS"]], Field(min_length=1)]


class ApiModel(BaseModel):
    """Base model: strict fields, camelCase aliases."""

    model_config = ConfigDict(
        alias_generator=to_camel, extra="forbid", populate_by_name=True
    )


class Attestation(ApiModel):
    """Authorization confirmation recorded with the submission."""

    confirmed: Literal[True]
    version: Annotated[str, StringConstraints(min_length=1, max_length=64)]


class Person(ApiModel):
    """Submitter (attesting) point of contact."""

    first_name: Str250
    last_name: Str250
    job_title: Str250
    email: Email250
    phone: Phone


class Address(ApiModel):
    """Organization HQ address; permissive for non-US (open item #12)."""

    line1: Str250
    line2: Annotated[str, StringConstraints(max_length=250)] | None = None
    city: Annotated[str, StringConstraints(min_length=1, max_length=100)]
    county: Annotated[str, StringConstraints(min_length=1, max_length=100)]
    state_territory: Annotated[str, StringConstraints(min_length=1, max_length=100)]
    zip_postal: Annotated[str, StringConstraints(min_length=1, max_length=20)]
    country: Annotated[str, StringConstraints(min_length=1, max_length=100)]


class Organization(ApiModel):
    """Organization identity; lookup-backed fields validated in validation.py."""

    name: Str250
    website: Annotated[str, StringConstraints(min_length=1, max_length=500)]
    employee_size: Literal["1-49", "50-249", "250-999", "1000-4999", "5000+"]
    customer_segment: Literal[
        "FEDERAL", "STATE", "LOCAL", "TRIBAL", "TERRITORIAL", "PRIVATE"
    ]
    address: Address
    sector: Annotated[str, StringConstraints(min_length=1, max_length=64)]
    sector_other_description: (
        Annotated[str, StringConstraints(min_length=1, max_length=1000)] | None
    ) = None


class ScanStart(ApiModel):
    """Per-service scan start preference."""

    option: Literal["right_away", "specific_date"]
    date: _date | None = None
    timezone: Annotated[str, StringConstraints(min_length=1, max_length=64)]


class Assets(ApiModel):
    """Per-service asset list: raw text plus client-normalized entries."""

    entry_method: Literal["manual", "file_import"]
    source_file_name: Annotated[str, StringConstraints(max_length=250)] | None = None
    raw_text: Annotated[str, StringConstraints(min_length=1, max_length=262144)]
    entries: Annotated[
        list[Annotated[str, StringConstraints(max_length=500)]],
        Field(min_length=1, max_length=1000),
    ]


class ServiceRequest(ApiModel):
    """One selected service with its details."""

    service: ServiceId
    scan_start: ScanStart
    assets: Assets
    # VS only (cross-field rule 3), optional: domains collected
    # alongside the IP list, scanned under the same start date.
    domain_assets: Assets | None = None


class TechnicalPoc(ApiModel):
    """Technical point of contact (1-3 per enrollment)."""

    first_name: Str250
    last_name: Str250
    job_title: Annotated[str, StringConstraints(max_length=250)] | None = None
    email: Email250
    phone: Phone
    applies_to: AppliesTo


class DistributionEmail(ApiModel):
    """Report delivery address with service assignment."""

    email: Email250
    applies_to: AppliesTo


class Signature(ApiModel):
    """Typed-XOR-drawn signature; exclusivity enforced in validation.py."""

    method: Literal["typed", "drawn"]
    typed_name: Str250 | None = None
    drawn_data: Annotated[str, StringConstraints(max_length=262144)] | None = None


class EnrollmentSubmission(ApiModel):
    """The full POST /enrollments request body."""

    idempotency_key: UUID
    attestation: Attestation
    acceptance_letter_version: Annotated[
        str, StringConstraints(min_length=1, max_length=64)
    ]
    submitter: Person
    organization: Organization
    services: Annotated[list[ServiceRequest], Field(min_length=1, max_length=3)]
    technical_pocs: Annotated[list[TechnicalPoc], Field(min_length=1, max_length=3)]
    distribution_emails: Annotated[
        list[DistributionEmail], Field(min_length=1, max_length=3)
    ]
    password_delivery_method: Literal["technical_poc_email", "distribution_email"]
    signature: Signature
    # Locale the attestation/letter was displayed in when signed.
    signed_locale: Literal["en", "es", "fr", "zh", "eo"] = "en"


class EnrollmentReceipt(ApiModel):
    """Response for a stored (or idempotently replayed) enrollment."""

    id: UUID
    reference_number: str
    submitted_at: datetime

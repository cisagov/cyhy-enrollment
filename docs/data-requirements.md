# CyHy Enrollment -- Data Collection Requirements #

Defines **what data an enrollment submission captures**. Distilled from
`reference/Autoenrollment Wireframes and
Requirements/Auto_Enrollment_UI_Requirements - nonJSON.xlsx`
(Sep 2026), with all UI/design/presentation requirements stripped out. The
source spreadsheet remains authoritative for the full product vision; this
document is the data contract for the MVP and the schema it grows into.

## MVP scope ##

The MVP is **data collection only**: a form that captures one enrollment
submission into PostgreSQL. Append-only -- no editing after submission, no
user accounts, no identity provider. A separate process (owned elsewhere)
reads the database and creates ServiceNow records; everything downstream of
the row is out of scope here.

Deferred beyond MVP (the schema reserves room; the MVP does not implement):

- Identity-provider authentication (Login.gov or alternative -- pending OCIO).
  MVP collects the submitter's identity as ordinary form fields.
- Confirmation email and report-password delivery.
- Cross-session draft persistence.
- Asset file import. When added, files are parsed **client-side** in the
  browser and feed the same manual-entry fields and validation path -- the
  server never accepts file uploads, and no object storage is needed.

ServiceNow integration is **out of scope for this project entirely** (not
deferred): the form writes PostgreSQL and nothing else. Whatever reads the
database owns its own processing state (e.g. a cursor); no downstream
bookkeeping fields are modeled here.

## Entities ##

### Enrollment (one per submission) ###

| Field                       | Type / rule                                                                                                                       |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `id`                        | UUID, server-generated                                                                                                            |
| `reference_number`          | Human-readable, server-generated (e.g. `CYHY-2026-00042`), returned to submitter; the only post-submission handle a submitter has |
| `submitted_at`              | Timestamp, server-set                                                                                                             |
| `attestation_confirmed`     | Boolean, must be true to submit                                                                                                   |
| `attestation_version`       | Version identifier of the attestation text shown (language pending OCC approval)                                                  |
| `acceptance_letter_version` | Version identifier of the terms/acceptance letter shown                                                                           |
| `signature_method`          | `typed` \| `drawn`                                                                                                                |
| `signature_typed_name`      | Required when typed. Full Name vs Full Legal Name unresolved (open item)                                                          |
| `signature_drawn_artifact`  | Required when drawn; stored image/vector blob reference                                                                           |
| `signed_at`                 | Timestamp                                                                                                                         |

The submission carries an idempotency key so repeated POSTs cannot create
duplicate rows. The enrollment table is append-only; nothing updates a row
after submission.

### Organization (one per enrollment) ###

| Field                      | Type / rule                                                                                                                                                                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`                     | Required (wireframe label: "Organization Name")                                                                                                                                                                                                                                 |
| `website`                  | Required, URL (`https://` placeholder in wireframe)                                                                                                                                                                                                                             |
| `employee_size`            | Required, single select; option list unconfirmed                                                                                                                                                                                                                                |
| `customer_segment`         | Required, single select; option list unconfirmed. Likely an input to the Domain Scanning eligibility rule                                                                                                                                                                       |
| HQ address                 | `address_line1` (req), `address_line2` (shown required in wireframe -- presumed error, treat as optional), `city` (req), `county` (req, free text), `state_territory` (req, select), `zip_postal` (req, masked), `country` (req; wireframe prefills "United States of America") |
| `sector`                   | Single critical-infrastructure sector/subsector selection, **or** `other`                                                                                                                                                                                                       |
| `sector_other_description` | Free text; required iff `sector = other`; feeds intake review for final sector assignment                                                                                                                                                                                       |

Sector selection taxonomy (from wireframe): six groups -- Government &
Public Services (Government Facilities, Emergency Services, Election
Infrastructure, Nuclear Reactors Materials & Waste), Physical
Infrastructure, Industrial & Energy, Digital & Communications, Lifeline
Services, Additional Options (contains Other). Leaf options of the
collapsed groups unconfirmed.

Rules: address is the organization HQ, not the submitter's location.
**US-vs-international conflict:** the wireframe tooltip states "Your
organization headquarters must be located in the United States" and
directs international orgs to email support, while the requirements
spreadsheet says not to assume domestic address formats. The schema
accepts non-US addresses; whether submission is blocked for them is an
open policy question.

### Submitter / attesting point of contact (one per enrollment) ###

| Field                     | Type / rule                                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `first_name`, `last_name` | Required                                                                                                                   |
| `job_title`               | Required; the submitter's organizational role ("Title" on the PDF form this replaces)                                      |
| `email`                   | Required, validated; must be an organizational email address (wireframe rule; enforcement approach TBD)                    |
| `phone`                   | Required, US-masked (`___-___-____`) in wireframe (spreadsheet said "if available" -- wireframe wins pending confirmation) |

In the full product these come read-only from the authenticated identity
and are locked to the attestation ("cannot be changed after status
confirmation; to request updates, contact the VS team"). In the MVP they
are form fields; the attestation still binds to them.

### Service selections (1-3 per enrollment) ###

| Service                           | Rule                                                                                                                                                  |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VS` -- Vulnerability Scanning    | Selectable by all                                                                                                                                     |
| `WAS` -- Web Application Scanning | Selectable by all                                                                                                                                     |
| `DS` -- Domain Scanning           | Only when the organization meets the eligibility rule (lifeline-sector / customer-segment based -- exact rule unconfirmed); requires VS also selected |

At least one service required. Everything in Service Details below is
captured **per applicable service** via an "applies to" assignment that may
only reference selected services.

### Technical points of contact (1-3 per enrollment) ###

| Field                     | Type / rule                                                                                        |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| `first_name`, `last_name` | Required                                                                                           |
| `job_title`               | In the requirements spreadsheet but absent from the wireframe -- carry as optional until confirmed |
| `email`                   | Required, validated                                                                                |
| `phone`                   | Required, US-masked                                                                                |
| `applies_to`              | ≥1 of the selected services                                                                        |

Max 3 (confirmed in wireframe copy: "a limit of three (3) Technical Points
of Contact"). The technical POC is "the authoritative representative for
your organization for CISA to follow up with and submit change requests."
A technical POC does not receive reports unless also listed as a
distribution email.

### Distribution emails (≥1 per enrollment) ###

| Field        | Type / rule                                                                |
| ------------ | -------------------------------------------------------------------------- |
| `email`      | Required, validated                                                        |
| `applies_to` | `all` or ≥1 of the selected services (wireframe options: All, VS, WAS, DS) |

Cap, per wireframe copy ("we will only deliver reports to a single
address"): **one delivery address per service**; one email may cover
multiple services via `applies_to`. Schema allows many rows; validation
enforces one per service.

### Password delivery preference ###

| Field        | Type / rule                                                                                     |
| ------------ | ----------------------------------------------------------------------------------------------- |
| `method`     | `technical_poc_email` \| `distribution_email` (the wireframe's complete option list)            |
| `applies_to` | Unresolved whether preference is per enrollment or per service; schema should allow per-service |

Passwords themselves are never stored in the enrollment data.

### Assets (per selected service) ###

| Field                | Type / rule                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `service`            | Which selected service the asset set belongs to                                               |
| `entry_method`       | `manual` \| `file_import` (provenance only -- both arrive as the same payload)                |
| `source_file_name`   | Optional; set when entries came from a client-side-parsed file                                |
| `raw_entries`        | Submitted text as entered                                                                     |
| `normalized_assets`  | Parsed, validated entries                                                                     |
| Per-entry validation | Line-level status and error message; submission blocked while unresolved format errors remain |

Asset types are strictly per service and must not be mixed. Formats per
the wireframes (slide 13/15 asset cards):

- **VS** ("Public Facing Networks"): **IPv4 and IPv6** (deliberate
  extension -- the wireframe says IPv4 only), three accepted
  formats -- CIDR (`198.51.100.0/24`), IP range
  (`198.51.100.1-198.51.100.200`), single IP (`198.51.100.1`). Entries
  separated by comma or line break.
- **WAS** ("Public Web Applications"): full URLs **including scheme**
  (`https://portal.agency.gov`), one per line; no embedded credentials.
  Internationalized hostnames accepted and stored as lowercase punycode
  ASCII (IDNA 2008/UTS-46), the wire form scanners use.
- **DS** ("Public Domains"): bare domains, **no scheme or protocol prefix**
  (`agency.gov`, `mail.agency.gov`), one per line. Tooltip frames entry as
  authorizing CISA "to perform DNS IP enumeration and vulnerability scans."
  Internationalized domains accepted and stored as lowercase punycode
  ASCII (deliberate extension beyond the wireframes, like IPv6).

WAS and DS cards carry an ownership assertion in their instructions ("all
listed targets must be owned by your organization... authority to modify")
-- part of what the final attestation covers.

Asset count limits vary by organization profile (limits unconfirmed).
File import (deferred) is a frontend convenience: the browser parses the
file (wireframe: CSV or .txt, max size unspecified) and populates the same
entry fields, so the API and schema are identical for both methods.

### Scan start (per enrollment, assignable per service) ###

| Field          | Type / rule                                                                           |
| -------------- | ------------------------------------------------------------------------------------- |
| `start_option` | `right_away` \| `specific_date`                                                       |
| `start_date`   | Required iff `specific_date`; not in the past; no more than 1 month from current date |
| `applies_to`   | ≥1 of the selected services (when multiple selected)                                  |
| `timezone`     | Captured with the date                                                                |

A notification rule distinguishes dates within two weeks vs beyond (exact
operational behavior unconfirmed; data capture is unaffected).

## Validation summary (server-side, authoritative) ##

- Email format on all email fields; phone validation on POC phones.
- VS assets: IPv4 CIDR, dash range, or single address. WAS assets: URL with
  scheme. DS assets: domain syntax, reject scheme prefixes.
- Enforce caps: ≤3 technical POCs, one distribution email per service,
  asset limits by org profile (once confirmed).
- `applies_to` values must be a subset of selected services; DS requires VS.
- Date window on `start_date`.
- Attestation checkbox and a complete signature required for submission.
- All fields are untrusted input to whatever consumes the database:
  downstream systems must treat them as such.

## Open items (dev team / CISA; block full fidelity, not the MVP schema) ##

1. Authentication route (Login.gov vs alternative) -- OCIO.
1. Attestation and acceptance-letter language -- OCC.
1. Full Name vs Full Legal Name for typed signature -- legal.
1. Option lists for `employee_size` and `customer_segment`.
1. Sector leaf options for the collapsed wireframe groups (Physical
   Infrastructure, Industrial & Energy, Digital & Communications, Lifeline
   Services, Additional Options).
1. Technical POC `job_title`: in the spreadsheet, absent from the
   wireframe -- which is right?
1. Whether distribution-email/password-delivery assignments are CyHy-wide
   or per-service.
1. Domain Scanning eligibility rule, exact definition (sector- and/or
   customer-segment-based).
1. Asset limits by organization profile.
1. Required columns and max size for client-side file import (wireframe:
    CSV/.txt, size "XXMB").
1. Sector "Other" intake-review workflow.
1. HQ must be US-only (wireframe) vs international addresses accepted
    (spreadsheet) -- and international support routing (JCDC?).
1. Scan-date operational notification behavior (≤2 weeks vs more).
1. Submitter POC phone: required (wireframe) vs "if available"
    (spreadsheet); and how "organizational email address" is enforced.

Resolved by the wireframe walk (Dec 2026): password delivery methods are
exactly technical-POC email or distribution email; distribution cap is one
address per service; technical POC cap is three.

## Working assumptions (best guesses pending dev-team confirmation) ##

Numbered to match the open items above. Guesses live in seed data or API
validation -- never DDL constraints -- so corrections don't require
migrations.

1. Auth: none in MVP (decided); Login.gov when it arrives.
1. Attestation/acceptance-letter text: placeholder copy, versioned
   `draft-1`; schema stores versions, so final language slots in.
1. Typed signature label: "Full Legal Name"; stored as one field either way.
1. `employee_size` options: `1-49`, `50-249`, `250-999`, `1000-4999`,
   `5000+` (lookup table).
1. `customer_segment` options follow cyhy-db's `AgencyType` enum --
   FEDERAL, STATE, LOCAL, TRIBAL, TERRITORIAL, PRIVATE -- so values map
   cleanly onto CyHy request docs later (lookup table).
1. Technical POC `job_title`: kept, optional.
1. Distribution email: per-service (junction table). Password delivery:
   one preference per enrollment (the wireframe card has no applies-to).
1. DS eligibility: sector in the Lifeline Services group OR
   customer_segment in {FEDERAL, STATE, LOCAL, TRIBAL, TERRITORIAL};
   implemented as an API-side rule function.
1. Asset limits: flat soft cap of 1,000 entries per service, configurable
   constant, no per-profile variation yet.
1. File import: CSV/.txt, one entry per line / single column, 5 MB
    client-side cap (deferred feature regardless).
1. Sector "Other" review: downstream's concern; we capture the free text.
1. International HQ: accepted, not blocked; `country` stored as entered.
1. Scan-date notification split: downstream's concern; we store the date.
1. Submitter phone: required (wireframe wins). "Organizational email":
    no hard enforcement; client-side warning on common free-mail domains.

Sector taxonomy guess (lookup-table seed): the 16 CI sectors + Election
Infrastructure distributed into the six wireframe groups -- Government &
Public Services: Government Facilities, Emergency Services, Election
Infrastructure, Nuclear Reactors Materials & Waste (confirmed by
wireframe); Physical Infrastructure: Transportation Systems, Dams,
Commercial Facilities, Water & Wastewater; Industrial & Energy: Energy,
Chemical, Critical Manufacturing, Defense Industrial Base; Digital &
Communications: Information Technology, Communications; Lifeline Services:
Healthcare & Public Health, Financial Services, Food & Agriculture;
Additional Options: Other. Only group 1 is wireframe-confirmed; the rest
is seed data awaiting the real taxonomy.

Resolved by scope decision: the source spreadsheet has submission creating
the ServiceNow record directly; in this project ServiceNow is entirely out
of scope -- the form writes PostgreSQL only.

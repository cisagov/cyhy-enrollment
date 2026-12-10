-- CyHy Enrollment - PostgreSQL schema
-- Implements data-requirements.md. Append-only: the form INSERTs one
-- enrollment graph per submission; nothing UPDATEs after submission.
-- Volatile taxonomies (sectors, employee sizes, customer segments) are
-- lookup tables seeded below; business caps (POC/asset counts, DS
-- eligibility) are enforced in the API, not here, so rule changes don't
-- require migrations. Downstream readers get SELECT only.

BEGIN;

CREATE SCHEMA IF NOT EXISTS enrollment;
SET search_path TO enrollment;

---------------------------------------------------------------------------
-- Lookup tables (seed data = working assumptions; correct via UPDATE)
---------------------------------------------------------------------------

CREATE TABLE service (
    id          text PRIMARY KEY,          -- 'VS' | 'WAS' | 'DS'
    label       text NOT NULL,
    asset_kind  text NOT NULL              -- what "Verify Format" expects
                CHECK (asset_kind IN ('ipv4', 'url', 'domain'))
);

CREATE TABLE sector (
    id            text PRIMARY KEY,        -- slug
    label         text NOT NULL,
    group_label   text NOT NULL,           -- wireframe accordion group
    display_order integer NOT NULL,
    is_other      boolean NOT NULL DEFAULT false
);

CREATE TABLE employee_size (
    id            text PRIMARY KEY,
    label         text NOT NULL,
    display_order integer NOT NULL
);

CREATE TABLE customer_segment (
    id            text PRIMARY KEY,        -- mirrors cyhy-db AgencyType
    label         text NOT NULL,
    display_order integer NOT NULL
);

---------------------------------------------------------------------------
-- Core: one row per submission
---------------------------------------------------------------------------

CREATE SEQUENCE reference_number_seq;

CREATE TABLE enrollment (
    id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reference_number          text NOT NULL UNIQUE
        DEFAULT 'CYHY-' || to_char(now(), 'YYYY') || '-'
                || lpad(nextval('reference_number_seq')::text, 5, '0'),
    idempotency_key           text NOT NULL UNIQUE,  -- client-generated per submission attempt
    payload_sha256            text NOT NULL,  -- canonical-JSON hash; detects key reuse with a different payload
    submitted_at              timestamptz NOT NULL DEFAULT now(),

    -- attestation (authorization confirmation)
    attestation_confirmed     boolean NOT NULL CHECK (attestation_confirmed),
    attestation_version       text NOT NULL,
    acceptance_letter_version text NOT NULL,

    -- submitter / attesting point of contact (plain fields until IdP phase)
    submitter_first_name      text NOT NULL,
    submitter_last_name       text NOT NULL,
    submitter_email           text NOT NULL,
    submitter_phone           text NOT NULL,

    -- signature
    signature_method          text NOT NULL
        CHECK (signature_method IN ('typed', 'drawn')),
    signature_typed_name      text,
    signature_drawn_data      text,      -- data: URL (SVG/PNG); no object storage
    signed_at                 timestamptz NOT NULL,
    CHECK (
        (signature_method = 'typed' AND signature_typed_name IS NOT NULL
             AND signature_drawn_data IS NULL)
     OR (signature_method = 'drawn' AND signature_drawn_data IS NOT NULL
             AND signature_typed_name IS NULL)
    ),

    -- one preference per enrollment (working assumption #7)
    password_delivery_method  text NOT NULL
        CHECK (password_delivery_method IN
               ('technical_poc_email', 'distribution_email'))
);

---------------------------------------------------------------------------
-- Organization (1:1 with enrollment)
---------------------------------------------------------------------------

CREATE TABLE organization (
    enrollment_id            uuid PRIMARY KEY REFERENCES enrollment (id),
    name                     text NOT NULL,
    website                  text NOT NULL,
    employee_size_id         text NOT NULL REFERENCES employee_size (id),
    customer_segment_id      text NOT NULL REFERENCES customer_segment (id),

    -- HQ address; permissive enough for non-US (open policy question)
    address_line1            text NOT NULL,
    address_line2            text,
    city                     text NOT NULL,
    county                   text NOT NULL,
    state_territory          text NOT NULL,
    zip_postal               text NOT NULL,
    country                  text NOT NULL,

    sector_id                text NOT NULL REFERENCES sector (id),
    sector_other_description text,
    -- free text required iff the chosen sector row has is_other = true;
    -- enforced in the API (lookup-dependent, keep out of DDL)
    CHECK (sector_other_description IS NULL
           OR length(sector_other_description) > 0)
);

---------------------------------------------------------------------------
-- Selected services: per-service attributes hang off this table, and
-- composite FKs to it enforce "applies_to must be a selected service"
---------------------------------------------------------------------------

CREATE TABLE enrollment_service (
    enrollment_id     uuid NOT NULL REFERENCES enrollment (id),
    service_id        text NOT NULL REFERENCES service (id),
    PRIMARY KEY (enrollment_id, service_id),

    -- scan start (captured per service; "applies to" collapses to rows)
    scan_start_option text NOT NULL
        CHECK (scan_start_option IN ('right_away', 'specific_date')),
    scan_start_date   date,
    scan_timezone     text,
    CHECK ((scan_start_option = 'specific_date') = (scan_start_date IS NOT NULL)),

    -- assets for this service (raw text as entered; parsed rows below)
    asset_entry_method     text NOT NULL DEFAULT 'manual'
        CHECK (asset_entry_method IN ('manual', 'file_import')),
    asset_source_file_name text,
    asset_raw_text         text NOT NULL
);
-- "DS requires VS" and the DS eligibility rule are API-enforced (#8).
-- Date window (today .. +1 month) is API-enforced: it depends on "now" at
-- validation time, which a CHECK cannot honestly express for stored rows.

CREATE TABLE asset (
    enrollment_id uuid NOT NULL,
    service_id    text NOT NULL,
    position      integer NOT NULL,         -- order as entered
    value_raw     text NOT NULL,            -- line as submitted
    value         text NOT NULL,            -- normalized (canonical CIDR/URL/domain)
    PRIMARY KEY (enrollment_id, service_id, position),
    FOREIGN KEY (enrollment_id, service_id)
        REFERENCES enrollment_service (enrollment_id, service_id)
);

---------------------------------------------------------------------------
-- Contacts
---------------------------------------------------------------------------

CREATE TABLE technical_poc (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id uuid NOT NULL REFERENCES enrollment (id),
    first_name    text NOT NULL,
    last_name     text NOT NULL,
    job_title     text,                     -- spreadsheet yes / wireframe no (#6)
    email         text NOT NULL,
    phone         text NOT NULL
);
-- cap of 3 per enrollment: API-enforced

CREATE TABLE technical_poc_service (
    technical_poc_id uuid NOT NULL REFERENCES technical_poc (id),
    enrollment_id    uuid NOT NULL,
    service_id       text NOT NULL,
    PRIMARY KEY (technical_poc_id, service_id),
    FOREIGN KEY (enrollment_id, service_id)
        REFERENCES enrollment_service (enrollment_id, service_id)
);

CREATE TABLE distribution_email (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id uuid NOT NULL REFERENCES enrollment (id),
    email         text NOT NULL
);

CREATE TABLE distribution_email_service (
    distribution_email_id uuid NOT NULL REFERENCES distribution_email (id),
    enrollment_id         uuid NOT NULL,
    service_id            text NOT NULL,
    PRIMARY KEY (distribution_email_id, service_id),
    FOREIGN KEY (enrollment_id, service_id)
        REFERENCES enrollment_service (enrollment_id, service_id),
    -- one delivery address per service (wireframe: "we will only deliver
    -- reports to a single address")
    UNIQUE (enrollment_id, service_id)
);

---------------------------------------------------------------------------
-- Seed data (working assumptions; see data-requirements.md)
---------------------------------------------------------------------------

INSERT INTO service (id, label, asset_kind) VALUES
    ('VS',  'Vulnerability Scanning',    'ipv4'),
    ('WAS', 'Web Application Scanning',  'url'),
    ('DS',  'Domain Scanning',           'domain');

INSERT INTO employee_size (id, label, display_order) VALUES
    ('1-49',      '1-49',        1),
    ('50-249',    '50-249',      2),
    ('250-999',   '250-999',     3),
    ('1000-4999', '1,000-4,999', 4),
    ('5000+',     '5,000+',      5);

INSERT INTO customer_segment (id, label, display_order) VALUES
    ('FEDERAL',     'Federal Government',         1),
    ('STATE',       'State Government',           2),
    ('LOCAL',       'Local Government',           3),
    ('TRIBAL',      'Tribal Government',          4),
    ('TERRITORIAL', 'Territorial Government',     5),
    ('PRIVATE',     'Private Sector',             6);

-- Alphabetical within each group; group mapping is a seed-data guess
-- awaiting the real taxonomy (Government & Public Services membership is
-- wireframe-confirmed).
INSERT INTO sector (id, label, group_label, display_order, is_other) VALUES
    ('election-infrastructure',  'Election Infrastructure',               'Government & Public Services', 1,  false),
    ('emergency-services',       'Emergency Services',                    'Government & Public Services', 2,  false),
    ('government-facilities',    'Government Facilities',                 'Government & Public Services', 3,  false),
    ('nuclear',                  'Nuclear Reactors, Materials, & Waste',  'Government & Public Services', 4,  false),
    ('commercial-facilities',    'Commercial Facilities',                 'Physical Infrastructure',      5,  false),
    ('dams',                     'Dams',                                  'Physical Infrastructure',      6,  false),
    ('transportation-systems',   'Transportation Systems',                'Physical Infrastructure',      7,  false),
    ('water-wastewater',         'Water & Wastewater Systems',            'Physical Infrastructure',      8,  false),
    ('chemical',                 'Chemical',                              'Industrial & Energy',          9,  false),
    ('critical-manufacturing',   'Critical Manufacturing',                'Industrial & Energy',          10, false),
    ('defense-industrial-base',  'Defense Industrial Base',               'Industrial & Energy',          11, false),
    ('energy',                   'Energy',                                'Industrial & Energy',          12, false),
    ('communications',           'Communications',                        'Digital & Communications',     13, false),
    ('information-technology',   'Information Technology',                'Digital & Communications',     14, false),
    ('financial-services',       'Financial Services',                    'Lifeline Services',            15, false),
    ('food-agriculture',         'Food & Agriculture',                    'Lifeline Services',            16, false),
    ('healthcare-public-health', 'Healthcare & Public Health',            'Lifeline Services',            17, false),
    ('other',                    'Other',                                 'Additional Options',           18, true);

COMMIT;

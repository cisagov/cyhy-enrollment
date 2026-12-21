-- Domain Scanning merged into Vulnerability Scanning: two services
-- remain (VS, WAS), and VS carries an optional second asset set of bare
-- domains alongside its IP list, under the same scan start. Existing DS
-- rows are development-only data and are deleted by decision
-- (cyhy-enrollment issue #3).

BEGIN;

DELETE FROM enrollment.technical_poc_service WHERE service_id = 'DS';
DELETE FROM enrollment.distribution_email_service WHERE service_id = 'DS';
DELETE FROM enrollment.asset WHERE service_id = 'DS';
DELETE FROM enrollment.enrollment_service WHERE service_id = 'DS';
DELETE FROM enrollment.service WHERE id = 'DS';

-- The optional domain collection: mirrors the asset_* trio and stays
-- NULL for services (or rows) without one.
ALTER TABLE enrollment.enrollment_service
    ADD COLUMN domain_entry_method text
        CHECK (domain_entry_method IN ('manual', 'file_import')),
    ADD COLUMN domain_source_file_name text,
    ADD COLUMN domain_raw_text text;

-- Asset rows carry their kind so VS's two collections keep independent
-- positions; existing rows take their service's (single) kind.
ALTER TABLE enrollment.asset ADD COLUMN kind text;
UPDATE enrollment.asset a SET kind = s.asset_kind
    FROM enrollment.service s WHERE a.service_id = s.id;
ALTER TABLE enrollment.asset
    ALTER COLUMN kind SET NOT NULL,
    ADD CONSTRAINT asset_kind_check
        CHECK (kind IN ('ip', 'url', 'domain'));
ALTER TABLE enrollment.asset
    DROP CONSTRAINT asset_pkey;
ALTER TABLE enrollment.asset
    ADD PRIMARY KEY (enrollment_id, service_id, kind, position);

COMMIT;

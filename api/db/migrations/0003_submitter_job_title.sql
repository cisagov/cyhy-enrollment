-- The submitter's organizational role ("Title" on the PDF form this
-- replaces). Required going forward; rows that predate the field keep
-- an empty string.

ALTER TABLE enrollment.enrollment
    ADD COLUMN submitter_job_title text NOT NULL DEFAULT '';

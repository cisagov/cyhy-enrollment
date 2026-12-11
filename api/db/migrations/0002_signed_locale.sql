-- The locale in which the attestation and acceptance letter were
-- displayed when signed. Audit-relevant once the UI is bilingual: the
-- letter version plus this locale identifies the exact text executed.

ALTER TABLE enrollment.enrollment
    ADD COLUMN signed_locale text NOT NULL DEFAULT 'en'
    CHECK (signed_locale ~ '^[a-z]{2}$');

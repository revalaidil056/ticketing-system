BEGIN;

ALTER TABLE tickets
    ADD COLUMN IF NOT EXISTS validation_status VARCHAR(20) NOT NULL DEFAULT 'approved',
    ADD COLUMN IF NOT EXISTS request_ref VARCHAR(20),
    ADD COLUMN IF NOT EXISTS tracking_code VARCHAR(20),
    ADD COLUMN IF NOT EXISTS reporter_name VARCHAR(255),
    ADD COLUMN IF NOT EXISTS reporter_email VARCHAR(255),
    ADD COLUMN IF NOT EXISTS reporter_department VARCHAR(100),
    ADD COLUMN IF NOT EXISTS reporter_contact VARCHAR(100),
    ADD COLUMN IF NOT EXISTS submitted_ip VARCHAR(64),
    ADD COLUMN IF NOT EXISTS validated_by INT REFERENCES users(id),
    ADD COLUMN IF NOT EXISTS validated_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

UPDATE tickets SET validation_status = 'approved' WHERE validation_status IS NULL;
ALTER TABLE tickets ALTER COLUMN validation_status SET DEFAULT 'pending';
ALTER TABLE tickets ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_validation_status_check;
ALTER TABLE tickets ADD CONSTRAINT tickets_validation_status_check
    CHECK (validation_status IN ('pending', 'approved', 'rejected'));

ALTER TABLE ticket_attachments ALTER COLUMN uploaded_by DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_tickets_request_ref_unique
    ON tickets(request_ref);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tickets_tracking_code_unique
    ON tickets(tracking_code);
CREATE INDEX IF NOT EXISTS idx_tickets_validation_created
    ON tickets(validation_status, created_at DESC);

COMMIT;

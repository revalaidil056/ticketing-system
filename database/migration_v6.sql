BEGIN;

ALTER TABLE tickets
    ADD COLUMN IF NOT EXISTS parent_ticket_id INT
        REFERENCES tickets(id) ON DELETE SET NULL;

ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_validation_status_check;
ALTER TABLE tickets ADD CONSTRAINT tickets_validation_status_check
    CHECK (validation_status IN ('pending', 'approved', 'rejected', 'merged'));

CREATE INDEX IF NOT EXISTS idx_tickets_parent ON tickets(parent_ticket_id);

CREATE TABLE IF NOT EXISTS email_outbox (
    id BIGSERIAL PRIMARY KEY,
    ticket_id INT REFERENCES tickets(id) ON DELETE SET NULL,
    to_email VARCHAR(255) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    body_text TEXT NOT NULL,
    body_html TEXT,
    template_type VARCHAR(50) NOT NULL DEFAULT 'ticket_validation',
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'processing', 'sent', 'failed')),
    delivery_mode VARCHAR(20),
    attempts INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 5,
    next_retry_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_error TEXT,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_email_outbox_claim
    ON email_outbox(status, next_retry_at, id);
CREATE INDEX IF NOT EXISTS idx_email_outbox_ticket ON email_outbox(ticket_id);

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS target_url VARCHAR(500);
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_validation_summary_user
    ON notifications(user_id) WHERE type = 'ticket_validation_summary';

COMMIT;

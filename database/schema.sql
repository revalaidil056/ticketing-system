BEGIN;

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'agent',
    department VARCHAR(100),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
DO $$
DECLARE
    role_check RECORD;
    unsupported_count BIGINT;
BEGIN
    SELECT COUNT(*) INTO unsupported_count
    FROM users
    WHERE role NOT IN ('admin', 'agent');

    IF unsupported_count > 0 THEN
        RAISE NOTICE 'Found % existing users with unsupported roles; rows are preserved. Assign admin or agent explicitly before updating those accounts.',
            unsupported_count;
    END IF;

    FOR role_check IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'users'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%role%'
    LOOP
        EXECUTE format('ALTER TABLE users DROP CONSTRAINT %I', role_check.conname);
    END LOOP;
END
$$;
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'agent';
ALTER TABLE users
    ADD CONSTRAINT users_role_supported_check
    CHECK (role IN ('admin', 'agent')) NOT VALID;

CREATE TABLE IF NOT EXISTS ticket_categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS technicians (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    phone_wa VARCHAR(100),
    contact_info VARCHAR(255),
    specialization VARCHAR(255),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    user_id INT UNIQUE REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tickets (
    id SERIAL PRIMARY KEY,
    ticket_number VARCHAR(50) UNIQUE NOT NULL,
    ticket_type VARCHAR(20) NOT NULL DEFAULT 'issue' CHECK (ticket_type IN ('issue', 'request')),
    subject VARCHAR(255) NOT NULL,
    description TEXT,
    detail_permintaan TEXT,
    nama_aset VARCHAR(255),
    department VARCHAR(100),
    deskripsi_gangguan TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Progress', 'Resolved', 'Closed')),
    priority VARCHAR(50) NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
    category_id INT REFERENCES ticket_categories(id),
    created_by INT REFERENCES users(id),
    assigned_to INT REFERENCES users(id),
    assigned_technician_id INT REFERENCES technicians(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    due_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    validation_status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (validation_status IN ('pending', 'approved', 'rejected')),
    request_ref VARCHAR(20),
    tracking_code VARCHAR(20),
    reporter_name VARCHAR(255),
    reporter_email VARCHAR(255),
    reporter_department VARCHAR(100),
    reporter_contact VARCHAR(100),
    submitted_ip VARCHAR(64),
    validated_by INT REFERENCES users(id),
    validated_at TIMESTAMPTZ,
    rejection_reason TEXT,
    parent_ticket_id INT REFERENCES tickets(id) ON DELETE SET NULL
);

ALTER TABLE tickets ADD COLUMN IF NOT EXISTS ticket_type VARCHAR(20) NOT NULL DEFAULT 'issue';
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS detail_permintaan TEXT;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS nama_aset VARCHAR(255);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS department VARCHAR(100);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS deskripsi_gangguan TEXT;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS category_id INT REFERENCES ticket_categories(id);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS assigned_technician_id INT REFERENCES technicians(id) ON DELETE SET NULL;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS validation_status VARCHAR(20) NOT NULL DEFAULT 'approved';
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS request_ref VARCHAR(20);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS tracking_code VARCHAR(20);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS reporter_name VARCHAR(255);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS reporter_email VARCHAR(255);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS reporter_department VARCHAR(100);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS reporter_contact VARCHAR(100);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS submitted_ip VARCHAR(64);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS validated_by INT REFERENCES users(id);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS validated_at TIMESTAMPTZ;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS parent_ticket_id INT REFERENCES tickets(id) ON DELETE SET NULL;
ALTER TABLE tickets ALTER COLUMN validation_status SET DEFAULT 'pending';
ALTER TABLE tickets ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_validation_status_check;
ALTER TABLE tickets ADD CONSTRAINT tickets_validation_status_check
    CHECK (validation_status IN ('pending', 'approved', 'rejected', 'merged'));
ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_ticket_type_check;
ALTER TABLE tickets ADD CONSTRAINT tickets_ticket_type_check CHECK (ticket_type IN ('issue', 'request'));
SELECT setval(
    pg_get_serial_sequence('tickets', 'id'),
    GREATEST(COALESCE((SELECT MAX(id) FROM tickets), 1), 1),
    EXISTS (SELECT 1 FROM tickets)
);
UPDATE tickets
SET due_at = created_at + CASE priority
    WHEN 'Critical' THEN INTERVAL '4 hours'
    WHEN 'High' THEN INTERVAL '8 hours'
    WHEN 'Low' THEN INTERVAL '48 hours'
    ELSE INTERVAL '24 hours'
END
WHERE due_at IS NULL;

CREATE TABLE IF NOT EXISTS ticket_comments (
    id BIGSERIAL PRIMARY KEY,
    ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    author_id INT,
    author_type VARCHAR(20) NOT NULL DEFAULT 'staff',
    author_name VARCHAR(255),
    body TEXT NOT NULL CHECK (length(trim(body)) > 0),
    is_internal BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ticket_comments_author_type_check CHECK (author_type IN ('staff', 'reporter')),
    CONSTRAINT ticket_comments_author_id_fkey FOREIGN KEY (author_id)
        REFERENCES users(id) ON DELETE SET NULL
);

ALTER TABLE ticket_comments ALTER COLUMN author_id DROP NOT NULL;
ALTER TABLE ticket_comments DROP CONSTRAINT IF EXISTS ticket_comments_author_id_fkey;
ALTER TABLE ticket_comments ADD CONSTRAINT ticket_comments_author_id_fkey
    FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE ticket_comments ADD COLUMN IF NOT EXISTS author_type VARCHAR(20) NOT NULL DEFAULT 'staff';
ALTER TABLE ticket_comments DROP CONSTRAINT IF EXISTS ticket_comments_author_type_check;
ALTER TABLE ticket_comments ADD CONSTRAINT ticket_comments_author_type_check
    CHECK (author_type IN ('staff', 'reporter'));
ALTER TABLE ticket_comments ADD COLUMN IF NOT EXISTS author_name VARCHAR(255);

CREATE TABLE IF NOT EXISTS ticket_attachments (
    id UUID PRIMARY KEY,
    ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    comment_id BIGINT REFERENCES ticket_comments(id) ON DELETE SET NULL,
    original_name VARCHAR(255) NOT NULL,
    stored_name VARCHAR(100) NOT NULL UNIQUE,
    mime_type VARCHAR(100) NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
    uploaded_by INT REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ticket_activities (
    id BIGSERIAL PRIMARY KEY,
    ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    actor_id INT REFERENCES users(id),
    action VARCHAR(50) NOT NULL,
    old_value TEXT,
    new_value TEXT,
    note TEXT,
    is_internal BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,
    actor_id INT REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id TEXT,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notifications (
    id BIGSERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    title VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(40) NOT NULL,
    target_url VARCHAR(500),
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS target_url VARCHAR(500);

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

CREATE TABLE IF NOT EXISTS faqs (
    id BIGSERIAL PRIMARY KEY,
    category VARCHAR(100) NOT NULL,
    question VARCHAR(255) NOT NULL,
    answer TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT faqs_category_question_key UNIQUE (category, question)
);

CREATE TABLE IF NOT EXISTS announcements (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'info'
        CHECK (severity IN ('info', 'warning', 'critical')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    show_on_public BOOLEAN NOT NULL DEFAULT TRUE,
    starts_at TIMESTAMPTZ,
    ends_at TIMESTAMPTZ,
    created_by INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Retained legacy tables for data already created by earlier project versions.
CREATE TABLE IF NOT EXISTS ticket_requests (
    id SERIAL PRIMARY KEY,
    request_number VARCHAR(50) UNIQUE NOT NULL,
    subject VARCHAR(255) NOT NULL,
    detail_permintaan TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'Pending',
    created_by INT REFERENCES users(id),
    assigned_to INT REFERENCES users(id),
    department VARCHAR(100),
    request_date DATE DEFAULT CURRENT_DATE,
    completed_at TIMESTAMPTZ,
    notes TEXT
);

CREATE TABLE IF NOT EXISTS ticket_issues (
    id SERIAL PRIMARY KEY,
    issue_number VARCHAR(50) UNIQUE NOT NULL,
    subject VARCHAR(255) NOT NULL,
    nama_aset VARCHAR(255),
    department VARCHAR(100),
    deskripsi_gangguan TEXT NOT NULL,
    impact_level VARCHAR(50) DEFAULT 'Low',
    workarought_applied TEXT,
    status VARCHAR(50) DEFAULT 'Open',
    created_by INT REFERENCES users(id),
    assigned_to INT REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_created_by ON tickets(created_by);
CREATE INDEX IF NOT EXISTS idx_tickets_priority ON tickets(priority);
CREATE INDEX IF NOT EXISTS idx_tickets_type ON tickets(ticket_type);
CREATE INDEX IF NOT EXISTS idx_tickets_category ON tickets(category_id);
CREATE INDEX IF NOT EXISTS idx_tickets_assigned ON tickets(assigned_to);
CREATE INDEX IF NOT EXISTS idx_tickets_assigned_technician ON tickets(assigned_technician_id);
CREATE INDEX IF NOT EXISTS idx_tickets_created_at ON tickets(created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tickets_request_ref_unique ON tickets(request_ref);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tickets_tracking_code_unique ON tickets(tracking_code);
CREATE INDEX IF NOT EXISTS idx_tickets_validation_created ON tickets(validation_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_parent ON tickets(parent_ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_comments_ticket ON ticket_comments(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ticket_attachments_ticket ON ticket_attachments(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_activities_ticket ON ticket_activities(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created ON notifications(user_id, is_read, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_validation_summary_user
    ON notifications(user_id) WHERE type = 'ticket_validation_summary';
CREATE INDEX IF NOT EXISTS idx_email_outbox_claim ON email_outbox(status, next_retry_at, id);
CREATE INDEX IF NOT EXISTS idx_email_outbox_ticket ON email_outbox(ticket_id);
CREATE INDEX IF NOT EXISTS idx_faqs_active_sort ON faqs(is_active, sort_order, id);
CREATE INDEX IF NOT EXISTS idx_announcements_public_active ON announcements(is_active, show_on_public, starts_at, ends_at);

ALTER TABLE ticket_attachments ALTER COLUMN uploaded_by DROP NOT NULL;

COMMIT;

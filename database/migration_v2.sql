BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'agent', 'user'));

CREATE TABLE IF NOT EXISTS ticket_categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE tickets ADD COLUMN IF NOT EXISTS ticket_type VARCHAR(20) NOT NULL DEFAULT 'issue';
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS detail_permintaan TEXT;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS nama_aset VARCHAR(255);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS department VARCHAR(100);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS deskripsi_gangguan TEXT;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS category_id INT REFERENCES ticket_categories(id);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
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

ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_status_check;
UPDATE tickets
SET status = CASE status
    WHEN 'Pending' THEN 'Open'
    WHEN 'Completed' THEN 'Resolved'
    WHEN 'Rejected' THEN 'Closed'
    WHEN 'Open' THEN 'Open'
    WHEN 'In Progress' THEN 'In Progress'
    WHEN 'Resolved' THEN 'Resolved'
    WHEN 'Closed' THEN 'Closed'
    ELSE 'Open'
END
WHERE status IS NULL OR status NOT IN ('Open', 'In Progress', 'Resolved', 'Closed');
ALTER TABLE tickets ADD CONSTRAINT tickets_status_check
    CHECK (status IN ('Open', 'In Progress', 'Resolved', 'Closed'));

ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_priority_check;
UPDATE tickets SET priority = 'Medium'
WHERE priority IS NULL OR priority NOT IN ('Low', 'Medium', 'High', 'Critical');
ALTER TABLE tickets ADD CONSTRAINT tickets_priority_check
    CHECK (priority IN ('Low', 'Medium', 'High', 'Critical'));

INSERT INTO tickets
    (ticket_number, ticket_type, subject, description, detail_permintaan,
     department, status, priority, created_by, assigned_to, created_at, due_at)
SELECT request_number, 'request', subject, detail_permintaan, detail_permintaan,
       department,
       CASE status
           WHEN 'Completed' THEN 'Resolved'
           WHEN 'Rejected' THEN 'Closed'
           WHEN 'Pending' THEN 'Open'
           WHEN 'Open' THEN 'Open'
           ELSE 'In Progress'
       END,
       'Medium', created_by, assigned_to,
       COALESCE(request_date::timestamptz, CURRENT_TIMESTAMP),
       COALESCE(request_date::timestamptz, CURRENT_TIMESTAMP) + INTERVAL '24 hours'
FROM ticket_requests
ON CONFLICT (ticket_number) DO NOTHING;

INSERT INTO tickets
    (ticket_number, ticket_type, subject, description, nama_aset, department,
     deskripsi_gangguan, status, priority, created_by, assigned_to, created_at, due_at)
SELECT issue_number, 'issue', subject, deskripsi_gangguan, nama_aset, department,
       deskripsi_gangguan,
       CASE WHEN status IN ('Open', 'In Progress', 'Resolved', 'Closed') THEN status ELSE 'Open' END,
       CASE WHEN impact_level IN ('Low', 'Medium', 'High', 'Critical') THEN impact_level ELSE 'Medium' END,
       created_by, assigned_to, created_at,
       created_at + CASE impact_level
           WHEN 'Critical' THEN INTERVAL '4 hours'
           WHEN 'High' THEN INTERVAL '8 hours'
           WHEN 'Low' THEN INTERVAL '48 hours'
           ELSE INTERVAL '24 hours'
       END
FROM ticket_issues
ON CONFLICT (ticket_number) DO NOTHING;

CREATE TABLE IF NOT EXISTS ticket_comments (
    id BIGSERIAL PRIMARY KEY,
    ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    author_id INT NOT NULL REFERENCES users(id),
    body TEXT NOT NULL CHECK (length(trim(body)) > 0),
    is_internal BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ticket_attachments (
    id UUID PRIMARY KEY,
    ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    comment_id BIGINT REFERENCES ticket_comments(id) ON DELETE SET NULL,
    original_name VARCHAR(255) NOT NULL,
    stored_name VARCHAR(100) NOT NULL UNIQUE,
    mime_type VARCHAR(100) NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
    uploaded_by INT NOT NULL REFERENCES users(id),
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

INSERT INTO ticket_activities (ticket_id, actor_id, action, new_value, note)
SELECT ticket.id, ticket.created_by, 'created', ticket.status, 'Riwayat dimigrasikan'
FROM tickets ticket
WHERE NOT EXISTS (
    SELECT 1 FROM ticket_activities activity
    WHERE activity.ticket_id = ticket.id AND activity.action = 'created'
);

CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_created_by ON tickets(created_by);
CREATE INDEX IF NOT EXISTS idx_tickets_priority ON tickets(priority);
CREATE INDEX IF NOT EXISTS idx_tickets_type ON tickets(ticket_type);
CREATE INDEX IF NOT EXISTS idx_tickets_category ON tickets(category_id);
CREATE INDEX IF NOT EXISTS idx_tickets_assigned ON tickets(assigned_to);
CREATE INDEX IF NOT EXISTS idx_tickets_created_at ON tickets(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ticket_comments_ticket ON ticket_comments(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ticket_attachments_ticket ON ticket_attachments(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_activities_ticket ON ticket_activities(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

COMMIT;

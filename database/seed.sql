BEGIN;

INSERT INTO users (email, password_hash, name, role, department)
VALUES
    ('admin@ptxyz.com', '$2a$10$vtLlPtenWsInDoEwtgwEZuNDK8M.aMo4tqoN467WohVAJLJC1PAPO', 'Administrator PT XYZ', 'admin', 'IT Administration'),
    ('agent@ptxyz.com', '$2a$10$MnjHkol/MzAiBde/5lw/W.tIuUhGmRW7bREzGkIV/f86U/Wkq1sjm', 'Teknisi PT XYZ', 'agent', 'IT Support'),
    ('user@ptxyz.com', '$2a$10$MnjHkol/MzAiBde/5lw/W.tIuUhGmRW7bREzGkIV/f86U/Wkq1sjm', 'User PT XYZ', 'user', 'IT Support')
ON CONFLICT (email) DO NOTHING;

INSERT INTO ticket_categories (name, description)
VALUES
    ('Perangkat Keras', 'Komputer, printer, monitor, dan perangkat fisik lain'),
    ('Akun dan Akses', 'Akun, hak akses, dan autentikasi'),
    ('Jaringan', 'LAN, Wi-Fi, VPN, dan konektivitas'),
    ('Permintaan Layanan', 'Permintaan layanan IT umum')
ON CONFLICT (name) DO NOTHING;

INSERT INTO tickets
    (ticket_number, ticket_type, subject, description, detail_permintaan, nama_aset,
     department, deskripsi_gangguan, status, priority, category_id, created_by,
     assigned_to, due_at, created_at)
SELECT sample.ticket_number, sample.ticket_type, sample.subject, sample.description,
       sample.detail_permintaan, sample.nama_aset, sample.department,
       sample.deskripsi_gangguan, sample.status, sample.priority, category.id,
       creator.id, agent.id, sample.due_at, sample.created_at
FROM (VALUES
    ('TKT-2026-0001', 'request', 'Permintaan akses aplikasi', 'Mohon akses ke aplikasi proyek untuk tim.', 'Mohon akses ke aplikasi proyek untuk tim.', NULL, 'Development', NULL, 'Open', 'Medium', 'Akun dan Akses', 'user@ptxyz.com', 'agent@ptxyz.com', CURRENT_TIMESTAMP + INTERVAL '24 hours', CURRENT_TIMESTAMP),
    ('TKT-2026-0002', 'issue', 'Laptop tidak dapat tersambung Wi-Fi', 'Laptop kantor kehilangan koneksi Wi-Fi.', NULL, 'Laptop Lenovo T14', 'Finance', 'Laptop kantor kehilangan koneksi Wi-Fi.', 'In Progress', 'High', 'Jaringan', 'user@ptxyz.com', 'agent@ptxyz.com', CURRENT_TIMESTAMP + INTERVAL '8 hours', CURRENT_TIMESTAMP)
) AS sample(ticket_number, ticket_type, subject, description, detail_permintaan, nama_aset, department, deskripsi_gangguan, status, priority, category_name, creator_email, agent_email, due_at, created_at)
JOIN users creator ON creator.email = sample.creator_email
JOIN users agent ON agent.email = sample.agent_email
JOIN ticket_categories category ON category.name = sample.category_name
ON CONFLICT (ticket_number) DO NOTHING;

INSERT INTO ticket_comments (ticket_id, author_id, body, is_internal)
SELECT ticket.id, author.id, sample.body, sample.is_internal
FROM (VALUES
    ('TKT-2026-0001', 'user@ptxyz.com', 'Akses diperlukan untuk pekerjaan sprint berikutnya.', FALSE),
    ('TKT-2026-0001', 'agent@ptxyz.com', 'Sedang memeriksa persetujuan akses.', TRUE),
    ('TKT-2026-0002', 'user@ptxyz.com', 'Koneksi terputus sejak pagi ini.', FALSE)
) AS sample(ticket_number, author_email, body, is_internal)
JOIN tickets ticket ON ticket.ticket_number = sample.ticket_number
JOIN users author ON author.email = sample.author_email
WHERE NOT EXISTS (
    SELECT 1 FROM ticket_comments existing
    WHERE existing.ticket_id = ticket.id
      AND existing.author_id = author.id
      AND existing.body = sample.body
);

INSERT INTO ticket_activities (ticket_id, actor_id, action, new_value, is_internal)
SELECT ticket.id, creator.id, 'created', ticket.ticket_status, FALSE
FROM (
    SELECT id, created_by, status AS ticket_status
    FROM tickets
    WHERE ticket_number IN ('TKT-2026-0001', 'TKT-2026-0002')
) ticket
JOIN users creator ON creator.id = ticket.created_by
WHERE NOT EXISTS (
    SELECT 1 FROM ticket_activities activity
    WHERE activity.ticket_id = ticket.id AND activity.action = 'created'
);

COMMIT;

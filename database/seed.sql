BEGIN;

INSERT INTO users (email, password_hash, name, role, department)
VALUES
    ('admin@ptxyz.com', '$2a$10$vtLlPtenWsInDoEwtgwEZuNDK8M.aMo4tqoN467WohVAJLJC1PAPO', 'Administrator PT XYZ', 'admin', 'IT Administration'),
    ('agent@ptxyz.com', '$2a$10$MnjHkol/MzAiBde/5lw/W.tIuUhGmRW7bREzGkIV/f86U/Wkq1sjm', 'Teknisi PT XYZ', 'agent', 'IT Support')
ON CONFLICT (email) DO NOTHING;

INSERT INTO ticket_categories (name, description)
VALUES
    ('Perangkat Keras', 'Komputer, printer, monitor, dan perangkat fisik lain'),
    ('Akun dan Akses', 'Akun, hak akses, dan autentikasi'),
    ('Jaringan', 'LAN, Wi-Fi, VPN, dan konektivitas'),
    ('Permintaan Layanan', 'Permintaan layanan IT umum')
ON CONFLICT (name) DO NOTHING;

INSERT INTO faqs (category, question, answer, sort_order)
VALUES
    ('Jaringan', 'Laptop tidak tersambung ke Wi-Fi, apa yang harus dilakukan?', 'Pastikan Wi-Fi perangkat aktif, pilih jaringan kantor yang benar, lalu coba putuskan dan sambungkan kembali. Jika masih gagal, catat pesan error dan buat tiket issue dengan nama aset laptop.', 10),
    ('Akun dan Akses', 'Bagaimana meminta akses atau mereset akses aplikasi?', 'Ajukan tiket request melalui menu Buat Tiket. Sebutkan nama aplikasi, akun yang digunakan, akses yang dibutuhkan, dan alasan pekerjaan. Jangan pernah mengirim kata sandi melalui tiket.', 20),
    ('Perangkat Lunak', 'Bagaimana mengajukan instalasi software?', 'Buat tiket request dan cantumkan nama serta versi software, perangkat tujuan, kebutuhan pekerjaan, dan persetujuan yang diperlukan. Tim IT akan memeriksa lisensi dan kebijakan instalasi.', 30),
    ('Perangkat Keras', 'Printer atau perangkat kantor mengalami kendala, bagaimana melaporkannya?', 'Periksa daya dan sambungan dasar terlebih dahulu. Jika masalah berlanjut, buat tiket issue berisi nama aset/lokasi, gejala, pesan error, dan waktu mulai kendala.', 40),
    ('Jaringan', 'VPN kantor gagal terhubung, apa yang perlu dicoba?', 'Pastikan koneksi internet tersedia dan gunakan aplikasi VPN kantor yang benar. Catat pesan error serta waktu kejadian; jangan kirim kata sandi atau kode autentikasi. Jika belum teratasi, buat tiket issue.', 50),
    ('Status Tiket', 'Apa arti status Open, In Progress, Resolved, dan Closed?', 'Open berarti tiket baru menunggu antrean. In Progress berarti teknisi sedang mengerjakan. Resolved berarti solusi telah diberikan dan menunggu konfirmasi pemohon. Closed berarti penanganan tiket telah selesai.', 60)
ON CONFLICT (category, question) DO NOTHING;

INSERT INTO tickets
    (ticket_number, ticket_type, subject, description, detail_permintaan, nama_aset,
     department, deskripsi_gangguan, status, priority, category_id, created_by,
     assigned_to, due_at, created_at, validation_status)
SELECT sample.ticket_number, sample.ticket_type, sample.subject, sample.description,
       sample.detail_permintaan, sample.nama_aset, sample.department,
       sample.deskripsi_gangguan, sample.status, sample.priority, category.id,
       creator.id, agent.id, sample.due_at, sample.created_at, 'approved'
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
    ('TKT-2026-0001', 'agent@ptxyz.com', 'Sedang memeriksa persetujuan akses.', TRUE)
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

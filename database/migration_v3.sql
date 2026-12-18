BEGIN;

CREATE TABLE IF NOT EXISTS notifications (
    id BIGSERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    title VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(40) NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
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

CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created
    ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_faqs_active_sort
    ON faqs(is_active, sort_order, id);

INSERT INTO faqs (category, question, answer, sort_order)
VALUES
    ('Jaringan', 'Laptop tidak tersambung ke Wi-Fi, apa yang harus dilakukan?', 'Pastikan Wi-Fi perangkat aktif, pilih jaringan kantor yang benar, lalu coba putuskan dan sambungkan kembali. Jika masih gagal, catat pesan error dan buat tiket issue dengan nama aset laptop.', 10),
    ('Akun dan Akses', 'Bagaimana meminta akses atau mereset akses aplikasi?', 'Ajukan tiket request melalui menu Buat Tiket. Sebutkan nama aplikasi, akun yang digunakan, akses yang dibutuhkan, dan alasan pekerjaan. Jangan pernah mengirim kata sandi melalui tiket.', 20),
    ('Perangkat Lunak', 'Bagaimana mengajukan instalasi software?', 'Buat tiket request dan cantumkan nama serta versi software, perangkat tujuan, kebutuhan pekerjaan, dan persetujuan yang diperlukan. Tim IT akan memeriksa lisensi dan kebijakan instalasi.', 30),
    ('Perangkat Keras', 'Printer atau perangkat kantor mengalami kendala, bagaimana melaporkannya?', 'Periksa daya dan sambungan dasar terlebih dahulu. Jika masalah berlanjut, buat tiket issue berisi nama aset/lokasi, gejala, pesan error, dan waktu mulai kendala.', 40),
    ('Jaringan', 'VPN kantor gagal terhubung, apa yang perlu dicoba?', 'Pastikan koneksi internet tersedia dan gunakan aplikasi VPN kantor yang benar. Catat pesan error serta waktu kejadian; jangan kirim kata sandi atau kode autentikasi. Jika belum teratasi, buat tiket issue.', 50),
    ('Status Tiket', 'Apa arti status Open, In Progress, Resolved, dan Closed?', 'Open berarti tiket baru menunggu antrean. In Progress berarti teknisi sedang mengerjakan. Resolved berarti solusi telah diberikan dan menunggu konfirmasi pemohon. Closed berarti penanganan tiket telah selesai.', 60)
ON CONFLICT (category, question) DO NOTHING;

COMMIT;

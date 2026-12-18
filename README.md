# Sistem Informasi Ticketing Helpdesk IT — PT XYZ

Aplikasi ticketing berbasis React/Vite, Express, dan PostgreSQL. Request dan issue memakai satu alur tiket dengan status awal `Open`. Aplikasi menyediakan role `user`, `agent`, dan `admin`, komentar/internal note, lampiran privat, activity timeline, kategori, assignment, SLA, dan laporan Excel.

## Prasyarat

- Node.js 18+ dan npm
- PostgreSQL 13+
- `psql` tersedia di terminal untuk menjalankan skrip SQL

## PostgreSQL

Pastikan service PostgreSQL aktif. Dari root project, buat database lokal:

```powershell
psql -U postgres -c "CREATE DATABASE ticketing_system;"
```

Untuk database baru, buat schema lalu data demo:

```powershell
psql -U postgres -d ticketing_system -f database/schema.sql
psql -U postgres -d ticketing_system -f database/seed.sql
```

Untuk database lama yang sudah berisi data, **backup terlebih dahulu**, lalu jalankan migrasi additive yang belum diterapkan (jangan menghapus atau membuat ulang database). Database yang sudah menggunakan schema v2 cukup menjalankan `migration_v3.sql`:

```powershell
pg_dump -U postgres -d ticketing_system -Fc -f ticketing_system-before-v2.dump
# Jalankan ini hanya jika migrasi v2 belum pernah diterapkan:
psql -U postgres -d ticketing_system -f database/migration_v2.sql
# Migrasi v3 diperlukan untuk database lama:
psql -U postgres -d ticketing_system -f database/migration_v3.sql
psql -U postgres -d ticketing_system -f database/migration_v4.sql
psql -U postgres -d ticketing_system -f database/seed.sql
```

`migration_v2.sql` menambahkan struktur tiket gabungan dan menyalin tiket request/issue lama ke tabel `tickets`. `migration_v3.sql` menambahkan notifikasi dan FAQ. `migration_v4.sql` menambahkan validasi pengajuan publik, referensi pengajuan, serta kode pelacakan. Migrasi ini mempertahankan data lama sebagai tiket `approved` dan tidak menjalankan `DROP TABLE`; seed FAQ memakai konflik unik agar dapat dijalankan ulang tanpa duplikasi.

## Backend API

Jika file konfigurasi lokal belum ada, salin template tanpa menimpa `.env` yang sudah tersedia:

```powershell
if (-not (Test-Path backend\.env)) { Copy-Item backend\.env.example backend\.env }
```

Atur nilai di `backend\.env` sesuai instalasi PostgreSQL dan ganti `JWT_SECRET` dengan secret acak unik yang panjangnya minimal 32 karakter. Variabel yang dipakai:

| Variabel | Kegunaan |
| --- | --- |
| `DB_HOST`, `DB_PORT` | Host dan port PostgreSQL |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Database dan kredensial PostgreSQL |
| `JWT_SECRET`, `JWT_EXPIRE` | Penandatanganan dan masa berlaku token |
| `FRONTEND_URL` | Origin frontend yang diizinkan CORS |
| `UPLOAD_DIR` | Penyimpanan lampiran privat (default `./uploads`) |
| `PORT`, `NODE_ENV` | Port dan mode backend |

Kemudian jalankan:

```powershell
Set-Location backend
npm install
npm run dev
```

API berjalan pada `http://localhost:3001`; health check tersedia di `/api/health`. Lampiran disimpan di direktori backend dan hanya dapat diunduh melalui endpoint terautentikasi/terotorisasi. Jangan sajikan `UPLOAD_DIR` sebagai direktori static.

Endpoint utama:

- Auth: `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/change-password`
- Tickets: `/api/tickets` (filter dan pagination), `/api/tickets/:id`, `/api/tickets/:id/comments`, `/api/tickets/:id/activity`, `/api/tickets/:id/attachments`
- Upload tiket request/issue: `POST /api/tickets` dengan `ticket_type=request` atau `ticket_type=issue` (multipart); endpoint alias `/api/tickets/requests` dan `/api/tickets/issues` juga tersedia
- Notifikasi: `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all` (setiap akun hanya mengakses notifikasinya sendiri)
- Pusat bantuan: `GET /api/faqs` dengan query opsional `search` dan `category`
- Publik tanpa login: `GET /api/public/categories`, `GET /api/public/faqs`, `POST /api/public/tickets`, `GET /api/public/tickets/track`, dan `GET /api/public/tickets/track/stream` (SSE)
- Validasi admin: `GET /api/admin/ticket-validations?status=pending|approved|rejected`, `PATCH /api/admin/ticket-validations/:id/approve`, dan `PATCH /api/admin/ticket-validations/:id/reject`
- Admin/agent: assignment, perubahan status/prioritas, daftar agent; admin mengelola user dan kategori
- Reports (admin): `/api/reports/tickets`, `/api/reports/statistics`, `/api/reports/export`

Login dibatasi 10 percobaan per 15 menit. Lampiran dibatasi 5 MB dan hanya menerima PNG, JPG, WEBP, atau PDF; tipe file diperiksa dari ekstensi, MIME, dan signature isi.

## Frontend

Buka terminal kedua dari root project:

```powershell
Set-Location frontend
npm install
npm run dev
```

Buka `http://localhost:5173`. Vite meneruskan request `/api` ke backend lokal di port 3001. Untuk mengecek build produksi:

```powershell
npm run build
```

## Akun demo

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@ptxyz.com` | `admin123` |
| Agent | `agent@ptxyz.com` | `user123` |
| User | `user@ptxyz.com` | `user123` |

Akun ini hanya untuk development/demo. Ganti password dan kredensial/secret sebelum deployment. Registrasi publik hanya dapat membuat akun `user`; admin dapat membuat user atau mempromosikannya ke role `agent`.

## Dependency tambahan

Backend memakai `multer` untuk unggah file dan `express-rate-limit` untuk pembatasan login. Dependency `pg` menyediakan driver PostgreSQL dan `exceljs` digunakan untuk export `.xlsx`; seluruh dependency tercatat dalam `package.json` dan lockfile masing-masing aplikasi.

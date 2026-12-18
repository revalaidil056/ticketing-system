const db = require('../config/db');
const categoryModel = require('../models/categoryModel');
const { storeAttachment, removeTemporaryUpload } = require('../utils/attachment');
const { generateRequestRef } = require('../utils/tracking');
const { notifyUsers } = require('../utils/notificationService');
const { subscribeToTicket } = require('../utils/ticketEvents');

function publicTicketQuery() {
  return `SELECT t.id, t.ticket_number, t.subject, t.ticket_type, t.description,
                 t.detail_permintaan, t.deskripsi_gangguan, t.status, t.priority,
                 t.due_at, t.updated_at, t.created_at, category.name AS category_name,
                 COALESCE(tech.name, assignee.name, 'Menunggu penugasan') AS assigned_name
          FROM tickets t
          LEFT JOIN ticket_categories category ON category.id = t.category_id
          LEFT JOIN users assignee ON assignee.id = t.assigned_to
          LEFT JOIN technicians tech ON tech.id = t.assigned_technician_id
            OR (t.assigned_technician_id IS NULL AND tech.user_id = t.assigned_to)
          WHERE t.ticket_number = $1 AND t.tracking_code = $2
            AND t.validation_status = 'approved'`;
}

async function loadPublicTicket(ticket, code) {
  const found = await db.query(publicTicketQuery(), [ticket, code]);
  const row = found.rows[0];
  if (!row) return null;
  const [comments, activities] = await Promise.all([
    db.query(
      `SELECT c.id, c.body AS text, c.created_at, u.name AS author_name, 'comment' AS kind
       FROM ticket_comments c LEFT JOIN users u ON u.id = c.author_id
       WHERE c.ticket_id = $1 AND c.is_internal = FALSE
       ORDER BY c.created_at, c.id`,
      [row.id]
    ),
    db.query(
      `SELECT a.id, a.action, a.old_value, a.new_value, a.created_at,
              u.name AS actor_name, 'activity' AS kind
       FROM ticket_activities a LEFT JOIN users u ON u.id = a.actor_id
       WHERE a.ticket_id = $1 AND a.is_internal = FALSE
         AND a.action IN ('created', 'status_changed', 'reopened', 'assignment_changed')
       ORDER BY a.created_at, a.id`,
      [row.id]
    )
  ]);
  return {
    ticket_number: row.ticket_number,
    subject: row.subject,
    type: row.ticket_type,
    category: row.category_name,
    status: row.status,
    assignee: row.assigned_name,
    due_at: row.due_at,
    updated_at: row.updated_at,
    description: row.detail_permintaan || row.deskripsi_gangguan || row.description || '',
    activities: [...comments.rows, ...activities.rows]
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || String(a.id).localeCompare(String(b.id)))
  };
}

exports.categories = async (req, res) => {
  try {
    const categories = await categoryModel.listCategories(false);
    res.json({ success: true, data: categories.map(({ id, name, description }) => ({ id, name, description })) });
  } catch (error) {
    console.error('Error listing public categories:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil kategori tiket' });
  }
};

exports.faqs = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, category, question, answer FROM faqs
       WHERE is_active = TRUE ORDER BY sort_order, id`
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Error listing public FAQs:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil panduan bantuan' });
  }
};

exports.announcements = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, title, message, severity FROM announcements
       WHERE is_active = TRUE AND show_on_public = TRUE
         AND (starts_at IS NULL OR starts_at <= CURRENT_TIMESTAMP)
         AND (ends_at IS NULL OR ends_at >= CURRENT_TIMESTAMP)
       ORDER BY CASE severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END,
                created_at DESC`
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Error listing public announcements:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil pengumuman' });
  }
};

exports.submitTicket = async (req, res) => {
  const {
    reporter_name, reporter_email, reporter_department, reporter_contact,
    type, category_id, subject, description, website
  } = req.body;
  const required = [reporter_name, reporter_email, reporter_department, type, category_id, subject, description];
  const invalid = required.some((value) => typeof value !== 'string' || !value.trim());
  if (website) {
    await removeTemporaryUpload(req.file).catch((error) => console.error('Upload cleanup error:', error.message));
    return res.status(400).json({ success: false, message: 'Pengajuan tidak dapat diproses' });
  }
  if (invalid || !['request', 'issue'].includes(type) || !/^\d+$/.test(String(category_id)) ||
      reporter_name.length > 255 || reporter_email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporter_email) ||
      reporter_department.length > 100 || (reporter_contact && reporter_contact.length > 100) ||
      (reporter_contact !== undefined && typeof reporter_contact !== 'string') ||
      subject.length > 255 || description.length > 10000) {
    await removeTemporaryUpload(req.file).catch((error) => console.error('Upload cleanup error:', error.message));
    return res.status(400).json({ success: false, message: 'Lengkapi data wajib dan pastikan formatnya benar' });
  }

  try {
    const created = await db.transaction(async (client) => {
      const category = await categoryModel.getActiveCategory(Number(category_id), client);
      if (!category) {
        const error = new Error('Kategori tidak tersedia');
        error.status = 400;
        throw error;
      }
      const allocated = await client.query("SELECT nextval(pg_get_serial_sequence('tickets', 'id')) AS id");
      const id = Number(allocated.rows[0].id);
      const year = new Date().getFullYear();
      const ticketNumber = `TKT-${year}-${String(id).padStart(4, '0')}`;
      const priority = 'Medium';
      let inserted;
      for (let attempt = 0; attempt < 10 && !inserted; attempt += 1) {
        const requestRef = generateRequestRef(year);
        const result = await client.query(
          `INSERT INTO tickets
             (id, ticket_number, request_ref, ticket_type, subject, description,
              detail_permintaan, deskripsi_gangguan, department, category_id,
              status, priority, created_by, due_at, validation_status, reporter_name,
              reporter_email, reporter_department, reporter_contact, submitted_ip)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'Open', $11,
                   NULL, NULL, 'pending', $12, $13, $14, $15, $16)
           ON CONFLICT (request_ref) DO NOTHING
           RETURNING id, request_ref`,
          [
            id, ticketNumber, requestRef, type, subject.trim(), description.trim(),
            type === 'request' ? description.trim() : null,
            type === 'issue' ? description.trim() : null,
            reporter_department.trim(), category.id, priority, reporter_name.trim(),
            reporter_email.trim().toLowerCase(), reporter_department.trim(),
            reporter_contact?.trim() || null, req.ip
          ]
        );
        inserted = result.rows[0];
      }
      if (!inserted) throw new Error('Gagal membuat referensi pengajuan unik');
      if (req.file) {
        await storeAttachment(client, { file: req.file, ticketId: inserted.id, uploadedBy: null });
      }
      const admins = await client.query("SELECT id FROM users WHERE role = 'admin' AND is_active = TRUE");
      return { ...inserted, adminIds: admins.rows.map((admin) => admin.id) };
    });
    await notifyUsers(created.adminIds, {
      ticketId: created.id,
      title: 'Pengajuan tiket publik baru',
      message: `${created.request_ref}: pengajuan baru menunggu validasi.`,
      type: 'ticket_validation'
    });
    res.status(201).json({
      success: true,
      data: { request_ref: created.request_ref },
      message: 'Pengajuan diterima dan sedang menunggu validasi Admin.'
    });
  } catch (error) {
    await removeTemporaryUpload(req.file).catch((cleanupError) => console.error('Upload cleanup error:', cleanupError.message));
    console.error('Error creating public ticket:', error.message);
    res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : 'Gagal mengirim pengajuan tiket'
    });
  }
};

exports.trackTicket = async (req, res) => {
  const { ticket, code } = req.query;
  if (typeof ticket !== 'string' || typeof code !== 'string' || ticket.length > 50 || code.length > 20) {
    return res.status(400).json({ success: false, message: 'Nomor tiket atau kode lacak tidak valid' });
  }
  try {
    const data = await loadPublicTicket(ticket, code);
    if (!data) return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan atau kode lacak tidak cocok' });
    res.json({ success: true, data });
  } catch (error) {
    console.error('Error tracking public ticket:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil status tiket' });
  }
};

exports.trackStream = async (req, res) => {
  const { ticket, code } = req.query;
  if (typeof ticket !== 'string' || typeof code !== 'string' || ticket.length > 50 || code.length > 20) {
    return res.status(400).json({ success: false, message: 'Nomor tiket atau kode lacak tidak valid' });
  }
  let ticketRow;
  try {
    const result = await db.query(
      `SELECT id FROM tickets WHERE ticket_number = $1 AND tracking_code = $2
       AND validation_status = 'approved'`,
      [ticket, code]
    );
    ticketRow = result.rows[0];
    if (!ticketRow) return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan atau kode lacak tidak cocok' });
    res.status(200);
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.flushHeaders();
    const sendUpdate = async () => {
      try {
        const data = await loadPublicTicket(ticket, code);
        if (data && !res.writableEnded) res.write(`event: ticket\ndata: ${JSON.stringify(data)}\n\n`);
      } catch (error) {
        console.error('Error sending public ticket update:', error.message);
      }
    };
    const unsubscribe = subscribeToTicket(ticketRow.id, sendUpdate);
    const heartbeat = setInterval(() => {
      if (!res.writableEnded) res.write(': heartbeat\n\n');
    }, 25000);
    res.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
    await sendUpdate();
  } catch (error) {
    console.error('Error opening public ticket stream:', error.message);
    if (!res.headersSent) res.status(500).json({ success: false, message: 'Gagal membuka koneksi real-time' });
    else res.end();
  }
};

exports.publicTicketQuery = publicTicketQuery;

const db = require('../config/db');
const path = require('path');
const categoryModel = require('../models/categoryModel');
const { storeAttachment, removeTemporaryUpload, getStoredFilePath } = require('../utils/attachment');
const { uploadDirectory } = require('../middleware/uploadMiddleware');
const { generateRequestRef } = require('../utils/tracking');
const { notifyPendingValidationSummary, notifyReporterReply } = require('../utils/notificationService');
const { publishTicketUpdate, subscribeToTicket } = require('../utils/ticketEvents');

function publicTicketQuery() {
  return `SELECT t.id, t.ticket_number, t.subject, t.ticket_type, t.description,
                 t.detail_permintaan, t.deskripsi_gangguan, t.nama_aset, t.department,
                 t.category_id, t.status, t.priority, t.due_at, t.updated_at, t.created_at,
                 category.name AS category_name, parent_t.ticket_number AS parent_ticket_number,
                 COALESCE(tech.name, u.name, 'Menunggu penugasan') AS assigned_name
          FROM tickets t
          LEFT JOIN ticket_categories category ON category.id = t.category_id
          LEFT JOIN users u ON u.id = t.assigned_to
          LEFT JOIN technicians tech ON tech.id = t.assigned_technician_id
            OR (t.assigned_technician_id IS NULL AND tech.user_id = t.assigned_to)
          LEFT JOIN tickets parent_t ON parent_t.id = t.parent_ticket_id
          WHERE t.ticket_number = $1 AND t.tracking_code = $2
            AND t.validation_status = 'approved'`;
}

async function findApprovedTicket(client, ticketNumber, trackingCode, forUpdate = false) {
  if (typeof ticketNumber !== 'string' || typeof trackingCode !== 'string' ||
      !ticketNumber.trim() || !trackingCode.trim() ||
      ticketNumber.trim().length > 50 || trackingCode.trim().length > 20) return null;
  const result = await client.query(
    `SELECT t.id, t.ticket_number, t.status, t.validation_status,
            t.assigned_to, t.assigned_technician_id, t.reporter_name
     FROM tickets t
     WHERE t.ticket_number = $1 AND t.tracking_code = $2
       AND t.validation_status = 'approved'
     ${forUpdate ? 'FOR UPDATE OF t' : ''}`,
    [ticketNumber.trim(), trackingCode.trim()]
  );
  return result.rows[0] || null;
}

async function loadPublicTicket(ticket, code) {
  const validTicket = await findApprovedTicket(db, ticket, code);
  if (!validTicket) return null;
  const found = await db.query(publicTicketQuery(), [ticket.trim(), code.trim()]);
  const row = found.rows[0];
  if (!row) return null;
  const [comments, activities, attachments] = await Promise.all([
    db.query(
      `SELECT tc.id, tc.body AS text, tc.created_at, tc.author_type,
              COALESCE(u.name, tc.author_name, 'Pelapor') AS author_name, 'comment' AS kind
       FROM ticket_comments tc LEFT JOIN users u ON u.id = tc.author_id
       WHERE tc.ticket_id = $1 AND tc.is_internal = FALSE
       ORDER BY tc.created_at, tc.id`,
      [row.id]
    ),
    db.query(
      `SELECT a.id, a.action, a.old_value, a.new_value, a.created_at,
              COALESCE(u.name, 'Tim Helpdesk IT') AS actor_name, 'activity' AS kind
       FROM ticket_activities a LEFT JOIN users u ON u.id = a.actor_id
       WHERE a.ticket_id = $1 AND a.is_internal = FALSE
         AND a.action IN ('created', 'status_changed', 'reopened', 'assignment_changed')
       ORDER BY a.created_at, a.id`,
      [row.id]
    ),
    db.query(
      `SELECT attachment.id, attachment.comment_id, attachment.original_name,
              attachment.mime_type, attachment.size_bytes
       FROM ticket_attachments attachment
       INNER JOIN ticket_comments comment ON comment.id = attachment.comment_id
       WHERE attachment.ticket_id = $1 AND comment.ticket_id = $1
         AND comment.is_internal = FALSE
       ORDER BY attachment.created_at, attachment.id`,
      [row.id]
    )
  ]);
  const attachmentsByComment = new Map();
  for (const attachment of attachments.rows) {
    const items = attachmentsByComment.get(String(attachment.comment_id)) || [];
    items.push({
      id: attachment.id,
      original_name: attachment.original_name,
      mime_type: attachment.mime_type,
      file_size: attachment.size_bytes,
      is_image: ['image/png', 'image/jpeg', 'image/webp'].includes(attachment.mime_type)
    });
    attachmentsByComment.set(String(attachment.comment_id), items);
  }
  const publicComments = comments.rows.map((comment) => ({
    ...comment,
    attachments: attachmentsByComment.get(String(comment.id)) || []
  }));
  return {
    ticket_number: row.ticket_number,
    subject: row.subject,
    type: row.ticket_type,
    category: row.category_name,
    status: row.status,
    assignee: row.assigned_name,
    parent_ticket_number: row.parent_ticket_number,
    category_id: row.category_id,
    nama_aset: row.nama_aset,
    department: row.department,
    due_at: row.due_at,
    updated_at: row.updated_at,
    description: row.detail_permintaan || row.deskripsi_gangguan || row.description || '',
    activities: [...publicComments, ...activities.rows]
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
    type, category_id, subject, description, nama_aset,
    parent_ticket_number, parent_tracking_code, website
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
      subject.length > 255 || description.length > 10000 ||
      (nama_aset !== undefined && (typeof nama_aset !== 'string' || nama_aset.length > 255))) {
    await removeTemporaryUpload(req.file).catch((error) => console.error('Upload cleanup error:', error.message));
    return res.status(400).json({ success: false, message: 'Lengkapi data wajib dan pastikan formatnya benar' });
  }
  const parentFieldsProvided = parent_ticket_number !== undefined || parent_tracking_code !== undefined;
  const parentNumber = typeof parent_ticket_number === 'string' ? parent_ticket_number.trim() : '';
  const parentCode = typeof parent_tracking_code === 'string' ? parent_tracking_code.trim() : '';
  if ((parentFieldsProvided && (!parentNumber || !parentCode)) ||
      (parentNumber && (parentNumber.length > 50 || parentCode.length > 20))) {
    await removeTemporaryUpload(req.file).catch((error) => console.error('Upload cleanup error:', error.message));
    return res.status(400).json({ success: false, message: 'Tautan tiket induk tidak valid' });
  }

  try {
    const created = await db.transaction(async (client) => {
      let parentTicketId = null;
      if (parentNumber) {
        const parent = await findApprovedTicket(client, parentNumber, parentCode, true);
        if (!parent || parent.status !== 'Closed') {
          const error = new Error('Tiket induk tidak valid atau belum berstatus Closed');
          error.status = 400;
          throw error;
        }
        const pendingFollowUp = await client.query(
          `SELECT 1 FROM tickets
           WHERE parent_ticket_id = $1
             AND validation_status = 'pending'
           LIMIT 1`,
          [parent.id]
        );
        if (pendingFollowUp.rows.length > 0) {
          const error = new Error('Laporan lanjutan untuk tiket ini sedang menunggu validasi. Mohon tunggu hingga ditinjau Admin.');
          error.status = 409;
          throw error;
        }
        parentTicketId = parent.id;
      }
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
              nama_aset, parent_ticket_id, status, priority, created_by, due_at, validation_status, reporter_name,
              reporter_email, reporter_department, reporter_contact, submitted_ip)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'Open', $13,
                   NULL, NULL, 'pending', $14, $15, $16, $17, $18)
           ON CONFLICT (request_ref) DO NOTHING
           RETURNING id, request_ref`,
          [
            id, ticketNumber, requestRef, type, subject.trim(), description.trim(),
            type === 'request' ? description.trim() : null,
            type === 'issue' ? description.trim() : null,
            reporter_department.trim(), category.id, nama_aset?.trim() || null, parentTicketId,
            priority, reporter_name.trim(),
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
      return inserted;
    });
    await notifyPendingValidationSummary();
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

exports.createPublicComment = async (req, res) => {
  const { ticket_number, tracking_code, body: rawBody } = req.body || {};
  const body = typeof rawBody === 'string' ? rawBody.trim() : '';
  if (body.length < 2 || body.length > 1000) {
    return res.status(400).json({ success: false, message: 'Balasan wajib 2 sampai 1.000 karakter' });
  }
  try {
    const outcome = await db.transaction(async (client) => {
      const ticket = await findApprovedTicket(client, ticket_number, tracking_code, true);
      if (!ticket) return { status: 'not_found' };
      if (ticket.status === 'Closed') return { status: 'closed' };
      const inserted = await client.query(
        `INSERT INTO ticket_comments
           (ticket_id, author_id, author_type, author_name, body, is_internal)
         VALUES ($1, NULL, 'reporter', COALESCE(NULLIF($3, ''), 'Pelapor'), $2, FALSE)
         RETURNING id, ticket_id, body AS text, author_type, author_name, created_at, 'comment'::text AS kind`,
        [ticket.id, body, ticket.reporter_name]
      );
      return {
        status: 'created',
        ticketId: ticket.id,
        comment: inserted.rows[0],
        ticketNumber: ticket.ticket_number,
        reporterName: ticket.reporter_name,
        assignedTo: ticket.assigned_to
      };
    });
    if (outcome.status === 'not_found') {
      return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan atau kode lacak tidak cocok' });
    }
    if (outcome.status === 'closed') {
      return res.status(409).json({ success: false, message: 'Tiket sudah ditutup dan tidak menerima balasan baru' });
    }
    await notifyReporterReply(outcome);
    publishTicketUpdate(outcome.ticketId, { type: 'reporter_reply', needs_reply: true });
    res.status(201).json({ success: true, data: outcome.comment });
  } catch (error) {
    console.error('Error creating public ticket comment:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengirim balasan tiket' });
  }
};

exports.confirmPublicTicket = async (req, res) => {
  const { ticket_number, tracking_code, action } = req.body || {};
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
  if (!['close', 'not_resolved'].includes(action)) {
    return res.status(400).json({ success: false, message: 'Aksi konfirmasi tidak valid' });
  }
  if (action === 'not_resolved' && (note.length < 10 || note.length > 1000)) {
    return res.status(400).json({ success: false, message: 'Catatan wajib 10 sampai 1.000 karakter' });
  }
  try {
    const outcome = await db.transaction(async (client) => {
      const ticket = await findApprovedTicket(client, ticket_number, tracking_code, true);
      if (!ticket) return { status: 'not_found' };
      if (ticket.status !== 'Resolved') return { status: 'not_resolved_state' };
      if (action === 'close') {
        await client.query(
          `UPDATE tickets SET status = 'Closed', closed_at = NOW(), updated_at = NOW()
           WHERE id = $1`,
          [ticket.id]
        );
        await client.query(
          `INSERT INTO ticket_activities
             (ticket_id, actor_id, action, old_value, new_value, note, is_internal)
           VALUES ($1, NULL, 'status_changed', 'Resolved', 'Closed',
                   'Pelapor mengonfirmasi tiket sudah beres', FALSE)`,
          [ticket.id]
        );
        return { status: 'updated', ticketId: ticket.id, needsReply: false };
      }

      const technician = await client.query(
        `SELECT id, is_active FROM technicians
         WHERE id = $1 OR ($2::int IS NOT NULL AND user_id = $2)
         ORDER BY CASE WHEN id = $1 THEN 0 ELSE 1 END
         LIMIT 1`,
        [ticket.assigned_technician_id, ticket.assigned_to]
      );
      const clearAssignment = Boolean(technician.rows[0] && !technician.rows[0].is_active);
      await client.query(
        `UPDATE tickets
         SET status = 'In Progress', resolved_at = NULL,
             assigned_technician_id = CASE WHEN $2 THEN NULL ELSE assigned_technician_id END,
             assigned_to = CASE WHEN $2 THEN NULL ELSE assigned_to END,
             updated_at = NOW()
         WHERE id = $1`,
        [ticket.id, clearAssignment]
      );
      await client.query(
        `INSERT INTO ticket_comments
           (ticket_id, author_id, author_type, author_name, body, is_internal)
         VALUES ($1, NULL, 'reporter', COALESCE(NULLIF($3, ''), 'Pelapor'), $2, FALSE)`,
        [ticket.id, note, ticket.reporter_name]
      );
      await client.query(
        `INSERT INTO ticket_activities
           (ticket_id, actor_id, action, old_value, new_value, note, is_internal)
         VALUES ($1, NULL, 'reopened', 'Resolved', 'In Progress',
                 'Pelapor mengonfirmasi masalah belum terselesaikan', FALSE)`,
        [ticket.id]
      );
      return {
        status: 'updated',
        ticketId: ticket.id,
        needsReply: true,
        ticketNumber: ticket.ticket_number,
        reporterName: ticket.reporter_name,
        assignedTo: ticket.assigned_to
      };
    });
    if (outcome.status === 'not_found') {
      return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan atau kode lacak tidak cocok' });
    }
    if (outcome.status === 'not_resolved_state') {
      return res.status(409).json({ success: false, message: 'Konfirmasi hanya tersedia saat status tiket Resolved' });
    }
    if (action === 'not_resolved') await notifyReporterReply(outcome);
    publishTicketUpdate(outcome.ticketId, {
      type: action === 'not_resolved' ? 'reporter_reply' : 'ticket_updated',
      needs_reply: outcome.needsReply
    });
    const data = await loadPublicTicket(ticket_number, tracking_code);
    res.json({ success: true, data });
  } catch (error) {
    console.error('Error confirming public ticket status:', error.message);
    res.status(500).json({ success: false, message: 'Gagal memperbarui konfirmasi tiket' });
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

exports.downloadPublicAttachment = async (req, res) => {
  const { ticket, code, download } = req.query;
  if (typeof ticket !== 'string' || typeof code !== 'string' ||
      ticket.length > 50 || code.length > 20 ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(req.params.attachmentId)) {
    return res.status(400).json({ success: false, message: 'Permintaan lampiran tidak valid' });
  }
  try {
    const approvedTicket = await findApprovedTicket(db, ticket, code);
    if (!approvedTicket) return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan atau kode lacak tidak cocok' });
    const result = await db.query(
      `SELECT attachment.id, attachment.stored_name, attachment.original_name, attachment.mime_type
       FROM ticket_attachments attachment
       INNER JOIN ticket_comments comment
         ON comment.id = attachment.comment_id AND comment.ticket_id = attachment.ticket_id
       WHERE attachment.id = $1 AND attachment.ticket_id = $2
         AND comment.is_internal = FALSE`,
      [req.params.attachmentId, approvedTicket.id]
    );
    const attachment = result.rows[0];
    if (!attachment) return res.status(404).json({ success: false, message: 'Lampiran tidak ditemukan' });
    const filePath = path.resolve(getStoredFilePath(attachment.stored_name));
    const uploadRoot = path.resolve(uploadDirectory);
    const relativePath = path.relative(uploadRoot, filePath);
    if (!relativePath || relativePath.startsWith(`..${path.sep}`) || relativePath === '..' || path.isAbsolute(relativePath)) {
      return res.status(404).json({ success: false, message: 'Lampiran tidak ditemukan' });
    }
    const safeName = path.basename(String(attachment.original_name || 'lampiran').replace(/[\\/]/g, '/'))
      .replace(/[\u0000-\u001f\u007f"]/g, '_') || 'lampiran';
    const encodedName = encodeURIComponent(safeName).replace(/[!'()*]/g, (char) =>
      `%${char.charCodeAt(0).toString(16).toUpperCase()}`
    );
    const downloadRequested = download === '1' || (Array.isArray(download) && download.includes('1'));
    const canPreview = ['image/png', 'image/jpeg', 'image/webp'].includes(attachment.mime_type) && !downloadRequested;
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'Content-Type': attachment.mime_type,
      'Content-Disposition': canPreview ? 'inline' : `attachment; filename*=UTF-8''${encodedName}`
    });
    res.sendFile(filePath, (error) => {
      if (error && !res.headersSent) {
        console.error('Error sending public ticket attachment:', error.message);
        res.status(error.code === 'ENOENT' ? 404 : 500).json({ success: false, message: 'File lampiran tidak tersedia' });
      } else if (error) {
        res.destroy(error);
      }
    });
  } catch (error) {
    console.error('Error downloading public ticket attachment:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengunduh lampiran' });
  }
};

exports.trackStream = async (req, res) => {
  const { ticket, code } = req.query;
  if (typeof ticket !== 'string' || typeof code !== 'string' || ticket.length > 50 || code.length > 20) {
    return res.status(400).json({ success: false, message: 'Nomor tiket atau kode lacak tidak valid' });
  }
  let ticketRow;
  try {
    ticketRow = await findApprovedTicket(db, ticket, code);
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

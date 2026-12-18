const path = require('path');
const db = require('../config/db');
const { writeAuditLog } = require('../utils/auditLog');
const { generateTrackingCode } = require('../utils/tracking');
const { notifyUsers } = require('../utils/notificationService');
const { getStoredFilePath } = require('../utils/attachment');

const slaHours = { Low: 48, Medium: 24, High: 8, Critical: 4 };

exports.list = async (req, res) => {
  const status = req.query.status || 'pending';
  if (!['pending', 'approved', 'rejected'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Filter validasi tidak valid' });
  }
  try {
    const [tickets, pending] = await Promise.all([
      db.query(
        `SELECT t.id, t.request_ref, t.ticket_number, t.validation_status, t.ticket_type,
                t.subject, t.description, t.detail_permintaan, t.deskripsi_gangguan,
                t.nama_aset, t.priority, t.department, t.reporter_name, t.reporter_email,
                t.reporter_department, t.reporter_contact, t.created_at, t.validated_at,
                t.rejection_reason, t.tracking_code, t.due_at, c.name AS category_name,
                COALESCE((
                  SELECT json_agg(json_build_object(
                    'id', a.id, 'original_name', a.original_name, 'mime_type', a.mime_type,
                    'size_bytes', a.size_bytes
                  ) ORDER BY a.created_at)
                  FROM ticket_attachments a WHERE a.ticket_id = t.id
                ), '[]'::json) AS attachments
         FROM tickets t
         LEFT JOIN ticket_categories c ON c.id = t.category_id
         WHERE t.validation_status = $1
         ORDER BY t.created_at DESC, t.id DESC`,
        [status]
      ),
      db.query("SELECT COUNT(*)::int AS count FROM tickets WHERE validation_status = 'pending'")
    ]);
    res.json({ success: true, data: tickets.rows, pendingCount: pending.rows[0].count });
  } catch (error) {
    console.error('Error listing ticket validations:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil daftar validasi tiket' });
  }
};

exports.approve = async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ success: false, message: 'ID tiket tidak valid' });
  try {
    const result = await db.transaction(async (client) => {
      const currentResult = await client.query(
        'SELECT * FROM tickets WHERE id = $1 FOR UPDATE',
        [req.params.id]
      );
      const current = currentResult.rows[0];
      if (!current) return { notFound: true };
      if (current.validation_status !== 'pending') return { conflict: true };

      const validatedAt = new Date();
      const dueAt = new Date(validatedAt.getTime() + slaHours[current.priority || 'Medium'] * 60 * 60 * 1000);
      const trackingCode = generateTrackingCode();
      const updated = await client.query(
        `UPDATE tickets
         SET validation_status = 'approved', status = 'Open', validated_by = $1,
             validated_at = $2, due_at = $3, tracking_code = $4,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $5
         RETURNING id, ticket_number, reporter_contact, reporter_email, assigned_to`,
        [req.user.id, validatedAt, dueAt, trackingCode, current.id]
      );
      await client.query(
        `INSERT INTO ticket_activities (ticket_id, actor_id, action, old_value, new_value, note, is_internal)
         VALUES ($1, $2, 'validated', 'pending', 'approved', 'Pengajuan disetujui dan kode pelacakan diterbitkan', TRUE)`,
        [current.id, req.user.id]
      );
      await writeAuditLog(client, {
        actorId: req.user.id,
        action: 'ticket.validation.approved',
        entityType: 'ticket',
        entityId: current.id,
        details: { ticket_number: current.ticket_number, request_ref: current.request_ref }
      });
      const agents = await client.query(
        `SELECT id FROM users WHERE role = 'agent' AND is_active = TRUE
         AND ($1::int IS NULL OR id = $1)`,
        [updated.rows[0].assigned_to]
      );
      return { ticket: updated.rows[0], trackingCode, agentIds: agents.rows.map((agent) => agent.id) };
    });

    if (result.notFound) return res.status(404).json({ success: false, message: 'Pengajuan tidak ditemukan' });
    if (result.conflict) return res.status(409).json({ success: false, message: 'Pengajuan ini sudah diproses' });
    await notifyUsers(result.agentIds, {
      ticketId: result.ticket.id,
      title: 'Tiket baru telah divalidasi',
      message: `${result.ticket.ticket_number}: tiket baru masuk ke antrean.`,
      type: 'ticket_assigned'
    }, req.user.id);
    const frontendUrl = (process.env.FRONTEND_URL || req.headers.origin || 'http://localhost:5173').replace(/\/$/, '');
    const trackingUrl = `${frontendUrl}/cek-status?ticket=${encodeURIComponent(result.ticket.ticket_number)}&code=${encodeURIComponent(result.trackingCode)}`;
    res.json({
      success: true,
      data: {
        ticket_number: result.ticket.ticket_number,
        tracking_code: result.trackingCode,
        tracking_url: trackingUrl,
        reporter_contact: result.ticket.reporter_contact,
        reporter_email: result.ticket.reporter_email
      }
    });
  } catch (error) {
    console.error('Error approving ticket validation:', error.message);
    res.status(500).json({ success: false, message: 'Gagal memvalidasi pengajuan tiket' });
  }
};

exports.reject = async (req, res) => {
  const reason = typeof req.body.rejection_reason === 'string' ? req.body.rejection_reason.trim() : '';
  if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ success: false, message: 'ID tiket tidak valid' });
  if (!reason || reason.length > 2000) return res.status(400).json({ success: false, message: 'Alasan penolakan wajib diisi (maksimal 2.000 karakter)' });
  try {
    const outcome = await db.transaction(async (client) => {
      const currentResult = await client.query('SELECT id, request_ref, validation_status FROM tickets WHERE id = $1 FOR UPDATE', [req.params.id]);
      const current = currentResult.rows[0];
      if (!current) return 'missing';
      if (current.validation_status !== 'pending') return 'processed';
      const validatedAt = new Date();
      await client.query(
        `UPDATE tickets SET validation_status = 'rejected', rejection_reason = $1,
             validated_by = $2, validated_at = $3, updated_at = CURRENT_TIMESTAMP
         WHERE id = $4`,
        [reason, req.user.id, validatedAt, current.id]
      );
      await client.query(
        `INSERT INTO ticket_activities (ticket_id, actor_id, action, old_value, new_value, note, is_internal)
         VALUES ($1, $2, 'validated', 'pending', 'rejected', $3, TRUE)`,
        [current.id, req.user.id, reason]
      );
      await writeAuditLog(client, {
        actorId: req.user.id,
        action: 'ticket.validation.rejected',
        entityType: 'ticket',
        entityId: current.id,
        details: { request_ref: current.request_ref, rejection_reason: reason }
      });
      return 'rejected';
    });
    if (outcome === 'missing') return res.status(404).json({ success: false, message: 'Pengajuan tidak ditemukan' });
    if (outcome === 'processed') return res.status(409).json({ success: false, message: 'Pengajuan ini sudah diproses' });
    res.json({ success: true, message: 'Pengajuan berhasil ditolak' });
  } catch (error) {
    console.error('Error rejecting ticket validation:', error.message);
    res.status(500).json({ success: false, message: 'Gagal menolak pengajuan tiket' });
  }
};

exports.downloadAttachment = async (req, res) => {
  if (!/^\d+$/.test(req.params.id) || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(req.params.attachmentId)) {
    return res.status(400).json({ success: false, message: 'ID lampiran tidak valid' });
  }
  try {
    const result = await db.query(
      `SELECT a.stored_name, a.original_name, a.mime_type
       FROM ticket_attachments a
       WHERE a.id = $1 AND a.ticket_id = $2`,
      [req.params.attachmentId, req.params.id]
    );
    const attachment = result.rows[0];
    if (!attachment) return res.status(404).json({ success: false, message: 'Lampiran tidak ditemukan' });
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', attachment.mime_type);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(attachment.original_name))}`);
    res.sendFile(getStoredFilePath(attachment.stored_name), (error) => {
      if (error && !res.headersSent) res.status(error.code === 'ENOENT' ? 404 : 500).json({ success: false, message: 'File lampiran tidak tersedia' });
      else if (error) res.destroy(error);
    });
  } catch (error) {
    console.error('Error downloading validation attachment:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengunduh lampiran' });
  }
};

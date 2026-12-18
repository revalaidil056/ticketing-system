const db = require('../config/db');
const ticketModel = require('../models/ticketModel');
const { canAccessTicket } = require('./ticketController');
const { storeAttachment, removeTemporaryUpload } = require('../utils/attachment');
const { notifyUsers } = require('../utils/notificationService');
const { publishTicketUpdate } = require('../utils/ticketEvents');

async function findAccessibleTicket(ticketId, user, allowStaffQueue = false) {
  const ticket = await ticketModel.getTicketById(ticketId);
  const role = String(user?.role || '').trim().toLowerCase();
  return ticket && ((allowStaffQueue && ['admin', 'agent'].includes(role)) || canAccessTicket(user, ticket))
    ? ticket
    : null;
}

async function listComments(req, res, allowStaffQueue = false) {
  try {
    const ticket = await findAccessibleTicket(req.params.id, req.user, allowStaffQueue);
    if (!ticket) return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan' });
    const staff = ['admin', 'agent'].includes(req.user.role);
    const result = await db.query(
      `SELECT tc.id, tc.ticket_id, tc.author_id, tc.body,
              tc.author_type, tc.is_internal, tc.created_at,
              COALESCE(u.name, tc.author_name, 'Pelapor') AS author_name,
              COALESCE((
                SELECT json_agg(json_build_object(
                  'id', attachment.id,
                  'original_name', attachment.original_name,
                  'mime_type', attachment.mime_type,
                  'size_bytes', attachment.size_bytes
                ) ORDER BY attachment.created_at, attachment.id)
                FROM ticket_attachments attachment
                WHERE attachment.comment_id = tc.id AND attachment.ticket_id = tc.ticket_id
              ), '[]'::json) AS attachments
       FROM ticket_comments tc
       LEFT JOIN users u ON u.id = tc.author_id
       WHERE tc.ticket_id = $1 AND ($2::boolean OR tc.is_internal = FALSE)
       ORDER BY tc.created_at ASC, tc.id ASC`,
      [ticket.id, staff]
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Error listing ticket comments:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil percakapan tiket' });
  }
}

async function createComment(req, res, allowStaffQueue = false) {
  const body = typeof req.body.body === 'string' ? req.body.body.trim() : '';
  const isInternal = req.body.is_internal === true || req.body.is_internal === 'true';
  if (body.length > 10000) {
    await removeTemporaryUpload(req.file).catch((error) => console.error('Upload cleanup error:', error.message));
    return res.status(400).json({ success: false, message: 'Komentar maksimal 10.000 karakter' });
  }
  if (!body && !req.file) {
    return res.status(400).json({ success: false, message: 'Komentar atau lampiran wajib disertakan' });
  }
  if (isInternal && !['admin', 'agent'].includes(req.user.role)) {
    await removeTemporaryUpload(req.file).catch((error) => console.error('Upload cleanup error:', error.message));
    return res.status(403).json({ success: false, message: 'Internal note hanya dapat dibuat petugas' });
  }
  try {
    const result = await db.transaction(async (client) => {
      const ticket = await ticketModel.getTicketById(req.params.id, client, true);
      const role = String(req.user?.role || '').trim().toLowerCase();
      const allowed = allowStaffQueue && ['admin', 'agent'].includes(role);
      if (!ticket || (!allowed && !canAccessTicket(req.user, ticket))) {
        const error = new Error('Tiket tidak ditemukan');
        error.status = 404;
        throw error;
      }
      const result = await client.query(
        `INSERT INTO ticket_comments (ticket_id, author_id, author_type, body, is_internal)
         VALUES ($1, $2, 'staff', $3, $4)
         RETURNING id`,
        [ticket.id, req.user.id, body || 'Lampiran dikirim', isInternal]
      );
      const commentResult = await client.query(
        `SELECT tc.id, tc.ticket_id, tc.author_id, tc.body,
                tc.author_type, tc.is_internal, tc.created_at,
                COALESCE(u.name, tc.author_name, 'Pelapor') AS author_name
         FROM ticket_comments tc
         LEFT JOIN users u ON u.id = tc.author_id
         WHERE tc.id = $1`,
        [result.rows[0].id]
      );
      if (req.file) {
        await storeAttachment(client, {
          file: req.file, ticketId: ticket.id, commentId: result.rows[0].id, uploadedBy: req.user.id
        });
      }
      await ticketModel.addActivity({
        ticketId: ticket.id, actorId: req.user.id,
        action: isInternal ? 'internal_note' : 'comment',
        newValue: isInternal ? 'Internal note ditambahkan' : 'Balasan ditambahkan',
        isInternal
      }, client);
      return { comment: commentResult.rows[0], ticket };
    });
    if (!isInternal) {
      const recipients = ['admin', 'agent'].includes(req.user.role)
        ? [result.ticket.created_by]
        : [result.ticket.assigned_to];
      await notifyUsers(recipients, {
        ticketId: result.ticket.id,
        title: 'Balasan baru pada tiket',
        message: `${result.ticket.ticket_number}: ada balasan baru pada percakapan tiket.`,
        type: 'comment'
      }, req.user.id);
      publishTicketUpdate(result.ticket.id, { type: 'ticket_updated', needs_reply: false });
    }
    res.status(201).json({ success: true, data: result.comment });
  } catch (error) {
    await removeTemporaryUpload(req.file).catch((cleanupError) => console.error('Upload cleanup error:', cleanupError.message));
    console.error('Error creating ticket comment:', error.message);
    res.status(error.status || 500).json({ success: false, message: error.status ? error.message : 'Gagal mengirim balasan tiket' });
  }
}

exports.list = (req, res) => listComments(req, res);
exports.listForStaffQueue = (req, res) => listComments(req, res, true);
exports.create = (req, res) => createComment(req, res);
exports.createForStaffQueue = (req, res) => createComment(req, res, true);

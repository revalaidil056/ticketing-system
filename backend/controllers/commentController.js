const db = require('../config/db');
const ticketModel = require('../models/ticketModel');
const { canAccessTicket } = require('./ticketController');
const { storeAttachment, removeTemporaryUpload } = require('../utils/attachment');
const { notifyUsers } = require('../utils/notificationService');
const { publishTicketUpdate } = require('../utils/ticketEvents');

async function findAccessibleTicket(ticketId, user) {
  const ticket = await ticketModel.getTicketById(ticketId);
  return ticket && canAccessTicket(user, ticket) ? ticket : null;
}

exports.list = async (req, res) => {
  try {
    const ticket = await findAccessibleTicket(req.params.id, req.user);
    if (!ticket) return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan' });
    const staff = ['admin', 'agent'].includes(req.user.role);
    const result = await db.query(
      `SELECT comment.id, comment.ticket_id, comment.author_id, comment.body,
              comment.is_internal, comment.created_at, author.name AS author_name
       FROM ticket_comments comment
       JOIN users author ON author.id = comment.author_id
       WHERE comment.ticket_id = $1 AND ($2::boolean OR comment.is_internal = FALSE)
       ORDER BY comment.created_at ASC, comment.id ASC`,
      [ticket.id, staff]
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Error listing ticket comments:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil percakapan tiket' });
  }
};

exports.create = async (req, res) => {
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
      if (!ticket || !canAccessTicket(req.user, ticket)) {
        const error = new Error('Tiket tidak ditemukan');
        error.status = 404;
        throw error;
      }
      const result = await client.query(
        `INSERT INTO ticket_comments (ticket_id, author_id, body, is_internal)
         VALUES ($1, $2, $3, $4)
         RETURNING id, ticket_id, author_id, body, is_internal, created_at`,
        [ticket.id, req.user.id, body || 'Lampiran dikirim', isInternal]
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
      return { comment: result.rows[0], ticket };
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
      publishTicketUpdate(result.ticket.id);
    }
    res.status(201).json({ success: true, data: result.comment });
  } catch (error) {
    await removeTemporaryUpload(req.file).catch((cleanupError) => console.error('Upload cleanup error:', cleanupError.message));
    console.error('Error creating ticket comment:', error.message);
    res.status(error.status || 500).json({ success: false, message: error.status ? error.message : 'Gagal mengirim balasan tiket' });
  }
};

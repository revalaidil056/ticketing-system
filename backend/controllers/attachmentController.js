const path = require('path');
const db = require('../config/db');
const ticketModel = require('../models/ticketModel');
const { canAccessTicket } = require('./ticketController');
const { getStoredFilePath } = require('../utils/attachment');

exports.list = async (req, res) => {
  try {
    const ticket = await ticketModel.getTicketById(req.params.id);
    if (!ticket || !canAccessTicket(req.user, ticket)) return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan' });
    const staff = ['admin', 'agent'].includes(req.user.role);
    const result = await db.query(
      `SELECT attachment.id, attachment.ticket_id, attachment.comment_id,
              attachment.original_name, attachment.mime_type, attachment.size_bytes,
              attachment.uploaded_by, attachment.created_at, uploader.name AS uploader_name
       FROM ticket_attachments attachment
       LEFT JOIN ticket_comments comment ON comment.id = attachment.comment_id
       LEFT JOIN users uploader ON uploader.id = attachment.uploaded_by
       WHERE attachment.ticket_id = $1
         AND (comment.id IS NULL OR comment.is_internal = FALSE OR $2::boolean)
       ORDER BY attachment.created_at ASC`,
      [ticket.id, staff]
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Error listing ticket attachments:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil daftar lampiran' });
  }
};

exports.download = async (req, res) => {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(req.params.attachmentId)) {
    return res.status(400).json({ success: false, message: 'ID lampiran tidak valid' });
  }
  try {
    const ticket = await ticketModel.getTicketById(req.params.id);
    if (!ticket || !canAccessTicket(req.user, ticket)) return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan' });
    const staff = ['admin', 'agent'].includes(req.user.role);
    const result = await db.query(
      `SELECT attachment.*, comment.is_internal
       FROM ticket_attachments attachment
       LEFT JOIN ticket_comments comment ON comment.id = attachment.comment_id
       WHERE attachment.id = $1 AND attachment.ticket_id = $2
         AND (comment.id IS NULL OR comment.is_internal = FALSE OR $3::boolean)`,
      [req.params.attachmentId, ticket.id, staff]
    );
    const attachment = result.rows[0];
    if (!attachment) return res.status(404).json({ success: false, message: 'Lampiran tidak ditemukan' });
    const filePath = getStoredFilePath(attachment.stored_name);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', attachment.mime_type);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(attachment.original_name))}`);
    res.sendFile(filePath, (error) => {
      if (error && !res.headersSent) {
        console.error('Error sending ticket attachment:', error.message);
        res.status(error.code === 'ENOENT' ? 404 : 500).json({ success: false, message: 'File lampiran tidak tersedia' });
      } else if (error) {
        res.destroy(error);
      }
    });
  } catch (error) {
    console.error('Error downloading ticket attachment:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengunduh lampiran' });
  }
};

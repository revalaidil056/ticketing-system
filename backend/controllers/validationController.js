const path = require('path');
const db = require('../config/db');
const { writeAuditLog } = require('../utils/auditLog');
const { generateTrackingCode } = require('../utils/tracking');
const { notifyUsers } = require('../utils/notificationService');
const { enqueueEmail } = require('../utils/emailOutboxWorker');
const { getStoredFilePath } = require('../utils/attachment');

const slaHours = { Low: 48, Medium: 24, High: 8, Critical: 4 };
const allowedStatuses = ['pending', 'approved', 'rejected', 'merged'];

function frontendBase(req) {
  return (process.env.FRONTEND_URL || req.headers.origin || 'http://localhost:5173').replace(/\/$/, '');
}

function trackingUrl(req, ticketNumber, code) {
  return `${frontendBase(req)}/cek-status?ticket=${encodeURIComponent(ticketNumber)}&code=${encodeURIComponent(code)}`;
}

function buildFilters(query, status = true) {
  const clauses = [];
  const params = [];
  const add = (value, clause) => {
    params.push(value);
    clauses.push(clause.replace('?', `$${params.length}`));
  };
  if (status && allowedStatuses.includes(query.status || 'pending')) {
    add(query.status || 'pending', 't.validation_status = ?');
  }
  if (query.search && String(query.search).trim()) {
    params.push(`%${String(query.search).trim().slice(0, 200)}%`);
    const marker = `$${params.length}`;
    clauses.push(`(t.request_ref ILIKE ${marker} OR t.ticket_number ILIKE ${marker} OR t.subject ILIKE ${marker} OR t.reporter_name ILIKE ${marker} OR t.reporter_email ILIKE ${marker})`);
  }
  if (/^\d+$/.test(String(query.category_id || ''))) add(Number(query.category_id), 't.category_id = ?');
  if (['Low', 'Medium', 'High', 'Critical'].includes(query.priority)) add(query.priority, 't.priority = ?');
  if (['request', 'issue'].includes(query.ticket_type)) add(query.ticket_type, 't.ticket_type = ?');
  if (query.date_from && /^\d{4}-\d{2}-\d{2}$/.test(query.date_from)) add(query.date_from, 't.created_at >= ?::date');
  if (query.date_to && /^\d{4}-\d{2}-\d{2}$/.test(query.date_to)) add(query.date_to, 't.created_at < (?::date + INTERVAL \'1 day\')');
  return { where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

function makeApprovedEmail(ticket, code, url) {
  return {
    ticket_id: ticket.id,
    to_email: ticket.reporter_email,
    subject: `Tiket ${ticket.ticket_number} telah diterbitkan`,
    body_text: `Halo ${ticket.reporter_name || 'Pelapor'},\n\nPengajuan ${ticket.request_ref} telah disetujui.\nNomor tiket: ${ticket.ticket_number}\nKode lacak: ${code}\nLacak tiket: ${url}\n`,
    template_type: 'ticket_validation'
  };
}

async function approveLockedTicket(client, current, actorId, req) {
  const validatedAt = new Date();
  const dueAt = new Date(validatedAt.getTime() + slaHours[current.priority || 'Medium'] * 60 * 60 * 1000);
  const trackingCode = generateTrackingCode();
  const updated = await client.query(
    `UPDATE tickets
     SET validation_status = 'approved', status = 'Open', validated_by = $1,
         validated_at = $2, due_at = $3, tracking_code = $4, updated_at = CURRENT_TIMESTAMP
     WHERE id = $5
     RETURNING id, request_ref, ticket_number, reporter_name, reporter_contact, reporter_email, assigned_to`,
    [actorId, validatedAt, dueAt, trackingCode, current.id]
  );
  const ticket = updated.rows[0];
  await client.query(
    `INSERT INTO ticket_activities (ticket_id, actor_id, action, old_value, new_value, note, is_internal)
     VALUES ($1, $2, 'validated', 'pending', 'approved', 'Pengajuan disetujui dan kode pelacakan diterbitkan', TRUE)`,
    [current.id, actorId]
  );
  await writeAuditLog(client, {
    actorId,
    action: 'ticket.validation.approved',
    entityType: 'ticket',
    entityId: current.id,
    details: { ticket_number: ticket.ticket_number, request_ref: ticket.request_ref }
  });
  let emailQueued = false;
  if (ticket.reporter_email) {
    await enqueueEmail(client, makeApprovedEmail(ticket, trackingCode, trackingUrl(req, ticket.ticket_number, trackingCode)));
    emailQueued = true;
  }
  const agents = await client.query(
    `SELECT id FROM users WHERE role = 'agent' AND is_active = TRUE
     AND ($1::int IS NULL OR id = $1)`,
    [ticket.assigned_to]
  );
  return {
    ticket,
    trackingCode,
    tracking_url: trackingUrl(req, ticket.ticket_number, trackingCode),
    emailQueued,
    agentIds: agents.rows.map((agent) => agent.id)
  };
}

exports.list = async (req, res) => {
  const status = req.query.status || 'pending';
  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ success: false, message: 'Filter validasi tidak valid' });
  }
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.max(1, Math.min(100, Number.parseInt(req.query.limit, 10) || 25));
  const filters = buildFilters(req.query);
  try {
    const [tickets, totalResult, pending] = await Promise.all([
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
         FROM tickets t LEFT JOIN ticket_categories c ON c.id = t.category_id
         ${filters.where}
         ORDER BY t.created_at DESC, t.id DESC
         LIMIT $${filters.params.length + 1} OFFSET $${filters.params.length + 2}`,
        [...filters.params, limit, (page - 1) * limit]
      ),
      db.query(`SELECT COUNT(*)::int AS total FROM tickets t ${filters.where}`, filters.params),
      db.query("SELECT COUNT(*)::int AS count FROM tickets WHERE validation_status = 'pending'")
    ]);
    const total = totalResult.rows[0].total;
    res.json({
      success: true,
      items: tickets.rows,
      data: tickets.rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      pendingCount: pending.rows[0].count
    });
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
      return approveLockedTicket(client, current, req.user.id, req);
    });

    if (result.notFound) return res.status(404).json({ success: false, message: 'Pengajuan tidak ditemukan' });
    if (result.conflict) return res.status(409).json({ success: false, message: 'Pengajuan ini sudah diproses' });
    await notifyUsers(result.agentIds, {
      ticketId: result.ticket.id,
      title: 'Tiket baru telah divalidasi',
      message: `${result.ticket.ticket_number}: tiket baru masuk ke antrean.`,
      type: 'ticket_assigned'
    }, req.user.id);
    res.json({
      success: true,
      data: {
        id: result.ticket.id,
        request_ref: result.ticket.request_ref,
        ticket_number: result.ticket.ticket_number,
        reporter_name: result.ticket.reporter_name,
        reporter_email: result.ticket.reporter_email,
        tracking_code: result.trackingCode,
        tracking_url: result.tracking_url,
        email_status: result.emailQueued ? 'queued' : 'not_queued',
        reporter_contact: result.ticket.reporter_contact,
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
      const currentResult = await client.query(
        `SELECT id, request_ref, ticket_number, reporter_name, reporter_email, validation_status
         FROM tickets WHERE id = $1 FOR UPDATE`,
        [req.params.id]
      );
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
      if (current.reporter_email) {
        await enqueueEmail(client, {
          ticket_id: current.id,
          to_email: current.reporter_email,
          subject: `Pembaruan pengajuan ${current.request_ref}`,
          body_text: `Halo ${current.reporter_name || 'Pelapor'},\n\nPengajuan ${current.request_ref} (${current.ticket_number}) tidak dapat disetujui.\nAlasan: ${reason}\n`,
          template_type: 'ticket_rejection'
        });
      }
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

function validIds(value) {
  if (!Array.isArray(value) || !value.length || value.length > 500) return null;
  const ids = [...new Set(value.map(Number))];
  return ids.every((id) => Number.isSafeInteger(id) && id > 0) ? ids : null;
}

async function processApprovalIds(ids, actorId, req) {
  const result = { approvedCount: 0, skippedCount: 0, failedCount: 0, outboxQueuedCount: 0, items: [] };
  for (let start = 0; start < ids.length; start += 100) {
    const chunk = ids.slice(start, start + 100);
    try {
      const processed = await db.transaction(async (client) => {
        const approved = [];
        let skipped = 0;
        let queued = 0;
        const notifications = [];
        for (const id of chunk) {
          const currentResult = await client.query('SELECT * FROM tickets WHERE id = $1 FOR UPDATE', [id]);
          const current = currentResult.rows[0];
          if (!current || current.validation_status !== 'pending') {
            skipped += 1;
            continue;
          }
          const outcome = await approveLockedTicket(client, current, actorId, req);
          queued += outcome.emailQueued ? 1 : 0;
          notifications.push({
            agentIds: outcome.agentIds,
            ticketId: outcome.ticket.id,
            ticketNumber: outcome.ticket.ticket_number
          });
          approved.push({
            id: outcome.ticket.id,
            request_ref: outcome.ticket.request_ref,
            ticket_number: outcome.ticket.ticket_number,
            reporter_name: outcome.ticket.reporter_name,
            reporter_email: outcome.ticket.reporter_email,
            reporter_contact: outcome.ticket.reporter_contact,
            tracking_code: outcome.trackingCode,
            tracking_url: outcome.tracking_url,
            email_status: outcome.emailQueued ? 'queued' : 'not_queued'
          });
        }
        return { approved, skipped, queued, notifications };
      });
      result.items.push(...processed.approved);
      result.approvedCount += processed.approved.length;
      result.skippedCount += processed.skipped;
      result.outboxQueuedCount += processed.queued;
      for (const notification of processed.notifications) {
        await notifyUsers(notification.agentIds, {
          ticketId: notification.ticketId,
          title: 'Tiket baru telah divalidasi',
          message: `${notification.ticketNumber}: tiket baru masuk ke antrean.`,
          type: 'ticket_assigned'
        }, actorId);
      }
    } catch (error) {
      result.failedCount += chunk.length;
      console.error(`Bulk validation approval failed for chunk starting at ${start}:`, error.message);
    }
  }
  return result;
}

exports.bulkApprove = async (req, res) => {
  const ids = validIds(req.body.ids);
  if (!ids) return res.status(400).json({ success: false, message: 'Pilih 1 sampai 500 ID tiket yang valid' });
  try {
    const result = await processApprovalIds(ids, req.user.id, req);
    res.json({
      success: true,
      summary: { matchedCount: ids.length, ...resultSummary(result) },
      outboxQueuedCount: result.outboxQueuedCount,
      items: result.items
    });
  } catch (error) {
    console.error('Error bulk approving ticket validations:', error.message);
    res.status(500).json({ success: false, message: 'Gagal menyetujui tiket terpilih' });
  }
};

function resultSummary(result) {
  return {
    approvedCount: result.approvedCount,
    skippedCount: result.skippedCount,
    failedCount: result.failedCount
  };
}

exports.approveByFilter = async (req, res) => {
  const confirmCount = Number(req.body.confirm_count);
  const maxBatch = req.body.max_batch === undefined ? 500 : Number(req.body.max_batch);
  if (!Number.isInteger(maxBatch) || maxBatch < 1 || maxBatch > 500) {
    return res.status(400).json({ success: false, message: 'max_batch harus bernilai 1 sampai 500' });
  }
  const filters = buildFilters(req.body, false);
  const where = filters.where
    ? `${filters.where} AND t.validation_status = 'pending'`
    : `WHERE t.validation_status = 'pending'`;
  try {
    const matched = await db.query(`SELECT COUNT(*)::int AS total FROM tickets t ${where}`, filters.params);
    const matchedCount = matched.rows[0].total;
    if (!Number.isInteger(confirmCount) || confirmCount !== matchedCount) {
      return res.status(409).json({
        success: false,
        message: 'Jumlah pengajuan berubah. Muat ulang daftar sebelum melanjutkan.',
        matchedCount
      });
    }
    const selected = await db.query(
      `SELECT t.id FROM tickets t ${where} ORDER BY t.created_at DESC, t.id DESC LIMIT $${filters.params.length + 1}`,
      [...filters.params, maxBatch]
    );
    const result = await processApprovalIds(selected.rows.map((row) => row.id), req.user.id, req);
    result.skippedCount += Math.max(0, matchedCount - selected.rows.length);
    res.json({
      success: true,
      summary: { matchedCount, ...resultSummary(result) },
      outboxQueuedCount: result.outboxQueuedCount,
      items: result.items
    });
  } catch (error) {
    console.error('Error approving validations by filter:', error.message);
    res.status(500).json({ success: false, message: 'Gagal menyetujui pengajuan sesuai filter' });
  }
};

exports.bulkReject = async (req, res) => {
  const ids = validIds(req.body.ids);
  const reason = typeof req.body.rejection_reason === 'string' ? req.body.rejection_reason.trim() : '';
  if (!ids) return res.status(400).json({ success: false, message: 'Pilih 1 sampai 500 ID tiket yang valid' });
  if (!reason || reason.length > 2000) return res.status(400).json({ success: false, message: 'Alasan penolakan wajib diisi (maksimal 2.000 karakter)' });
  let rejectedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  let outboxQueuedCount = 0;
  for (let start = 0; start < ids.length; start += 100) {
    const chunk = ids.slice(start, start + 100);
    try {
      const processed = await db.transaction(async (client) => {
        let rejected = 0;
        let skipped = 0;
        let queued = 0;
        for (const id of chunk) {
          const found = await client.query(
            `SELECT id, request_ref, ticket_number, reporter_name, reporter_email, validation_status
             FROM tickets WHERE id = $1 FOR UPDATE`,
            [id]
          );
          const current = found.rows[0];
          if (!current || current.validation_status !== 'pending') {
            skipped += 1;
            continue;
          }
          await client.query(
            `UPDATE tickets SET validation_status = 'rejected', rejection_reason = $1,
                 validated_by = $2, validated_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
             WHERE id = $3`,
            [reason, req.user.id, current.id]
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
            details: { request_ref: current.request_ref, bulk: true }
          });
          if (current.reporter_email) {
            await enqueueEmail(client, {
              ticket_id: current.id,
              to_email: current.reporter_email,
              subject: `Pembaruan pengajuan ${current.request_ref}`,
              body_text: `Halo ${current.reporter_name || 'Pelapor'},\n\nPengajuan ${current.request_ref} (${current.ticket_number}) tidak dapat disetujui.\nAlasan: ${reason}\n`,
              template_type: 'ticket_rejection'
            });
            queued += 1;
          }
          rejected += 1;
        }
        return { rejected, skipped, queued };
      });
      rejectedCount += processed.rejected;
      skippedCount += processed.skipped;
      outboxQueuedCount += processed.queued;
    } catch (error) {
      failedCount += chunk.length;
      console.error(`Bulk validation rejection failed for chunk starting at ${start}:`, error.message);
    }
  }
  res.json({
    success: true,
    summary: { matchedCount: ids.length, rejectedCount, approvedCount: 0, skippedCount, failedCount },
    outboxQueuedCount
  });
};

exports.bulkMerge = async (req, res) => {
  const ids = validIds(req.body.ids);
  const parentId = Number(req.body.parent_ticket_id);
  const mergeNote = typeof req.body.merge_note === 'string' ? req.body.merge_note.trim() : '';
  if (!ids) return res.status(400).json({ success: false, message: 'Pilih 1 sampai 500 ID tiket yang valid' });
  if (!Number.isSafeInteger(parentId) || parentId < 1 || ids.includes(parentId)) {
    return res.status(400).json({ success: false, message: 'Tiket induk tidak valid' });
  }
  if (mergeNote.length > 1000) return res.status(400).json({ success: false, message: 'Catatan penggabungan maksimal 1.000 karakter' });
  try {
    const parentResult = await db.query(
      `SELECT id, ticket_number, subject, status FROM tickets
       WHERE id = $1 AND validation_status = 'approved'`,
      [parentId]
    );
    const parent = parentResult.rows[0];
    if (!parent) return res.status(400).json({ success: false, message: 'Tiket induk harus berstatus approved' });

    let mergedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    let outboxQueuedCount = 0;
    for (let start = 0; start < ids.length; start += 100) {
      const chunk = ids.slice(start, start + 100);
      try {
        const processed = await db.transaction(async (client) => {
          let merged = 0;
          let skipped = 0;
          let queued = 0;
          for (const id of chunk) {
            const found = await client.query(
              `SELECT id, request_ref, ticket_number, reporter_name, reporter_email, validation_status
               FROM tickets WHERE id = $1 FOR UPDATE`,
              [id]
            );
            const child = found.rows[0];
            if (!child || child.validation_status !== 'pending') {
              skipped += 1;
              continue;
            }
            const note = `Digabung ke ${parent.ticket_number}${mergeNote ? `: ${mergeNote}` : ''}`;
            await client.query(
              `UPDATE tickets SET validation_status = 'merged', parent_ticket_id = $1,
                   rejection_reason = $2, validated_by = $3, validated_at = CURRENT_TIMESTAMP,
                   updated_at = CURRENT_TIMESTAMP
               WHERE id = $4`,
              [parent.id, note, req.user.id, child.id]
            );
            await client.query(
              `INSERT INTO ticket_activities (ticket_id, actor_id, action, old_value, new_value, note, is_internal)
               VALUES ($1, $2, 'validated', 'pending', 'merged', $3, TRUE)`,
              [child.id, req.user.id, note]
            );
            await writeAuditLog(client, {
              actorId: req.user.id,
              action: 'ticket.validation.merged',
              entityType: 'ticket',
              entityId: child.id,
              details: { request_ref: child.request_ref, parent_ticket_number: parent.ticket_number }
            });
            if (child.reporter_email) {
              await enqueueEmail(client, {
                ticket_id: child.id,
                to_email: child.reporter_email,
                subject: `Pengajuan ${child.request_ref} digabungkan`,
                body_text: `Halo ${child.reporter_name || 'Pelapor'},\n\nGangguan pada pengajuan ${child.request_ref} (${child.ticket_number}) telah digabungkan ke tiket induk ${parent.ticket_number}.\nGangguan utama: ${parent.subject}\nStatus gangguan utama: ${parent.status}\n${mergeNote ? `Catatan: ${mergeNote}\n` : ''}`,
                template_type: 'ticket_merge'
              });
              queued += 1;
            }
            merged += 1;
          }
          return { merged, skipped, queued };
        });
        mergedCount += processed.merged;
        skippedCount += processed.skipped;
        outboxQueuedCount += processed.queued;
      } catch (error) {
        failedCount += chunk.length;
        console.error(`Bulk validation merge failed for chunk starting at ${start}:`, error.message);
      }
    }
    res.json({
      success: true,
      summary: { matchedCount: ids.length, mergedCount, skippedCount, failedCount },
      outboxQueuedCount,
      parent_ticket_number: parent.ticket_number
    });
  } catch (error) {
    console.error('Error bulk merging ticket validations:', error.message);
    res.status(500).json({ success: false, message: 'Gagal menggabungkan pengajuan' });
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

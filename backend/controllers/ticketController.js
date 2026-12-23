const db = require('../config/db');
const ticketModel = require('../models/ticketModel');
const categoryModel = require('../models/categoryModel');
const { storeAttachment, removeTemporaryUpload } = require('../utils/attachment');
const { notifyUsers } = require('../utils/notificationService');
const { publishTicketUpdate, subscribeToInternalTicketEvents } = require('../utils/ticketEvents');

const ticketStatuses = ['Open', 'In Progress', 'Resolved', 'Closed'];
const priorities = ['Low', 'Medium', 'High', 'Critical'];
const pageLimit = 50;

function respondError(res, error, message) {
  console.error(message, error.message);
  return res.status(error.status || 500).json({ success: false, message: error.status ? error.message : message });
}
function canAccessTicket(user) {
  const role = String(user?.role || '').trim().toLowerCase();
  if (role === 'admin' || role === 'agent') return true;
  return false;
}

function parsePageValue(value, fallback, max) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(String(value))) return null;
  const parsed = Number(value);
  return parsed > 0 && parsed <= max ? parsed : null;
}

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

exports.listTickets = async (req, res) => {
  const { status, priority, type, category_id, assigned_to, date_from, date_to, search, overdue, scope, needs_reply, has_comments, sort } = req.query;
  const role = String(req.user?.role || '').trim().toLowerCase();
  const page = parsePageValue(req.query.page, 1, 1000000);
  const limit = parsePageValue(req.query.limit, 20, pageLimit);
  if (!page || !limit) return res.status(400).json({ success: false, message: `page/limit tidak valid (limit maksimal ${pageLimit})` });
  if (status && !ticketStatuses.includes(status) && !['active', 'archived'].includes(status)) return res.status(400).json({ success: false, message: 'Filter status tidak valid' });
  if (priority && !priorities.includes(priority)) return res.status(400).json({ success: false, message: 'Filter prioritas tidak valid' });
  if (type && !['request', 'issue'].includes(type)) return res.status(400).json({ success: false, message: 'Filter tipe tidak valid' });
  if (category_id && !/^\d+$/.test(category_id)) return res.status(400).json({ success: false, message: 'Filter kategori tidak valid' });
  if ((date_from && !validDate(date_from)) || (date_to && !validDate(date_to))) return res.status(400).json({ success: false, message: 'Format tanggal harus YYYY-MM-DD' });
  if (date_from && date_to && date_from > date_to) return res.status(400).json({ success: false, message: 'Tanggal awal tidak boleh melewati tanggal akhir' });
  if (search && (typeof search !== 'string' || search.length > 200)) return res.status(400).json({ success: false, message: 'Pencarian maksimal 200 karakter' });
  if (scope && !['mine', 'active'].includes(scope)) return res.status(400).json({ success: false, message: 'Cakupan tiket tidak valid' });
  if (scope && !['admin', 'agent'].includes(role)) return res.status(403).json({ success: false, message: 'Cakupan ini hanya tersedia untuk petugas' });
  if (needs_reply !== undefined && !['true', 'false'].includes(needs_reply)) return res.status(400).json({ success: false, message: 'Filter needs_reply tidak valid' });
  if (has_comments !== undefined && !['true', 'false'].includes(has_comments)) return res.status(400).json({ success: false, message: 'Filter has_comments tidak valid' });
  if (sort && sort !== 'reply_desc') return res.status(400).json({ success: false, message: 'Urutan tiket tidak valid' });
  if (assigned_to === 'me' && req.user.role !== 'agent') return res.status(400).json({ success: false, message: 'Filter assigned_to=me hanya tersedia untuk agent' });
  if (assigned_to && !['unassigned', 'me'].includes(assigned_to) && !/^\d+$/.test(String(assigned_to))) return res.status(400).json({ success: false, message: 'Filter PIC tidak valid' });
  if (overdue !== undefined && !['true', 'false'].includes(overdue)) return res.status(400).json({ success: false, message: 'Filter overdue harus true atau false' });

  try {
    const filters = {
      status: scope === 'active' ? 'active' : status,
      priority, type, search: search?.trim(), categoryId: category_id,
      assignedTo: scope === 'mine' ? req.user.id : assigned_to === 'me' ? req.user.id : assigned_to,
      dateFrom: date_from, dateTo: date_to, overdue: overdue === undefined ? undefined : overdue === 'true',
      needsReply: needs_reply === undefined ? undefined : needs_reply === 'true',
      hasComments: has_comments === undefined ? undefined : has_comments === 'true',
      sort, scope,
      page, limit
    };
    if (role === 'agent' && scope !== 'active') filters.agentId = req.user.id;
    const result = await ticketModel.getTickets(filters);
    res.json({
      success: true,
      data: result.rows,
      pagination: { page: result.page, limit: result.limit, total: result.total, totalPages: result.totalPages }
    });
  } catch (error) {
    respondError(res, error, 'Gagal mengambil daftar tiket');
  }
};

exports.getConversationSummary = async (req, res) => {
  const role = String(req.user?.role || '').trim().toLowerCase();
  if (!['admin', 'agent'].includes(role)) {
    return res.status(403).json({ success: false, message: 'Fitur ini hanya tersedia untuk petugas' });
  }
  try {
    const data = await ticketModel.getNeedsReplyCounts(req.user.id);
    res.json({ success: true, data });
  } catch (error) {
    respondError(res, error, 'Gagal mengambil ringkasan percakapan');
  }
};

exports.streamInternalTicketEvents = (req, res) => {
  const role = String(req.user?.role || '').trim().toLowerCase();
  if (!['admin', 'agent'].includes(role)) {
    return res.status(403).json({ success: false, message: 'Fitur ini hanya tersedia untuk petugas' });
  }
  res.status(200).set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.flushHeaders();
  res.write(': connected\n\n');
  const unsubscribe = subscribeToInternalTicketEvents((event) => {
    if (!res.writableEnded) res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  });
  const heartbeat = setInterval(() => {
    if (!res.writableEnded) res.write(': heartbeat\n\n');
  }, 25000);
  res.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
};

exports.getConversationTicket = async (req, res) => {
  try {
    const ticket = await ticketModel.getTicketById(req.params.id);
    if (!ticket) return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan' });
    res.json({ success: true, data: ticket });
  } catch (error) {
    respondError(res, error, 'Gagal mengambil detail tiket');
  }
};

exports.getStatistics = async (req, res) => {
  try {
    const filters = {};
    if (req.user.role === 'agent') filters.agentId = req.user.id;
    res.json({ success: true, data: await ticketModel.getTicketStatistics(filters) });
  } catch (error) {
    respondError(res, error, 'Gagal mengambil statistik tiket');
  }
};

exports.createTicket = async (req, res) => {
  if (req.user.role === 'admin') {
    try {
      await removeTemporaryUpload(req.file);
    } catch (error) {
      console.error('Upload cleanup error:', error.message);
    }
    return res.status(403).json({
      success: false,
      message: 'Administrator tidak diperbolehkan membuat tiket. Pengajuan tiket dilakukan melalui halaman publik.'
    });
  }
  if (req.user.role !== 'agent') {
    await removeTemporaryUpload(req.file).catch((error) => console.error('Upload cleanup error:', error.message));
    return res.status(403).json({ success: false, message: 'Fitur ini hanya tersedia untuk Agent.' });
  }
  const { ticket_type, subject, department, detail_permintaan, nama_aset, deskripsi_gangguan, category_id, priority } = req.body;
  if (!['request', 'issue'].includes(ticket_type) || typeof subject !== 'string' || !subject.trim() ||
      typeof department !== 'string' || !department.trim()) {
    await removeTemporaryUpload(req.file).catch((error) => console.error('Upload cleanup error:', error.message));
    return res.status(400).json({ success: false, message: 'Tipe, subjek, dan departemen wajib diisi' });
  }
  if ((ticket_type === 'request' && (typeof detail_permintaan !== 'string' || !detail_permintaan.trim())) ||
      (ticket_type === 'issue' && (typeof nama_aset !== 'string' || !nama_aset.trim() ||
        typeof deskripsi_gangguan !== 'string' || !deskripsi_gangguan.trim()))) {
    await removeTemporaryUpload(req.file).catch((error) => console.error('Upload cleanup error:', error.message));
    return res.status(400).json({ success: false, message: 'Lengkapi detail sesuai jenis tiket' });
  }
  if ((detail_permintaan && detail_permintaan.length > 10000) ||
      (nama_aset && nama_aset.length > 255) ||
      (deskripsi_gangguan && deskripsi_gangguan.length > 10000)) {
    await removeTemporaryUpload(req.file).catch((error) => console.error('Upload cleanup error:', error.message));
    return res.status(400).json({ success: false, message: 'Detail tiket melebihi panjang maksimum' });
  }
  if (subject.length > 255 || department.length > 100 || (priority && !priorities.includes(priority))) {
    await removeTemporaryUpload(req.file).catch((error) => console.error('Upload cleanup error:', error.message));
    return res.status(400).json({ success: false, message: 'Nilai subjek, departemen, atau prioritas tidak valid' });
  }
  if (!category_id || !/^\d+$/.test(String(category_id))) {
    await removeTemporaryUpload(req.file).catch((error) => console.error('Upload cleanup error:', error.message));
    return res.status(400).json({ success: false, message: 'Kategori tiket wajib dipilih' });
  }

  try {
    const ticket = await db.transaction(async (client) => {
      const category = await categoryModel.getActiveCategory(Number(category_id), client);
      if (!category) {
        const error = new Error('Kategori tidak tersedia');
        error.status = 400;
        throw error;
      }
      const created = await ticketModel.createTicket({
        type: ticket_type,
        subject: subject.trim(),
        department: department.trim(),
        detailPermintaan: detail_permintaan?.trim(),
        namaAset: nama_aset?.trim(),
        deskripsiGangguan: deskripsi_gangguan?.trim(),
        categoryId: category.id,
        priority: priority || 'Medium',
        createdBy: req.user.id
      }, client);
      await ticketModel.addActivity({
        ticketId: created.id, actorId: req.user.id, action: 'created',
        newValue: 'Open', note: 'Tiket dibuat'
      }, client);
      if (req.file) {
        await storeAttachment(client, { file: req.file, ticketId: created.id, uploadedBy: req.user.id });
      }
      return created;
    });
    res.status(201).json({ success: true, message: 'Tiket berhasil dibuat', data: ticket });
  } catch (error) {
    await removeTemporaryUpload(req.file).catch((cleanupError) => console.error('Upload cleanup error:', cleanupError.message));
    respondError(res, error, 'Gagal membuat tiket');
  }
};

exports.getTicket = async (req, res) => {
  try {
    const ticket = await ticketModel.getTicketById(req.params.id);
    if (!ticket || !canAccessTicket(req.user, ticket)) {
      return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan' });
    }
    const isAdmin = String(req.user?.role || '').trim().toLowerCase() === 'admin';
    const [followUpTickets, mergedTicketsCount] = await Promise.all([
      ticketModel.getFollowUpTickets(ticket.id),
      isAdmin ? ticketModel.getMergedTicketsCount(ticket.id) : Promise.resolve(undefined)
    ]);
    res.json({
      success: true,
      data: {
        ...ticket,
        follow_up_tickets: followUpTickets,
        ...(isAdmin ? { merged_tickets_count: mergedTicketsCount } : {})
      }
    });
  } catch (error) {
    respondError(res, error, 'Gagal mengambil detail tiket');
  }
};

exports.updateTicket = async (req, res) => {
  const role = String(req.user?.role || '').trim().toLowerCase();
  const { status, priority, category_id, assigned_to, assigned_technician_id, reopen_reason, solution_note } = req.body;
  if (status !== undefined && !ticketStatuses.includes(status)) return res.status(400).json({ success: false, message: 'Status tiket tidak valid' });
  if (priority !== undefined && !priorities.includes(priority)) return res.status(400).json({ success: false, message: 'Prioritas tidak valid' });
  if (category_id !== undefined && category_id !== null && !/^\d+$/.test(String(category_id))) return res.status(400).json({ success: false, message: 'Kategori tidak valid' });
  if (assigned_to !== undefined && assigned_to !== null && assigned_to !== '' && !/^\d+$/.test(String(assigned_to))) return res.status(400).json({ success: false, message: 'PIC tidak valid' });
  if (assigned_technician_id !== undefined && assigned_technician_id !== null && assigned_technician_id !== '' && !/^\d+$/.test(String(assigned_technician_id))) return res.status(400).json({ success: false, message: 'Teknisi tidak valid' });
  if (reopen_reason !== undefined && (typeof reopen_reason !== 'string' || reopen_reason.trim().length > 2000)) return res.status(400).json({ success: false, message: 'Alasan reopen maksimal 2000 karakter' });
  if (solution_note !== undefined && (typeof solution_note !== 'string' || solution_note.trim().length > 5000)) return res.status(400).json({ success: false, message: 'Catatan solusi maksimal 5000 karakter' });
  if (status === 'Open' && reopen_reason !== undefined && !reopen_reason.trim()) return res.status(400).json({ success: false, message: 'Alasan reopen wajib diisi' });
  if (Object.keys(req.body).every((key) => !['status', 'priority', 'category_id', 'assigned_to', 'assigned_technician_id', 'reopen_reason', 'solution_note'].includes(key))) {
    return res.status(400).json({ success: false, message: 'Tidak ada perubahan tiket yang valid' });
  }
  try {
    const outcome = await db.transaction(async (client) => {
      const current = await ticketModel.getTicketById(req.params.id, client, true);
      if (!current || !canAccessTicket(req.user, current)) return null;
      const normalizeId = (value) => value === undefined || value === null || value === ''
        ? null
        : Number(value);
      if (role === 'agent' &&
          ((assigned_to !== undefined && normalizeId(assigned_to) !== normalizeId(current.assigned_to)) ||
           (assigned_technician_id !== undefined &&
            normalizeId(assigned_technician_id) !== normalizeId(current.assigned_technician_id)))) {
        const error = new Error('Hanya Admin yang dapat mengubah PIC/penugasan tiket.');
        error.status = 403;
        throw error;
      }
      if (role === 'agent' &&
          ((current.assigned_to && Number(current.assigned_to) !== Number(req.user.id)) ||
           (current.assigned_technician_id &&
            Number(current.assigned_technician_user_id || 0) !== Number(req.user.id)))) {
        const error = new Error('Tiket sedang ditangani agent lain');
        error.status = 403;
        throw error;
      }

      const changes = {};
      if (status !== undefined) changes.status = status;
      if (priority !== undefined) changes.priority = priority;
      if (category_id !== undefined) {
        const category = category_id ? await categoryModel.getActiveCategory(Number(category_id), client) : null;
        if (category_id && !category) {
          const error = new Error('Kategori tidak tersedia');
          error.status = 400;
          throw error;
        }
        changes.category_id = category?.id || null;
      }
      if (role !== 'agent' && assigned_technician_id !== undefined) {
        if (assigned_technician_id === null || assigned_technician_id === '') {
          changes.assigned_technician_id = null;
          changes.assigned_to = null;
        } else {
          const technician = await client.query(
            'SELECT id, name, user_id FROM technicians WHERE id = $1 AND is_active = TRUE',
            [assigned_technician_id]
          );
          if (!technician.rows.length) {
            const error = new Error('Teknisi tidak tersedia');
            error.status = 400;
            throw error;
          }
          changes.assigned_technician_id = technician.rows[0].id;
          changes.assigned_to = technician.rows[0].user_id;
        }
      } else if (role !== 'agent' && assigned_to !== undefined) {
        if (assigned_to === null || assigned_to === '') {
          changes.assigned_to = null;
        } else {
          const assignee = await client.query(
            "SELECT id, name FROM users WHERE id = $1 AND role = 'agent' AND is_active = TRUE",
            [assigned_to]
          );
          if (!assignee.rows.length) {
            const error = new Error('PIC harus merupakan agent aktif');
            error.status = 400;
            throw error;
          }
          changes.assigned_to = assignee.rows[0].id;
        }
      }
      if (priority !== undefined && priority !== current.priority) {
        const slaHours = { Critical: 4, High: 8, Medium: 24, Low: 48 };
        changes.due_at = new Date(Date.now() + slaHours[priority] * 60 * 60 * 1000);
      }
      if (status === 'Resolved') changes.resolved_at = new Date();
      if (status === 'Closed') changes.closed_at = new Date();
      if (status === 'Open' && ['Resolved', 'Closed'].includes(current.status)) {
        if (!reopen_reason?.trim()) {
          const error = new Error('Alasan reopen wajib diisi');
          error.status = 400;
          throw error;
        }
        changes.resolved_at = null;
        changes.closed_at = null;
      }
      if (status && status !== 'Closed') changes.closed_at = null;

      const ticket = await ticketModel.updateTicket(current.id, changes, client);
      if (!ticket) return null;
      const notificationEvents = [];
      if (status && status !== current.status) {
        await ticketModel.addActivity({
          ticketId: current.id, actorId: req.user.id,
          action: status === 'Open' && ['Resolved', 'Closed'].includes(current.status) ? 'reopened' : 'status_changed',
          oldValue: current.status, newValue: status,
          note: status === 'Open' ? reopen_reason?.trim() : null
        }, client);
        notificationEvents.push({
          userIds: [current.created_by],
          title: 'Status tiket diperbarui',
          message: `${current.ticket_number}: status tiket berubah menjadi ${status}.`,
          type: 'ticket_status'
        });
      }
      if (priority && priority !== current.priority) {
        await ticketModel.addActivity({
          ticketId: current.id, actorId: req.user.id, action: 'priority_changed',
          oldValue: current.priority, newValue: priority
        }, client);
      }
      if (category_id !== undefined && Number(current.category_id) !== Number(changes.category_id)) {
        await ticketModel.addActivity({
          ticketId: current.id, actorId: req.user.id, action: 'category_changed',
          oldValue: current.category_name || '', newValue: category_id ? String(category_id) : ''
        }, client);
      }
      if (assigned_to !== undefined || assigned_technician_id !== undefined) {
        const nextAssignedTo = changes.assigned_to !== undefined ? changes.assigned_to : current.assigned_to;
        const nextTechnicianId = changes.assigned_technician_id !== undefined
          ? changes.assigned_technician_id
          : current.assigned_technician_id;
        const idsChanged = String(current.assigned_to ?? '') !== String(nextAssignedTo ?? '') ||
          String(current.assigned_technician_id ?? '') !== String(nextTechnicianId ?? '');
        if (idsChanged) {
          const assigneeResult = await client.query(
            `SELECT COALESCE(tech.name, u.name) AS assigned_name
             FROM tickets t
             LEFT JOIN users u ON u.id = t.assigned_to
             LEFT JOIN technicians tech ON tech.id = t.assigned_technician_id
               OR (t.assigned_technician_id IS NULL AND tech.user_id = t.assigned_to)
             WHERE t.id = $1`,
            [current.id]
          );
          const oldAssignee = current.assigned_name || 'Unassigned';
          const nextAssignee = assigneeResult.rows[0]?.assigned_name || 'Unassigned';
          const sameUser = String(current.assigned_to ?? '') === String(nextAssignedTo ?? '');
          if (!sameUser || oldAssignee !== nextAssignee) {
            await ticketModel.addActivity({
              ticketId: current.id, actorId: req.user.id, action: 'assignment_changed',
              oldValue: oldAssignee,
              newValue: nextAssignee
            }, client);
            notificationEvents.push({
              userIds: [current.created_by, nextAssignedTo],
              title: 'Penugasan tiket diperbarui',
              message: `${current.ticket_number}: ${nextAssignee !== 'Unassigned' ? `PIC ditugaskan kepada ${nextAssignee}.` : 'PIC tiket dihapus.'}`,
              type: 'ticket_assignment'
            });
          }
        }
      }
      if (solution_note?.trim()) {
        await ticketModel.addActivity({
          ticketId: current.id, actorId: req.user.id, action: 'solution_note',
          note: solution_note.trim()
        }, client);
      }
      return { ticket, notificationEvents };
    });
    if (!outcome) return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan' });
    for (const event of outcome.notificationEvents) {
      await notifyUsers(event.userIds, {
        ticketId: outcome.ticket.id,
        title: event.title,
        message: event.message,
        type: event.type
      }, req.user.id);
    }
    if (status !== undefined || assigned_to !== undefined || assigned_technician_id !== undefined) {
      const needsReply = await ticketModel.getTicketNeedsReply(outcome.ticket.id);
      publishTicketUpdate(outcome.ticket.id, { type: 'ticket_updated', needs_reply: needsReply });
    }
    res.json({ success: true, message: 'Tiket berhasil diperbarui', data: outcome.ticket });
  } catch (error) {
    respondError(res, error, 'Gagal memperbarui tiket');
  }
};

exports.listActivity = async (req, res) => {
  try {
    const ticket = await ticketModel.getTicketById(req.params.id);
    if (!ticket || !canAccessTicket(req.user, ticket)) return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan' });
    const staff = ['admin', 'agent'].includes(req.user.role);
    const result = await db.query(
      `SELECT activity.id, activity.action, activity.old_value, activity.new_value,
              activity.note, activity.is_internal, activity.created_at, actor.name AS actor_name
       FROM ticket_activities activity
       LEFT JOIN users actor ON actor.id = activity.actor_id
       WHERE activity.ticket_id = $1 AND ($2::boolean OR activity.is_internal = FALSE)
       ORDER BY activity.created_at ASC, activity.id ASC`,
      [ticket.id, staff]
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    respondError(res, error, 'Gagal mengambil riwayat tiket');
  }
};

exports.canAccessTicket = canAccessTicket;

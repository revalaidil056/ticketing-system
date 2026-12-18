const db = require('../config/db');
const { writeAuditLog } = require('../utils/auditLog');
const { notifyUsers } = require('../utils/notificationService');
const { publishTicketUpdate } = require('../utils/ticketEvents');

const ticketStatuses = ['Open', 'In Progress', 'Resolved', 'Closed'];
const priorities = ['Low', 'Medium', 'High', 'Critical'];
const severities = ['info', 'warning', 'critical'];

function fail(res, error, message) {
  console.error(message, error.message);
  return res.status(error.status || 500).json({ success: false, message: error.status ? error.message : message });
}

function validId(value) {
  const text = String(value || '');
  return /^\d+$/.test(text) && Number.isSafeInteger(Number(text)) && Number(text) > 0;
}

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

function validTechnicianContactFields(body) {
  return [['phone_wa', 100], ['contact_info', 255], ['specialization', 255]].every(([key, max]) =>
    body[key] === undefined || body[key] === null ||
    (typeof body[key] === 'string' && body[key].length <= max)
  );
}

async function validateAgent(client, userId) {
  if (userId === null || userId === undefined || userId === '') return null;
  if (!validId(userId)) return false;
  const result = await client.query("SELECT id FROM users WHERE id = $1 AND role = 'agent'", [userId]);
  return result.rows[0]?.id || false;
}

exports.listTechnicians = async (req, res) => {
  if (req.query.active_only !== undefined && !['true', 'false'].includes(req.query.active_only)) {
    return res.status(400).json({ success: false, message: 'Filter active_only tidak valid' });
  }
  if (req.query.search !== undefined && typeof req.query.search !== 'string') {
    return res.status(400).json({ success: false, message: 'Filter pencarian tidak valid' });
  }
  const activeOnly = req.query.active_only === 'true';
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  if (search.length > 200) return res.status(400).json({ success: false, message: 'Pencarian maksimal 200 karakter' });
  try {
    const result = await db.query(
      `SELECT tech.id, tech.name, tech.phone_wa, tech.contact_info, tech.specialization,
              tech.is_active, tech.user_id, u.email AS user_email,
              COUNT(t.id) FILTER (WHERE t.status = 'Open')::int AS open_count,
              COUNT(t.id) FILTER (WHERE t.status = 'In Progress')::int AS in_progress_count,
              COUNT(t.id) FILTER (WHERE t.due_at < CURRENT_TIMESTAMP
                AND t.status IN ('Open', 'In Progress'))::int AS overdue_count
       FROM technicians tech
       LEFT JOIN users u ON u.id = tech.user_id
       LEFT JOIN tickets t ON (t.assigned_technician_id = tech.id
         OR (t.assigned_technician_id IS NULL AND tech.user_id = t.assigned_to))
         AND t.validation_status = 'approved'
       WHERE ($1::boolean = FALSE OR tech.is_active = TRUE)
         AND ($2 = '' OR tech.name ILIKE $3 OR COALESCE(tech.specialization, '') ILIKE $3)
       GROUP BY tech.id, u.email
       ORDER BY tech.is_active DESC, tech.name`,
      [activeOnly, search, `%${search}%`]
    );
    res.json({ success: true, data: result.rows });
  } catch (error) { fail(res, error, 'Gagal mengambil daftar teknisi'); }
};

exports.createTechnician = async (req, res) => {
  const { name, phone_wa, contact_info, specialization, user_id } = req.body;
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 255) {
    return res.status(400).json({ success: false, message: 'Nama teknisi wajib diisi (maksimal 255 karakter)' });
  }
  if (!validTechnicianContactFields(req.body)) return res.status(400).json({ success: false, message: 'Kontak atau spesialisasi teknisi terlalu panjang' });
  try {
    const agentId = await validateAgent(db, user_id);
    if (agentId === false) return res.status(400).json({ success: false, message: 'Akun tertaut harus memiliki role agent' });
    const technician = await db.transaction(async (client) => {
      const result = await client.query(
        `INSERT INTO technicians (name, phone_wa, contact_info, specialization, user_id)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [name.trim(), phone_wa || null, contact_info || null, specialization || null, agentId]
      );
      await writeAuditLog(client, { actorId: req.user.id, action: 'technician.created', entityType: 'technician', entityId: result.rows[0].id, details: { name: result.rows[0].name } });
      return result.rows[0];
    });
    res.status(201).json({ success: true, data: technician });
  } catch (error) { fail(res, error, 'Gagal membuat data teknisi'); }
};

exports.updateTechnician = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ success: false, message: 'ID teknisi tidak valid' });
  const { name, phone_wa, contact_info, specialization, is_active, user_id } = req.body;
  if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 255)) {
    return res.status(400).json({ success: false, message: 'Nama teknisi tidak valid' });
  }
  if (!validTechnicianContactFields(req.body)) return res.status(400).json({ success: false, message: 'Kontak atau spesialisasi teknisi terlalu panjang' });
  if (is_active !== undefined && typeof is_active !== 'boolean') return res.status(400).json({ success: false, message: 'is_active harus boolean' });
  try {
    const agentId = user_id === undefined ? undefined : await validateAgent(db, user_id);
    if (agentId === false) return res.status(400).json({ success: false, message: 'Akun tertaut harus memiliki role agent' });
    const technician = await db.transaction(async (client) => {
      const result = await client.query(
        `UPDATE technicians SET
           name = COALESCE($1, name), is_active = COALESCE($5, is_active),
           phone_wa = CASE WHEN $6::boolean THEN $2 ELSE phone_wa END,
           contact_info = CASE WHEN $7::boolean THEN $3 ELSE contact_info END,
           specialization = CASE WHEN $8::boolean THEN $4 ELSE specialization END,
           user_id = CASE WHEN $9::boolean THEN $10 ELSE user_id END,
           updated_at = CURRENT_TIMESTAMP
         WHERE id = $11 RETURNING *`,
        [name === undefined ? null : name.trim(), phone_wa ?? null, contact_info ?? null,
          specialization ?? null, is_active ?? null, phone_wa !== undefined,
          contact_info !== undefined, specialization !== undefined, user_id !== undefined,
          agentId ?? null, req.params.id]
      );
      if (!result.rows.length) return null;
      await writeAuditLog(client, { actorId: req.user.id, action: 'technician.updated', entityType: 'technician', entityId: req.params.id, details: { name: result.rows[0].name, is_active: result.rows[0].is_active } });
      return result.rows[0];
    });
    if (!technician) return res.status(404).json({ success: false, message: 'Teknisi tidak ditemukan' });
    res.json({ success: true, data: technician });
  } catch (error) { fail(res, error, 'Gagal memperbarui data teknisi'); }
};

exports.deleteTechnician = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ success: false, message: 'ID teknisi tidak valid' });
  try {
    const technician = await db.transaction(async (client) => {
      const result = await client.query(
        `UPDATE technicians SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 RETURNING id, name`,
        [req.params.id]
      );
      if (!result.rows.length) return null;
      await writeAuditLog(client, { actorId: req.user.id, action: 'technician.deactivated', entityType: 'technician', entityId: req.params.id, details: { name: result.rows[0].name } });
      return result.rows[0];
    });
    if (!technician) return res.status(404).json({ success: false, message: 'Teknisi tidak ditemukan' });
    res.json({ success: true, message: 'Teknisi dinonaktifkan' });
  } catch (error) { fail(res, error, 'Gagal menonaktifkan teknisi'); }
};

async function assignmentWorkload() {
  const result = await db.query(
    `SELECT tech.id, tech.name, tech.phone_wa, tech.contact_info, tech.user_id,
            COUNT(t.id) FILTER (WHERE t.status IN ('Open', 'In Progress'))::int AS active_count,
            COUNT(t.id) FILTER (WHERE t.status = 'Open')::int AS open_count,
            COUNT(t.id) FILTER (WHERE t.status = 'In Progress')::int AS in_progress_count,
            COUNT(t.id) FILTER (WHERE t.due_at < CURRENT_TIMESTAMP
              AND t.status IN ('Open', 'In Progress'))::int AS overdue_count
     FROM technicians tech
     LEFT JOIN tickets t ON (t.assigned_technician_id = tech.id
       OR (t.assigned_technician_id IS NULL AND tech.user_id = t.assigned_to))
       AND t.validation_status = 'approved'
     WHERE tech.is_active = TRUE
     GROUP BY tech.id
     ORDER BY active_count, tech.name`
  );
  return result.rows;
}

exports.listAssignments = async (req, res) => {
  const { assignment = 'all', technician_id, status, priority, search = '' } = req.query;
  const parsedPage = Number.parseInt(req.query.page, 10) || 1;
  const page = Math.min(1000000, Math.max(1, parsedPage));
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
  if (!['unassigned', 'assigned', 'all'].includes(assignment) ||
      (technician_id && !validId(technician_id)) ||
      (status && !ticketStatuses.includes(status)) ||
      (priority && !priorities.includes(priority)) ||
      typeof search !== 'string' || search.length > 200) {
    return res.status(400).json({ success: false, message: 'Filter pembagian tugas tidak valid' });
  }
  const values = [];
  const conditions = ["t.validation_status = 'approved'", "t.status IN ('Open', 'In Progress')"];
  const bind = (value) => { values.push(value); return `$${values.length}`; };
  if (assignment === 'unassigned') conditions.push('t.assigned_technician_id IS NULL AND t.assigned_to IS NULL');
  if (assignment === 'assigned') conditions.push('(t.assigned_technician_id IS NOT NULL OR t.assigned_to IS NOT NULL)');
  if (technician_id) conditions.push(`COALESCE(t.assigned_technician_id, linked_tech.id) = ${bind(technician_id)}`);
  if (status) conditions.push(`t.status = ${bind(status)}`);
  if (priority) conditions.push(`t.priority = ${bind(priority)}`);
  if (search.trim()) {
    const term = bind(`%${search.trim()}%`);
    conditions.push(`(t.ticket_number ILIKE ${term} OR t.subject ILIKE ${term})`);
  }
  const where = conditions.join(' AND ');
  try {
    const [rows, count, unassigned, workload] = await Promise.all([
      db.query(
        `SELECT t.id, t.ticket_number, t.subject, t.ticket_type, t.status, t.priority,
                t.created_at, t.due_at, t.created_by, t.assigned_to, t.reporter_name,
                COALESCE(t.assigned_technician_id, linked_tech.id) AS assigned_technician_id,
                COALESCE(tech.name, linked_tech.name, u_assigned.name) AS assigned_name,
                COALESCE(tech.phone_wa, linked_tech.phone_wa) AS phone_wa,
                COALESCE(tech.contact_info, linked_tech.contact_info) AS contact_info,
                creator.name AS creator_name,
                (t.due_at < CURRENT_TIMESTAMP) AS overdue
         FROM tickets t
         LEFT JOIN technicians tech ON tech.id = t.assigned_technician_id
         LEFT JOIN technicians linked_tech ON linked_tech.user_id = t.assigned_to
         LEFT JOIN users u_assigned ON u_assigned.id = t.assigned_to
         LEFT JOIN users creator ON creator.id = t.created_by
         WHERE ${where}
         ORDER BY t.created_at DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, limit, (page - 1) * limit]
      ),
      db.query(`SELECT COUNT(*)::int AS total FROM tickets t
        LEFT JOIN technicians linked_tech ON linked_tech.user_id = t.assigned_to
        WHERE ${where}`, values),
      db.query(`SELECT COUNT(*)::int AS count FROM tickets
        WHERE validation_status = 'approved' AND status IN ('Open', 'In Progress')
          AND assigned_technician_id IS NULL AND assigned_to IS NULL`),
      assignmentWorkload()
    ]);
    res.json({
      success: true, data: rows.rows, unassignedCount: unassigned.rows[0].count,
      workload, pagination: { page, limit, total: count.rows[0].total, totalPages: Math.ceil(count.rows[0].total / limit) }
    });
  } catch (error) { fail(res, error, 'Gagal mengambil pembagian tugas'); }
};

async function findTechnician(client, technicianId) {
  if (technicianId === null || technicianId === '' || technicianId === undefined) return null;
  if (!validId(technicianId)) return false;
  const result = await client.query('SELECT id, name, user_id, phone_wa FROM technicians WHERE id = $1 AND is_active = TRUE', [technicianId]);
  return result.rows[0] || false;
}

exports.assignTicket = async (req, res) => {
  if (!validId(req.params.ticketId)) return res.status(400).json({ success: false, message: 'ID tiket tidak valid' });
  const { technician_id = null, dispatch_note = '' } = req.body;
  if (typeof dispatch_note !== 'string' || dispatch_note.trim().length > 4000) return res.status(400).json({ success: false, message: 'Catatan tugas maksimal 4.000 karakter' });
  try {
    const outcome = await db.transaction(async (client) => {
      const ticketResult = await client.query(
        "SELECT id, ticket_number, subject, created_by, status FROM tickets WHERE id = $1 AND validation_status = 'approved' FOR UPDATE",
        [req.params.ticketId]
      );
      const ticket = ticketResult.rows[0];
      if (!ticket) return null;
      if (!['Open', 'In Progress'].includes(ticket.status)) {
        const error = new Error('PIC hanya dapat diubah pada tiket aktif');
        error.status = 400;
        throw error;
      }
      const technician = await findTechnician(client, technician_id);
      if (technician === false) {
        const error = new Error('Teknisi tidak tersedia');
        error.status = 400;
        throw error;
      }
      await client.query(
        `UPDATE tickets SET assigned_technician_id = $1, assigned_to = $2,
           updated_at = CURRENT_TIMESTAMP WHERE id = $3`,
        [technician?.id || null, technician?.user_id || null, ticket.id]
      );
      if (dispatch_note.trim()) {
        await client.query(
          `INSERT INTO ticket_comments (ticket_id, author_id, body, is_internal)
           VALUES ($1, $2, $3, TRUE)`,
          [ticket.id, req.user.id, dispatch_note.trim()]
        );
      }
      await writeAuditLog(client, {
        actorId: req.user.id, action: 'ticket.assigned', entityType: 'ticket', entityId: ticket.id,
        details: { ticket_number: ticket.ticket_number, technician_id: technician?.id || null, technician_name: technician?.name || null }
      });
      return { ticket, technician };
    });
    if (!outcome) return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan' });
    await notifyUsers([outcome.ticket.created_by, outcome.technician?.user_id], {
      ticketId: outcome.ticket.id,
      title: 'Penugasan tiket diperbarui',
      message: `${outcome.ticket.ticket_number}: ${outcome.technician ? `PIC ditugaskan kepada ${outcome.technician.name}.` : 'PIC tiket dihapus.'}`,
      type: 'ticket_assignment'
    }, req.user.id);
    publishTicketUpdate(outcome.ticket.id);
    res.json({ success: true, data: { ticket_id: outcome.ticket.id, assigned_name: outcome.technician?.name || null } });
  } catch (error) { fail(res, error, 'Gagal memperbarui PIC tiket'); }
};

exports.bulkAssign = async (req, res) => {
  const ids = req.body.ticket_ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 || ids.some((id) => !validId(id))) {
    return res.status(400).json({ success: false, message: 'Pilih 1 sampai 100 tiket yang valid' });
  }
  if (!validId(req.body.technician_id)) return res.status(400).json({ success: false, message: 'Teknisi wajib dipilih' });
  try {
    const outcome = await db.transaction(async (client) => {
      const technician = await findTechnician(client, req.body.technician_id);
      if (!technician) {
        const error = new Error('Teknisi tidak tersedia');
        error.status = 400;
        throw error;
      }
      const uniqueIds = [...new Set(ids.map(Number))];
      const tickets = await client.query(
        `SELECT id, ticket_number, created_by FROM tickets
         WHERE id = ANY($1::int[]) AND validation_status = 'approved'
           AND status IN ('Open', 'In Progress') FOR UPDATE`,
        [uniqueIds]
      );
      if (tickets.rows.length !== uniqueIds.length) {
        const error = new Error('Sebagian tiket tidak ditemukan atau tidak aktif');
        error.status = 400;
        throw error;
      }
      for (const ticket of tickets.rows) {
        await client.query(
          `UPDATE tickets SET assigned_technician_id = $1, assigned_to = $2,
             updated_at = CURRENT_TIMESTAMP WHERE id = $3`,
          [technician.id, technician.user_id, ticket.id]
        );
        await writeAuditLog(client, {
          actorId: req.user.id, action: 'ticket.bulk_assigned', entityType: 'ticket', entityId: ticket.id,
          details: { ticket_number: ticket.ticket_number, technician_id: technician.id, technician_name: technician.name }
        });
      }
      return { tickets: tickets.rows, technician };
    });
    for (const ticket of outcome.tickets) {
      await notifyUsers([ticket.created_by, outcome.technician.user_id], {
        ticketId: ticket.id, title: 'Tiket ditugaskan',
        message: `${ticket.ticket_number}: PIC ditugaskan kepada ${outcome.technician.name}.`,
        type: 'ticket_assignment'
      }, req.user.id);
      publishTicketUpdate(ticket.id);
    }
    res.json({ success: true, data: { assigned_count: outcome.tickets.length, technician: outcome.technician.name } });
  } catch (error) { fail(res, error, 'Gagal membagi tugas tiket'); }
};

exports.listAdminFaqs = async (req, res) => {
  try {
    const result = await db.query('SELECT id, category, question, answer, sort_order, is_active, created_at, updated_at FROM faqs ORDER BY sort_order, id');
    res.json({ success: true, data: result.rows });
  } catch (error) { fail(res, error, 'Gagal mengambil FAQ Admin'); }
};

function validFaq(body) {
  return typeof body.category === 'string' && body.category.trim() && body.category.trim().length <= 100 &&
    typeof body.question === 'string' && body.question.trim() && body.question.trim().length <= 255 &&
    typeof body.answer === 'string' && body.answer.trim() &&
    Number.isInteger(Number(body.sort_order ?? 0)) &&
    (body.is_active === undefined || typeof body.is_active === 'boolean');
}

exports.createFaq = async (req, res) => {
  if (!validFaq(req.body)) return res.status(400).json({ success: false, message: 'Data FAQ tidak valid' });
  try {
    const { category, question, answer, sort_order = 0, is_active = true } = req.body;
    const faq = await db.transaction(async (client) => {
      const result = await client.query(
        'INSERT INTO faqs (category, question, answer, sort_order, is_active) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [category.trim(), question.trim(), answer.trim(), Number(sort_order), is_active]
      );
      await writeAuditLog(client, { actorId: req.user.id, action: 'faq.created', entityType: 'faq', entityId: result.rows[0].id, details: { category: category.trim(), question: question.trim() } });
      return result.rows[0];
    });
    res.status(201).json({ success: true, data: faq });
  } catch (error) { fail(res, error, 'Gagal membuat FAQ'); }
};

exports.updateFaq = async (req, res) => {
  if (!validId(req.params.id) || !validFaq(req.body)) return res.status(400).json({ success: false, message: 'Data FAQ tidak valid' });
  try {
    const { category, question, answer, sort_order = 0, is_active = true } = req.body;
    const faq = await db.transaction(async (client) => {
      const result = await client.query(
        `UPDATE faqs SET category = $1, question = $2, answer = $3, sort_order = $4,
         is_active = $5, updated_at = CURRENT_TIMESTAMP WHERE id = $6 RETURNING *`,
        [category.trim(), question.trim(), answer.trim(), Number(sort_order), is_active, req.params.id]
      );
      if (!result.rows.length) return null;
      await writeAuditLog(client, { actorId: req.user.id, action: 'faq.updated', entityType: 'faq', entityId: req.params.id, details: { category: category.trim(), question: question.trim(), is_active } });
      return result.rows[0];
    });
    if (!faq) return res.status(404).json({ success: false, message: 'FAQ tidak ditemukan' });
    res.json({ success: true, data: faq });
  } catch (error) { fail(res, error, 'Gagal memperbarui FAQ'); }
};

exports.deleteFaq = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ success: false, message: 'ID FAQ tidak valid' });
  try {
    const deactivated = await db.transaction(async (client) => {
      const result = await client.query('UPDATE faqs SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id', [req.params.id]);
      if (!result.rows.length) return false;
      await writeAuditLog(client, { actorId: req.user.id, action: 'faq.deactivated', entityType: 'faq', entityId: req.params.id });
      return true;
    });
    if (!deactivated) return res.status(404).json({ success: false, message: 'FAQ tidak ditemukan' });
    res.json({ success: true, message: 'FAQ dinonaktifkan' });
  } catch (error) { fail(res, error, 'Gagal menonaktifkan FAQ'); }
};

function validateAnnouncement(body) {
  if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 255 ||
      typeof body.message !== 'string' || !body.message.trim() ||
      !severities.includes(body.severity || 'info') ||
      (body.is_active !== undefined && typeof body.is_active !== 'boolean') ||
      (body.show_on_public !== undefined && typeof body.show_on_public !== 'boolean')) return false;
  const startsAt = body.starts_at || null;
  const endsAt = body.ends_at || null;
  return (!startsAt || !Number.isNaN(Date.parse(startsAt))) &&
    (!endsAt || !Number.isNaN(Date.parse(endsAt))) &&
    (!startsAt || !endsAt || Date.parse(startsAt) <= Date.parse(endsAt));
}

exports.listAnnouncements = async (req, res) => {
  try {
    const result = await db.query('SELECT id, title, message, severity, is_active, show_on_public, starts_at, ends_at, created_at, updated_at FROM announcements ORDER BY created_at DESC');
    res.json({ success: true, data: result.rows });
  } catch (error) { fail(res, error, 'Gagal mengambil pengumuman'); }
};

exports.createAnnouncement = async (req, res) => {
  if (!validateAnnouncement(req.body)) return res.status(400).json({ success: false, message: 'Data pengumuman tidak valid' });
  const { title, message, severity = 'info', is_active = true, show_on_public = true, starts_at = null, ends_at = null } = req.body;
  try {
    const announcement = await db.transaction(async (client) => {
      const result = await client.query(
        `INSERT INTO announcements (title, message, severity, is_active, show_on_public, starts_at, ends_at, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [title.trim(), message.trim(), severity, is_active, show_on_public, starts_at, ends_at, req.user.id]
      );
      await writeAuditLog(client, { actorId: req.user.id, action: 'announcement.created', entityType: 'announcement', entityId: result.rows[0].id, details: { title: title.trim(), severity } });
      return result.rows[0];
    });
    res.status(201).json({ success: true, data: announcement });
  } catch (error) { fail(res, error, 'Gagal membuat pengumuman'); }
};

exports.updateAnnouncement = async (req, res) => {
  if (!validId(req.params.id) || !validateAnnouncement(req.body)) return res.status(400).json({ success: false, message: 'Data pengumuman tidak valid' });
  const { title, message, severity = 'info', is_active = true, show_on_public = true, starts_at = null, ends_at = null } = req.body;
  try {
    const announcement = await db.transaction(async (client) => {
      const result = await client.query(
        `UPDATE announcements SET title = $1, message = $2, severity = $3, is_active = $4,
         show_on_public = $5, starts_at = $6, ends_at = $7, updated_at = CURRENT_TIMESTAMP
         WHERE id = $8 RETURNING *`,
        [title.trim(), message.trim(), severity, is_active, show_on_public, starts_at, ends_at, req.params.id]
      );
      if (!result.rows.length) return null;
      await writeAuditLog(client, { actorId: req.user.id, action: 'announcement.updated', entityType: 'announcement', entityId: req.params.id, details: { title: title.trim(), severity, is_active } });
      return result.rows[0];
    });
    if (!announcement) return res.status(404).json({ success: false, message: 'Pengumuman tidak ditemukan' });
    res.json({ success: true, data: announcement });
  } catch (error) { fail(res, error, 'Gagal memperbarui pengumuman'); }
};

exports.deleteAnnouncement = async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ success: false, message: 'ID pengumuman tidak valid' });
  try {
    const deactivated = await db.transaction(async (client) => {
      const result = await client.query('UPDATE announcements SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id', [req.params.id]);
      if (!result.rows.length) return false;
      await writeAuditLog(client, { actorId: req.user.id, action: 'announcement.deactivated', entityType: 'announcement', entityId: req.params.id });
      return true;
    });
    if (!deactivated) return res.status(404).json({ success: false, message: 'Pengumuman tidak ditemukan' });
    res.json({ success: true, message: 'Pengumuman dinonaktifkan' });
  } catch (error) { fail(res, error, 'Gagal menonaktifkan pengumuman'); }
};

exports.listAuditLogs = async (req, res) => {
  const { action = '', entity = '', search = '', date_from, date_to } = req.query;
  const parsedPage = Number.parseInt(req.query.page, 10) || 1;
  const page = Math.min(1000000, Math.max(1, parsedPage));
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
  if ([action, entity, search].some((value) => typeof value !== 'string' || value.length > 200) ||
      (date_from && !validDate(date_from)) ||
      (date_to && !validDate(date_to)) ||
      (date_from && date_to && date_from > date_to)) {
    return res.status(400).json({ success: false, message: 'Filter audit log tidak valid' });
  }
  const values = [];
  const conditions = [];
  const bind = (value) => { values.push(value); return `$${values.length}`; };
  if (action) conditions.push(`l.action ILIKE ${bind(`%${action}%`)}`);
  if (entity) conditions.push(`l.entity_type ILIKE ${bind(`%${entity}%`)}`);
  if (search) {
    const terms = Array.from({ length: 5 }, () => bind(`%${search}%`));
    conditions.push(`(l.action ILIKE ${terms[0]} OR l.entity_type ILIKE ${terms[1]} OR l.entity_id ILIKE ${terms[2]} OR COALESCE(u.name, '') ILIKE ${terms[3]} OR l.details::text ILIKE ${terms[4]})`);
  }
  if (date_from) conditions.push(`l.created_at >= ${bind(date_from)}::date`);
  if (date_to) conditions.push(`l.created_at < (${bind(date_to)}::date + INTERVAL '1 day')`);
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  try {
    const [rows, count] = await Promise.all([
      db.query(
        `SELECT l.id, l.actor_id, u.name AS actor_name, u.email AS actor_email,
                l.action, l.entity_type, l.entity_id, l.details, l.created_at
         FROM audit_logs l LEFT JOIN users u ON u.id = l.actor_id
         ${where} ORDER BY l.created_at DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, limit, (page - 1) * limit]
      ),
      db.query(`SELECT COUNT(*)::int AS total FROM audit_logs l
        LEFT JOIN users u ON u.id = l.actor_id ${where}`, values)
    ]);
    res.json({ success: true, data: rows.rows, pagination: { page, limit, total: count.rows[0].total, totalPages: Math.ceil(count.rows[0].total / limit) } });
  } catch (error) { fail(res, error, 'Gagal mengambil audit log'); }
};

const { pool } = require('../config/db');

const slaHours = { Critical: 4, High: 8, Medium: 24, Low: 48 };
const latestPublicCommentJoin = `LEFT JOIN LATERAL (
  SELECT tc.created_at, tc.author_type,
         COALESCE(NULLIF(TRIM(tc.author_name), ''), u.name, 'Pelapor') AS author_name,
         LEFT(tc.body, 120) AS preview
  FROM ticket_comments tc
  LEFT JOIN users u ON u.id = tc.author_id
  WHERE tc.ticket_id = t.id AND tc.is_internal = FALSE
  ORDER BY tc.created_at DESC, tc.id DESC
  LIMIT 1
) lc ON TRUE`;
const needsReplyExpression = `(COALESCE(lc.author_type = 'reporter', FALSE) AND t.status <> 'Closed')`;

async function createTicket(ticketData, client = pool) {
  const request = ticketData.type === 'request';
  const details = request ? ticketData.detailPermintaan : ticketData.deskripsiGangguan;
  const allocated = await client.query("SELECT nextval(pg_get_serial_sequence('tickets', 'id')) AS id");
  const id = Number(allocated.rows[0].id);
  const ticketNumber = `TKT-${new Date().getFullYear()}-${String(id).padStart(4, '0')}`;
  const dueAt = new Date(Date.now() + slaHours[ticketData.priority || 'Medium'] * 60 * 60 * 1000);
  const result = await client.query(
    `INSERT INTO tickets
       (id, ticket_number, ticket_type, subject, department, description,
        detail_permintaan, nama_aset, deskripsi_gangguan, category_id, status,
        priority, created_by, due_at, validation_status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'Open', $11, $12, $13, 'approved')
     RETURNING *`,
    [
      id,
      ticketNumber,
      ticketData.type,
      ticketData.subject,
      ticketData.department,
      details,
      request ? details : null,
      request ? null : ticketData.namaAset,
      request ? null : details,
      ticketData.categoryId,
      ticketData.priority || 'Medium',
      ticketData.createdBy,
      dueAt
    ]
  );
  return result.rows[0];
}

async function getTicketById(ticketId, client = pool, forUpdate = false) {
  const result = await client.query(
    `SELECT t.*, creator.name AS creator_name,
            COALESCE(tech.name, u.name) AS assigned_name,
            tech.user_id AS assigned_technician_user_id,
            parent_t.ticket_number AS parent_ticket_number,
            category.name AS category_name,
            (t.due_at < CURRENT_TIMESTAMP AND t.status NOT IN ('Resolved', 'Closed')) AS overdue
     FROM tickets t
     LEFT JOIN users creator ON creator.id = t.created_by
     LEFT JOIN users u ON u.id = t.assigned_to
     LEFT JOIN technicians tech ON tech.id = t.assigned_technician_id
       OR (t.assigned_technician_id IS NULL AND tech.user_id = t.assigned_to)
     LEFT JOIN ticket_categories category ON category.id = t.category_id
     LEFT JOIN tickets parent_t ON parent_t.id = t.parent_ticket_id
     WHERE (t.id::text = $1 OR t.ticket_number = $1)
       AND t.validation_status = 'approved'
     ${forUpdate ? 'FOR UPDATE OF t' : ''}`,
    [String(ticketId)]
  );
  return result.rows[0] || null;
}

async function getFollowUpTickets(parentTicketId) {
  const result = await pool.query(
    `SELECT id, ticket_number, subject, status, created_at
     FROM tickets
     WHERE parent_ticket_id = $1
       AND validation_status = 'approved'
     ORDER BY created_at ASC, id ASC`,
    [parentTicketId]
  );
  return result.rows;
}

async function getMergedTicketsCount(parentTicketId) {
  const result = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM tickets
     WHERE parent_ticket_id = $1
       AND validation_status = 'merged'`,
    [parentTicketId]
  );
  return result.rows[0]?.total || 0;
}

async function getTickets(filters = {}) {
  const conditions = ["t.validation_status = 'approved'"];
  const values = [];
  if (filters.createdBy !== undefined && filters.createdBy !== null) {
    values.push(filters.createdBy);
    conditions.push(`t.created_by = $${values.length}`);
  }
  if (filters.agentId !== undefined && filters.agentId !== null) {
    values.push(filters.agentId);
    conditions.push(`(t.assigned_to = $${values.length}
      OR (t.assigned_to IS NULL AND t.assigned_technician_id IS NULL))`);
  }
  for (const [key, column] of [['status', 't.status'], ['priority', 't.priority'], ['type', 't.ticket_type']]) {
    if (filters[key]) {
      if (key === 'status' && filters.status === 'active') {
        conditions.push(`${column} IN ('Open', 'In Progress')`);
      } else if (key === 'status' && filters.status === 'archived') {
        conditions.push(`${column} IN ('Resolved', 'Closed')`);
      } else {
        values.push(filters[key]);
        conditions.push(`${column} = $${values.length}`);
      }
    }
  }
  if (filters.overdue === true) {
    conditions.push("t.due_at < CURRENT_TIMESTAMP AND t.status NOT IN ('Resolved', 'Closed')");
  } else if (filters.overdue === false) {
    conditions.push("(t.due_at IS NULL OR t.due_at >= CURRENT_TIMESTAMP OR t.status IN ('Resolved', 'Closed'))");
  }
  if (filters.categoryId) {
    values.push(filters.categoryId);
    conditions.push(`t.category_id = $${values.length}`);
  }
  if (filters.assignedTo === 'unassigned') {
    conditions.push('t.assigned_to IS NULL');
  } else if (filters.assignedTo) {
    values.push(filters.assignedTo);
    conditions.push(`t.assigned_to = $${values.length}`);
  }
  if (filters.dateFrom) {
    values.push(filters.dateFrom);
    conditions.push(`t.created_at >= $${values.length}::date`);
  }
  if (filters.dateTo) {
    values.push(filters.dateTo);
    conditions.push(`t.created_at < ($${values.length}::date + INTERVAL '1 day')`);
  }
  if (filters.search) {
    values.push(`%${filters.search}%`);
    conditions.push(`(t.ticket_number ILIKE $${values.length}
      OR t.subject ILIKE $${values.length}
      OR t.description ILIKE $${values.length}
      OR t.reporter_name ILIKE $${values.length}
      OR creator.name ILIKE $${values.length})`);
  }
  if (filters.needsReply === true) {
    conditions.push(needsReplyExpression);
  } else if (filters.needsReply === false) {
    conditions.push(`NOT ${needsReplyExpression}`);
  }
  if (filters.hasComments === true) {
    conditions.push('lc.created_at IS NOT NULL');
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const joins = `LEFT JOIN users creator ON creator.id = t.created_by
    ${latestPublicCommentJoin}`;
  const countResult = await pool.query(`SELECT COUNT(*)::int AS total FROM tickets t ${joins} ${where}`, values);
  const total = countResult.rows[0].total;
  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const offset = (page - 1) * limit;
  const queryValues = values.concat([limit, offset]);
  const orderBy = filters.sort === 'reply_desc'
    ? `ORDER BY ${needsReplyExpression} DESC, lc.created_at DESC NULLS LAST, t.updated_at DESC, t.id DESC`
    : 'ORDER BY t.created_at DESC';
  const result = await pool.query(
    `SELECT t.*, COALESCE(NULLIF(TRIM(t.reporter_name), ''), creator.name) AS creator_name,
            COALESCE(tech.name, u.name) AS assigned_name,
            tech.user_id AS assigned_technician_user_id,
            parent_t.ticket_number AS parent_ticket_number,
            category.name AS category_name,
            (t.due_at < CURRENT_TIMESTAMP AND t.status NOT IN ('Resolved', 'Closed')) AS overdue,
            lc.created_at AS last_public_comment_at,
            lc.author_type AS last_public_comment_author_type,
            lc.author_name AS last_public_comment_author_name,
            lc.preview AS last_public_comment_preview,
            ${needsReplyExpression} AS needs_reply
     FROM tickets t
     ${joins}
     LEFT JOIN users u ON u.id = t.assigned_to
     LEFT JOIN technicians tech ON tech.id = t.assigned_technician_id
       OR (t.assigned_technician_id IS NULL AND tech.user_id = t.assigned_to)
     LEFT JOIN ticket_categories category ON category.id = t.category_id
     LEFT JOIN tickets parent_t ON parent_t.id = t.parent_ticket_id
     ${where}
     ${orderBy}
     LIMIT $${queryValues.length - 1} OFFSET $${queryValues.length}`,
    queryValues
  );
  return { rows: result.rows, total, page, limit, totalPages: Math.ceil(total / limit) };
}

async function getNeedsReplyCounts(userId) {
  const result = await pool.query(
    `SELECT COUNT(*) FILTER (
              WHERE ${needsReplyExpression} AND t.assigned_to = $1
            )::int AS needs_reply_mine_count,
            COUNT(*) FILTER (WHERE ${needsReplyExpression})::int AS needs_reply_queue_count
     FROM tickets t
     ${latestPublicCommentJoin}
     WHERE t.validation_status = 'approved'`,
    [userId]
  );
  return result.rows[0];
}

async function getTicketNeedsReply(ticketId) {
  const result = await pool.query(
    `SELECT ${needsReplyExpression} AS needs_reply
     FROM tickets t
     ${latestPublicCommentJoin}
     WHERE t.id = $1 AND t.validation_status = 'approved'`,
    [ticketId]
  );
  return Boolean(result.rows[0]?.needs_reply);
}

async function updateTicket(ticketId, fields, client = pool) {
  const allowedFields = ['status', 'priority', 'category_id', 'assigned_to', 'assigned_technician_id', 'due_at', 'resolved_at', 'closed_at'];
  const updates = Object.entries(fields).filter(([key]) => allowedFields.includes(key));
  if (!updates.length) return null;
  const values = updates.map(([, value]) => value);
  const setClause = updates.map(([key], index) => `${key} = $${index + 1}`).join(', ');
  values.push(String(ticketId));
  const result = await client.query(
    `UPDATE tickets SET ${setClause}, updated_at = CURRENT_TIMESTAMP
     WHERE id::text = $${values.length} OR ticket_number = $${values.length}
     RETURNING *`,
    values
  );
  return result.rows[0] || null;
}

async function getFollowUpTickets(parentTicketId) {
  const result = await pool.query(
    `SELECT id, ticket_number, subject, status, created_at
     FROM tickets
     WHERE parent_ticket_id = $1
       AND validation_status = 'approved'
     ORDER BY created_at ASC, id ASC`,
    [parentTicketId]
  );
  return result.rows;
}

async function getMergedTicketsCount(parentTicketId) {
  const result = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM tickets
     WHERE parent_ticket_id = $1
       AND validation_status = 'merged'`,
    [parentTicketId]
  );
  return result.rows[0]?.total || 0;
}

async function addActivity(activity, client = pool) {
  const result = await client.query(
    `INSERT INTO ticket_activities
       (ticket_id, actor_id, action, old_value, new_value, note, is_internal)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, ticket_id, actor_id, action, old_value, new_value, note, is_internal, created_at`,
    [activity.ticketId, activity.actorId || null, activity.action, activity.oldValue || null,
      activity.newValue || null, activity.note || null, Boolean(activity.isInternal)]
  );
  return result.rows[0];
}

async function getTicketStatistics(filters = {}) {
  const conditions = ["validation_status = 'approved'"];
  const values = [];
  if (filters.createdBy !== undefined) {
    values.push(filters.createdBy);
    conditions.push(`created_by = $${values.length}`);
  }
  if (filters.agentId !== undefined) {
    values.push(filters.agentId);
    conditions.push(`(assigned_to = $${values.length}
      OR (assigned_to IS NULL AND assigned_technician_id IS NULL))`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await pool.query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE status IN ('Open', 'In Progress'))::int AS active,
            COUNT(*) FILTER (WHERE status = 'Open')::int AS open,
            COUNT(*) FILTER (WHERE status = 'In Progress')::int AS in_progress,
            COUNT(*) FILTER (WHERE status = 'Resolved')::int AS resolved,
            COUNT(*) FILTER (WHERE status = 'Closed')::int AS closed,
            COUNT(*) FILTER (WHERE due_at < CURRENT_TIMESTAMP AND status NOT IN ('Resolved', 'Closed'))::int AS overdue,
            COUNT(*) FILTER (WHERE status IN ('Open', 'In Progress')
              AND assigned_technician_id IS NULL AND assigned_to IS NULL)::int AS unassigned
     FROM tickets ${where}`,
    values
  );
  return result.rows[0];
}

module.exports = {
  createTicket,
  getTicketById,
  getFollowUpTickets,
  getMergedTicketsCount,
  getTickets,
  getNeedsReplyCounts,
  getTicketNeedsReply,
  updateTicket,
  addActivity,
  getTicketStatistics
};

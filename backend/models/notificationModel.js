const { pool } = require('../config/db');

async function listForUser(userId, limit = 20) {
  const [notifications, count] = await Promise.all([
    pool.query(
      `SELECT id, user_id, ticket_id, title, message, type, target_url, is_read, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT $2`,
      [userId, limit]
    ),
    pool.query(
      'SELECT COUNT(*)::int AS unread_count FROM notifications WHERE user_id = $1 AND is_read = FALSE',
      [userId]
    )
  ]);
  return { notifications: notifications.rows, unreadCount: count.rows[0].unread_count };
}

async function markRead(userId, notificationId) {
  const result = await pool.query(
    `UPDATE notifications SET is_read = TRUE
     WHERE id = $1 AND user_id = $2
     RETURNING id, user_id, ticket_id, title, message, type, target_url, is_read, created_at`,
    [notificationId, userId]
  );
  return result.rows[0] || null;
}

async function markAllRead(userId) {
  const result = await pool.query(
    'UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE',
    [userId]
  );
  return result.rowCount;
}

async function createForUser({ userId, ticketId, title, message, type }) {
  const result = await pool.query(
    `INSERT INTO notifications (user_id, ticket_id, title, message, type)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [userId, ticketId, title, message, type]
  );
  return result.rows[0];
}

async function getActiveUser(userId) {
  const result = await pool.query(
    'SELECT id FROM users WHERE id = $1 AND is_active = TRUE',
    [userId]
  );
  return result.rows[0] || null;
}

async function listActiveAdmins() {
  const result = await pool.query(
    "SELECT id FROM users WHERE role = 'admin' AND is_active = TRUE"
  );
  return result.rows;
}

async function upsertReporterReply({ userId, ticketId, title, message, targetUrl }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
      [String(userId), targetUrl]
    );
    const existing = await client.query(
      `SELECT id FROM notifications
       WHERE user_id = $1 AND target_url = $2 AND type = 'reporter_reply' AND is_read = FALSE
       ORDER BY created_at DESC, id DESC
       FOR UPDATE`,
      [userId, targetUrl]
    );
    if (existing.rows.length) {
      const keepId = existing.rows[0].id;
      await client.query(
        `UPDATE notifications SET is_read = TRUE
         WHERE user_id = $1 AND target_url = $2 AND type = 'reporter_reply'
           AND is_read = FALSE AND id <> $3`,
        [userId, targetUrl, keepId]
      );
      await client.query(
        `UPDATE notifications
         SET ticket_id = $2, title = $3, message = $4, created_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [keepId, ticketId, title, message]
      );
    } else {
      await client.query(
        `INSERT INTO notifications
           (user_id, ticket_id, title, message, type, target_url, is_read)
         VALUES ($1, $2, $3, $4, 'reporter_reply', $5, FALSE)`,
        [userId, ticketId, title, message, targetUrl]
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function upsertPendingValidationSummary() {
  const [admins, pending] = await Promise.all([
    pool.query("SELECT id FROM users WHERE role = 'admin' AND is_active = TRUE"),
    pool.query(
      `SELECT COUNT(*)::int AS count, MIN(id) AS ticket_id
       FROM tickets WHERE validation_status = 'pending'`
    )
  ]);
  const count = pending.rows[0].count;
  const ticketId = pending.rows[0].ticket_id;
  if (!count) {
    await pool.query(
      `UPDATE notifications SET is_read = TRUE, message = 'Tidak ada pengajuan yang menunggu validasi.'
       WHERE type = 'ticket_validation_summary'`
    );
    return;
  }
  for (const admin of admins.rows) {
    await pool.query(
      `INSERT INTO notifications (user_id, ticket_id, title, message, type, target_url)
       VALUES ($1, $2, 'Pengajuan menunggu validasi',
               $3, 'ticket_validation_summary', '/admin/validations')
       ON CONFLICT (user_id) WHERE type = 'ticket_validation_summary'
       DO UPDATE SET ticket_id = EXCLUDED.ticket_id, title = EXCLUDED.title,
                     message = EXCLUDED.message, target_url = EXCLUDED.target_url,
                     is_read = FALSE, created_at = CURRENT_TIMESTAMP`,
      [admin.id, ticketId, `${count} pengajuan publik menunggu validasi`]
    );
  }
}

module.exports = {
  listForUser,
  markRead,
  markAllRead,
  createForUser,
  getActiveUser,
  listActiveAdmins,
  upsertReporterReply,
  upsertPendingValidationSummary
};

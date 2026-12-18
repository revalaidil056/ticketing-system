const { pool } = require('../config/db');

async function listForUser(userId, limit = 20) {
  const [notifications, count] = await Promise.all([
    pool.query(
      `SELECT id, user_id, ticket_id, title, message, type, is_read, created_at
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
     RETURNING id, user_id, ticket_id, title, message, type, is_read, created_at`,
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

module.exports = { listForUser, markRead, markAllRead, createForUser };

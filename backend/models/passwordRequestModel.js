const { pool } = require('../config/db');

async function lockUser(userId, client) {
  const result = await client.query(
    'SELECT id FROM users WHERE id = $1 FOR UPDATE',
    [userId]
  );
  return result.rows[0] || null;
}

async function expireApprovedForUser(userId, client) {
  await client.query(
    `UPDATE password_change_requests
     SET status = 'expired'
     WHERE user_id = $1
       AND status = 'approved'
       AND expires_at <= NOW()`,
    [userId]
  );
}

async function expireAllApproved(client = pool) {
  await client.query(
    `UPDATE password_change_requests
     SET status = 'expired'
     WHERE status = 'approved'
       AND expires_at <= NOW()`
  );
}

async function findOpenRequest(userId, client) {
  const result = await client.query(
    `SELECT id, status
     FROM password_change_requests
     WHERE user_id = $1
       AND (
         status = 'pending'
         OR (status = 'approved' AND expires_at > NOW())
       )
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId]
  );
  return result.rows[0] || null;
}

async function createRequest({ userId, reason }, client) {
  const result = await client.query(
    `INSERT INTO password_change_requests (user_id, reason, status)
     VALUES ($1, $2, 'pending')
     RETURNING id, user_id, reason, status, created_at`,
    [userId, reason]
  );
  return result.rows[0];
}

async function getLatestForUser(userId, client = pool) {
  const result = await client.query(
    `SELECT id, user_id, reason, status, reviewed_by, review_note,
            reviewed_at, expires_at, used_at, created_at
     FROM password_change_requests
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT 1`,
    [userId]
  );
  return result.rows[0] || null;
}

async function listRequests(status, client = pool) {
  const result = await client.query(
    `SELECT request.id, request.user_id, request.reason, request.status,
            request.reviewed_by, request.review_note, request.reviewed_at,
            request.expires_at, request.used_at, request.created_at,
            account.name AS user_name, account.email AS user_email,
            reviewer.name AS reviewer_name, reviewer.email AS reviewer_email
     FROM password_change_requests request
     JOIN users account ON account.id = request.user_id
     LEFT JOIN users reviewer ON reviewer.id = request.reviewed_by
     WHERE ($1::varchar IS NULL OR request.status = $1)
     ORDER BY (request.status = 'pending') DESC, request.created_at DESC, request.id DESC`,
    [status || null]
  );
  return result.rows;
}

async function getRequestById(requestId, client, forUpdate = false) {
  const result = await client.query(
    `SELECT id, user_id, reason, status, reviewed_by, review_note,
            reviewed_at, expires_at, used_at, created_at
     FROM password_change_requests
     WHERE id = $1${forUpdate ? ' FOR UPDATE' : ''}`,
    [requestId]
  );
  return result.rows[0] || null;
}

async function findActiveApproval(userId, excludeId, client) {
  const result = await client.query(
    `SELECT id
     FROM password_change_requests
     WHERE user_id = $1
       AND status = 'approved'
       AND expires_at > NOW()
       AND id <> $2
     LIMIT 1`,
    [userId, excludeId]
  );
  return result.rows[0] || null;
}

async function approveRequest(requestId, reviewerId, reviewNote, client) {
  const result = await client.query(
    `UPDATE password_change_requests
     SET status = 'approved',
         reviewed_by = $2,
         review_note = $3,
         reviewed_at = NOW(),
         expires_at = NOW() + INTERVAL '60 minutes'
     WHERE id = $1 AND status = 'pending'
     RETURNING id, user_id, reason, status, reviewed_by, review_note,
               reviewed_at, expires_at, used_at, created_at`,
    [requestId, reviewerId, reviewNote]
  );
  return result.rows[0] || null;
}

async function rejectRequest(requestId, reviewerId, reviewNote, client) {
  const result = await client.query(
    `UPDATE password_change_requests
     SET status = 'rejected',
         reviewed_by = $2,
         review_note = $3,
         reviewed_at = NOW()
     WHERE id = $1 AND status = 'pending'
     RETURNING id, user_id, reason, status, reviewed_by, review_note,
               reviewed_at, expires_at, used_at, created_at`,
    [requestId, reviewerId, reviewNote]
  );
  return result.rows[0] || null;
}

async function consumeApprovedRequest(userId, client) {
  const result = await client.query(
    `UPDATE password_change_requests
     SET status = 'used', used_at = NOW()
     WHERE user_id = $1
       AND status = 'approved'
       AND expires_at > NOW()
     RETURNING id`,
    [userId]
  );
  return result.rows[0] || null;
}

module.exports = {
  lockUser,
  expireApprovedForUser,
  expireAllApproved,
  findOpenRequest,
  createRequest,
  getLatestForUser,
  listRequests,
  getRequestById,
  findActiveApproval,
  approveRequest,
  rejectRequest,
  consumeApprovedRequest
};

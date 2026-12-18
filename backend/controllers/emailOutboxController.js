const { pool } = require('../config/db');

exports.summary = async (req, res) => {
  try {
    const [counts, failed] = await Promise.all([
      pool.query(
        `SELECT status, COUNT(*)::int AS count
         FROM email_outbox GROUP BY status`
      ),
      pool.query(
        `SELECT id, ticket_id, to_email, subject, attempts, max_attempts, last_error, updated_at
         FROM email_outbox WHERE status = 'failed'
         ORDER BY updated_at DESC, id DESC LIMIT 10`
      )
    ]);
    const summary = { pending: 0, processing: 0, sent: 0, failed: 0 };
    for (const row of counts.rows) summary[row.status] = row.count;
    res.json({ success: true, data: { ...summary, latestFailed: failed.rows } });
  } catch (error) {
    console.error('Error loading email outbox summary:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil status antrean email' });
  }
};

exports.retryFailed = async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE email_outbox
       SET status = 'pending', attempts = 0, next_retry_at = CURRENT_TIMESTAMP,
           last_error = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE status = 'failed'`
    );
    res.json({ success: true, data: { retriedCount: result.rowCount } });
  } catch (error) {
    console.error('Error retrying failed email outbox jobs:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengantrekan ulang email yang gagal' });
  }
};

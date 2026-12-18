const { pool } = require('../config/db');
const { sendEmail } = require('./emailSender');

async function enqueueEmail(clientOrPool, payload) {
  const result = await clientOrPool.query(
    `INSERT INTO email_outbox
       (ticket_id, to_email, subject, body_text, body_html, template_type)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      payload.ticket_id || null,
      payload.to_email,
      payload.subject,
      payload.body_text,
      payload.body_html || null,
      payload.template_type || 'ticket_validation'
    ]
  );
  return result.rows[0].id;
}

async function recoverStaleProcessing() {
  const result = await pool.query(
    `UPDATE email_outbox
     SET status = 'pending', next_retry_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP,
         last_error = COALESCE(last_error || E'\\n', '') || 'Recovered stale processing job'
     WHERE status = 'processing' AND updated_at < CURRENT_TIMESTAMP - INTERVAL '5 minutes'`
  );
  if (result.rowCount) console.warn(`[email-outbox] recovered ${result.rowCount} stale job(s)`);
}

async function claimBatch(limit) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const claimed = await client.query(
      `WITH jobs AS (
         SELECT id FROM email_outbox
         WHERE status = 'pending' AND next_retry_at <= CURRENT_TIMESTAMP
         ORDER BY next_retry_at, id
         LIMIT $1
         FOR UPDATE SKIP LOCKED
       )
       UPDATE email_outbox AS outbox
       SET status = 'processing', updated_at = CURRENT_TIMESTAMP
       FROM jobs
       WHERE outbox.id = jobs.id
       RETURNING outbox.id, outbox.ticket_id, outbox.to_email, outbox.subject,
                 outbox.body_text, outbox.body_html, outbox.attempts, outbox.max_attempts`,
      [limit]
    );
    await client.query('COMMIT');
    return claimed.rows;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function deliver(job) {
  try {
    const mode = await sendEmail(job);
    await pool.query(
      `UPDATE email_outbox
       SET status = 'sent', delivery_mode = $2, sent_at = CURRENT_TIMESTAMP,
           last_error = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [job.id, mode]
    );
  } catch (error) {
    const attempts = job.attempts + 1;
    const failed = attempts >= job.max_attempts;
    const delaySeconds = Math.min(3600, 5 * (2 ** Math.min(attempts - 1, 10)));
    await pool.query(
      `UPDATE email_outbox
       SET status = $2, attempts = $3,
           next_retry_at = CASE WHEN $2 = 'pending'
             THEN CURRENT_TIMESTAMP + ($4 * INTERVAL '1 second') ELSE next_retry_at END,
           last_error = $5, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [job.id, failed ? 'failed' : 'pending', attempts, delaySeconds, String(error.message || error).slice(0, 4000)]
    );
    console.error(`[email-outbox] delivery failed for job ${job.id}:`, error.message);
  }
}

async function processBatch(limit) {
  const jobs = await claimBatch(limit);
  for (const job of jobs) await deliver(job);
  return jobs.length;
}

function startEmailOutboxWorker() {
  const batchSize = Math.max(1, Math.min(100, Number(process.env.EMAIL_OUTBOX_BATCH_SIZE) || 15));
  const intervalMs = Math.max(1000, Number(process.env.EMAIL_OUTBOX_INTERVAL_MS) || 5000);
  let isRunning = false;
  let stopped = false;

  const tick = async () => {
    if (isRunning || stopped) return;
    isRunning = true;
    try {
      await processBatch(batchSize);
    } catch (error) {
      console.error('[email-outbox] worker batch failed:', error.message);
    } finally {
      isRunning = false;
    }
  };

  const timer = setInterval(tick, intervalMs);
  timer.unref();
  recoverStaleProcessing()
    .then(tick)
    .catch((error) => console.error('[email-outbox] recovery failed:', error.message));

  return () => {
    stopped = true;
    clearInterval(timer);
  };
}

module.exports = { enqueueEmail, processBatch, recoverStaleProcessing, startEmailOutboxWorker };

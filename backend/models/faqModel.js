const { pool } = require('../config/db');

async function listFaqs({ search = '', category = '' } = {}) {
  const conditions = ['is_active = TRUE'];
  const values = [];
  if (category) {
    values.push(category);
    conditions.push(`category = $${values.length}`);
  }
  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(question ILIKE $${values.length} OR answer ILIKE $${values.length} OR category ILIKE $${values.length})`);
  }
  const result = await pool.query(
    `SELECT id, category, question, answer, sort_order
     FROM faqs
     WHERE ${conditions.join(' AND ')}
     ORDER BY sort_order ASC, id ASC`,
    values
  );
  return result.rows;
}

module.exports = { listFaqs };

const { pool } = require('../config/db');

async function listCategories(includeInactive = false) {
  const result = await pool.query(
    `SELECT id, name, description, is_active, created_at, updated_at
     FROM ticket_categories
     WHERE ($1::boolean OR is_active = TRUE)
     ORDER BY name`,
    [includeInactive]
  );
  return result.rows;
}

async function getActiveCategory(id, client = pool) {
  const result = await client.query(
    'SELECT id, name FROM ticket_categories WHERE id = $1 AND is_active = TRUE',
    [id]
  );
  return result.rows[0] || null;
}

async function createCategory({ name, description }, client = pool) {
  const result = await client.query(
    `INSERT INTO ticket_categories (name, description)
     VALUES ($1, $2)
     RETURNING id, name, description, is_active, created_at`,
    [name, description || null]
  );
  return result.rows[0];
}

async function updateCategory(id, { name, description, is_active }, client = pool) {
  const result = await client.query(
    `UPDATE ticket_categories
     SET name = COALESCE($1, name),
         description = COALESCE($2, description),
         is_active = COALESCE($3, is_active),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $4
     RETURNING id, name, description, is_active, updated_at`,
    [name ?? null, description ?? null, is_active ?? null, id]
  );
  return result.rows[0] || null;
}

module.exports = { listCategories, getActiveCategory, createCategory, updateCategory };

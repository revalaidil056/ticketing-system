/**
 * ================================================
 * USER MODEL - PT XYZ Ticketing System
 * Query/Model untuk operasi User (CRUD)
 * ================================================
 */

const { pool } = require('../config/db');

/**
 * Buat user baru (register)
 */
async function createUser(userData, client = pool) {
  const query = `
    INSERT INTO users (email, password_hash, name, role, department, is_active)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id, email, name, role, department, is_active, created_at
  `;
  
  try {
    const result = await client.query(query, [
      userData.email,
      userData.passwordHash,
      userData.name,
      userData.role || 'agent',
      userData.department || '',
      userData.isActive !== false ? true : false
    ]);
    return result.rows[0];
  } catch (error) {
    console.error('❌ Error creating user:', error.message);
    throw error;
  }
}

/**
 * Ambil user berdasarkan ID
 */
async function getUserById(userId, client = pool) {
  const query = `
    SELECT id, email, password_hash, name, role, department, is_active, created_at
    FROM users
    WHERE id = $1
  `;
  
  try {
    const result = await client.query(query, [userId]);
    return result.rows[0];
  } catch (error) {
    console.error('❌ Error getting user by ID:', error.message);
    throw new Error('User tidak ditemukan');
  }
}

/**
 * Ambil user berdasarkan email
 */
async function getUserByEmail(email, client = pool) {
  const query = `
    SELECT id, email, password_hash, name, role, department, is_active, created_at
    FROM users
    WHERE lower(email) = lower($1)
  `;
  
  try {
    const result = await client.query(query, [email]);
    return result.rows[0];
  } catch (error) {
    console.error('❌ Error getting user by email:', error.message);
    throw new Error('User tidak ditemukan');
  }
}

/**
 * Ambil semua users
 */
async function getAllUsers(search = '', client = pool) {
  const query = `
    SELECT id, email, name, role, department, is_active, created_at
    FROM users
    WHERE ($1 = '' OR name ILIKE $2 OR email ILIKE $2 OR department ILIKE $2)
    ORDER BY created_at DESC
  `;
  
  try {
    const result = await client.query(query, [search, `%${search}%`]);
    return result.rows;
  } catch (error) {
    console.error('❌ Error getting all users:', error.message);
    throw new Error('Gagal mengambil data users');
  }
}

/**
 * Update user information
 */
async function updateUser(userId, updates, client = pool) {
  const fields = [];
  const values = [];
  
  if (updates.name !== undefined) {
    fields.push('name = $' + (values.length + 1));
    values.push(updates.name);
  }
  
  if (updates.department !== undefined) {
    fields.push('department = $' + (values.length + 1));
    values.push(updates.department);
  }
  
  if (updates.role !== undefined) {
    fields.push('role = $' + (values.length + 1));
    values.push(updates.role);
  }

  if (updates.is_active !== undefined) {
    fields.push('is_active = $' + (values.length + 1));
    values.push(updates.is_active);
  }
  
  if (fields.length === 0) {
    throw new Error('Tidak ada field yang diupdate');
  }
  
  fields.push('updated_at = CURRENT_TIMESTAMP');
  
  const query = `
    UPDATE users
    SET ${fields.join(', ')}
    WHERE id = $${values.length + 1}
    RETURNING id, email, name, role, department, is_active, updated_at
  `;
  
  values.push(userId);
  
  try {
    const result = await client.query(query, values);
    return result.rows[0];
  } catch (error) {
    console.error('❌ Error updating user:', error.message);
    throw new Error('Gagal update data user');
  }
}

/**
 * Update password user
 */
async function updateUserPassword(userId, newPasswordHash, client = pool) {
  const query = `
    UPDATE users
    SET password_hash = $1, updated_at = CURRENT_TIMESTAMP
    WHERE id = $2
    RETURNING id, email, name, updated_at
  `;
  
  try {
    const result = await client.query(query, [newPasswordHash, userId]);
    return result.rows[0];
  } catch (error) {
    console.error('❌ Error updating user password:', error.message);
    throw new Error('Gagal update password');
  }
}

async function getAgents() {
  const result = await pool.query(
    `SELECT id, name, email, department
     FROM users WHERE role = 'agent' AND is_active = TRUE ORDER BY name`
  );
  return result.rows;
}

/**
 * Soft delete user
 */
async function deleteUser(userId) {
  const query = `
    UPDATE users
    SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING id, email, name, updated_at
  `;
  
  try {
    const result = await pool.query(query, [userId]);
    return result.rows[0];
  } catch (error) {
    console.error('❌ Error deleting user:', error.message);
    throw new Error('Gagal menghapus user');
  }
}

/**
 * Cari users berdasarkan keyword
 */
async function searchUsers(keyword) {
  const query = `
    SELECT id, email, name, role, department, is_active, created_at
    FROM users
    WHERE 
      lower(email) LIKE $1 OR 
      lower(name) LIKE $2 OR 
      department ILIKE $3
    ORDER BY name
  `;
  
  try {
    const result = await pool.query(query, [
      `%${keyword}%`,
      `%${keyword}%`,
      `%${keyword}%`
    ]);
    return result.rows;
  } catch (error) {
    console.error('❌ Error searching users:', error.message);
    throw new Error('Gagal mencari data user');
  }
}

module.exports = {
  createUser,
  getUserById,
  getUserByEmail,
  getAllUsers,
  getAgents,
  updateUser,
  updateUserPassword,
  deleteUser,
  searchUsers
};

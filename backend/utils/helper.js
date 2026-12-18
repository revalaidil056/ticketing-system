/**
 * ================================================
 * UTILITIES BACKEND - PT XYZ Ticketing System
 * Helper Functions untuk Nomor Tiket & Password
 * ================================================
 */

const bcrypt = require('bcryptjs');

/**
 * Generate nomor tiket otomatis dengan format TIK-YYYYMMDD-XXXX
 * Contoh: TIK-20261214-0001
 */
function generateTicketNumber(prefix = 'TIK') {
  const today = new Date();
  const yearMonthDay = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
  
  // Ambil jumlah tiket terakhir dari database
  return `${prefix}-${yearMonthDay}-${String(Math.floor(Math.random() * 9999) + 1).padStart(4, '0')}`;
}

/**
 * Generate nomor ticket request dengan format REQ-YYYYMMDD-XXXX
 */
function generateRequestNumber() {
  const today = new Date();
  const yearMonthDay = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
  
  return `REQ-${yearMonthDay}-${String(Math.floor(Math.random() * 999) + 1).padStart(4, '0')}`;
}

/**
 * Generate nomor issue dengan format ISS-YYYYMMDD-XXXX
 */
function generateIssueNumber() {
  const today = new Date();
  const yearMonthDay = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
  
  return `ISS-${yearMonthDay}-${String(Math.floor(Math.random() * 999) + 1).padStart(4, '0')}`;
}

/**
 * Hash password menggunakan bcrypt
 * @param {string} plainTextPassword - Password plaintext
 * @returns {Promise<string>} - Hash password
 */
async function hashPassword(plainTextPassword) {
  const saltRounds = 10;
  try {
    const hash = await bcrypt.hash(plainTextPassword, saltRounds);
    return hash;
  } catch (error) {
    console.error('❌ Error hashing password:', error.message);
    throw new Error('Gagal meng-hash password');
  }
}

/**
 * Verify password dengan hash yang sudah ada
 * @param {string} plainTextPassword - Password plaintext
 * @param {string} hash - Hash password dari database
 * @returns {Promise<boolean>} - true jika cocok
 */
async function comparePassword(plainTextPassword, hash) {
  try {
    return await bcrypt.compare(plainTextPassword, hash);
  } catch (error) {
    console.error('❌ Error comparing password:', error.message);
    return false;
  }
}

/**
 * Generate random salt untuk hashing (opsional, sudah ada di bcrypt.hash)
 */
function generateSalt() {
  const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < 10; i++) {
    result += charset.charAt(Math.floor(Math.random() * charset.length));
  }
  return result;
}

/**
 * Reset password default untuk akun admin/agent
 */
function getDefaultPasswordHash(role) {
  const password = role === 'admin' ? 'admin123' : 'agent123';
  return hashPassword(password);
}

module.exports = {
  generateTicketNumber,
  generateRequestNumber,
  generateIssueNumber,
  hashPassword,
  comparePassword,
  generateSalt,
  getDefaultPasswordHash
};

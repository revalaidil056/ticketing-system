/**
 * ================================================
 * AUTH MIDDLEWARE - PT XYZ Ticketing System
 * Verifikasi JWT Token untuk Proteksi API Routes
 * ================================================
 */

const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

// Secret key untuk verify token (harus sama dengan JWT_SECRET di .env)
const JWT_SECRET = process.env.JWT_SECRET;

/**
 * Middleware untuk verifikasi JWT token
 * @param {Object} req - Request object
 * @param {Object} res - Response object  
 * @param {Function} next - Next middleware function
 */
async function authMiddleware(req, res, next) {
  let decoded;
  try {
    // Ambil token dari header Authorization (Bearer TOKEN)
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized - Token tidak ditemukan atau tidak valid'
      });
    }
    
    // Ambil token dari Bearer token
    const token = authHeader.split(' ')[1];
    
    // Verify token
    decoded = jwt.verify(token, JWT_SECRET);
  } catch (error) {
    console.error('❌ Token verification failed:', error.message);
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized - Token sudah kadaluarsa. Silakan login ulang.'
      });
    }
    return res.status(403).json({
      success: false,
      message: 'Forbidden - Token tidak valid'
    });
  }

  try {
    const result = await pool.query(
      'SELECT id, email, role, is_active FROM users WHERE id = $1',
      [decoded.id]
    );
    const user = result.rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ success: false, message: 'Akun tidak aktif atau tidak ditemukan' });
    }
    if (!['admin', 'agent'].includes(user.role)) {
      return res.status(403).json({ success: false, message: 'Role akun tidak didukung. Hubungi Admin untuk memperbarui akun.' });
    }
    req.user = { id: user.id, email: user.email, role: user.role };
    next();
  } catch (error) {
    console.error('Authentication database error:', error.message);
    res.status(500).json({ success: false, message: 'Gagal memverifikasi akun' });
  }
}

/**
 * Middleware untuk create token saat user login/register
 */
function generateToken(userId, email, role) {
  return jwt.sign(
    { id: userId, email, role },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '7d' }
  );
}

module.exports = {
  authMiddleware,
  generateToken
};

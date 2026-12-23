const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { getUserByEmail, getUserById, updateUserPassword } = require('../models/userModel');
const passwordRequestModel = require('../models/passwordRequestModel');
const { generateToken } = require('../middleware/authMiddleware');
const { writeAuditLog } = require('../utils/auditLog');

exports.register = (req, res) => res.status(403).json({
  success: false,
  message: 'Registrasi mandiri dinonaktifkan. Hubungi Admin untuk membuat akun.'
});

exports.login = async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof password !== 'string' || !password || password.length > 72) {
    return res.status(400).json({ success: false, message: 'Email atau password tidak valid' });
  }
  try {
    const user = await getUserByEmail(email.trim());
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ success: false, message: 'Email atau password salah' });
    }
    if (!['admin', 'agent'].includes(user.role)) {
      return res.status(403).json({ success: false, message: 'Role akun tidak didukung. Hubungi Admin untuk memperbarui akun.' });
    }
    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'Akun tidak aktif. Hubungi admin.' });
    }
    const token = generateToken(user.id, user.email, user.role);
    const { password_hash, ...safeUser } = user;
    res.json({ success: true, message: 'Login berhasil', data: { user: safeUser, token } });
  } catch (error) {
    console.error('Error logging in:', error.message);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan saat login' });
  }
};

exports.logout = (req, res) => {
  res.json({ success: true, message: 'Logout berhasil' });
};

exports.changePassword = async (req, res) => {
  const { current_password, new_password, confirm_password } = req.body;
  const role = req.user?.role;
  if (!['admin', 'agent'].includes(role)) {
    return res.status(403).json({ success: false, message: 'Role akun tidak dapat mengubah password.' });
  }
  if (typeof current_password !== 'string' || !current_password ||
      typeof new_password !== 'string' || !new_password ||
      typeof confirm_password !== 'string' || !confirm_password) {
    return res.status(400).json({ success: false, message: 'Semua field password wajib diisi' });
  }
  if (new_password !== confirm_password) {
    return res.status(400).json({ success: false, message: 'Konfirmasi password tidak cocok' });
  }
  try {
    await db.transaction(async (client) => {
      if (role === 'agent') {
        const lockedUser = await passwordRequestModel.lockUser(req.user.id, client);
        if (!lockedUser) {
          const error = new Error('User tidak ditemukan.');
          error.status = 404;
          throw error;
        }
        const permission = await passwordRequestModel.consumeApprovedRequest(req.user.id, client);
        if (!permission) {
          const error = new Error('Penggantian password memerlukan persetujuan Admin. Silakan ajukan permintaan terlebih dahulu.');
          error.status = 403;
          throw error;
        }
      }
      const user = await getUserById(req.user.id, client);
      if (!user || !(await bcrypt.compare(current_password, user.password_hash))) {
        const error = new Error('Password saat ini salah');
        error.status = 401;
        throw error;
      }
      if (new_password.length < 8 || Buffer.byteLength(new_password, 'utf8') > 72) {
        const error = new Error('Password baru harus 8-72 byte');
        error.status = 400;
        throw error;
      }
      const passwordHash = await bcrypt.hash(new_password, 10);
      await updateUserPassword(user.id, passwordHash, client);
      await writeAuditLog(client, {
        actorId: req.user.id,
        action: 'password_changed',
        entityType: 'user',
        entityId: user.id,
        details: { role }
      });
    });
    res.json({ success: true, message: 'Password berhasil diubah' });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error('Error changing password:', error.message);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan saat mengubah password' });
  }
};

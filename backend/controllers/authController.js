const bcrypt = require('bcryptjs');
const { getUserByEmail, getUserById, updateUserPassword } = require('../models/userModel');
const { generateToken } = require('../middleware/authMiddleware');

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
  if (typeof current_password !== 'string' || !current_password ||
      typeof new_password !== 'string' || !new_password ||
      typeof confirm_password !== 'string' || !confirm_password) {
    return res.status(400).json({ success: false, message: 'Semua field password wajib diisi' });
  }
  if (new_password.length < 8 || Buffer.byteLength(new_password, 'utf8') > 72) {
    return res.status(400).json({ success: false, message: 'Password baru harus 8-72 byte' });
  }
  if (new_password !== confirm_password) {
    return res.status(400).json({ success: false, message: 'Konfirmasi password tidak cocok' });
  }
  try {
    const user = await getUserById(req.user.id);
    if (!user || !(await bcrypt.compare(current_password, user.password_hash))) {
      return res.status(401).json({ success: false, message: 'Password saat ini salah' });
    }
    await updateUserPassword(user.id, await bcrypt.hash(new_password, 10));
    res.json({ success: true, message: 'Password berhasil diubah' });
  } catch (error) {
    console.error('Error changing password:', error.message);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan saat mengubah password' });
  }
};

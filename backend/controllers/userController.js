const crypto = require('crypto');
const db = require('../config/db');
const userModel = require('../models/userModel');
const { hashPassword } = require('../utils/helper');
const { writeAuditLog } = require('../utils/auditLog');

const userRoles = ['admin', 'agent'];

exports.listUsers = async (req, res) => {
  try {
    const users = await userModel.getAllUsers(String(req.query.search || '').trim());
    res.json({ success: true, count: users.length, data: users });
  } catch (error) {
    console.error('Error listing users:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil data user' });
  }
};

exports.listAgents = async (req, res) => {
  try {
    res.json({ success: true, data: await userModel.getAgents() });
  } catch (error) {
    console.error('Error listing agents:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil daftar agent' });
  }
};

exports.createUser = async (req, res) => {
  const { name, email, password, department, role = 'agent' } = req.body;
  if (!userRoles.includes(role)) {
    return res.status(400).json({ success: false, message: 'Role hanya mendukung admin atau agent.' });
  }
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 255 ||
      typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ success: false, message: 'Nama, email, role valid, dan password minimal 8 karakter wajib diisi' });
  }
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const hashedPassword = await hashPassword(password);
    const user = await db.transaction(async (client) => {
      if (await userModel.getUserByEmail(normalizedEmail, client)) {
        const error = new Error('Email sudah terdaftar');
        error.status = 409;
        throw error;
      }
      const created = await userModel.createUser({
        name: name.trim(), email: normalizedEmail, passwordHash: hashedPassword,
        role, department: typeof department === 'string' ? department.trim().slice(0, 100) : ''
      }, client);
      await writeAuditLog(client, {
        actorId: req.user.id, action: 'user.created', entityType: 'user',
        entityId: created.id, details: { email: created.email, role: created.role }
      });
      return created;
    });
    res.status(201).json({ success: true, data: user });
  } catch (error) {
    if (error.status === 409 || error.code === '23505') return res.status(409).json({ success: false, message: 'Email sudah terdaftar' });
    console.error('Error creating user:', error.message);
    res.status(500).json({ success: false, message: 'Gagal menambahkan user' });
  }
};

exports.updateUser = async (req, res) => {
  const { name, department, role, is_active } = req.body;
  if (!/^\d+$/.test(String(req.params.id)) || Number(req.params.id) < 1) {
    return res.status(400).json({ success: false, message: 'ID user tidak valid' });
  }
  if (Object.keys(req.body).some((key) => !['name', 'department', 'role', 'is_active'].includes(key))) {
    return res.status(400).json({ success: false, message: 'Field update user tidak dikenal' });
  }
  if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 255)) {
    return res.status(400).json({ success: false, message: 'Nama user tidak valid' });
  }
  if (department !== undefined && (typeof department !== 'string' || department.length > 100)) {
    return res.status(400).json({ success: false, message: 'Departemen tidak valid' });
  }
  if (role !== undefined && !userRoles.includes(role)) return res.status(400).json({ success: false, message: 'Role hanya mendukung admin atau agent.' });
  if (is_active !== undefined && typeof is_active !== 'boolean') return res.status(400).json({ success: false, message: 'is_active harus boolean' });
  if (Object.keys(req.body).length === 0) return res.status(400).json({ success: false, message: 'Tidak ada perubahan yang dikirim' });
  if (String(req.params.id) === String(req.user.id) && (is_active === false || (role && role !== 'admin'))) {
    return res.status(400).json({ success: false, message: 'Admin tidak dapat menonaktifkan atau menurunkan role akunnya sendiri' });
  }
  try {
    const user = await db.transaction(async (client) => {
      const before = await userModel.getUserById(req.params.id, client);
      if (!before) return null;
      if (!userRoles.includes(before.role) && role === undefined) {
        const error = new Error('Tetapkan role admin atau agent untuk akun lama sebelum mengubah akun.');
        error.status = 400;
        throw error;
      }
      const after = await userModel.updateUser(req.params.id, {
        name: name?.trim(), department, role, is_active
      }, client);
      if (role !== undefined && role !== before.role) {
        await writeAuditLog(client, {
          actorId: req.user.id, action: 'user.role_changed', entityType: 'user',
          entityId: before.id, details: { from: before.role, to: role }
        });
      }
      if (is_active === false && before.is_active) {
        await writeAuditLog(client, {
          actorId: req.user.id, action: 'user.deactivated', entityType: 'user',
          entityId: before.id, details: { email: before.email }
        });
      }
      return after;
    });
    if (!user) return res.status(404).json({ success: false, message: 'User tidak ditemukan' });
    res.json({ success: true, data: user });
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ success: false, message: error.message });
    console.error('Error updating user:', error.message);
    res.status(500).json({ success: false, message: 'Gagal memperbarui user' });
  }
};

exports.resetPassword = async (req, res) => {
  if (!/^\d+$/.test(String(req.params.id)) || Number(req.params.id) < 1) {
    return res.status(400).json({ success: false, message: 'ID user tidak valid' });
  }
  try {
    const temporaryPassword = crypto.randomBytes(12).toString('base64url');
    const passwordHash = await hashPassword(temporaryPassword);
    const user = await db.transaction(async (client) => {
      const target = await userModel.getUserById(req.params.id, client);
      if (!target) return null;
      if (!userRoles.includes(target.role)) {
        const error = new Error('Tetapkan role admin atau agent untuk akun lama sebelum mereset password.');
        error.status = 400;
        throw error;
      }
      const updated = await userModel.updateUserPassword(target.id, passwordHash, client);
      await writeAuditLog(client, {
        actorId: req.user.id, action: 'user.password_reset', entityType: 'user',
        entityId: target.id, details: { email: target.email }
      });
      return updated;
    });
    if (!user) return res.status(404).json({ success: false, message: 'User tidak ditemukan' });
    res.json({ success: true, message: 'Password sementara berhasil dibuat', data: { user, temporary_password: temporaryPassword } });
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ success: false, message: error.message });
    console.error('Error resetting user password:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mereset password user' });
  }
};

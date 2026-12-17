const categoryModel = require('../models/categoryModel');
const db = require('../config/db');
const { writeAuditLog } = require('../utils/auditLog');

exports.list = async (req, res) => {
  try {
    const categories = await categoryModel.listCategories(req.user.role === 'admin');
    res.json({ success: true, data: categories });
  } catch (error) {
    console.error('Error listing categories:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil kategori tiket' });
  }
};

exports.create = async (req, res) => {
  const { name, description } = req.body;
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
    return res.status(400).json({ success: false, message: 'Nama kategori wajib diisi (maksimal 100 karakter)' });
  }
  if (description !== undefined && (typeof description !== 'string' || description.length > 1000)) {
    return res.status(400).json({ success: false, message: 'Deskripsi kategori maksimal 1000 karakter' });
  }
  try {
    const category = await db.transaction(async (client) => {
      const created = await categoryModel.createCategory({ name: name.trim(), description }, client);
      await writeAuditLog(client, {
        actorId: req.user.id, action: 'category.created', entityType: 'ticket_category',
        entityId: created.id, details: { name: created.name }
      });
      return created;
    });
    res.status(201).json({ success: true, data: category });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ success: false, message: 'Nama kategori sudah digunakan' });
    console.error('Error creating category:', error.message);
    res.status(500).json({ success: false, message: 'Gagal membuat kategori' });
  }
};

exports.update = async (req, res) => {
  const { name, description, is_active } = req.body;
  if (!/^\d+$/.test(String(req.params.id)) || Number(req.params.id) < 1) {
    return res.status(400).json({ success: false, message: 'ID kategori tidak valid' });
  }
  if (Object.keys(req.body).some((key) => !['name', 'description', 'is_active'].includes(key))) {
    return res.status(400).json({ success: false, message: 'Field update kategori tidak dikenal' });
  }
  if (!Object.keys(req.body).length) {
    return res.status(400).json({ success: false, message: 'Tidak ada perubahan kategori yang dikirim' });
  }
  if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 100)) {
    return res.status(400).json({ success: false, message: 'Nama kategori tidak valid' });
  }
  if (is_active !== undefined && typeof is_active !== 'boolean') {
    return res.status(400).json({ success: false, message: 'is_active harus boolean' });
  }
  if (description !== undefined && (typeof description !== 'string' || description.length > 1000)) {
    return res.status(400).json({ success: false, message: 'Deskripsi kategori maksimal 1000 karakter' });
  }
  try {
    const category = await db.transaction(async (client) => {
      const updated = await categoryModel.updateCategory(req.params.id, {
        name: name?.trim(), description, is_active
      }, client);
      if (updated) {
        await writeAuditLog(client, {
          actorId: req.user.id, action: 'category.updated', entityType: 'ticket_category',
          entityId: updated.id, details: { is_active: updated.is_active, name: updated.name }
        });
      }
      return updated;
    });
    if (!category) return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
    res.json({ success: true, data: category });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ success: false, message: 'Nama kategori sudah digunakan' });
    console.error('Error updating category:', error.message);
    res.status(500).json({ success: false, message: 'Gagal memperbarui kategori' });
  }
};

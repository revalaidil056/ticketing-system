const notificationModel = require('../models/notificationModel');

const maxBigint = 9223372036854775807n;

function validId(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,18}$/.test(value)) return false;
  return BigInt(value) <= maxBigint;
}

exports.list = async (req, res) => {
  const requestedLimit = req.query.limit === undefined ? '20' : req.query.limit;
  if (typeof requestedLimit !== 'string' || !/^\d+$/.test(requestedLimit) ||
      Number(requestedLimit) < 1 || Number(requestedLimit) > 50) {
    return res.status(400).json({ success: false, message: 'limit harus antara 1 dan 50' });
  }
  try {
    const data = await notificationModel.listForUser(req.user.id, Number(requestedLimit));
    res.json({ success: true, data });
  } catch (error) {
    console.error('Error listing notifications:', error.message);
    res.status(500).json({ success: false, message: 'Gagal mengambil notifikasi' });
  }
};

exports.markRead = async (req, res) => {
  if (!validId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'ID notifikasi tidak valid' });
  }
  try {
    const notification = await notificationModel.markRead(req.user.id, req.params.id);
    if (!notification) return res.status(404).json({ success: false, message: 'Notifikasi tidak ditemukan' });
    res.json({ success: true, data: notification });
  } catch (error) {
    console.error('Error marking notification read:', error.message);
    res.status(500).json({ success: false, message: 'Gagal memperbarui notifikasi' });
  }
};

exports.markAllRead = async (req, res) => {
  try {
    await notificationModel.markAllRead(req.user.id);
    res.json({ success: true, data: { unreadCount: 0 } });
  } catch (error) {
    console.error('Error marking all notifications read:', error.message);
    res.status(500).json({ success: false, message: 'Gagal memperbarui notifikasi' });
  }
};

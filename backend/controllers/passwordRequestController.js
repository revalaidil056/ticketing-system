const db = require('../config/db');
const passwordRequestModel = require('../models/passwordRequestModel');
const { writeAuditLog } = require('../utils/auditLog');

const requestStatuses = ['pending', 'approved', 'rejected', 'used', 'expired'];

function createError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function sendError(res, error, operation) {
  if (error.status) {
    return res.status(error.status).json({ success: false, message: error.message });
  }
  if (error.code === '23505') {
    return res.status(409).json({ success: false, message: 'Masih ada permintaan atau izin password yang aktif.' });
  }
  console.error(`Error ${operation}:`, error.message);
  return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada permintaan password.' });
}

function readRequestId(value) {
  return /^\d+$/.test(String(value)) && Number(value) > 0 ? Number(value) : null;
}

exports.getMine = async (req, res) => {
  try {
    const request = await db.transaction(async (client) => {
      await passwordRequestModel.expireApprovedForUser(req.user.id, client);
      return passwordRequestModel.getLatestForUser(req.user.id, client);
    });
    res.json({ success: true, data: request });
  } catch (error) {
    sendError(res, error, 'getting own password request');
  }
};

exports.create = async (req, res) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (reason.length < 5 || reason.length > 300) {
    return res.status(400).json({ success: false, message: 'Alasan wajib diisi dengan panjang 5 sampai 300 karakter.' });
  }

  try {
    const request = await db.transaction(async (client) => {
      if (!await passwordRequestModel.lockUser(req.user.id, client)) {
        throw createError(404, 'User tidak ditemukan.');
      }
      await passwordRequestModel.expireApprovedForUser(req.user.id, client);
      if (await passwordRequestModel.findOpenRequest(req.user.id, client)) {
        throw createError(409, 'Masih ada permintaan atau izin password yang aktif.');
      }
      const created = await passwordRequestModel.createRequest({
        userId: req.user.id,
        reason
      }, client);
      await writeAuditLog(client, {
        actorId: req.user.id,
        action: 'password_change_requested',
        entityType: 'password_change_request',
        entityId: created.id,
        details: { reason }
      });
      return created;
    });
    res.status(201).json({ success: true, data: request });
  } catch (error) {
    sendError(res, error, 'creating password request');
  }
};

exports.list = async (req, res) => {
  const status = req.query.status === undefined ? null : String(req.query.status);
  if (status && !requestStatuses.includes(status)) {
    return res.status(400).json({ success: false, message: 'Status permintaan tidak valid.' });
  }
  try {
    const requests = await db.transaction(async (client) => {
      await passwordRequestModel.expireAllApproved(client);
      return passwordRequestModel.listRequests(status, client);
    });
    res.json({ success: true, count: requests.length, data: requests });
  } catch (error) {
    sendError(res, error, 'listing password requests');
  }
};

exports.approve = async (req, res) => {
  const requestId = readRequestId(req.params.id);
  const reviewNote = req.body?.review_note === undefined ? null : req.body.review_note;
  if (!requestId) return res.status(400).json({ success: false, message: 'ID permintaan tidak valid.' });
  if (reviewNote !== null && (typeof reviewNote !== 'string' || reviewNote.trim().length > 500)) {
    return res.status(400).json({ success: false, message: 'Catatan Admin maksimal 500 karakter.' });
  }

  try {
    const request = await db.transaction(async (client) => {
      const initial = await passwordRequestModel.getRequestById(requestId, client);
      if (!initial) throw createError(404, 'Permintaan password tidak ditemukan.');
      if (!await passwordRequestModel.lockUser(initial.user_id, client)) {
        throw createError(404, 'User tidak ditemukan.');
      }
      const locked = await passwordRequestModel.getRequestById(requestId, client, true);
      if (!locked) throw createError(404, 'Permintaan password tidak ditemukan.');
      if (locked.status !== 'pending') {
        throw createError(409, 'Permintaan ini sudah ditinjau.');
      }
      await passwordRequestModel.expireApprovedForUser(locked.user_id, client);
      if (await passwordRequestModel.findActiveApproval(locked.user_id, requestId, client)) {
        throw createError(409, 'User sudah memiliki izin password yang masih aktif.');
      }
      const approved = await passwordRequestModel.approveRequest(
        requestId,
        req.user.id,
        reviewNote === null ? null : reviewNote.trim() || null,
        client
      );
      if (!approved) throw createError(409, 'Permintaan ini sudah ditinjau.');
      await writeAuditLog(client, {
        actorId: req.user.id,
        action: 'password_change_approved',
        entityType: 'password_change_request',
        entityId: approved.id,
        details: { user_id: approved.user_id, review_note: approved.review_note }
      });
      return approved;
    });
    res.json({ success: true, data: request });
  } catch (error) {
    sendError(res, error, 'approving password request');
  }
};

exports.reject = async (req, res) => {
  const requestId = readRequestId(req.params.id);
  const reviewNote = req.body?.review_note === undefined ? null : req.body.review_note;
  if (!requestId) return res.status(400).json({ success: false, message: 'ID permintaan tidak valid.' });
  if (reviewNote !== null && (typeof reviewNote !== 'string' || reviewNote.trim().length > 500)) {
    return res.status(400).json({ success: false, message: 'Catatan Admin maksimal 500 karakter.' });
  }

  try {
    const request = await db.transaction(async (client) => {
      const initial = await passwordRequestModel.getRequestById(requestId, client);
      if (!initial) throw createError(404, 'Permintaan password tidak ditemukan.');
      if (!await passwordRequestModel.lockUser(initial.user_id, client)) {
        throw createError(404, 'User tidak ditemukan.');
      }
      const locked = await passwordRequestModel.getRequestById(requestId, client, true);
      if (!locked) throw createError(404, 'Permintaan password tidak ditemukan.');
      if (locked.status !== 'pending') {
        throw createError(409, 'Permintaan ini sudah ditinjau.');
      }
      const rejected = await passwordRequestModel.rejectRequest(
        requestId,
        req.user.id,
        reviewNote === null ? null : reviewNote.trim() || null,
        client
      );
      if (!rejected) throw createError(409, 'Permintaan ini sudah ditinjau.');
      await writeAuditLog(client, {
        actorId: req.user.id,
        action: 'password_change_rejected',
        entityType: 'password_change_request',
        entityId: rejected.id,
        details: { user_id: rejected.user_id, review_note: rejected.review_note }
      });
      return rejected;
    });
    res.json({ success: true, data: request });
  } catch (error) {
    sendError(res, error, 'rejecting password request');
  }
};

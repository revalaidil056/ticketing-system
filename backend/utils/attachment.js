const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { uploadDirectory } = require('../middleware/uploadMiddleware');

function detectMime(header) {
  if (header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return 'image/jpeg';
  if (header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (header.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

async function validateFileContent(file) {
  if (!file.size || file.size > 5 * 1024 * 1024) {
    const error = new Error('Ukuran lampiran harus lebih dari 0 dan maksimal 5 MB');
    error.status = 400;
    throw error;
  }
  const handle = await fs.promises.open(file.path, 'r');
  try {
    const header = Buffer.alloc(16);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    const actualMime = detectMime(header.subarray(0, bytesRead));
    if (!actualMime || actualMime !== file.mimetype) {
      const error = new Error('Isi file tidak sesuai dengan tipe lampiran yang diizinkan');
      error.status = 400;
      throw error;
    }
  } finally {
    await handle.close();
  }
}

async function storeAttachment(client, { file, ticketId, commentId = null, uploadedBy }) {
  await validateFileContent(file);
  const originalName = path.basename(file.originalname)
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .slice(0, 255);
  const result = await client.query(
    `INSERT INTO ticket_attachments
       (id, ticket_id, comment_id, original_name, stored_name, mime_type, size_bytes, uploaded_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, ticket_id, comment_id, original_name, mime_type, size_bytes, uploaded_by, created_at`,
    [crypto.randomUUID(), ticketId, commentId, originalName, path.basename(file.filename), file.mimetype, file.size, uploadedBy]
  );
  return result.rows[0];
}

async function removeTemporaryUpload(file) {
  if (!file?.path) return;
  try {
    await fs.promises.unlink(file.path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function getStoredFilePath(storedName) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(png|jpe?g|webp|pdf)$/i.test(storedName)) {
    throw new Error('Nama file tersimpan tidak valid');
  }
  return path.join(uploadDirectory, storedName);
}

module.exports = { storeAttachment, removeTemporaryUpload, getStoredFilePath, validateFileContent };

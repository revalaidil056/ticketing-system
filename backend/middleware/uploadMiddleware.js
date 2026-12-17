const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const uploadDirectory = path.isAbsolute(process.env.UPLOAD_DIR || '')
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.resolve(__dirname, '..', process.env.UPLOAD_DIR || 'uploads');

fs.mkdirSync(uploadDirectory, { recursive: true });

const allowedTypes = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf'
};

const storage = multer.diskStorage({
  destination: (req, file, callback) => callback(null, uploadDirectory),
  filename: (req, file, callback) => callback(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`)
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (allowedTypes[extension] !== file.mimetype) {
      const error = new Error('Lampiran hanya boleh berupa PNG, JPG, WEBP, atau PDF');
      error.status = 400;
      return callback(error);
    }
    callback(null, true);
  }
});

module.exports = { upload, uploadDirectory };

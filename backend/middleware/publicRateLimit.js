const rateLimit = require('express-rate-limit');

const submitRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Terlalu banyak pengajuan. Coba lagi dalam 15 menit.' }
});

const trackingRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Terlalu banyak permintaan pelacakan. Coba lagi nanti.' }
});

module.exports = { submitRateLimit, trackingRateLimit };

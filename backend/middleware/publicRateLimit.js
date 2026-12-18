const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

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

const publicAttachmentRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 90,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Terlalu banyak permintaan lampiran. Coba lagi sebentar.' }
});

const publicConversationRateLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 6,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const ticketNumber = typeof req.body?.ticket_number === 'string'
      ? req.body.ticket_number.trim().slice(0, 50)
      : 'unknown';
    return `${ipKeyGenerator(ip)}:${ticketNumber || 'unknown'}`;
  },
  message: { success: false, message: 'Terlalu banyak pesan untuk tiket ini. Coba lagi dalam 10 menit.' }
});

module.exports = { submitRateLimit, trackingRateLimit, publicConversationRateLimit, publicAttachmentRateLimit };

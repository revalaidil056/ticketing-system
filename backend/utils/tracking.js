const crypto = require('crypto');

const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function generateTrackingCode() {
  const bytes = crypto.randomBytes(12);
  const chars = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

function generateRequestRef(year = new Date().getFullYear()) {
  const suffix = crypto.randomInt(0, 10000).toString().padStart(4, '0');
  return `REQ-${year}-${suffix}`;
}

module.exports = { generateTrackingCode, generateRequestRef };

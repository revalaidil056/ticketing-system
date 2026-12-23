require('dotenv').config();

if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'replace_with_a_long_random_secret' || process.env.JWT_SECRET.length < 32) {
  throw new Error('Set a unique JWT_SECRET of at least 32 characters in backend/.env before starting the API');
}

const express = require('express');
const cors = require('cors');
const { pool } = require('./config/db');
const { startEmailOutboxWorker } = require('./utils/emailOutboxWorker');

const app = express();
app.disable('x-powered-by');
const port = Number(process.env.PORT) || 3001;
const allowedOrigin = process.env.FRONTEND_URL || 'http://localhost:5173';

app.use(cors({ origin: allowedOrigin }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ success: true, message: 'API dan database aktif' });
  } catch (error) {
    console.error('Health check database error:', error.message);
    res.status(503).json({ success: false, message: 'Database tidak tersedia' });
  }
});

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/password-requests', require('./routes/passwordRequestRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/categories', require('./routes/categoryRoutes'));
app.use('/api/tickets', require('./routes/ticketRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/faqs', require('./routes/faqRoutes'));
app.use('/api/public', require('./routes/publicRoutes'));
app.use('/api/admin/ticket-validations', require('./routes/validationRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Endpoint tidak ditemukan' });
});

app.use((error, req, res, next) => {
  console.error('Unhandled API error:', error.message);
  if (error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ success: false, message: 'Ukuran lampiran maksimal 5 MB' });
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Format JSON tidak valid' });
  }
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 500;
  const safeClientError = status >= 400 && status < 500 && !error.sql && !error.sqlState && !/([A-Za-z]:\\|\/var\/|\/home\/|\/app\/)/i.test(String(error.message || ''));
  res.status(status).json({
    success: false,
    message: safeClientError ? error.message : 'Terjadi kesalahan pada server'
  });
});

const httpServer = app.listen(port, () => {
  console.log(`PT XYZ Helpdesk API berjalan di http://localhost:${port}`);
});
const stopEmailOutboxWorker = startEmailOutboxWorker();

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  stopEmailOutboxWorker();
  httpServer.close(() => {
    pool.end().catch((error) => {
      console.error('Error closing database pool:', error.message);
      process.exitCode = 1;
    });
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

module.exports = app;

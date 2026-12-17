/**
 * ================================================
 * AUTH ROUTES - PT XYZ Ticketing System
 * Routes untuk Login, Register, Update Password
 * ================================================
 */

const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { rateLimit } = require('express-rate-limit');
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Terlalu banyak percobaan login. Coba kembali beberapa menit lagi.' }
});

/**
 * POST /register - Registrasi User Baru
 */
router.post('/register', authController.register);

/**
 * POST /login - Login User
 */
router.post('/login', loginLimiter, authController.login);

/**
 * POST /logout - Logout User (JWT stateless)
 */
router.post('/logout', authMiddleware, authController.logout);

/**
 * PUT /change-password - Update Password User
 * Harus login dulu (protected route)
 */
router.put('/change-password', authMiddleware, authController.changePassword);

module.exports = router;

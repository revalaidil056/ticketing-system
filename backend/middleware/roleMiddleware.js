/**
 * ================================================
 * ROLE MIDDLEWARE - PT XYZ Ticketing System
 * Middleware untuk otorisasi petugas
 * ================================================
 */

function roleStaffMiddleware(req, res, next) {
  if (!req.user || !req.user.id) {
    return res.status(401).json({ success: false, message: 'Unauthorized - Silakan login terlebih dahulu' });
  }
  if (!['admin', 'agent'].includes(req.user.role)) {
    return res.status(403).json({ success: false, message: 'Fitur ini hanya tersedia untuk petugas' });
  }
  next();
}

/**
 * Middleware untuk memverifikasi user adalah ADMIN
 * Hanya route yang di-protect dengan roleAdmin akan bisa diakses admin
 */
function roleAdminMiddleware(req, res, next) {
  // Pastikan user sudah ter-authenticate (cek authMiddleware sebelumnya)
  if (!req.user || !req.user.id) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized - Silakan login terlebih dahulu'
    });
  }
  
  // Cek role adalah admin
  if (req.user.role !== 'admin') {
    console.log(`❌ Access denied: ${req.user.email} bukan admin`);
    return res.status(403).json({
      success: false,
      message: 'Forbidden - Anda tidak memiliki akses ke halaman ini. Hanya admin yang bisa akses.'
    });
  }
  
  console.log(`✅ Admin access granted to: ${req.user.email}`);
  next();
}

/**
 * Middleware untuk memverifikasi user adalah USER biasa
 * Untuk route yang hanya boleh diakses user (bukan admin)
 */
/**
 * Middleware kombinasi untuk akses petugas yang terautentikasi
 */
function authAndRoleMiddleware(req, res, next) {
  if (!req.user || !req.user.id) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized - Silakan login terlebih dahulu'
    });
  }
  if (!['admin', 'agent'].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Fitur ini hanya tersedia untuk petugas'
    });
  }
  next();
}

module.exports = {
  roleAdminMiddleware,
  roleStaffMiddleware,
  authAndRoleMiddleware
};

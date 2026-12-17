const express = require('express');
const reportController = require('../controllers/reportController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { roleAdminMiddleware } = require('../middleware/roleMiddleware');

const router = express.Router();
router.use(authMiddleware, roleAdminMiddleware);
router.get('/tickets', reportController.getTicketsReport);
router.get('/statistics', reportController.getStatistics);
router.get('/export', reportController.exportTicketsToExcel);

module.exports = router;

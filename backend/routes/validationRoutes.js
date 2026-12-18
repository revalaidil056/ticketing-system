const express = require('express');
const validationController = require('../controllers/validationController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { roleAdminMiddleware } = require('../middleware/roleMiddleware');

const router = express.Router();
router.use(authMiddleware, roleAdminMiddleware);
router.get('/', validationController.list);
router.patch('/:id/approve', validationController.approve);
router.patch('/:id/reject', validationController.reject);
router.get('/:id/attachments/:attachmentId/download', validationController.downloadAttachment);

module.exports = router;

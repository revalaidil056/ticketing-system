const express = require('express');
const validationController = require('../controllers/validationController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { roleAdminMiddleware } = require('../middleware/roleMiddleware');

const router = express.Router();
router.use(authMiddleware, roleAdminMiddleware);
router.get('/', validationController.list);
router.post('/bulk-approve', validationController.bulkApprove);
router.post('/approve-by-filter', validationController.approveByFilter);
router.post('/bulk-reject', validationController.bulkReject);
router.post('/bulk-merge', validationController.bulkMerge);
router.patch('/:id/approve', validationController.approve);
router.patch('/:id/reject', validationController.reject);
router.get('/:id/attachments/:attachmentId/download', validationController.downloadAttachment);

module.exports = router;

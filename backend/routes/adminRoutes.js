const express = require('express');
const adminController = require('../controllers/adminController');
const emailOutboxController = require('../controllers/emailOutboxController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { roleAdminMiddleware } = require('../middleware/roleMiddleware');

const router = express.Router();
router.use(authMiddleware, roleAdminMiddleware);

router.get('/technicians', adminController.listTechnicians);
router.post('/technicians', adminController.createTechnician);
router.put('/technicians/:id', adminController.updateTechnician);
router.patch('/technicians/:id', adminController.updateTechnician);
router.delete('/technicians/:id', adminController.deleteTechnician);

router.get('/assignments', adminController.listAssignments);
router.post('/assignments/bulk-assign', adminController.bulkAssign);
router.patch('/assignments/:ticketId/assign', adminController.assignTicket);

router.get('/faqs', adminController.listAdminFaqs);
router.post('/faqs', adminController.createFaq);
router.put('/faqs/:id', adminController.updateFaq);
router.patch('/faqs/:id', adminController.updateFaq);
router.delete('/faqs/:id', adminController.deleteFaq);

router.get('/announcements', adminController.listAnnouncements);
router.post('/announcements', adminController.createAnnouncement);
router.put('/announcements/:id', adminController.updateAnnouncement);
router.patch('/announcements/:id', adminController.updateAnnouncement);
router.delete('/announcements/:id', adminController.deleteAnnouncement);

router.get('/audit-logs', adminController.listAuditLogs);
router.get('/email-outbox/summary', emailOutboxController.summary);
router.post('/email-outbox/retry-failed', emailOutboxController.retryFailed);

module.exports = router;

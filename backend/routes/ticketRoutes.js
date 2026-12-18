const express = require('express');
const ticketController = require('../controllers/ticketController');
const commentController = require('../controllers/commentController');
const attachmentController = require('../controllers/attachmentController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { roleAdminMiddleware, roleStaffMiddleware } = require('../middleware/roleMiddleware');
const { upload } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(authMiddleware);
router.get('/stats', ticketController.getStatistics);
router.get('/summary', roleStaffMiddleware, ticketController.getConversationSummary);
router.get('/events', roleStaffMiddleware, ticketController.streamInternalTicketEvents);
router.get('/conversations/:id', roleStaffMiddleware, ticketController.getConversationTicket);
router.get('/conversations/:id/comments', roleStaffMiddleware, commentController.listForStaffQueue);
router.post('/conversations/:id/comments', roleStaffMiddleware, upload.single('attachment'), commentController.createForStaffQueue);
router.get('/', ticketController.listTickets);
router.post('/', upload.single('attachment'), ticketController.createTicket);
router.post('/requests', upload.single('attachment'), (req, res, next) => {
  req.body.ticket_type = 'request';
  next();
}, ticketController.createTicket);
router.post('/issues', upload.single('attachment'), (req, res, next) => {
  req.body.ticket_type = 'issue';
  next();
}, ticketController.createTicket);
router.get('/:id/comments', commentController.list);
router.post('/:id/comments', upload.single('attachment'), commentController.create);
router.get('/:id/activity', ticketController.listActivity);
router.get('/:id/attachments', attachmentController.list);
router.get('/:id/attachments/:attachmentId/download', attachmentController.download);
router.patch('/:id', roleStaffMiddleware, ticketController.updateTicket);
router.patch('/:id/status', roleStaffMiddleware, ticketController.updateTicket);
router.get('/:id', ticketController.getTicket);

module.exports = router;

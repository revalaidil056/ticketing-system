const express = require('express');
const publicController = require('../controllers/publicController');
const { upload } = require('../middleware/uploadMiddleware');
const { submitRateLimit, trackingRateLimit, publicConversationRateLimit, publicAttachmentRateLimit } = require('../middleware/publicRateLimit');

const router = express.Router();

router.get('/categories', publicController.categories);
router.get('/faqs', publicController.faqs);
router.get('/announcements', publicController.announcements);
router.post('/tickets', submitRateLimit, upload.single('attachment'), publicController.submitTicket);
router.post('/tickets/comments', publicConversationRateLimit, publicController.createPublicComment);
router.post('/tickets/confirm', publicConversationRateLimit, publicController.confirmPublicTicket);
router.get('/tickets/track', trackingRateLimit, publicController.trackTicket);
router.get('/tickets/attachments/:attachmentId', publicAttachmentRateLimit, publicController.downloadPublicAttachment);
router.get('/tickets/track/stream', trackingRateLimit, publicController.trackStream);

module.exports = router;

const express = require('express');
const publicController = require('../controllers/publicController');
const { upload } = require('../middleware/uploadMiddleware');
const { submitRateLimit, trackingRateLimit } = require('../middleware/publicRateLimit');

const router = express.Router();

router.get('/categories', publicController.categories);
router.get('/faqs', publicController.faqs);
router.get('/announcements', publicController.announcements);
router.post('/tickets', submitRateLimit, upload.single('attachment'), publicController.submitTicket);
router.get('/tickets/track', trackingRateLimit, publicController.trackTicket);
router.get('/tickets/track/stream', trackingRateLimit, publicController.trackStream);

module.exports = router;

const express = require('express');
const faqController = require('../controllers/faqController');
const { authMiddleware } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authMiddleware);
router.get('/', faqController.list);

module.exports = router;

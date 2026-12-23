const express = require('express');
const passwordRequestController = require('../controllers/passwordRequestController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { roleAdminMiddleware, roleAgentMiddleware } = require('../middleware/roleMiddleware');

const router = express.Router();
router.use(authMiddleware);

router.get('/me', roleAgentMiddleware, passwordRequestController.getMine);
router.post('/', roleAgentMiddleware, passwordRequestController.create);
router.get('/', roleAdminMiddleware, passwordRequestController.list);
router.post('/:id/approve', roleAdminMiddleware, passwordRequestController.approve);
router.post('/:id/reject', roleAdminMiddleware, passwordRequestController.reject);

module.exports = router;

const express = require('express');
const userController = require('../controllers/userController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { roleAdminMiddleware, roleStaffMiddleware } = require('../middleware/roleMiddleware');

const router = express.Router();
router.use(authMiddleware);
router.get('/agents', roleStaffMiddleware, userController.listAgents);
router.use(roleAdminMiddleware);
router.get('/', userController.listUsers);
router.post('/', userController.createUser);
router.patch('/:id', userController.updateUser);
router.post('/:id/reset-password', userController.resetPassword);

module.exports = router;

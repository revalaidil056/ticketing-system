const express = require('express');
const categoryController = require('../controllers/categoryController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { roleAdminMiddleware } = require('../middleware/roleMiddleware');

const router = express.Router();
router.use(authMiddleware);
router.get('/', categoryController.list);
router.post('/', roleAdminMiddleware, categoryController.create);
router.patch('/:id', roleAdminMiddleware, categoryController.update);

module.exports = router;

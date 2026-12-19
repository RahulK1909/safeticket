const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

router.use(authenticate, authorizeRoles('admin'));

router.get('/stats', adminController.getDashboardStats);
router.get('/users', adminController.getAllUsers);
router.patch('/users/:userId/toggle-status', adminController.toggleUserStatus);
router.get('/orders', adminController.getAllOrders);
router.get('/providers', adminController.getAllProviders);
router.post('/providers', adminController.createProvider);
router.put('/providers/:providerId', adminController.updateProvider);

module.exports = router;

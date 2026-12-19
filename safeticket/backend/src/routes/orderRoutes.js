const express = require('express');
const router = express.Router();
const orderController = require('../controllers/orderController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

router.get('/my-orders', authenticate, authorizeRoles('buyer', 'seller'), orderController.getMyOrders);
router.post('/reserve', authenticate, authorizeRoles('buyer'), orderController.reserveTicket);
router.post('/:orderId/pay', authenticate, authorizeRoles('buyer'), orderController.completeEscrowPayment);
router.get('/:orderId/ticket-access', authenticate, authorizeRoles('buyer'), orderController.getPurchasedTicketAccess);

// Admin Transfer Confirmation / Refund Failure Endpoints
router.post('/:orderId/transfer/confirm', authenticate, authorizeRoles('admin'), orderController.confirmTransferAndReleaseEscrow);
router.post('/:orderId/transfer/fail', authenticate, authorizeRoles('admin'), orderController.failTransferAndRefund);

module.exports = router;

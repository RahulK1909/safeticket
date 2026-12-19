const express = require('express');
const router = express.Router();
const ticketController = require('../controllers/ticketController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const { uploadTicketProof } = require('../middleware/uploadMiddleware');

// Public Marketplace & Supported Providers
router.get('/providers', ticketController.getSupportedProviders);
router.get('/marketplace', ticketController.getMarketplaceTickets);
router.get('/marketplace/:id', ticketController.getPublicTicketById);

// Seller Protected Routes
router.get('/my-listings', authenticate, authorizeRoles('seller'), ticketController.getSellerTickets);
router.post(
  '/submit',
  authenticate,
  authorizeRoles('seller'),
  uploadTicketProof.single('ticket_proof'),
  ticketController.submitTicket
);

module.exports = router;

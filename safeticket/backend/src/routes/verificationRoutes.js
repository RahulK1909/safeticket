const express = require('express');
const router = express.Router();
const verificationController = require('../controllers/verificationController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

router.use(authenticate, authorizeRoles('admin'));

router.get('/queue', verificationController.getVerificationQueue);
router.get('/:ticketId/proof', verificationController.getPrivateTicketProof);
router.post('/:ticketId/check-provider', verificationController.runProviderAndDuplicateCheck);
router.post('/:ticketId/decision', verificationController.submitVerificationDecision);

module.exports = router;

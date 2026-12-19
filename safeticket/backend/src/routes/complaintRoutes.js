const express = require('express');
const router = express.Router();
const complaintController = require('../controllers/complaintController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

router.post('/', authenticate, authorizeRoles('buyer', 'seller'), complaintController.createComplaint);
router.get('/my', authenticate, authorizeRoles('buyer', 'seller'), complaintController.getMyComplaints);
router.get('/all', authenticate, authorizeRoles('admin'), complaintController.getAllComplaints);
router.patch('/:id/resolve', authenticate, authorizeRoles('admin'), complaintController.resolveComplaint);

module.exports = router;

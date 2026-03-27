// backend/routes/transactions.js
const router = require('express').Router();
const {
  getTransactions, checkAvailability, issueItem, returnItem,
  payFine, getActiveIssues, getOverdue, requestItem, getRequests
} = require('../controllers/transactionsController');
const { authenticate } = require('../middleware/auth');

router.get('/', authenticate, getTransactions);
router.get('/check-availability', authenticate, checkAvailability);
router.get('/active-issues', authenticate, getActiveIssues);
router.get('/overdue', authenticate, getOverdue);
router.get('/requests', authenticate, getRequests);
router.post('/issue', authenticate, issueItem);
router.post('/return', authenticate, returnItem);
router.post('/pay-fine', authenticate, payFine);
router.post('/request', authenticate, requestItem);

module.exports = router;

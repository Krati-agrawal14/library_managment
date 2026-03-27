// backend/routes/memberships.js
const router = require('express').Router();
const { getMemberships, getMembership, createMembership, updateMembership } = require('../controllers/membershipsController');
const { authenticate, adminOnly } = require('../middleware/auth');

router.get('/', authenticate, getMemberships);
router.get('/:id', authenticate, getMembership);
router.post('/', authenticate, adminOnly, createMembership);
router.put('/:id', authenticate, adminOnly, updateMembership);

module.exports = router;

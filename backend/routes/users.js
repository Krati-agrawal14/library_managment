// backend/routes/users.js
const router = require('express').Router();
const { getUsers, createUser, updateUser, getDashboard } = require('../controllers/usersController');
const { authenticate, adminOnly } = require('../middleware/auth');

router.get('/dashboard', authenticate, getDashboard);
router.get('/', authenticate, adminOnly, getUsers);
router.post('/', authenticate, adminOnly, createUser);
router.put('/:id', authenticate, adminOnly, updateUser);

module.exports = router;

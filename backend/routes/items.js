// backend/routes/items.js
const router = require('express').Router();
const { getItems, getItem, createItem, updateItem, deleteItem } = require('../controllers/itemsController');
const { authenticate, adminOnly } = require('../middleware/auth');

router.get('/', authenticate, getItems);
router.get('/:id', authenticate, getItem);
router.post('/', authenticate, adminOnly, createItem);
router.put('/:id', authenticate, adminOnly, updateItem);
router.delete('/:id', authenticate, adminOnly, deleteItem);

module.exports = router;

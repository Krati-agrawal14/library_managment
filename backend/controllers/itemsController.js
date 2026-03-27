// backend/controllers/itemsController.js
const db = require('../config/db');

// GET /api/items  - list with optional search/filter
const getItems = async (req, res) => {
  const { search, type, category, status } = req.query;
  let sql = 'SELECT * FROM items WHERE 1=1';
  const params = [];
  if (search) { sql += ' AND (name LIKE ? OR author_name LIKE ? OR serial_number LIKE ?)'; const s = `%${search}%`; params.push(s, s, s); }
  if (type) { sql += ' AND type = ?'; params.push(type); }
  if (category) { sql += ' AND category = ?'; params.push(category); }
  if (status) { sql += ' AND status = ?'; params.push(status); }
  sql += ' ORDER BY category, name';
  try {
    const [rows] = await db.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// GET /api/items/:id
const getItem = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM items WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data: rows[0] });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// POST /api/items  (admin only)
const createItem = async (req, res) => {
  const { serial_number, type, name, author_name, category, cost, procurement_date, quantity } = req.body;
  if (!name || !serial_number) return res.status(400).json({ success: false, message: 'Serial number and name required' });
  try {
    const [result] = await db.query(
      'INSERT INTO items (serial_number, type, name, author_name, category, cost, procurement_date, quantity) VALUES (?,?,?,?,?,?,?,?)',
      [serial_number, type || 'book', name, author_name, category || 'Other', cost || 0, procurement_date || null, quantity || 1]
    );
    const [rows] = await db.query('SELECT * FROM items WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'Serial number already exists' });
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/items/:id  (admin only)
const updateItem = async (req, res) => {
  const { type, name, author_name, category, status, cost, procurement_date, quantity } = req.body;
  try {
    await db.query(
      'UPDATE items SET type=?, name=?, author_name=?, category=?, status=?, cost=?, procurement_date=?, quantity=? WHERE id=?',
      [type, name, author_name, category, status, cost, procurement_date, quantity, req.params.id]
    );
    const [rows] = await db.query('SELECT * FROM items WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: rows[0] });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// DELETE /api/items/:id  (admin only)
const deleteItem = async (req, res) => {
  try {
    await db.query('DELETE FROM items WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Deleted successfully' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

module.exports = { getItems, getItem, createItem, updateItem, deleteItem };

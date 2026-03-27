// backend/controllers/usersController.js
const bcrypt = require('bcryptjs');
const db = require('../config/db');

// GET /api/users
const getUsers = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT id, name, username, is_admin, is_active, created_at FROM users ORDER BY id');
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// POST /api/users
const createUser = async (req, res) => {
  const { name, username, password, is_admin, is_active } = req.body;
  if (!name || !username || !password) return res.status(400).json({ success: false, message: 'Name, username, and password required' });
  try {
    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      'INSERT INTO users (name, username, password_hash, is_admin, is_active) VALUES (?,?,?,?,?)',
      [name, username, hash, is_admin ? 1 : 0, is_active !== false ? 1 : 0]
    );
    res.status(201).json({ success: true, message: 'User created', id: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'Username already exists' });
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/users/:id
const updateUser = async (req, res) => {
  const { name, is_admin, is_active, password } = req.body;
  try {
    if (password) {
      const hash = await bcrypt.hash(password, 10);
      await db.query('UPDATE users SET name=?, is_admin=?, is_active=?, password_hash=? WHERE id=?', [name, is_admin ? 1 : 0, is_active ? 1 : 0, hash, req.params.id]);
    } else {
      await db.query('UPDATE users SET name=?, is_admin=?, is_active=? WHERE id=?', [name, is_admin ? 1 : 0, is_active ? 1 : 0, req.params.id]);
    }
    res.json({ success: true, message: 'User updated' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// GET /api/reports/dashboard
const getDashboard = async (req, res) => {
  try {
    const [[totalBooks]] = await db.query("SELECT COUNT(*) as cnt FROM items WHERE type='book'");
    const [[totalMovies]] = await db.query("SELECT COUNT(*) as cnt FROM items WHERE type='movie'");
    const [[availableItems]] = await db.query("SELECT COUNT(*) as cnt FROM items WHERE status='available'");
    const [[activeIssues]] = await db.query("SELECT COUNT(*) as cnt FROM transactions WHERE status IN ('issued','overdue')");
    const [[overdueItems]] = await db.query("SELECT COUNT(*) as cnt FROM transactions t WHERE t.status IN ('issued','overdue') AND t.due_date < CURDATE()");
    const [[activeMembers]] = await db.query("SELECT COUNT(*) as cnt FROM memberships WHERE status='active'");
    const [[pendingFines]] = await db.query("SELECT COALESCE(SUM(fine_calculated),0) as total FROM transactions WHERE fine_paid=0 AND fine_calculated > 0");
    const [[pendingRequests]] = await db.query("SELECT COUNT(*) as cnt FROM issue_requests WHERE status='pending'");

    res.json({
      success: true,
      data: {
        totalBooks: totalBooks.cnt,
        totalMovies: totalMovies.cnt,
        availableItems: availableItems.cnt,
        activeIssues: activeIssues.cnt,
        overdueItems: overdueItems.cnt,
        activeMembers: activeMembers.cnt,
        pendingFines: pendingFines.total,
        pendingRequests: pendingRequests.cnt,
      }
    });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

module.exports = { getUsers, createUser, updateUser, getDashboard };

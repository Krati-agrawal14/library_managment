// backend/controllers/transactionsController.js
const db = require('../config/db');

const FINE_PER_DAY = parseFloat(process.env.FINE_PER_DAY || 5);

const calcFine = (dueDate, returnDate) => {
  const due = new Date(dueDate);
  const ret = new Date(returnDate);
  const days = Math.max(0, Math.floor((ret - due) / (1000 * 60 * 60 * 24)));
  return +(days * FINE_PER_DAY).toFixed(2);
};

// GET /api/transactions
const getTransactions = async (req, res) => {
  const { status, membership_id } = req.query;
  let sql = `SELECT t.*, i.name as item_name, i.serial_number, i.type as item_type,
    m.first_name, m.last_name, m.membership_number
    FROM transactions t
    JOIN items i ON t.item_id = i.id
    JOIN memberships m ON t.membership_id = m.id WHERE 1=1`;
  const params = [];
  if (status) { sql += ' AND t.status = ?'; params.push(status); }
  if (membership_id) { sql += ' AND t.membership_id = ?'; params.push(membership_id); }
  sql += ' ORDER BY t.created_at DESC';
  try {
    const [rows] = await db.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// GET /api/transactions/check-availability
const checkAvailability = async (req, res) => {
  const { name, author } = req.query;
  let sql = 'SELECT * FROM items WHERE 1=1';
  const params = [];
  if (name) { sql += ' AND name LIKE ?'; params.push(`%${name}%`); }
  if (author) { sql += ' AND author_name LIKE ?'; params.push(`%${author}%`); }
  try {
    const [rows] = await db.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// POST /api/transactions/issue
const issueItem = async (req, res) => {
  const { membership_id, item_id, issue_date, return_date, remarks } = req.body;
  if (!membership_id || !item_id) return res.status(400).json({ success: false, message: 'membership_id and item_id required' });

  try {
    const [items] = await db.query('SELECT * FROM items WHERE id = ?', [item_id]);
    if (!items.length) return res.status(404).json({ success: false, message: 'Item not found' });
    if (items[0].status === 'issued') return res.status(409).json({ success: false, message: 'Item is already issued' });

    const [members] = await db.query('SELECT * FROM memberships WHERE id = ?', [membership_id]);
    if (!members.length || members[0].status !== 'active') return res.status(400).json({ success: false, message: 'Invalid or inactive membership' });

    const issueD = issue_date || new Date().toISOString().split('T')[0];
    let dueD = return_date;
    if (!dueD) {
      const d = new Date(issueD);
      d.setDate(d.getDate() + 15);
      dueD = d.toISOString().split('T')[0];
    }

    const [result] = await db.query(
      'INSERT INTO transactions (membership_id, item_id, issue_date, due_date, status, remarks, issued_by) VALUES (?,?,?,?,?,?,?)',
      [membership_id, item_id, issueD, dueD, 'issued', remarks || null, req.user.id]
    );
    await db.query('UPDATE items SET status = ? WHERE id = ?', ['issued', item_id]);

    const [rows] = await db.query(`SELECT t.*, i.name as item_name, i.serial_number FROM transactions t JOIN items i ON t.item_id = i.id WHERE t.id = ?`, [result.insertId]);
    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// POST /api/transactions/return
const returnItem = async (req, res) => {
  const { transaction_id, serial_number, actual_return_date, remarks } = req.body;

  try {
    let transaction;
    if (transaction_id) {
      const [rows] = await db.query('SELECT * FROM transactions WHERE id = ?', [transaction_id]);
      if (!rows.length) return res.status(404).json({ success: false, message: 'Transaction not found' });
      transaction = rows[0];
    } else if (serial_number) {
      const [items] = await db.query('SELECT * FROM items WHERE serial_number = ?', [serial_number]);
      if (!items.length) return res.status(404).json({ success: false, message: 'Item not found' });
      const [rows] = await db.query("SELECT * FROM transactions WHERE item_id = ? AND status IN ('issued','overdue') ORDER BY created_at DESC LIMIT 1", [items[0].id]);
      if (!rows.length) return res.status(404).json({ success: false, message: 'No active issue for this item' });
      transaction = rows[0];
    } else {
      return res.status(400).json({ success: false, message: 'transaction_id or serial_number required' });
    }

    const retDate = actual_return_date || new Date().toISOString().split('T')[0];
    const fine = calcFine(transaction.due_date, retDate);

    await db.query(
      'UPDATE transactions SET actual_return_date=?, fine_calculated=?, status=?, remarks=COALESCE(?,remarks), returned_by=? WHERE id=?',
      [retDate, fine, fine > 0 ? 'overdue' : 'returned', remarks, req.user.id, transaction.id]
    );

    if (fine === 0) {
      await db.query('UPDATE items SET status = ? WHERE id = ?', ['available', transaction.item_id]);
    }

    const [updated] = await db.query(`SELECT t.*, i.name as item_name, i.serial_number FROM transactions t JOIN items i ON t.item_id = i.id WHERE t.id = ?`, [transaction.id]);
    res.json({ success: true, data: updated[0] });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// POST /api/transactions/pay-fine
const payFine = async (req, res) => {
  const { transaction_id, fine_paid } = req.body;
  if (!transaction_id) return res.status(400).json({ success: false, message: 'transaction_id required' });

  try {
    await db.query('UPDATE transactions SET fine_paid = ?, status = ? WHERE id = ?', [1, 'returned', transaction_id]);
    // Mark item as available
    const [rows] = await db.query('SELECT item_id FROM transactions WHERE id = ?', [transaction_id]);
    if (rows.length) await db.query('UPDATE items SET status = ? WHERE id = ?', ['available', rows[0].item_id]);

    res.json({ success: true, message: 'Fine paid and book returned successfully' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// GET /api/transactions/active-issues
const getActiveIssues = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT t.*, i.name as item_name, i.serial_number, i.type as item_type,
        m.first_name, m.last_name, m.membership_number
      FROM transactions t
      JOIN items i ON t.item_id = i.id
      JOIN memberships m ON t.membership_id = m.id
      WHERE t.status IN ('issued','overdue')
      ORDER BY t.due_date ASC`);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// GET /api/transactions/overdue
const getOverdue = async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const [rows] = await db.query(`
      SELECT t.*, i.name as item_name, i.serial_number,
        m.first_name, m.last_name, m.membership_number,
        DATEDIFF(?, t.due_date) as days_overdue,
        DATEDIFF(?, t.due_date) * ${FINE_PER_DAY} as fine_amount
      FROM transactions t
      JOIN items i ON t.item_id = i.id
      JOIN memberships m ON t.membership_id = m.id
      WHERE t.status IN ('issued','overdue') AND t.due_date < ?
      ORDER BY t.due_date ASC`, [today, today, today]);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// POST /api/transactions/request
const requestItem = async (req, res) => {
  const { membership_id, item_id } = req.body;
  try {
    const [result] = await db.query(
      'INSERT INTO issue_requests (membership_id, item_id, requested_date) VALUES (?,?,?)',
      [membership_id, item_id, new Date().toISOString().split('T')[0]]
    );
    res.status(201).json({ success: true, message: 'Request placed successfully', id: result.insertId });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// GET /api/transactions/requests
const getRequests = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT ir.*, i.name as item_name, i.serial_number,
        m.first_name, m.last_name, m.membership_number
      FROM issue_requests ir
      JOIN items i ON ir.item_id = i.id
      JOIN memberships m ON ir.membership_id = m.id
      ORDER BY ir.created_at DESC`);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

module.exports = { getTransactions, checkAvailability, issueItem, returnItem, payFine, getActiveIssues, getOverdue, requestItem, getRequests };

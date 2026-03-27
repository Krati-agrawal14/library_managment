// backend/controllers/membershipsController.js
const db = require('../config/db');

// Generate membership number
const genMembershipNo = async () => {
  const year = new Date().getFullYear();
  const [rows] = await db.query('SELECT COUNT(*) as cnt FROM memberships WHERE YEAR(created_at) = ?', [year]);
  const seq = String(rows[0].cnt + 1).padStart(3, '0');
  return `MEM-${year}-${seq}`;
};

const getEndDate = (startDate, duration) => {
  const d = new Date(startDate);
  if (duration === '6_months') d.setMonth(d.getMonth() + 6);
  else if (duration === '1_year') d.setFullYear(d.getFullYear() + 1);
  else if (duration === '2_years') d.setFullYear(d.getFullYear() + 2);
  return d.toISOString().split('T')[0];
};

// GET /api/memberships
const getMemberships = async (req, res) => {
  const { search, status } = req.query;
  let sql = 'SELECT * FROM memberships WHERE 1=1';
  const params = [];
  if (search) { sql += ' AND (first_name LIKE ? OR last_name LIKE ? OR membership_number LIKE ?)'; const s = `%${search}%`; params.push(s,s,s); }
  if (status) { sql += ' AND status = ?'; params.push(status); }
  sql += ' ORDER BY created_at DESC';
  try {
    const [rows] = await db.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// GET /api/memberships/:id
const getMembership = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM memberships WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data: rows[0] });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// POST /api/memberships
const createMembership = async (req, res) => {
  const { first_name, last_name, contact_number, contact_address, aadhar_card_no, start_date, membership_duration } = req.body;
  if (!first_name || !last_name) return res.status(400).json({ success: false, message: 'First and last name required' });
  try {
    const membership_number = await genMembershipNo();
    const duration = membership_duration || '6_months';
    const sd = start_date || new Date().toISOString().split('T')[0];
    const end_date = getEndDate(sd, duration);
    const [result] = await db.query(
      'INSERT INTO memberships (membership_number, first_name, last_name, contact_number, contact_address, aadhar_card_no, start_date, end_date, membership_duration) VALUES (?,?,?,?,?,?,?,?,?)',
      [membership_number, first_name, last_name, contact_number, contact_address, aadhar_card_no, sd, end_date, duration]
    );
    const [rows] = await db.query('SELECT * FROM memberships WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// PUT /api/memberships/:id
const updateMembership = async (req, res) => {
  const { membership_number, membership_extension, membership_remove } = req.body;

  try {
    let member;
    if (membership_number) {
      const [rows] = await db.query('SELECT * FROM memberships WHERE membership_number = ?', [membership_number]);
      if (!rows.length) return res.status(404).json({ success: false, message: 'Membership not found' });
      member = rows[0];
    } else {
      const [rows] = await db.query('SELECT * FROM memberships WHERE id = ?', [req.params.id]);
      if (!rows.length) return res.status(404).json({ success: false, message: 'Not found' });
      member = rows[0];
    }

    if (membership_remove) {
      await db.query('UPDATE memberships SET status = ? WHERE id = ?', ['cancelled', member.id]);
    } else if (membership_extension) {
      const newEnd = getEndDate(member.end_date, membership_extension);
      await db.query('UPDATE memberships SET end_date = ?, membership_duration = ?, status = ? WHERE id = ?',
        [newEnd, membership_extension, 'active', member.id]);
    } else {
      const { first_name, last_name, contact_number, contact_address, aadhar_card_no, start_date, end_date, membership_duration, status } = req.body;
      await db.query(
        'UPDATE memberships SET first_name=?, last_name=?, contact_number=?, contact_address=?, aadhar_card_no=?, start_date=?, end_date=?, membership_duration=?, status=? WHERE id=?',
        [first_name, last_name, contact_number, contact_address, aadhar_card_no, start_date, end_date, membership_duration, status, member.id]
      );
    }

    const [updated] = await db.query('SELECT * FROM memberships WHERE id = ?', [member.id]);
    res.json({ success: true, data: updated[0] });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

module.exports = { getMemberships, getMembership, createMembership, updateMembership };

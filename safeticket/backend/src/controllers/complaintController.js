const { pool } = require('../config/db');
const { createNotification } = require('../utils/notificationHelper');

exports.createComplaint = async (req, res, next) => {
  try {
    const { order_id, ticket_id, subject, description } = req.body;
    if (!subject || !subject.trim() || !description || !description.trim()) {
      return res.status(400).json({ success: false, message: 'Subject and description are required.' });
    }

    const [result] = await pool.execute(
      `INSERT INTO Complaints (user_id, order_id, ticket_id, subject, description)
       VALUES (?, ?, ?, ?, ?)`,
      [req.user.user_id, order_id || null, ticket_id || null, subject.trim(), description.trim()]
    );

    res.status(201).json({
      success: true,
      message: 'Complaint submitted. SafeTicket Admin will review it shortly.',
      complaint_id: result.insertId
    });
  } catch (err) {
    next(err);
  }
};

exports.getMyComplaints = async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT c.*, o.order_number, t.event_name
       FROM Complaints c
       LEFT JOIN Orders o ON c.order_id = o.order_id
       LEFT JOIN Ticket_Listing t ON c.ticket_id = t.ticket_id
       WHERE c.user_id = ?
       ORDER BY c.created_at DESC`,
      [req.user.user_id]
    );
    res.json({ success: true, complaints: rows });
  } catch (err) {
    next(err);
  }
};

exports.getAllComplaints = async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT c.*, u.full_name AS user_name, u.email AS user_email, u.role AS user_role,
              o.order_number, t.event_name
       FROM Complaints c
       INNER JOIN Users u ON c.user_id = u.user_id
       LEFT JOIN Orders o ON c.order_id = o.order_id
       LEFT JOIN Ticket_Listing t ON c.ticket_id = t.ticket_id
       ORDER BY FIELD(c.complaint_status, 'Open', 'Under Review', 'Resolved', 'Closed'), c.created_at DESC`
    );
    res.json({ success: true, complaints: rows });
  } catch (err) {
    next(err);
  }
};

exports.resolveComplaint = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { complaint_status, admin_response } = req.body;

    if (!['Under Review', 'Resolved', 'Closed'].includes(complaint_status)) {
      return res.status(400).json({ success: false, message: 'Invalid complaint status.' });
    }

    const [rows] = await pool.execute('SELECT user_id, subject FROM Complaints WHERE complaint_id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }

    await pool.execute(
      `UPDATE Complaints
       SET complaint_status = ?, admin_response = ?, handled_by = ?
       WHERE complaint_id = ?`,
      [complaint_status, admin_response ? admin_response.trim() : null, req.user.user_id, id]
    );

    await createNotification({
      userId: rows[0].user_id,
      title: `Complaint Update: ${complaint_status}`,
      message: `Your complaint "${rows[0].subject}" was updated to ${complaint_status}. ${admin_response ? `Admin note: ${admin_response.trim()}` : ''}`,
      type: 'complaint_update',
      relatedEntityId: Number(id)
    });

    res.json({ success: true, message: 'Complaint updated successfully.' });
  } catch (err) {
    next(err);
  }
};

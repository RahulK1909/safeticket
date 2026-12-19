const { pool } = require('../config/db');

exports.getMyNotifications = async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT notification_id, title, message, notification_type, related_entity_id, is_read, created_at
       FROM Notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.user_id]
    );

    const unreadCount = rows.filter((n) => !n.is_read).length;
    res.json({ success: true, unreadCount, notifications: rows });
  } catch (err) {
    next(err);
  }
};

exports.markAsRead = async (req, res, next) => {
  try {
    const { id } = req.params;
    await pool.execute(
      'UPDATE Notifications SET is_read = 1 WHERE notification_id = ? AND user_id = ?',
      [id, req.user.user_id]
    );
    res.json({ success: true, message: 'Notification marked as read.' });
  } catch (err) {
    next(err);
  }
};

exports.markAllRead = async (req, res, next) => {
  try {
    await pool.execute('UPDATE Notifications SET is_read = 1 WHERE user_id = ?', [req.user.user_id]);
    res.json({ success: true, message: 'All notifications marked as read.' });
  } catch (err) {
    next(err);
  }
};

const { pool } = require('../config/db');

async function createNotification({ userId, title, message, type = 'system', relatedEntityId = null }, connection = null) {
  const executor = connection || pool;
  await executor.execute(
    `INSERT INTO Notifications (user_id, title, message, notification_type, related_entity_id)
     VALUES (?, ?, ?, ?, ?)`,
    [userId, title, message, type, relatedEntityId]
  );
}

module.exports = { createNotification };

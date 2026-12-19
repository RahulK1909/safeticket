const { pool } = require('../config/db');

exports.getDashboardStats = async (req, res, next) => {
  try {
    const [[userStats]] = await pool.execute(`
      SELECT
        COUNT(*) AS total_users,
        SUM(CASE WHEN role = 'buyer' THEN 1 ELSE 0 END) AS total_buyers,
        SUM(CASE WHEN role = 'seller' THEN 1 ELSE 0 END) AS total_sellers
      FROM Users
    `);

    const [[ticketStats]] = await pool.execute(`
      SELECT
        COUNT(*) AS total_tickets,
        SUM(CASE WHEN ticket_status IN ('Submitted', 'Pending Verification') THEN 1 ELSE 0 END) AS pending_verification,
        SUM(CASE WHEN ticket_status IN ('Approved', 'Listed', 'Reserved', 'Sold', 'Completed') THEN 1 ELSE 0 END) AS approved_tickets,
        SUM(CASE WHEN ticket_status = 'Rejected' THEN 1 ELSE 0 END) AS rejected_tickets
      FROM Ticket_Listing
    `);

    const [[orderStats]] = await pool.execute(`
      SELECT
        COUNT(*) AS total_orders,
        SUM(CASE WHEN order_status = 'Completed' THEN 1 ELSE 0 END) AS completed_transactions,
        SUM(CASE WHEN order_status = 'Transfer Pending' THEN 1 ELSE 0 END) AS pending_transfers,
        SUM(CASE WHEN order_status = 'Refunded' THEN 1 ELSE 0 END) AS refunded_orders,
        COALESCE(SUM(CASE WHEN order_status = 'Completed' THEN resale_price ELSE 0 END), 0) AS total_completed_volume
      FROM Orders
    `);

    const [[refundStats]] = await pool.execute(`
      SELECT
        SUM(CASE WHEN tt.transfer_status = 'Failed' AND ep.payment_status != 'Refunded' THEN 1 ELSE 0 END) AS pending_refunds
      FROM Ticket_Transfer tt
      INNER JOIN Escrow_Payment ep ON tt.order_id = ep.order_id
    `);

    const [[complaintStats]] = await pool.execute(`
      SELECT SUM(CASE WHEN complaint_status IN ('Open', 'Under Review') THEN 1 ELSE 0 END) AS open_complaints
      FROM Complaints
    `);

    res.json({
      success: true,
      stats: {
        total_users: Number(userStats.total_users || 0),
        total_buyers: Number(userStats.total_buyers || 0),
        total_sellers: Number(userStats.total_sellers || 0),
        total_tickets: Number(ticketStats.total_tickets || 0),
        pending_verification: Number(ticketStats.pending_verification || 0),
        approved_tickets: Number(ticketStats.approved_tickets || 0),
        rejected_tickets: Number(ticketStats.rejected_tickets || 0),
        total_orders: Number(orderStats.total_orders || 0),
        completed_transactions: Number(orderStats.completed_transactions || 0),
        pending_transfers: Number(orderStats.pending_transfers || 0),
        refunded_orders: Number(orderStats.refunded_orders || 0),
        pending_refunds: Number(refundStats.pending_refunds || 0),
        open_complaints: Number(complaintStats.open_complaints || 0),
        total_completed_volume: Number(orderStats.total_completed_volume || 0)
      }
    });
  } catch (err) {
    next(err);
  }
};

exports.getAllUsers = async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT user_id, full_name, email, phone, role, is_active, created_at
       FROM Users
       ORDER BY created_at DESC`
    );
    res.json({ success: true, users: rows });
  } catch (err) {
    next(err);
  }
};

exports.toggleUserStatus = async (req, res, next) => {
  try {
    const { userId } = req.params;
    if (Number(userId) === req.user.user_id) {
      return res.status(400).json({ success: false, message: 'Admin cannot suspend their own account.' });
    }
    const [rows] = await pool.execute('SELECT is_active FROM Users WHERE user_id = ?', [userId]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    const nextState = rows[0].is_active ? 0 : 1;
    await pool.execute('UPDATE Users SET is_active = ? WHERE user_id = ?', [nextState, userId]);
    res.json({
      success: true,
      message: nextState ? 'User account activated.' : 'User account suspended.',
      is_active: Boolean(nextState)
    });
  } catch (err) {
    next(err);
  }
};

exports.getAllOrders = async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT
        o.order_id, o.order_number, o.original_price, o.resale_price, o.order_status, o.created_at,
        t.ticket_id, t.ticket_uid, t.event_name, t.event_category, t.event_date,
        p.provider_name, p.supports_invalidation,
        buyer.full_name AS buyer_name, buyer.email AS buyer_email,
        seller.full_name AS seller_name, seller.email AS seller_email,
        ep.transaction_reference, ep.payment_status, ep.payment_method, ep.held_at, ep.released_at, ep.refunded_at, ep.refund_reason,
        tt.transfer_status, tt.provider_transfer_reference, tt.seller_copy_invalidated, tt.invalidation_note, tt.failure_reason
      FROM Orders o
      INNER JOIN Ticket_Listing t ON o.ticket_id = t.ticket_id
      INNER JOIN Supported_Providers p ON t.provider_id = p.provider_id
      INNER JOIN Users buyer ON o.buyer_id = buyer.user_id
      INNER JOIN Users seller ON o.seller_id = seller.user_id
      INNER JOIN Escrow_Payment ep ON o.order_id = ep.order_id
      LEFT JOIN Ticket_Transfer tt ON o.order_id = tt.order_id
      ORDER BY o.created_at DESC`
    );
    res.json({ success: true, orders: rows });
  } catch (err) {
    next(err);
  }
};

exports.getAllProviders = async (req, res, next) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM Supported_Providers ORDER BY provider_id ASC');
    res.json({ success: true, providers: rows });
  } catch (err) {
    next(err);
  }
};

exports.createProvider = async (req, res, next) => {
  try {
    const {
      provider_name,
      website_url,
      permits_resale,
      permits_transfer,
      supports_invalidation,
      api_integration_available,
      transfer_mechanism
    } = req.body;

    if (!provider_name || !provider_name.trim()) {
      return res.status(400).json({ success: false, message: 'Provider name is required.' });
    }

    const [result] = await pool.execute(
      `INSERT INTO Supported_Providers
       (provider_name, website_url, permits_resale, permits_transfer, supports_invalidation, api_integration_available, transfer_mechanism)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        provider_name.trim(),
        website_url ? website_url.trim() : null,
        permits_resale ? 1 : 0,
        permits_transfer ? 1 : 0,
        supports_invalidation ? 1 : 0,
        api_integration_available ? 1 : 0,
        transfer_mechanism ? transfer_mechanism.trim() : 'Official Provider Account Transfer'
      ]
    );

    res.status(201).json({
      success: true,
      message: 'Supported provider added successfully.',
      provider_id: result.insertId
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'A provider with this name already exists.' });
    }
    next(err);
  }
};

exports.updateProvider = async (req, res, next) => {
  try {
    const { providerId } = req.params;
    const {
      permits_resale,
      permits_transfer,
      supports_invalidation,
      api_integration_available,
      is_active
    } = req.body;

    await pool.execute(
      `UPDATE Supported_Providers
       SET permits_resale = ?,
           permits_transfer = ?,
           supports_invalidation = ?,
           api_integration_available = ?,
           is_active = ?
       WHERE provider_id = ?`,
      [
        permits_resale ? 1 : 0,
        permits_transfer ? 1 : 0,
        supports_invalidation ? 1 : 0,
        api_integration_available ? 1 : 0,
        is_active !== undefined ? (is_active ? 1 : 0) : 1,
        providerId
      ]
    );

    res.json({ success: true, message: 'Provider settings updated successfully.' });
  } catch (err) {
    next(err);
  }
};

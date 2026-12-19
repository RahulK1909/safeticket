const crypto = require('crypto');
const { pool } = require('../config/db');
const { createNotification } = require('../utils/notificationHelper');
const { executeProviderTransfer } = require('../utils/providerAdapter');
const { decryptTicketCode } = require('../utils/hashUtil');

const RESERVATION_MINUTES = Number(process.env.RESERVATION_TIMEOUT_MINUTES || 10);

/**
 * BUYER STEP 1: Reserve an approved/listed ticket with InnoDB FOR UPDATE lock
 * Prevents race conditions & double purchases completely.
 */
exports.reserveTicket = async (req, res, next) => {
  const { ticket_id } = req.body;
  if (!ticket_id) {
    return res.status(400).json({ success: false, message: 'ticket_id is required.' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Row-level pessimistic lock on the ticket row
    const [tickets] = await conn.execute(
      `SELECT t.*, p.provider_name, p.transfer_mechanism
       FROM Ticket_Listing t
       INNER JOIN Supported_Providers p ON t.provider_id = p.provider_id
       WHERE t.ticket_id = ?
       FOR UPDATE`,
      [ticket_id]
    );

    if (tickets.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Ticket not found.' });
    }

    const ticket = tickets[0];

    if (ticket.seller_id === req.user.user_id) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'Sellers cannot purchase their own ticket.' });
    }

    // Check if an expired reservation is still holding the ticket
    if (ticket.ticket_status === 'Reserved' && ticket.reserved_until && new Date(ticket.reserved_until) < new Date()) {
      await conn.execute(
        `UPDATE Orders SET order_status = 'Refunded', active_ticket_lock = NULL
         WHERE ticket_id = ? AND order_status IN ('Ticket Reserved', 'Payment Pending')`,
        [ticket.ticket_id]
      );
      await conn.execute(
        `UPDATE Ticket_Listing SET ticket_status = 'Listed', reserved_by = NULL, reserved_until = NULL WHERE ticket_id = ?`,
        [ticket.ticket_id]
      );
      ticket.ticket_status = 'Listed';
    }

    if (ticket.ticket_status !== 'Listed') {
      await conn.rollback();
      return res.status(409).json({
        success: false,
        message: `Ticket is currently unavailable (status: ${ticket.ticket_status}). Another buyer may have already reserved or purchased it.`
      });
    }

    if (new Date(ticket.event_date) <= new Date()) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'This event has already started or passed.' });
    }

    const expiresAt = new Date(Date.now() + RESERVATION_MINUTES * 60 * 1000);
    const orderNumber = `ST-ORD-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const txnRef = `SIM-ESC-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

    await conn.execute(
      `UPDATE Ticket_Listing
       SET ticket_status = 'Reserved', reserved_by = ?, reserved_until = ?
       WHERE ticket_id = ?`,
      [req.user.user_id, expiresAt, ticket.ticket_id]
    );

    const [orderRes] = await conn.execute(
      `INSERT INTO Orders (
        order_number, ticket_id, buyer_id, seller_id,
        original_price, resale_price, order_status,
        active_ticket_lock, reservation_expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'Payment Pending', ?, ?)`,
      [
        orderNumber,
        ticket.ticket_id,
        req.user.user_id,
        ticket.seller_id,
        ticket.original_price,
        ticket.resale_price,
        ticket.ticket_id, // UNIQUE active lock prevents double purchase at DB level
        expiresAt
      ]
    );

    const orderId = orderRes.insertId;

    await conn.execute(
      `INSERT INTO Escrow_Payment (
        order_id, transaction_reference, amount, currency,
        payment_status, is_simulated, gateway_notes
      ) VALUES (?, ?, ?, 'INR', 'Pending', 1, 'Simulated escrow ledger awaiting buyer checkout confirmation (not live funds)')`,
      [orderId, txnRef, ticket.resale_price]
    );

    await conn.commit();

    res.status(201).json({
      success: true,
      message: `Ticket reserved for ${RESERVATION_MINUTES} minutes. Complete checkout to hold funds in escrow.`,
      order: {
        order_id: orderId,
        order_number: orderNumber,
        ticket_id: ticket.ticket_id,
        event_name: ticket.event_name,
        original_price: ticket.original_price,
        resale_price: ticket.resale_price,
        order_status: 'Payment Pending',
        reservation_expires_at: expiresAt,
        transaction_reference: txnRef
      }
    });
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'This ticket was just reserved by another buyer.'
      });
    }
    next(err);
  } finally {
    conn.release();
  }
};

/**
 * BUYER STEP 2: Complete simulated escrow payment -> Payment Held -> Transfer Initiated
 */
exports.completeEscrowPayment = async (req, res, next) => {
  const { orderId } = req.params;
  const { payment_method = 'Simulated UPI' } = req.body;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [orders] = await conn.execute(
      `SELECT o.*, t.event_name, t.provider_id, p.provider_name, p.transfer_mechanism
       FROM Orders o
       INNER JOIN Ticket_Listing t ON o.ticket_id = t.ticket_id
       INNER JOIN Supported_Providers p ON t.provider_id = p.provider_id
       WHERE o.order_id = ?
       FOR UPDATE`,
      [orderId]
    );

    if (orders.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    const order = orders[0];
    if (order.buyer_id !== req.user.user_id) {
      await conn.rollback();
      return res.status(403).json({ success: false, message: 'You are not authorized to pay for this order.' });
    }

    if (!['Ticket Reserved', 'Payment Pending'].includes(order.order_status)) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: `Order cannot be paid in status: ${order.order_status}` });
    }

    if (order.reservation_expires_at && new Date(order.reservation_expires_at) < new Date()) {
      await conn.execute(
        `UPDATE Orders SET order_status = 'Refunded', active_ticket_lock = NULL WHERE order_id = ?`,
        [orderId]
      );
      await conn.execute(
        `UPDATE Ticket_Listing SET ticket_status = 'Listed', reserved_by = NULL, reserved_until = NULL WHERE ticket_id = ?`,
        [order.ticket_id]
      );
      await conn.commit();
      return res.status(410).json({ success: false, message: 'Reservation expired. Please reserve the ticket again.' });
    }

    // Record simulated payment held in escrow
    await conn.execute(
      `UPDATE Escrow_Payment
       SET payment_status = 'Held',
           payment_method = ?,
           held_at = NOW(),
           gateway_notes = 'Simulated Escrow Held: Funds recorded in demo ledger pending official ticket transfer confirmation (not actual money).'
       WHERE order_id = ?`,
      [payment_method, orderId]
    );

    await conn.execute(
      `UPDATE Ticket_Listing SET ticket_status = 'Sold', reserved_until = NULL WHERE ticket_id = ?`,
      [order.ticket_id]
    );

    // Initiate ticket transfer record
    await conn.execute(
      `INSERT INTO Ticket_Transfer (order_id, ticket_id, provider_id, transfer_method, transfer_status, invalidation_note)
       VALUES (?, ?, ?, ?, 'Pending', 'Transfer initiated via supported provider mechanism; awaiting confirmation.')`,
      [orderId, order.ticket_id, order.provider_id, order.transfer_mechanism]
    );

    await conn.execute(
      `UPDATE Orders SET order_status = 'Transfer Pending' WHERE order_id = ?`,
      [orderId]
    );

    await createNotification(
      {
        userId: order.buyer_id,
        title: 'Payment Held in Escrow & Transfer Initiated',
        message: `Your simulated escrow payment of ₹${Number(order.resale_price).toFixed(2)} for "${order.event_name}" (${order.order_number}) is safely HELD. Ticket transfer via ${order.provider_name} is now in progress.`,
        type: 'payment_confirmed',
        relatedEntityId: order.order_id
      },
      conn
    );

    await createNotification(
      {
        userId: order.seller_id,
        title: 'Ticket Purchased! Transfer Pending',
        message: `A buyer paid ₹${Number(order.resale_price).toFixed(2)} (Held in Escrow) for "${order.event_name}" (${order.order_number}). Payout will be released once transfer confirmation completes.`,
        type: 'purchase_success',
        relatedEntityId: order.order_id
      },
      conn
    );

    await conn.commit();

    res.json({
      success: true,
      message: 'Simulated payment recorded as Held in Escrow. Official ticket transfer has been initiated.',
      order_status: 'Transfer Pending',
      payment_status: 'Held'
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};

/**
 * ADMIN: Confirm official provider ticket transfer -> Release Escrow -> Complete Order
 */
exports.confirmTransferAndReleaseEscrow = async (req, res, next) => {
  const { orderId } = req.params;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.execute(
      `SELECT o.*, t.event_name, t.event_date, t.event_location, t.seat_details,
              t.ticket_code_secure, p.provider_id, p.provider_name, p.supports_invalidation,
              b.email AS buyer_email, b.full_name AS buyer_name
       FROM Orders o
       INNER JOIN Ticket_Listing t ON o.ticket_id = t.ticket_id
       INNER JOIN Supported_Providers p ON t.provider_id = p.provider_id
       INNER JOIN Users b ON o.buyer_id = b.user_id
       WHERE o.order_id = ?
       FOR UPDATE`,
      [orderId]
    );

    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    const order = rows[0];
    if (!['Payment Held', 'Transfer Pending'].includes(order.order_status)) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: `Cannot confirm transfer for order in status "${order.order_status}".`
      });
    }

    const transferResult = await executeProviderTransfer({
      provider: {
        provider_id: order.provider_id,
        provider_name: order.provider_name,
        supports_invalidation: order.supports_invalidation
      },
      ticket: order,
      buyerEmail: order.buyer_email
    });

    await conn.execute(
      `UPDATE Ticket_Transfer
       SET transfer_status = 'Confirmed',
           provider_transfer_reference = ?,
           seller_copy_invalidated = ?,
           invalidation_note = ?,
           transferred_ticket_payload = ?,
           confirmed_at = NOW()
       WHERE order_id = ?`,
      [
        transferResult.providerTransferReference,
        transferResult.sellerCopyInvalidated ? 1 : 0,
        transferResult.invalidationNote,
        transferResult.transferredPayload,
        orderId
      ]
    );

    await conn.execute(
      `UPDATE Escrow_Payment
       SET payment_status = 'Released',
           released_at = NOW(),
           gateway_notes = 'Simulated Escrow Released to Seller after confirmed ticket transfer.'
       WHERE order_id = ?`,
      [orderId]
    );

    await conn.execute(`UPDATE Orders SET order_status = 'Completed' WHERE order_id = ?`, [orderId]);
    await conn.execute(`UPDATE Ticket_Listing SET ticket_status = 'Completed' WHERE ticket_id = ?`, [order.ticket_id]);

    await createNotification(
      {
        userId: order.buyer_id,
        title: 'Ticket Transfer Confirmed & Order Completed!',
        message: `Your ticket for "${order.event_name}" (${order.order_number}) has been transferred (${transferResult.providerTransferReference}). Access your secure ticket pass in your Buyer Dashboard.`,
        type: 'transfer_confirmed',
        relatedEntityId: order.order_id
      },
      conn
    );

    await createNotification(
      {
        userId: order.seller_id,
        title: 'Escrow Payment Released!',
        message: `Transfer confirmed for "${order.event_name}" (${order.order_number}). Your simulated payout of ₹${Number(order.resale_price).toFixed(2)} has been released.`,
        type: 'order_completed',
        relatedEntityId: order.order_id
      },
      conn
    );

    await conn.commit();

    res.json({
      success: true,
      message: 'Ticket transfer confirmed, buyer access enabled, and escrow payment released to seller.',
      transfer: transferResult
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};

/**
 * ADMIN: Handle failed ticket transfer -> Hold payout -> Refund buyer immediately
 */
exports.failTransferAndRefund = async (req, res, next) => {
  const { orderId } = req.params;
  const { failure_reason } = req.body;

  if (!failure_reason || !failure_reason.trim()) {
    return res.status(400).json({ success: false, message: 'Failure/refund reason is required.' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.execute(
      `SELECT o.*, t.event_name
       FROM Orders o
       INNER JOIN Ticket_Listing t ON o.ticket_id = t.ticket_id
       WHERE o.order_id = ?
       FOR UPDATE`,
      [orderId]
    );

    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    const order = rows[0];
    if (['Completed', 'Refunded'].includes(order.order_status)) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: `Order is already ${order.order_status}.` });
    }

    await conn.execute(
      `UPDATE Ticket_Transfer
       SET transfer_status = 'Failed',
           failure_reason = ?,
           invalidation_note = 'Transfer failed; buyer refunded.'
       WHERE order_id = ?`,
      [failure_reason.trim(), orderId]
    );

    await conn.execute(
      `UPDATE Escrow_Payment
       SET payment_status = 'Refunded',
           refunded_at = NOW(),
           refund_reason = ?,
           gateway_notes = 'Simulated Escrow Refunded to Buyer due to failed ticket transfer.'
       WHERE order_id = ?`,
      [failure_reason.trim(), orderId]
    );

    await conn.execute(
      `UPDATE Orders SET order_status = 'Refunded', active_ticket_lock = NULL WHERE order_id = ?`,
      [orderId]
    );

    await conn.execute(
      `UPDATE Ticket_Listing SET ticket_status = 'Rejected', reserved_by = NULL, reserved_until = NULL WHERE ticket_id = ?`,
      [order.ticket_id]
    );

    await createNotification(
      {
        userId: order.buyer_id,
        title: 'Transfer Failed — Full Refund Processed',
        message: `Ticket transfer for "${order.event_name}" (${order.order_number}) failed (${failure_reason.trim()}). A full simulated refund of ₹${Number(order.resale_price).toFixed(2)} has been processed.`,
        type: 'refund_processed',
        relatedEntityId: order.order_id
      },
      conn
    );

    await createNotification(
      {
        userId: order.seller_id,
        title: 'Order Cancelled & Buyer Refunded',
        message: `Transfer for "${order.event_name}" (${order.order_number}) failed: ${failure_reason.trim()}. Escrow funds were NOT released and have been refunded to the buyer.`,
        type: 'refund_processed',
        relatedEntityId: order.order_id
      },
      conn
    );

    await conn.commit();

    res.json({
      success: true,
      message: 'Transfer marked failed. Seller payout blocked and full buyer refund recorded.'
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};

/**
 * BUYER or SELLER: Get orders relevant to the logged-in user
 */
exports.getMyOrders = async (req, res, next) => {
  try {
    const roleField = req.user.role === 'seller' ? 'o.seller_id' : 'o.buyer_id';
    const [rows] = await pool.execute(
      `SELECT
        o.order_id,
        o.order_number,
        o.ticket_id,
        o.original_price,
        o.resale_price,
        o.order_status,
        o.reservation_expires_at,
        o.created_at,
        t.ticket_uid,
        t.event_name,
        t.event_category,
        t.event_organizer,
        t.event_location,
        t.event_date,
        t.seat_details,
        p.provider_name,
        p.transfer_mechanism,
        ep.transaction_reference,
        ep.payment_status,
        ep.payment_method,
        ep.is_simulated,
        ep.held_at,
        ep.released_at,
        ep.refunded_at,
        ep.refund_reason,
        tt.transfer_status,
        tt.provider_transfer_reference,
        tt.seller_copy_invalidated,
        tt.invalidation_note,
        tt.confirmed_at,
        tt.failure_reason,
        buyer.full_name AS buyer_name,
        seller.full_name AS seller_name
      FROM Orders o
      INNER JOIN Ticket_Listing t ON o.ticket_id = t.ticket_id
      INNER JOIN Supported_Providers p ON t.provider_id = p.provider_id
      INNER JOIN Escrow_Payment ep ON o.order_id = ep.order_id
      LEFT JOIN Ticket_Transfer tt ON o.order_id = tt.order_id
      INNER JOIN Users buyer ON o.buyer_id = buyer.user_id
      INNER JOIN Users seller ON o.seller_id = seller.user_id
      WHERE ${roleField} = ?
      ORDER BY o.created_at DESC`,
      [req.user.user_id]
    );

    res.json({ success: true, orders: rows });
  } catch (err) {
    next(err);
  }
};

/**
 * BUYER ONLY: Access transferred ticket pass ONLY after ownership & transfer confirmation check.
 */
exports.getPurchasedTicketAccess = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const [rows] = await pool.execute(
      `SELECT
        o.order_id, o.order_number, o.buyer_id, o.order_status,
        t.ticket_uid, t.event_name, t.event_category, t.event_organizer,
        t.event_location, t.event_date, t.seat_details, t.ticket_code_secure,
        p.provider_name, p.supports_invalidation,
        tt.provider_transfer_reference, tt.transfer_status,
        tt.seller_copy_invalidated, tt.invalidation_note, tt.transferred_ticket_payload, tt.confirmed_at
      FROM Orders o
      INNER JOIN Ticket_Listing t ON o.ticket_id = t.ticket_id
      INNER JOIN Supported_Providers p ON t.provider_id = p.provider_id
      INNER JOIN Ticket_Transfer tt ON o.order_id = tt.order_id
      WHERE o.order_id = ?`,
      [orderId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Order ticket pass not found.' });
    }

    const record = rows[0];
    if (record.buyer_id !== req.user.user_id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only the verified buyer of this order can access the transferred ticket.'
      });
    }

    if (!['Transfer Confirmed', 'Completed'].includes(record.order_status) || record.transfer_status !== 'Confirmed') {
      return res.status(403).json({
        success: false,
        message: 'Ticket access is locked until official transfer is confirmed.'
      });
    }

    res.json({
      success: true,
      ticketPass: {
        order_number: record.order_number,
        ticket_uid: record.ticket_uid,
        event_name: record.event_name,
        event_category: record.event_category,
        event_organizer: record.event_organizer,
        event_location: record.event_location,
        event_date: record.event_date,
        seat_details: record.seat_details,
        provider_name: record.provider_name,
        provider_transfer_reference: record.provider_transfer_reference,
        seller_copy_invalidated: Boolean(record.seller_copy_invalidated),
        invalidation_note: record.invalidation_note,
        // Provide reissued transfer payload (or decrypted original only if provider does not reissue)
        access_pass_code: record.supports_invalidation
          ? record.transferred_ticket_payload
          : `${record.transferred_ticket_payload} | BOOKING:${decryptTicketCode(record.ticket_code_secure)}`,
        confirmed_at: record.confirmed_at
      }
    });
  } catch (err) {
    next(err);
  }
};

const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { pool } = require('../config/db');
const { assertNoCustomPriceTampering } = require('../utils/pricing');
const { hashTicketIdentifier, maskTicketCode, encryptTicketCode } = require('../utils/hashUtil');
const { validateUploadedFileMagicBytes } = require('../middleware/uploadMiddleware');
const { createNotification } = require('../utils/notificationHelper');

const ALLOWED_CATEGORIES = new Set(['Movies', 'Concerts']);

/**
 * Releases expired ticket reservations automatically before marketplace queries.
 */
async function releaseExpiredReservations() {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [expired] = await conn.execute(
      `SELECT o.order_id, o.ticket_id
       FROM Orders o
       WHERE o.order_status IN ('Ticket Reserved', 'Payment Pending')
         AND o.reservation_expires_at IS NOT NULL
         AND o.reservation_expires_at < NOW()
       FOR UPDATE`
    );

    for (const row of expired) {
      await conn.execute(
        `UPDATE Orders SET order_status = 'Refunded', active_ticket_lock = NULL WHERE order_id = ?`,
        [row.order_id]
      );
      await conn.execute(
        `UPDATE Escrow_Payment SET payment_status = 'Refunded', refund_reason = 'Reservation expired before payment' WHERE order_id = ?`,
        [row.order_id]
      );
      await conn.execute(
        `UPDATE Ticket_Listing SET ticket_status = 'Listed', reserved_by = NULL, reserved_until = NULL WHERE ticket_id = ? AND ticket_status = 'Reserved'`,
        [row.ticket_id]
      );
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback();
  } finally {
    conn.release();
  }
}

exports.getSupportedProviders = async (req, res, next) => {
  try {
    const onlyEligible = req.query.eligible === 'true';
    const sql = onlyEligible
      ? `SELECT provider_id, provider_name, website_url, permits_resale, permits_transfer, supports_invalidation, api_integration_available, transfer_mechanism
         FROM Supported_Providers
         WHERE is_active = 1 AND permits_resale = 1 AND permits_transfer = 1
         ORDER BY provider_name ASC`
      : `SELECT provider_id, provider_name, website_url, permits_resale, permits_transfer, supports_invalidation, api_integration_available, transfer_mechanism, is_active
         FROM Supported_Providers
         WHERE is_active = 1
         ORDER BY provider_name ASC`;

    const [rows] = await pool.execute(sql);
    res.json({ success: true, providers: rows });
  } catch (err) {
    next(err);
  }
};

/**
 * PUBLIC MARKETPLACE: Returns ONLY approved & listed tickets.
 * SECURITY: NEVER selects or exposes ticket_code_secure, ticket_code_masked,
 * ticket_code_hash, or proof_file_path!
 */
exports.getMarketplaceTickets = async (req, res, next) => {
  try {
    await releaseExpiredReservations();

    const { search, category, location, date, minPrice, maxPrice, sort } = req.query;

    const conditions = ["t.ticket_status = 'Listed'", 't.event_date >= NOW()'];
    const params = [];

    if (search && search.trim()) {
      conditions.push('(t.event_name LIKE ? OR t.event_organizer LIKE ? OR t.event_location LIKE ?)');
      const like = `%${search.trim()}%`;
      params.push(like, like, like);
    }
    if (category && ALLOWED_CATEGORIES.has(category)) {
      conditions.push('t.event_category = ?');
      params.push(category);
    }
    if (location && location.trim()) {
      conditions.push('t.event_location LIKE ?');
      params.push(`%${location.trim()}%`);
    }
    if (date && date.trim()) {
      conditions.push('DATE(t.event_date) = ?');
      params.push(date.trim());
    }
    if (minPrice !== undefined && minPrice !== '') {
      conditions.push('t.resale_price >= ?');
      params.push(Number(minPrice));
    }
    if (maxPrice !== undefined && maxPrice !== '') {
      conditions.push('t.resale_price <= ?');
      params.push(Number(maxPrice));
    }

    let orderBy = 't.event_date ASC';
    if (sort === 'price_asc') orderBy = 't.resale_price ASC';
    else if (sort === 'price_desc') orderBy = 't.resale_price DESC';
    else if (sort === 'newest') orderBy = 't.created_at DESC';

    const sql = `
      SELECT
        t.ticket_id,
        t.ticket_uid,
        t.event_name,
        t.event_category,
        t.event_organizer,
        t.event_location,
        t.event_date,
        t.seat_details,
        t.original_price,
        t.resale_price,
        t.discount_percent,
        t.ticket_status,
        t.created_at,
        p.provider_name,
        p.transfer_mechanism,
        p.supports_invalidation,
        v.verification_method,
        v.verified_at,
        u.full_name AS seller_name
      FROM Ticket_Listing t
      INNER JOIN Supported_Providers p ON t.provider_id = p.provider_id
      INNER JOIN Ticket_Verification v ON t.ticket_id = v.ticket_id
      INNER JOIN Users u ON t.seller_id = u.user_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY ${orderBy}
    `;

    const [tickets] = await pool.execute(sql, params);
    res.json({ success: true, count: tickets.length, tickets });
  } catch (err) {
    next(err);
  }
};

exports.getPublicTicketById = async (req, res, next) => {
  try {
    await releaseExpiredReservations();

    const { id } = req.params;
    const [rows] = await pool.execute(
      `SELECT
        t.ticket_id,
        t.ticket_uid,
        t.seller_id,
        t.event_name,
        t.event_category,
        t.event_organizer,
        t.event_location,
        t.event_date,
        t.seat_details,
        t.original_price,
        t.resale_price,
        t.discount_percent,
        t.ticket_status,
        t.created_at,
        p.provider_name,
        p.transfer_mechanism,
        p.supports_invalidation,
        p.api_integration_available,
        v.verification_status,
        v.verification_method,
        v.verified_at,
        u.full_name AS seller_name
      FROM Ticket_Listing t
      INNER JOIN Supported_Providers p ON t.provider_id = p.provider_id
      INNER JOIN Ticket_Verification v ON t.ticket_id = v.ticket_id
      INNER JOIN Users u ON t.seller_id = u.user_id
      WHERE t.ticket_id = ? AND t.ticket_status IN ('Listed', 'Reserved', 'Sold', 'Completed')`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Approved ticket listing not found.' });
    }

    res.json({ success: true, ticket: rows[0] });
  } catch (err) {
    next(err);
  }
};

/**
 * SELLER: Submit a new ticket for verification (NEVER directly listed!)
 */
exports.submitTicket = async (req, res, next) => {
  const uploadedFile = req.file;
  const cleanupFile = () => {
    if (uploadedFile && fs.existsSync(uploadedFile.path)) {
      fs.unlinkSync(uploadedFile.path);
    }
  };

  try {
    const {
      event_name,
      event_category,
      event_organizer,
      provider_id,
      event_location,
      event_date,
      seat_details,
      original_price,
      resale_price, // Inspected ONLY to reject price tampering
      ticket_code
    } = req.body;

    if (!uploadedFile) {
      return res.status(400).json({ success: false, message: 'Ticket proof document (PDF, PNG, or JPG) is required.' });
    }

    // Validate file magic bytes (security against spoofed files)
    if (!validateUploadedFileMagicBytes(uploadedFile.path, uploadedFile.mimetype)) {
      cleanupFile();
      return res.status(400).json({
        success: false,
        message: 'Uploaded file signature does not match its declared type. Please upload a valid PDF, PNG, or JPG ticket proof.'
      });
    }

    if (!event_name || !event_organizer || !event_location || !event_date || !provider_id || !ticket_code) {
      cleanupFile();
      return res.status(400).json({ success: false, message: 'All required ticket fields and QR/barcode code must be filled.' });
    }

    if (!ALLOWED_CATEGORIES.has(event_category)) {
      cleanupFile();
      return res.status(400).json({
        success: false,
        message: 'Unsupported event category. Only Movies and Concerts are permitted on SafeTicket.'
      });
    }

    const parsedDate = new Date(event_date);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate <= new Date()) {
      cleanupFile();
      return res.status(400).json({ success: false, message: 'Event date must be a valid future date and time.' });
    }

    // Enforce Mandatory 80% Pricing Rule on backend & reject custom price tampering
    let pricing;
    try {
      pricing = assertNoCustomPriceTampering(original_price, resale_price);
    } catch (priceErr) {
      cleanupFile();
      return res.status(400).json({ success: false, message: priceErr.message });
    }

    // Verify Provider Resale & Transfer Eligibility
    const [providers] = await pool.execute(
      'SELECT * FROM Supported_Providers WHERE provider_id = ? AND is_active = 1',
      [provider_id]
    );
    if (providers.length === 0) {
      cleanupFile();
      return res.status(400).json({ success: false, message: 'Selected ticket provider is not supported.' });
    }
    const provider = providers[0];
    if (!provider.permits_resale || !provider.permits_transfer) {
      cleanupFile();
      return res.status(400).json({
        success: false,
        message: `${provider.provider_name} does not permit resale and official ownership transfer. Ticket rejected.`
      });
    }

    // Duplicate Ticket Detection via SHA-256 Hash
    const codeHash = hashTicketIdentifier(provider_id, ticket_code);
    const [duplicates] = await pool.execute(
      'SELECT ticket_id FROM Ticket_Listing WHERE ticket_code_hash = ?',
      [codeHash]
    );
    if (duplicates.length > 0) {
      cleanupFile();
      return res.status(409).json({
        success: false,
        message: 'Duplicate ticket detected! A ticket with this QR/barcode identifier has already been registered on SafeTicket.'
      });
    }

    const ticketUid = `ST-TKT-${uuidv4().slice(0, 8).toUpperCase()}`;
    const maskedCode = maskTicketCode(ticket_code);
    const encryptedCode = encryptTicketCode(ticket_code.trim());

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [insertResult] = await conn.execute(
        `INSERT INTO Ticket_Listing (
          ticket_uid, seller_id, provider_id, event_name, event_category,
          event_organizer, event_location, event_date, seat_details,
          original_price, resale_price, discount_percent,
          proof_file_path, proof_original_name, proof_mime_type,
          ticket_code_masked, ticket_code_secure, ticket_code_hash,
          ticket_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 20.00, ?, ?, ?, ?, ?, ?, 'Pending Verification')`,
        [
          ticketUid,
          req.user.user_id,
          provider_id,
          event_name.trim(),
          event_category,
          event_organizer.trim(),
          event_location.trim(),
          parsedDate,
          seat_details ? seat_details.trim() : null,
          pricing.originalPrice,
          pricing.resalePrice,
          uploadedFile.filename,
          uploadedFile.originalname,
          uploadedFile.mimetype,
          maskedCode,
          encryptedCode,
          codeHash
        ]
      );

      const ticketId = insertResult.insertId;

      // Create initial pending verification record
      await conn.execute(
        `INSERT INTO Ticket_Verification (
          ticket_id, verification_status, verification_method,
          duplicate_checked, resale_eligible_checked, transfer_eligible_checked
        ) VALUES (?, 'Pending', 'pending', 1, 1, 1)`,
        [ticketId]
      );

      await createNotification(
        {
          userId: req.user.user_id,
          title: 'Ticket Submitted for Verification',
          message: `Your ticket for "${event_name.trim()}" (${ticketUid}) was submitted with auto-calculated 80% resale price ₹${pricing.resalePrice.toFixed(2)}. It will appear in the marketplace after Admin verification.`,
          type: 'ticket_submitted',
          relatedEntityId: ticketId
        },
        conn
      );

      await conn.commit();

      res.status(201).json({
        success: true,
        message: 'Ticket submitted successfully and queued for admin verification.',
        ticket: {
          ticket_id: ticketId,
          ticket_uid: ticketUid,
          event_name: event_name.trim(),
          event_category,
          original_price: pricing.originalPrice,
          resale_price: pricing.resalePrice,
          discount_percent: 20,
          ticket_status: 'Pending Verification'
        }
      });
    } catch (dbErr) {
      await conn.rollback();
      cleanupFile();
      throw dbErr;
    } finally {
      conn.release();
    }
  } catch (err) {
    cleanupFile();
    next(err);
  }
};

/**
 * SELLER: View own submitted/listed/sold tickets + verification status & order progress
 */
exports.getSellerTickets = async (req, res, next) => {
  try {
    await releaseExpiredReservations();

    const [rows] = await pool.execute(
      `SELECT
        t.ticket_id,
        t.ticket_uid,
        t.event_name,
        t.event_category,
        t.event_organizer,
        t.event_location,
        t.event_date,
        t.seat_details,
        t.original_price,
        t.resale_price,
        t.discount_percent,
        t.ticket_code_masked,
        t.ticket_status,
        t.created_at,
        p.provider_name,
        v.verification_status,
        v.verification_method,
        v.rejection_reason,
        v.verified_at,
        o.order_id,
        o.order_number,
        o.order_status,
        ep.payment_status
      FROM Ticket_Listing t
      INNER JOIN Supported_Providers p ON t.provider_id = p.provider_id
      LEFT JOIN Ticket_Verification v ON t.ticket_id = v.ticket_id
      LEFT JOIN Orders o ON t.ticket_id = o.ticket_id AND o.order_status != 'Refunded'
      LEFT JOIN Escrow_Payment ep ON o.order_id = ep.order_id
      WHERE t.seller_id = ?
      ORDER BY t.created_at DESC`,
      [req.user.user_id]
    );

    res.json({ success: true, tickets: rows });
  } catch (err) {
    next(err);
  }
};

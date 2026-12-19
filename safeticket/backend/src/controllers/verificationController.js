const fs = require('fs');
const path = require('path');
const { pool } = require('../config/db');
const { PRIVATE_UPLOAD_DIR } = require('../middleware/uploadMiddleware');
const { decryptTicketCode } = require('../utils/hashUtil');
const { checkTicketWithProvider } = require('../utils/providerAdapter');
const { createNotification } = require('../utils/notificationHelper');

/**
 * ADMIN: List all tickets for verification queue (filterable by status)
 */
exports.getVerificationQueue = async (req, res, next) => {
  try {
    const { status } = req.query;
    const whereClause = status && ['Pending', 'Approved', 'Rejected'].includes(status)
      ? 'WHERE v.verification_status = ?'
      : '';
    const params = whereClause ? [status] : [];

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
        t.proof_original_name,
        t.proof_mime_type,
        t.ticket_status,
        t.created_at,
        u.user_id AS seller_id,
        u.full_name AS seller_name,
        u.email AS seller_email,
        p.provider_id,
        p.provider_name,
        p.permits_resale,
        p.permits_transfer,
        p.api_integration_available,
        p.supports_invalidation,
        v.verification_id,
        v.verification_status,
        v.verification_method,
        v.authenticity_checked,
        v.unused_checked,
        v.duplicate_checked,
        v.event_info_checked,
        v.resale_eligible_checked,
        v.transfer_eligible_checked,
        v.provider_api_response,
        v.rejection_reason,
        v.admin_notes,
        v.verified_at
      FROM Ticket_Listing t
      INNER JOIN Ticket_Verification v ON t.ticket_id = v.ticket_id
      INNER JOIN Users u ON t.seller_id = u.user_id
      INNER JOIN Supported_Providers p ON t.provider_id = p.provider_id
      ${whereClause}
      ORDER BY FIELD(v.verification_status, 'Pending', 'Rejected', 'Approved'), t.created_at DESC`,
      params
    );

    res.json({ success: true, queue: rows });
  } catch (err) {
    next(err);
  }
};

/**
 * ADMIN ONLY: Stream private ticket proof document securely.
 */
exports.getPrivateTicketProof = async (req, res, next) => {
  try {
    const { ticketId } = req.params;
    const [rows] = await pool.execute(
      'SELECT proof_file_path, proof_original_name, proof_mime_type FROM Ticket_Listing WHERE ticket_id = ?',
      [ticketId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ticket proof not found.' });
    }

    const safeFileName = path.basename(rows[0].proof_file_path);
    const fullPath = path.join(PRIVATE_UPLOAD_DIR, safeFileName);

    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: 'Proof file is missing from private storage.' });
    }

    res.setHeader('Content-Type', rows[0].proof_mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${rows[0].proof_original_name}"`);
    res.sendFile(fullPath);
  } catch (err) {
    next(err);
  }
};

/**
 * ADMIN: Run authorized provider API check (if available) + duplicate hash check.
 * Does NOT falsely claim automated verification when provider API is unavailable.
 */
exports.runProviderAndDuplicateCheck = async (req, res, next) => {
  try {
    const { ticketId } = req.params;
    const [rows] = await pool.execute(
      `SELECT t.*, p.provider_name, p.permits_resale, p.permits_transfer, p.api_integration_available
       FROM Ticket_Listing t
       INNER JOIN Supported_Providers p ON t.provider_id = p.provider_id
       WHERE t.ticket_id = ?`,
      [ticketId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Ticket not found.' });
    }

    const ticket = rows[0];
    const decryptedCode = decryptTicketCode(ticket.ticket_code_secure);

    // Check duplicate hash or matching event + seat + date
    const [hashMatches] = await pool.execute(
      'SELECT ticket_id, ticket_uid FROM Ticket_Listing WHERE ticket_code_hash = ? AND ticket_id != ?',
      [ticket.ticket_code_hash, ticket.ticket_id]
    );
    const [seatMatches] = ticket.seat_details
      ? await pool.execute(
          `SELECT ticket_id, ticket_uid FROM Ticket_Listing
           WHERE event_name = ? AND event_date = ? AND seat_details = ? AND ticket_id != ? AND ticket_status != 'Rejected'`,
          [ticket.event_name, ticket.event_date, ticket.seat_details, ticket.ticket_id]
        )
      : [[]];

    const providerCheck = await checkTicketWithProvider(ticket, decryptedCode);

    await pool.execute(
      `UPDATE Ticket_Verification
       SET provider_api_response = ?
       WHERE ticket_id = ?`,
      [providerCheck.message, ticketId]
    );

    res.json({
      success: true,
      ticket_id: ticket.ticket_id,
      duplicateCheck: {
        hasHashDuplicate: hashMatches.length > 0,
        hasSeatDuplicate: seatMatches.length > 0,
        duplicateMatches: [...hashMatches, ...seatMatches]
      },
      providerCheck
    });
  } catch (err) {
    next(err);
  }
};

/**
 * ADMIN: Approve or Reject submitted ticket after completing the 6 verification checks.
 */
exports.submitVerificationDecision = async (req, res, next) => {
  try {
    const { ticketId } = req.params;
    const {
      decision, // 'Approved' | 'Rejected'
      authenticity_checked,
      unused_checked,
      duplicate_checked,
      event_info_checked,
      resale_eligible_checked,
      transfer_eligible_checked,
      rejection_reason,
      admin_notes
    } = req.body;

    if (!['Approved', 'Rejected'].includes(decision)) {
      return res.status(400).json({ success: false, message: 'Decision must be either Approved or Rejected.' });
    }

    if (decision === 'Approved') {
      const allChecked =
        Boolean(authenticity_checked) &&
        Boolean(unused_checked) &&
        Boolean(duplicate_checked) &&
        Boolean(event_info_checked) &&
        Boolean(resale_eligible_checked) &&
        Boolean(transfer_eligible_checked);

      if (!allChecked) {
        return res.status(400).json({
          success: false,
          message: 'All 6 mandatory verification checks must be confirmed before approving a ticket.'
        });
      }
    }

    if (decision === 'Rejected' && (!rejection_reason || !rejection_reason.trim())) {
      return res.status(400).json({
        success: false,
        message: 'A clear rejection reason is required when rejecting a ticket.'
      });
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT t.*, p.provider_name, p.api_integration_available, p.permits_resale, p.permits_transfer
         FROM Ticket_Listing t
         INNER JOIN Supported_Providers p ON t.provider_id = p.provider_id
         WHERE t.ticket_id = ?
         FOR UPDATE`,
        [ticketId]
      );

      if (rows.length === 0) {
        await conn.rollback();
        return res.status(404).json({ success: false, message: 'Ticket not found.' });
      }

      const ticket = rows[0];
      if (!['Submitted', 'Pending Verification'].includes(ticket.ticket_status)) {
        await conn.rollback();
        return res.status(400).json({
          success: false,
          message: `Ticket cannot be verified because its current status is "${ticket.ticket_status}".`
        });
      }

      // Truthfully record verification method: provider_api ONLY if provider integration is available
      // and provider check passed; otherwise manual_admin.
      let verificationMethod = 'manual_admin';
      let providerApiNote = 'Manually verified by SafeTicket Admin (provider API unavailable).';

      if (ticket.api_integration_available) {
        const decryptedCode = decryptTicketCode(ticket.ticket_code_secure);
        const providerCheck = await checkTicketWithProvider(ticket, decryptedCode);
        providerApiNote = providerCheck.message;

        if (decision === 'Approved' && (!providerCheck.isAuthentic || !providerCheck.isUnused)) {
          await conn.rollback();
          return res.status(400).json({
            success: false,
            message: `Cannot approve ticket: ${providerCheck.message}`
          });
        }
        verificationMethod = 'provider_api';
      }

      const newTicketStatus = decision === 'Approved' ? 'Listed' : 'Rejected';

      await conn.execute(
        `UPDATE Ticket_Verification
         SET verified_by = ?,
             verification_status = ?,
             verification_method = ?,
             authenticity_checked = ?,
             unused_checked = ?,
             duplicate_checked = ?,
             event_info_checked = ?,
             resale_eligible_checked = ?,
             transfer_eligible_checked = ?,
             provider_api_response = ?,
             rejection_reason = ?,
             admin_notes = ?,
             verified_at = NOW()
         WHERE ticket_id = ?`,
        [
          req.user.user_id,
          decision,
          verificationMethod,
          authenticity_checked ? 1 : 0,
          unused_checked ? 1 : 0,
          duplicate_checked ? 1 : 0,
          event_info_checked ? 1 : 0,
          resale_eligible_checked ? 1 : 0,
          transfer_eligible_checked ? 1 : 0,
          providerApiNote,
          decision === 'Rejected' ? rejection_reason.trim() : null,
          admin_notes ? admin_notes.trim() : null,
          ticketId
        ]
      );

      await conn.execute(
        'UPDATE Ticket_Listing SET ticket_status = ? WHERE ticket_id = ?',
        [newTicketStatus, ticketId]
      );

      if (decision === 'Approved') {
        await createNotification(
          {
            userId: ticket.seller_id,
            title: 'Ticket Approved & Listed',
            message: `Your ticket "${ticket.event_name}" (${ticket.ticket_uid}) passed verification (${verificationMethod === 'provider_api' ? 'Provider API Verified' : 'Manually Verified by Admin'}) and is now listed at ₹${Number(ticket.resale_price).toFixed(2)}.`,
            type: 'ticket_approved',
            relatedEntityId: ticket.ticket_id
          },
          conn
        );
      } else {
        await createNotification(
          {
            userId: ticket.seller_id,
            title: 'Ticket Rejected',
            message: `Your ticket "${ticket.event_name}" (${ticket.ticket_uid}) was rejected. Reason: ${rejection_reason.trim()}`,
            type: 'ticket_rejected',
            relatedEntityId: ticket.ticket_id
          },
          conn
        );
      }

      await conn.commit();

      res.json({
        success: true,
        message: decision === 'Approved'
          ? `Ticket approved and published to marketplace (${verificationMethod}).`
          : 'Ticket rejected and seller notified.',
        ticket_status: newTicketStatus,
        verification_method: verificationMethod
      });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (err) {
    next(err);
  }
};

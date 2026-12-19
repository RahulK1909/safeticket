-- ============================================================================
-- SAFETICKET - REALISTIC SAMPLE SEED DATA
-- Default password for all demo accounts below: Password@123
-- (You can also run `npm run seed` in /backend to re-seed with fresh bcrypt hashes)
-- ============================================================================

USE safeticket_db;

-- 1. Seed Users (Admin, Sellers, Buyers)
INSERT INTO Users (full_name, email, password_hash, phone, role, is_active) VALUES
('SafeTicket Admin', 'admin@safeticket.in', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '9876543210', 'admin', 1),
('Aarav Deshmukh', 'seller@safeticket.in', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '9845011223', 'seller', 1),
('Meera Kulkarni', 'meera.seller@safeticket.in', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '9845099887', 'seller', 1),
('Rahul K', 'buyer@safeticket.in', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '9900112233', 'buyer', 1),
('Priya Sharma', 'priya.buyer@safeticket.in', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '9900445566', 'buyer', 1);

-- 2. Seed Supported Providers
-- Notice: Some providers permit resale/transfer & API integration; others do NOT
-- so you can test provider eligibility rejections and manual vs API verification!
INSERT INTO Supported_Providers
(provider_name, website_url, permits_resale, permits_transfer, supports_invalidation, api_integration_available, api_endpoint, transfer_mechanism, is_active) VALUES
('BookMyShow Transfer', 'https://in.bookmyshow.com', 1, 1, 1, 1, 'https://sandbox.provider-api.example/bms/verify', 'Official BMS Digital Ticket Transfer (Re-issues QR)', 1),
('Paytm Insider Pass', 'https://insider.in', 1, 1, 1, 0, NULL, 'Official Insider Ownership Transfer via Registered Email', 1),
('PVR INOX Digital', 'https://www.pvrcinemas.com', 1, 1, 0, 0, NULL, 'Booking ID & Seat Re-assignment Confirmation', 1),
('District by Zomato Live', 'https://www.district.in', 1, 1, 1, 1, 'https://sandbox.provider-api.example/district/verify', 'District Official Pass Transfer & Barcode Rotation', 1),
('NonTransferable LocalPass', 'https://localpass.example', 0, 0, 0, 0, NULL, 'Non-transferable', 1);

-- 3. Seed Sample Ticket Listings (All strictly follow 80% pricing!)
-- Tickets 1-4: Approved & Listed (visible in Buyer Marketplace)
-- Ticket 5: Pending Verification (ready for Admin to verify in demo!)
-- Ticket 6: Rejected (shows rejection reason in Seller Dashboard)
INSERT INTO Ticket_Listing
(ticket_uid, seller_id, provider_id, event_name, event_category, event_organizer, event_location, event_date, seat_details, original_price, resale_price, discount_percent, proof_file_path, proof_original_name, proof_mime_type, ticket_code_masked, ticket_code_secure, ticket_code_hash, ticket_status)
VALUES
(
  'ST-TKT-1001', 2, 1,
  'Arijit Singh Live in Concert - India Tour',
  'Concerts', 'LiveNation India', 'Bengaluru - NICE Grounds',
  DATE_ADD(NOW(), INTERVAL 18 DAY), 'Gold Zone - Row G, Seat 14',
  5000.00, 4000.00, 20.00,
  'sample_proof_concert1.pdf', 'arijit_concert_proof.pdf', 'application/pdf',
  'BMS-****-9941', 'ENC:BMS-ARIJIT-2027-9941', 'cbb239e0d0b97fb0b8b01040fb1bb1781099b0087c09a56983d89e6757116aef',
  'Listed'
),
(
  'ST-TKT-1002', 2, 3,
  'Interstellar IMAX Re-Release (70mm)',
  'Movies', 'PVR INOX Cinemas', 'Bengaluru - Orion Mall IMAX',
  DATE_ADD(NOW(), INTERVAL 7 DAY), 'IMAX Recliner - Row J, Seat 08',
  1000.00, 800.00, 20.00,
  'sample_proof_movie1.pdf', 'interstellar_imax_proof.pdf', 'application/pdf',
  'PVR-****-4410', 'ENC:PVR-IMAX-2027-4410', '3e6f33b6e5e64733d82ffc9738fbb1903c156c28d9db2046f9b0f3fe004e961d',
  'Listed'
),
(
  'ST-TKT-1003', 3, 4,
  'Sunburn Arena ft. Alan Walker',
  'Concerts', 'Percept Live', 'Mumbai - Mahalaxmi Racecourse',
  DATE_ADD(NOW(), INTERVAL 25 DAY), 'VIP Fanpit - Pass #209',
  3500.00, 2800.00, 20.00,
  'sample_proof_concert2.pdf', 'sunburn_vip_proof.pdf', 'application/pdf',
  'DST-****-7732', 'ENC:DST-SUNBURN-2027-7732', '64794f2600f2e9a1eb7f3cda15567f2ed128775f4d6530d421808705be1e91e5',
  'Listed'
),
(
  'ST-TKT-1004', 3, 2,
  'Pushpa 3: The Rampage (Dolby Atmos)',
  'Movies', 'Cinepolis India', 'Hubballi - Urban Oasis Mall',
  DATE_ADD(NOW(), INTERVAL 5 DAY), 'Executive - Row F, Seat 11',
  500.00, 400.00, 20.00,
  'sample_proof_movie2.pdf', 'cinepolis_ticket_proof.pdf', 'application/pdf',
  'INS-****-5520', 'ENC:INS-MOVIE-2027-5520', '2a858e1a3fdff98a82675b44e3ea27727b48027dde60acb28c23adc99c05c2ba',
  'Listed'
),
(
  'ST-TKT-1005', 2, 2,
  'Coldplay Tribute Symphonic Night',
  'Concerts', 'Insider Live Events', 'Pune - Yashwantrao Auditorium',
  DATE_ADD(NOW(), INTERVAL 14 DAY), 'Balcony A - Seat 22',
  2000.00, 1600.00, 20.00,
  'sample_proof_pending.pdf', 'symphonic_pending_proof.pdf', 'application/pdf',
  'INS-****-8821', 'ENC:INS-SYMPH-2027-8821', '86e2f8993484733261039617771a4dbb9e7b140e3cc3b8f183de94dab874a1a6',
  'Pending Verification'
),
(
  'ST-TKT-1006', 3, 1,
  'Midnight Indie Rock Fest',
  'Concerts', 'SoundWave Productions', 'Hyderabad - Hitex Exhibition',
  DATE_ADD(NOW(), INTERVAL 12 DAY), 'General Standing - Entry B',
  1500.00, 1200.00, 20.00,
  'sample_proof_rejected.pdf', 'blurry_screenshot.png', 'image/png',
  'BMS-****-1102', 'ENC:BMS-ROCK-2027-1102', '32316fe8f89f5c94b62e45fec9880e4a4e50a6075d294277361ceac81cb9436d',
  'Rejected'
);

-- 4. Seed Verification Records
INSERT INTO Ticket_Verification
(ticket_id, verified_by, verification_status, verification_method, authenticity_checked, unused_checked, duplicate_checked, event_info_checked, resale_eligible_checked, transfer_eligible_checked, provider_api_response, rejection_reason, admin_notes, verified_at)
VALUES
(1, 1, 'Approved', 'provider_api', 1, 1, 1, 1, 1, 1, 'Provider sandbox check passed: valid, unused, transferable', NULL, 'Verified via authorized provider API.', NOW()),
(2, 1, 'Approved', 'manual_admin', 1, 1, 1, 1, 1, 1, 'Provider API unavailable - manually verified by admin', NULL, 'Receipt and booking confirmation inspected manually.', NOW()),
(3, 1, 'Approved', 'provider_api', 1, 1, 1, 1, 1, 1, 'Provider sandbox check passed: valid, unused, transferable', NULL, 'Verified via District API adapter.', NOW()),
(4, 1, 'Approved', 'manual_admin', 1, 1, 1, 1, 1, 1, 'Provider API unavailable - manually verified by admin', NULL, 'Manual proof verification complete.', NOW()),
(5, NULL, 'Pending', 'pending', 0, 0, 1, 0, 1, 1, NULL, NULL, 'Awaiting admin verification review.', NULL),
(6, 1, 'Rejected', 'manual_admin', 0, 0, 1, 1, 1, 1, NULL, 'Uploaded ticket proof is cropped and booking reference cannot be confirmed.', 'Asked seller to re-submit official PDF confirmation.', NOW());

-- 5. Seed Notifications
INSERT INTO Notifications (user_id, title, message, notification_type, related_entity_id, is_read) VALUES
(2, 'Ticket Approved & Listed', 'Your ticket for "Arijit Singh Live in Concert - India Tour" has been verified and listed at ₹4,000.00 (80% of original price).', 'ticket_approved', 1, 0),
(2, 'Ticket Submitted for Verification', 'Your ticket for "Coldplay Tribute Symphonic Night" is pending admin verification.', 'ticket_submitted', 5, 0),
(3, 'Ticket Rejected', 'Your listing "Midnight Indie Rock Fest" was rejected: Uploaded ticket proof is cropped and booking reference cannot be confirmed.', 'ticket_rejected', 6, 0),
(4, 'Welcome to SafeTicket!', 'Browse verified movie and concert tickets at a guaranteed 20% discount with escrow protection.', 'registration', NULL, 0);

-- 6. Seed Sample Complaint
INSERT INTO Complaints (user_id, order_id, ticket_id, subject, description, complaint_status) VALUES
(3, NULL, 6, 'Clarification on Proof Format for Rejection', 'I uploaded a PNG screenshot of my booking. Could you confirm if downloading the official PDF receipt from the app is required?', 'Open');

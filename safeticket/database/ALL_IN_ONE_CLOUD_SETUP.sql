-- ============================================================================
-- SAFETICKET - SECURE TICKET RESALE PLATFORM
-- Complete MySQL 8.0+ Database Schema
-- KLE Technological University | CSE Engineering Project
-- ============================================================================

DROP DATABASE IF EXISTS safeticket_db;
CREATE DATABASE safeticket_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE safeticket_db;

-- ----------------------------------------------------------------------------
-- 1. Users
-- ----------------------------------------------------------------------------
CREATE TABLE Users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(180) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    phone VARCHAR(20) NULL,
    role ENUM('buyer', 'seller', 'admin') NOT NULL DEFAULT 'buyer',
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    reset_token_hash VARCHAR(64) NULL,
    reset_token_expires DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_users_role (role),
    INDEX idx_users_active (is_active)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 2. Supported_Providers
-- ----------------------------------------------------------------------------
CREATE TABLE Supported_Providers (
    provider_id INT AUTO_INCREMENT PRIMARY KEY,
    provider_name VARCHAR(120) NOT NULL UNIQUE,
    website_url VARCHAR(255) NULL,
    permits_resale TINYINT(1) NOT NULL DEFAULT 0,
    permits_transfer TINYINT(1) NOT NULL DEFAULT 0,
    supports_invalidation TINYINT(1) NOT NULL DEFAULT 0,
    api_integration_available TINYINT(1) NOT NULL DEFAULT 0,
    api_endpoint VARCHAR(255) NULL,
    transfer_mechanism VARCHAR(150) NOT NULL DEFAULT 'Official Provider Account Transfer',
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 3. Ticket_Listing
-- Note: original_price > 0 and resale_price is strictly 80% of original_price.
-- ticket_code_hash enforces duplicate ticket detection across the platform.
-- proof_file_path and ticket_code_encrypted are strictly private (never public).
-- ----------------------------------------------------------------------------
CREATE TABLE Ticket_Listing (
    ticket_id INT AUTO_INCREMENT PRIMARY KEY,
    ticket_uid VARCHAR(36) NOT NULL UNIQUE,
    seller_id INT NOT NULL,
    provider_id INT NOT NULL,
    event_name VARCHAR(200) NOT NULL,
    event_category ENUM('Movies', 'Concerts') NOT NULL,
    event_organizer VARCHAR(160) NOT NULL,
    event_location VARCHAR(200) NOT NULL,
    event_date DATETIME NOT NULL,
    seat_details VARCHAR(120) NULL,
    original_price DECIMAL(10, 2) NOT NULL,
    resale_price DECIMAL(10, 2) NOT NULL,
    discount_percent DECIMAL(5, 2) NOT NULL DEFAULT 20.00,
    proof_file_path VARCHAR(255) NOT NULL,
    proof_original_name VARCHAR(255) NOT NULL,
    proof_mime_type VARCHAR(80) NOT NULL,
    ticket_code_masked VARCHAR(64) NOT NULL,
    ticket_code_secure TEXT NOT NULL,
    ticket_code_hash CHAR(64) NOT NULL UNIQUE,
    ticket_status ENUM(
        'Submitted',
        'Pending Verification',
        'Approved',
        'Rejected',
        'Listed',
        'Reserved',
        'Sold',
        'Completed'
    ) NOT NULL DEFAULT 'Pending Verification',
    reserved_by INT NULL,
    reserved_until DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_ticket_seller FOREIGN KEY (seller_id) REFERENCES Users(user_id) ON DELETE RESTRICT,
    CONSTRAINT fk_ticket_provider FOREIGN KEY (provider_id) REFERENCES Supported_Providers(provider_id) ON DELETE RESTRICT,
    CONSTRAINT fk_ticket_reserved_by FOREIGN KEY (reserved_by) REFERENCES Users(user_id) ON DELETE SET NULL,
    CONSTRAINT chk_original_price_positive CHECK (original_price > 0),
    CONSTRAINT chk_resale_exact_80 CHECK (resale_price = ROUND(original_price * 0.80, 2)),
    CONSTRAINT chk_resale_less_than_original CHECK (resale_price < original_price),
    INDEX idx_ticket_status (ticket_status),
    INDEX idx_ticket_category (event_category),
    INDEX idx_ticket_date (event_date),
    INDEX idx_ticket_location (event_location),
    INDEX idx_ticket_resale_price (resale_price)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 4. Ticket_Verification
-- Tracks 6 mandatory checks and distinguishes provider API vs manual admin review.
-- ----------------------------------------------------------------------------
CREATE TABLE Ticket_Verification (
    verification_id INT AUTO_INCREMENT PRIMARY KEY,
    ticket_id INT NOT NULL UNIQUE,
    verified_by INT NULL,
    verification_status ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
    verification_method ENUM('pending', 'provider_api', 'manual_admin') NOT NULL DEFAULT 'pending',
    authenticity_checked TINYINT(1) NOT NULL DEFAULT 0,
    unused_checked TINYINT(1) NOT NULL DEFAULT 0,
    duplicate_checked TINYINT(1) NOT NULL DEFAULT 0,
    event_info_checked TINYINT(1) NOT NULL DEFAULT 0,
    resale_eligible_checked TINYINT(1) NOT NULL DEFAULT 0,
    transfer_eligible_checked TINYINT(1) NOT NULL DEFAULT 0,
    provider_api_response TEXT NULL,
    rejection_reason VARCHAR(500) NULL,
    admin_notes TEXT NULL,
    verified_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_verif_ticket FOREIGN KEY (ticket_id) REFERENCES Ticket_Listing(ticket_id) ON DELETE CASCADE,
    CONSTRAINT fk_verif_admin FOREIGN KEY (verified_by) REFERENCES Users(user_id) ON DELETE SET NULL,
    INDEX idx_verif_status (verification_status)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 5. Orders
-- Uses active_lock_key (ticket_id when active, NULL when Refunded) to enforce
-- database-level prevention of double purchases alongside InnoDB row locking.
-- ----------------------------------------------------------------------------
CREATE TABLE Orders (
    order_id INT AUTO_INCREMENT PRIMARY KEY,
    order_number VARCHAR(40) NOT NULL UNIQUE,
    ticket_id INT NOT NULL,
    buyer_id INT NOT NULL,
    seller_id INT NOT NULL,
    original_price DECIMAL(10, 2) NOT NULL,
    resale_price DECIMAL(10, 2) NOT NULL,
    order_status ENUM(
        'Ticket Listed',
        'Ticket Reserved',
        'Payment Pending',
        'Payment Held',
        'Transfer Pending',
        'Transfer Confirmed',
        'Completed',
        'Refunded'
    ) NOT NULL DEFAULT 'Ticket Reserved',
    active_ticket_lock INT NULL UNIQUE,
    reservation_expires_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_orders_ticket FOREIGN KEY (ticket_id) REFERENCES Ticket_Listing(ticket_id) ON DELETE RESTRICT,
    CONSTRAINT fk_orders_buyer FOREIGN KEY (buyer_id) REFERENCES Users(user_id) ON DELETE RESTRICT,
    CONSTRAINT fk_orders_seller FOREIGN KEY (seller_id) REFERENCES Users(user_id) ON DELETE RESTRICT,
    INDEX idx_orders_buyer (buyer_id),
    INDEX idx_orders_seller (seller_id),
    INDEX idx_orders_status (order_status)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 6. Escrow_Payment
-- Simulated escrow record structured for future Razorpay/Stripe integration.
-- ----------------------------------------------------------------------------
CREATE TABLE Escrow_Payment (
    payment_id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL UNIQUE,
    transaction_reference VARCHAR(80) NOT NULL UNIQUE,
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    payment_method VARCHAR(50) NOT NULL DEFAULT 'Simulated UPI/Card',
    is_simulated TINYINT(1) NOT NULL DEFAULT 1,
    payment_status ENUM('Pending', 'Held', 'Released', 'Refunded') NOT NULL DEFAULT 'Pending',
    held_at DATETIME NULL,
    released_at DATETIME NULL,
    refunded_at DATETIME NULL,
    refund_reason VARCHAR(500) NULL,
    gateway_notes VARCHAR(255) NOT NULL DEFAULT 'Simulated academic escrow ledger (not live funds)',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_escrow_order FOREIGN KEY (order_id) REFERENCES Orders(order_id) ON DELETE CASCADE,
    INDEX idx_escrow_status (payment_status)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 7. Ticket_Transfer
-- Tracks official provider transfer and truthful seller-copy invalidation status.
-- ----------------------------------------------------------------------------
CREATE TABLE Ticket_Transfer (
    transfer_id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL UNIQUE,
    ticket_id INT NOT NULL,
    provider_id INT NOT NULL,
    transfer_method VARCHAR(150) NOT NULL,
    provider_transfer_reference VARCHAR(120) NULL,
    transfer_status ENUM('Pending', 'Confirmed', 'Failed') NOT NULL DEFAULT 'Pending',
    seller_copy_invalidated TINYINT(1) NOT NULL DEFAULT 0,
    invalidation_note VARCHAR(300) NOT NULL DEFAULT 'Pending provider confirmation',
    transferred_ticket_payload TEXT NULL,
    initiated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    confirmed_at DATETIME NULL,
    failure_reason VARCHAR(500) NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_transfer_order FOREIGN KEY (order_id) REFERENCES Orders(order_id) ON DELETE CASCADE,
    CONSTRAINT fk_transfer_ticket FOREIGN KEY (ticket_id) REFERENCES Ticket_Listing(ticket_id) ON DELETE RESTRICT,
    CONSTRAINT fk_transfer_provider FOREIGN KEY (provider_id) REFERENCES Supported_Providers(provider_id) ON DELETE RESTRICT,
    INDEX idx_transfer_status (transfer_status)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 8. Notifications
-- ----------------------------------------------------------------------------
CREATE TABLE Notifications (
    notification_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    notification_type ENUM(
        'registration',
        'ticket_submitted',
        'ticket_approved',
        'ticket_rejected',
        'purchase_success',
        'payment_confirmed',
        'transfer_confirmed',
        'order_completed',
        'refund_processed',
        'complaint_update',
        'system'
    ) NOT NULL DEFAULT 'system',
    related_entity_id INT NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    INDEX idx_notif_user_read (user_id, is_read)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 9. Complaints
-- ----------------------------------------------------------------------------
CREATE TABLE Complaints (
    complaint_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    order_id INT NULL,
    ticket_id INT NULL,
    subject VARCHAR(180) NOT NULL,
    description TEXT NOT NULL,
    complaint_status ENUM('Open', 'Under Review', 'Resolved', 'Closed') NOT NULL DEFAULT 'Open',
    admin_response TEXT NULL,
    handled_by INT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_complaint_user FOREIGN KEY (user_id) REFERENCES Users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_complaint_order FOREIGN KEY (order_id) REFERENCES Orders(order_id) ON DELETE SET NULL,
    CONSTRAINT fk_complaint_ticket FOREIGN KEY (ticket_id) REFERENCES Ticket_Listing(ticket_id) ON DELETE SET NULL,
    CONSTRAINT fk_complaint_admin FOREIGN KEY (handled_by) REFERENCES Users(user_id) ON DELETE SET NULL,
    INDEX idx_complaint_status (complaint_status)
) ENGINE=InnoDB;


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

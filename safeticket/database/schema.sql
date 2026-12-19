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

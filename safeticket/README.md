# SafeTicket — Secure Ticket Resale Platform

A full-stack CSE Software Engineering & Web Technology (SE-WT) project built with **React.js, Node.js, Express.js, and MySQL**.

## Core Features
1. **Role-Based Authentication & Authorization**: Buyer, Seller, and Admin roles with JWT, `bcryptjs` hashing, password validation (8–20 chars), forgot/reset password flow, and protected routes.
2. **Strict Ticket Submission & Verification**: Only `Movies` and `Concerts` from eligible providers permitting resale & transfer are accepted. Sellers cannot self-publish; Admin performs a 6-point verification check with private proof inspection and honest Provider API vs. Manual Admin labeling.
3. **Mandatory 80% Resale Pricing**: Automatically calculated as `Original Price × 0.80` (20% OFF), enforced on frontend, backend (`utils/pricing.js`), and MySQL `CHECK` constraints. Custom price tampering is rejected with HTTP 400.
4. **Concurrency-Safe Purchase & Simulated Escrow**: InnoDB transactions with `SELECT ... FOR UPDATE` row locks + `UNIQUE(active_ticket_lock)` prevent double purchases. Simulated escrow holds funds until official transfer confirmation, or triggers full buyer refund on failure.
5. **Ticket Security**: Private server storage (`backend/storage/private_tickets/`) never served statically, magic-byte file validation, AES-256-GCM encryption for stored ticket identifiers, SHA-256 hashing for duplicate detection, and buyer-ownership-gated pass access.
6. **Live Order Tracking, Notifications & Disputes**: Visual multi-stage progress tracker, real-time notification bell, and admin complaint resolution.

## Quick Local Setup

### 1. Prerequisites
- Node.js v18+ & npm
- MySQL 8.0+ & MySQL Workbench

### 2. Database Setup
Option A (MySQL Workbench):
1. Open `database/schema.sql` and execute it.
2. Open `database/seed.sql` and execute it.

Option B (Automated Node Seeder — recommended so bcrypt hashes are freshly generated):
```bash
cd backend
cp .env.example .env   # Edit DB_PASSWORD & JWT_SECRET
npm install
npm run seed
```

### 3. Run Backend API
```bash
cd backend
npm run dev
# Runs on http://localhost:5000
```

### 4. Run React Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
# Runs on http://localhost:5173
```

## Demo Accounts (Password: `Password@123`)
- **Admin**: `admin@safeticket.in`
- **Seller**: `seller@safeticket.in`
- **Buyer**: `buyer@safeticket.in`

## Automated Tests
```bash
cd backend
npm test
```

## Production Deployment Checklist
- Configure HTTPS (Nginx / Render / Vercel / Cloudflare).
- Set strong random `JWT_SECRET` and `TICKET_CODE_ENCRYPTION_KEY` in production environment variables.
- Set `NODE_ENV=production` and restrict `FRONTEND_URL` to your production domain.
- Schedule daily MySQL backups:
  `mysqldump -u root -p safeticket_db > safeticket_backup_$(date +%F).sql`

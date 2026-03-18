# FX Trading App — Backend

A production-ready NestJS backend for multi-currency FX trading.

## Tech Stack
- NestJS + TypeScript
- PostgreSQL + TypeORM
- Redis (cache for FX rates)
- JWT Authentication
- Nodemailer (Gmail SMTP)
- ExchangeRate-API (live FX rates)
- Swagger UI (API docs)

## Setup

### 1. Clone and install
npm install

### 2. Configure .env
Copy the .env.example and fill in values

### 3. Create Postgres database
psql -U postgres -c "CREATE DATABASE fx_trading_db;"

### 4. Install and start Redis
sudo apt install redis-server && sudo systemctl start redis

### 5. Start app
npm run start:dev

### 6. Open Swagger
http://localhost:3000/api/docs

## API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | /api/v1/auth/register | No | Register + OTP email |
| POST | /api/v1/auth/verify | No | Verify OTP, get JWT |
| POST | /api/v1/auth/login | No | Login, get JWT |
| POST | /api/v1/auth/resend-otp | No | Resend OTP |
| GET | /api/v1/wallet | JWT | Get all currency balances |
| POST | /api/v1/wallet/fund | JWT | Fund wallet |
| POST | /api/v1/wallet/convert | JWT | Convert currencies |
| POST | /api/v1/wallet/trade | JWT | Trade NGN ↔ FX |
| GET | /api/v1/fx/rates | JWT | Get live FX rates |
| GET | /api/v1/fx/currencies | JWT | Supported currencies |
| GET | /api/v1/transactions | JWT | Transaction history |
| GET | /api/v1/admin/dashboard | Admin JWT | Platform stats |
| GET | /api/v1/admin/users | Admin JWT | All users |
| PATCH | /api/v1/admin/users/:id/suspend | Admin JWT | Suspend user |
| PATCH | /api/v1/admin/users/:id/activate | Admin JWT | Activate user |
| PATCH | /api/v1/admin/users/:id/promote | Admin JWT | Promote to admin |
| GET | /api/v1/admin/transactions | Admin JWT | All transactions |
| GET | /api/v1/admin/wallets/overview | Admin JWT | Wallet totals |

## Architecture Decisions

### Multi-Currency Wallet
One Wallet per user, with one WalletBalance row per currency.
Scales to unlimited currencies with no schema changes.

### Race Condition Prevention
All balance updates use pessimistic row-level locking (SELECT FOR UPDATE)
inside atomic database transactions.

### Decimal Precision
All money uses decimal.js arithmetic.
Stored as DECIMAL(20,6) — no floating-point rounding errors.

### FX Rate Caching
Rates cached in Redis for 5 minutes.
Auto-refreshed by cron job.
Falls back to stale in-memory rates if API is down.

### Security
- bcrypt (12 rounds) for password hashing
- JWT with expiry
- Rate limiting on auth endpoints
- Helmet + CORS
- Input validation (class-validator)
- Suspended users blocked at JWT strategy level

## Assumptions
1. Users start with zero balance and must fund before trading
2. Trade requires one side to be NGN; Convert allows any pair
3. No conversion fees applied (easily extensible)
4. OTPs expire in 10 minutes
5. Sync mode enabled in development only
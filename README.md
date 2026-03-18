# FX Trading App — Backend

A production-ready NestJS backend for multi-currency FX trading, supporting wallet management, real-time currency conversion, and trading between Naira (NGN) and international currencies.

---

## Tech Stack
- **Framework:** NestJS + TypeScript
- **Database:** PostgreSQL + TypeORM
- **Cache:** Redis (FX rate caching)
- **Auth:** JWT + Passport
- **Mail:** Nodemailer (Gmail SMTP)
- **FX Rates:** ExchangeRate-API (live rates)
- **API Docs:** Swagger UI
- **Precision:** decimal.js (no floating-point errors)

---

## Setup Instructions

### Prerequisites
- Node.js v18+
- PostgreSQL installed and running
- Redis installed and running
- Gmail account with App Password enabled
- Free API key from https://www.exchangerate-api.com

### 1. Clone and install
```bash
git clone https://github.com/kelzleo/fx-trading-app.git
cd fx-trading-app
npm install
```

### 2. Configure environment
```bash
cp .env.example .env
```
Fill in all values in `.env` — see `.env.example` for reference.

### 3. Create PostgreSQL database
```bash
psql -U postgres -c "CREATE DATABASE fx_trading_db;"
```

### 4. Start Redis

**Windows:**
Download and install from https://github.com/microsoftarchive/redis/releases
Redis runs automatically as a Windows service after installation.

**Mac:**
```bash
brew install redis && brew services start redis
```

**Linux:**
```bash
sudo apt install redis-server && sudo systemctl start redis
```

### 5. Start the app
```bash
npm run start:dev
```

### 6. Open Swagger docs
```
http://localhost:3000/api/docs
```

### 7. Create your first Admin user
Register normally via the API, then run this SQL:
```sql
UPDATE users SET role = 'admin' WHERE email = 'your@email.com';
```
Then login again to get a fresh token with admin privileges.

---

## API Endpoints

### Auth
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | /api/v1/auth/register | No | Register + OTP sent to email |
| POST | /api/v1/auth/verify | No | Verify OTP and get JWT token |
| POST | /api/v1/auth/login | No | Login and get JWT token |
| POST | /api/v1/auth/resend-otp | No | Resend OTP to email |
| POST | /api/v1/auth/logout | JWT | Logout current session |

### Wallet
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | /api/v1/wallet | JWT | Get all currency balances |
| POST | /api/v1/wallet/fund | JWT | Fund wallet in any currency |
| POST | /api/v1/wallet/convert | JWT | Convert between any two currencies |
| POST | /api/v1/wallet/trade | JWT | Trade NGN ↔ foreign currency |
| POST | /api/v1/wallet/transfer | JWT | Transfer funds to another user |

### FX Rates
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | /api/v1/fx/rates | JWT | Get live FX rates (default base: NGN) |
| GET | /api/v1/fx/currencies | JWT | List all supported currencies |

### Transactions
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | /api/v1/transactions | JWT | View transaction history with filters |

### Admin
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | /api/v1/admin/dashboard | Admin | Platform analytics and stats |
| GET | /api/v1/admin/users | Admin | List all users (paginated) |
| GET | /api/v1/admin/users/:id | Admin | Get user details and wallet |
| PATCH | /api/v1/admin/users/:id/suspend | Admin | Suspend a user account |
| PATCH | /api/v1/admin/users/:id/activate | Admin | Reactivate a suspended user |
| PATCH | /api/v1/admin/users/:id/promote | Admin | Promote user to admin role |
| GET | /api/v1/admin/transactions | Admin | All transactions across all users |
| GET | /api/v1/admin/wallets/overview | Admin | Total balances per currency |

---

## Architectural Decisions

### Multi-Currency Wallet
Each user has one `Wallet` record, with a separate `WalletBalance` row per currency. Adding a new currency requires zero schema changes — just add it to the `SUPPORTED_CURRENCIES` array in `src/fx/fx.service.ts`.

### Race Condition & Double-Spend Prevention
All balance deductions and additions use pessimistic row-level locking (`SELECT FOR UPDATE`) inside atomic database transactions. This ensures two simultaneous requests cannot both read the same balance and both succeed, preventing double-spending entirely.

### Decimal Precision
All monetary arithmetic uses `decimal.js`. Balances are stored as `DECIMAL(20,6)` strings in PostgreSQL — never as JavaScript floats — eliminating rounding errors on currency calculations.

### FX Rate Caching
Rates are fetched from ExchangeRate-API and cached in Redis for 5 minutes. A cron job auto-refreshes the cache every 5 minutes. If the external API is unavailable, the service falls back to the last known in-memory rates gracefully.

### Cross-Rate Calculation
All currency pairs are derived using NGN as the base currency:
```
Rate(A → B) = Rate(NGN → B) / Rate(NGN → A)
```
This means only one API call is needed to support all currency pair combinations.

### JWT Authentication
JWT tokens are signed with a secret key and expire after 7 days. On logout the client discards the token. A Redis-based token blacklist can be added for stricter invalidation in production.

### Role-Based Access Control
Two roles exist — `user` and `admin`. Admin endpoints are protected by both `JwtAuthGuard` and `RolesGuard`. New users default to the `user` role and can be promoted via the admin API or directly in the database.

### Security
- Passwords hashed with bcrypt (12 salt rounds)
- JWT expiry enforced on every request
- Rate limiting on auth endpoints (5 requests/min for register, 3 for resend-OTP)
- Helmet for HTTP security headers
- CORS enabled
- Input validation via class-validator on all DTOs
- Suspended users blocked at the JWT strategy level

---

## Key Assumptions

1. Users start with zero balance and must fund their wallet before trading or converting
2. **Trade** requires at least one side to be NGN (NGN ↔ foreign currency only)
3. **Convert** allows any supported currency pair (e.g. USD ↔ EUR)
4. **Transfer** sends funds between users in the same currency at a 1:1 rate with no fees
5. No conversion fees or spread applied — this can be added by introducing a fee multiplier in the conversion logic
6. OTPs expire after 10 minutes and are invalidated immediately after use
7. Database schema is auto-synced in development mode — migrations should be used in production
8. FX rates are refreshed every 5 minutes — all trades use the most recently cached rate at time of execution
9. In development mode the OTP is returned in the API response for easier testing — this is disabled in production
10. JWT tokens expire after 7 days — clients are responsible for discarding tokens on logout

---

## Supported Currencies
`NGN` `USD` `EUR` `GBP` `CAD` `AUD` `JPY` `CHF`

Adding a new currency is as simple as adding its code to the `SUPPORTED_CURRENCIES` array in `src/fx/fx.service.ts`.

---

## Running Tests
```bash
npm run test
```
```bash
npm run test:cov
```

---

## Scaling Considerations
- Replace single Redis instance with a Redis cluster for horizontal scaling
- Add a message queue (e.g. BullMQ) for async trade processing under high load
- Use PostgreSQL read replicas for transaction history queries
- Add database connection pooling (e.g. PgBouncer) for high concurrency
- Move rate limiting to an API gateway (e.g. Kong or AWS API Gateway) at scale
- Introduce a dedicated FX rate microservice to decouple rate fetching from the core app
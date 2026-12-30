# Bechedaw.com Backend

REST API backend for **Bechedaw.com**, a Bangladeshi community buy-and-sell marketplace. Built with Express 5, MongoDB (Mongoose + native MongoDB driver), Better Auth (MongoDB adapter + JWT plugin), Stripe Checkout verification, ImgBB image uploads, and Google Gemini AI assistant integration.

- **Live Server URL:** https://bechedaw-com-server.onrender.com
- **Health Check:** https://bechedaw-com-server.onrender.com/api/health
- **Frontend URL:** https://bechedaw-com-client.vercel.app
- **Server Repository:** https://github.com/Sabiha74/bechedaw.com-server
- **Client Repository:** https://github.com/Sabiha74/bechedaw.com-client

## API Overview

All application endpoints live under `/api` and return JSON responses. Responses include `Cache-Control: no-store` so dashboard approvals and marketplace updates take effect immediately. Protected routes accept a Better Auth Bearer JWT (obtained from `GET /api/auth/token`) or a valid Better Auth session cookie, and always reload the user from MongoDB to enforce fresh role and ban checks.

## Key Features

- **Authentication & RBAC:** Better Auth email/password auth, optional Google OAuth, JWT issuance/verification via JWKS, cross-site `SameSite=None; Secure` cookies in production, automatic `SellerApplication` creation on seller signup, and middleware guards (`requireAuth`, `optionalAuth`, `requireRole`, `requireApprovedSeller`).
- **Product Management & Moderation:** Approved-seller listing CRUD with Zod validation; all new listings default to `pending`; public homepage, search, listing detail, category counts, wishlist, checkout, and AI search strictly expose only `approved` listings (plus `sold` on detail/wishlist views); `pending` and `rejected` items stay visible only to owners and admins.
- **Seller Management & Admin Approval:** Seller applications, direct approval/rejection by application ID or user ID (synced across `user` and `sellerapplications`), buyer promotion to approved seller, user banning/unbanning, category CRUD, listing approve/reject/feature/delete, order refunds, transaction logs, and review moderation with deduplicated status notifications.
- **Orders & Stripe Payments (No Webhooks):** Validated order status transitions (`pending` → `confirmed` → `shipped` → `delivered`, plus `cancelled`/`refunded`); Stripe Checkout sessions built from server-side DB prices with idempotent server-side verification (`POST /api/payments/verify` and `GET /api/payments/status/:orderId`).
- **Reviews, Wishlist & Notifications:** One post-delivery review per order, wishlist toggle/list/remove, and per-user notification inbox.
- **Analytics:** MongoDB aggregation pipelines for buyer, seller, and admin dashboards (totals, status breakdowns, revenue, popular categories, and monthly trends).
- **AI Assistant:** Backend-only Gemini endpoint (`POST /api/ai/chat`) with intent classification (`seller`, `order_payment`, `product_search`, `general`) so non-product questions receive direct platform guidance without unrelated listing recommendations, and product searches return only matching approved MongoDB listings (with deterministic fallbacks when Gemini is unavailable).
- **Image Uploads:** Multipart upload via Multer forwarded server-side to ImgBB (`POST /api/upload/image`).

## Technology Stack

- **Runtime & Framework:** Node.js (ES Modules), Express 5
- **Database:** MongoDB Atlas via Mongoose 9 and `mongodb` 7
- **Authentication:** Better Auth (`better-auth`, `@better-auth/mongo-adapter`, `jwt` plugin)
- **Payments & Media:** Stripe SDK, Multer, ImgBB API
- **Validation & Tooling:** Zod 4, CORS, dotenv, nodemon

## Getting Started (Local Development)

### Prerequisites

- Node.js 20+ and npm
- MongoDB Atlas or local MongoDB instance

### Installation

```bash
git clone https://github.com/Sabiha74/bechedaw.com-server.git
cd bechedaw.com-server
npm install
```

### Environment Variables

Create a `.env` file in the project root (copy from `.env.example`) and never commit it:

```env
PORT=5000
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/bechedaw
CLIENT_URL=http://localhost:3000
BETTER_AUTH_SECRET=your_long_random_secret
BETTER_AUTH_URL=http://localhost:5000
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
STRIPE_SECRET_KEY=sk_test_your_stripe_secret_key
STRIPE_CURRENCY=bdt
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.0-flash
IMGBB_API_KEY=your_imgbb_api_key
```

| Variable | Description |
| --- | --- |
| `PORT` | HTTP port for the Express server (default `5000`). |
| `MONGODB_URI` | MongoDB connection string (falls back to `MONGO_URI` if set). |
| `CLIENT_URL` | Comma-separated allowed frontend origin(s) for CORS, Better Auth, and Stripe redirect URLs. |
| `BETTER_AUTH_SECRET` | Secret key used by Better Auth to sign cookies/tokens. |
| `BETTER_AUTH_URL` | Public base URL of the backend server (`https://bechedaw-com-server.onrender.com` in production; on Render, `RENDER_EXTERNAL_URL` is used automatically if omitted or set to localhost). |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional Google OAuth credentials. |
| `STRIPE_SECRET_KEY` | Stripe secret API key (server-only). |
| `STRIPE_CURRENCY` | Checkout currency code (default `bdt`). |
| `GEMINI_API_KEY` | Optional Google Gemini API key (server-only; falls back to rule-based responses if unset). |
| `GEMINI_MODEL` | Gemini model name (default `gemini-2.0-flash`). |
| `IMGBB_API_KEY` | API key for server-side image uploads via ImgBB. |

### Run Locally

```bash
npm run dev
```

Health check: `http://localhost:5000/api/health`.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start server with `nodemon`. |
| `npm start` | Start production server (`node server.js`). |
| `npm run seed` | Optional seed script (`scripts/seed.js`) for sample categories, listings, and demo accounts. |

## Available API Endpoints

### Health & Auth
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/` | Public | Server status text |
| `GET` | `/api/health` | Public | Health check JSON |
| `ALL` | `/api/auth/*splat` | Public / Session | Better Auth handler (sign-up, sign-in, sign-out, OAuth, `GET /api/auth/get-session`, `GET /api/auth/token`, `GET /api/auth/jwks`) |

### Users & Admin User Management
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/me` | Auth | Get current authenticated user profile |
| `PATCH` | `/api/me/profile` | Auth | Update current user profile |
| `GET` | `/api/admin/users` | Admin | List users (supports `search`, `role`, `sellerStatus`) |
| `GET` | `/api/admin/users/:id` | Admin | Get single user by ID |
| `PATCH` | `/api/admin/users/:id/ban` | Admin | Ban or unban a user (`block` alias also registered) |
| `PATCH` | `/api/admin/users/:id/block` | Admin | Alias for `/api/admin/users/:id/ban` |
| `PATCH` | `/api/admin/users/:id/promote-seller` | Admin | Promote user to approved seller and sync pending applications |
| `PATCH` | `/api/admin/users/:id/seller-status` | Admin | Set seller status (`approved`, `rejected`, `pending`) and sync pending applications |
| `GET` | `/api/admin/transactions` | Admin | List payment records (raw `Payment` collection) |

### Listings
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/listings` | Public | List approved listings (`search`, `category`/`categoryId`, `condition`, `location`, `minPrice`, `maxPrice`, `sort`, `page`, `limit`) |
| `GET` | `/api/listings/featured` | Public | Up to 6 approved featured listings (fills from latest approved listings if fewer than 6) |
| `GET` | `/api/listings/mine` | Approved Seller | List authenticated seller's own listings (all statuses) |
| `POST` | `/api/listings` | Approved Seller | Create a new listing (always saved with status `pending`) |
| `GET` | `/api/listings/admin/all` | Admin | List all listings across statuses (`status`, `categoryId`, `search`, `sort`, `page`, `limit`) |
| `PATCH` | `/api/listings/admin/:id/status` | Admin | Update listing `status` (`pending`, `approved`, `rejected`, `sold`) and/or `isFeatured` |
| `GET` | `/api/listings/:id` | Optional Auth | Get listing detail (`approved`/`sold` public; `pending`/`rejected` owner or admin only) |
| `PATCH` | `/api/listings/:id` | Owner Seller / Admin | Update editable listing fields |
| `DELETE` | `/api/listings/:id` | Owner Seller / Admin | Delete a listing |

### Categories
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/categories` | Optional Auth | List active categories with approved listing counts (admin may pass `?all=1`) |
| `POST` | `/api/categories` | Admin | Create a category |
| `PATCH` | `/api/categories/:id` | Admin | Update a category |
| `DELETE` | `/api/categories/:id` | Admin | Delete a category (blocked if listings reference it) |

### Orders & Payments
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/orders/mine` | Auth | List buyer's orders |
| `GET` | `/api/orders/sales` | Seller | List seller's incoming orders |
| `GET` | `/api/orders/admin/all` | Admin | List all orders (`status`, `paymentStatus`, `search`) |
| `GET` | `/api/orders/:id` | Buyer / Seller / Admin | Get single order details |
| `PATCH` | `/api/orders/:id/status` | Buyer / Seller / Admin | Update order status with role and transition validation |
| `POST` | `/api/payments/checkout` | Auth | Create or reuse unpaid order and start Stripe Checkout from DB price |
| `POST` | `/api/payments/verify` | Auth | Verify Stripe Checkout session server-side and mark order paid / listing sold |
| `GET` | `/api/payments/status/:orderId` | Buyer / Seller / Admin | Sync/check payment status via Stripe |
| `GET` | `/api/payments/admin/transactions` | Admin | List payment transactions with order, buyer, and seller info |

### Seller Applications, Reviews, Wishlist & Notifications
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/seller-applications` | Auth | Submit a seller application |
| `GET` | `/api/seller-applications/mine` | Auth | Get latest application for current user |
| `GET` | `/api/admin/seller-applications` | Admin | List seller applications (optional `?status=`) |
| `PATCH` | `/api/admin/seller-applications/:id` | Admin | Approve or reject a seller application |
| `POST` | `/api/reviews` | Auth (Buyer) | Submit a review for a delivered order (one per order) |
| `GET` | `/api/reviews/mine` | Auth | List current user's submitted reviews |
| `GET` | `/api/reviews/seller/:sellerId` | Public | List reviews for a seller |
| `GET` | `/api/admin/reviews` | Admin | List all reviews |
| `DELETE` | `/api/reviews/:id` | Owner / Admin | Delete a review |
| `GET` | `/api/wishlist` | Auth | Get current user's wishlist (`approved`/`sold` listings) |
| `POST` | `/api/wishlist/toggle` | Auth | Toggle listing in wishlist (`POST /api/wishlist` alias also registered) |
| `DELETE` | `/api/wishlist/:id` | Auth | Remove listing from wishlist |
| `GET` | `/api/notifications` | Auth | List up to 50 latest notifications and unread count |
| `PATCH` | `/api/notifications/:id/read` | Auth | Mark one notification (or `all`) as read |

### Stats, AI Assistant & Uploads
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/stats/user` | Auth | Buyer stats aggregation (`/customer` alias also registered) |
| `GET` | `/api/stats/seller` | Seller | Seller stats aggregation (`/vendor` alias also registered) |
| `GET` | `/api/stats/admin` | Admin | Admin stats aggregation |
| `POST` | `/api/ai/chat` | Optional Auth | Intent-aware Bechedaw Assistant (`{ message }` → `{ answer, listings, categories, intent }`) |
| `POST` | `/api/upload/image` | Auth | Upload image (`multipart/form-data`, field `image`) to ImgBB |

## Project Structure

```text
server.js       # Express app entrypoint, CORS, Better Auth mount, routes & shutdown
config/         # MongoDB connection (db.js) and Better Auth setup (auth.js)
controllers/    # Route handlers (listings, categories, orders, payments, users, misc, stats, ai, upload)
middleware/     # JWT / session auth and role guards
models/         # Mongoose schemas
routes/         # Express route modules
scripts/        # Optional seed script
utils/          # Public user serialization, notifications, ImgBB upload helper
```

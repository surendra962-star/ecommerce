# Friend's Bakery E-commerce

A customer storefront and protected store-admin panel for Friend's Bakery in
Cumbum, Andhra Pradesh.

> **Active runtime:** React + Vite in `client/`, Express in `server/`, and
> SQLite via `better-sqlite3`. The standard `npm run dev`, `npm run build`, and
> `npm start` commands use this runtime.

This guide documents the implemented system: how to run it, how requests move
through it, the important business rules, API groups, data model, tests, and
deployment requirements.

## Contents

- [Runtime at a glance](#runtime-at-a-glance)
- [Quick start](#quick-start)
- [Development workflow](#development-workflow)
- [Architecture and project layout](#architecture-and-project-layout)
- [Configuration](#configuration)
- [Administrator access](#administrator-access)
- [Customer and admin pages](#customer-and-admin-pages)
- [Business logic and workflows](#business-logic-and-workflows)
- [SQLite data model](#sqlite-data-model)
- [HTTP API reference](#http-api-reference)
- [Security and privacy](#security-and-privacy)
- [Testing and quality checks](#testing-and-quality-checks)
- [Production deployment](#production-deployment)
- [Current limits and owner decisions](#current-limits-and-owner-decisions)
- [Other code in this workspace](#other-code-in-this-workspace)

## Runtime at a glance

| Area | Active implementation |
| --- | --- |
| Storefront and admin UI | React 19, React Router, Vite |
| HTTP API | Express 5 |
| Database | SQLite, `better-sqlite3`, write-ahead logging |
| Authentication | Argon2id passwords and signed JWTs in HTTP-only cookies |
| Product media | Local files in development; Cloudinary required for production uploads |
| Online payments | Razorpay integration; requires merchant credentials |
| Transactional email | Resend integration; requires provider credentials |
| Currency | INR; amounts are stored as integer minor units (paise) |

The API owns validation, authentication, inventory changes, order totals, and
payment verification. The browser sends requests to relative `/api/...` URLs.
It does not calculate authoritative prices or decide whether a user may access
another user's data.

## Quick start

### Requirements

- Node.js 20.19 or newer (Node.js 22 LTS is recommended)
- npm 10 or newer
- No separate database server is needed

### Install and run

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The API listens on
[http://localhost:4000](http://localhost:4000); check its status at
`http://localhost:4000/api/health`.

### First-party cookies

The website keeps sign-in, the guest basket, and guest order lookup in its own
HTTP-only cookies. No paid cookie-consent service is required. In development
these cookies are sent over `http://localhost:3000`; production should use
HTTPS so the browser will accept the `Secure` flag.

| Cookie | What it does |
| --- | --- |
| `friends_bakery_session` | Signed-in customer or admin, up to 7 days |
| `friends_bakery_cart` | Guest basket, up to 30 days; merged into the account on sign-in |
| `friends_bakery_order_lookup` | Lets a guest reopen the order they just placed or looked up |

The database schema and local upload directory are created when the API starts.
The default SQLite file is `data/friends-bakery.sqlite`. The seed command does
not add demo products or prices; it only reports the number of published
products:

```bash
npm run seed
```

The store starts without product data. Add approved products, prices, stock,
and images through the admin panel. Delivery and tax rules must also be
configured before checkout can complete.

## Development workflow

### Local edit / run / verify loop

```mermaid
flowchart LR
  Edit["Edit client/src or server/"] --> Dev["npm run dev"]
  Dev --> Vite["Vite: localhost:3000"]
  Dev --> API["Express: localhost:4000"]
  Vite --> Proxy["Vite proxies /api and /uploads"]
  Proxy --> API
  API --> SQLite["SQLite database"]
  Edit --> Tests["npm test"]
  Edit --> Lint["npm run lint"]
  Edit --> Build["npm run build"]
  Build --> Dist["client/dist"]
```

`npm run dev` starts the API and Vite together. Vite reloads the React
application during development; Node's watch mode restarts the API when server
files change. Stop the combined command to stop both processes.

### Request path

```mermaid
flowchart LR
  Browser["Browser / React"] -->|relative /api request| Vite["Vite proxy in development"]
  Vite --> Express["Express API"]
  Express --> Middleware["Security headers, CORS, cookies, rate limits"]
  Middleware --> Route["Route validation and authorization"]
  Route --> Logic["Store, cart, checkout, or order logic"]
  Logic --> SQLite["SQLite transaction / query"]
  Logic --> Provider["Optional Cloudinary, Razorpay, or Resend"]
  Provider --> Logic
  SQLite --> Route
  Route -->|JSON, no-store| Browser
```

In production, Express serves `client/dist` when it exists and also handles
`/api` and `/uploads`.

## Architecture and project layout

```text
desktop/
  main.mjs                   Electron window, API process, and order alerts
  preload.cjs                Exposes a desktop flag to the storefront
client/
  src/
    main.jsx                 React entry point and BrowserRouter
    store.jsx                Store pages, shared state, and admin panel
    bakery/                  Product options, guest checkout, lookup, admin ops
    *.css                    Storefront, admin, and responsive styles
  vite.config.mjs            Vite config and development API/media proxies
server/
  index.mjs                  Express middleware, routes, and commerce logic
  database.mjs               SQLite connection, schema, migrations, row mapping
  auth.mjs                   Session cookies and role guards
  passwords.mjs              Password hashing and legacy-hash upgrade
  providers.mjs              Cloudinary, Razorpay, and Resend adapters
  seed.mjs                   Reports catalogue count; does not seed products
scripts/
  create-admin.mjs           Create or reset the store-owner account
public/store/                Static storefront images
data/                        Local SQLite database, media, and dev JWT secret
tests/
  integration/               API flows against isolated temporary databases
  unit/                      Domain and validation tests
docs/
  architecture/              Active runtime architecture and prototype boundary
  runbooks/                  Release and deployment readiness checks
```

The main React application is a single-page app with its routes in
`client/src/store.jsx`. `server/index.mjs` contains Express route handlers and
the current pricing, checkout, and order logic. `server/database.mjs` owns the
SQLite schema, safe schema upgrades, and database-to-API record mapping.

## Configuration

The API loads `.env.local` first, then `.env`. Start with `.env.example`.
Never commit `.env.local` or put server secrets in browser code.

| Variable | Required? | Purpose |
| --- | --- | --- |
| `NODE_ENV` | No | `development` locally; set to `production` when deployed |
| `API_PORT` | No | Express port; defaults to `4000` |
| `CLIENT_ORIGIN` | Recommended | Exact storefront origin allowed by credentialed CORS; defaults to `http://localhost:3000` |
| `PUBLIC_APP_URL` | Recommended for email | Base URL used to construct customer/admin action links |
| `SQLITE_DB_PATH` | No | Absolute database path; defaults to `data/friends-bakery.sqlite` |
| `JWT_SECRET` | Required in production | Stable random secret of at least 32 characters |
| `LOCAL_MEDIA_DIR` | No | Development upload directory; defaults to `data/uploads` |
| `CLOUDINARY_CLOUD_NAME` | Production uploads | Cloudinary account name |
| `CLOUDINARY_API_KEY` | Production uploads | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Production uploads | Cloudinary API secret |
| `RAZORPAY_KEY_ID` | Online payments | Razorpay merchant key ID |
| `RAZORPAY_KEY_SECRET` | Online payments | Razorpay server secret |
| `RAZORPAY_WEBHOOK_SECRET` | Online payment webhooks | Secret configured for the Razorpay webhook |
| `RESEND_API_KEY` | Transactional email | Resend API key |
| `EMAIL_FROM_ADDRESS` | Transactional email | Verified sender address |
| `PUBLIC_CONTACT_EMAIL` | No | Public contact email fallback |
| `PUBLIC_CONTACT_PHONE` | No | Public phone fallback |
| `PUBLIC_CONTACT_ADDRESS` | No | Public address fallback |
| `PUBLIC_INSTAGRAM_URL` | No | Public Instagram link |
| `PUBLIC_FACEBOOK_URL` | No | Public Facebook link |

In development, an unset `JWT_SECRET` is generated once and saved as a private
`.jwt-secret` file beside the SQLite database. This keeps local sessions valid
across API restarts. Production does not generate a fallback secret.

The admin settings page stores delivery, tax, inventory, payment, policy, and
website settings in SQLite. Public contact environment variables are defaults;
saved admin settings take precedence.

## Administrator access

Create or reset the store owner from the machine running the API:

```bash
npm run admin:create -- owner@example.com 'Choose-a-unique-password-12+' 'Store Owner'
```

Then sign in at `/admin/login`. The command upserts the supplied email as an
active `super_admin`, sets its password, and invalidates its old sessions. Use
it only for the intended owner account. There is no seeded default admin
password.

The super admin can create and disable regular admin accounts. Regular admins
can manage store operations but cannot manage admin accounts. Admin password
change and one-time reset routes are available. Admin reset email requires
Resend configuration.

Customer registration is separate: it is disabled unless Resend is configured,
because a new customer must verify their email before signing in. Verification
links expire after 24 hours; password reset links expire after 15 minutes and
are single-use.

### Identity and session flow

```mermaid
flowchart TD
  Customer["Customer registration"] --> Hash["Hash password and store unverified account"]
  Hash --> VerifyEmail["Send one-time email verification link"]
  VerifyEmail --> Verify["Customer verifies email"]
  Verify --> CustomerLogin["Customer signs in"]
  Owner["Owner CLI or super-admin creates staff"] --> AdminLogin["Admin signs in"]
  CustomerLogin --> Check["Check password, active state, role, and auth version"]
  AdminLogin --> Check
  Check --> Session["Issue signed seven-day HTTP-only session cookie"]
  Session --> RequireAuth["API verifies cookie and reloads active user"]
  RequireAuth --> Role{"Route requires admin?"}
  Role -->|Yes| AdminGuard["Admin role guard; owner-only guard where required"]
  Role -->|No| CustomerAPI["Customer API with ownership checks"]
```

Password verification upgrades legacy bcrypt hashes to Argon2id after a valid
sign-in. Admin and customer sessions use the same cookie format; authorization
is derived from the user record on the server, not from client-side route state.

## Customer and admin pages

### Customer pages

| Path | Purpose |
| --- | --- |
| `/` | Home, promotions, featured products, best sellers, new arrivals |
| `/shop` | Catalogue search, filters, and sorting |
| `/products/:slug` | Product detail, options, food facts, reviews, and related products |
| `/cart` | Guest or signed-in basket, including options and cake messages |
| `/checkout` | Guest or account checkout, PIN check, delivery slot, quote, and payment |
| `/order-lookup` | Find a guest order with order number, email, and phone |
| `/account` | Profile, saved addresses, and order history |
| `/orders/:orderId` | Order status, delivery slot, tracking, and eligible requests |
| `/wishlist` | Saved products |
| `/contact` | Customer message form |
| `/shipping`, `/returns`, `/privacy`, `/terms` | Store policy pages |
| `/verify-email`, `/forgot-password`, `/reset-password` | Customer account lifecycle |

### Admin pages

| Path | Purpose |
| --- | --- |
| `/admin/login` | Administrator sign-in |
| `/admin` | Dashboard and protected store-management screens |
| `/admin/change-password` | Change the signed-in admin password |
| `/admin/forgot-password`, `/admin/reset-password` | Admin password recovery |

The dashboard includes sales/order/customer/product metrics, a 14-day revenue
chart, low-stock alerts, recent orders, product options, customer support
requests, and management sections for products, categories, customers, reviews,
coupons, banners, delivery zones, time slots, backups, settings, and staff access.

New COD and successfully paid online orders are stored as admin notifications
and also appear in the dashboard while it is open. The **Acknowledge order**
action stores an internal acknowledgement timestamp; it does not send another
email to the customer.

## Business logic and workflows

### Product visibility and discovery

- Only `published` products appear in the customer catalogue.
- Draft and archived products remain manageable by admins but are not
  storefront products. Archiving preserves historical order snapshots.
- Product prices and stock are stored in integer paise. Storefront formatting
  presents INR.
- Search suggestions begin at two characters and search product name,
  category, and brand.
- Catalogue filters include category, subcategory, brand, price, rating, and
  offer availability. Sorting includes newest, price, rating, and popularity.
- Featured items use the stored featured marker; offer items have a
  compare-at price greater than the current price. Best-seller ordering is
  derived from ordered quantities.
- Product reviews are moderated by staff. Ratings shown to shoppers use
  approved reviews.
- Product images are uploaded through the authenticated admin media API.
  Development can store local files; production requires Cloudinary.

The admin product detail disclosure shows name, slug, brand, category,
description, current and compare-at prices, stock, publication status, rating,
images, and timestamps. Specifications and Tags are intentionally not exposed
in the admin UI.

### Cart and wishlist

```mermaid
flowchart TD
  Start["Add product"] --> Published{"Product is published?"}
  Published -->|No| Reject["Reject unavailable product"]
  Published -->|Yes| Stock{"Requested quantity within stock and 1-99?"}
  Stock -->|No| Reject
  Stock -->|Yes| Identity{"Signed in?"}
  Identity -->|Yes| UserCart["Persist in SQLite customer cart"]
  Identity -->|No| GuestToken["Set/read HTTP-only guest-cart cookie"]
  GuestToken --> Hash["Store only SHA-256 token hash in SQLite"]
  Hash --> GuestCart["Persist guest cart items"]
  UserCart --> Checkout["Sign-in required for checkout"]
  GuestCart --> Login["On sign-in, merge into customer cart"]
  Login --> Checkout
```

Guest baskets use a random 32-byte token in an HTTP-only cookie. Only its
SHA-256 hash is stored in the database; the session expires after 30 days and
is touched when reused. On customer sign-in, valid guest items merge into the
customer basket, capped by current stock and the quantity limit.

Customer wishlists require sign-in and are stored server-side. The browser also
keeps a local wishlist cache for display. Moving a saved product to the basket
uses the same server stock and quantity checks as a normal add.

### Checkout quote and amount calculation

Checkout requires a signed-in customer, at least one cart item, a delivery
address, configured delivery and tax settings, and a valid coupon if supplied.
The server recalculates the quote from current database prices rather than
trusting browser totals.

```text
subtotal      = sum(current product price x quantity)
discount      = valid coupon discount, capped at subtotal and optional max discount
shipping      = configured flat rate, or zero when subtotal reaches free-shipping threshold
taxable amount= max(0, subtotal - discount + shipping)
tax           = round(taxable amount x configured tax rate)
total         = subtotal - discount + shipping + tax
```

Percentage discounts are calculated from the merchandise subtotal; fixed
discounts, minimum spend, expiry, activation, maximum discount, and redemption
limits are checked server-side. The free-shipping threshold is compared with
the pre-discount subtotal. Tax is a configured percentage on discounted
merchandise plus shipping. The active runtime does not calculate separate
CGST/SGST/IGST invoice components.

Both shipping and tax must be explicitly configured, even if a configured rate
is zero. Checkout remains blocked until then.

### Order creation, stock reservation, and payment

```mermaid
flowchart TD
  Checkout["Customer submits address, coupon, payment method"] --> Validate["Validate user, cart, settings, coupon"]
  Validate --> Transaction["SQLite immediate transaction"]
  Transaction --> Refresh["Reload current published products and prices"]
  Refresh --> Reserve["Conditionally decrement stock; abort if unavailable"]
  Reserve --> Snapshot["Save order, address snapshot, item name/image/price snapshots"]
  Snapshot --> Coupon["Increment coupon redemption inside same transaction"]
  Coupon --> Method{"Payment method"}
  Method -->|COD| COD["Status=processing; payment=pending"]
  COD --> CustomerEmail["Best-effort customer confirmation email"]
  Method -->|Razorpay| Pending["Status=pending_payment; reserve expires in 15 minutes"]
  Pending --> Razorpay["Create Razorpay order and save provider order ID"]
  Razorpay --> Captured{"Verified capture before expiry?"}
  Captured -->|Yes| Paid["Status=paid; payment=paid; save payment ID"]
  Paid --> CustomerEmail
  Captured -->|No / expires| Release["Cancel pending order; restore stock and coupon use"]
```

Order creation and inventory reservation run in one SQLite transaction. If a
product is no longer published, has insufficient stock, or the coupon reaches
its limit, the transaction fails rather than creating a partial order.

Each order stores a snapshot of its shipping address and line-item names,
images, quantities, and unit prices. Changes to a product later do not rewrite
that order history.

COD is enabled by default but can be disabled in admin payment settings. A COD
order is booked with `status=processing` and `paymentStatus=pending`; staff
records collection separately. Razorpay orders begin in `pending_payment` and
hold stock for 15 minutes. A background task checks for expired reservations
every minute and restores their stock and coupon redemption.

### Razorpay confirmation

The browser never decides that a payment succeeded by itself. The API verifies
the Razorpay checkout HMAC signature and checks that the provider order matches
the customer's still-pending order. The webhook uses the raw request body and
the configured webhook secret. Only a valid `payment.captured` event can move
an unexpired pending order to paid.

Updates are conditional on the order still being pending, which prevents a
duplicate capture from applying the state change twice. Customer order emails
are best-effort after COD placement or successful online payment; email failure
does not undo a saved order. Admin order emails are not implemented.

### Order acknowledgement and fulfilment

```mermaid
stateDiagram-v2
  [*] --> PendingPayment: Razorpay order created
  PendingPayment --> Paid: signature or captured webhook verified
  PendingPayment --> Cancelled: unpaid reservation expires
  [*] --> Processing: COD order placed
  Paid --> Processing: admin advances status
  Processing --> Shipped: admin advances status
  Shipped --> Delivered: admin advances status
  Processing --> Cancelled: approved cancellation request
  Paid --> Cancelled: approved cancellation request
```

Payment status is tracked separately from fulfilment status. For example, a
COD order can be `processing` while its payment status is still `pending`.

An eligible booked order is a non-refunded COD order or a paid online order in
`paid`, `processing`, `shipped`, or `delivered` state. An admin can acknowledge
it once; the timestamp is persisted in `orders.admin_acknowledged_at`. The
dashboard counts unacknowledged eligible orders. Acknowledgement does not
advance shipping status.

Admin status transitions are limited to `paid -> processing`,
`processing -> shipped`, and `shipped -> delivered`. COD collection is recorded
with a separate action.

```mermaid
flowchart TD
  NewOrder["New order appears"] --> Eligible{"COD or paid online, active status, not refunded?"}
  Eligible -->|No| Wait["Await payment or terminal-state resolution"]
  Eligible -->|Yes| Count["Include in awaiting-acknowledgement metric"]
  Count --> AdminAction{"Admin acknowledges it?"}
  AdminAction -->|No| Count
  AdminAction -->|Yes| Save["PATCH acknowledgement endpoint"]
  Save --> Timestamp["Persist admin_acknowledged_at"]
  Timestamp --> Complete["Remove from count; show acknowledged time"]
```

The acknowledgement endpoint is admin-only and idempotent. It does not change
payment or fulfilment status and does not send an email.

### Cancellation, returns, and refunds

- A customer may request cancellation for an order in
  `pending_payment`, `paid`, or `processing`.
- A pending order with no Razorpay order created can be cancelled directly;
  its reserved stock and coupon redemption are restored.
- Other cancellations are stored as customer requests for staff review.
- Approving an eligible cancellation changes the order to cancelled and
  restores stock and coupon usage in a transaction.
- Return/refund requests are accepted after delivery and reviewed by staff.
- A payment refund is not initiated by this application. Staff records a refund
  only after it has actually been completed with the payment provider or in
  cash.

### Admin dashboard and operations

- Admin routes are protected server-side; UI hiding alone is not authorization.
- The super admin can create and disable regular admin accounts.
- Product administration supports create, edit, publish/draft, archive, image
  management, inventory quantity, and full product detail inspection.
- Categories and subcategories cannot be deleted while active products use
  them.
- Customer lookup shows customer order history; staff can block/unblock
  accounts.
- Review moderation, coupon activation, banner ordering, website settings,
  policies, customer requests, and contact messages are managed from `/admin`.
- The dashboard refreshes orders every 15 seconds while open and displays an
  in-app alert for newly detected COD or paid online orders.

## SQLite data model

```mermaid
erDiagram
  USERS ||--o{ ADDRESSES : owns
  USERS ||--o| CARTS : has
  CARTS ||--o{ CART_ITEMS : contains
  PRODUCTS ||--o{ CART_ITEMS : selected
  USERS ||--o{ WISHLISTS : saves
  PRODUCTS ||--o{ WISHLISTS : saved
  USERS ||--o{ ORDERS : places
  ORDERS ||--|{ ORDER_ITEMS : snapshots
  PRODUCTS o|--o{ ORDER_ITEMS : references
  USERS ||--o{ REVIEWS : writes
  PRODUCTS ||--o{ REVIEWS : receives
  ORDERS ||--o{ CUSTOMER_REQUESTS : receives
  COUPONS ||--o{ ORDERS : may_apply
```

| Table group | Purpose |
| --- | --- |
| `users`, `addresses` | Customer/admin identity, role, activation, authentication version, and saved delivery addresses |
| `products`, `categories`, `subcategories` | Catalogue, price, stock, publication state, images, and taxonomy |
| `carts`, `cart_items` | Authenticated customer basket |
| `guest_cart_sessions`, `guest_cart_items` | Expiring guest basket; only the token hash is stored |
| `wishlists` | Saved products for signed-in customers |
| `orders`, `order_items` | Order totals/status/payment references and immutable shipping/item snapshots |
| `coupons` | Discount rules and redemption counters |
| `reviews` | Customer ratings/content and moderation state |
| `customer_requests` | Cancellation, return, and refund requests linked to an order |
| `store_settings` | JSON settings for shipping, tax, payments, inventory, policies, and website details |
| `store_banners` | Promotion images, links, visibility, and display order |
| `password_resets`, `email_verifications`, `admin_password_resets` | Hashed one-time action tokens and expirations |
| `contact_messages` | Customer contact form submissions and staff status |

The `products` row holds current catalogue state. `order_items` deliberately
keeps its own name, image, quantity, and unit-price snapshot; its product
reference can become null if the product is later deleted. Money is stored as
integer minor units. The database enables foreign keys and WAL mode and applies
forward-compatible column additions at startup.

The coupon code copied to an order is a historical string value; it is not a
foreign-key relationship to the current coupon row.

## HTTP API reference

All API responses are marked `Cache-Control: no-store`. Authenticated requests
use the HTTP-only session cookie; the frontend helper sends credentials with
same-origin requests.

### Public catalogue and store

| Method and path | Behavior |
| --- | --- |
| `GET /api/health` | Database and provider configuration status; contains no secrets |
| `GET /api/storefront` | Home categories, featured/bestseller/new-arrival/offer products, active banners |
| `GET /api/store-settings` | Public contact, policy, payment, shipping, and tax settings |
| `GET /api/categories` | Categories, subcategories, and brands |
| `GET /api/products` | Published products with query, filters, pagination, and sorting |
| `GET /api/products/suggestions?q=...` | Search suggestions |
| `GET /api/products/:slug` | Published product details |
| `GET /api/products/:slug/related` | Related products |
| `GET /api/products/:slug/reviews` | Approved product reviews |
| `POST /api/products/:slug/reviews` | Add an eligible customer review |
| `POST /api/promotions/apply` | Validate a coupon against a supplied subtotal for display |
| `POST /api/contact` | Submit a customer contact message |

### Authentication, profile, cart, and wishlist

| Method and path | Access |
| --- | --- |
| `POST /api/auth/register` | Public; requires email delivery configuration |
| `POST /api/auth/verify-email` | Public, one-time verification token |
| `POST /api/auth/login`, `POST /api/auth/logout` | Customer session |
| `GET /api/auth/me` | Signed-in user |
| `GET|PATCH /api/auth/profile` | Signed-in user's own profile |
| `PATCH /api/auth/password` | Signed-in user's password |
| `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` | Customer password recovery |
| `POST /api/auth/addresses` | Create owned delivery address |
| `PATCH|DELETE /api/auth/addresses/:addressId` | Update/delete owned address |
| `GET /api/cart` | Guest or signed-in basket |
| `POST /api/cart/items` | Add/update quantity with stock validation |
| `DELETE /api/cart/items/:productId` | Remove basket item |
| `GET /api/wishlist` | Signed-in customer's saved products |
| `POST|DELETE /api/wishlist/:productId` | Save/remove a product |

### Checkout, orders, and payments

| Method and path | Access |
| --- | --- |
| `POST /api/checkout/quote` | Signed-in customer; server-calculated quote |
| `POST /api/orders` | Signed-in customer; creates a COD or pending online order |
| `GET /api/orders/my-orders` | Signed-in customer's own orders |
| `GET /api/orders/:id` | Owner of order, or administrator |
| `POST /api/orders/:id/cancellation` | Order owner |
| `POST /api/orders/:id/returns` | Order owner after delivery |
| `POST /api/payments/razorpay/order` | Order owner; creates provider payment order |
| `POST /api/payments/razorpay/verify` | Order owner; verifies checkout signature |
| `POST /api/payments/razorpay/webhook` | Razorpay; raw-body signature verification |

### Administrator API

All `/api/admin/*` store-management routes require an active admin. Admin
account management routes additionally require the super-admin role.

| Method and path | Purpose |
| --- | --- |
| `POST /api/admin/auth/login` | Admin sign-in |
| `POST /api/admin/auth/forgot-password`, `POST /api/admin/auth/reset-password` | Admin recovery |
| `PATCH /api/admin/auth/password` | Change own admin password |
| `GET /api/admin/dashboard` | Metrics, chart data, low stock, recent orders, acknowledgement count |
| `GET|POST /api/admin/products`, `PATCH|DELETE /api/admin/products/:id` | Product CRUD; delete archives |
| `POST /api/admin/media` | Admin product-image upload |
| `GET|POST /api/admin/categories`, `PATCH|DELETE /api/admin/categories/:id` | Category management |
| `POST /api/admin/categories/:id/subcategories` | Create subcategory |
| `PATCH|DELETE /api/admin/subcategories/:id` | Update/delete subcategory |
| `GET /api/admin/orders` | Up to 200 most recent orders |
| `PATCH /api/admin/orders/:id/acknowledge` | Persist internal acknowledgement for an eligible booked order |
| `PATCH /api/admin/orders/:id/status` | Advance fulfilment status |
| `PATCH /api/admin/orders/:id/payment-status` | Record COD collection or an externally completed refund |
| `GET /api/admin/customers`, `GET /api/admin/customers/:id` | Customer list and detail/order history |
| `PATCH /api/admin/customers/:id` | Block/unblock customer |
| `GET /api/admin/reviews`, `PATCH /api/admin/reviews/:id` | Review moderation |
| `GET|POST /api/admin/banners`, `PATCH|DELETE /api/admin/banners/:id` | Homepage banner management |
| `GET|PATCH /api/admin/store-settings` | Store rules, contact, policies, and payment controls |
| `GET|POST /api/admin/coupons`, `PATCH /api/admin/coupons/:id` | Coupon management |
| `GET /api/admin/customer-requests`, `PATCH /api/admin/customer-requests/:id` | Cancellation/return/refund review |
| `GET /api/admin/contact-messages`, `PATCH /api/admin/contact-messages/:id` | Contact support queue |
| `GET|POST|PATCH /api/admin/users` | Super-admin-only staff account management |

Request bodies are validated server-side with Zod. Invalid input returns a
client error; unauthorized and unavailable-provider cases are not treated as
successful operations.

## Security and privacy

- Passwords use Argon2id. Existing bcrypt hashes are upgraded after a successful
  login.
- Sessions are signed JWTs in `friends_bakery_session`, an HTTP-only,
  SameSite=Lax cookie with a seven-day lifetime. The `Secure` flag is enabled
  in production.
- The JWT contains a user ID and auth version. Password reset and account
  deactivation increment the version and invalidate existing sessions.
- Guest cart tokens are random, HTTP-only, and stored as hashes in SQLite.
- Admin routes use server-side role checks. Super-admin-only routes have a
  separate role guard.
- Input is validated with Zod. JSON request bodies are limited to 1 MB;
  uploads are limited to 5 MB and JPEG, PNG, WebP, or AVIF.
- Helmet sets security headers. Production adds a content security policy
  allowing the required Razorpay and Cloudinary origins.
- Credentialed CORS is restricted to `CLIENT_ORIGIN`.
- Global API rate limit: 120 requests per minute. Customer auth: 30 per
  15 minutes. Admin auth: 10 per 15 minutes. Contact form: 5 per 15 minutes.
- Email verification and reset tokens are random, hashed before storage,
  expiring, and consumed once.
- Keep secrets in `.env.local` locally or the hosting secret manager in
  production. Never put provider credentials in `client/`.

## Testing and quality checks

```bash
npm test
npm run lint
npm run build
npm run release:check
```

`npm run release:check` runs tests, lint, a Vite production build, and an audit
of production dependencies. Integration tests start Express with a temporary
SQLite database and remove it after the test. They cover authentication,
admin permissions, catalogue/order management, cart/checkout ownership, and
local image uploads. Unit tests cover the domain and validation modules present
in the workspace.

When testing a change, prefer a focused test first, then run the full checks
before a release. Do not use the real local database or real payment/email
credentials for automated tests.

## Production deployment

1. Use a supported Node version and install the lockfile dependencies:
   `npm ci`.
2. Set `NODE_ENV=production`, `CLIENT_ORIGIN`, `PUBLIC_APP_URL`, and a stable
   `JWT_SECRET` of at least 32 characters.
3. Configure `SQLITE_DB_PATH` on durable persistent storage. SQLite is intended
   for one API instance using one local database file, not multiple replicas
   sharing a network filesystem.
4. Configure Cloudinary before enabling production image uploads.
5. Configure and test Resend before enabling customer registration or password
   recovery. Verify the sender domain.
6. Configure Razorpay test credentials, verify checkout and webhooks, then
   switch to production credentials only after merchant approval.
7. Configure delivery charges, free-shipping threshold, tax rate, COD policy,
   returns policy, and store contact details with the owner.
8. Build and start:

   ```bash
   npm run build
   npm start
   ```

9. Verify `/api/health`, a customer journey, admin permissions, product media,
   payment/webhook behavior, and database backup/restore.

Use the webhook URL `https://YOUR_DOMAIN/api/payments/razorpay/webhook`. Keep
the SQLite database and backups private. Use a SQLite-aware backup procedure
or stop the API before making a file copy; account for WAL files. Test restores
before launch. Production rate limiting currently uses the Express process's
in-memory store; multi-instance deployments need shared rate-limit storage and
a database architecture designed for multiple writers.

## Current limits and owner decisions

- No sample products, prices, tax rates, delivery charges, or admin password
  are seeded. Add the real menu, PIN-code zones, and time slots in admin.
- Order alerts are stored in SQLite. The desktop app shows them as system
  notifications. Email still needs Resend credentials and a verified sender.
- Customers can check out as guests and look up an order with the order
  number, email, and the last four digits of the delivery phone.
- Products can have priced options (size, flavour, weight) plus ingredients,
  allergens, shelf life, and preparation lead time.
- Delivery zones and time slots are enforced once at least one zone is active.
  Courier name and tracking can be saved on an order; there is no courier API.
- Admin can create a SQLite backup and restore it. Restart the API or desktop
  app after a restore, and test that restore before launch.
- Production product uploads require Cloudinary. Local uploads are for
  development only.
- Online payment requires Razorpay keys and a verified webhook. Recording a
  refund does not initiate one with Razorpay. COD can be disabled in admin.
- Policy text, delivery regions, tax treatment, return rules, and business
  contact details must be reviewed and approved by the owner.
- The active SQLite deployment is single-instance.

## Other code in this workspace

The workspace also contains a historical Next.js/Supabase-oriented prototype
under `src/app`, `src/modules`, `db/`, and `next.config.ts`. The current runtime
and prototype boundary are explained in
[`docs/architecture/FOUNDATION.md`](docs/architecture/FOUNDATION.md). The
prototype is not the active Friend's Bakery runtime: the package scripts above
launch Vite and Express, and the active storefront data is in SQLite. Do not
infer that a prototype route or module is available in the running application
merely because it exists in `src/`.
# ecommerce

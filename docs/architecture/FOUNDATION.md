# Application Architecture

> **This document describes the active Friend’s Bakery application.** The
> runtime is React + Vite, Express, and SQLite. It is not the earlier
> Next.js/Supabase prototype still present in parts of the repository.

## Start here

For installation, environment variables, administrator setup, detailed
workflows, and the complete HTTP API reference, see the
[repository README](../../README.md). For release and deployment checks, see
the [release-readiness runbook](../runbooks/RELEASE_READINESS.md).

## Runtime at a glance

| Layer | Active implementation | Responsibility |
| --- | --- | --- |
| Storefront and admin UI | React 19, React Router, Vite | Pages, forms, product discovery, cart and admin interactions |
| Web/API server | Express 5 | HTTP endpoints, validation, authorization, pricing and order workflows |
| Database | SQLite with `better-sqlite3` | Users, catalogue, carts, orders, stock, settings and audit records |
| Authentication | Signed JWT in an HTTP-only cookie | Identifies the signed-in customer or administrator |
| Product media | Local files in development; Cloudinary in production | Image upload and retrieval |
| Payments | Razorpay adapter | Online payment orders, signature verification and webhooks |
| Transactional email | Resend adapter | Verification, password recovery and customer emails |

Razorpay, Resend, and Cloudinary are external integrations. Their code can be
present while the provider remains unavailable until its server-side
credentials and account configuration are supplied.

## Request and data flow

```mermaid
flowchart LR
  Browser["React storefront"] -->|relative /api requests + cookies| Vite["Vite dev server"]
  Vite -->|proxy /api and /uploads| Express["Express API"]
  Browser -->|production requests| Express
  Express --> Validate["Validate input and session"]
  Validate --> Logic["Catalogue, cart, checkout, order or admin logic"]
  Logic --> SQLite["SQLite database"]
  Logic --> Providers["Optional email, payment and image providers"]
  SQLite --> Express
  Providers --> Express
  Express -->|JSON, no-store| Browser
```

In development, `npm run dev` starts the API on port `4000` and Vite on port
`3000`. Vite proxies `/api` and `/uploads` to Express. In production, Express
serves `client/dist` and handles the API and uploaded media.

The browser can submit requested product IDs, quantities, addresses, coupons,
and payment choices. The server remains authoritative: it validates requests,
reloads current product prices and stock, calculates order totals, checks
ownership, and performs protected state changes.

## Code map

```text
client/
  src/main.jsx                 React entry point and router
  src/store.jsx                Store pages, shared state and admin UI
  src/bakery/                  Product details, checkout, order lookup and admin operations
  src/*.css                    Storefront, admin, responsive and feature styles
  vite.config.mjs              Vite configuration and API/media proxies
server/
  index.mjs                    Express routes, middleware and commerce workflows
  database.mjs                 SQLite schema, startup upgrades and row mapping
  auth.mjs                     Session-cookie issuance and authorization guards
  passwords.mjs                Password hashing and legacy-hash upgrades
  providers.mjs                Cloudinary, Razorpay and Resend adapters
  bakery-schema.mjs             Bakery settings, inventory and domain helpers
  bakery-routes.mjs             Delivery, fulfilment, backup and operations routes
  search.mjs                   Catalogue search and ranking
  notifications.mjs             Persistent order notifications
scripts/
  create-admin.mjs             Create or reset the owner account
public/store/                  Public storefront images
data/                           Local SQLite database, uploads and dev secret
tests/
  unit/                         Domain and validation tests
  integration/                  API tests using temporary SQLite databases
db/migrations/                  Historical PostgreSQL prototype migrations; inactive
src/app/, src/modules/          Historical Next.js prototype; inactive
```

The active database schema and its safe startup upgrades are in
`server/database.mjs`. The SQL files under `db/migrations/` do not configure or
migrate the active SQLite database.

## Data ownership

| Data | Stored in | Important rule |
| --- | --- | --- |
| Users and addresses | `users`, `addresses` | The server checks account state and resource ownership |
| Products and taxonomy | `products`, `categories`, `subcategories` | Only published products are shown to shoppers |
| Signed-in baskets | `carts`, `cart_items` | Product prices and stock are rechecked by the server |
| Guest baskets | `guest_cart_sessions`, `guest_cart_items` | A random cookie token is represented by a SHA-256 hash in SQLite |
| Wishlists | Server-side wishlist tables plus a browser display cache | The cache is not an authentication credential |
| Orders | `orders`, `order_items` | Item details and delivery address are immutable order-time snapshots |
| Store configuration | `store_settings` | Delivery, tax, payment, policies and contact settings are controlled by the store |
| Promotions and reviews | `coupons`, `reviews` | Coupon eligibility and review moderation are checked server-side |
| Support and operations | Contact messages, customer requests, audit and notification tables | Admin access is required for management actions |
| Password recovery | Reset and verification tables | Only token hashes are persisted; tokens expire and are single-use |

Amounts are stored as integer minor units in INR (paise). The server creates
the authoritative quote and order totals; browser-rendered totals are for
display only.

## Authentication and cookies

Customer and administrator sessions use the same signed cookie,
`friends_bakery_session`. The cookie is HTTP-only, SameSite=Lax, valid for up to
seven days, and marked Secure in production. The browser does not read or store
the session token; `client/src/api.js` includes credentials with requests.

For each protected request, the server verifies the signature, reloads the
active user, checks the authentication version, and applies the route’s role
and ownership rules. The UI can hide links, but it does not grant permission.

Guest basket and order-lookup cookies are separate from the signed-in session.
The guest basket cookie lasts up to 30 days and is merged into the customer
basket at sign-in. See the README’s
[cookie and session details](../../README.md#first-party-cookies).

## Commerce workflows

### Product discovery

The storefront requests published products and merchandising groups from the
API. Search, filters, sorting, pagination, product options, ratings, and
availability are validated or calculated server-side. Product uploads use
local storage in development and require Cloudinary credentials in production.

### Cart and checkout

1. A shopper adds a published product and quantity; the API checks available
   stock and any required variant.
2. The API associates the cart with the signed-in user or the guest-cart
   cookie.
3. Checkout requests a fresh quote. The server loads current prices, applies
   an eligible coupon, calculates configured shipping and tax, and checks the
   delivery PIN code and time slot.
4. The server creates an order and reserves stock transactionally. COD orders
   are supported when enabled. Razorpay orders remain pending until payment
   is verified.

Checkout is blocked until shipping and tax settings are configured, even if a
configured charge is zero. Delivery regions and time slots are managed by the
store.

### Payment and fulfilment

The browser cannot mark an order paid. The API verifies Razorpay checkout
signatures and webhook signatures before changing payment state. COD collection
is recorded separately by staff. Order status and payment status are distinct.
Customer cancellation and return/refund requests follow the store’s rules and
may require staff review; recording an external refund does not initiate a
Razorpay refund.

## Configuration and local development

1. Use Node.js 20.19 or newer and npm.
2. Install dependencies with `npm ci`.
3. Copy `.env.example` to `.env.local` and set local values.
4. Run `npm run dev`.
5. Create the owner account with `npm run admin:create -- <email> <password> <name>`.
6. Add the real catalogue, prices, stock, images, delivery, tax, and payment
   settings in the admin UI. The seed command does not create sample products.

Keep database and provider credentials on the server. Production requires a
stable `JWT_SECRET`, HTTPS, a persistent SQLite path, and the provider
configuration needed by the enabled features. See the README’s
[configuration table](../../README.md#configuration).

## Verification commands

```bash
npm test
npm run lint
npm run build
npm run release:check
```

Integration tests use temporary databases and do not need real payment or
email credentials. A passing test/build suite is useful evidence, but it does
not replace production configuration, owner policy approval, backup testing,
or provider verification.

## Prototype boundary

The repository also contains a Next.js/Supabase-oriented prototype under
`src/`, `db/`, and `next.config.ts`. It is not launched by the standard
`npm run dev`, `npm run build`, or `npm start` scripts. Its PostgreSQL
migrations, routes, and Supabase assumptions must not be treated as active
storefront behavior. The root [README](../../README.md) is the source of truth
for supported runtime behavior.

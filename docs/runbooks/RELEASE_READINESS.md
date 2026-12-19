# Release Readiness Runbook

This runbook applies to the active React/Vite + Express + SQLite application.
It is a checklist, not a production-readiness certification.

## 1. Run automated checks

From the repository root:

```bash
npm run release:check
```

This runs the unit and integration tests, ESLint, a Vite production build, and
an audit of production dependencies. If a check fails, resolve it and rerun
the complete command before release.

The integration tests use temporary SQLite databases. Do not point automated
tests at the live database or provide real payment/email credentials.

## 2. Confirm deployment configuration

- [ ] `NODE_ENV=production`.
- [ ] `CLIENT_ORIGIN` is the exact deployed storefront origin.
- [ ] `PUBLIC_APP_URL` is the public HTTPS URL used in email links.
- [ ] `JWT_SECRET` is a stable secret of at least 32 characters and is stored
  in the hosting secret store.
- [ ] `SQLITE_DB_PATH` points to private, durable storage.
- [ ] The service runs one API instance with its local SQLite database. Do not
  run multiple writers against a shared network filesystem.
- [ ] HTTPS is enabled so Secure session cookies work.
- [ ] The deployed server can access the persistent database, upload directory,
  and backup directory with appropriately restricted permissions.
- [ ] `/api/health` returns `200` and does not expose secret values.

SQLite uses WAL mode. Use the application’s backup support or a SQLite-aware
backup method; a plain copy must account for the database’s WAL files. Restore
a backup in a staging environment before relying on it.

## 3. Configure identity and email

- [ ] Create the owner account with `npm run admin:create -- <email>
  <password> <name>`. There is no default admin password.
- [ ] Verify owner sign-in, regular-admin permissions, account deactivation,
  password changes, and session invalidation.
- [ ] Configure `RESEND_API_KEY` and a sender in `EMAIL_FROM_ADDRESS` that
  Resend has verified.
- [ ] Set `PUBLIC_APP_URL` so verification and reset links point to the
  deployed site.
- [ ] Test customer registration, email verification, and password recovery.
- [ ] Test admin password recovery. Production intentionally returns an error
  if email delivery is not configured; do not expose reset links to shoppers
  as a production workaround.
- [ ] Confirm reset and verification links expire and cannot be reused.

For local development only, admin reset links can be returned by the API
without an email provider. That fallback is disabled in production.

## 4. Configure the store before accepting orders

- [ ] Add approved products with accurate names, descriptions, categories,
  variants, images, prices, and stock. The seed command does not add demo
  products.
- [ ] Configure delivery zones, PIN codes, time slots, shipping charges, and
  the free-shipping threshold.
- [ ] Configure the approved tax rate and policy for the store.
- [ ] Decide whether COD is offered, then enable or disable it in store
  settings. COD is implemented but must match the owner’s policy.
- [ ] Review the shipping, returns, privacy, and terms text before publishing.
- [ ] Confirm contact details, public links, and customer-support handling.
- [ ] Configure Cloudinary before allowing production image uploads.
- [ ] Configure upload limits and moderation procedures for product media.

Checkout remains blocked until required delivery and tax settings exist. A
zero charge must still be explicitly configured.

## 5. Verify payment provider setup

- [ ] Configure Razorpay test credentials first and verify a successful test
  payment.
- [ ] Verify invalid signatures, duplicate webhooks, expired pending payments,
  and failed/cancelled checkout handling.
- [ ] Configure the webhook URL:
  `https://YOUR_DOMAIN/api/payments/razorpay/webhook`.
- [ ] Confirm captured-payment events are verified before an order becomes
  paid.
- [ ] Switch to production credentials only after merchant approval and
  successful test-environment verification.
- [ ] Confirm staff understand that recording a refund does not initiate one
  with Razorpay; refunds are completed externally.

## 6. Run customer and admin journeys

Test with staging data and provider test credentials:

1. Browse categories, search, filter, sort, open a product, select a variant,
   and add it to the cart.
2. Refresh a guest cart and confirm it persists; sign in and confirm valid
   guest items merge into the account cart.
3. Change cart quantities and coupon codes; confirm the displayed quote
   refreshes and the API recalculates the order amount.
4. Test delivery PIN-code serviceability, unavailable zones, time slots, and
   slot capacity.
5. Place a COD order when enabled and verify that payment remains due until
   staff records collection.
6. Place a Razorpay test order and verify payment only after a valid checkout
   signature or webhook.
7. Test a guest order lookup with the correct order number, email, and phone
   check.
8. Verify order ownership, address ownership, review eligibility, cancellation
   requests, and delivered-order return/refund requests.
9. Verify owner-only staff account management and regular-admin access limits.
10. Test product updates, inventory, promotions, banners, support messages,
    notifications, audit history, and backup/restore.

## 7. Check security and operations

- [ ] Private API responses use `Cache-Control: no-store`.
- [ ] Security headers are present on public and private routes.
- [ ] Session, guest-cart, and order-lookup cookies have the expected
  HTTP-only, SameSite, path, expiry, and production Secure settings.
- [ ] Customer and admin routes enforce authorization on the server.
- [ ] Logs and monitoring do not expose passwords, session/reset tokens,
  payment secrets, webhook signatures, or unnecessary customer data.
- [ ] Rate limits and monitoring are configured for the deployment. The
  application’s rate limiter is process-local; multi-instance deployments
  need shared rate-limit storage.
- [ ] Backups have an owner, schedule, retention policy, and a tested restore
  procedure.
- [ ] A rollback plan exists for application releases and database changes.

## 8. Known deployment limits

- SQLite is supported as a single-instance, local-file deployment; it is not
  configured for multi-instance writes.
- Production product uploads require Cloudinary.
- Customer email verification and password recovery require Resend.
- Online payments require Razorpay credentials and verified webhooks.
- SMS and WhatsApp notifications are not active.
- Courier label generation and tracking are not integrated; tracking details
  can be entered by staff.
- Refund execution is external to the application.
- Business policies, delivery regions, taxes, and support details must be
  approved by the store owner.

The SQL migrations under `db/migrations/` belong to a historical
PostgreSQL/Supabase prototype. They are not applied by the active SQLite
runtime. See [Application Architecture](../architecture/FOUNDATION.md) and
the [repository README](../../README.md) for the current system description.

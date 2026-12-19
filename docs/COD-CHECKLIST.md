# COD storefront guide

The active application is the React/Vite storefront and Express/SQLite API. New orders use cash on delivery. Online checkout is disabled. Historical orders remain visible.

## Run

Install a compatible current Node.js release, then run:

```sh
npm ci
npm run dev
```

Open http://localhost:3000. For a built deployment, run `npm run build` and `npm start`.

## Store setup

- Add real product images, categories, brands, variants, prices and stock in the admin dashboard.
- Configure delivery areas, PIN codes, fees, estimated delivery times, and optional area coordinates. Customers can enter a PIN manually or opt in to location lookup.
- Set store tax and COD availability in store settings. Confirm rates and policies with the store owner before launch.
- Configure the existing email provider for outgoing notifications and newsletters. Delivery depends on the provider configuration.
- Review the store's contact details, policies and promotional banners before publishing.

## COD operations

1. The customer selects an address, applies any eligible coupon and places a COD order.
2. The admin confirms the order and updates processing and shipping status.
3. The admin records delivery attempts and agent details. A failed attempt can be retried.
4. The admin records delivery and verifies cash collection separately. Delivered orders can remain payment-pending until collection is verified.
5. Returns, exchanges and refund requests appear in the admin workflow. Record refunds and customer communication according to the store's policy.

## Additional tools

- Search, catalogue filters, product comparison, reviews, recommendations and recently viewed products.
- Wishlist, cart, saved-for-later items, addresses, order history, invoice downloads and reorder.
- Customer profile pictures, newsletter preferences, referral rewards and loyalty points.
- Admin product and variant editing, stock history, coupons, banners, brand management, customer search and review moderation.
- Sales, orders, inventory, stock adjustments, customer purchases, best sellers and exchange reports with CSV exports.
- Support chat with periodic refresh, FAQs and contact information.

## Limitations

Saved-for-later and recently viewed data are browser-local. Support chat refreshes periodically. Gift cards are manually issued single-use vouchers for their full face value. Invoices download as HTML. Reports show bounded recent lists for orders, stock adjustments, customers, exchanges and best sellers. Delivery tracking depends on admin updates. Account and session features from the original application require separate verification before launch. Live email delivery and a complete production checkout have not been verified.

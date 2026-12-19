# Storefront update

The active application uses the Vite React storefront and the Express SQLite API. The archive also contains a separate Next.js implementation, which remains in `src/`.

## Run locally

Use a current Node.js release compatible with the package lockfile, then run

```sh
npm ci
npm run dev
```

Open http://localhost:3000. The API runs on port 4000. If either port is in use, choose alternatives with `API_PORT=4100 WEB_PORT=3100 npm run dev` and open http://localhost:3100. To serve the built storefront from the API, run `npm run build` followed by `npm start`.

## What changed

- Added a responsive marketplace landing page, original bakery illustrations, category tiles and product shelves.
- Improved account navigation, mobile search, catalogue controls and price display.
- Product pages now load by slug even when the product is outside the first catalogue page.
- Added keyboard-accessible search suggestions, shareable catalogue filters, mobile filter controls, product comparison, quantity selection and delivery PIN checks.
- Added basket recommendations and buy-again actions using current product availability.
- Added optional, browser-only recently viewed products. The preference is available in the footer. Turning it off clears history.
- The supplied product record contained an unrelated document in its photo slot. The storefront uses a cake illustration until the store replaces that photo.

## Store setup

Use the existing administration dashboard to add real product photos, categories, prices, stock, delivery zones and time slots. Confirm delivery fees, tax rates, policies and cash-on-delivery availability with the store owner.

New orders use cash on delivery. See [the COD storefront guide](COD-CHECKLIST.md) for current setup and limitations. Transactional email requires the store's provider configuration. The existing archive contains only one published product, so additional catalogue content is needed to populate more shelves.

## Verification

The production build and lint pass. The existing integration test run could not reach its locally started API in the restricted execution environment. Full end-to-end checkout and live provider behavior remain unverified.

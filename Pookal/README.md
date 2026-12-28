# Pookal · multi-page edition

A responsive wholesale flower store for buyers and a role-restricted desk for staff. One TypeScript project serves both screens and the JSON API. The storefront uses React with the Next.js App Router conventions through Vinext on a Cloudflare Worker. D1 stores the catalogue, staff and orders. R2 holds uploaded images.

**This release starts in test mode.** The flower photos, prices, delivery charges and Chennai PIN distances are illustrative. No customer account or real payment is needed for the walkthrough. Use fictional details only.

## Run locally

Use Node.js 24 LTS and npm. Open the extracted project folder in VS Code. Run these commands from the folder containing package.json. In Windows PowerShell, use npm.cmd if script execution is restricted.

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run db:init
npm run dev
```

The first build creates the local Worker configuration. Run db:init only once on an empty local database. For subsequent sessions run npm run dev. Open the loopback URL printed by the terminal, normally http://localhost:5173. Local data lives under .wrangler/state. It is separate from the hosted store. The portable development server simulates staff sign-in on loopback. The built Worker does not simulate sign-in.

## Walk through a purchase

1. Choose **Shop Now** or **Explore Categories** from the homepage. Search, filter by stock and price, or open a product. Buy Now uses only the chosen flower. Add to cart keeps a multi-item basket on this device.
2. For a sample order choose 2 kg of marigolds at ₹120 per kg and base delivery of ₹60. A fresh sample store shows a total of ₹300. Test PIN 600042 is within 40 km. PIN 600048 is outside.
3. Choose **Proceed to checkout**, enter fictional contact and delivery details and continue to payment. Review the final total, then choose **Place test order**. This records a test order and reduces available inventory.
4. Open the confirmation, download the basic text invoice or follow Track order. This is an order receipt, not a tax invoice. A guest receipt requires both the order ID and a separate device key. Clearing site data loses that key. Pre-upgrade orders remain available to authorised staff. Their original guest receipts lack the new key.
5. Open /admin/dashboard from the footer. Update status in Orders, then check /orders. Status refreshes on the detail page. Choose Daily inventory to edit multiple rows and publish them together.

## Routes

| Area | Pages |
| --- | --- |
| Browse | /, /shop, /shop/[slug], /categories, /categories/[slug] |
| Order | /cart, /checkout, /payment, /order-success, /order-failed |
| History | /orders, /orders/[id], /track-order |
| Information | /about, /contact, /faq, /terms, /privacy-policy, /shipping-policy, /refund-policy |
| Staff | /admin/login, /admin/dashboard, /admin/products, /admin/products/new, /admin/products/[id]/edit, /admin/categories, /admin/inventory |
| Operations | /admin/orders, /admin/orders/[id], /admin/customers, /admin/payments, /admin/delivery, /admin/cart-settings, /admin/coupons, /admin/staff, /admin/reports, /admin/settings, /admin/activity-logs |

## Daily operation

Keep the hosted site owner-private during setup. The first signed-in account to load an empty staff table becomes Owner. For a fresh deployment, configure OWNER_EMAIL before access to restrict bootstrap to that address. This variable does not transfer an existing owner role. Confirm the owner under Staff before granting any other site access.

| Role | Permissions |
| --- | --- |
| Owner | Catalogue, fulfilment, delivery and bag rules, staff grants |
| Manager | Products, categories, inventory, orders, delivery, coupons and reports |
| Inventory | Price, quantity, low-stock level and visibility |
| Orders | Buyer contact details, payment checks and fulfilment |

The hosted identity comes from the trusted Sites sign-in layer. Staff email grants do not automatically change private site visibility. On another host, replace lib/access.ts with verified identity middleware before exposing routes. Never accept client-supplied identity headers on a standalone public Worker.

At opening time, pause orders in Settings if needed. Enter **available** stock excluding existing holds, check every price, then resume. Prices persist until staff change them. Settings accepts one PIN and distance per line, for example `600042 24`. The server checks the configured distance against the inclusive radius. This is a staff-maintained service area, not GPS routing. The base fee plus the distance rate applies unless the discounted subtotal qualifies for free delivery. The shop supports one active public percentage coupon. Leave both time fields blank for all-day orders. Times use IST. For COD orders, only mark Delivered after collecting payment. Weights and rupees use whole numbers.

## Architecture

```mermaid
flowchart TD
 Store[Customer routes] --> API[Worker API]
 Desk[Staff routes] --> API
 API --> DB[(D1)]
 API --> Photos[R2]
 API --> Gateway[Zoho Payments]
 Gateway -->|Signed event| API
```

| Module | Responsibility |
| --- | --- |
| app/**/page.tsx | Individual App Router pages with metadata |
| app/ui/Store.tsx | Shared cart and catalogue state, responsive navigation and footer |
| app/ui/Flowers.tsx | Catalogue, categories, product gallery and quantity controls |
| app/ui/Purchase.tsx | Cart, delivery, payment, invoices and tracking |
| app/ui/Admin.tsx and Inventory.tsx | Staff sidebar, reports, product editor, pricing and settings |
| app/api/market and app/api/image | Server-side actions and image storage |
| lib/market.ts | Shared schemas, pricing, cart rules and service area |
| lib/access.ts, zoho.ts, webhook.ts | Identity, provider adapter and signature verification |
| db/schema.ts and drizzle | D1 schema, indexes and ordered migrations |
| tests | Node test runner with SQLite and mock provider bindings |

## API and reservation lifecycle

GET /api/market loads visible products, sales ranking, settings and current revision. Add ?desk=1 for data permitted to the signed-in role. Staff reports cover up to 500 recent orders. Activity shows the last 150 staff events. The storefront refreshes every 30 seconds. POST /api/image accepts compressed WebP from owners or managers. Keep photos public-safe.

POST /api/market expects same-origin JSON with an action. Currency uses whole INR, weights use whole kilograms.

| Action | Inputs |
| --- | --- |
| checkout | id and key as independent random UUIDs, cart keyed by product ID, total, revision, name, phone, address, pin, optional email, instructions, method and coupon |
| track, simulate | id and device key. Simulation is restricted to demo orders in test mode |
| advance | Staff submit order id and current status. Only the next transition is accepted |
| product, bulk, settings | Current revision plus product, products array or settings |
| staff | Owner supplies email and role, including Remove |

The server recalculates the quote. A conditional catalogue revision update and order insert run in one D1 transaction. A conflict rolls back the whole change. Order lines retain historical prices. Retry with the same order ID and key to avoid a duplicate. Pending holds default to ten minutes. Receipt checks and catalogue reads reconcile expired reservations, up to five per read. In a quiet store cleanup can run later. Unverified online payments retain stock until provider reconciliation. Before increasing volume, add a scheduled sweep and move large catalogues to indexed product rows.

## Payments and launch checklist

1. Keep PAYMENTS unset for the demo. Test orders change stock. Before launch use a clean production database or reconcile test stock and records. Use distinct production and development credentials.
2. See .env.example for variable names. Complete Zoho Payments India onboarding. Configure Worker secrets ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN and ZOHO_ACCOUNT_ID with payment-link create, read and cancel permissions. Configure PAYMENTS as zoho only after validating the account. Never commit tokens or expose them as public frontend variables.
3. For a publicly reachable merchant endpoint set ZOHO_WEBHOOK_SECRET and register POST /api/market for payment_link.paid. The private preview cannot receive external callbacks. Verify the signature and provider flow with real merchant sandbox events before launch. The adapter uses [Zoho hosted payment links](https://www.zoho.com/in/payments/api/v1/payment-links/). It checks the provider reference, link ID, currency, status and paid amount server-side. Returning to the shop alone cannot confirm payment. Provider credentials and live settlement were unavailable during development. Verify outbound connectivity, redirect, abandoned link cancellation, failed payment and refunds with the merchant before taking orders. Refund handling remains manual.
4. Replace sample items, distances, fee and limits. Add the merchant's verified trading details, support contact, privacy, terms, shipping and refund policies. Set data retention, backups, monitoring and rate limits before opening guest checkout. Confirm staff access and test on actual iOS and Android devices.
5. Keep the deployment private until these checks pass. The included hosting manifest targets the original private project. Assign a fresh project ID and DB/BUCKET bindings for another deployment. Never use the local mock authentication in production.

## Maintenance

Run npm test and npm run typecheck before each release. The tests use Node SQLite and mocked Zoho responses. Run npm run build to create the production Worker. For a schema change, update db/schema.ts, run npm run db:generate, review the SQL, and apply only the new migration to existing databases. Never edit applied migrations. Back up the database before a release.

For a future native client, introduce versioned API routes with a verified mobile identity and token flow. Reuse the pricing, reservation and fulfilment rules. For larger catalogues, move products into indexed rows and paginate order history.

## Deployment, costs and troubleshooting

- Build with npm run build. The hosted version uses the Sites Worker manifest with D1 and R2 bindings. Keep site access private until merchant approval. For an existing v1 database apply only drizzle/0002_activity.sql. A fresh local setup uses npm run db:init once. The hosted publishing workflow applies pending migrations.
- Budget target for a small shop is ₹0 monthly infrastructure while within applicable free quotas. Allow roughly ₹550–₹1,000 per year for a .in domain, plus tax, gateway charges and any hosting or storage overages. These are planning estimates, not a provider quote.
- A missing table means the local migration has not been applied to the current state directory. A conflict means another stock change or order committed. Refresh and reapply the edit. If a buyer sees no receipt, use the original browser or contact authorised order staff.
- Admin access requires a permitted identity and site access. Use the local development sign-in only on loopback. Do not deploy the development server. For a different host, implement identity verification before opening the API.
- The included imagery and sample delivery data support a demonstration. Configure the merchant contact fields and review the sample policy pages before launch. Reviews are omitted until genuine reviews are supplied. Best sellers appear when qualifying order data exists.

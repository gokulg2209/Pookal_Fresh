# Pookal payment developer handover

This guide describes the checkout and payment behavior in the current source. It is intended for the developer who will own the next payment integration change. Read the implementation before changing it: this repository already has a Zoho Payments adapter, while the selected provider and approved live configuration for the next work still need to be confirmed.

## 1. Project overview

Pookal is a wholesale flower marketplace. Customers buy flower products by whole kilograms and can check out as guests. Staff manage the catalogue, daily stock and prices, delivery configuration, orders, and reports in a separate admin experience.

The application uses React and TypeScript with Vinext's Next.js-compatible App Router, Vite, and Cloudflare Workers. Route pages and HTTP handlers are under `app/`; shared UI is under `app/ui/`; commerce and validation logic is under `lib/`. The Worker entry point is `worker/index.ts`.

Cloudflare D1 is the source of truth. The catalogue is a revisioned JSON document in `catalog`; orders are individual rows whose complete order object is JSON in `orders.body`. R2 stores optimized product image bytes behind the Worker image route; checkout does not upload images or store image bytes. Worker bindings are `DB` and `BUCKET`.

Admin authentication is Cloudflare Access JWT validation through `lib/identity.ts`, followed by a staff role lookup in D1 through `lib/access.ts`. Local authentication is a development-only opt-in. Customer checkout is guest checkout and does not use customer accounts, passwords, OTP, SMS, or customer authentication providers. Guest order access uses a random per-order key held on the checkout device.

## 2. Project structure and payment-related files

| File or directory | Responsibility |
| --- | --- |
| `app/cart/page.tsx` | App Router wrapper for the cart. |
| `app/checkout/page.tsx` | App Router wrapper for guest delivery details and delivery-slot selection. |
| `app/payment/page.tsx` | App Router wrapper for order review and the existing payment handoff. `/payment?id=...` is also the provider return URL target. |
| `app/order-success/page.tsx` | Loads the device-authorized order and displays confirmation when the order is in a completed/paid state. |
| `app/order-failed/page.tsx` | Shows a payment-incomplete message and links the customer to check the order. It does not itself cancel or release an order. |
| `app/orders/page.tsx` | Guest order list based on IDs and access keys saved on the current device. |
| `app/orders/[id]/page.tsx` | Guest order detail route. The route ID alone does not authorize order access. |
| `app/track-order/page.tsx` | Manual guest tracking screen; the order ID must be paired with the device-held access key in the API request. |
| `app/ui/Purchase.tsx` | `CartPage`, `Checkout`, `Payment`, `Orders`, `OrderDetails`, `Track`, `Failed`, `OrderSummary`, and the browser-side checkout state. It creates checkout UUIDs and access keys, checks revised prices, posts checkout, redirects to the payment URL, and polls/tracks order state. Its `invoice()` helper currently creates a plain text download, not a PDF invoice. |
| `app/ui/Store.tsx` | Shared storefront state and API loading. The `api` helper is in `app/ui/shared.tsx`. The store refreshes catalogue state without replacing the customer's cart. |
| `app/ui/shared.tsx` | Shared `api<T>()` JSON POST helper used by the purchase UI. |
| `app/api/market/route.ts` | Current public catalogue, checkout, order tracking, payment reconciliation/webhook, and staff market API. There is no separate `/api/payment` route. |
| `lib/market.ts` | Zod input schemas, `Order` and market types, `quote()`, `delivery()`, delivery calendar and status helpers. Treat its server-side `quote()` as authoritative. |
| `lib/zoho.ts` | Existing Zoho Payments payment-link client. Its `PAYMENTS` mode check determines demo versus Zoho behavior. |
| `lib/webhook.ts` | Existing Zoho webhook signature/reference validation. |
| `lib/access.ts`, `lib/identity.ts`, `lib/local-auth.ts` | Admin identity, Cloudflare Access JWT checks, and local-only auth guard. |
| `lib/scheduled-pricing.ts` | Due-price activation. Checkout/API reads reconcile due prices before the order quote; the Worker also exports a `scheduled()` handler. |
| `worker/index.ts` | Cloudflare Worker entry point and domain routing. It delegates HTTP requests to Vinext and exports the scheduled pricing event handler. |
| `db/schema.ts` | Drizzle definitions for D1 tables. `orders.body` is text JSON; there is no payment table. |
| `drizzle/0000_light_bullseye.sql`–`0007_price_schedules.sql` | Additive schema history, summarized in section 6. |
| `tests/api.test.mjs` | API-level tests for Zoho link validation, webhook signature verification, guest order access, reservation/release, and related behavior. |
| `tests/e2e/guest.spec.ts`, `cart.spec.ts`, `inventory.spec.ts` | Browser coverage for guest checkout/tracking, cart behavior, and catalogue/stock synchronization. |

The four customer-facing checkout steps are Cart, Delivery details, Payment, and Confirmation. The checkout form state lives in the active document while moving between checkout and payment; a hard reload before the order is created loses unsaved form state. Guest profile persistence is separate and only happens when the customer opts in.

## 3. Local development setup

### Prerequisites

- Node.js `>=22.13.0` and npm.
- A local checkout of this repository.
- Chromium for Playwright browser runs if those are needed.

### Windows Git Bash setup

From the project root:

```sh
npm ci
cp .dev.vars.example .dev.vars
npm run db:local:init
npm run dev
```

The storefront is served at `http://127.0.0.1:5173/` in the normal dev setup. Admin routes are under `/admin`. Playwright uses a disposable project copy, local D1/R2 emulators, and loopback port `5174`; it does not use the normal `.wrangler/state` database.

`.dev.vars.example` contains local-only examples, not real credentials. It opts into:

```dotenv
LOCAL_DEV_AUTH=true
LOCAL_DEV_AUTH_EMAIL=owner@local.test
LOCAL_DEV_AUTH_ROLE=Owner
PAYMENTS=demo
LOCAL_DEMO_CHECKOUT=true
```

Keep `.dev.vars` untracked and do not put provider secrets there. `PAYMENTS=demo` and `LOCAL_DEMO_CHECKOUT=true` allow demo checkout only on `localhost`, `127.0.0.1`, or `::1`; the saved shop-open setting, delivery rules, stock, order limits, and checkout validation still apply. Demo checkout does not contact a provider or represent a real payment/delivery. With `PAYMENTS=demo`, checkout stays paused on non-loopback hosts. In current source, the only non-demo selector recognized is the literal `PAYMENTS=zoho`.

Database setup uses local commands:

```sh
npm run db:local:init
npm run db:local:tables
```

`db:local:init` applies local migrations and the local seed. Do not use `db:remote:*` for local development. Never reset the user's local D1 just to run payment tests; use the existing disposable E2E/SQLite fixtures.

Useful checks:

```sh
npm run typecheck
npm test
npm run test:e2e
npm run test:visual
npm run deploy:check
```

`npm run deploy:check` builds and runs `wrangler deploy --dry-run`; it is not a deployment. Payment tests should stub provider HTTP calls and use fake credentials. Do not make real payment requests from tests.

## 4. Customer checkout flow

```mermaid
flowchart TD
  A[Customer selects products] --> B[Cart in browser storage]
  B --> C[Catalogue refresh updates visible product facts]
  C --> D{Price changed?}
  D -- yes --> E[Explain old and current price; customer accepts]
  D -- no --> F[Checkout details]
  E --> F
  F --> G[Validate address, mobile, PIN and delivery choice]
  G --> H[Review order and choose Online or eligible COD]
  H --> I[POST /api/market action checkout]
  I --> J[Server revalidates revision, products, amounts, coupon, delivery and slot]
  J --> K[Atomic D1 catalogue stock reservation + order insert + inventory history]
  K --> L{Payment mode and method}
  L -- local demo --> M[Client invokes guarded simulate action]
  L -- COD --> N[Order starts Accepted; no gateway call]
  L -- Online live --> O[Existing Zoho payment-link creation]
  O --> P[Customer follows returned provider URL]
  P --> Q[Provider returns to /payment?id=order UUID]
  Q --> R[Device key authorizes track; server checks provider state]
  O -. signed event .-> S[POST /api/market webhook branch]
  S --> R
  R --> T{Verified exact amount paid?}
  T -- yes --> U[Order status Paid]
  T -- not paid/pending --> V[Keep Pending and reconcile later]
  T -- expired/cancelled with zero paid --> W[Cancel order and release reserved stock]
  U --> X[Order success and device-specific tracking]
  N --> X
```

### Flow details

1. Product quantities are whole kilograms. Cart state and a price snapshot are kept in browser storage. Visible catalogue refreshes preserve the cart. A stale price is shown as a change and checkout remains blocked until the customer accepts the revised price. A stock/availability change is not silently applied; the customer receives an unavailable/quantity correction message.
2. Checkout collects name, normalized Indian mobile, optional email/business name, structured address, six-digit PIN, optional instructions, and (if scheduling is enabled) a delivery date and slot. Guest details are only persisted to local storage after explicit opt-in. No customer account or OTP is created.
3. The client calls `quote()` for display, but sends its `total`, `cart`, `coupon`, `revision`, and delivery data only as claims. `POST /api/market` runs the server quote again using the current catalogue. It checks shop ordering state/hours, whole-kilogram product constraints, stock, minimum/maximum merchandise value and total weight, delivery serviceability, coupon and slot availability. A mismatch rejects the request.
4. The server calculates merchandise lines and total in whole rupees. Coupon discount is applied once. Delivery is computed from the selected service PIN and current settings; a missing/unsupported PIN fails. The checkout request has a client-generated order UUID and random device access key. Reusing the same UUID with the same key returns the already-created receipt; using a different key for that UUID is denied.
5. Before calling the provider, the server atomically decrements available stock, writes inventory reservation movements, and inserts the order snapshot in D1. Scheduled-slot capacity is derived from non-cancelled orders by delivery date and slot ID; the catalogue revision compare-and-swap prevents two concurrent checkout writers from committing against the same capacity snapshot. There is no separate slot-counter table.
6. Online real-mode orders start as `Pending`. The current Zoho adapter creates a payment link after the D1 reservation. COD, when enabled, starts as `Accepted` and does not call the gateway. Local demo is also represented as `Pending` initially and then uses the guarded local-only `simulate` action to become `Paid`.
7. The existing Zoho return URL goes to `/payment?id=<order UUID>`. The ID is not authorization. The browser's order access key is sent in a same-origin POST action `track`; the server reconciles with the provider before returning a receipt. A signed Zoho event also triggers this same server-side reconciliation. The application does not trust a browser query parameter or callback payload to mark an order paid.
8. `order-success` and `order-failed` are display routes. The failed page does not itself mutate order state. A pending order with a stored payment URL can be opened again from the payment screen. There is no general retry mechanism that recreates a provider link after its initial creation failed; duplicate checkout with the same UUID/key returns the existing order receipt, which may have no URL. That gap must be handled deliberately by a payment integration.

## 5. API reference

All application API handlers are in `app/api/market/route.ts`; there is no separate payment API route. JSON responses are `Cache-Control: private, no-store`. Errors normally have the shape `{ "error": "..." }`. Input parsing is Zod-backed; invalid input currently returns an error response, generally HTTP 400.

### `GET /api/market`

- **Purpose:** Public catalogue/settings/calendar read. No customer account is required.
- **Authentication:** Public read. The public branch removes hidden/archived products and hidden categories and removes catalogue drafts. This does not return private order data.
- **Response:** Market document with `products`, `categories`, `settings`, `calendar`, `revision`, `refreshed`, `demo`, `orders`, `staff`, `events`, and `popularity` fields as applicable. Public reads do not expose order keys, addresses, or payment credentials.
- **Payment behavior:** Before serving market reads, the route reconciles up to five expired pending orders. A provider outage is logged as a pending-order review warning in that best-effort read path. All market GETs also reconcile due scheduled prices before reading.
- **Errors:** `503 {error}` if scheduled-price reconciliation itself cannot complete; this is distinct from provider reconciliation failures, which are caught per expired order.

### `POST /api/market` — guest checkout

- **Purpose:** Validate and create a guest order, reserve stock/slot capacity, and (in live Zoho mode for Online) create a provider payment link.
- **Authentication:** No customer login. Requires JSON content type and exact same-origin `Origin` header. This request is not the webhook route.
- **Request body:**

```json
{
  "action": "checkout",
  "id": "6e626fb3-2d7e-4f50-a912-a2f1d7724370",
  "key": "3a4c4691-523f-4b22-9368-6a15fa1f2a52",
  "revision": 42,
  "cart": { "biz-fragrant-jasmine": 2 },
  "total": 510,
  "coupon": "WHOLESALE10",
  "method": "Online",
  "name": "Example Buyer",
  "phone": "+91 98765 43210",
  "email": "buyer@example.invalid",
  "address": "12 Sample Street, Market Area, Chennai, Tamil Nadu",
  "pin": "600001",
  "instructions": "Call on arrival",
  "form": {
    "house": "12",
    "street": "Sample Street",
    "locality": "Market Area",
    "city": "Chennai",
    "state": "Tamil Nadu",
    "business": "Example Flower Shop"
  },
  "deliveryDate": "2031-05-14",
  "slotId": "63ad08a6-1480-49f3-a91b-99d2f1e750b5"
}
```

The example data is fictional and is not a configured test fixture. `deliveryDate` and `slotId` are optional only when scheduling is disabled. `method` is optional and defaults through the client to `Online`; accepted values are `Online` and `COD`.

- **Validation:** `id` and `key` must be UUIDs; product IDs must match the existing lowercase stable-ID pattern; cart quantities must be positive integers; customer mobile is normalized and must resolve to a 10-digit Indian number beginning 6–9; address length is 6–500; PIN is six digits; name/form fields are bounded; total is integer rupees within the checkout schema maximum; revision must be an integer. Server quote and all settings/stock rules are rechecked.
- **Success response:** A safe receipt object with order fields such as `id`, `name`, `business`, `address`, `pin`, `instructions`, `lines` (`id`, snapshot `name`, snapshot `price`, `kg`), `total`, `fee`, `discount`, optional delivery date/slot fields, `method`, `status`, `demo`, `created`, `expires`, `eta`, and, when a live online payment link exists, `url`. `receipt()` removes `phone`, `email`, `key`, and internal `link` from the JSON response. `url` is deliberately returned for the browser handoff; the customer key is not.
- **Errors:** 400 for schema/business validation; 403 when ordering is paused or a guarded operation is denied; 409 for stale catalogue revision, capacity/slot conflict, or current data mismatch; 503 when the current provider link call fails. Important: on payment-link failure, the order and stock reservation have already been written. The error says the hold will expire in 10 minutes, while the actual expiry uses configured `settings.hold` (default fallback 10). Retrying must use the same order UUID and key.

### `POST /api/market` — device-authorized order tracking/reconciliation

- **Purpose:** The client uses this to fetch an order, check payment status, and reconcile a pending payment. It is also what `/payment?id=...`, guest order lists, and order detail polling call.
- **Authentication:** JSON content type and same-origin `Origin`; body must include the exact device key. Order UUID alone, phone, name, or sequential/prefix reference cannot authorize a customer read.
- **Request body:**

```json
{
  "action": "track",
  "id": "6e626fb3-2d7e-4f50-a912-a2f1d7724370",
  "key": "3a4c4691-523f-4b22-9368-6a15fa1f2a52"
}
```

- **Success:** Safe receipt as above, without phone/email/key/internal provider link.
- **Errors:** 403 if key does not match; 404 if order ID is absent; 503 if live provider state cannot be fetched. A live Pending online order may return a refreshed `url`.
- **Related actions:** `simulate` can mark a demo Pending order Paid only while demo mode is active and local checkout is explicitly allowed. `advance` is a staff order transition requiring Owner, Manager, or Orders role and the caller's expected current status. Neither is a gateway webhook or general customer payment API.

### `POST /api/market` — current Zoho webhook

- **Purpose:** The webhook uses the same route but enters a special branch when `x-zoho-webhook-signature` is present. It reads the raw body, validates HMAC-SHA256 using `ZOHO_WEBHOOK_SECRET`, parses `event_object.payment_links.reference_id`, maps it to the UUID, then re-reads current provider state through the Zoho adapter and reconciles the order.
- **Authentication:** Zoho-specific signature; this branch intentionally does not require a browser Origin header. The signature is over `${t}.${rawBody}` where `t` and `v` are parsed from `t=<digits>,v=<64 hex>`. It rejects missing/invalid signatures with 403.
- **Request body:** Provider-defined JSON. The current code only uses the signed `event_object.payment_links.reference_id` to locate the order; it does not trust the callback's amount as payment evidence.
- **Success:** `{ "ok": true }` for valid signatures, including a valid reference that no longer resolves to a live order.
- **Important limitation:** The current handler has no stored event-ID deduplication ledger and does not enforce an age window on the signature timestamp. The pending-order guard and compare-and-swap order update make normal repeated reconciliation state-safe, but a new provider integration should explicitly specify and test replay/duplicate handling from the provider's official webhook contract.

### Other existing market API shapes relevant to the payment developer

| Method and URL | Authentication and response |
| --- | --- |
| `GET /api/market?desk=1&detail=<uuid>` | Admin order detail; requires an authorized Owner, Manager, or Orders role. The response removes `key`, provider `url`, and internal provider `link`. Use this for staff views, not customer payment verification. |
| `GET /api/market?desk=1&reference=<prefix>` | Admin order lookup by UUID prefix; Orders-capable staff only. Returns matching IDs in the current demo/live mode, not order authorization. |
| `GET /api/market?desk=1&dashboard=1` | Role-filtered dashboard summary. Not a payment callback/verification interface. |
| `POST /api/image` | Authenticated, same-origin product image upload; unrelated to payments. Product bytes go to R2. |

## 6. Database structure and order/payment state

There are no relational payment tables or foreign keys. `orders.body` is the persisted JSON order snapshot. D1 schema is defined in `db/schema.ts` and migrations are additive:

| Migration | Relevant change |
| --- | --- |
| `0000_light_bullseye.sql` | Creates `catalog(id, revision, body)`, `orders(id, created, body)`, and `staff(email, role)`. |
| `0001_orders_index.sql` | Adds order date and expired-Pending indexes. |
| `0002_activity.sql` | Adds `events` audit history. |
| `0003_inventory_history.sql` | Adds stock movement history, including order reservation and release movements. |
| `0004_product_images.sql` | Adds image lifecycle references; no image bytes in D1. |
| `0005_image_cleanup_lock.sql` | Adds image cleanup lock and catalogue revision trigger. |
| `0006_product_price_history.sql` | Adds price change history. It is not a payment ledger. |
| `0007_price_schedules.sql` | Adds scheduled product price records. It is not a payment schedule. |

### Order JSON fields

`Order` is defined in `lib/market.ts`. The object includes the validated guest/address fields (`name`, normalized `phone`, optional `email`, `address`, `pin`, optional `instructions`), quote result (`lines`, `total`, `fee`, `discount`), and additional snapshot/state fields:

- `lines[]`: `{ id, name, price, kg }`. `price` is the authoritative rupee price snapshot at order creation; do not reprice old orders after current/scheduled product prices change.
- `id`: UUID, same as `orders.id`.
- `status`: existing string status (see below).
- `method`: `Online` or `COD` when provided.
- `demo`: whether the order was created in demo mode; reporting and staff views separate demo/live orders.
- `created`, `expires`: epoch milliseconds.
- `deliveryDate`, `slotId`, `slotLabel`: optional schedule snapshot.
- `coupon`, `business`, `eta`: optional/operational snapshot fields.
- `key`: random guest order access key. Stored in the D1 order JSON, never returned by `receipt()`, and kept in browser local storage on the placing device.
- `link`: current provider payment-link identifier in the live Zoho implementation.
- `url`: provider payment link URL, used by the customer browser. This is not an authorization key.

There is no separate `paymentStatus`, `paidAt`, `refundStatus`, gateway transaction table, attempt history, or webhook event table. Payment state is currently inferred from the shared `status`, `method`, `demo`, and provider-link fields. Treat that as an existing limitation rather than assuming fields exist.

### Order statuses

Existing operational stages in `lib/market.ts` are `Paid`, `Accepted`, `Packed`, `Dispatched`, and `Delivered`; `Pending` and `Cancelled` are also used by checkout/reconciliation. Online live checkout starts `Pending`; verified full payment changes it to `Paid`. COD starts at `Accepted` and has no online gateway payment. Staff may advance through supported stages with a revision/status guard. Do not invent additional transitions without updating the model, reporting, admin UI, tests, and release plan. There is no distinct persisted `Failed` status: provider cancellation/expiry with zero paid amount results in `Cancelled`.

### Stock and slot reservations/reconciliation

Checkout re-reads the revisioned catalogue and calculates a new bill. `save(m, revision)` updates the catalogue only if the expected revision matches; a stale revision writes NULL to a NOT NULL column inside a D1 batch, causing the batch to roll back. The successful D1 batch contains the catalogue stock reduction, order insertion, and `inventory_history` reservation rows. Existing order-line snapshots and order UUID are then used for idempotent retries.

Delivery capacity is calculated from orders grouped by `deliveryDate + slotId`, excluding `Cancelled`. Pending online orders consume capacity. Reservation/release operations also advance the catalogue revision in a D1 batch, so competing writers cannot reserve from the same accepted revision. There is no separate slot counter or slot reservation table. A release changes the order from Pending to Cancelled and restores stock with release history; the pending status check and conditional old-body write prevent a normal duplicate release.

`reconcile()` in `app/api/market/route.ts` is the current payment reconciliation function. It only processes Pending orders. Demo pending orders release after expiry. A live online order with a payment link is queried at Zoho; after hold expiry, an active link is cancelled and queried again. A provider state of `paid` is accepted only when `amount_paid` exactly equals the stored `o.total`; provider currency/reference/link ID are validated in `lib/zoho.ts`. An expired/cancelled link with zero paid releases the order. Reads of the API scan a small batch (up to five) of expired pending orders, and guest tracking/webhooks reconcile a specific order. The Worker scheduled event currently exists for scheduled price activation, not a payment polling cron.

**Do not release stock merely because a browser returned, timed out, or closed.** Query/verify authoritative provider state first. A payment that arrives after expiry, a partial/incorrect amount, provider outage, or a cancel/settle race needs a deliberate policy and auditable outcome. Current code leaves an amount-mismatched `paid` provider link Pending rather than marking it Paid; it does not have a refund ledger or automated exception resolution for that case.

### Guest access keys

At checkout the browser creates a random UUID `key` and a separate random UUID order `id`. On successful order response, `Purchase.tsx` stores `receipt-<orderId>` -> key and a recent order ID list (maximum 30) in local storage. `track` requires both ID and matching key. Tracking URLs may contain the order UUID but never the access key. Clearing site storage removes access. Do not change the API to allow order reads based only on phone/name/reference.

## 7. Payment integration points

### Existing implementation (do not mistake for a provider-neutral layer)

`lib/zoho.ts` is an existing Zoho Payments payment-link implementation, not a generic gateway SDK. `PAYMENTS === "zoho"` selects it; other values select demo mode. It obtains a token from Zoho India OAuth using `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, and `ZOHO_REFRESH_TOKEN`, caches that access token in Worker memory, and calls the Zoho India payment-links API using `ZOHO_ACCOUNT_ID`. The payment request sends `o.total` as an INR amount, an order description, an order-derived `reference_id`, and a `/payment?id=<order UUID>` return URL. It stores the returned `payment_link_id` in `Order.link` and the checkout URL in `Order.url`.

The live integration is invoked by the `action === "checkout"` branch in `app/api/market/route.ts` **after** the D1 order and stock reservation batch commits. The server has already computed `o.total`; the browser does not choose the provider amount. If link creation fails, API returns 503 even though a Pending order/stock reservation exists. A duplicate checkout with the original ID/key returns that order without inserting a second reservation, but it does not call the provider again. Tracking an order without a saved `link` also does not recreate the provider link. Thus provider-link retry/recovery after this failure is missing and needs an explicit idempotent server-side design.

On `POST /api/market` with a Zoho signature, `lib/webhook.ts` authenticates the raw callback and extracts only its order reference. Then `reconcile()` fetches the provider's current payment-link state. The customer return page also calls `track`, which runs the same provider-state check. Only an exact paid amount changes the order to Paid. This is server-side status verification; the browser redirect itself is not proof of payment.

### Where a selected provider should be integrated

Before coding, confirm whether the assigned task is to preserve/finish Zoho or replace/add a different provider. Do not assume a provider from this handover prompt. Consult the **selected provider's official documentation** for its current API, sandbox/production modes, signature scheme, idempotency, amount units, event delivery/retry behavior, payment cancellation/refund APIs, and timing guarantees. Do not use third-party snippets as the source of truth.

For a provider-neutral implementation, keep `app/ui/Purchase.tsx` as a browser handoff only: it may request the server to create/obtain a payment intent and then navigate to a returned hosted checkout URL. Keep all credentials and amount decisions server-side. Implement provider details behind a focused server-side module rather than adding provider secrets/API calls to UI components. Current source has no generic payment abstraction or Payment model; introduce one only as an additive, reviewed design, preserving the existing `Order` compatibility and guest key contract.

Integration responsibilities:

1. **Payment order/intent creation:** in the existing checkout path, after current server quote and atomic reservation, create one provider intent for the exact stored `o.total`, INR, and stable `o.id` reference. Persist provider intent/payment identifier and an idempotency key using a safe atomic strategy. Repeated POSTs must return the same attempt/intent rather than reserve stock twice or create multiple payable links.
2. **Gateway checkout initialization:** return only the provider's hosted URL or approved public client token. Never return secret keys, OAuth refresh tokens, signature secrets, or server API credentials. Keep return/cancel URLs same-origin and use the order UUID as a locator only.
3. **Server verification:** add a single authoritative reconciliation function called by both return-page tracking and webhooks. Query the provider (or verify an authenticated, authoritative event per its docs) and check order reference, currency, exact amount in expected units, terminal state, and that the order is still in the appropriate lifecycle state. Do not mark Paid from a success query parameter or an unverified browser body.
4. **Webhook endpoint:** current path is `POST /api/market`; the current Zoho-specific branch keys off `x-zoho-webhook-signature`. If adding a provider, route it by explicit signature/header/config without weakening same-origin customer API checks. Verify the raw body exactly as provider docs require before parsing, reject invalid signatures, enforce timestamp/replay rules if supported, and persist event IDs/dedup markers transactionally.
5. **Success/failure/pending:** verified success should transition a Pending order once. A pending provider result leaves it Pending. A failure/cancellation is not automatically a release until authoritative status proves no payment can settle. Decide explicit late-success/expired-hold behavior and any refund/compensation policy with the business owner; current source has no automatic refund ledger.
6. **Reservation reconciliation:** preserve `reconcile()`, the order Pending guard, D1 old-body compare-and-swap, stock reservation/release history, and catalogue revision semantics. Do not create a second release path. Ensure delivery capacity becomes free only when the order is safely transitioned to Cancelled.
7. **Order status:** keep payment outcome distinct conceptually from fulfilment progression, even if legacy `Order.status` must remain backward compatible. Existing staff order transition and dashboard rules consume current status values. Add/adjust tests and UI contract before introducing a new status or payment field.
8. **Scheduled prices:** `activateDuePrices()` runs before catalogue reads/writes and checkout uses the current server catalogue price. The order's line price and total are snapshots once the order is created. Payment verification must compare against the order snapshot total; it must not recalculate an old order using today's scheduled/current product price.

## 8. Payment business rules

- **Server-authoritative amount:** the server runs `quote()` from the current market, cart, customer PIN and coupon. The POST's `total` is a stale-data confirmation value, never an amount to pass through unchecked. The server rejects if it differs from the current quote.
- **Currency and arithmetic:** business prices, fees, discounts and totals are integer rupees. `money()` formats rupees with `en-IN`. Current Zoho adapter passes integer `o.total` as `currency: "INR"`. Another gateway may require paise/minor units or decimal strings: use only its official unit definition and perform a checked integer conversion at the provider boundary; keep D1 order totals in the application's integer-rupee contract.
- **Price snapshots:** quote lines store product ID, product name, integer unit price and kilograms. `total` includes the delivery fee and subtracts discount. Keep that snapshot immutable for a created order. New scheduled/manual product prices affect new quotes; they do not rewrite existing orders.
- **Whole kilograms and product rules:** cart quantities are integers and must meet product minimum/maximum, current stock and order-wide maximum weight. Preorder items and temporarily unavailable/hidden/archived products cannot enter normal checkout.
- **Order minimums:** enabled minimum merchandise value and minimum total weight must be satisfied before coupon discount and delivery. Maximum merchandise value and maximum total weight apply too. Exact configured values are in catalogue settings and must not be hardcoded into the provider module.
- **Coupons/delivery:** coupon is checked against current catalogue settings; current percentage discount is `floor(subtotal * percent / 100)` rupees, applied once. Delivery needs a supported, enabled PIN within configured radius. Fee uses configured fixed/distance mode/ranges and optional PIN override; free-delivery threshold applies to merchandise after coupon. The final provider amount is `subtotal - discount + delivery fee` as returned by the server quote.
- **Delivery slot:** if scheduling is enabled, checkout must supply a currently available delivery date/slot. The server recalculates availability and capacity at order creation. Keep order date/slot label snapshots.
- **Shop availability:** shop open/paused state, opening hours and delivery settings are revalidated on the server. Current `wrangler.jsonc` declares `PAYMENTS: "demo"`; live online checkout is not enabled by that configuration. Never enable production checkout as part of local integration work.
- **Guest checkout:** payment integration must not add customer registration, customer passwords, OTP, SMS or customer auth. Customer delivery/contact details and guest order key stay protected under the current privacy flow.

## 9. Security requirements and existing risks

- Treat every amount, currency, status, callback URL, order ID, PIN, coupon, cart, slot and provider reference from the browser as untrusted. Recompute and validate on the Worker.
- Keep secret credentials out of `app/`, client environment variables, `NEXT_PUBLIC_*`, code, logs, screenshots, docs, test output and version control. Configure provider secrets only via the approved Cloudflare Worker secret workflow. Use placeholders such as `<PROVIDER_CLIENT_SECRET>` in examples.
- Verify webhooks over the exact raw request bytes/body and according to official provider docs. Do not trust a callback merely because it reached the route or contains an order ID. Add replay checks and persistent deduplication when provider semantics support them.
- Prevent duplicate order/intent creation with stable order idempotency and unique provider references. Make callback handling and status transitions safe under concurrent deliveries.
- Keep guest order access key out of URL, analytics, browser console, logs, order search, gateway metadata, and provider descriptions. Provider references should be opaque order refs only, not personal fields.
- Preserve the public/customer vs staff API boundary. Admin stays behind Cloudflare Access JWT verification and D1 staff role lookup. Customer access remains device-key based. Do not trust `cf-access-jwt-assertion` supplied on public storefront host; Worker strips it there.
- Preserve same-origin JSON checks for customer API writes. The webhook is the signed exception, not a reason to make all POSTs cross-origin.
- Avoid logging full provider request/response payloads if they can contain payment or customer details. Use redacted order reference, request correlation ID, and status values only.

Current implementation risks/gaps to resolve or consciously accept in the selected-provider design:

1. Payment data lives inside order JSON (`link`, `url`, `method`, shared `status`); there is no payment attempt or webhook event ledger, no persisted provider transaction ID beyond the payment-link ID, and no independent payment status/timestamp/refund model.
2. Zoho mode is selected by a single literal and its API URLs are hardcoded to Zoho India; source has no explicit provider sandbox/production endpoint switch. `wrangler.jsonc` is demo mode today. Do not test a live credential by changing production config.
3. `reconcile()` accepts exact full amount as Paid but an amount-mismatched provider `paid` result remains Pending; manual exception handling/refund logic is not implemented.
4. The existing signed webhook parser verifies HMAC and reference but does not impose a freshness window or persist event IDs. It reconciles from a provider GET, which is state-safe for current repeated callbacks but is not a general webhook idempotency framework.
5. If provider-link creation errors after the atomic stock hold, the order remains Pending until a retry/reconciliation/expiry path runs. A provider outage can therefore temporarily reserve stock.
6. There is no partial refund, chargeback, dispute, multiple-payment-attempt, or accounting reconciliation model. Do not claim those flows exist.
7. PDF invoice generation is deferred. The current browser `invoice()` function makes a plain text file; it is not a PDF invoice implementation and should not become a payment integration dependency.

## 10. Payment testing checklist

Use deterministic local fixtures and stubbed provider responses. Never use real card/bank details or a production provider account in automated tests.

- Successful exact-amount INR payment marks one Pending order Paid exactly once.
- Correct amount but wrong currency/reference/provider order ID is rejected.
- Incorrect, partial, overpaid, zero, or malformed amount never marks Paid; a clear manual-reconciliation outcome is recorded.
- Provider failure and customer cancellation preserve order state until provider confirms terminal non-payment; then release stock and slot once.
- Provider pending state remains Pending and does not create a second order or release a live reservation.
- Duplicate identical webhook, duplicate event ID, concurrent duplicate callbacks, and out-of-order events do not duplicate side effects or regress a terminal state.
- Invalid webhook signature, altered raw body, stale timestamp/replay, unknown reference and malformed payload are rejected without order mutation.
- Delayed webhook arrives before and after hold expiry; test payment-won vs cancellation-won races and verify a settled payment is never silently treated as unpaid.
- Customer closes the browser before redirect, during hosted checkout, or after payment. Server reconciliation plus same-device order access can recover status.
- Same UUID/key duplicate checkout returns the original order receipt; it does not reserve stock/slot twice. Same UUID with another key is denied. Test provider-link creation recovery separately: current code does not retry provider creation when the first creation failed and no `link`/`url` was persisted.
- Product price/stock/availability changes between cart, delivery form, payment review, and server checkout. Stale revision/total is rejected; old order snapshots are not repriced.
- Stock falls below cart quantity or reaches zero during checkout. Server rejects before a payment intent is created.
- Delivery slot becomes full between calendar view and checkout. Server rejects atomically; no order/payment is created and no capacity is exceeded.
- Two concurrent checkout attempts for the last stock/slot capacity: only one reservation commits; loser gets a conflict and no provider intent.
- A provider payment settles after stock hold expiry/release. Verify an explicit compensation policy; do not just mark Paid while unreserved stock can be oversold.
- Expiry/cancellation causes exactly one stock release and one slot-capacity release. Repeated cron/request/webhook cannot release twice.
- Payment link creation failure after reservation leaves a Pending order and stock hold. Verify a proposed retry path recovers or creates exactly one provider link for that existing order, without a second reservation; the current implementation does not provide this recovery path.
- COD path creates Accepted order with stock reservation and no online provider request. Ensure online statuses and COD collection/revenue rules remain coherent.
- Existing demo checkout remains loopback-only, explicitly enabled, no provider request, and cannot be enabled on production/non-loopback hosts.
- Guest key is never returned in response, URL, logs or analytics. Wrong key and ID-only requests cannot reveal order details. Staff detail access still requires authorized role.
- Scheduled price activates during checkout boundary; new quote uses the effective price, existing order still verifies against its saved line/total snapshot.
- Sandbox tests cannot reach production endpoints/secrets; production tests require a separately approved plan and test merchant/customer.

Existing test starting points are `tests/api.test.mjs` (Zoho adapter and signed webhook tests) and `tests/e2e/guest.spec.ts`. Add tests for the selected provider's exact contract rather than relying only on current mock assumptions.

## 11. Deployment considerations

- `wrangler.jsonc` declares Worker, D1 `DB`, R2 `BUCKET`, custom domains, and a `PAYMENTS` variable currently set to `demo`. It does not currently declare a scheduled trigger for payment reconciliation. Do not read or mutate production bindings as part of local development.
- The current payment mode and secret interface is Zoho-specific: `PAYMENTS=zoho`, `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`, `ZOHO_ACCOUNT_ID`, and `ZOHO_WEBHOOK_SECRET`. No values belong in this file. Other provider credentials and sandbox/prod selection do not currently exist in source.
- Before an approved release, separately verify provider merchant account, sandbox/live endpoint selection, Worker secrets, webhook URL, selected events, signature configuration, allowed return domains, currency, amount precision, idempotency duration, rate limits, and alert/incident ownership. Use the provider's official setup docs.
- Configure webhook URL to the deployed `POST /api/market` endpoint only if its signature branch/adapter has been implemented for the chosen provider. The current branch expects Zoho's `x-zoho-webhook-signature`; a different provider's webhook will not work by merely changing the URL.
- Any D1 payment ledger/attempt migration must be additive and backward compatible with older order JSON. Do not rewrite applied migration files. Review local migration state and release rollback behavior before a separately authorized production migration.
- Deploy code and enable live checkout only through explicit production approval. `npm run deploy:check` is dry-run validation. Do not use `npm run deploy`, `db:remote:*`, production D1/R2, or production secret commands under this handover task.
- Rollback plan should account for provider intents already created and Pending D1 orders: keep verification/reconciliation code capable of reading old records, do not discard provider references, and avoid releasing reservations until provider state has been verified. Prefer additive schema and a staged flag/config rollout. Payment integration belongs to a separate developer and should not change unrelated auth, storefront, invoice, or checkout behavior.
- Outstanding production dependencies include production migration state for 0006/0007 (not verified here), a separately reviewed Worker scheduled trigger for scheduled pricing (not configured), verified business catalogue values/images, delivery/minimum order settings, staff setup, and provider merchant/webhook configuration. None was verified against production for this document.

## 12. Ready-to-use AI development prompt

Copy and paste the prompt below into Codex, Claude, or Antigravity after replacing the provider placeholder and confirming the business has selected that provider.

```text
You are working in the Pookal repository, a React/TypeScript Vinext App Router application on Cloudflare Workers with D1 and R2.

Selected payment provider: [SELECTED_PAYMENT_PROVIDER]

Before implementation, read AGENTS.md, PROJECT_HANDOVER.md, PHASE_4C.md, PHASE_4E.md, and PAYMENT_DEVELOPER_HANDOVER.md. Inspect the current source, do not assume this handover is newer than code. Read the selected provider's official documentation before implementing API calls, signature verification, webhook semantics, amount units, idempotency, sandbox/live configuration, refunds/cancellation, or return flows. Cite the exact official docs used in your implementation notes. Do not use unofficial snippets as a substitute.

Relevant current files:
- app/ui/Purchase.tsx: guest cart/checkout/payment/receipt UI, device-key order tracking, current hosted payment redirect.
- app/ui/Store.tsx and app/ui/shared.tsx: market state and JSON API helper.
- app/api/market/route.ts: authoritative quote/checks, atomic order+stock reservation, existing POST action checkout/track/simulate/advance, and current Zoho-specific webhook branch.
- lib/market.ts: Zod checkout/address schemas, Order shape, quote(), requirements(), delivery(), calendar(), and statuses.
- lib/zoho.ts: current Zoho payment-link adapter selected only when PAYMENTS === "zoho".
- lib/webhook.ts: current Zoho HMAC verifier.
- lib/access.ts and lib/identity.ts: server-side Cloudflare Access and D1 staff role checks.
- lib/scheduled-pricing.ts and worker/index.ts: server-side scheduled price activation and Worker scheduled event handler.
- db/schema.ts and drizzle/0000_light_bullseye.sql through drizzle/0007_price_schedules.sql: current D1 layout. There is no payment table today.
- tests/api.test.mjs, tests/e2e/guest.spec.ts, tests/e2e/cart.spec.ts, and tests/e2e/inventory.spec.ts: existing payment/checkout starting tests.

Implement only payment integration for the selected provider. Preserve all existing behavior and contracts unless an additive migration and coordinated UI/API update are demonstrably necessary. Specifically preserve:
- Guest checkout with no customer registration, password, OTP, SMS or DLT.
- Whole-kg product constraints, current settings, coupon/delivery quote, and server-authoritative integer-rupee order total.
- Existing order UUID plus random device access key privacy model. Never authorize using order ID, phone or name alone; never put the access key in a URL.
- Catalogue revision checks, atomic stock and delivery-slot reservation, existing hold expiry, stock release history, and no duplicate release under retry/concurrency.
- Existing order line price/total snapshots, including when scheduled prices activate after an order was created.
- Same-origin customer write protection, Cloudflare Access admin authentication, server-side roles, demo checkout restrictions, and payment provider isolation from the storefront bundle.
- Existing order statuses and staff workflows unless a compatible, tested migration and UI/API change is necessary.

Required implementation principles:
1. Never accept a client-supplied payment amount as authoritative. Recompute with server-side quote() and create the provider payment only for the persisted order total in the provider's documented currency units.
2. Keep all credentials server-only and configure them through the approved Worker secret mechanism using placeholders in docs/tests. Add an explicit sandbox/live mode that cannot accidentally send sandbox requests to production or production requests from tests.
3. Create/retrieve one idempotent provider payment intent for a stable order. A repeated checkout with the same order ID/key must not create another stock reservation or duplicate charge. Reject a mismatched key.
4. Verify payment server-side. Validate provider reference, currency, exact expected amount/unit conversion, and terminal state. Never mark an order paid from a return URL/query parameter or unsigned callback.
5. Verify webhook signatures against the exact raw body according to official docs. Add replay protection, event ID deduplication, concurrency-safe transitions and auditable handling. Treat delayed, duplicate, out-of-order and invalid events safely.
6. Reconcile payment and reservation state in one idempotent server-side function called from both browser return/tracking and webhook paths. Do not release stock/slot merely because the browser closed or a timer expired; first establish provider settlement/cancellation. Define a safe policy for payment settling after a reservation has been released, partial/incorrect amounts, and provider outages.
7. Preserve existing receipt response privacy. Return only the hosted checkout URL or approved public token to the browser; never return internal provider IDs/secrets unless required and safe. Do not log personal/payment payloads.
8. If adding D1 tables/columns, use a new additive migration after 0007, preserve old order JSON compatibility, and do not apply remote migrations. No production deployment or trigger changes.
9. Do not change invoice behavior. PDF invoice generation is deferred and must not be introduced as a payment dependency.

Test with isolated local D1/R2 and stubbed provider requests. Cover success, wrong amount/currency/reference, failed/cancelled/pending states, duplicate and delayed webhooks, retries, browser closure, expired holds, provider outage, stale price/stock, full delivery slots, concurrent last-stock/last-slot attempts, release idempotency, guest-key privacy, sandbox separation, and existing demo/COD behavior. Use no real payment requests.

Run focused tests first, then npm run typecheck and npm test. Run browser tests only when requested by the active task. Do not deploy, access production resources, run remote migrations, or change production authentication.

At completion, report actual changed files, migration requirements, provider docs consulted, test results, known risks, sandbox/live configuration needs, and a clear statement that production was untouched.
```

## 13. Deferred features

PDF invoice generation is deferred. The existing browser helper creates a text download only; payment integration must not add PDF generation, invoice libraries, invoice tables, or invoice delivery requirements.

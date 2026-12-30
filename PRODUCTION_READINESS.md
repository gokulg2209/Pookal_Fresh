# Pookal production readiness

## Phase 6B.9.1 public client demonstration

Use this alternative to the hidden 6B.9 workflow only for an explicitly authorized public demonstration. Do not run both. The local source and fixtures were checked. The live Worker, account, database and remote D1 HTTP batch behaviour were not accessed. The following steps require separate approval.

### Operator sequence

1. Record current Worker version, check account and bindings privately following the 6B.6 precautions below, and take a fresh recoverable backup. Confirm migrations through 0007, no pending orders, reservations or pricing schedules, eight original sample records only, orders off, COD off and PAYMENTS still demo. Freeze admin changes. Use the existing protected credentials in the operator shell. Never include them in commands or the repository.
2. Use a reviewed copy with the new Worker code and all nine `public/catalogue/*.webp` files. Run `npm ci`, `npm run typecheck`, `npm test`, `npm run test:e2e -- catalogue-demo --global-timeout=260000` and `npm run deploy:check`. Check the generated Worker configuration. Ensure no local auth, demo checkout or E2E flags. No schema, payment or trigger change is needed.
3. Only when release authorization is granted run `npm run deploy` once. Check Access on admin, the three existing domains, a new static image such as `/catalogue/lotus.webp`, and both saved flags. Verify the correct version is serving before publishing. The Worker alone does not provision any products. An older Worker cannot interpret the demonstration flag.
4. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN privately. Use read-only permissions for the preview. Check pookal-db, ordering paused, codDisabled true, no blockers, IDs f0 through f7, seven category additions, 69 demo products and zero client drafts. Expect 77 product records including eight archived. Resolve unexplained identity, unit or configuration differences before proceeding. The existing tool checks the target database against the configured account and DB binding. Validate transport on a disposable D1 environment before trusting a remote multi-statement write.
5. Only after explicit approval of public display use temporary D1 write permissions. The example assumes a fresh preview at revision **3**. If it differs, stop, reconcile, preview again and use the newly reviewed number. Never pipe preview output into apply.

```sh
# Production read-only preview
npm run db:remote:catalogue -- --demonstration --archive-samples

# Separately approved publication at the reviewed revision only
npm run db:remote:catalogue -- --demonstration --archive-samples --apply --database pookal-db --revision 3

# Immediately verify before staff make edits
npm run db:remote:catalogue -- --demonstration --archive-samples --verify
```

6. Confirm the next revision (4 from 3), one provisioning audit entry, no planned additions on repeat preview and the initial verification message. Inspect /api/market without admin credentials for catalogueDemo true, settings.open and settings.cod false, 69 visible products, zero stock, two preorders, seven categories, no sample IDs and no draft array. Check /shop including Load more, bilingual names, contact links, category pages, search, mobile layout, representative images and /checkout blocked. Never place a test order on production. On timeout or mismatch freeze edits, inspect revision, audit and readback before any retry. Verification intentionally reports subsequent edits as differences.

### How demo data works

`lib/demonstration.mjs` maps stable IDs to a deterministic ₹5 step within each inclusive range. Fragrant Flowers ₹100–600, Samanthi ₹80–250, Roses ₹100–350, Lotus ₹30–150, Leaves ₹20–150, Decorative Flowers ₹80–500 and Decoration Items ₹50–300. These are illustrative values, never market quotations. The tool stores them once in the normal editable price field. No price calculation runs on page load. Catalogue flag catalogueDemo is independent of payment mode. All displayed amounts remain indicative while active. No public unit is inferred. Existing kg controls in admin are for eventual sales only.

The nine local WebP derivatives use the [licensed photo list](catalogue-assets/README.md). All seven categories and eight exact or generic product matches have images. Other items use the branded fallback. Replace or remove images in the admin editors as usual. No initial R2 upload is required. Product visibility, names, amounts, stock and limits remain editable. Do not enter speculative stock. Keep Tonkin Jasmine and Sangu Poo enquiry-only. The original eight samples retain their data and can be restored by an Owner. Restoration can expose samples, so leave them archived during the demo.

The saved mode prevents reinitialization, including after retirement. A repeated preview or apply never resets administrative data. Existing drafts, categories or a partial prior import block initial application instead of silently promoting or replacing them. The normal revision check protects pending edits and the SQL gate checks both switches. No payment code changes are involved.

### Commercial approval and rollback

Use admin to replace illustrative prices and check stock, photos, visibility, units and limits. Review every one of the 69 records including hidden items. Prepare a private UTF-8 JSON array of 69 approvals outside the repository. Each object needs the current stable `id`, exact English `name`, approved integer `price` and `unit` of `kg` for regular items or `enquiry` for preorders. Do not approve by copying generated prices without independent confirmation. If any product needs another unit or is unconfirmed, stay in demonstration mode. Review price history against the start and retirement audit events. Historical demo prices are not evidence of commercial sales.

```sh
npm run db:remote:catalogue -- --finish-demo ../approved-prices.json
# Replace REVIEWED_REVISION with the freshly reviewed revision after separate authorization
npm run db:remote:catalogue -- --finish-demo ../approved-prices.json --apply --database pookal-db --revision REVIEWED_REVISION
```

Exit compares all approvals with saved products, clears only the active flag with revision, timestamp and audit updates, and never writes prices or enables sales. Confirm catalogueDemo false, both switches still false and the retirement event. Payment readiness and real ordering remain separate release decisions.

If rollback is needed after provisioning, restrict access first. Keep the compatible Worker in place while hiding the demo categories and products. Preserve edits and compare with the pre-write backup offline. Reconcile later changes before any separately authorized data repair. Do not roll back to a Worker that treats indicative amounts as commercial prices while demo data is visible.

## Phase 6B.9 temporary catalogue

Local preparation only. The operator reports that the Worker is now deployed. Use this process instead of the earlier draft-only import for the initial eight-sample catalogue. No Worker change, cron or migration is needed. Live data and REST transaction behaviour have not been checked here.

### Before any write

1. Confirm a current recoverable D1 backup, correct account, Worker `pookal`, DB binding `pookal-db`, migrations through 0007, no outstanding sample reservations or planned sample price changes and a quiet editing window. Set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` privately with only the required D1 permissions. Use read access for preview and verification.
2. The UTF-8 source `data/business-catalogue.mjs` has no per-item unit field. List the stable IDs locally with the command below. Put only confirmed whole-kg IDs in `catalogue-assets/kg-ids.json` as a JSON array of strings. Never infer units from names. The shipped `[]` stages 69 unpriced drafts. Resolve the list **before applying** because reruns never convert or reprice existing records. Keep Tonkin Jasmine and Sangu Poo as enquiry-only preorder drafts. Non-kg sales are unsupported by this release.
3. Preview after every list or revision change. Require saved open and COD both false, seven missing categories, eight verified samples f0 through f7, no unexpected client records, no blockers and reviewed warnings. For K approved kg IDs expect K hidden temporary products plus 69 − K unpriced drafts and eight archived samples. Counts by category are 16 Fragrant Flowers, 6 Samanthi, 7 Roses, 4 Lotus, 16 Leaves, 17 Decorative Flowers and 3 Decoration Items. Review duplicate candidates separately. Do not merge them.
4. Run each command separately. Use revision 3 **only if confirmed by a fresh preview**. Otherwise stop and review the new state before substituting its revision. Keep the same approval file through verification.

```sh
node --input-type=module -e "import {businessProducts as p} from './data/business-catalogue.mjs'; console.table(p.map(({id,name,tamilName,availability})=>({id,name,tamilName,availability})))"

# Read-only production preview
npm run db:remote:catalogue -- --temporary --archive-samples --kg-file catalogue-assets/kg-ids.json

# Separately approved write only
npm run db:remote:catalogue -- --temporary --archive-samples --kg-file catalogue-assets/kg-ids.json --apply --database pookal-db --revision 3

# Read-only immediate verification before admin edits
npm run db:remote:catalogue -- --temporary --archive-samples --kg-file catalogue-assets/kg-ids.json --verify
```

### Verification and recovery

The update checks row 1, revision, both disabled gates and sample IDs. It appends missing records and archives verified seed products without deleting their stock, IDs or images. The one-time sampleArchiveCompletedAt marker protects later restores. No other business settings change. Expect revision 4 if starting at 3, one provisioning event, a matching readback and zero additions on a repeat preview. Check the admin archive, category and product screens. Public catalogue should be empty on this baseline. Keep orders and COD off. A timeout or audit mismatch requires checking revision, event and contents before any retry. Never repeat a write blindly.

Every new client item starts at zero stock. Approved kg IDs use hidden editable products, ₹100/kg, minimum 1 and stock-based maximum. The description flags the temporary price. This is an editorial warning, not a publication lock. Use the [image pack](catalogue-assets/README.md) through existing admin upload controls. The tool only stages placeholders or missing draft images and never uploads to R2. Replace the temporary description and price, verify photos, stock, unit and thresholds, and obtain explicit approval before any separate publication. Updating products, images and categories through admin requires no deployment. Verification intentionally flags deviations from the initial state after staff edits. Do not use import to undo edits.

For recovery keep sales paused and client categories hidden. Owner restore is available for individual samples and may expose them immediately. Review visibility first. For wider recovery compare the backup offline and reconcile later orders, inventory, image references and edits before a separately authorized revision-checked repair. Never restore the whole database over newer work by default.

## Phase 6B.6 release checkpoint

**This release covers code only, with ordering and COD disabled.** The operator verified migrations 0000–0007, a production D1 backup and successful test restore, empty R2, catalogue row 1 at revision 3 with `open=false` and `cod=false`, eight samples, no imported client drafts, demo mode and no connected Git repository on the Worker. This is the operator's baseline. The preparation session used local files and disposable fixtures only. Earlier migration and backup notes below are historical. Do not reapply migrations or initialize the catalogue.

Local validation used a synthetic revision-3 fixture with the older settings shape. Reading it preserved the exact stored body and revision. The release route rejected checkout and simulation even with the loopback flag supplied. It excluded draft data from storefront and unauthenticated desk requests, returned 503 without inserting a missing row, and left a four-product catalogue unexpanded. Deployment does not run any provisioning script. Existing visible sample products remain visible. A private release or explicit approval of sample visibility is required before public traffic. Real sales remain blocked.

### Before a separately approved deployment

1. Record the current **Worker version ID** (distinct from a Git commit or deployment ID), account, route and binding inventory, Access policy, secret versions, variable names and previous values securely. Confirm the tested backup covers the paused state and check for intervening changes. Freeze staff edits. Review overdue scheduled prices and expiring orders before traffic. Normal market requests can activate due prices or reconcile holds even with ordering off.
2. Confirm Worker `pookal`, the actual database UUID for `DB` → `pookal-db`, private `BUCKET` → `pookal-images`, and all three custom domains. Check DNS and TLS, alternate routes, and Access coverage for the entire admin hostname including APIs. Keep workers.dev and preview URLs disabled. No cron is declared. Stop if remote routes, bindings or triggers differ from the approved configuration.
3. Wrangler now uses `keep_vars: true` to retain dashboard-only variables. **Explicit configuration can still replace same-name bindings.** Privately compare `OWNER_EMAIL`, `ACCESS_ISSUER`, `ACCESS_AUD`, `PAYMENTS` and `IMAGE_CLEANUP_GRACE_DAYS` including their binding types. Stop on a mismatch or a secret/plaintext collision. Keep payments in demo mode. Verify stored secrets independently. No Access policy is managed by this repository. Do not supply local authentication, checkout or E2E flags to the release. Check for environment overrides, including a development NODE_ENV or unexpected Cloudflare environment.
4. From a clean copy of the approved checkpoint, use the locked dependencies and the approved Cloudflare account. Review the generated configuration privately after `npm run deploy:check`. The exact real deployment command is `npm run deploy` (Windows PowerShell can use `npm.cmd run deploy`). It rebuilds and invokes Wrangler. Do not combine with migrations, provisioning, publishing, payment work or trigger configuration.

### Verification and rollback

After authorization and deployment, verify apex, www redirect and protected admin redirect. Check anonymous denial, authorized staff access, public draft exclusion, image fallback, demo indicator, disabled checkout and COD, and the two saved flags on a fresh read. Verify revision 3 and eight samples unless an independently audited change explains a difference. Stop on any unexplained change. Keep imports on hold until this release passes and the provisioning transport has been verified separately.

On access, binding, ordering, privacy or service regressions, restrict traffic and keep edits frozen. Preserve evidence. If no draft or schema-incompatible data has since been introduced, restore the recorded compatible version through Workers deployment history or use `npx --no-install wrangler rollback PREVIOUS_WORKER_VERSION_ID --name pookal --config wrangler.jsonc` after confirming the account and version. Recheck routes, Access, secrets, variables and bindings separately. A Worker rollback does not restore D1 or R2. Never roll back to the draft-exposing legacy build after provisioning. Use a draft-safe build or restrict traffic until a forward fix is ready. For unexpected data changes use the isolated restore and reconciliation procedure below.

Local checks passed typecheck, 81 automated tests, two focused Chromium cases (cart settings persistence and local guest checkout), Wrangler dry run and whitespace checks. The generated Worker config matched the local domains, bindings, compatibility settings and variables, with no cron or local flags. The compiled local identity check received false. Catalogue seed insertion and the local demo opt-in were absent from the release bundle. The dry run measured 1,151.66 KiB and 318.00 KiB gzip. No production request, deployment, catalogue operation, migration, trigger, dependency or payment change was performed.

## Release decision

**Public catalogue with ordering paused — conditional hold.** Local tests support a preview. Clear the Critical items before public traffic. Keep saved ordering off, keep local flags absent and retain the independent deployed demo checkout block. The current demo setting labels the catalogue and delivery zones as samples. A public preview needs explicit approval of those labels. For a customer-facing catalogue without demo labels, review the display mode separately. Never switch on a live payment mode just to change copy.

**Real purchases — blocked.** Clear both Critical and High items and obtain separate approval. No live authentication, infrastructure, recovery, gateway, load or device checks were performed. This document records local evidence and a future operator procedure only.

## Critical — before launch

- [ ] Confirm Worker `pookal`, `DB` → `pookal-db`, private `BUCKET` → `pookal-images`, DNS, certificates, routing and Cloudflare Access against the approved account. Local `wrangler.jsonc` declares the expected names, three custom domains and disabled workers.dev. No remote state was read. Check alternate preview origins too.
- [ ] Confirm Access protects the whole admin hostname including API requests. Verify issuer, audience, signing keys, authorized identities and existing staff roster. Confirm a recovery Owner. The configured owner can bootstrap only when staff is empty. Check Access, Worker and proxy log retention and redaction before customer traffic.
- [ ] Back up D1 and R2, rehearse recovery, verify migrations and provision a valid revisioned catalogue row with id 1. Production builds now refuse to seed a missing row and skip legacy demo expansion. Existing sample rows are **not** automatically removed. Validate visibility, delivery messaging, approved contacts and policies before publishing.
- [ ] Confirm orders are paused server-side on every public origin including direct checkout, simulation and COD. Saved ordering must stay disabled independently of the payment mode. Verify public responses contain no customer records, staff, audit rows, private contacts or drafts.

## High — before accepting orders

- [ ] Payment developer to complete and independently validate sandbox/live separation, persisted integer rupee totals and provider units, server verification, signed webhook retries and replay protection, stable idempotency, failed/abandoned payments and late settlement after stock release. Reconcile amount, currency, order and provider reference. Define refunds, escalation and a recovery owner. See [payment handover](PAYMENT_DEVELOPER_HANDOVER.md). Existing adapter and mocked tests do not establish live readiness.
- [ ] Verify expiry under low traffic. Market reads process up to five expired pending holds per request. Reconciliation errors leave holds for review. The scheduled handler runs price activation only. Ensure a monitored expiry and settlement procedure exists even without visitors.
- [ ] Before live scheduling, verify the reviewed build against an isolated copy of the target schema and drain overdue work. Phase 6A.1 fixed the reproduced revision race locally. Each call selects up to 100 due entries by default. Three unsuccessful attempts leave work pending for a later call. Check for a backlog before sales. A thrown reconciliation error returns 503.
- [ ] Confirm product limits, commercial values, PIN coverage, slots, staff workflows and guest access from physical phones. Verify real order history and reporting exclude demo records. The general staff list is capped at 500 recent orders and does not filter by mode. Keep sample orders out of production.

## Medium — recommended improvements

- Measure actual request duration, D1 rows read/written, failures, CPU and R2 transfer with a representative isolated dataset. At 50–150 simultaneously visible storefronts, 30-second polling alone implies roughly 100–300 requests per minute. Registered or occasional visitors do not imply that concurrency. Popularity aggregates order lines on each public read. Scheduled calendars group orders by date and slot. Dashboard lifetime totals scan matching orders. Profile these before considering rollups. Keep quotes, availability, reservations and access checks fresh.
- Review stored legacy contact fields and free-text notes. Avoid personal data in audit reasons. Application source logging found a generic pending-order warning with no payload. Platform request logs and unhandled infrastructure errors need separate verification. Keep tokens, request bodies, headers and guest keys out of diagnostics. Test offline recovery, storage clearing, mobile keyboard, gallery/HEIC and Safari behavior.
- Confirm image URL policy. The bucket is private but image GET serves a known UUID. Avoid uploading confidential photos. Confirm retired image retention and order references before any separately approved cleanup.

## Low — optional follow-up

- Measure first-visit transfer on slower phones before considering smaller alternate media or additional code splitting. Review installed packages against imports and build output before removal. No package, media or framework changes were needed. Update stale migration references in developer instructions during the next maintenance pass.

## Local controls and changes

- `vite.config.ts` binds development to loopback. Normal emulator state lives under ignored `.wrangler`. Playwright copies the project without private environment files, generates a disposable config and local demo identities, and uses isolated D1/R2 on 127.0.0.1:5174. Never copy its synthetic orders or catalogue into business storage.
- `lib/identity.ts` gates local identity on Vite DEV, explicit opt-in, valid email and allowlisted role. Production uses Cloudflare Access JWT verification with RS256, issuer, audience, expiry, email and subject. `worker/index.ts` strips Access assertions outside the admin hostname. `lib/access.ts` resolves staff roles from D1. Same-origin JSON checks protect market writes except the separate signed webhook. Image uploads require same origin and Owner or Manager. Cleanup is Owner-only.
- Owner manages staff, archive and business details. Manager keeps permitted products, images, pricing, reports, orders and operational settings. Inventory can edit permitted stock and prices. Orders can handle orders. Public reads filter unpublished products and categories, remove drafts and return empty staff, event and order lists. Tracking checks the device key sent in the request body or an authorized staff action. An order ID alone grants no receipt. Keep the device private because clearing storage loses guest access.
- `app/api/market/route.ts` now strips legacy contact fields on every storefront read, guards Owner-only details on general settings writes and preserves business details when older forms omit them. A regression assertion covers the Manager boundary. Unexpected market read failures return a generic retryable 503. `app/ui/shared.tsx` handles non-JSON responses without showing parser output.
- `app/ui/Store.tsx` bounds market fetches at 30 seconds (20 for dashboard), preserves prior data after refresh failure and offers retry. Existing focus/visibility refresh, request coalescing and sequence checks remain. Storefront responses omit the changing staff clock so unchanged data can skip state updates. Dashboard refresh stays visible-only with 30-second polling and backoff up to four minutes. Historical analytics reload on range, day, order signature, retry or explicit refresh.
- Initial content appears when data arrives. The 931,784-byte loader is session gated, capped at four seconds and skipped on sensitive routes. Product images use lazy loading, asynchronous decoding and placeholder fallback. Empty grids collapse. Uploads validate type, size and dimensions with retry feedback. Stock conflicts preserve proposals for review. Checkout rechecks revision, stock, availability, prices, PIN and slot capacity. Order ID and guest key protect retries. A timeout does not prove a write failed. Refresh and reconcile before resubmitting.
- Local build measured 16 client JS files totaling 666,223 bytes, 193,557 bytes summed with local gzip. Largest raw files were index 212,977, framework 190,152, Admin 123,726 and Store 92,215 bytes. These are emitted assets across routes. Actual first-load transfer depends on route and cache. Wrangler reported 1,150.68 KiB Worker upload and 317.50 KiB gzip in dry-run mode.

## Environment inventory

| Setting | Required disposition |
| --- | --- |
| LOCAL_DEV_AUTH, LOCAL_DEV_AUTH_EMAIL, LOCAL_DEV_AUTH_ROLE, LOCAL_DEMO_CHECKOUT | Development only. Omit from deployment. Demo checkout also needs explicit opt-in, demo mode and loopback hostname. |
| POOKAL_E2E, POOKAL_E2E_CONFIG, POOKAL_E2E_STATE | Disposable test runner only |
| ACCESS_ISSUER, ACCESS_AUD, OWNER_EMAIL | Verify against the Access application and approved bootstrap identity. Never use login details as public contact information. |
| PAYMENTS | Checked-in value is demo. Current adapter selects live mode only for `zoho`. Preserve demo restrictions pending separate approval. |
| IMAGE_CLEANUP_GRACE_DAYS | Review retention window with backup and cleanup policy |
| ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN, ZOHO_ACCOUNT_ID, ZOHO_WEBHOOK_SECRET | Current adapter inputs only. Payment developer must confirm applicability and provision securely per environment. Keep credentials server-only and out of example files. |

The tracked environment examples use placeholders or local development defaults. Replaced a non-example Owner address in `.env.example`. Git ignore checks cover private env files, Wrangler state, dependencies, build and browser output. No tracked private env/key file or match in a limited tracked-file credential-pattern check. This does not attest to Git history or external secrets. Treat checked-in Worker identity settings as configuration requiring operator review. No production config was changed.

## D1 migration manifest

Apply only missing migrations in numeric order after separate approval. Check the actual migration ledger and schema together. Stop on drift or partially applied SQL. Repository instructions referring only through 0005 predate scheduled pricing.

| Order | Expected result |
| --- | --- |
| 0000 | catalog keyed by id with revision and JSON body, orders keyed by id with created and JSON body, staff keyed by email |
| 0001 | orders indexes by_date and expired_holds (partial pending index) |
| 0002 | events audit table keyed by id |
| 0003 | inventory_history with inventory_history_by_at and inventory_history_by_product_at |
| 0004 | product_images with product_images_cleanup, R2 object references and eligibility times |
| 0005 | cleanup_locked column and product_images_cleanup_revision trigger advancing catalogue revision on lock acquisition |
| 0006 | product_price_history with product_price_history_by_product_at and product_price_history_by_at |
| 0007 | price_schedules with price_schedules_due, price_schedules_product and unique partial price_schedules_one_pending_product_time |

No new migration for 6A. Keep JSON fields for older orders, absent Tamil labels and legacy settings. Never infer historical prices or recreate guest keys. Preserve stable product/category IDs, draft IDs, revisions, snapshots, holds, delivery dates, slot IDs, audit history, staff, schedule timestamps, cleanup locks and R2 keys. Reservations decrement available kg and write movements alongside the order and revision. Slot occupancy counts non-cancelled orders for date and slot. Cancellation/expiry releases capacity via order state and restores stock with a guarded write. Recheck after recovery.

## Business approval checklist

- [ ] Confirm all seven categories and photographs for Fragrant Flowers, Samanthi, Roses, Lotus, Leaves, Decorative Flowers and Decoration Items. Reconcile the 69 source entries against saved drafts and published records. Verify Tamil names and preorder restrictions. Keep eight samples f0–f7 out of public results without deleting history.
- [ ] Review six source-versus-seed candidate pairs from the local name matcher. Jasmine / Jasmine buds, Crossandra / Crossandra, Pink Lotus / Pink lotus, Rose / Country rose, Rose / White tuberose and Orchid / Purple orchid. Substring matches can be false positives. Do not merge automatically.
- [ ] Check each product's approved photo, integer rupee selling price, available kg, whole-kg minimum and maximum, low-stock and availability settings. Publish only by authorized decision.
- [ ] Approve PIN list, temporary exclusions, distances, radius, fixed or distance rates, overrides, free threshold after discount, coupons, delivery slots and holidays. Verify merchandise minimum before discounts and fees, minimum and maximum weight, maximum amount, hold duration and COD choice.
- [ ] Verify the four published phones, direct WhatsApp destination, location and saved hours against the confirmed seven-day schedule. Leave business email blank until confirmed. Approve complete privacy, terms, shipping, cancellation and refund content. Confirm payment sign-off separately.

## Phase 6A.2 business configuration

- **Business information.** New defaults show Monday through Sunday, 8 AM to 8 PM IST. Owner edits remain independent of order acceptance and delivery slots. Explicit saved hours and weekday selections, including a previously saved empty list, remain unchanged. Review these in Shop settings.
- **Product limits.** New products and draft completion start at 1 kg and use available stock. In catalogue JSON, `max: null` follows stock. A positive numeric maximum retains the lower of stock and that cap. Independent cart weight, subtotal and availability rules still apply. For example, 25 kg becomes 10 kg after a 15 kg reduction and zero blocks new purchases. Checkout rechecks quantities and the revision before reserving stock. No saved bag is silently resized.
- **Existing records.** The eight sample products f0–f7 retain numeric caps. Any existing business product with a numeric maximum or a different minimum needs separate approval to change. Review each in the product editor and select Available stock where authorized. The 69 source drafts remain unpublished. Supply actual prices, stock, low-stock settings and photographs before explicit publication. Authorized staff manage replenishment and pricing. No daily reset, generated price or new schedule. Existing order holds, releases and deliberately entered schedules continue to operate.
- **Cart settings.** Fresh seed configurations use a disabled monetary minimum and zero threshold. Legacy settings without a switch continue to apply their saved minimum. In particular, older sample configurations may have a ₹100 minimum. Review the switch before launch. The client has not approved a monetary threshold.
- **Images.** Owner and Manager can upload, replace or remove images on product and category forms. Save to apply. The existing R2 ledger, reference checks, delayed cleanup and fallbacks remain in use. Supply accurate photos for all seven categories and each product.
- **Delivery.** Configure only approved Chennai PINs in Delivery settings. The explicit list determines coverage. There is no city geocoder or automatic 600-prefix approval. Verify distances, radius, enabled flags, distance bands and overrides. An absent area or missing base rate fails closed even when a free threshold would apply. Sample PINs and charges are local fixtures only. Do not copy them to production.
- **Policies.** Cancellation eligibility, deadlines, refund conditions, method and timing still need approved wording. Existing routes remain available with contact guidance. No blanket refusal of refunds was added.

No migration or existing database rewrite is needed. Keep ordering paused pending the release gates above. No live settings or records were inspected.

Local validation passed typecheck and 72 automated tests with zero skips. The competing orders test confirmed one successful last-stock reservation and one stale revision rejection. Wrangler exited in dry-run mode. Eight distinct focused Chromium tests passed across runs on disposable D1/R2. The first run passed seven and exposed an image test racing the editor redirect. One rerun timed out during startup before executing tests. With a temporary 240-second startup allowance, the image and contact checks passed and the updated Owner check caught an obsolete weekday instruction and misplaced email placeholder. The final wording correction passed the Owner test alone. No browser cases were skipped. The temporary override was removed. No full browser or screenshot suite was run.

## Phase 6B.1 local release preparation

**Reference only. These remote operations require separate authorization.** The resource names and commands below come from local configuration. Account ownership, live bindings, deployed code, GitHub deployment hooks, backup coverage and migration state remain unverified. Check Cloudflare Builds branch rules and other repository integrations before any push. No local GitHub Actions workflow establishes whether a push deploys.

### Backup commands for a future authorized operator

Use Git Bash in the project root. Authenticate separately, verify the target account and freeze writes including scheduled work. Set `BACKUP_DIR` to a new, private, encrypted directory outside the repository. The D1 export includes private order data. Never commit it. The project has no full-bucket backup script. The R2 commands below require a separately installed AWS CLI, an approved read-only R2 profile and the verified S3 endpoint in `R2_ENDPOINT`. They copy object bodies and list metadata. Preserve custom and HTTP metadata separately where needed.

```bash
npx --no-install wrangler d1 export pookal-db --remote --config wrangler.jsonc --output "${BACKUP_DIR:?}/pookal-db.sql"
aws --profile pookal-r2-backup --endpoint-url "${R2_ENDPOINT:?}" s3api list-objects-v2 --bucket pookal-images --output json > "${BACKUP_DIR:?}/objects.json"
aws --profile pookal-r2-backup --endpoint-url "${R2_ENDPOINT:?}" s3 sync s3://pookal-images/ "${BACKUP_DIR:?}/objects/" --only-show-errors
```

The profile name is an operator setup example. For an individual known object, the installed Wrangler also supports `npx --no-install wrangler r2 object get "pookal-images/${OBJECT_KEY:?}" --remote --config wrangler.jsonc --file "${BACKUP_DIR:?}/object-copy"`. Verify a fresh destination, key inventory, checksums and an isolated restore before proceeding.

### Migration and deployment commands

1. After backup verification, use `npm run db:remote:list` and review the ledger and schema. The script expands to `wrangler d1 migrations list DB --remote --config wrangler.jsonc`.
2. Only after approval of the exact pending set, use `npm run db:remote:migrate` once. It expands to `wrangler d1 migrations apply DB --remote --config wrangler.jsonc`. Repeat the list check and inspect schema drift. Migrations 0000–0007 create no initial business catalogue row.
3. Verify Access and the existing catalogue row. Deploy and verify draft-compatible code before considering provisioning. After release approval, `npm run deploy` runs `npm run build && wrangler deploy`. This is a real deployment. The separate dry run is `npm run deploy:check`. Neither provisions catalogue data.

## Phase 6B.5 catalogue provisioning

The operator reports production migrations 0000–0007 applied and a downloaded D1 backup restored and verified locally. Do not repeat migrations as part of this procedure. No live state was accessed during tool preparation. The following commands are for a separately authorized operator.

### Before running

**Phase 6B.5.1 compatibility hold.** Do not provision drafts while a legacy Worker serves the catalogue. In the local `1183e80` snapshot, a settings save retained the top-level draft array but stripped newer settings. Its public market response included that draft array. Confirm the active Worker version and verify draft exclusion, category visibility and settings preservation in a private rehearsal before importing. The live build was not inspected.

Both the historical and current cart forms explicitly submit unchecked ordering and COD as false. In local tests an authorized revision-2 save produced revision 3 and retained both false values. A stale revision returned 409. Demo restrictions can mask the effective open flag on reads. Require a confirmed settings write, matching audit and fresh stored flags before relying on a pause. If the saved values are still true, stop and investigate the save response and any later settings writes. Do not bypass the provisioning guard.

1. Use the reviewed checkout, Node 22.13+ and installed dependencies. Confirm the intended Cloudflare account, Worker `pookal`, binding `DB`, database `pookal-db` and its UUID against the approved deployment record. Confirm the schema and migration ledger including `events`. Keep a current restorable backup with the pre-write catalogue body, revision and audit evidence in private storage.
2. Supply `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` privately as process environment variables. Use least-privilege D1 read access for review and D1 edit access only for approved application. The script uses the account-scoped Cloudflare D1 REST API, checks the configured database name and UUID against metadata and never loads private env files. Never paste credentials into commands, Git or reports.
3. Freeze competing admin edits, order writes and scheduled activation during application. Saved `settings.open` must be false. Demo restrictions, time windows and temporary delivery pauses alone do not qualify. If open, stop and obtain authorization to pause it separately, then repeat review. Never use `db/local-seed.sql`, an emulator export or the local importer on production.

### Existing row 1

Read-only review, including when the products list is empty:

```bash
npm run db:remote:catalogue
```

Inspect the sanitized report for database, revision, ordering, existing and expected counts, additions, sample matches, duplicate candidates, conflicts and blockers. Record numbers are one-based across products followed by drafts. Duplicate candidates use trade-name similarity, can be false positives and are never merged. Review conflicts separately. Blockers prevent writing. Invalid JSON, schema violations, ambiguous IDs and unexpected rows stop the tool. If ordering or any record changes, repeat review.

Only after approval, replace `REVIEWED_REVISION` below with the exact numeric revision from that dry run. Do not automate selection of the latest revision.

```bash
npm run db:remote:catalogue -- --apply --database pookal-db --revision REVIEWED_REVISION
npm run db:remote:catalogue
```

### Only if the report says absent

Initialization requires a separate private, approved UTF-8 JSON settings object outside the repository. Use the `settings` schema in `lib/market.ts`, with no catalogue wrapper, credentials, sample values or customer data. Supply approved integer `radius`, `fee`, `min`, `max`, `limit` and at least one real Chennai zone with `pin` and `km`. Supply approved ranges when using distance mode. Set `open`, `deliveryEnabled` and `minEnabled` to false. Leave COD and delivery scheduling disabled. Use confirmed Pookal business defaults. Stop if any required value lacks approval. Set `SETTINGS_FILE` to the private file path in Git Bash. Keep that exact file unchanged between review and approval.

```bash
npm run db:remote:catalogue -- --settings "${SETTINGS_FILE:?}"
# Separate authorization required after reviewing the above report
npm run db:remote:catalogue -- --apply --database pookal-db --revision absent --settings "${SETTINGS_FILE:?}"
npm run db:remote:catalogue
```

Initialization inserts only when the table remains empty and starts at revision 0. Existing rows refuse initialization settings. An empty starting catalogue should end with seven categories, zero products and 69 hidden drafts. Fragrant Flowers 16, Samanthi 6, Roses 7, Lotus 4, Leaves 16, Decorative Flowers 17 and Decoration Items 3. Existing client IDs count toward coverage in either products or drafts, so additions can be lower.

### Verification and recovery

The tool appends missing source records only. New categories follow source visibility unless they could expose an existing product, in which case they remain hidden. Existing sample IDs f0–f7 are matched against the sample name or image path. Ambiguous matches are flagged. Samples retain their visibility, stock and history. Review any public samples separately before release. No price, stock, photo, schedule or publication is assigned. Future product completion uses whole kg, a default 1 kg minimum and a stock-based cap. Existing limits, commercial settings and PIN lists remain intact.

The existing-row update checks id 1, the reviewed revision and the saved boolean ordering flag in SQL. It increments the revision once. The write and conditional `events` insert are sent together in one D1 query request. The tool requires one change each and checks the complete saved object, revision and unique audit event. A repeat dry run should show zero additions. A matching no-op apply writes nothing. Verify public draft exclusion and the order pause separately before resuming other work.

On timeout, verification failure or stale revision, stop. Do not retry blindly. Keep writes paused, preserve the current snapshot and inspect the actual revision, catalogue and audit. Restore the verified backup into isolation and compare later changes. If rollback is authorized, restore only the reviewed previous catalogue body with a fresh revision guard, increment the revision and audit the correction. Reconcile later reservations, images and scheduled prices first. For an unexpected initialization keep the site paused and seek a reviewed recovery plan. No automatic deletion, full database rewind or rollback command is provided.

Local validation passed typecheck and 79 automated tests including seven new provisioning tests. Disposable Miniflare D1 exercised batch rollback and concurrency. The REST envelope was mocked. Actual remote permissions, multi-statement behavior and live result metadata remain unverified. Validate that transport on an approved non-production target before relying on live writes. No remote command was executed.

## Future operator checklist

1. Record release revision, previous Worker version, bindings, routes, Access policy, trigger state and secret version references. Agree on restoration point, acceptable downtime and who can authorize recovery. Keep writes and cleanup paused during the snapshot. Reconcile in-flight holds and payment events.
2. Take a dated, access-controlled D1 export and record a recoverable database point where available. Capture R2 object inventory and verified independent copies including metadata. Encrypt backups and restrict access. Restore into isolated resources first. Compare counts, catalogue revision and body, recent order totals, stock movements, schedules, staff, image ledger and sampled object checksums. Never restore a local seed over business data.
3. After authorization, verify the target account and bindings, apply outstanding migrations through 0007, validate indexes and trigger, and check the catalogue row before routing traffic. Configure Access first. Release the reviewed Worker with ordering paused. Verify www redirects to apex, public admin redirects to the admin hostname and the protected admin root loads the dashboard.
4. Verify allowed and denied roles, guest receipt isolation, public response fields, category visibility, images, mobile navigation, retry behavior and blocked checkout. Inspect sanitized error rates, Worker CPU and D1 usage. Keep real orders off until business and payment gates pass.
5. After schedule sign-off, separately configure a UTC Worker cron such as `* * * * *` for minute precision. The existing scheduled handler uses epoch time. Input and display are Asia/Kolkata. Request-time reconciliation is a fallback. Verify overdue processing, exactly one history entry, unchanged stock and conflict reporting. No trigger was configured here.
6. For rollback, pause ordering and scheduled mutations, preserve current evidence and take another snapshot. Restore the prior compatible Worker and matching settings. Keep compatible additive schema. For damaged data, restore to an isolated target, reconcile all later orders, payments, slot holds and stock movements, restore matching R2 references and verify before cutover. Never blindly rewind a live order database. Repeat the smoke checks before reopening.

## Phase 6A.1 scheduled pricing

An isolated fixture committed a stock change between the catalogue read and activation batch. The previous implementation accepted the competing revision as evidence of its own write. The regression failed with the original ₹100 still present instead of ₹120.

`lib/scheduled-pricing.ts` now reads the earliest pending schedule for each due product alongside the current catalogue. A guarded history insert checks the revision, pending state, schedule version, effective time, prices, product, reason and predecessor order. Its fresh history ID authorizes the remaining writes only inside that atomic D1 batch. Completion also requires the expected catalogue revision after the write. A skipped update violates the existing non-null status constraint and rolls back the batch. Conflict and failure audits share a transaction with their status changes.

Each stale attempt reloads current data. Manual price mismatches become conflicts. Edited or cancelled schedules cannot run from a stale snapshot. Pending predecessors block later changes for that product during contention. Database exceptions roll back and propagate for later retry. Invalid catalogue JSON records a failure for review. No migration or trigger configuration change.

Typecheck passed. All 68 automated tests passed with no skips. Six new deterministic SQLite tests exercise stock and unrelated settings preservation, same-clock activators, overdue ordering, manual conflicts, schedule edits and cancellation, retry exhaustion, skipped writes and audit rollback. They compare the stored order including price and delivery slot after activation. All three focused Playwright tests in inventory-management.spec.ts passed on isolated local resources, including IST creation, editing and cancellation. Wrangler exited in dry-run mode.

A separate in-memory Miniflare Worker check ran two simultaneous activators with an intervening stock write on local D1. Starting at revision 1, it finished at revision 3 with ₹120, 10 kg, completed status, one price history row and one audit. The standalone host binding stalled during fixture setup and was stopped. The Worker binding completed successfully. Git whitespace checks passed. No production validation or release was performed.

## Phase 6A local validation record

- `npm run typecheck` passed. The Phase 6B.1 checkpoint includes `allowImportingTsExtensions` with `noEmit` and bundler resolution for the existing explicit `./business.ts` import in `lib/market.ts`.
- `npm test` passed 62 of 62 with no failures or skips. In-memory SQLite fixtures and mocked bindings exercised roles, development identity exclusion, signed event checks, device receipt keys, product creation/editing, inventory and price history, scheduled pricing, stale writes, reservation/release, capacity, image lifecycle and business settings. These cover the existing tested paths and do not prove all race conditions.
- `npm run test:e2e -- --global-timeout=900000` ran once on disposable D1/R2 with 32 passed, 2 failed, 0 skipped in 6.3 minutes. Admin hit a cold-start heading timeout while still loading. Inventory reopened the product editor before archive navigation completed. The admin test now verifies the redirected dashboard before moving on. Inventory waits for the archive redirect and customer shop rendering before asserting absence. All content assertions remain.
- Targeted rerun of admin.spec.ts and inventory.spec.ts with a 100-second per-test and 420-second global limit passed both in 1.8 minutes. All 34 distinct cases passed across runs. No subsequent full run or separate visual suite. Browser coverage includes separate customer/admin sessions, local R2 replacement and fallback, guest checkout, tracking, mobile and desktop layouts.
- `npm run deploy:check` completed with Wrangler reporting `--dry-run: exiting now`. No live payment, deploy, push, production access, remote migrations or trigger configuration. `git diff --check` passed with line-ending notices.

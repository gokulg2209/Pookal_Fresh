# Phase 4E — Advanced product and inventory management

## Phase status

**Phase 4E is complete locally through Phase 4E.3.** Backend and admin UI are implemented; browser, visual, responsive, and deploy dry-run checks passed. No Phase 5A work was started.

## Phase 4E.1 backend

### Schedules and activation

Migration `0007_price_schedules.sql` adds a D1 schedule ledger with stable schedule IDs, product ID/name snapshots, expected base price, proposed price, UTC effective timestamp, creator and role, reason, lifecycle timestamps, status, and failure information. A due index supports ordered server queries, and a partial unique index prevents two pending schedules for one product at one effective timestamp. Migration `0006_product_price_history.sql` remains additive and stores price transitions separately from inventory movements.

The market API accepts one or many product price schedules with an explicit IST local date and time. `parseIstDateTime` converts Asia/Kolkata (UTC+05:30) input to UTC epoch milliseconds. Past/invalid times, invalid prices, duplicate product entries, unpublished/draft/archived products, and duplicate pending product/time schedules are rejected. Pending schedules can be listed, edited, and cancelled. Editing, insertion, and cancellation rebase later pending schedules in effective-time order. If concurrent scheduling changes cannot preserve an expected base, activation checks the current authoritative product price and marks the schedule conflicted instead of overwriting a manual price.

The Worker exports a `scheduled()` handler that activates due schedules with server time. Market GET and POST handlers also reconcile due schedules before reading catalogue prices or validating checkout; this catches overdue events on the next request. Activation orders work by effective time, creation time, and ID. D1 batches guard catalogue revision, pending status, price-history insert, schedule completion, and audit event together. Concurrent/duplicate activations cannot apply a schedule twice. Transient compare-and-swap misses are retried on the next scheduler or request. Invalid catalogue JSON becomes a visible failed schedule. Hidden or archived products and changed prices become conflicted. Activation changes only price and update timestamp; it leaves stock, visibility, archive state, images, orders, and reservations untouched. Existing order JSON price snapshots are not rewritten. The storefront catalogue and checkout both see the activated price and retain the existing revision-based cart confirmation.

The lifecycle states are `pending`, `completed`, `cancelled`, `conflicted`, and `failed`. Staff with existing pricing permission (Owner, Manager, Inventory) can retrieve schedules; only Owner/Manager/Inventory can create/edit/cancel schedules. Orders staff and customers are denied. Activity events and price-history records retain the scheduling actor/role and source.

### Inventory and permissions

The `bulk-adjust-stock` endpoint supports add, reduce, and set-available-stock operations with whole-kilogram validation, a stable batch ID for retry idempotency, one catalogue revision check, and an atomic catalogue/history/audit batch. Reservations and releases continue to use their existing path. No midnight stock reset was added. An invalid product, negative result, stale revision, or unauthorized role rejects the entire submitted batch.

Temporary unavailability continues to be a product availability state and is enforced by checkout. Inventory staff cannot change availability, publication, product details, limits, or images through the product API; their bulk catalogue path remains limited to stock and price. Existing price history records only actual price changes and captures the adjacent stock values when available. Scheduled price history records null stock values so it cannot imply a stock change. Publication and draft transitions continue to remove the source draft when a draft is explicitly published, avoiding a double count.

## Migrations and local D1

Migrations `0006_product_price_history.sql` and `0007_price_schedules.sql` were applied to the confirmed local Wrangler D1 binding only. Before migration 0007, the local catalogue contained 8 products and 69 drafts; there was 1 catalog row, 0 orders, 4 inventory-history rows, and 0 product-image rows. The migrations create history/schedule tables and indexes only and do not rewrite catalog/order/image data. No local database reset or reseed was run.

Production migration state remains unverified. A future approved production rollout must review/apply migrations 0006 and 0007 in order before deploying code that queries these tables. The Worker scheduled handler is present, but `wrangler.jsonc` has no cron trigger. Enabling a recurring trigger requires a separately reviewed production configuration change; no trigger was added here. Until a trigger is approved and configured, request-time reconciliation is the fallback and a closed-browser activation guarantee is not active in production.

## Testing in Phase 4E.1

Focused API tests cover IST conversion and invalid dates, multiple product schedules, activation, duplicate/concurrent activation, price history, unchanged stock and order snapshots, manual-price conflict, edit/cancel and downstream price rebase, role restrictions, bulk stock idempotency/revision/negative-result validation, and temporary unavailability checkout rejection. Migration 0006/0007 are applied to isolated Node SQLite fixtures. The image test fixture also applies both migrations because market reads now perform scheduled reconciliation.

Final Phase 4E.1 validation:
- `npm run typecheck`: passed.
- `npm test`: **57 passed, 0 failed**.
- `git diff --check`: passed; Git printed existing LF-to-CRLF working-copy warnings.
- Local Wrangler migration check: no migrations pending after applying 0006 and 0007.
- Post-migration local D1 counts: 8 products, 69 drafts, 0 orders, 4 inventory-history rows, 0 product-image rows, 0 price-history rows, and 0 schedules. Counts match the pre-0007 baseline; the migration did not replace catalogue/order/history/image data.

## Phase 4E.2 admin UI

The Products screen now has table/grid views, bilingual search, category/publication/availability/image filters, sorting, unique product/draft counts, role-scoped row actions, bulk selection, and reviewed bulk price/stock/temporary-availability changes. Bulk percentage changes use integer arithmetic and round to the nearest rupee with `Math.round`; invalid and ineligible rows are displayed as skipped before explicit confirmation. Bulk requests use a stable retry batch ID and the existing server revision check.

Daily Inventory is the primary market-update workspace. It shows the IST business date, catalogue update time, product/stock/low/sold-out/modified summaries, filters, staged integer price and whole-kg stock edits, row reset, discard/review/save controls, mobile product cards and a quick-edit bottom sheet. Edits are not sent per keystroke. The separate stock adjustment form retains add/reduce/set semantics and reason history. Incoming catalogue revisions are merged without dropping the user's staged fields; conflicting values show previous, latest, and proposed values and require an explicit keep-proposed or use-latest choice before saving.

The Scheduled Prices tab consumes the existing schedule API for multi-product creation, IST date/time input, confirmation preview, status history, pending edit/cancel, and conflict/failure explanations. Product and inventory rows display pending prices. Activation continues to be server-side; the UI does not run activation timers or configure triggers.

Inventory history now offers IST date windows, permitted staff filters, movement-type filters, pagination, and product-specific price history with the existing migration-backed chart and price/stock snapshots. Product editor forms are grouped into basic information, image, pricing/inventory, availability/publication, and customer-preview sections, with sticky save, existing image upload handling, role-aware fields, and leave protection. Catalogue drafts have unique counts, category/search/status filters, requirement progress, and an explicit authorized edit path; draft entries without business prices/stock/limits remain marked incomplete and are never published automatically.

Dashboard polish adds accessible status-specific colours, richer in-session order notifications, IST delivery-date formatting, and newest-first order sorting with a stable tie break. Published totals reuse the storefront-aware catalogue summary so hidden categories and archived products are excluded, while drafts are counted once by stable ID.

No additional database migration was needed for Phase 4E.2. The UI uses migrations 0006 and 0007, their existing APIs, D1 revision checks, and the current R2 image workflow. Phase 4E.3 added browser coverage and disposable screenshot fixtures. Each test-created product is isolated to the E2E database and archived in cleanup; image replacement uses the local R2 emulator.

### Phase 4E.2 validation

- `npm run typecheck`: passed.
- `npm test`: **58 passed, 0 failed** (the 57 existing tests plus a newest-first order regression test).
- `git diff --check`: passed. Git printed its existing LF-to-CRLF working-copy notices.
- No browser suite, visual suite, screenshot capture, or deploy dry run was run; those are reserved for Phase 4E.3.
- No database migration was created or applied in Phase 4E.2. No production resource was accessed or changed.

## Phase 4E.3 browser, visual and regression validation

### Browser coverage

The Phase 4D inventory redirect coverage remains. Its route error assertion now checks exact error-screen text, avoiding ordinary Orders page copy. The inventory history assertion scopes to the stock movement table when price history is also rendered. Added browser coverage exercises product table/grid, English and Tamil search, availability filtering, temporary unavailability, draft completion, bulk percentage pricing and stock updates, review/confirmation, mobile quick edit, unsaved navigation protection, revision conflict review, and scheduled price create/edit/cancel in IST. Existing suites cover product editor image upload/replacement through isolated R2, storefront synchronization, checkout revalidation, permissions, dashboard themes/notifications, and responsive storefront behavior.

Final clean browser regression:
- `npm run test:e2e`: **23 passed, 0 failed, 0 skipped**.
- Focused `tests/e2e/inventory.spec.ts` rerun: **1 passed** after scoping the stock-history assertion.
- Focused `tests/e2e/admin.spec.ts` rerun: **1 passed** after making its error-screen assertion exact.
- The final full suite ran after both corrections.

### Visual coverage and screenshots

`npm run test:visual`: **13 passed, 0 failed, 0 skipped**. This includes desktop and mobile Phase 4E capture flows and admin inventory overflow checks at 320, 360, 375, 390, 412, 768, 1024, 1366, and 1920 pixels. The configured storefront viewport tests also passed in the full E2E run. Chromium checks do not replace physical iOS/Android or device camera tests.

The Phase 4E screenshot set contains **15 desktop files and 22 mobile files (37 total)**, including viewport captures for mobile inline edits, quick edit, review, schedule creation, inventory and dark mode. Files are under:
- `artifacts/screenshots/phase-4e/desktop/`
- `artifacts/screenshots/phase-4e/mobile/`

Representative desktop product-table and mobile quick-edit captures were reviewed. The product table had compressed columns and crowded actions; its minimum width and action spacing were adjusted, then visual and full browser suites passed again.

### Final validation

- `npm run typecheck`: passed.
- `npm test`: **58 passed, 0 failed, 0 skipped**.
- `npm run test:e2e`: **23 passed, 0 failed, 0 skipped**.
- `npm run test:visual`: **13 passed, 0 failed, 0 skipped**.
- `npm run deploy:check`: passed; the build succeeded and Wrangler reported `--dry-run: exiting now`.
- `git diff --check`: passed. Git emitted its standard working-copy LF-to-CRLF notices.
- E2E migration and image tests used disposable local D1/R2 resources. The regular local D1 was not reset. No production D1/R2, remote migration, cron trigger, or deployment was used.

### Remaining production readiness work

Phase 4E is complete as a local implementation and validation phase. Separately approved release work must still:
- Review production migration state and apply migrations 0006 and 0007 in order before releasing code that queries their tables. Production status was not checked here.
- Review and configure a production Cloudflare scheduled trigger for the Worker `scheduled()` handler. No remote trigger was configured; request-time due reconciliation remains the fallback until then.
- Review production bindings/environment, staff authorization setup, and delivery/minimum-order settings with the business owner.
- Have authorized staff supply and verify client catalogue prices, stock, purchase limits and images. Drafts remain unpublished until explicitly completed and published.
- Coordinate payment-provider validation with the assigned payment developer; this phase did not change payment integration.
- Verify gallery/camera behavior and accessibility on physical iOS/Android devices, and production R2/CDN/cache behavior only during an approved release process.

No additional Phase 4E.3 migration was required. No production configuration was changed.


# Phase 4D · Pookal staff dashboard

## Architecture

The existing Vinext routes still render `Admin` and use `adminHref`. The inventory-history compatibility route and admin redirect remain in place. The shared shell wraps the existing staff, order, catalogue, inventory and settings screens. It owns the grouped desktop navigation, sticky header, admin search, notification panel, theme preference and mobile drawer. Search lists permitted pages and products. An authenticated order-reference prefix lookup returns IDs only, with a minimum of three characters and a maximum of six matches.

The dashboard and reports use the shared Store loader with a dedicated dashboard query on the existing market endpoint. The response includes the catalogue, server timestamp, permitted KPIs, at most eight recent order summaries and a new-order cursor. Dashboard summaries exclude customer contact details, addresses, payment URLs and access keys. Opening an authorized order loads that specific ID so older search matches also work. Existing orders, payments and customer lists retain their latest-500 scope. Those lists are never used to calculate dashboard totals. Other named staff views skip unrelated order, staff and activity lists.

### Implementation files

| Files | Responsibility |
| --- | --- |
| `app/ui/Admin.tsx`, `app/ui/AdminShell.tsx` | Existing route dispatch, permission-filtered navigation, search, theme, profile and alerts |
| `app/ui/Dashboard.tsx`, `app/ui/Analytics.tsx` | Operational overview, quick actions, daily charts, recent orders and inventory |
| `app/layout.tsx`, `app/admin.css` | Scoped staff theme, cards, forms, navigation and responsive controls |
| `app/ui/Store.tsx` | Scoped data loading, polling, cancellation, stale indication and retries |
| `app/ui/DailyInventory.tsx`, `app/ui/DeliverySettings.tsx` | Product filter and schedule anchors for quick actions |
| `app/api/market/route.ts`, `lib/market.ts` | Authenticated reads, response types and existing settings audit path |
| `lib/dashboard.ts`, `lib/dashboard-data.ts` | Date math, stock summaries, permissions, notification deduplication, polling and SQL aggregation |
| `scripts/e2e-server.mjs`, `tests/e2e/dashboard.spec.ts` | Disposable local sales fixtures, browser checks and screenshots |
| `tests/dashboard.test.mjs`, `tests/api.test.mjs` | Calculation, refresh, authorization and SQLite regression coverage |
| `PHASE_4D.md`, `PROJECT_HANDOVER.md` | Operating notes and phase handover |

## Analytics definitions

- All order queries separate test and live data using the existing demo flag and server payment mode. Demo sales appear only as test data. Amounts are whole rupees formatted for India.
- Revenue is the stored order total including delivery and after discounts, grouped by order creation date. Online orders qualify at Paid, Accepted, Packed, Dispatched and Delivered. COD qualifies only at Delivered, when staff confirm collection. Pending, failed, cancelled, refunded and unknown statuses do not qualify. The model has no separate partial-refund ledger or payment timestamp. No financial reconciliation or provider behavior changed.
- Today's orders include every order created on the current IST date. Open work labelled pending includes Pending, Paid and Accepted. Pending payments include Pending and uncollected COD through dispatch. Packed means ready for delivery. Completed means Delivered. Operational counts span the current mode across all dates unless explicitly labelled today.
- The date selector controls the charts, status breakdown, product ranking and category contribution. The headline cards keep their stated periods. Dates are Asia/Kolkata calendar dates using an inclusive start and exclusive next-day boundary. Presets include today, yesterday, trailing seven or thirty days including today and month to date. Custom ranges allow up to 366 days. The comparison covers the immediately preceding equal number of calendar days. A zero baseline has no percentage. Empty days contain no recorded sales. A missing historical import cannot be inferred from an empty day.
- Product sales use kg and gross line price times kg on qualifying orders. Category shares use the same merchandise basis before coupons and delivery. The current catalogue supplies categories and thumbnails because old orders lack category snapshots. Products without a category match count as Unassigned.
- Published products are visible, non-archived and in visible categories where assigned. Available kg sums regular published stock. Out of stock means below product minimum. Low means at or above the minimum and at or below the existing low threshold, with the existing default of five. Alerts group missing images and commercial fields by active product. Unpublished drafts remain a separate review queue.

## Permissions and controls

Owner and Manager see reports and operational controls. Owner-only staff and shop settings remain restricted. Inventory gets stock, stock editing and inventory history. Orders gets order handling, delivery details on orders and new-order notices. The server checks the existing verified staff identity and role for analytics, search and dashboard payloads. Restricted users receive no revenue aggregates. Staff profile display uses the verified email prefix because the staff table has no display-name field.

The open/pause action asks for confirmation and calls the existing revision-checked settings writer. Activity history records the change. Existing shop hours, checkout safety checks, staff authentication and payment restrictions still apply.

## Refresh and notifications

Dashboard and Reports refresh operational data approximately every 30 seconds in visible tabs, on focus or return, after saves and on manual refresh. A single in-flight request, sequence check and AbortController guard the loader. The dashboard request times out after 20 seconds. Consecutive failures back off to 60, 120 and 240 seconds. Last successful data remains visible with retry. Reports reload on filter or date changes, relevant order changes and manual refresh. They do not query historical line items on every tick.

The first read establishes an order rowid baseline. Subsequent reads deliver up to 100 newly inserted references per refresh in insertion order. Stable order IDs suppress repeats. A toast links to the latest order. The bell supports single and bulk read actions. Unread references are local to this browser, staff profile and mode. Web Locks and a bounded shared list of announced IDs reduce duplicate chimes across tabs. The original short Web Audio tone is opt-in. Use Enable sound or Test sound after a browser blocks playback. Neither historical orders nor a closed browser trigger a new sound. This is foreground polling, with no background push service.

## Themes and mobile

The admin theme starts from system preference until the user selects a mode. Local storage retains theme, sound and desktop sidebar preferences. Scoped CSS variables keep the storefront unchanged. Desktop has a collapsible independently scrolling sidebar. At tablet and phone widths permitted primary destinations move to the safe-area-aware bottom bar. More opens the navigation dialog. Order tables become cards. The charts support touch, pointer and keyboard inspection and respect reduced motion.

## Database and production

No schema changes or new dependencies. D1 aggregates the full history for headline totals. Period queries use creation-date bounds and aggregate JSON order lines by product. The existing date index and SQLite rowid are reused. The all-time KPI query still scans matching orders. Measure D1 read cost at production scale before considering rollups. Keep order insertion and reservation semantics intact. The cursor assumes ordinary append-only order creation. A future order import or database rebuild should re-establish the baseline.

All sales fixtures are confined to the disposable E2E project. Production migration status, production load, physical devices, real browser audio output and live Access configuration were not tested. No production access, remote migration, production checkout enablement or deployment is part of this phase.


## Final validation · 2026-12-30

- `npm test`: **53 passed**.
- `npm run typecheck`: passed.
- Full E2E run: **19 passed, 1 failed**. The existing inventory browser test raced its expected product-save redirect when reopening the editor.
- Focused rerun after synchronizing on that redirect: **1 passed**. Together, all tests from the full run and focused rerun passed, with that single test rerun.
- `npm run test:visual`: **10 passed**. Generated 7 desktop and 8 mobile dashboard captures in `artifacts/screenshots/phase-4d/`.
- `npm run deploy:check`: passed and exited in Wrangler dry-run mode. Build printed a plugin timing warning.
- `git diff --check`: passed.

No migration was created. The dashboard fixture data exists only in the disposable browser database. No deployment, remote database or R2 access, or real payment was performed.

# Pookal Project Handover

## Phase 6B.9.1 client demonstration prepared locally

Follow the [operator sequence](PRODUCTION_READINESS.md#phase-6b91-public-client-demonstration) for the public demo instead of the hidden import below. Deploy compatible code and static assets first, then separately authorize the previewed revision and public catalogue write. Never run both modes. The eight-sample baseline must still be intact. No production state was read or changed during preparation.

`lib/demonstration.mjs` supplies nine static photo matches and one-time deterministic indicative amounts. The existing provisioner adds 69 editable bilingual products, seven categories and a catalogueDemo flag, keeps stock at zero, archives the samples once and requires orders and COD off. The API and storefront enforce that lock independently of the payment provider. Two products remain enquiry-only. Product editors can replace images with managed uploads. Remaining photo gaps use the branded fallback. Subsequent provisioning preserves staff edits. Use the documented separate price and unit approval file before retiring demo mode. Sales remain paused afterwards.

Local verification passed with 86 automated tests, TypeScript, two focused Chromium tests, Wrangler deployment dry run and Git whitespace checks. Playwright overlays the demonstration content on isolated market responses. Separate Miniflare and SQLite route tests exercise writes, public filtering, staff edits, checkout rejection and retirement. Ten viewport captures are under `artifacts/screenshots/phase-6b91/{desktop,mobile}/` with a customer contact sheet at `artifacts/screenshots/phase-6b91/review.jpg`. Browser command is `npm run test:e2e -- catalogue-demo --global-timeout=260000`. No migration, cron or payment changes.

## Phase 6B.9 local catalogue preparation

The operator reports a successful deployment. The opt-in temporary mode in `scripts/provision-catalogue.mjs` and `lib/provision-catalogue.mjs` targets the existing revisioned catalogue. Follow the [operator sequence](PRODUCTION_READINESS.md#phase-6b9-temporary-catalogue) before importing anything. Confirm kg IDs before first use. The empty approval file keeps all 69 records unpriced. All seven new categories and all new client records stay hidden. The optional eight-sample archive is reversible. Both order acceptance and COD must already be disabled.

Nine licensed JPEGs with seven category and eight candidate product matches are in [catalogue-assets](catalogue-assets/README.md). Use existing admin upload and editing after verification. No live catalogue read, write, R2 upload, deployment, payment change or migration occurred here.

Local checks passed with Node 22.17.0. Typecheck passed and 46 tests passed with zero failures or skips across `tests/provision.test.mjs`, `tests/api.test.mjs`, `tests/catalogue.test.mjs` and `tests/image.test.mjs`. Run the files together because some API fixtures depend on earlier tests. Coverage includes hidden public responses on the release route, guarded archive, no repeat overwrite, settings, images and admin edits. Production compatibility is based on local source and fixtures only.

## Phase 6B.6 pre-deployment checkpoint

The operator verified production migrations 0000–0007, a tested D1 backup and restore, empty R2, revision 3 with orders and COD off, eight sample products, no imported client drafts, demo payment mode and no Worker Git connection. This supersedes earlier pending migration notes. The release preparation itself was local only.

The reviewed release includes the separate Phase 6B.5 operator tool, the cart settings persistence tests and a stricter development-only guard for demo checkout and sample initialization. The compiled production route does not initialize or expand the sample catalogue. Existing visible samples will remain. The settings fixture preserved both false flags and revision 3. No payment adapter or Access authentication changes.

Wrangler retains dashboard-only variables. Compare all five explicitly declared variables and the actual Access and resource configuration privately before deploying. Follow [the release checklist and rollback procedure](PRODUCTION_READINESS.md#phase-6b6-release-checkpoint). Capture the prior Worker version ID, confirm the approved account and verify the backup. Only after separate approval, run `npm run deploy` from the clean checkpoint. Do not run migrations or imports with this release. Verify demo restrictions, draft privacy, saved settings, public routes and Access before any later provisioning. A legacy rollback becomes unsafe once drafts exist.

Typecheck, 81 automated tests, two targeted browser tests, Wrangler dry run and whitespace checks passed. No production access, deployment, Git push, remote configuration or provisioning occurred.

## Phase 6B.5 operator handover

`scripts/provision-catalogue.mjs` checks the configured Worker and D1 identity using private process variables `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. Verify the account, database UUID, migration ledger and current backup separately. `lib/provision-catalogue.mjs` uses the existing stable UTF-8 source and additive merge plan. The existing local importer remains local-only.

For a separately authorized operator, review with `npm run db:remote:catalogue`. Expect a sanitized revision, ordering state, counts, additions, sample IDs, duplicate candidates, conflicts and blockers. Empty product and draft lists with no existing categories should yield seven categories, zero products and 69 drafts. Existing samples and edits remain untouched. Never publish, archive or merge records as part of this operation.

With ordering saved off and writes frozen, replace `REVIEWED_REVISION` with the reviewed number in `npm run db:remote:catalogue -- --apply --database pookal-db --revision REVIEWED_REVISION`. If row 1 is absent, follow the separate approved settings procedure in the runbook. Review with `npm run db:remote:catalogue -- --settings "${SETTINGS_FILE:?}"` and only after approval use `npm run db:remote:catalogue -- --apply --database pookal-db --revision absent --settings "${SETTINGS_FILE:?}"`. Run the plain dry run again and expect zero additions.

On uncertain results, stop and inspect the revision and audit before retrying. Keep ordering off, compare the verified backup in isolation, reconcile any later changes and obtain approval for a guarded, audited catalogue-only recovery. No automatic rollback. Typecheck and 79 tests passed locally including seven new tests. The live REST transport remains unverified.

## Project overview

Pookal is an Indian wholesale flower and decoration-material e-commerce platform. The customer storefront and staff dashboard use Vinext (Next.js-compatible App Router), React, TypeScript, Vite, Cloudflare Workers, D1, and R2. Production domains configured in Wrangler are `pookalfresh.in`, `www.pookalfresh.in`, and `admin.pookalfresh.in`. Worker name is `pookal`; bindings are `DB` and `BUCKET` for the named production D1 and R2 resources.

The catalogue is revisioned JSON in D1 and is the source of truth. Orders are stored in D1, inventory movements and staff actions are audited, and product image bytes are held in R2. Product images use one image reference per product. A customer cart persists locally and is revalidated by server-side catalogue/checkout rules. Quantity is whole kilograms only.

Payment-provider integration is owned by another developer. Preserve the current payment behavior and restrictions; do not modify it as part of other phases.

## Business requirements and permanent rules

- Wholesale flowers and decoration materials have daily-changing price and stock. Do not fabricate prices, stock, discounts, ratings, popularity, delivery promises, contact details, or translations.
- Products retain stable IDs and URLs, English names, optional Tamil names, one image, category, pricing, stock, availability, and purchase limits. Tamil names are editable; older products without `tamilName` are supported.
- Current supported sales quantities are integer kilograms. Respect product and cart limits, available stock, ordering pause state, and server validation.
- The catalogue has seven stable business categories. Preorder products are currently Tonkin Jasmine and Sangu Poo; they have an enquiry path and cannot pass standard checkout validation.
- Admin API permissions are enforced server-side: Owner has full management; Manager can create/edit products and manage inventory/prices/images; Inventory can update existing inventory/prices and view permitted history but cannot create/archive products or alter restricted fields; Orders keeps order-related capabilities only; customers receive public read access only.
- Keep R2 private. Image uploads are validated, optimized to WebP in supported browsers, referenced by unique UUID URLs, and replaced through a revision-checked D1 update. Cleanup is delayed and rechecks catalogue/order references before deletion.
- Storefront catalogue refresh uses the existing visible-tab polling/focus mechanism, avoids overlapping/stale responses, and preserves cart contents.

## Completed phases

1. **Phase 1 — safe local development:** Wrangler local D1/R2 emulation, local-only development authentication, local DB scripts, env examples, documentation, and production isolation protections.
2. **Phase 2 — inventory management:** product management/archive, daily bulk inventory, stock adjustment reasons, inventory history, role enforcement, concurrency protections, and storefront catalogue synchronization.
3. **Phase 3 — image management:** client processing and preview, validated authenticated WebP uploads, private R2 storage, immutable image IDs, product replacement/removal, lifecycle ledger and safe cleanup strategy.
4. **Routing fixes:** verified `/admin` redirection and inventory history routes, including compatibility route `/admin/inventory-history`.
5. **Phase 4A — storefront redesign:** mobile-first customer shopping layout, navigation, category/product sections, search, location and cart summary refinements.
6. **Phase 4B — bilingual products/cards:** optional Tamil name, Unicode-normalized bilingual search, compact quick-add/quantity UI, availability presentation, category and product detail refinements.
7. **Phase 4B.1 — client catalogue/categories:** centralized seven-category, 69-product catalogue, safe local dry-run/idempotent importer, category management and category-first browsing, drafts, and preorder modes.
8. **Phase 4B.2 — browser QA:** Playwright/Chromium, loopback-only disposable D1/R2 test environment, customer/admin/inventory/image/responsive tests, and screenshot generation.

9. **Phase 4C — guest checkout:** Shared cart and delivery quoting, optional schedules, minimums and capacity protection. See [PHASE_4C.md](PHASE_4C.md).
10. **Phase 4D — admin dashboard and navigation:** Permission-aware desktop and mobile navigation, scoped light and dark themes, server-calculated revenue and order metrics, period reports, stock alerts, operational refresh and foreground order notices. See [PHASE_4D.md](PHASE_4D.md).

Phase 4E completed locally, including backend, admin UI, browser/visual regression, screenshots, and a Wrangler dry-run check. Migrations 0006 and 0007 were applied only to local D1; production migration and scheduled-trigger configuration remain unverified. Phase 5B.1 official branding and business information are documented in [PHASE_5B.md](PHASE_5B.md). No production resource was accessed or changed.

## Important files

| Path | Responsibility |
| --- | --- |
| `app/` | App Router pages and API handlers for storefront, admin, image, and market APIs |
| `app/ui/Store.tsx`, `Flowers.tsx`, `Purchase.tsx`, `shared.tsx` | Customer storefront, product/category browsing, purchase UI, and shared components |
| `app/ui/Admin.tsx`, `DailyInventory.tsx`, `InventoryHistory.tsx`, `ImageField.tsx`, `ProductImage.tsx` | Staff shell, bulk inventory/history, product image editor, shared product image renderer |
| `lib/market.ts`, `product.ts`, `inventory.ts`, `upload.ts`, `image.ts` | Catalogue/business rules, product and stock validation, upload and image behavior |
| `lib/access.ts`, `identity.ts`, `local-auth.ts`, `admin-routes.ts` | Access/JWT identity, fail-closed local auth, route registration/compatibility |
| `db/schema.ts` | Drizzle SQLite/D1 schema declarations |
| `drizzle/` | Ordered SQL migrations `0000`–`0007` |
| `data/business-catalogue.mjs` | Client catalogue definitions and deterministic product/category IDs |
| `scripts/import-catalogue.mjs`, `lib/catalogue-import.mjs` | Local safe catalogue dry-run/import |
| `wrangler.jsonc` | Production Worker, domains and resource bindings; do not point local commands remotely |
| `vite.config.ts` | Vinext/Vite config and isolated E2E config selection |
| `scripts/e2e-server.mjs`, `playwright.config.ts`, `tests/e2e/` | Disposable local browser environment, Playwright settings and browser tests |
| `README.md`, `AGENTS.md` | Setup and ongoing developer instructions |

## Database and migrations

Current local schema is deliberately compact and partly JSON-backed:

- `catalog(id, revision, body)` stores revisioned catalogue/settings JSON; Tamil names and product/category metadata are fields in that catalogue and do not require a dedicated column migration.
- `orders(id, created, body)` stores orders and supports date/expired-hold indexes.
- `staff(email, role)` stores authorization roles.
- `events(id, at, actor, detail)` stores activity records.
- `inventory_history` stores product ID/name snapshot, previous/new/difference stock, movement type, reason, actor, optional order ID/note, and timestamp, with time/product indexes.
- `product_images` stores UUID, lifecycle status, product association, creation/eligibility times and cleanup lock. Image bytes remain in R2.

Migration files currently present:

| Migration | Purpose |
| --- | --- |
| `0000_light_bullseye.sql` | Base catalog, orders, and staff tables |
| `0001_orders_index.sql` | Order date and expired-hold indexes |
| `0002_activity.sql` | Activity event log |
| `0003_inventory_history.sql` | Stock movement ledger and indexes |
| `0004_product_images.sql` | R2 image lifecycle ledger |
| `0005_image_cleanup_lock.sql` | Cleanup lock and revision invalidation trigger |
| `0006_product_price_history.sql` | Product price transitions, role/source, and adjacent stock snapshots |
| `0007_price_schedules.sql` | Pending/final scheduled prices and due/product indexes |

Migrations 0006 and 0007 were applied to the confirmed local Wrangler D1 only. Before 0007, the local fixture had 8 products, 69 catalogue drafts, 0 orders, 4 inventory-history rows, and 0 product-image rows. The additive migrations did not rewrite those tables. Local normal development uses `npm run db:local:migrate` or `npm run db:local:init`. **No remote migration command was run.** Production migration state is unverified. Review the complete ordered migration state before any separately approved production migration. Never edit applied migrations; add new migrations after `0007`.

## Seven business categories and 69 client products

The source of truth is `data/business-catalogue.mjs`. Client product entries below are names only; no commercial prices, stock, or photographs were supplied for this catalogue.

| Category | Slug / stable ID | Count | Client products |
| --- | --- | ---: | --- |
| Fragrant Flowers | `fragrant-flowers` | 16 | Champak; Ylang-Ylang; Tonkin Jasmine; Jasmine; Crossandra; Royal Jasmine; Indian Jasmine; Butterfly Pea; Henna Flower; Coral Jasmine; Oleander; Country Tuberose; Hybrid Champak; Fragrant Screw Pine; Ixora; Marikozhunthu |
| Samanthi | `samanthi` | 6 | Ishwarya Samanthi; Paper Samanthi; Colour Samanthi; Sendu Samanthi; Sangu Poo; Lady Poo |
| Roses | `roses` | 7 | Panner Rose; Naatu Panner Rose; Simla Rose; Peice Rose; Karuppu Rose; Chocolate Rose; Button Rose |
| Lotus | `lotus` | 4 | White Lotus; Pink Lotus; Alli Lotus; Olai Lotus |
| Leaves | `leaves` | 16 | Thulasi; Thiruneer Pachai; Maruvu; Thavanam; Vilvam; Vilvam Kaai; Lotus Leaf; Lotus Kaai; Panner Ilai; Pachai; Nochi Ilai; Maruthani Ilai; Vanni Ilai; Aadathoda Ilai; Paalai; Savuku |
| Decorative Flowers | `decorative-flowers` | 17 | Gerbera; Asparagus; Rose; Harika Leaves; Pillars (Y.B.W. Filling); Goldenrod; Foam Box; Hybrid Crishnatham; Carnation; Asiatic Lily; Oriental Lily; Double Gladiolus; Orchid; Cyprus; Anthurium; Limonium; Rose Cut Roses |
| Decoration Items | `decoration-items` | 3 | Foam; Vaada Malli; Kozhikonda |
| **Total** |  | **69** |  |

Category Tamil labels and client-supplied product Tamil names are in the source data where provided. Products with unconfirmed Tamil names intentionally omit `tamilName`.

### Draft and sample configuration

- Import command `npm run db:local:seed:catalogue` is **dry run by default**. Inspect its duplicate-candidate and count report first. Use `npm run db:local:seed:catalogue -- --apply` only for local D1 import.
- Import assigns deterministic `biz-<category>-<slug>` product IDs. It adds missing categories and hidden/draft catalogue entries without overwriting existing products, images, inventory, orders, or history.
- Business catalogue products are drafts/hidden and have no supplied price, stock, or image. They must remain unpublished until authorized staff fill in valid business data and a correct product image.
- The eight earlier local sample products remain separate and untouched. E2E preview fixtures (including visible examples in each category and 69+ records for layout testing) are generated only inside disposable E2E D1. Do not import fixture values into real/local business catalogue data.
- Tonkin Jasmine and Sangu Poo are configured as preorder. They remain outside standard checkout and show enquiry/informational behavior depending on verified contact configuration.

## Local setup and testing

Windows Git Bash from the project root:

```sh
npm ci
cp .dev.vars.example .dev.vars
npm run db:local:init
npm run dev
```

Customer URL: `http://127.0.0.1:5173/`. Admin URL: `http://127.0.0.1:5173/admin/dashboard`. Change local `LOCAL_DEV_AUTH_ROLE` only in `.dev.vars` to test Owner, Manager, Inventory, or Orders; restart the server after changing it. Local demo checkout remains loopback-only, requires demo payment mode and honors the saved shop-open setting. Do not put real credentials in local files.

Useful commands:

```sh
npm run db:local:init
npm run db:local:tables
npm run db:local:seed:tamil
npm run db:local:seed:catalogue                 # dry run
npm run db:local:seed:catalogue -- --apply      # local only, after reviewing report
npm run typecheck
npm test
npm run test:e2e
npm run test:e2e:headed
npm run test:e2e:ui
npm run test:e2e:report
npm run test:visual
npm run deploy:check                            # build plus Wrangler dry run; not deploy
```

E2E uses Chromium and a disposable project copy, local D1 store and R2 emulator at `http://127.0.0.1:5174`; it does not reset `.wrangler/state`. Install the browser when needed with `npm exec -- playwright install chromium`. The runner guards browser requests to loopback. Standard local D1/R2 persistence is under ignored `.wrangler/state`.

## Production deployment status and restrictions

No deployment or remote D1/R2 operation was performed for the completed work described here. Production D1 migration status and production catalogue/image readiness remain unverified. The current Worker config still points at declared production resources when deployed; local commands must retain explicit local mode. Do not run `db:remote:*`, `npm run deploy`, production cleanup, or production catalogue changes without a separately authorized Phase 6 plan.

Cloudflare Access OTP/JWT verification remains the production admin authentication boundary. Local auth is explicit dev-only configuration and fails closed in deployed builds. Do not change Access policies, domains, authentication, payment integration, or production checkout as a workaround.

## Latest verification and screenshots

Phase 6A reviewed configuration and defensive controls, protected business settings on general saves, prevented production sample initialization, bounded stalled catalogue requests and removed unnecessary storefront clock updates. Typecheck, 62 automated tests and Wrangler dry run passed. The full isolated browser run passed 32 of 34. Both navigation timing failures passed after targeted test corrections. No tests were skipped. Retain the existing local tsconfig change when preparing a release candidate.

Hold public release for infrastructure, Access, data, policy and recovery verification. Keep purchases paused. Resolve payment and hold reconciliation, commercial settings and the remaining launch checks in [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md).

### Phase 6A.2 confirmed business defaults

Monday through Sunday, 08:00–20:00 IST, is the editable display default only. Check saved blank or custom weekdays in Shop settings. Fresh cart settings disable the monetary minimum. Preserve legacy values and obtain approval before changing existing records.

Use the product editor's Available stock option for new products and draft completion. Minimum defaults to 1 whole kg. A null product maximum follows available kg through replenishment, reservations and releases. Numeric caps and existing total cart restrictions continue to apply. Staff supply real prices, stock and images. Scheduling remains deliberate. Product and category image changes use the existing R2 lifecycle. Draft publication is explicit.

Configure only approved Chennai PINs, distances and rates. Unknown areas and missing rates cannot pass checkout. Business email and cancellation and refund wording remain outstanding. See [production readiness](PRODUCTION_READINESS.md) for legacy settings and release gates. No database migration or production configuration change.

Local validation passed typecheck, 72 automated tests, eight distinct focused Chromium checks across runs, the Wrangler dry run and Git whitespace checks. The product image test now waits for save redirects. The final Owner rerun verified corrected hours guidance and contact synchronization.

### Phase 6A.1 scheduled pricing

Reproduced false completion when a competing stock write advanced the catalogue revision. Activation now gates its transaction on the current pending schedule and revision using a unique history ID. A skipped catalogue write aborts completion. Three stale attempts leave the schedule pending and defer dependent prices. Reconcile overdue work before sales.

Typecheck, 68 automated tests, three focused inventory browser tests, Wrangler dry run and Git whitespace checks passed. A disposable local D1 Worker verified one completion, history row and audit after concurrent activation and a stock update. No migration, cron, payment or remote changes. Production verification remains outstanding.

Phase 5B.2 removed the scroll reveal dependency from product grids, centered the branded loader, improved mobile footer and contact readability, and corrected settings toolbar clearance. Typecheck, 62 Node tests and five new focused Chromium tests passed. See [PHASE_5B.md](PHASE_5B.md) for the browser diagnosis, 13 captures under `artifacts/screenshots/phase-5b2/`, image requirements and device checks. No schema or production changes.

Phase 5B.1 local verification: `npm run typecheck` passed; `npm test` passed **62/62**; focused Phase 5B.1 Playwright passed **6/6**; `git diff --check` passed. Ten reviewed screenshots are in `artifacts/screenshots/phase-5b1/desktop/` (7) and `artifacts/screenshots/phase-5b1/mobile/` (3). No migration, deployment, remote trigger, payment integration, production D1, or production R2 operation was performed. See [PHASE_5B.md](PHASE_5B.md).

Phase 4E completed locally on 2026-12-30. Final verification: 58 Node tests passed, 23 Playwright browser tests passed, 13 visual tests passed, typecheck passed, deploy check passed in Wrangler dry-run mode, and `git diff --check` passed. Phase 4E desktop/mobile screenshots (37 files) are under `artifacts/screenshots/phase-4e/desktop/` and `artifacts/screenshots/phase-4e/mobile/`. E2E uses a disposable project copy and local D1/R2 emulators; do not copy its fixtures into regular local or production data. Full details and outstanding release requirements are in [PHASE_4E.md](PHASE_4E.md).

Historical results from Phase 4B.2:

- Existing Node automated tests: **40 passed**.
- Playwright E2E: **14 passed**.
- Visual screenshot groups: **8 passed**, generating 11 desktop and 11 mobile screenshots.
- `npm run typecheck`: passed.
- `npm run deploy:check`: passed as dry run; no deployment performed.
- `git diff --check`: passed.
- JPEG fixture: 145,310 bytes converted to 29,220-byte WebP at 1200 × 800.
- Responsive Chromium viewport checks: 320×568, 360×800, 390×844, 414×896, 768×1024, 1024×768, 1366×768, 1440×900, and 1920×1080; no horizontal overflow found. This is not physical iPhone/Android device verification.

Generated screenshot locations (ignored by Git):

- Desktop: `artifacts/screenshots/desktop/`
- Mobile: `artifacts/screenshots/mobile/`

Named captures include homepage, shop, fragrant flower category, product details, search suggestions, cart, checkout, admin dashboard, daily inventory, product editor, and inventory history.

## Known issues and remaining limitations

- Prices, stocks, and verified images for the 69 client products are not supplied. Draft products must not be published with invented values.
- The eight sample products are local development examples, not the client business catalogue.
- HEIC/HEIF processing depends on browser decoding support; unsupported devices receive a conversion hint and should select JPEG/PNG/WebP.
- Chromium viewport coverage does not validate physical devices, browser-specific camera/gallery behavior, or production CDN/cache behavior.
- Production staff setup, R2 lifecycle readiness and catalogue content still require approved review.
- No performance/load test against real production traffic was run. Do not perform production tests as part of local continuation.

## Pending phases

- **Phase 4E production follow-up:** Scheduled pricing trigger configuration still requires separate authorization.
- **Phase 4F (proposed):** Excel/CSV inventory management.
- **Phase 5:** Production readiness and security review.
- Future production migration and deployment require separate approval. Phase 6A was a local review only.

Keep the phase boundaries. Do not start a later phase until the active task explicitly requests it.

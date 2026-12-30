# Pookal

Pookal is a wholesale flower storefront and staff dashboard. It uses Vinext, React, TypeScript, Cloudflare Workers, D1, and R2. The production domains are `pookalfresh.in` and `admin.pookalfresh.in`.

## Install

Use Node.js 22.13 or later and npm. From the project root:

```sh
npm ci
```

## Local development

Local development uses Wrangler's local D1 and R2 emulators. The production database ID, bucket name, and custom domains remain in `wrangler.jsonc`; local dev does not use remote bindings.

In Windows Git Bash, create the local-only variables file and initialize the local database:

```sh
cp .dev.vars.example .dev.vars
npm run db:local:init
npm run dev
```

Open:

- Customer storefront: <http://127.0.0.1:5173>
- Admin dashboard: <http://127.0.0.1:5173/admin/dashboard>

Stop the server with Ctrl+C. Local D1 and R2 data persists under `.wrangler/state`; it is ignored by Git. Do not put production credentials in `.dev.vars`.

### Local database commands

All of these commands explicitly use Wrangler's local D1 emulator:

| Command | Purpose |
| --- | --- |
| `npm run db:local:init` | Apply pending migrations and insert sample catalogue data if no catalogue exists |
| `npm run db:local:migrate` | Apply pending SQL migrations locally |
| `npm run db:local:tables` | List local tables |
| `npm run db:local:seed` | Insert the sample catalogue only when the catalogue row is absent |
| `npm run db:local:seed:tamil` | Fill only missing Tamil names on recognized sample flowers in local D1 |

The seed is idempotent. It uses `INSERT OR IGNORE` for the initial catalogue row and never updates existing inventory, settings, or orders. The sample catalogue has eight flower products with illustrative prices and stock.

The additive `drizzle/0003_inventory_history.sql` migration creates the stock movement ledger. `npm run db:local:init` applies it locally with the other pending migrations. Existing catalogue and order JSON records remain compatible; history starts recording movements after this migration is applied.

The staff desk includes bulk daily inventory, stock adjustments with reasons, product archive/restore, and paginated inventory history. Inventory changes, reservations, and hold releases write their catalogue/order changes and history rows in one D1 batch.

### Tamil catalogue names and local demo ordering

Products may include an optional `tamilName` string in the existing D1 catalogue JSON. No migration is needed, and older product records without this field remain valid. Owners and Managers can edit the Tamil name beside the English name in the product editor. Search supports English and Tamil text using Unicode NFC normalization.

Fresh local sample catalogues include the proposed Tamil names. To add only missing Tamil names to an already seeded local catalogue, run `npm run db:local:seed:tamil`. This command explicitly uses `--local`, matches the known sample English product names, and leaves existing Tamil names and all other catalogue fields intact; it does not update orders or production resources.

### Business catalogue and category shopping

The client-supplied catalogue is maintained in `data/business-catalogue.mjs`: seven stable category IDs and 69 product entries. Missing Tamil names remain absent. `npm run db:local:seed:catalogue` runs a dry-run summary first; review duplicate candidates and per-category counts, then append only missing categories and hidden drafts with `npm run db:local:seed:catalogue -- --apply`. The importer is local-only, idempotent, revision-checked, and does not overwrite products, orders, inventory history, category edits, or image references. It assigns no prices, stock, or images. Existing sample products remain separate and untouched.

Imported products are not visible to customers until an Owner or Manager completes a draft with valid pricing, stock, purchase limits, and a correct image from Admin → Products. Category names, Tamil labels, descriptions, visibility, display order, and category images can be managed independently under Admin → Categories. Category URLs use stable slugs, and changing a category label does not change its existing slug.

The local `.dev.vars.example` opts into demo checkout for `localhost`, `127.0.0.1`, and `::1` with `LOCAL_DEMO_CHECKOUT=true`. It also requires the demo payment mode. The server still honors the saved shop-open setting, and demo checkout remains paused on all non-loopback hosts, including the production domain.

### Local admin authentication

`.dev.vars.example` opts in to a development-only identity. Copy it to `.dev.vars` to use the Owner dashboard locally. To test other roles, change `LOCAL_DEV_AUTH_ROLE` to `Manager`, `Inventory`, or `Orders` and restart `npm run dev`. The role is supplied only by the local configuration; client request headers are not used for local authentication.

Local auth requires both `LOCAL_DEV_AUTH=true` and a Vite development build. Production builds compile with the development flag off, so this setting cannot activate an authentication bypass in a deployed Worker. Production continues to verify Cloudflare Access JWTs and authorize staff through the `staff` table.

### Local image storage

The Worker uses the local R2 emulator in `npm run dev`. Admin image uploads, reads, and replacements use the normal `/api/image` route and persist locally under `.wrangler/state`. These operations do not access the production bucket.

### Product image handling

Product images are selected in the product editor from the gallery or mobile camera, previewed, then optimized in the browser. JPEG, PNG, and WebP are decoded and converted to WebP; iPhone HEIC works in browsers that can decode it and otherwise shows a format conversion hint. Original files are limited to 10 MB, output is limited to 1200 × 1200 and the server accepts at most 1.5 MB. The browser progressively lowers WebP quality toward 300 KB and never enlarges smaller photos.

Uploads are stored as immutable UUID objects in the existing `BUCKET` R2 binding. D1 stores the UUID, lifecycle state, product association, and cleanup timestamps; image bytes are never stored in D1. The catalogue keeps the public `/api/image?id=…` reference, so every replacement has a fresh URL and visible customer sessions receive it on the existing catalogue refresh. Existing `/flowerN.webp` and previously stored `/api/image` references continue to work.

The additive `drizzle/0004_product_images.sql` and `0005_image_cleanup_lock.sql` migrations track pending, attached, and retired uploads and make cleanup race-safe. An upload remains pending until the revision-checked product save succeeds. A failed or abandoned save leaves the previous product unchanged and the new upload eligible for cleanup after the grace period. Replaced or removed images become eligible only after the product save; other catalogue entries, archived products, and order JSON references prevent cleanup. Immediately before deletion, cleanup locks the object and advances the catalogue revision in the same D1 operation, so an in-flight stale product edit cannot attach an object being deleted. The grace period defaults to seven days and can be set to 1–90 with `IMAGE_CLEANUP_GRACE_DAYS`.

Owners can open the dry-run report in the product editor or request `GET /api/image?cleanup=1`. Cleanup is never run from an upload or storefront request. After reviewing a report, an Owner can explicitly request cleanup with a same-origin `POST /api/image?cleanup=1` and JSON body `{"dryRun":false}`. Each candidate is rechecked against catalogue and order references immediately before R2 deletion. The operation is idempotent and capped at 100 objects per request. Legacy bundled image files are not swept by this process.

For local verification, `npm run db:local:migrate` applies the image ledger migration to local D1, and `npm run dev` uses local R2. `npm test` exercises image upload, authorization, catalogue replacement, stale revision handling, retrieval, audit records, and cleanup reference protections. Before production use, review and apply migration `0004_product_images.sql` to production in a separate approved change; no production migration or cleanup is part of this phase.

## Tests and build checks

```sh
npm run typecheck
npm test
npm run build
npm run deploy:check
```

`npm run deploy:check` builds the production Worker and asks Wrangler for a dry-run bundle. It does not deploy the Worker. Tests use Node's SQLite and mocked bindings; the local-auth tests also verify that the development identity resolver returns no identity in a production build.

### Playwright browser tests

Playwright and Chromium are development-only. After installing project dependencies, install the browser once with:

```sh
npm exec -- playwright install chromium
```

Run the isolated browser suite with `npm run test:e2e`; use `npm run test:e2e:headed` to watch it, or `npm run test:e2e:ui` to use Playwright's test UI. The suite has one worker, no retries, a 60-second test timeout, a 10-second assertion timeout, a 20-second navigation timeout, and a five-minute global timeout. Open the latest report with `npm run test:e2e:report`.

`npm run test:visual` captures the desktop and mobile storefront/admin pages into `artifacts/screenshots/desktop/` and `artifacts/screenshots/mobile/`. Screenshots, traces, browser state, and reports are generated locally and ignored by Git.

Browser tests use only `127.0.0.1:5174`. Their runner creates a disposable project copy, a fresh local D1 store, local R2 emulation, local-only Owner auth, and isolated preview catalogue fixtures. It does not reset the normal `.wrangler/state` data. A request guard blocks non-loopback browser traffic. On Windows Git Bash, run the same `npm run` commands from the project root; if Chromium is missing, run the install command above and rerun the test.

## Production configuration and deployment

`wrangler.jsonc` keeps the production Worker name, D1 database ID, R2 bucket name, and custom domains. With no `remote: true` binding flags, Wrangler uses local emulators for local development. A normal Wrangler deployment still binds the deployed Worker to the production resources declared in that file.

Cloudflare Access OTP must remain configured for `admin.pookalfresh.in`. Production JWT validation uses `ACCESS_ISSUER` and `ACCESS_AUD`; set these and other production variables in Cloudflare/Wrangler configuration. Store credentials only as Worker secrets, never in `.env`, `.dev.vars`, or the repository. `.env.example` is a reference for the names and shape of production values.

After reviewing the build and confirming the production configuration, deployment is:

```sh
npm run deploy
```

This command publishes to Cloudflare. It was not run while preparing the local development environment.

Database changes require a new reviewed SQL migration. Commands that can access Cloudflare production resources are explicitly named `db:remote:*`; do not use them for local setup. Local commands are named `db:local:*` and include `--local` explicitly.

## Payment integration

Payment integration is maintained separately. The application currently uses the existing demo/Zoho selection and server-side payment verification behavior. Do not place provider credentials in local variables or commit them. Configure production provider secrets only through the approved Cloudflare secret workflow.

## Troubleshooting

- **Missing local tables:** run `npm run db:local:migrate` or `npm run db:local:init`.
- **Sample catalogue is missing:** run `npm run db:local:seed`. Existing catalogue data is preserved.
- **Admin role is blank:** confirm `.dev.vars` exists, `LOCAL_DEV_AUTH=true`, and the role is one of Owner, Manager, Inventory, or Orders; restart the dev server after editing.
- **Images disappear between sessions:** keep the same `.wrangler/state` directory and do not delete it; it stores local D1 and R2 data.
- **Local data needs a clean reset:** stop the dev server and remove only the local `.wrangler/state` directory. This does not affect Cloudflare production resources.
- **Production admin sign-in fails:** check Cloudflare Access policy and the production `ACCESS_ISSUER` / `ACCESS_AUD` values. Do not enable local auth in production as a workaround.

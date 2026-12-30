# Pookal Development Instructions

These instructions apply to all work in this repository. Preserve the existing application architecture and user changes. Read the relevant implementation before changing behavior; make focused changes and reuse existing utilities and components.

## Architecture

- Pookal is a wholesale flower storefront and staff dashboard built with Vinext (Next.js-compatible App Router), React, TypeScript, Vite, and Cloudflare Workers.
- Route pages and handlers live under `app/`. Reusable interface components live under `app/ui/`; shared business logic is in `lib/`; D1 definitions and migrations are in `db/` and `drizzle/`.
- `worker/` is the Worker entry point. `wrangler.jsonc` declares production Worker bindings and domains. `vite.config.ts` preserves local and isolated E2E configuration.
- Keep route registration and admin compatibility paths in `lib/admin-routes.ts` consistent. Do not add placeholder routes when an implementation already exists.

## Code and UI

- Use TypeScript, existing validation (including Zod), project conventions, and focused reusable components. Keep API handlers small and business rules in reusable `lib/` utilities.
- Reuse existing catalogue, image, cart, authentication, inventory, and synchronization code. Avoid duplicate fetching/state, unnecessary dependencies, and unrelated redesigns.
- Pookal brand tokens: forest green `#174C3C`, secondary green `#28765B`, marigold `#F5A623`, warm ivory `#FAF8F3`, white `#FFFFFF`, light green `#EAF5EF`, primary text `#172D24`, secondary text `#66756D`, error `#B42318`.
- Storefront work is mobile-first, accessible, compact, and performance-conscious. Preserve the existing Pookal logo, respect reduced-motion settings, use professional SVG icons rather than emoji, and do not invent business facts or marketing claims.
- Products have one product image. Use the shared `ProductImage` rendering path and intentional fallback for missing images. Product image bytes belong in R2, not D1.

## Catalogue and commerce rules

- Product records retain their existing stable IDs and English `name`; optional Unicode `tamilName` is additive and must remain optional for older records. Do not invent Tamil translations. Use `lang="ta"` where appropriate and retain the established Tamil-capable typography.
- Use the centralized client catalogue in `data/business-catalogue.mjs`. Do not merge similar trade names or overwrite administrator edits, images, stock, orders, or inventory history during imports.
- Currently supported quantities are whole kilograms only. Enforce minimum, maximum, stock, availability, ordering, and cart limits in both UI and server logic. Do not silently change quantities or prices.
- Inventory changes are revision-checked and must preserve atomic D1 updates and inventory history. Storefront catalogue refresh is visible-tab aware, refreshes around every 30 seconds and on focus/return, prevents overlap/stale responses, and preserves the cart.
- Availability modes include regular, preorder, and temporarily unavailable. Preorder products must not bypass server checkout restrictions; use the configured enquiry behavior and never invent dates or contact information.

## Database and Cloudflare

- D1 is the source of truth. The `catalog` table stores a revisioned JSON catalogue; `orders` stores order JSON; `staff` stores roles; `events` stores audit events. `inventory_history` stores stock movements. `product_images` tracks pending, attached, and retired R2 image references and cleanup locks.
- Apply additive migrations only. Never rewrite an applied migration. Current local migration files are `0000` through `0005`; review production migration state before any Phase 6 operation.
- The `DB` D1 binding and `BUCKET` R2 binding are used by the Worker. `wrangler.jsonc` holds production bindings. Local development must use local emulators. Never make the R2 bucket public or put image bytes/base64 into D1.
- Image uploads are authenticated and same-origin validated, optimized/validated as WebP, assigned server UUID references, and saved with catalogue revision checks. Retired/orphan cleanup is delayed, reference-checked, idempotent, and owner-controlled.

## Authentication and permissions

- Local authentication is development-only and requires explicit local `.dev.vars` opt-in. It must fail closed in deployed builds and must never trust client-supplied identity headers. Local role selection is configuration-driven.
- Production staff authentication uses Cloudflare Access OTP/JWT validation and D1 staff roles. Preserve JWT verification, origin checks, server-side authorization, and production Access configuration.
- Owner: full product and inventory management, archive/restore, history, and cleanup review. Manager: create/edit products, pricing/inventory, image changes, and permitted history. Inventory: existing product stock/pricing updates and permitted history only; no create/archive or restricted fields. Orders: order capabilities only. Customers: public catalogue reads only.
- Preserve more restrictive existing checks. Do not change payment provider integration or enable production demo checkout.

## Local workflow and testing

- Use Node.js 22.13+ and npm. Windows Git Bash setup: `cp .dev.vars.example .dev.vars`, `npm run db:local:init`, then `npm run dev`.
- Local data is persisted in ignored `.wrangler/state`. Do not run `db:remote:*` during normal development. `npm run db:local:seed:catalogue` is dry-run by default; review its report before using `-- --apply` against local D1.
- Unit tests: `npm test`. Static check: `npm run typecheck`. Build/deployment validation: `npm run deploy:check` (dry run; still review its output). Do not deploy unless explicitly authorized.
- Playwright is a development dependency. Install Chromium with `npm exec -- playwright install chromium`. Browser tests: `npm run test:e2e`; headed: `npm run test:e2e:headed`; UI: `npm run test:e2e:ui`; report: `npm run test:e2e:report`; screenshots: `npm run test:visual`.
- Playwright uses a disposable copy, isolated local D1/R2 state, local demo auth, and loopback-only traffic at `127.0.0.1:5174`. Never point it at production or normal local D1/R2 data. Screenshot output, traces, and reports are generated artifacts and ignored by Git.
- Do not add tests or run broad suites unless requested by the active task. Report the exact checks actually run; do not weaken assertions to manufacture a pass.

## Production safety

- Never deploy, run remote migrations, access/modify production D1 or R2, delete production images, change domains/Access policies, or expose secrets unless a later task explicitly authorizes the exact action.
- Never put credentials, tokens, production secret values, or private environment contents into documentation, source, test output, or commits. Keep `.dev.vars`, `.env`, local emulator state, and test artifacts out of Git.
- Do not modify payment integration; it is assigned to another developer.

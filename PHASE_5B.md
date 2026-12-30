# Phase 5B.1 — Official branding and business information

Completed locally on 2026-12-30. This phase adds the client-confirmed Pookal business identity to the storefront and an Owner-managed settings section. It preserves the existing cart, checkout, admin authentication, payment handoff, catalogue, and delivery controls.

## Official business information

- Public name: **Pookal**; website: `https://pookalfresh.in`.
- Primary phone: `+91 97125 64759`; additional phones: `+91 90428 85007`, `+91 81483 30515`, and `+91 93448 96687`.
- WhatsApp direct conversation: `https://wa.me/919712564759`.
- Address: FB 117, First Floor, Kamarajar Flower Market, Koyambedu, Chennai – 600107, Tamil Nadu, India.
- Google Maps: `https://maps.app.goo.gl/5kGPu7Hay1L14JEP6`.
- Display hours: 8:00 AM–8:00 PM IST.
- Business email and working days remain unset pending confirmation. No social account is claimed.

## Settings and API architecture

`lib/business.ts` defines and validates the public `businessInfo` object: name, normalized phone numbers, address, approved secure Google Maps URL, optional email, display hours, optional working days, and WhatsApp visibility. Defaults use only the confirmed details above. Display hours are informational and do not open/close ordering or alter delivery scheduling.

The object lives in the existing revisioned `catalog` JSON via `lib/market.ts`; no database migration or new table was needed. `POST /api/market` with action `business-info` accepts `{ action, businessInfo, revision }`. Only an Owner may save it. Zod validation, catalogue revision checks, the existing atomic catalogue update, and the existing activity event log apply. Stale saves return the established conflict response. The Shop Settings screen in `app/ui/Inventory.tsx` preserves the draft on conflict and requires deliberate use of the latest revision before reapplying it. Managers and other staff can see that this area is Owner-only; they cannot edit the fields. The public catalogue response includes this intended public information and strips the old legacy contact, WhatsApp, Instagram, and location fields for guests. Business email is emitted only after an Owner supplies a valid value.

## Branding assets and usage

Original `public/pookal-logo.png`, `public/branding/pookal-original.jpeg`, and `public/loaderp.mp4` remain unchanged. The existing generated assets are `public/pookal-logo-transparent.png`, `public/pookal-logo.webp`, `public/pookal-logo-compact.webp`, `public/pookal-mark.webp`, `public/favicon-32.png`, and `public/apple-touch-icon.png`.

`Logo` in `app/ui/Store.tsx` uses the compact official wordmark in customer headers, footer, loading fallback, and admin shell; the compact mark is used in the collapsed admin sidebar. `app/layout.tsx` declares the favicon and Apple touch icon. Logo image dimensions are constrained to preserve aspect ratio and warm-ivory backing keeps the mark legible on dark green.

The existing `loaderp.mp4` is used only during initial storefront data loading, muted and inline, once per browser session. It is capped at four seconds and ends sooner when playback finishes. Admin, cart, checkout, payment, and order routes skip the video. Reduced-motion preference, blocked autoplay, and media load errors use the static official mark. The source MP4 was not edited.

## Customer pages and links

- Contact Us (`app/contact/page.tsx`, `app/ui/Info.tsx`): responsive call/contact and address cards, exact Maps destination, copy-address action, business hours, and a direct WhatsApp link beside the primary phone.
- About Us: concise, verified wholesale business, Koyambedu location, daily price/availability, whole-kilogram ordering, bilingual names where supplied, supported delivery, and contact details. It includes Shop Flowers, Contact Us, and Maps actions without unsupported history, guarantees, testimonials, or claims.
- Footer (`app/ui/Store.tsx`): official logo, concise business description, valid quick links and policy routes, address, all phone links, direct WhatsApp link, hours, directions, and dynamic year. No social links or unconfirmed email are shown.
- All phone links use `tel:+91…`; WhatsApp has no query string, preset text, product/customer/order data, API, or automation.
- Essential title/description and favicon metadata are in `app/layout.tsx`. Existing local demo indicators remain visible.

## Legal and business details still pending

Business email and working days are intentionally blank. The current FAQ and policy pages remain the existing short informational copy, not a complete legal review. Their footer routes work, but the business should supply/approve full privacy, terms, shipping, and refund policy content before production reliance. This phase did not invent policy terms.

## Validation and artifacts

- `npm run typecheck`: passed.
- `npm test`: **62 passed, 0 failed**.
- Focused `npm run test:e2e -- --grep "Phase 5B.1"`: **6 passed, 0 failed**. This covers contact/about/footer destinations, Owner settings save and storefront synchronization, loading behavior including checkout/payment exclusions and reduced motion, and responsive overflow at 320, 360, 390, 412, 768, 1024, 1366, and 1920 pixels. The 390px contact layout also checks that the first contact card does not overlap fixed mobile navigation.
- `git diff --check`: passed.

Ten screenshots were generated and visually reviewed:

Screenshots are generated under:

- `artifacts/screenshots/phase-5b1/desktop/`
- `artifacts/screenshots/phase-5b1/mobile/`

Desktop files: `homepage.png`, `loading-animation.png`, `customer-header.png`, `contact-us.png`, `about-us.png`, `footer.png`, and `admin-business-settings.png`. Mobile files: `homepage-mobile.png`, `contact-us-mobile.png`, and `footer-mobile.png`.

The browser suite uses disposable local D1/R2 fixtures at loopback. Production D1/R2, scheduled triggers, deployment, and payment integration were not accessed or changed. No migration is required.

## Phase 5B.2 — Targeted storefront and settings corrections

### Homepage diagnosis

The original desktop capture had two blank grids. The mobile capture had a blank Popular flowers grid. At 1366 × 768 Chromium found eight cards in each grid, both inside wrappers with opacity zero. At 390 × 844 the first grid had started fading in while the second was still transparent. Scrolling to Popular flowers brought its opacity to one. Full-page capture alone did not trigger IntersectionObserver for offscreen content.

`Flowers` now renders the grid directly. Photos still load lazily through ProductImage and use the existing placeholder on failure. ProductSection already returns null for empty lists. Fresh and popular selection, visibility, stock and cart rules are unchanged. The new browser checks assert rendered cards before capture, exercise ADD after scrolling and simulate missing images and an empty public catalogue.

### Loading, navigation and contact pages

The original MP4 plays centered against cream with feathered edges and a responsive width. Skeletons are hidden during playback. Catalogue readiness ends loading immediately. The four-second cap applies to the animation, and slower requests can still show the static fallback. Session gating, reduced motion and route exclusions remain in place.

Fixed navigation appeared midway down long screenshots because capture stitched the scrollable document around the viewport. At 390px the original empty-cart footer cleared navigation by 38px. The footer now also reserves space for a floating cart and safe area. Contact information comes first on phones with two compact link columns below. The mobile contact page prioritizes phone numbers over the hero photograph. About and Contact use darker labels and shorter copy.

The admin toolbar previously allowed for bottom tabs only up to 670px although tabs appear through 960px. The breakpoints now match. The form scrolls obscured focused fields into view and uses visual viewport resize events for keyboard clearance. Physical Android and iOS keyboard behavior still needs device checks.

### Verification and assets

The follow-up run passed all three cases, including the existing Phase 5B.1 responsive navigation test and two repeated capture tests. This gives six distinct browser cases with zero failures or skips. Sharp review confirmed the updated loader frames and footer clearance with a cart open. `git diff --check` passed with Windows line-ending warnings only.

The checked-out market module used an alias that standalone Node tests could not resolve. A relative TypeScript import and the no-emit compiler option allow both Node and TypeScript to load the shared business schema. Typecheck passed and all 62 Node tests passed. All five tests in `tests/e2e/phase-5b2.spec.ts` passed on isolated local Chromium fixtures. Coverage includes 360, 390, 768, 1366 and 1920px widths.

The 13 PNGs in `artifacts/screenshots/phase-5b2/` cover desktop (5) and mobile (8). Full-page captures place the mobile bar in document flow for readability. The viewport captures retain the real fixed controls and sticky toolbar.

The source catalogue still needs approved photos for the 69 client entries and category artwork for Fragrant Flowers, Samanthi, Roses, Lotus, Leaves, Decorative Flowers and Decoration Items. Check for existing administrator uploads before supplying missing assets. Fixture placeholders cannot establish live coverage. No images were assigned and no drafts were published. Business email, working days, approved policies, commercial values and payment integration remain launch dependencies. Production configuration and migration state remain unverified.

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

The browser suite uses disposable local D1/R2 fixtures at loopback and does not target the regular local database or production. Production D1/R2, scheduled triggers, deployment, and payment integration were not accessed or changed. No migration is required. Preserve the phase boundary; Phase 5B.2 is not included.

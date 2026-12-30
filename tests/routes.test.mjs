import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { productPath, seed, slug } from "../lib/market.ts";
import { adminHref } from "../lib/admin-routes.ts";
test("each purchase step, supporting page and staff feature has a route", () => {
  const routes =
    "shop shop/[slug] categories categories/[slug] cart checkout payment order-success order-failed orders orders/[id] track-order about contact faq privacy-policy terms shipping-policy refund-policy".split(
      " ",
    );
  const staff =
    "login dashboard products products/new products/[id]/edit categories inventory inventory/history inventory-history orders orders/[id] customers payments delivery cart-settings coupons staff reports settings activity-logs".split(
      " ",
    );
  for (const route of [...routes, ...staff.map((u) => "admin/" + u)]) {
    const file = "app/" + route + "/page.tsx";
    assert.ok(existsSync(file), route);
    assert.match(readFileSync(file, "utf8"), /export default/);
  }
});
test("admin navigation targets registered pages and /admin redirects to the dashboard", () => {
  const pages = [
    "dashboard", "products", "products/new", "categories", "inventory",
    "inventory-history", "orders", "customers", "payments", "delivery",
    "cart-settings", "coupons", "staff", "reports", "settings", "activity-logs",
  ];
  for (const page of pages) {
    const path = adminHref(page).slice(1);
    assert.ok(existsSync(`app/${path}/page.tsx`), `${page} -> ${path}`);
  }
  assert.equal(adminHref("inventory-history"), "/admin/inventory/history");
  assert.ok(existsSync("app/admin/inventory-history/page.tsx"));
  assert.ok(existsSync("app/admin/products/[id]/edit/page.tsx"));
  assert.ok(existsSync("app/admin/orders/[id]/page.tsx"));
  assert.match(readFileSync("app/admin/page.tsx", "utf8"), /redirect\("\/admin\/dashboard"\)/);
  const admin = readFileSync("app/ui/Admin.tsx", "utf8");
  assert.match(admin, /href=\{adminHref\(k\)\}/);
  assert.match(admin, /"inventory-history": "Inventory history"/);
});
test("customer navigation and support destinations have App Router pages", () => {
  const destinations = [
    "", "shop", "categories", "cart", "checkout", "orders", "payment",
    "order-success", "order-failed", "track-order", "about", "contact", "faq",
    "privacy-policy", "terms", "shipping-policy", "refund-policy",
  ];
  for (const route of destinations) {
    const file = route ? `app/${route}/page.tsx` : "app/page.tsx";
    assert.ok(existsSync(file), route || "/");
  }
  assert.ok(existsSync("app/shop/[slug]/page.tsx"));
  assert.ok(existsSync("app/categories/[slug]/page.tsx"));
  assert.ok(existsSync("app/orders/[id]/page.tsx"));
  const store = readFileSync("app/ui/Store.tsx", "utf8");
  for (const path of ["/", "/shop", "/categories", "/about", "/contact", "/cart", "/orders"])
    assert.ok(store.includes(`"${path}"`), `customer navigation references ${path}`);
  assert.ok(store.includes('href={`/categories/${item.slug}`}'));
});
test("storefront keeps local search, mobile shopping navigation, and catalogue-backed home sections", () => {
  const store = readFileSync("app/ui/Store.tsx", "utf8");
  const home = readFileSync("app/page.tsx", "utf8");
  const css = readFileSync("app/globals.css", "utf8");
  assert.match(store, /className="mobile-header-top"/);
  assert.match(store, /className="mobile-bottom-nav"/);
  assert.match(store, /className="floating-cart"/);
  assert.match(store, /recent-searches/);
  assert.match(store, /productMatches/);
  const flowers = readFileSync("app/ui/Flowers.tsx", "utf8");
  const productTools = readFileSync("lib/product.ts", "utf8");
  assert.match(flowers, /lang="ta"/);
  assert.match(flowers, /quick-add/);
  assert.match(flowers, /availablePurchaseMaximum/);
  assert.match(productTools, /normalize\("NFC"\)/);
  assert.match(store, /LOCAL_DEMO_CHECKOUT|search-result/);
  assert.doesNotMatch(store, /video-loader|setTimeout\(\(\) => setReady/);
  assert.match(home, /d\.popularity/);
  assert.match(home, /d\.products/);
  assert.match(home, /fetchPriority="high"/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});
test("flower routes are distinct and descriptions do not affect URLs", () => {
  assert.equal(
    new Set(seed.products.map(productPath)).size,
    seed.products.length,
  );
  assert.equal(
    productPath({ ...seed.products[0], description: "New" }),
    "/shop/orange-marigold-f0",
  );
  assert.equal(slug("Country Rose"), "country-rose");
});

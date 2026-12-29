import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { productPath, seed, slug } from "../lib/market.ts";
test("each purchase step, supporting page and staff feature has a route", () => {
  const routes =
    "shop shop/[slug] categories categories/[slug] cart checkout payment order-success order-failed orders orders/[id] track-order about contact faq privacy-policy terms shipping-policy refund-policy".split(
      " ",
    );
  const staff =
    "login dashboard products products/new products/[id]/edit categories inventory orders orders/[id] customers payments delivery cart-settings coupons staff reports settings activity-logs".split(
      " ",
    );
  for (const route of [...routes, ...staff.map((u) => "admin/" + u)]) {
    const file = "app/" + route + "/page.tsx";
    assert.ok(existsSync(file), route);
    assert.match(readFileSync(file, "utf8"), /export default/);
  }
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

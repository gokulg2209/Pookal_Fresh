import { test } from "node:test";
import assert from "node:assert/strict";
import {
  delivery,
  seed,
  quote,
  settings,
  checkout,
  flower,
} from "../lib/market.ts";
test("two kilos plus delivery", () => {
  const bill = quote(seed, { f0: 2 });
  assert.equal(bill.total, 300);
  assert.equal(bill.lines[0].price, 120);
});
test("multiple lines incur only one delivery fee", () =>
  assert.equal(quote(seed, { f0: 5, f1: 1 }).total, 1300));
test("PIN codes use inclusive radius and unknown areas fail closed", () => {
  const config = { ...seed.settings, radius: 24 };
  assert.equal(delivery(config, "600042").km, 24);
  assert.equal(delivery(config, "600048"), null);
  assert.equal(delivery(config, "000000"), null);
});
test("respect listing, stock, limit, integer weights and active prices", () => {
  for (const cart of [{}, { f0: 0 }, { f0: 1.25 }, { f0: 11 }, { unknown: 1 }])
    assert.throws(() => quote(seed, cart));
  for (const changes of [{ stock: 0 }, { min: 2 }, { visible: false }])
    assert.throws(() =>
      quote(
        { ...seed, products: [{ ...seed.products[0], ...changes }] },
        { f0: 1 },
      ),
    );
  assert.equal(
    quote(
      { ...seed, products: [{ ...seed.products[0], price: 185 }] },
      { f0: 2 },
    ).total,
    430,
  );
});
test("reject invalid settings and bad checkout data", () => {
  assert(
    !settings.safeParse({
      ...seed.settings,
      zones: [...seed.settings.zones, seed.settings.zones[0]],
    }).success,
  );
  assert(!flower.safeParse({ ...seed.products[0], min: 20 }).success);
  assert(!checkout.safeParse({ id: "invalid", cart: {}, pin: "abc" }).success);
});
test("honour pause, bag weight and subtotal limits", () => {
  for (const changes of [
    { open: false },
    { limit: 1 },
    { min: 300 },
    { max: 200 },
  ])
    assert.throws(() =>
      quote({ ...seed, settings: { ...seed.settings, ...changes } }, { f0: 2 }),
    );
});
test("price, distance, threshold and coupon follow the correct order", () => {
  const shop = {
    ...seed,
    settings: {
      ...seed.settings,
      rate: 2,
      coupon: "PK",
      percent: 10,
      free: 500,
    },
  };
  assert.equal(quote(shop, { f0: 2 }, "600042", "PK").total, 324);
  assert.equal(quote(shop, { f0: 5 }, "600042", "PK").fee, 0);
  assert.throws(() => quote(shop, { f0: 2 }, "600042", "WRONG"));
});

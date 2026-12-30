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
import { adjustedStock, lowStock } from "../lib/inventory.ts";
import { normalizeSearchText, productMatches, productAvailability, availablePurchaseMaximum } from "../lib/product.ts";
test("stock maximum follows replenishment, reductions and zero without changing manual prices", () => {
  const p = flower.parse({ ...seed.products[0], stock: 25, min: undefined, max: null });
  const shop = { ...seed, products: [p] };
  assert.equal(p.min, 1);
  for (const kg of [1, 25]) assert.equal(quote(shop, { f0: kg }).lines[0].kg, kg);
  for (const kg of [0, 1.5, 26]) assert.throws(() => quote(shop, { f0: kg }));
  for (const stock of [25, 10, 0, 30]) {
    p.stock = stock;
    assert.equal(availablePurchaseMaximum(p, 0, 50), stock);
    assert.throws(() => quote(shop, { f0: stock + 1 }));
    if (stock) assert.equal(quote(shop, { f0: stock }).lines[0].price, seed.products[0].price);
  }
  assert.equal(availablePurchaseMaximum(p, 48, 50), 2);
  assert.equal(flower.safeParse({ ...p, price: undefined }).success, false);
  assert.equal(flower.safeParse({ ...p, stock: 1.5 }).success, false);
});

test("new monetary minimum is disabled and saved legacy minimums remain effective", () => {
  assert.equal(seed.settings.minEnabled, false);
  const shop = { ...seed, settings: { ...seed.settings, min: 500 } };
  assert.equal(quote(shop, { f0: 1 }).lines[0].kg, 1);
  delete shop.settings.minEnabled;
  assert.throws(() => quote(shop, { f0: 1 }), /Minimum order value/);
});

test("delivery requires an exact approved PIN and configured rate even for free delivery", () => {
  for (const settings of [
    { ...seed.settings, zones: [] },
    { ...seed.settings, mode: "fixed", fee: null },
    { ...seed.settings, mode: "distance", ranges: [], free: 1 },
  ]) {
    assert.equal(delivery(settings, "600001"), null);
    assert.throws(() => quote({ ...seed, settings }, { f0: 1 }, "600001"), /unavailable/);
  }
  assert.equal(delivery(seed.settings, "600999"), null);
});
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
    { min: 300, minEnabled: true },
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
test("stock adjustments use whole kilos and reject negative inventory", () => {
  assert.equal(adjustedStock(8, 4, "add"), 12);
  assert.equal(adjustedStock(8, 4, "reduce"), 4);
  assert.equal(adjustedStock(8, 0, "set"), 0);
  assert.throws(() => adjustedStock(2, 3, "reduce"), /below zero/);
  assert.throws(() => adjustedStock(8, 1.5, "add"), /whole kilogram/);
  assert.throws(() => adjustedStock(8, 0, "add"), /at least 1 kg/);
});
test("low stock and out of stock use the configured threshold", () => {
  assert.equal(lowStock(0, 1, 5), true);
  assert.equal(lowStock(2, 1, 5), true);
  assert.equal(lowStock(8, 1, 5), false);
});
test("archived products and changed stock cannot be quoted from a saved cart", () => {
  assert.throws(() =>
    quote({ ...seed, products: [{ ...seed.products[0], archived: true }] }, { f0: 1 }),
  );
  assert.throws(() =>
    quote({ ...seed, products: [{ ...seed.products[0], stock: 1 }] }, { f0: 2 }),
    /only 1 kg available/,
  );
});

test("Tamil flower names are optional, validated, searchable and normalized", () => {
  const old = { ...seed.products[1] };
  delete old.tamilName;
  assert.equal(flower.safeParse(old).success, true);
  const bilingual = { ...seed.products[1], tamilName: "மல்லிகை" };
  assert.equal(flower.safeParse(bilingual).success, true);
  assert.equal(productMatches(bilingual, "Jasm"), true);
  assert.equal(productMatches(bilingual, "மல்லிகை"), true);
  assert.equal(productMatches(seed.products[2], "rose"), true);
  assert.equal(normalizeSearchText("மல்லிகை"), normalizeSearchText("மல்லிகை".normalize("NFD")));
  assert.equal(productMatches(bilingual, "மல்லி"), true);
});

test("available purchase limits respect whole kilogram minimums, stock and cart weight", () => {
  const p = { ...seed.products[0], min: 2, max: 6, stock: 4 };
  assert.equal(availablePurchaseMaximum(p, 1, 5), 4);
  assert.equal(availablePurchaseMaximum(p, 4, 5), 1);
  assert.equal(productAvailability({ ...p, stock: 1 }), "unavailable");
  assert.equal(productAvailability({ ...p, stock: 4, low: 5 }), "low");
  assert.equal(productAvailability({ ...p, stock: 10, low: 5 }), "available");
  assert.throws(() => quote({ ...seed, products: [p] }, { f0: 1 }), /minimum order/);
  assert.throws(() => quote({ ...seed, products: [p] }, { f0: 5 }), /only 4 kg available/);
});

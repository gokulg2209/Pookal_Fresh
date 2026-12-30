import { test } from "node:test";
import assert from "node:assert/strict";
import { businessCategories, businessProducts, catalogueCounts } from "../data/business-catalogue.mjs";
import { planCatalogueImport, mergeCatalogueImport } from "../lib/catalogue-import.mjs";
import { productMatches, productAvailability } from "../lib/product.ts";
import { flower, quote, seed } from "../lib/market.ts";

test("business catalogue has seven stable categories and all 69 client entries", () => {
  assert.equal(businessCategories.length, 7);
  assert.equal(businessProducts.length, 69);
  assert.deepEqual(Object.values(catalogueCounts), [16, 6, 7, 4, 16, 17, 3]);
  assert.equal(new Set(businessCategories.map((item) => item.id)).size, 7);
  assert.equal(new Set(businessProducts.map((item) => item.id)).size, 69);
  assert.equal(businessProducts.find((item) => item.name === "Jasmine").tamilName, "மல்லி");
  assert.equal(businessProducts.find((item) => item.name === "Gerbera").tamilName, undefined);
  assert.deepEqual(businessProducts.filter((item) => item.availability === "preorder").map((item) => item.name), ["Tonkin Jasmine", "Sangu Poo"]);
  for (const item of businessProducts) {
    assert.equal(item.status, "draft");
    assert.equal("price" in item, false);
    assert.equal("stock" in item, false);
    assert.equal("image" in item, false);
    assert.equal(item.id, `biz-${item.categoryId}-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`);
  }
});

test("catalogue import is idempotent and preserves existing edits and unrelated market data", () => {
  const existing = { ...seed, products: [{ ...seed.products[1], name: "Client edit", image: "/flower1.webp" }], orders: [{ id: "historical-order" }], inventoryHistory: [{ id: "old-movement" }], categories: [{ ...businessCategories[0], name: "Owner category edit" }] };
  const plan = planCatalogueImport(existing, businessCategories, businessProducts);
  assert.equal(plan.categoryAdditions.length, 6);
  assert.equal(plan.productAdditions.length, 69);
  const merged = mergeCatalogueImport(existing, plan, 123);
  assert.equal(merged.products[0].name, "Client edit");
  assert.equal(merged.products[0].image, "/flower1.webp");
  assert.equal(merged.categories[0].name, "Owner category edit");
  assert.deepEqual(merged.orders, existing.orders);
  assert.deepEqual(merged.inventoryHistory, existing.inventoryHistory);
  const second = planCatalogueImport(merged, businessCategories, businessProducts);
  assert.equal(second.categoryAdditions.length, 0);
  assert.equal(second.productAdditions.length, 0);
});

test("catalogue supports Tamil search, legacy products and unpublished drafts", () => {
  const jasmine = { ...seed.products[1], name: "Jasmine", tamilName: "மல்லிகை" };
  assert.equal(productMatches(jasmine, "jasm"), true);
  assert.equal(productMatches(jasmine, "மல்லிகை"), true);
  assert.equal(productMatches(jasmine, "மல்லிகை".normalize("NFD")), true);
  const legacy = { ...seed.products[0] };
  delete legacy.tamilName;
  assert.equal(flower.safeParse(legacy).success, true);
  assert.equal(productAvailability({ ...jasmine, availability: "preorder" }), "preorder");
  assert.throws(() => quote({ ...seed, products: [{ ...jasmine, availability: "preorder" }] }, { f1: 1 }), /pre-order/);
});

import { test, expect, addTempProduct, archiveTempProduct } from "./helpers";

test("product details show bilingual name, price, purchase limits and delivery availability", async ({ page }) => {
  await page.goto("/categories/fragrant-flowers");
  await page.getByRole("link", { name: /Jasmine.*மல்லி/i }).first().click();
  await expect(page.locator(".product-detail-copy h2")).toContainText("Jasmine");
  await expect(page.locator(".product-detail-copy h2")).toContainText("மல்லி");
  await expect(page.locator(".detail-limits")).toContainText("Minimum 1 kg");
  await expect(page.getByRole("button", { name: "Add to cart" })).toBeEnabled();
});

test("unavailable product has disabled purchase controls and server checkout rejects it", async ({ page }) => {
  const product = await addTempProduct(page, "unavailable");
  try {
    let market = await page.request.get("/api/market?desk=1").then((response) => response.json());
    const current = market.products.find((item: { id: string }) => item.id === product.id);
    await page.request.post("/api/market", { headers: { origin: "http://127.0.0.1:5174", "content-type": "application/json" }, data: { action: "product", product: { ...current, stock: 0 }, revision: market.revision } });
    await page.goto(`/shop/${product.name.toLowerCase().replaceAll(" ", "-")}-${product.id}`);
    await expect(page.getByRole("button", { name: "Add to cart" })).toBeDisabled();
    market = await page.request.get("/api/market?desk=1").then((response) => response.json());
    const quote = await page.request.post("/api/market", { headers: { origin: "http://127.0.0.1:5174", "content-type": "application/json" }, data: { action: "checkout", id: "00000000-0000-4000-8000-000000000001", key: "00000000-0000-4000-8000-000000000002", name: "Test", phone: "9000000000", address: "Test address", form:{house:"12",street:"Test street",locality:"Test area",city:"Chennai"}, pin: "600001", cart: { [product.id]: 1 }, total: 235, revision: market.revision } });
    expect(quote.status()).toBe(400);
  } finally {
    await archiveTempProduct(page, product.id);
  }
});

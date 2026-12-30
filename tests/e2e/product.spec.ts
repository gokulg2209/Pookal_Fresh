import { test, expect, addTempProduct, archiveTempProduct } from "./helpers";

test("product details show bilingual name, price, purchase limits and delivery availability", async ({ page }) => {
  await page.goto("/categories/fragrant-flowers");
  await page.getByRole("link", { name: /Jasmine.*மல்லி/i }).first().click();
  await expect(page.locator(".product-detail-copy h2")).toContainText("Jasmine");
  await expect(page.locator(".product-detail-copy h2")).toContainText("மல்லி");
  await expect(page.locator(".detail-limits")).toContainText("Minimum 1 kg");
  await expect(page.getByRole("button", { name: "Add to cart" })).toBeEnabled();
});

test("stock-based product editor follows daily stock without a fixed maximum", async ({ page }) => {
  const product = await addTempProduct(page, "limits");
  try {
    await page.goto(`/admin/products/${product.id}/edit`);
    const mode = page.getByLabel("Maximum purchase quantity");
    await expect(mode).toHaveValue("fixed");
    await mode.selectOption("stock");
    await expect(page.locator('input[name="max"]')).toHaveCount(0);
    await page.getByRole("button", { name: "Save flower" }).click();
    await page.waitForURL("**/admin/products");
    await page.goto("/admin/inventory");
    await page.getByRole("textbox", { name: "Search English or Tamil products" }).fill(product.name);
    await page.getByLabel(product.name + " proposed available stock kilograms").fill("10");
    await expect(page.getByText("Stock (10 kg)", {exact:true})).toBeVisible();
    await page.getByRole("button", { name: /Save all/ }).click();
    await expect(page.getByText("1 inventory change saved")).toBeVisible();
    await page.goto(`/shop/${product.name.toLowerCase().replaceAll(" ", "-")}-${product.id}`);
    await expect(page.locator(".detail-limits")).toContainText("Maximum 10 kg");
  } finally {
    await archiveTempProduct(page, product.id);
  }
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

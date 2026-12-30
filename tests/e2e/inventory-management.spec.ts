import { test, expect, addTempProduct, archiveTempProduct, readMarket, origin } from "./helpers";

test("product table and grid search, filters, sorting, temporary availability and draft completion", async ({ page }) => {
  const product = await addTempProduct(page, "manager");
  try {
    await page.goto("/admin/products");
    const search = page.getByPlaceholder("Search products");
    await search.fill(product.name);
    const row = page.getByRole("row").filter({ hasText: product.name });
    await expect(row).toContainText(product.tamilName!);
    await page.getByRole("button", { name: "Grid" }).click();
    await expect(page.locator(".product-card").filter({ hasText: product.name })).toBeVisible();
    await search.fill(product.tamilName!);
    await expect(page.locator(".product-card").filter({ hasText: product.name })).toBeVisible();
    await search.fill(product.name);
    await page.getByLabel("Product availability filter").selectOption("unavailable");
    await expect(page.locator(".product-card").filter({ hasText: product.name })).toHaveCount(0);
    await page.getByRole("button", { name: "Table" }).click();
    await page.getByLabel("Product availability filter").selectOption("all");
    const visibleRow = page.getByRole("row").filter({ hasText: product.name });
    await visibleRow.getByRole("button", { name: "Hide" }).click();
    await expect(visibleRow).toContainText("Temporarily unavailable");
    await page.getByLabel("Product availability filter").selectOption("unavailable");
    await expect(page.getByRole("row").filter({ hasText: product.name })).toBeVisible();
    await page.getByLabel("Product availability filter").selectOption("all");
    await page.getByRole("row").filter({ hasText: product.name }).getByRole("button", { name: "Show" }).click();
    const catalogue = await readMarket(page, true);
    expect(catalogue.products.find((item: { id: string }) => item.id === product.id)?.availability).not.toBe("unavailable");

    await page.goto("/admin/catalogue-drafts");
    await expect(page.getByText(/69 unique drafts/)).toBeVisible();
    await page.getByLabel("Completion").selectOption("price");
    await expect(page.getByText(/Missing:.*price/).first()).toBeVisible();
  } finally {
    await archiveTempProduct(page, product.id);
  }
});

test("bulk price and stock review plus mobile staged inventory conflict resolution", async ({ page }) => {
  const first = await addTempProduct(page, "bulk-one");
  const second = await addTempProduct(page, "bulk-two");
  try {
    await page.goto("/admin/products");
    await page.getByLabel(`Select ${first.name}`).check();
    await page.getByLabel(`Select ${second.name}`).check();
    await page.getByLabel("Bulk action").selectOption("increase-percent");
    await page.getByLabel("Bulk price or stock amount").fill("10");
    await page.getByRole("button", { name: "Review changes" }).click();
    await expect(page.locator(".product-review")).toContainText("₹175 → ₹193");
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: "Confirm and save" }).click();
    let market = await readMarket(page, true);
    expect(market.products.find((item: { id: string }) => item.id === first.id)?.price).toBe(193);
    expect(market.products.find((item: { id: string }) => item.id === second.id)?.price).toBe(193);

    await page.getByLabel(`Select ${first.name}`).check();
    await page.getByLabel(`Select ${second.name}`).check();
    await page.getByLabel("Bulk action").selectOption("add-stock");
    await page.getByLabel("Bulk price or stock amount").fill("5");
    await page.getByRole("button", { name: "Review changes" }).click();
    await expect(page.locator(".product-review")).toContainText("12 → 17 kg");
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: "Confirm and save" }).click();
    market = await readMarket(page, true);
    expect(market.products.find((item: { id: string }) => item.id === first.id)?.stock).toBe(17);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin/inventory");
    await page.getByPlaceholder("Flower or category").fill(first.name);
    await page.getByRole("button", { name: "Quick edit price and stock" }).click();
    const sheet = page.getByRole("dialog", { name: `Quick edit ${first.name}` });
    await expect(sheet).toBeVisible();
    await sheet.getByRole("spinbutton", { name: `${first.name} Stock (kg)` }).fill("22");
    await sheet.getByRole("spinbutton", { name: `${first.name} Price (₹ / kg)` }).fill("205");
    await sheet.getByRole("button", { name: "Done" }).click();
    page.once("dialog", dialog => dialog.dismiss());
    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(page).toHaveURL(/\/admin\/inventory/);
    const latest = await readMarket(page, true);
    const external = latest.products.find((item: { id: string }) => item.id === first.id);
    await page.request.post(`${origin}/api/market`, { headers: { origin, "content-type": "application/json" }, data: { action: "product", product: { ...external, stock: 15 }, revision: latest.revision } });
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.getByText("Catalogue changed while you were editing")).toBeVisible();
    await expect(page.getByText(/Previous: 17 · Latest: 15 · Proposed: 22/)).toBeVisible();
    await page.getByRole("button", { name: "Keep proposed" }).click();
    await page.getByRole("button", { name: /Review changes/ }).click();
    await page.getByRole("button", { name: "Confirm and save all" }).click();
    market = await readMarket(page, true);
    expect(market.products.find((item: { id: string }) => item.id === first.id)?.stock).toBe(22);
    expect(market.products.find((item: { id: string }) => item.id === first.id)?.price).toBe(205);
  } finally {
    await archiveTempProduct(page, first.id);
    await archiveTempProduct(page, second.id);
  }
});

test("scheduled prices can be created, edited and cancelled from the IST screen", async ({ page }) => {
  const product = await addTempProduct(page, "schedule-ui");
  try {
    await page.goto(`/admin/inventory?view=scheduled&product=${encodeURIComponent(product.id)}`);
    await expect(page.getByRole("heading", { name: "Scheduled prices" })).toBeVisible();
    await expect(page.getByText(/Asia\/Kolkata \(UTC\+05:30\)/)).toBeVisible();
    await page.getByPlaceholder("Find products").fill(product.name);
    await page.locator(".schedule-product-row input[type=checkbox]").check();
    await page.getByRole("spinbutton", { name: `${product.name} proposed price per kilogram` }).fill("230");
    await page.getByRole("textbox", { name: "Activation date" }).fill("2032-04-05");
    await page.getByLabel("Activation time (IST)").fill("09:15");
    await page.getByRole("button", { name: "Review 1 schedule(s)" }).click();
    await expect(page.getByRole("region", { name: "Review scheduled prices" })).toContainText("₹175 → ₹230");
    await page.getByRole("button", { name: "Confirm schedule" }).click();
    const pending = page.locator(".schedule-card").filter({ hasText: product.name });
    await expect(pending).toContainText("₹230");
    await pending.getByRole("button", { name: "Edit" }).click();
    await page.getByRole("dialog", { name: `Edit scheduled price for ${product.name}` }).getByRole("spinbutton", { name: "Proposed price ₹ / kg" }).fill("240");
    await page.getByRole("button", { name: "Save schedule" }).click();
    await expect(pending).toContainText("₹240");
    page.once("dialog", dialog => dialog.accept());
    await pending.getByRole("button", { name: "Cancel" }).click();
    await page.getByLabel("Status").selectOption("cancelled");
    await expect(page.locator(".schedule-card").filter({ hasText: product.name })).toContainText("cancelled");
  } finally {
    await archiveTempProduct(page, product.id);
  }
});

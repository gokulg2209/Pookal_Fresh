import { test, expect, addTempProduct, archiveTempProduct, readMarket, origin } from "./helpers";

test("admin stock and price edits synchronize to a separate customer context and record history", async ({ page, browser, browserPage }) => {
  const product = await addTempProduct(page, "inventory");
  let customerContext;
  try {
    customerContext = await browser!.newContext({ viewport: { width: 390, height: 844 } });
    await customerContext.route("**/*", (route) => {
      const url = new URL(route.request().url());
      return ["localhost", "127.0.0.1"].includes(url.hostname) ? route.continue() : route.abort();
    });
    const customer = await customerContext.newPage();
    await customer.goto(`/shop?q=${encodeURIComponent(product.name)}`, { waitUntil: "domcontentloaded" });
    await customer.getByRole("button", { name: "ADD" }).click();

    await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/Owner · Test|Owner · Live/)).toBeVisible();
    await page.goto("/admin/inventory", { waitUntil: "domcontentloaded" });
    await page.getByRole("textbox", { name: "Search English or Tamil products" }).fill(product.name);
    const stock = page.getByRole("spinbutton", { name: `${product.name} proposed available stock kilograms` });
    const price = page.getByRole("spinbutton", { name: `${product.name} proposed price per kilogram` });
    await expect(stock).toBeVisible();
    await stock.fill("18");
    await expect(page.getByText(/1 modified products.*1 unsaved changes/)).toBeVisible();
    await price.fill("215");
    await expect(page.getByText(/1 modified products.*1 unsaved changes/)).toBeVisible();
    await page.getByRole("button", { name: /Save all/ }).click();
    await expect(page.getByText("1 inventory change saved")).toBeVisible();

    await customer.goto(`/shop?q=${encodeURIComponent(product.name)}`, { waitUntil: "domcontentloaded" });
    await expect(customer.locator("article.card")).toContainText("215");
    await expect(customer.locator("article.card")).toContainText("18 kg available");
    await customer.goto("/cart", { waitUntil: "domcontentloaded" });
    await expect(customer.locator(".line").filter({ hasText: product.name })).toBeVisible();
    await expect(customer.getByRole("alert")).toContainText("changed from");
    await customer.getByRole("button", { name: "Accept revised prices" }).click();
    await expect(customer.getByRole("alert")).toHaveCount(0);

    const beforeOut = await readMarket(page, true);
    const savedProduct = beforeOut.products.find((item: { id: string }) => item.id === product.id);
    await page.request.post(`${origin}/api/market`, { headers: { origin, "content-type": "application/json" }, data: { action: "product", product: { ...savedProduct, stock: 0 }, revision: beforeOut.revision } });
    await customer.goto("/shop?q=" + encodeURIComponent(product.name), { waitUntil: "domcontentloaded" });
    await expect(customer.locator("article.card")).toContainText("Unavailable");

    const restoreStock = await readMarket(page, true);
    const zeroProduct = restoreStock.products.find((item: { id: string }) => item.id === product.id);
    await page.request.post(`${origin}/api/market`, { headers: { origin, "content-type": "application/json" }, data: { action: "product", product: { ...zeroProduct, stock: 12 }, revision: restoreStock.revision } });
    await page.goto("/admin/inventory/history", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Product filter").selectOption(product.id);
    await expect(page.locator("tbody").getByRole("cell", { name: product.name, exact: true }).first()).toBeVisible();
    await expect(page.locator("table").first().locator("tbody")).toContainText(/product created/i);

    await page.goto(`/admin/products/${product.id}/edit`, { waitUntil: "domcontentloaded" });
    page.once("dialog", (dialog) => dialog.accept());
    await Promise.all([
      page.waitForURL(/\/admin\/products$/),
      page.getByRole("button", { name: "Archive product" }).click(),
    ]);
    await customer.reload();
    await expect(customer.locator(".shop-main")).toBeVisible();
    await expect(customer.locator("article.card")).toHaveCount(0);
    await page.goto(`/admin/products/${product.id}/edit`, { waitUntil: "domcontentloaded" });
    await Promise.all([page.waitForURL(/\/admin\/products$/),page.getByRole("button", { name: "Restore product" }).click()]);
    await customer.reload();
    await expect(customer.locator("article.card")).toHaveCount(1);
  } finally {
    if (customerContext) await customerContext.close();
    await archiveTempProduct(page, product.id);
  }
  expect(browserPage.blocked).toEqual([]);
});

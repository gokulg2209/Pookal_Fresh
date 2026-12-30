import { test, expect } from "./helpers";
import { demonstrationContent } from "../../lib/demonstration.mjs";

// Overlay the exact provisioner output on the isolated storefront response only.
// The D1 mutation and checkout lock are exercised separately in the route tests.
for (const [name, width, height] of [["desktop", 1366, 900], ["mobile", 390, 844]] as const) {
  test(`demonstration catalogue ${name}`, async ({ page, browserPage }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const content = demonstrationContent();
    await page.route("**/api/market*", async route => {
      const response = await route.fetch();
      const data = await response.json();
      if (!data.settings) return route.fulfill({ response });
      await route.fulfill({ response, json: { ...data, ...content, catalogueDemo: true,
        settings: { ...data.settings, open: false, cod: false }, popularity: {} } });
    });
    const capture = async (file: string) => {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images, img => {
          img.loading = "eager";
          return img.decode().catch(() => {});
        }));
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `artifacts/screenshots/phase-6b91/${name}/${file}.png`, animations: "disabled" });
    };
    await page.goto("/");
    await expect(page.locator(".catalogue-demo")).toContainText("subject to confirmation");
    await expect(page.locator(".category-strip a")).toHaveCount(7);
    await capture("home");
    await page.goto("/shop");
    const cards = page.locator(".demo-flower");
    await expect(cards.first()).toBeVisible();
    const more = page.getByRole("button", { name: "Load more" });
    for (let i = 0; i < 4 && await more.isVisible(); i++) await more.click();
    await expect(cards).toHaveCount(69);
    await expect(cards.locator(".stock,.quick-add,.purchase-limits")).toHaveCount(0);
    await expect(cards.getByText("Enquiry only")).toHaveCount(2);
    expect(await cards.allTextContents()).toEqual(content.products.map(p => expect.stringContaining(p.name)));
    await expect(cards.locator('[lang="ta"]')).toHaveCount(content.products.filter(p => p.tamilName).length);
    await page.evaluate(() => window.scrollTo(0, 0));
    await capture("shop");
    expect(await cards.locator('img[src^="/catalogue/"]').count()).toBe(8);
    await page.goto("/categories/lotus");
    await expect(cards).toHaveCount(4);
    const filters = await page.locator(".shop-filterbar").boundingBox();
    const heading = await page.locator(".shop-title").boundingBox();
    expect(filters!.y + filters!.height).toBeLessThanOrEqual(heading!.y);
    await capture("lotus");
    await page.locator(".flower").filter({ hasText: "Pink Lotus" }).first().click();
    await expect(page.locator(".product-detail-copy")).toContainText("Indicative");
    await expect(page.locator(".product-detail-copy")).not.toContainText("kg");
    await expect(page.locator(".detail-purchase-row, .detail-actions")).toHaveCount(0);
    await capture("product");
    await page.goto("/checkout");
    await expect(page.getByText("Browse the catalogue", { exact: true })).toBeVisible();
    await expect(page.locator("main form")).toHaveCount(0);
    await page.goto("/admin/products/biz-lotus-pink-lotus/edit");
    await expect(page.locator(".desk-body [role=note]").first()).toContainText("Orders and COD are locked");
    await expect(page.locator('input[name="stock"]')).toHaveValue("0");
    for (const field of ["price", "stock", "min", "visible", "tamilName"])
      await expect(page.locator(`input[name="${field}"]`)).toBeEnabled();
    await capture("editor");
    expect(browserPage.errors).toEqual([]);
  });
}

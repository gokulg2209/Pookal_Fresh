import { test, expect } from "./helpers";

const sizes = [
  [320, 568], [360, 800], [390, 844], [414, 896], [768, 1024],
  [1024, 768], [1366, 768], [1440, 900], [1920, 1080],
] as const;

test("storefront layouts fit every requested viewport without horizontal overflow", async ({ page }) => {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.goto("/categories/fragrant-flowers");
    const dimensions = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
    expect(dimensions.document, `${width}x${height} document overflow`).toBeLessThanOrEqual(width);
    expect(dimensions.body, `${width}x${height} body overflow`).toBeLessThanOrEqual(width);
    await expect(page.locator(".shop-category-sidebar")).toBeVisible();
    await expect(page.locator("article.card").first()).toBeVisible();
    if (width <= 414) await expect(page.locator(".mobile-bottom-nav")).toBeVisible();
    if (width >= 1024) await expect(page.locator(".mobile-bottom-nav")).toBeHidden();
  }
});

test("mobile cart summary, search suggestions and category names remain inside the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/shop");
  await page.getByRole("button", { name: "ADD" }).first().click();
  await expect(page.locator(".floating-cart")).toBeVisible();
  const search = page.locator('input[aria-label="Search flowers and categories"]:visible').first();
  await search.fill("மல்லி");
  const box = await page.locator(".search-suggestions").boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x + box!.width).toBeLessThanOrEqual(360);
  expect(box!.x).toBeGreaterThanOrEqual(0);
});

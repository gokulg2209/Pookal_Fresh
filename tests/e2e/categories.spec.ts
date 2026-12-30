import { test, expect } from "./helpers";

const categories = ["fragrant-flowers", "samanthi", "roses", "lotus", "leaves", "decorative-flowers", "decoration-items"];

test("all seven business categories show category-filtered products and image fallbacks", async ({ page }) => {
  for (const category of categories) {
    await page.goto(`/categories/${category}`);
    await expect(page.locator(".shop-category-sidebar a.selected")).toHaveCount(1);
    await expect(page.locator(".shop-category-banner h1")).toBeVisible();
    await expect(page.locator("article.card").first()).toBeVisible();
    await expect.poll(() => page.locator(".shop-category-sidebar img").first().evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  }
  await page.goto("/categories/fragrant-flowers");
  await expect(page.locator("article.card")).toHaveCount(16);
});

test("availability filter synchronizes URL and browser history; pre-orders stay out of checkout", async ({ page }) => {
  await page.goto("/categories/fragrant-flowers");
  await page.getByRole("button", { name: "Pre-order" }).click();
  await expect(page).toHaveURL(/filter=preorder/);
  await expect(page.locator("article.card")).toHaveCount(1);
  await expect(page.locator("article.card").first()).toContainText("Tonkin Jasmine");
  await expect(page.locator("article.card").first()).toContainText(/contact details are not available|enquire about pre-order/i);
  await page.goBack();
  await expect(page).not.toHaveURL(/filter=preorder/);
  await expect(page.locator("article.card")).toHaveCount(16);
  await page.goForward();
  await expect(page).toHaveURL(/filter=preorder/);
});

test("sorting, category navigation, drafts and hidden categories behave correctly", async ({ page }) => {
  await page.goto("/categories/roses");
  await page.getByLabel("Sort").selectOption("price-desc");
  await expect(page).toHaveURL(/sort=price-desc/);
  await page.locator(".shop-category-sidebar").getByRole("link", { name: /^Lotus/ }).click();
  await expect(page).toHaveURL(/\/categories\/lotus/);
  await expect(page.locator("article.card")).toHaveCount(4);
  const publicData = await page.request.get("/api/market").then((response) => response.json());
  expect(publicData.catalogueDrafts).toBeUndefined();
  expect(publicData.products.some((product: { id: string }) => product.id.startsWith("biz-"))).toBe(false);
  expect(publicData.categories).toHaveLength(7);
});

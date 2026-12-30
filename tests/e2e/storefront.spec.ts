import { test, expect } from "./helpers";

test("homepage, logo, category links and local catalogue images render without browser errors", async ({ page, browserPage }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: /fresh flowers/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Shop by category" })).toBeVisible();
  await expect(page.locator(".category-strip a")).toHaveCount(7);
  await page.getByRole("link", { name: "Pookal" }).first().click();
  await expect(page).toHaveURL(/127\.0\.0\.1:5174\/$/);
  await page.getByRole("link", { name: /shop now/i }).click();
  await expect(page).toHaveURL(/\/shop$/);
  for (const img of await page.locator("img").all()) {
    await expect.poll(() => img.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
  }
  expect(browserPage.blocked).toEqual([]);
});

test("search supports English, Tamil and partial terms, suggestions and clearing", async ({ page }) => {
  await page.goto("/");
  const search = page.locator('input[aria-label="Search flowers and categories"]:visible').first();
  await search.fill("Jasm");
  await expect(page.getByText("Jasmine", { exact: false }).first()).toBeVisible();
  await search.fill("மல்லி");
  await expect(page.locator(".search-suggestions")).toContainText("Jasmine");
  await page.getByRole("button", { name: "Clear search" }).filter({ visible: true }).first().click();
  await expect(search).toHaveValue("");
});

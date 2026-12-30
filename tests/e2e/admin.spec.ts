import { test, expect } from "./helpers";

const routes = [
  ["/admin/dashboard", /Dashboard/],
  ["/admin/products", /Products/],
  ["/admin/products/new", /Add flower/],
  ["/admin/inventory", /Daily inventory/],
  ["/admin/inventory/history", /Inventory history/],
  ["/admin/inventory-history", /Inventory history/],
  ["/admin/categories", /Categories/],
  ["/admin/orders", /Orders/],
  ["/admin/customers", /Customers/],
  ["/admin/delivery", /Delivery/],
  ["/admin/settings", /Shop settings/],
] as const;

test("admin root redirects and every requested route renders real authorized content", async ({ page }) => {
  test.setTimeout(100_000);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/dashboard/);
  for (const [route, heading] of routes) {
    // Verify the redirect destination itself before navigating away on a cold start.
    if (route !== "/admin/dashboard") await page.goto(route);
    await expect(page.locator(".admin main h2").first()).toContainText(heading, {
      timeout: route === "/admin/dashboard" ? 40_000 : 10_000,
    });
    await expect(page.locator("main").getByText(/^(?:404|not found|application error)$/i)).toHaveCount(0);
    await expect(page.getByText("Owner · Test")).toBeVisible();
  }
});

import { test, expect } from "./helpers";
import { guest, scheduled } from "./guest";
test("scheduled guest checkout and tracking", async ({ page, browserPage }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await scheduled(page, async () => {
    await guest(page);
    await page.getByText("Edit delivery details").click();
    await expect(page.locator("input[name=name]")).toHaveValue("Demo Guest");
    await page.getByRole("button", { name: /Continue to payment/ }).click();
    await page.getByRole("button", { name: /Place test order/ }).click();
    await expect(
      page.getByRole("heading", { name: "Order confirmed" }),
    ).toBeVisible();
    await page.locator('main a[href^="/orders/"]').click();
    await expect(page).toHaveURL(/\/orders\/[a-f0-9-]+$/);
    await expect(page.getByText(/Morning/)).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
});

import { test, expect, readMarket, origin } from "./helpers";
import type { Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
const open = async (page: Page) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/admin/dashboard");
  await expect(page.locator(".desk-dashboard")).toBeVisible();
};
async function place(page: Page) {
  const d = await readMarket(page);
  const p = d.products.find(
    (p: any) => p.stock > 8 && p.availability === "regular",
  );
  expect(d.demo).toBe(true);
  const id = randomUUID();
  const res = await page.request.post(origin + "/api/market", {
    headers: { origin },
    data: {
      action: "checkout",
      id,
      key: randomUUID(),
      revision: d.revision,
      cart: { [p.id]: 1 },
      total: p.price + d.settings.fee,
      pin: "600001",
      name: "Test buyer",
      phone: "9000000000",
      address: "Test street",
      form: {
        house: "1",
        street: "Sample Street",
        locality: "Local",
        city: "Chennai",
      },
    },
  });
  expect(res.status()).toBe(200);
  return id;
}
test("dashboard filters, navigation, theme persistence and quick actions", async ({
  page,
  browserPage,
}) => {
  await open(page);
  await expect(page.locator(".desk-plot")).toHaveCount(2);
  await page.getByLabel("Date range").selectOption("Yesterday");
  await expect(page.locator(".desk-plot input").first()).toHaveAttribute(
    "max",
    "0",
  );
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await page.getByRole("button", { name: "Dark mode" }).click();
  await page.reload();
  await expect(page.locator(".desk")).toHaveAttribute("data-theme", "dark");
  await page.getByLabel("Expand sidebar").click();
  await page.getByLabel("Light mode").click();
  await page.getByLabel("Find in admin").click();
  await page.getByLabel("Search admin").fill("inventory");
  await expect(
    page.getByRole("dialog").getByText("Inventory history"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByText("Pause ordering").click();
  await expect(page.getByText("Pause ordering")).toBeVisible();
  await page.locator(".desk-actions").getByText("Update stock").click();
  await expect(page).toHaveURL(/admin\/inventory/);
});
test("dashboard adapts across widths and mobile drawer", async ({ page }) => {
  await open(page);
  for (const width of [320, 360, 375, 390, 412, 768, 1024, 1366, 1920]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      String(width),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator(".desk-tabs")).toBeVisible();
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("dialog").getByText("Delivery", { exact: true }).click();
  await expect(page).toHaveURL(/admin\/delivery/);
});
test("new orders after baseline, sound preference and deduplication", async ({
  page,
}) => {
  await open(page);
  await page.getByLabel("Notifications, 0 unread").click();
  await page.getByText("Enable sound").click();
  await expect(page.getByText("Disable sound")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("desk-sound"))).toBe(
    "true",
  );
  await page.keyboard.press("Escape");
  await place(page);
  const id = await place(page);
  await page.getByText("Refresh", { exact: true }).click();
  await expect(page.getByRole("status")).toContainText(id.slice(0, 8));
  await page.getByText("Refresh", { exact: true }).click();
  await page.getByLabel("Notifications, 2 unread").click();
  await page.getByText("Mark as read", { exact: true }).first().click();
  await page.getByText("Mark all as read").click();
  await expect(page.getByText("No unread notifications")).toBeVisible();
});
for (const role of ["Orders", "Inventory"])
  test("restricted navigation " + role, async ({ page }) => {
    // UI fixtures only. SQLite route tests exercise real D1 authorization.
    await page.route("**/api/market?desk=1&dashboard*", async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      await route.fulfill({
        response,
        json: {
          ...data,
          role,
          overview: undefined,
          orders: role === "Inventory" ? [] : data.orders,
        },
      });
    });
    await open(page);
    await expect(page.locator("#analytics,.desk-kpis")).toHaveCount(0);
    await expect(
      page.locator(role === "Orders" ? "#recent" : "#attention"),
    ).toBeVisible();
    await expect(
      page.locator(
        role === "Orders"
          ? "#attention"
          : "#recent,.desk-icon[aria-label^=Notifications]",
      ),
    ).toHaveCount(0);
  });
for (const view of ["desktop", "mobile"])
  test("@visual Phase 4D " + view, async ({ page, browserPage }) => {
    const mobile = view === "mobile",
      folder = "artifacts/screenshots/phase-4d/" + view;
    await mkdir(folder, { recursive: true });
    await page.setViewportSize(
      mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 },
    );
    await open(page);
    await expect(page.locator(".desk-plot")).toHaveCount(2);
    await page.evaluate(() => document.fonts.ready);
    async function shot(name: string, section?: string) {
      if (section)
        await page
          .locator(section)
          .evaluate((el) => el.scrollIntoView({ block: "start", behavior:"instant" }));
      await page.screenshot({
        path: folder + "/" + name + ".png",
        animations: "disabled",
      });
    }
    await shot("dashboard-light");
    await page.getByLabel("Dark mode").click();
    await shot("dashboard-dark");
    await page.getByLabel("Light mode").click();
    if (mobile) {
      await shot("bottom-navigation", "#analytics");
      await page.getByRole("button", { name: "More", exact: true }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await shot("more-menu");
      await page.keyboard.press("Escape");
    } else {
      await page.getByLabel("Collapse sidebar").click();
      await shot("collapsed-sidebar");
      await page.getByLabel("Expand sidebar").click();
    }
    await shot("analytics", "#analytics");
    await shot("recent-orders", "#recent");
    await shot("inventory-alerts", "#attention");
    await place(page);
    await page.getByText("Refresh", { exact: true }).click();
    await page.getByLabel("Notifications, 1 unread").click();
    await expect(page.getByText("Mark all as read")).toBeVisible();
    await shot("notification-panel");
  });

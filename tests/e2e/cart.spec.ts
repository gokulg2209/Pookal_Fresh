import { test, expect } from "./helpers";

test("cart quantities, whole kilograms, subtotal, removal and persistence", async ({ page }) => {
  await page.goto("/shop");
  await page.getByRole("button", { name: "ADD" }).first().click();
  await expect(page.getByRole("button", { name: /increase .* by 1 kg/i }).first()).toBeVisible();
  await page.getByRole("button", { name: /increase .* by 1 kg/i }).first().click();
  await page.getByRole("link", { name: /cart/i }).first().click();
  await expect(page.getByRole("heading", { name: "Your cart" })).toBeVisible();
  await expect(page.locator(".step").first()).toContainText("2 kg");
  await expect(page.getByText("Subtotal")).toBeVisible();
  await page.reload();
  await expect(page.locator(".step").first()).toContainText("2 kg");
  await page.getByRole("button", { name: /decrease .* by 1 kg/i }).click();
  await expect(page.locator(".step").first()).toContainText("1 kg");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText("Your cart is empty.")).toBeVisible();
});

test("delivery PIN validation and paused ordering state are visible without starting payment", async ({ page }) => {
  await page.goto("/cart");
  await expect(page.getByText("Your cart is empty.")).toBeVisible();
  await page.goto("/shop");
  await page.getByRole("button", { name: "ADD" }).first().click();
  await page.goto("/cart");
  const pin = page.getByRole("textbox", { name: "Delivery PIN code" }).last();
  await pin.fill("100000");
  await expect(page.getByText(/don.t deliver/i)).toBeVisible();
  await pin.fill("600001");
  await expect(page.getByText(/delivery available/i)).toBeVisible();
  const settings = await page.request.get("/api/market?desk=1").then((response) => response.json());
  try {
    await page.request.post("/api/market", { headers: { origin: "http://127.0.0.1:5174", "content-type": "application/json" }, data: { action: "settings", settings: { ...settings.settings, open: false }, revision: settings.revision } });
    await page.reload();
    await expect(page.getByText(/orders are paused/i)).toBeVisible();
  } finally {
    const current = await page.request.get("/api/market?desk=1").then((response) => response.json());
    await page.request.post("/api/market", { headers: { origin: "http://127.0.0.1:5174", "content-type": "application/json" }, data: { action: "settings", settings: { ...current.settings, open: true }, revision: current.revision } });
  }
});

import { test, expect, readMarket, saveMarket } from "./helpers";

test("cart settings submit explicit false values and stay unchecked after reload", async ({ page }) => {
  const original = (await readMarket(page, true)).settings;
  const save = (settings: unknown) => saveMarket(page, { action: "settings", settings });
  try {
    expect((await save({ ...original, open: true, cod: true })).status()).toBe(200);
    const before = await readMarket(page, true);
    await page.goto("/admin/cart-settings");
    const open = page.getByRole("checkbox", { name: "Accept orders" });
    const cod = page.getByRole("checkbox", { name: "Cash on delivery" });
    await expect(open).toBeChecked({ timeout: 30000 });
    await expect(cod).toBeChecked();
    await open.uncheck();
    await cod.uncheck();
    page.once("dialog", dialog => dialog.accept());
    const response = page.waitForResponse(r => r.url().endsWith("/api/market") && r.request().method() === "POST");
    const navigation = page.waitForEvent("framenavigated", frame => frame === page.mainFrame());
    await page.getByRole("button", { name: "Save changes" }).click();
    const saved = await response;
    expect(saved.request().postDataJSON()).toMatchObject({
      action: "settings", revision: before.revision, settings: { open: false, cod: false },
    });
    expect(saved.status()).toBe(200);
    await navigation;
    await page.reload();
    await expect(open).toBeVisible();
    await expect(cod).toBeVisible();
    await expect(open).not.toBeChecked();
    await expect(cod).not.toBeChecked();
    const after = await readMarket(page, true);
    expect(after.revision).toBe(before.revision + 1);
    expect(after.settings).toMatchObject({ open: false, cod: false });
    expect(before.catalogueDrafts.length).toBeGreaterThan(0);
    expect(after.catalogueDrafts).toEqual(before.catalogueDrafts);
    expect(await readMarket(page)).not.toHaveProperty("catalogueDrafts");
  } finally {
    expect((await save(original)).status()).toBe(200);
  }
});

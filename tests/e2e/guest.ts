import { expect, origin, readMarket } from "./helpers";
import type { Page } from "@playwright/test";

export async function scheduled(page: Page, run: () => Promise<void>) {
  const original = (await readMarket(page, true)).settings;
  async function save(settings: unknown) {
    const response = await page.request.post(origin + "/api/market", {
      headers: { origin },
      data: {
        action: "settings",
        settings,
        revision: (await readMarket(page, true)).revision,
      },
    });
    expect(response.status()).toBe(200);
  }
  const weekdays = [0, 1, 2, 3, 4, 5, 6];
  await save({
    ...original,
    min: 500,
    minEnabled: true,
    weightEnabled: true,
    minWeight: 3,
    mode: "distance",
    ranges: [
      { from: 0, to: 5, fee: 40, enabled: true },
      { from: 5, to: 40, fee: 100, enabled: true },
    ],
    schedule: {
      enabled: true,
      same: false,
      next: true,
      future: true,
      days: 4,
      preparation: 30,
      cutoff: "12:00",
      weekdays,
      blocked: [],
      slots: [
        {
          id: "10000000-0000-4000-8000-000000000001",
          title: "Morning",
          start: "09:00",
          end: "11:00",
          enabled: true,
          weekdays,
          capacity: 4,
        },
      ],
    },
  });
  try {
    await run();
  } finally {
    await save(original);
  }
}

export async function guest(
  page: Page,
  capture?: (name: string) => Promise<void>,
) {
  await page.goto(origin + "/shop");
  const add = page.getByRole("button", { name: "ADD", exact: true });
  await add.first().click();
  await add.first().click();
  await page.goto(origin + "/cart");
  await expect(page.locator(".purchase progress")).toHaveCount(2);
  await expect(page.getByText(/Add 1 kg more/)).toBeVisible();
  await page
    .locator(".line .step")
    .first()
    .getByRole("button", { name: /increase/i })
    .click();
  await expect(
    page.getByRole("button", { name: /Proceed to checkout/ }),
  ).toBeDisabled();
  for (let i = 0; i < 2; i++)
    await page
      .locator(".line .step")
      .last()
      .getByRole("button", { name: /increase/i })
      .click();
  await expect(
    page.getByRole("button", { name: /Proceed to checkout/ }),
  ).toBeEnabled();
  await expect(page.locator(".totals")).toContainText("Before delivery");
  await expect(page.locator(".totals")).toContainText("Enter PIN");
  await page.getByLabel("Delivery PIN code").last().fill("600001");
  await expect(page.locator(".totals")).toContainText("₹40");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await capture?.("cart");
  await page.getByRole("button", { name: /Proceed to checkout/ }).click();
  await expect(page.locator("[name=house]")).toBeVisible();
  await capture?.("checkout");
  for (const [name, value] of Object.entries({
    name: "Demo Guest",
    phone: "+91 90000 00000",
    house: "12",
    street: "Sample Road",
    locality: "Test area",
    city: "Chennai",
  }))
    await page.locator("input[name=" + name + "]").fill(value);
  await page.getByLabel("Delivery date").selectOption({ index: 2 });
  await page.getByLabel(/Morning/).check();
  await expect(page.getByLabel(/Save my details/)).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem("guest"))).toBeNull();
  await page.getByLabel(/Save my details/).check();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await capture?.("delivery-slot");
  await page.getByRole("button", { name: /Continue to payment/ }).click();
  await expect(page.getByText("Review and pay")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("guest"))).toContain(
    "Demo Guest",
  );
  await capture?.("order-review");
}

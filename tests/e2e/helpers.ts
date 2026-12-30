import { expect, test as base, type Page } from "@playwright/test";

const localHosts = new Set(["127.0.0.1", "localhost"]);
export type BrowserPage = { errors: string[]; blocked: string[] };

export const test = base.extend<{ browserPage: BrowserPage }>({
  browserPage: async ({ page }, use) => {
    const errors: string[] = [];
    const blocked: string[] = [];
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if ((url.protocol === "http:" || url.protocol === "https:") && !localHosts.has(url.hostname)) {
        blocked.push(url.href);
        await route.abort("blockedbyclient");
        return;
      }
      await route.continue();
    });
    page.on("pageerror", (error) => errors.push(`runtime: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(`console: ${message.text()}`);
    });
    page.on("response", (response) => {
      if (response.status() >= 500 || (response.status() >= 400 && !new URL(response.url()).pathname.startsWith("/api/")))
        errors.push(`http ${response.status()}: ${response.url()}`);
    });
    await use({ errors, blocked });
    expect(blocked, "browser attempted a non-loopback request").toEqual([]);
    expect(errors, "unexpected browser/runtime/HTTP errors").toEqual([]);
  },
});

export { expect };
export const origin = "http://127.0.0.1:5174";

export async function readMarket(page: Page, desk = false) {
  const response = await page.request.get(`${origin}/api/market${desk ? "?desk=1" : ""}`);
  expect(response.ok()).toBeTruthy();
  return response.json() as Promise<any>;
}

export async function saveMarket(page: Page, payload: Record<string, unknown>) {
  const data = await readMarket(page, true);
  const response = await page.request.post(`${origin}/api/market`, {
    headers: { origin, "content-type": "application/json" },
    data: { ...payload, revision: data.revision },
  });
  return response;
}

export async function addTempProduct(page: Page, suffix: string) {
  const data = await readMarket(page, true);
  const id = `e2e-temp-${suffix}-${Date.now().toString(36)}`.slice(0, 50);
  const product = {
    id,
    name: `E2E Temporary ${suffix}`,
    tamilName: "சோதனை மலர்",
    category: "Fragrant Flowers",
    categoryId: "fragrant-flowers",
    image: "/product-placeholder.svg",
    description: "Temporary isolated browser test fixture.",
    price: 175,
    stock: 12,
    min: 1,
    max: 5,
    low: 3,
    visible: true,
  };
  const response = await page.request.post(`${origin}/api/market`, {
    headers: { origin, "content-type": "application/json" },
    data: { action: "product", product, revision: data.revision },
  });
  expect(response.status()).toBe(200);
  return product;
}

export async function archiveTempProduct(page: Page, id: string) {
  const data = await readMarket(page, true);
  const response = await page.request.post(`${origin}/api/market`, {
    headers: { origin, "content-type": "application/json" },
    data: { action: "archive", id, archived: true, revision: data.revision },
  });
  expect(response.status()).toBe(200);
}

export async function settle(page: Page) {
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(200);
}

import { test, expect, addTempProduct, archiveTempProduct, readMarket, origin } from "./helpers";
import { inspectWebp } from "../../lib/image";

async function jpegFixture(page: import("@playwright/test").Page, color: string) {
  const bytes = await page.evaluate(async (fill) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1800;
    canvas.height = 1200;
    const context = canvas.getContext("2d")!;
    const gradient = context.createLinearGradient(0, 0, 1800, 1200);
    gradient.addColorStop(0, fill);
    gradient.addColorStop(1, "#174c3c");
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 120; i++) {
      context.beginPath();
      context.arc((i * 173) % 1800, (i * 311) % 1200, 30 + (i % 35), 0, Math.PI * 2);
      context.fillStyle = `hsla(${(i * 37) % 360},70%,65%,.42)`;
      context.fill();
    }
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((value) => resolve(value!), "image/jpeg", .94));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  }, color);
  return Buffer.from(bytes);
}

test("category image upload, replacement and removal persist through the public catalogue", async ({ page }) => {
  await page.goto("/admin/categories");
  const row = page.locator(".category-edit-row").filter({ hasText: "/fragrant-flowers" });
  const current = async () => (await readMarket(page)).categories.find((c: {id: string}) => c.id === "fragrant-flowers").image;
  const save = async () => {
    const response = page.waitForResponse(r => r.url().endsWith("/api/market") && r.request().method() === "POST");
    await row.getByRole("button", { name: "Save category" }).click();
    expect((await response).ok()).toBeTruthy();
    await expect(row.getByRole("button", { name: "Save category" })).toBeEnabled();
  };
  let previous = await current();
  for (const color of ["#fff", "#555"]) {
    await row.getByLabel("Category image", { exact: true }).setInputFiles({
      name: "test.jpg", mimeType: "image/jpeg", buffer: await jpegFixture(page, color),
    });
    await save();
    const image = await current();
    expect(image).toMatch(/^\/api\/image\?id=/);
    expect(image).not.toBe(previous);
    previous = image;
  }
  await row.getByLabel("Remove category image on save").check();
  await save();
  expect(await current()).toBeUndefined();
});

test("JPEG validation, WebP optimization, R2 retrieval, replacement, fallback and invalid upload", async ({ page }) => {
  const product = await addTempProduct(page, "image");
  try {
    await page.goto(`/admin/products/${product.id}/edit`);
    const input = page.getByLabel("Choose a flower image from gallery");
    await input.setInputFiles({ name: "flower-test.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a jpeg") });
    await expect(page.getByRole("alert")).toContainText("Choose a JPEG");

    const original = await jpegFixture(page, "#f5a623");
    await page.evaluate(() => {
      const send = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.send = function(body) {
        if (body instanceof Blob) localStorage.setItem("e2e-upload-info", JSON.stringify({ size: body.size, type: body.type }));
        return send.call(this, body);
      };
    });
    await input.setInputFiles({ name: "flower-source.jpg", mimeType: "image/jpeg", buffer: original });
    await expect(page.getByAltText("Preview of flower-source.jpg")).toBeVisible();
    const saveResponse = page.waitForResponse((response) => response.url().endsWith("/api/market") && response.request().method() === "POST");
    await page.getByRole("button", { name: "Save flower" }).click();
    const catalogueResponse = await saveResponse;
    if (!catalogueResponse.ok()) console.log(`IMAGE_SAVE_ERROR status=${catalogueResponse.status()} body=${await catalogueResponse.text()}`);
    expect(catalogueResponse.ok()).toBeTruthy();
    await page.waitForURL("**/admin/products");

    const saved = await readMarket(page, true);
    const firstUrl = saved.products.find((item: { id: string }) => item.id === product.id).image;
    const fetched = await page.request.get(origin + firstUrl);
    expect(fetched.status()).toBe(200);
    expect(fetched.headers()["content-type"]).toContain("image/webp");
    const webp = Buffer.from(await fetched.body());
    const uploadInfo = await page.evaluate(() => JSON.parse(localStorage.getItem("e2e-upload-info") || "{}"));
    expect(uploadInfo.type).toBe("image/webp");
    const dimensions = inspectWebp(new Uint8Array(webp));
    expect(dimensions).toEqual({ width: 1200, height: 800 });
    expect(webp.byteLength).toBeLessThan(1_500_000);
    expect(uploadInfo.size).toBe(webp.byteLength);
    console.log(`IMAGE_COMPRESSION original=${original.byteLength} webp=${webp.byteLength} dimensions=${dimensions?.width}x${dimensions?.height}`);

    await page.goto(`/shop/${product.name.toLowerCase().replaceAll(" ", "-")}-${product.id}`);
    await expect(page.locator("img[alt*='E2E Temporary image']")).toHaveJSProperty("naturalWidth", 1200);
    await page.goto(`/admin/products/${product.id}/edit`);
    const replacement = await jpegFixture(page, "#d13874");
    await input.setInputFiles({ name: "flower-replacement.jpg", mimeType: "image/jpeg", buffer: replacement });
    await expect(page.getByAltText("Preview of flower-replacement.jpg")).toBeVisible();
    const replacementResponse = page.waitForResponse((response) => response.url().endsWith("/api/market") && response.request().method() === "POST");
    await page.getByRole("button", { name: "Save flower" }).click();
    const saveResult = await replacementResponse;
    expect(saveResult.status()).toBe(200);
    await page.waitForURL("**/admin/products");
    const replaced = await readMarket(page, true);
    const secondUrl = replaced.products.find((item: { id: string }) => item.id === product.id).image;
    console.log(`IMAGE_REPLACEMENT_URL old=${firstUrl} new=${secondUrl}`);
    expect(secondUrl).not.toBe(firstUrl);
    expect((await page.request.get(origin + firstUrl)).status()).toBe(200);
    expect((await page.request.get(origin + secondUrl)).status()).toBe(200);

    await page.goto(`/admin/products/${product.id}/edit`);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Remove image" }).click();
    await page.getByRole("button", { name: "Save flower" }).click();
    await page.waitForURL("**/admin/products");
    const removed = await readMarket(page, true);
    expect(removed.products.find((item: { id: string }) => item.id === product.id).image).toBe("/product-placeholder.svg");
    const storefront = await page.request.get(origin + "/product-placeholder.svg");
    expect(storefront.status()).toBe(200);
  } finally {
    await archiveTempProduct(page, product.id);
  }
});

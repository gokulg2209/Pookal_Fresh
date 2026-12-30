import { mkdir } from "node:fs/promises";
import path from "node:path";
import { test, expect, origin, readMarket, saveMarket } from "./helpers";

const desktopDir = path.resolve("artifacts/screenshots/phase-5b1/desktop");
const mobileDir = path.resolve("artifacts/screenshots/phase-5b1/mobile");

async function capture(page: import("@playwright/test").Page, dir: string, name: string, fullPage = true) {
  await mkdir(dir, { recursive: true });
  await page.evaluate(async () => {
    await document.fonts?.ready;
    await Promise.all(Array.from(document.images, (image) => image.decode().catch(() => undefined)));
  });
  await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage, animations: "disabled" });
}

test("Phase 5B.1 contact destinations and policy navigation use confirmed information", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.locator(".contact-hours")).toContainText("Monday to Sunday", { timeout: 30000 });
  await expect(page.getByText("Working days: Monday to Sunday").first()).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole("heading", { name: "Get in touch with Pookal" })).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("8:00 AM – 8:00 PM IST", { exact: true }).first()).toBeVisible();
  const telLinks = await page.locator(".contact-phone-list a[href^='tel:']").evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).getAttribute("href")));
  expect(telLinks).toEqual([
    "tel:+919712564759",
    "tel:+919042885007",
    "tel:+918148330515",
    "tel:+919344896687",
  ]);
  const whatsapp = page.locator(".contact-phone-list a[aria-label='Open WhatsApp conversation with Pookal']");
  await expect(whatsapp).toHaveAttribute("href", "https://wa.me/919712564759");
  expect(await whatsapp.getAttribute("href")).not.toContain("?");
  await expect(page.locator(".contact-address-actions a.primary")).toHaveAttribute("href", "https://maps.app.goo.gl/5kGPu7Hay1L14JEP6");
  await expect(page.getByRole("button", { name: "Copy address" })).toBeVisible();
  await expect(page.locator(".store-footer a[href='/terms']")).toHaveCount(1);
  await expect(page.locator(".store-footer a[href='/privacy-policy']")).toHaveCount(1);
  await expect(page.locator(".store-footer a[href='/shipping-policy']")).toHaveCount(1);
  await expect(page.locator(".store-footer a[href='/refund-policy']")).toHaveCount(1);
  await expect(page.locator(".store-footer a[href*='instagram'], .store-footer a[href*='facebook'], .store-footer a[href*='twitter'], .store-footer a[href*='youtube']")).toHaveCount(0);
  await page.goto("/about");
  await expect(page.getByRole("heading", { name: "Fresh flowers from Koyambedu to your doorstep" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Shop flowers" })).toHaveAttribute("href", "/shop");
  await expect(page.getByRole("link", { name: "Contact us" }).first()).toHaveAttribute("href", "/contact");
});

test("Phase 5B.1 Owner can update and synchronize business information", async ({ page }) => {
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: "Business information" })).toBeVisible();
  await expect(page.getByLabel("Business display name")).toHaveValue("Pookal");
  await expect(page.getByLabel("Primary contact number")).toHaveValue("+91 97125 64759");
  await expect(page.getByLabel("Business email")).toHaveValue("");
  await expect(page.locator(".business-working-days input:checked")).toHaveCount(7);
  await expect(page.getByText("Display only · independent of ordering hours")).toBeVisible();
  await page.getByLabel("Primary contact number").fill("+91 90000 11111");
  await page.getByRole("button", { name: "Save business information" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Business information saved" })).toBeVisible();
  const updated = await readMarket(page, true);
  expect(updated.settings.businessInfo.primaryPhone).toBe("919000011111");
  expect(updated.settings.businessInfo.whatsappNumber).toBe("919712564759");
  await page.goto("/contact");
  await expect(page.locator('.contact-phone-list a[href="tel:+919000011111"]')).toBeVisible();
  const latest = await readMarket(page, true);
  const reset = await saveMarket(page, {
    action: "business-info",
    businessInfo: { ...latest.settings.businessInfo, primaryPhone: "919712564759" },
  });
  expect(reset.status()).toBe(200);
});

test("Phase 5B.1 loading video is one-session, reduced-motion aware, and skipped on admin and checkout", async ({ page, browser, browserPage }) => {
  await page.addInitScript(() => sessionStorage.removeItem("pookal-loader-played"));
  await page.route("**/api/market*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 4500));
    await route.continue();
  });
  await page.goto("/");
  const video = page.locator(".store-loader-visual video");
  await expect(video).toBeVisible();
  expect(await video.evaluate((element: HTMLVideoElement) => element.muted)).toBe(true);
  expect(await video.evaluate((element: HTMLVideoElement) => element.playsInline)).toBe(true);
  expect(await video.evaluate((element: HTMLVideoElement) => element.loop)).toBe(false);
  expect(await page.evaluate(() => sessionStorage.getItem("pookal-loader-played"))).toBe("true");
  await capture(page, desktopDir, "loading-animation", false);
  await expect(video).toHaveCount(0, { timeout: 5000 });
  await expect(page.getByRole("heading", { name: /flowers|Fresh flowers/i }).first()).toBeVisible({ timeout: 12000 });
  await page.goto("/cart");
  await expect(page.locator(".store-loader-visual video")).toHaveCount(0);
  const freshContext = await browser.newContext({ baseURL: origin });
  const freshPage = await freshContext.newPage();
  await freshPage.addInitScript(() => sessionStorage.removeItem("pookal-loader-played"));
  await freshPage.route("**/api/market*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  for (const path of ["/checkout", "/payment"]) {
    await freshPage.goto(path);
    await expect(freshPage.locator(".store-loader-visual video")).toHaveCount(0);
  }
  await freshContext.close();
  expect(browserPage.blocked).toEqual([]);
});

test("Phase 5B.1 reduced motion and admin use the static official mark", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/market*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  await page.goto("/contact");
  await expect(page.locator(".store-loader-static")).toBeVisible();
  await expect(page.locator(".store-loader-visual video")).toHaveCount(0);
  await page.goto("/admin/settings");
  await expect(page.locator(".store-loader-visual video")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Business information" })).toBeVisible();
});

test("Phase 5B.1 responsive contact, about, footer and business settings have no horizontal overflow", async ({ page }) => {
  const widths = [320, 360, 390, 412, 768, 1024, 1366, 1920];
  for (const route of ["/contact", "/about", "/admin/settings"]) {
    await page.goto(route);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), { message: `${route} overflows at ${width}px` }).toBe(true);
      if (route === "/contact" && width === 390) {
        const call = page.locator(".primary-phone a").first();
        await call.evaluate(el => el.scrollIntoView({block:"center", behavior:"instant"}));
        const overlapsNavigation = await page.evaluate(() => {
          const nav = document.querySelector(".mobile-bottom-nav")?.getBoundingClientRect();
          const firstCard = document.querySelector(".contact-phone-card")?.getBoundingClientRect();
          return !!nav && !!firstCard && firstCard.top < nav.bottom && firstCard.bottom > nav.top;
        });
        expect(overlapsNavigation, "contact cards must not sit underneath mobile navigation").toBe(false);
      }
    }
  }
});

test("Phase 5B.1 captures branded desktop and mobile screens", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/");
  await expect(page.locator(".brand-logo:visible").first()).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole("heading", { name: /flowers|Fresh flowers/i }).first()).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".brand-logo").first()).toHaveAttribute("src", "/pookal-logo-compact.webp");
  await capture(page, desktopDir, "homepage");
  await mkdir(desktopDir, { recursive: true });
  await page.locator(".store-header").screenshot({ path: path.join(desktopDir, "customer-header.png"), animations: "disabled" });
  await page.goto("/contact");
  await expect(page.getByRole("heading", { name: "Get in touch with Pookal" })).toBeVisible({ timeout: 30000 });
  await capture(page, desktopDir, "contact-us");
  await page.goto("/about");
  await expect(page.getByRole("heading", { name: "Fresh flowers from Koyambedu to your doorstep" })).toBeVisible({ timeout: 30000 });
  await capture(page, desktopDir, "about-us");
  await page.locator(".store-footer").screenshot({ path: path.join(desktopDir, "footer.png"), animations: "disabled" });
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: "Business information" })).toBeVisible({ timeout: 30000 });
  await capture(page, desktopDir, "admin-business-settings");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/contact");
  await expect(page.getByRole("heading", { name: "Get in touch with Pookal" })).toBeVisible({ timeout: 30000 });
  await capture(page, mobileDir, "contact-us-mobile");
  await page.locator(".store-footer").screenshot({ path: path.join(mobileDir, "footer-mobile.png"), animations: "disabled" });
  await page.goto("/");
  await expect(page.locator(".brand-logo:visible").first()).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".product-section article").first()).toBeVisible();
  await capture(page, mobileDir, "homepage-mobile");
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: "Business information" })).toBeVisible();
  expect(origin).toBe("http://127.0.0.1:5174");
});

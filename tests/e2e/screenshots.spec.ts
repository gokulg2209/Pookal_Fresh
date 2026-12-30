import {guest,scheduled} from "./guest";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { test, expect, origin, addTempProduct, archiveTempProduct, readMarket, saveMarket } from "./helpers";
import type { Page } from "@playwright/test";

async function capture(page: Page, view: "desktop" | "mobile", name: string, phase4e = false, viewport = false) {
  await expect(page.locator("main").first()).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.evaluate(async () => {
    await document.fonts?.ready;
    for (const image of document.images) image.loading = "eager";
  });
  await page.locator("img").evaluateAll(async (images) => {
    const loaded = images;
    await Promise.all(loaded.map((image) => (image as HTMLImageElement).decode().catch(() => undefined)));
  });
  const folder = phase4e ? path.resolve("artifacts", "screenshots", "phase-4e", view) : path.resolve("artifacts", "screenshots", view);
  await mkdir(folder, { recursive: true });
  await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  const mobileCheckout=view==="mobile" && await page.locator(".purchase").count()>0;
  if(mobileCheckout) await page.screenshot({path:path.join(folder,name+"-viewport.png"),animations:"disabled"});
  // A fixed action would cover the middle of the stitched full-page image.
  // Preserve its actual position in the separate viewport capture above.
  await page.screenshot({ path:path.join(folder,name+".png"),fullPage:true,animations:"disabled",
    style:mobileCheckout?".purchase .box>button.primary{position:static;box-shadow:none;width:100%}":undefined });
  if (viewport) await page.screenshot({path:path.join(folder,name+"-viewport.png"),animations:"disabled"});

}

for (const view of ["desktop", "mobile"] as const) {
  test(`@visual Phase 4E ${view} product and inventory management screenshots`, async ({ page }) => {
    const product=await addTempProduct(page,`visual-${view}`);
    await page.setViewportSize(view==="desktop"?{width:1366,height:900}:{width:390,height:844});
    try {
      const market=await readMarket(page,true);
      const fixture=market.products.find((item:{id:string})=>item.id===product.id);
      await saveMarket(page,{action:"product",product:{...fixture,price:215,stock:18}});
      await page.goto(`${origin}/admin/products`,{waitUntil:"domcontentloaded"});
      await page.getByPlaceholder("Search products").fill(product.name);
      await page.getByRole("button",{name:"Table"}).click();
      await capture(page,view,"products-table",true);
      await page.getByRole("button",{name:"Grid"}).click();
      await capture(page,view,"products-grid",true);

      if(view==="desktop") {
        await page.getByRole("button",{name:"Table"}).click();
        await page.getByRole("row").filter({hasText:product.name}).getByRole("button",{name:"Hide"}).click();
      } else {
        const latest=await readMarket(page,true);
        const current=latest.products.find((item:{id:string})=>item.id===product.id);
        await saveMarket(page,{action:"product",product:{...current,availability:"unavailable"}});
        await page.reload();
      }
      await capture(page,view,"temporary-availability",true);
      if(view==="desktop") await page.getByRole("row").filter({hasText:product.name}).getByRole("button",{name:"Show"}).click();
      else {
        const latest=await readMarket(page,true);
        const current=latest.products.find((item:{id:string})=>item.id===product.id);
        await saveMarket(page,{action:"product",product:{...current,availability:"regular"}});
      }

      await page.goto(`${origin}/admin/inventory`,{waitUntil:"domcontentloaded"});
      await page.getByPlaceholder("Flower or category").fill(product.name);
      await capture(page,view,"daily-inventory",true,view==="mobile");
      if(view==="desktop") {
        await page.getByRole("spinbutton",{name:`${product.name} proposed price per kilogram`}).fill("220");
        await page.getByRole("spinbutton",{name:`${product.name} proposed available stock kilograms`}).fill("19");
      } else {
        await page.getByRole("button",{name:"Quick edit price and stock"}).click();
        const sheet=page.getByRole("dialog",{name:`Quick edit ${product.name}`});
        await sheet.getByRole("spinbutton",{name:`${product.name} Price (₹ / kg)`}).fill("220");
        await sheet.getByRole("spinbutton",{name:`${product.name} Stock (kg)`}).fill("19");
      }
      await capture(page,view,"inline-price-stock-edit",true,view==="mobile");
      if(view==="mobile") await page.getByRole("button",{name:"Done"}).click();
      page.once("dialog",dialog=>dialog.accept());
      await page.getByRole("button",{name:"Discard all"}).click();

      await page.goto(`${origin}/admin/products`,{waitUntil:"domcontentloaded"});
      await page.getByLabel(`Select ${product.name}`).check();
      await page.getByLabel("Bulk action").selectOption("increase-fixed");
      await page.getByLabel("Bulk price or stock amount").fill("10");
      await capture(page,view,"bulk-price-adjustment",true);
      await page.getByRole("button",{name:"Review changes"}).click();
      await capture(page,view,"review-changes",true,view==="mobile");

      await page.goto(`${origin}/admin/products/${product.id}/edit`,{waitUntil:"domcontentloaded"});
      await capture(page,view,"product-editor",true);
      await page.getByLabel("Availability").selectOption("unavailable");
      await capture(page,view,"temporary-availability-editor",true);
      await page.getByLabel("Availability").selectOption("regular");

      await page.goto(`${origin}/admin/inventory/history?product=${encodeURIComponent(product.id)}`,{waitUntil:"domcontentloaded"});
      await capture(page,view,"price-history",true);
      await page.goto(`${origin}/admin/inventory/history`,{waitUntil:"domcontentloaded"});
      await capture(page,view,"inventory-history",true);

      await page.goto(`${origin}/admin/inventory?view=scheduled&product=${encodeURIComponent(product.id)}`,{waitUntil:"domcontentloaded"});
      await capture(page,view,"scheduled-prices",true);
      await page.getByPlaceholder("Find products").fill(product.name);
      await page.locator(".schedule-product-row input[type=checkbox]").check();
      await page.getByRole("spinbutton",{name:`${product.name} proposed price per kilogram`}).fill("230");
      await page.getByLabel("Activation date").fill("2032-04-05");
      await page.getByLabel("Activation time (IST)").fill("09:15");
      await page.getByRole("button",{name:"Review 1 schedule(s)"}).click();
      await capture(page,view,"schedule-creation",true,view==="mobile");

      await page.goto(`${origin}/admin/catalogue-drafts`,{waitUntil:"domcontentloaded"});
      await capture(page,view,"catalogue-drafts",true);
      await page.goto(`${origin}/admin/inventory`,{waitUntil:"domcontentloaded"});
      await page.getByRole("button",{name:"Dark mode"}).click();
      await capture(page,view,"dark-mode-inventory",true,view==="mobile");

      if(view==="mobile"){
        await page.getByPlaceholder("Flower or category").fill(product.name);
        await page.getByRole("button",{name:"Quick edit price and stock"}).click();
        await capture(page,view,"quick-edit",true,true);
      }
    } finally { await archiveTempProduct(page,product.id); }
  });
}

test("@visual Phase 4E admin layouts have no page overflow at requested widths",async({page})=>{
  await page.goto(`${origin}/admin/inventory`,{waitUntil:"domcontentloaded"});
  for(const width of [320,360,375,390,412,768,1024,1366,1920]){
    await page.setViewportSize({width,height:900});
    const pageWidth=await page.evaluate(()=>document.documentElement.scrollWidth);
    expect(pageWidth,`admin inventory overflow at ${width}px`).toBeLessThanOrEqual(width);
  }
});

async function createPage(view: "desktop" | "mobile") {
  const context = await testBrowser.newContext({ viewport: view === "desktop" ? { width: 1440, height: 900 } : { width: 390, height: 844 } });
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return ["localhost", "127.0.0.1"].includes(url.hostname) ? route.continue() : route.abort();
  });
  return { context, page: await context.newPage() };
}

let testBrowser: import("@playwright/test").Browser;
test.beforeAll(async ({ browser }) => { testBrowser = browser!; });

for (const view of ["desktop", "mobile"] as const) {
  test(`@visual ${view} homepage, shop and category screenshots`, async () => {
    const { context, page } = await createPage(view);
    try {
      for (const [name, route] of [["homepage", "/"], ["shop", "/shop"], ["category-fragrant-flowers", "/categories/fragrant-flowers"]]) {
        await page.goto(`${origin}${route}`, { waitUntil: "domcontentloaded" });
        await capture(page, view, name);
      }
    } finally { await context.close(); }
  });

  test(`@visual ${view} product details and search suggestion screenshots`, async () => {
    const { context, page } = await createPage(view);
    try {
      await page.goto(`${origin}/categories/fragrant-flowers`, { waitUntil: "domcontentloaded" });
      const productHref = await page.locator("article.card a.flower").first().getAttribute("href");
      await page.goto(`${origin}${productHref}`, { waitUntil: "domcontentloaded" });
      await capture(page, view, "product-details");
      await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
      const search = page.locator('input[aria-label="Search flowers and categories"]:visible').first();
      await search.fill("Jasm");
      await expect(page.locator(".search-suggestions")).toBeVisible();
      await capture(page, view, "search-suggestions");
    } finally { await context.close(); }
  });

  test(`@visual ${view} cart and checkout screenshots`, async () => {
    const { context, page } = await createPage(view);
    try {
      await page.goto(`${origin}/shop`, { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: "ADD" }).first().click();
      await page.goto(`${origin}/cart`, { waitUntil: "domcontentloaded" });
      await capture(page, view, "cart");
      await page.getByRole("button", { name: /proceed to checkout/i }).click();
      await expect(page).toHaveURL(/\/checkout/);
      await capture(page, view, "checkout");
      await page.evaluate(()=>{localStorage.removeItem("bag");localStorage.removeItem("prices")});
      await scheduled(page,()=>guest(page,name=>capture(page,view,name)));
    } finally { await context.close(); }
  });

  test(`@visual ${view} admin dashboard, inventory, product editor and history screenshots`, async () => {
    const { context, page } = await createPage(view);
    try {
      await scheduled(page,async()=>{
      for (const [name, route] of [
        ["admin-delivery","/admin/delivery"],
        ["admin-cart-settings","/admin/cart-settings"],
      ]) {
        await page.goto(origin+route,{waitUntil:"domcontentloaded"});
        await expect(page.getByRole("button",{name:"Save changes"})).toBeVisible();
        await capture(page,view,name);
      }
      });
      for (const [name,route] of [
        ["admin-dashboard", "/admin/dashboard"],
        ["daily-inventory", "/admin/inventory"],
        ["product-editor", "/admin/products/new"],
        ["inventory-history", "/admin/inventory/history"],
      ]) {
        await page.goto(`${origin}${route}`, { waitUntil: "domcontentloaded" });
        await capture(page, view, name);
      }
    } finally { await context.close(); }
  });
}

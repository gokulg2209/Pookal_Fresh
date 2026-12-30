import {test,expect} from "./helpers";
import type {Page} from "@playwright/test";
import {mkdir} from "node:fs/promises";

test.setTimeout(120000);
async function shot(page:Page,name:string,fullPage=false){
  const dir="artifacts/screenshots/phase-5b2/"+(page.viewportSize()!.width<700?"mobile":"desktop");
  await mkdir(dir,{recursive:true});
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await Promise.all(Array.from(document.images,img=>{img.loading="eager";return img.decode().catch(()=>{})}));
  });
  await page.screenshot({path:dir+"/"+name+".png",fullPage,animations:"disabled",
    style:fullPage?".mobile-bottom-nav { position: static !important }":""});
}
const widths=[1366,1920,768,360,390];
async function resize(page:Page,width:number){
  await page.setViewportSize({width,height:width<700?844:900});
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
}

test("5B2 rendered products, scrolling, ADD and footer clearance",async({page,browserPage})=>{
  await page.goto("/");
  const cards=page.locator(".product-section article");
  await expect(cards).toHaveCount(16,{timeout:40000});
  for(const width of widths){
    await resize(page,width);
    await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
    await expect.poll(()=>cards.evaluateAll(items=>items.every(item=>item.checkVisibility({checkOpacity:true})))).toBe(true);
    if(width===1366||width===390){
      await shot(page,"homepage",true);
      await shot(page,"homepage-viewport");
    }
    const add=page.locator(".product-section").last().locator(".quick-add:enabled").first();
    await add.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await add.click({trial:true});
    await expect(add).toBeInViewport();
    if(width===390){
      await shot(page,"popular-viewport");
      await add.click();
      await expect(page.locator(".floating-cart a")).toBeVisible();
    }
    if(width<=900){
      await page.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:"instant"}));
      await expect.poll(()=>page.evaluate(()=>{
        const nav=document.querySelector(".mobile-bottom-nav")!.getBoundingClientRect();
        const cart=document.querySelector(".floating-cart")?.getBoundingClientRect();
        return (!cart||cart.bottom<=nav.top)&&document.querySelector(".copyright")!.getBoundingClientRect().bottom<=(cart?.top??nav.top);
      })).toBe(true);
      await page.locator(".footer-whatsapp").click({trial:true});
      if(width===390) {
        await expect(page.locator(".toast")).toBeHidden();
        await page.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:"instant"}));
        await shot(page,"footer-cart-viewport");
      }
    }
  }
});

test("5B2 empty sections collapse and a failed photo leaves the card usable",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  let empty=false;
  await page.route("**/api/market",async route=>{
    const response=await route.fetch();
    const data=await response.json();
    data.popularity={};
    if(empty)data.products=[];
    else data.products.forEach((p:{image:string})=>p.image="/missing-test.webp");
    await route.fulfill({response,json:data});
  });
  await page.route("**/missing-test.webp",route=>route.fulfill({contentType:"image/webp",body:"invalid"}));
  await page.goto("/");
  await expect(page.locator(".product-section")).toHaveCount(1);
  const img=page.locator(".product-section img").first();
  await img.scrollIntoViewIfNeeded();
  await expect(img).toHaveAttribute("src","/product-placeholder.svg");
  await expect(page.locator(".product-section article").first()).toHaveCSS("opacity","1");
  empty=true;
  await page.reload();
  await expect(page.locator(".store-footer")).toBeVisible();
  await expect(page.locator(".product-section,.browse-all-panel")).toHaveCount(0);
});

test("5B2 loader centers, completes once and recovers from autoplay rejection",async({page,browserPage})=>{
  await page.route("**/api/market",async route=>{
    await new Promise(resolve=>setTimeout(resolve,3900));
    await route.continue();
  });
  await resize(page,1366);
  await page.goto("/");
  const video=page.locator(".store-loader-visual video");
  await expect(video).toBeVisible();
  await expect(page.locator(".store-skeleton")).toBeHidden();
  await expect.poll(()=>video.evaluate((v:HTMLVideoElement)=>v.currentTime>=0.5)).toBe(true);
  for(const width of [1366,390]){
    await resize(page,width);
    expect(await video.evaluate(v=>{
      const r=v.getBoundingClientRect();
      return Math.abs(r.top+r.height/2-innerHeight/2)<2&&Math.abs(r.left+r.width/2-innerWidth/2)<2;
    })).toBe(true);
    await shot(page,"loader");
  }
  await expect(page.locator(".hero")).toBeVisible();
  await page.reload();
  await expect(page.locator(".store-loader-static")).toBeVisible();
  await expect(page.locator(".hero")).toBeVisible();
  await page.evaluate(()=>sessionStorage.removeItem("pookal-loader-played"));
  await page.addInitScript(()=>{HTMLMediaElement.prototype.play=()=>Promise.reject(new Error("blocked"))});
  await page.reload();
  await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem("pookal-loader-played"))).toBe("true");
  await expect(page.locator(".store-loader-static")).toBeVisible();
  await expect(page.locator(".hero")).toBeVisible();
});

test("5B2 contact links and mobile footer",async({page,browserPage})=>{
  await page.goto("/contact");
  await expect(page.locator(".contact-page")).toBeVisible();
  for(const width of widths){
    await resize(page,width);
    await expect(page.locator(".contact-page a[href^='tel:']")).toHaveCount(4);
    if(width===1366||width===390)await shot(page,"contact",true);
    if(width===390){
      await page.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:"instant"}));
      await page.locator(".footer-directions").click({trial:true});
      await shot(page,"footer-viewport");
    }
  }
});

test("5B2 focused address and settings actions clear toolbar and tabs",async({page,browserPage})=>{
  await page.goto("/admin/settings");
  const field=page.locator(".business-address-field textarea");
  await field.waitFor();
  for(const width of widths){
    await resize(page,width);
    await page.getByLabel("Business display name").focus();
    await field.focus();
    await expect.poll(()=>page.evaluate(()=>{
      const field=document.activeElement!.getBoundingClientRect();
      const bar=document.querySelector(".business-settings-actions")!.getBoundingClientRect();
      const tabs=document.querySelector(".desk-tabs")?.getBoundingClientRect();
      return field.top>=document.querySelector(".desk-head")!.getBoundingClientRect().bottom && field.bottom<=bar.top && bar.bottom<=(tabs?.height?tabs.top:innerHeight);
    }),{message:"focused field and toolbar at "+width}).toBe(true);
    if(width===390||width===1366)await shot(page,"business-settings-viewport");
    await page.getByLabel("Business display name").fill("Pookal test");
    await page.getByRole("button",{name:"Save business information"}).click({trial:true});
    await page.getByRole("button",{name:"Cancel changes"}).click();
  }
});

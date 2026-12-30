// Exercise the real route with Node SQLite and a minimal D1 binding.
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { businessProducts } from "../data/business-catalogue.mjs";
const sqlite = new DatabaseSync(":memory:");
sqlite.exec(readFileSync("drizzle/0000_light_bullseye.sql", "utf8"));
sqlite.exec(readFileSync("drizzle/0001_orders_index.sql", "utf8"));
sqlite.exec(readFileSync("drizzle/0002_activity.sql", "utf8"));
sqlite.exec(readFileSync("drizzle/0003_inventory_history.sql", "utf8"));
sqlite.exec(readFileSync("drizzle/0004_product_images.sql", "utf8"));
sqlite.exec(readFileSync("drizzle/0005_image_cleanup_lock.sql", "utf8"));
sqlite.exec(readFileSync("drizzle/0006_product_price_history.sql", "utf8"));
sqlite.exec(readFileSync("drizzle/0007_price_schedules.sql", "utf8"));
const key = crypto.randomUUID();
function binding(sqlite) {
  return {
  prepare(sql) {
    const stmt = sqlite.prepare(sql);
    let args = [];
    return {
      bind(...values) {
        args = values;
        return this;
      },
      first(key) {
        const row = stmt.get(...args);
        return key ? row?.[key] : row;
      },
      all() {
        return { results: stmt.all(...args) };
      },
      run() {
        return { meta: stmt.run(...args) };
      },
    };
  },
  batch(steps) {
    sqlite.exec("BEGIN");
    try {
      const rows = steps.map((s) => s.run());
      sqlite.exec("COMMIT");
      return rows;
    } catch (e) {
      sqlite.exec("ROLLBACK");
      throw e;
    }
  },
  };
}
globalThis.testDB = binding(sqlite);
registerHooks({
  load(url, context, next) {
    const loaded = next(url, context);
    if (!url.endsWith("/app/api/market/route.ts")) return loaded;
    // Only the ordinary test module simulates Vite dev. The release test below
    // loads a separate instance without a development flag.
    return { ...loaded, source: "import.meta.env = {DEV:true};\n" + loaded.source };
  },
  resolve(specifier, context, next) {
    if (specifier === "cloudflare:workers")
      return next(
        "data:text/javascript,export const env={DB:globalThis.testDB,OWNER_EMAIL:'aharsha7na@gmail.com',LOCAL_DEMO_CHECKOUT:'true'}",
        context,
      );

    if (specifier === "@/lib/identity")
      return next(
        "data:text/javascript,export const getStaffIdentity=()=>globalThis.actor",
        context,
      );

    if (specifier.startsWith("@/"))
      return next(
        new URL("../" + specifier.slice(2) + ".ts", import.meta.url).href,
        context,
      );

    return next(specifier, context);
  },
});
const { GET, POST } = await import("../app/api/market/route.ts");
const { activateDuePrices, parseIstDateTime } = await import("../lib/scheduled-pricing.ts");
const origin = "http://localhost";
const read = async () => (await GET(new Request(origin + "/?desk=1"))).json();
const history = async (query = "") =>
  GET(new Request(origin + "/?desk=1&history=1" + query)).then((r) => r.json());
const send = async (data) =>
  POST(
    new Request(origin, {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({ key, ...data }),
    }),
  );
const body = {
  action: "checkout",
  id: crypto.randomUUID(),
  name: "Demo",
  phone: "9000000000",
  address: "Test street", form:{house:"12",street:"Test street",locality:"Test area",city:"Chennai"},
  pin: "600042",
  cart: { f0: 2 },
  total: 300,
  revision: 0,
};
test("release route preserves paused revision 3, excludes drafts and never seeds or allows local demo opt-in", async () => {
  const { env } = await import("cloudflare:workers");
  const { seed } = await import("../lib/market.ts");
  const route = await import("../app/api/market/route.ts?release");
  const fixture = new DatabaseSync(":memory:");
  const previous = env.DB;
  try {
    for (const name of ["0000_light_bullseye", "0002_activity", "0003_inventory_history",
      "0004_product_images", "0005_image_cleanup_lock", "0006_product_price_history", "0007_price_schedules"])
      fixture.exec(readFileSync("drizzle/" + name + ".sql", "utf8"));
    env.DB = binding(fixture);
    assert.equal(env.LOCAL_DEMO_CHECKOUT, "true");
    const get = (suffix = "") => route.GET(new Request(origin + "/api/market" + suffix));
    assert.equal((await get()).status, 503);
    assert.equal(fixture.prepare("SELECT count(*) AS n FROM catalog").get().n, 0);
    const settings = { ...seed.settings, open: false, cod: false };
    delete settings.businessInfo;
    delete settings.minEnabled;
    const market = { updated: 0, settings, products: seed.products };
    const raw = JSON.stringify(market);
    fixture.prepare("INSERT INTO catalog VALUES(1,3,?)").run(raw);
    const response = await get();
    assert.equal(response.status, 200);
    const view = await response.json();
    assert.equal(view.settings.open, false);
    assert.equal(view.settings.cod, false);
    assert.equal(view.products.length, 8);
    assert.equal(view.demo, true);
    for (const action of ["checkout", "simulate"]) {
      const result = await route.POST(new Request(origin + "/api/market", {
        method: "POST", headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify({ action, method: "COD" }),
      }));
      assert.equal(result.status, 403);
    }
    const saved = fixture.prepare("SELECT revision,body FROM catalog WHERE id=1").get();
    assert.equal(saved.revision, 3);
    assert.equal(saved.body, raw);
    const legacy = { ...market, products: seed.products.slice(0, 4), catalogueDrafts: [{ id: "private-fixture" }] };
    fixture.prepare("UPDATE catalog SET body=? WHERE id=1").run(JSON.stringify(legacy));
    for (const suffix of ["", "?desk=1"]) {
      const publicView = await (await get(suffix)).json();
      assert.equal(publicView.products.length, 4);
      assert.equal("catalogueDrafts" in publicView, false);
    }
    const { planProvision } = await import("../lib/provision-catalogue.mjs");
    const { next } = planProvision({ id: 1, ...saved }, undefined, 1234, {
      temporary: true, "archive-samples": true, kgIds: ["biz-fragrant-flowers-jasmine"],
    });
    fixture.prepare("UPDATE catalog SET revision=4,body=? WHERE id=1").run(JSON.stringify(next));
    for (const suffix of ["", "?desk=1"]) {
      const view = await (await get(suffix)).json();
      assert.deepEqual(view.products, []);
      assert.deepEqual(view.categories, []);
      assert.equal(view.settings.open, false);
      assert.equal(view.settings.cod, false);
      assert.doesNotMatch(JSON.stringify(view), /catalogueDrafts|biz-fragrant-flowers|TEMPORARY/);
    }
    const demo = planProvision({ id: 1, ...saved }, undefined, 1234, {
      demonstration: true, "archive-samples": true,
    }).next;
    fixture.prepare("UPDATE catalog SET revision=5,body=? WHERE id=1").run(JSON.stringify(demo));
    const publicDemo = await (await get()).json();
    assert.equal(publicDemo.catalogueDemo, true);
    assert.equal(publicDemo.products.length, 69);
    assert.equal(publicDemo.categories.length, 7);
    assert.equal(publicDemo.products.filter(p => p.availability === "preorder").length, 2);
    assert.ok(publicDemo.products.every(p => p.stock === 0 && p.id.startsWith("biz-")));
    assert.equal(publicDemo.settings.open, false);
    assert.equal(publicDemo.settings.cod, false);
    // Even the normally permitted local checkout path must reject the preview.
    for (const action of ["checkout", "simulate"]) {
      assert.equal((await send({ action })).status, 403);
    }
    const actor = globalThis.actor;
    try {
      globalThis.actor = { email: env.OWNER_EMAIL };
      for (const change of [{ open: true }, { cod: true }]) {
        assert.equal((await send({ action: "settings", settings: { ...demo.settings, ...change }, revision: 5 })).status, 409);
      }
      const enquiry = publicDemo.products.find(p => p.availability === "preorder");
      assert.equal((await send({ action: "product", revision: 5,
        product: { ...enquiry, availability: "regular" } })).status, 409);
      assert.equal(fixture.prepare("SELECT revision FROM catalog").get().revision, 5);
      const product = publicDemo.products.find(p => p.id === "biz-lotus-pink-lotus");
      const edited = { ...product, name: "Edited lotus", price: 131, stock: 0, min: 2, max: 8,
        visible: false, image: "/product-placeholder.svg" };
      assert.equal((await send({ action: "product", revision: 5, product: edited })).status, 200);
      const after = JSON.parse(fixture.prepare("SELECT body FROM catalog").get().body);
      assert.equal(after.catalogueDemo, true);
      const changed = after.products.find(p => p.id === edited.id);
      for (const prop of Object.keys(edited)) assert.equal(changed[prop], edited[prop]);
      assert.equal((await (await get()).json()).products.length, 68);
    } finally { globalThis.actor = actor; }
  } finally {
    env.DB = previous;
    fixture.close();
  }
});

test("role checks, stale writes, retries, payment and dispatch", async () => {
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  assert.equal((await read()).role, "Owner");
  assert.equal(
    (
      await send({
        action: "staff",
        email: "inventory@example.test",
        role: "Inventory",
      })
    ).status,
    200,
  );
  globalThis.actor = null;
  assert.equal((await send({ action: "product" })).status, 403);
  assert.equal((await send({ ...body, total: 1 })).status, 400);
  assert.equal((await send({ ...body, pin: "600048" })).status, 400);
  const attempts = await Promise.all([
    send(body),
    send({ ...body, id: crypto.randomUUID() }),
  ]);
  assert.deepEqual(
    attempts.map((r) => r.status),
    [200, 409],
  );
  assert.equal((await send(body)).status, 200);
  assert.equal((await read()).products[0].stock, 48);
  const pay = () => send({ action: "simulate", id: body.id });
  assert.equal((await (await pay()).json()).status, "Paid");
  await pay();
  assert.equal((await read()).products[0].stock, 48);
  globalThis.actor = { email: "inventory@example.test" };
  const d = await read();
  assert.equal(d.orders.length, 0);
  assert.equal(
    (
      await send({
        action: "settings",
        settings: d.settings,
        revision: d.revision,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await send({
        action: "product",
        product: { ...d.products[0], price: 140 },
        revision: d.revision,
      })
    ).status,
    200,
  );
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  for (const status of ["Paid", "Accepted", "Packed", "Dispatched"])
    assert.equal(
      (await send({ action: "advance", status, id: body.id })).status,
      200,
    );
  const order = (await read()).orders[0];
  assert.equal(order.status, "Delivered");
  assert.equal(order.lines[0].price, 120);
});
test("an abandoned hold is released exactly once", async () => {
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  const id = crypto.randomUUID(),
    d = await read();
  assert.equal(
    (
      await send({
        ...body,
        id,
        revision: d.revision,
        total: d.products[0].price * 2 + 60,
      })
    ).status,
    200,
  );
  const clock = Date.now;
  try {
    Date.now = () => clock() + 610000;
    await read();
    const after = await read();
    assert.equal(after.products[0].stock, d.products[0].stock);
    assert.equal(after.orders.find((o) => o.id === id).status, "Cancelled");
    const movements = await history("&product=f0");
    const related = movements.rows.filter((row) => row.orderId === id);
    assert.deepEqual(
      related.map((row) => row.movementType).sort(),
      ["release", "reservation"],
    );
    assert.equal(related.find((row) => row.movementType === "release").difference, 2);
  } finally {
    Date.now = clock;
  }
});
test("Zoho adapter checks the captured amount and never simulates a live order", async () => {
  const { env } = await import("cloudflare:workers");
  const old = globalThis.fetch;
  const id = crypto.randomUUID(),
    d = await read(),
    total = d.products[0].price * 2 + 60;
  env.PAYMENTS = "zoho";
  let paid = 1;
  globalThis.fetch = async (url, opts) => {
    if (url.includes("accounts.zoho"))
      return Response.json({ access_token: "mock" });
    if (opts.method === "POST")
      assert.equal(JSON.parse(opts.body).amount, total);
    return Response.json({
      payment_links: {
        payment_link_id: "123",
        url: "https://payments.zoho.in/paymentlinks/example",
        currency: "INR",
        reference_id: id.replaceAll("-", ""),
        status: "paid",
        amount_paid: String(paid),
      },
    });
  };
  try {
    const o = await (
      await send({ ...body, id, revision: d.revision, total })
    ).json();
    assert.equal(o.demo, false);
    assert.equal(o.phone, undefined);
    assert.equal(
      (await (await send({ action: "simulate", id })).json()).status,
      "Pending",
    );
    paid = total;
    assert.equal(
      (await (await send({ action: "track", id })).json()).status,
      "Paid",
    );
  } finally {
    globalThis.fetch = old;
    delete env.PAYMENTS;
  }
});
test("Manager grants, role boundaries and atomic inventory changes", async () => {
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  assert.equal(
    (
      await send({
        action: "staff",
        email: "manager@example.test",
        role: "Manager",
      })
    ).status,
    200,
  );
  globalThis.actor = { email: "manager@example.test" };
  const d = await read();
  assert.equal(d.role, "Manager");
  const bulk = {
    action: "bulk",
    revision: d.revision,
    products: d.products
      .slice(0, 2)
      .map((p) => ({ ...p, price: p.price + 10, stock: p.stock + 2 })),
  };
  assert.equal((await send(bulk)).status, 200);
  assert.equal((await send(bulk)).status, 409);
  const newData = await read();
  assert.equal(newData.events[0].actor, globalThis.actor.email);
  assert.equal(newData.products[1].stock, d.products[1].stock + 2);
  assert.equal(newData.products[0].price, d.products[0].price + 10);
  assert.equal(
    (
      await send({
        action: "staff",
        role: "Manager",
        email: "another@example.test",
      })
    ).status,
    403,
  );
  globalThis.actor = { email: "inventory@example.test" };
  assert.equal(
    (
      await send({
        ...bulk,
        revision: newData.revision,
        products: [{ ...bulk.products[0], name: "Renamed" }],
      })
    ).status,
    403,
  );
});
test("Guest receipt key, COD and configured pricing", async () => {
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  const d = await read();
  const config = {
    ...d.settings,
    rate: 2,
    cod: true,
    coupon: "FIRST",
    percent: 10,
  };
  assert.equal(
    (await send({ action: "settings", settings: config, revision: d.revision }))
      .status,
    200,
  );
  globalThis.actor = null;
  const id = crypto.randomUUID(),
    price = d.products[0].price * 2;
  const order = await send({
    ...body,
    id,
    method: "COD",
    coupon: "FIRST",
    total: price - Math.floor(price / 10) + 108,
    revision: d.revision + 1,
  });
  assert.equal(order.status, 200);
  assert.equal((await order.json()).status, "Accepted");
  assert.equal(
    (await send({ action: "track", id, key: crypto.randomUUID() })).status,
    403,
  );
  assert.equal((await send({ action: "track", id, desk: true })).status, 403);
  assert.equal((await send({ action: "track", id })).status, 200);
});
test("signed payment event is required for the webhook endpoint", async () => {
  const { env } = await import("cloudflare:workers");
  env.ZOHO_WEBHOOK_SECRET = "fixture";
  const data = JSON.stringify({
    event_object: {
      payment_links: { reference_id: crypto.randomUUID().replaceAll("-", "") },
    },
  });
  const raw = new TextEncoder(),
    secret = await crypto.subtle.importKey(
      "raw",
      raw.encode("fixture"),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
  const sig = Buffer.from(
    await crypto.subtle.sign("HMAC", secret, raw.encode("123." + data)),
  ).toString("hex");
  const webhook = (v) =>
    POST(
      new Request(origin, {
        method: "POST",
        headers: { "x-zoho-webhook-signature": "t=123,v=" + v },
        body: data,
      }),
    );
  assert.equal((await webhook("invalid")).status, 403);
  assert.equal((await webhook(sig)).status, 200);
  delete env.ZOHO_WEBHOOK_SECRET;
});

test("product create, edit, archive and restore preserve identifiers and record stock", async () => {
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  const initial = await read();
  const created = {
    ...initial.products[0],
    id: "phase2-flower",
    name: "Phase Two Sample",
    tamilName: "மாதிரி மலர்",
    category: "Test flowers",
    description: "Local inventory history fixture",
    stock: 3,
  };
  assert.equal(
    (await send({ action: "product", product: created, revision: initial.revision })).status,
    200,
  );
  assert.equal(
    (await send({ ...body, id: crypto.randomUUID(), revision: initial.revision })).status,
    409,
  );
  let current = await read();
  assert.equal(current.products.find((p) => p.id === created.id).stock, 3);
  assert.equal(current.products.find((p) => p.id === created.id).tamilName, "மாதிரி மலர்");
  let rows = await history("&product=phase2-flower");
  assert.equal(rows.total, 1);
  assert.equal(rows.rows[0].movementType, "product_created");
  assert.equal(rows.rows[0].previousStock, 0);
  assert.equal(rows.rows[0].newStock, 3);
  const edited = {
    ...current.products.find((p) => p.id === created.id),
    description: "Edited",
    tamilName: "திருத்திய பெயர்",
    category: "Test roses",
    original: 160,
    price: 135,
    stock: 5,
    visible: false,
  };
  assert.equal(
    (await send({ action: "product", product: edited, revision: current.revision })).status,
    200,
  );
  current = await read();
  assert.equal(current.products.find((p) => p.id === created.id).price, 135);
  assert.equal(current.products.find((p) => p.id === created.id).tamilName, "திருத்திய பெயர்");
  assert.equal(current.products.find((p) => p.id === created.id).category, "Test roses");
  assert.equal(current.products.find((p) => p.id === created.id).original, 160);
  const priceHistory = await GET(new Request(origin + "/?desk=1&price-history=1&product=phase2-flower")).then((response) => response.json());
  assert.equal(priceHistory.total, 1);
  assert.equal(priceHistory.rows[0].previousPrice, initial.products[0].price);
  assert.equal(priceHistory.rows[0].newPrice, 135);
  assert.equal(priceHistory.rows[0].source, "product_editor");
  const hiddenStorefront = await GET(new Request(origin + "/")).then((response) => response.json());
  assert.equal(hiddenStorefront.products.some((p) => p.id === created.id), false);
  rows = await history("&product=phase2-flower");
  assert.equal(rows.total, 2);
  assert.equal(rows.rows[0].difference, 2);
  assert.equal(
    (await send({ action: "archive", id: created.id, archived: true, revision: current.revision })).status,
    200,
  );
  const storefront = await GET(new Request(origin + "/")).then((response) => response.json());
  assert.equal(storefront.products.some((p) => p.id === created.id), false);
  current = await read();
  assert.equal(current.products.find((p) => p.id === created.id).archived, true);
  assert.ok(current.orders.some((order) => order.lines.some((line) => line.id === "f0")));
  assert.equal(
    (await send({ action: "archive", id: created.id, archived: false, revision: current.revision })).status,
    200,
  );
  current = await read();
  assert.equal(current.products.find((p) => p.id === created.id).archived, false);
  assert.equal(current.products.find((p) => p.id === created.id).visible, false);
});

test("scheduled pricing uses IST-to-UTC conversion, activates idempotently, and preserves stock and order snapshots", async () => {
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  const d = await read();
  const product = d.products.find((item) => item.id === "f0");
  const secondProduct = d.products.find((item) => item.id === "f4");
  const future = { date: "2031-04-10", time: "06:30" };
  const effectiveAt = parseIstDateTime(future.date, future.time);
  assert.equal(new Date(effectiveAt).toISOString(), "2031-04-10T01:00:00.000Z");
  assert.throws(() => parseIstDateTime("2031-02-30", "10:00"));
  assert.throws(() => parseIstDateTime(future.date, "24:00"));
  const beforeStock = product.stock;
  const beforeOrders = sqlite.prepare("SELECT id,body FROM orders ORDER BY id").all();
  const response = await send({ action:"schedule-prices", effectiveDate:future.date, effectiveTime:future.time, timezone:"Asia/Kolkata", schedules:[{productId:product.id,price:product.price+31},{productId:secondProduct.id,price:secondProduct.price+17}] });
  assert.equal(response.status,200);
  const schedules = await GET(new Request(origin+"/?desk=1&price-schedules=1&status=pending")).then((r)=>r.json());
  const schedule = schedules.schedules.find((item)=>item.productId===product.id);
  assert.equal(schedule.status,"pending");
  assert.equal(schedule.timezone,"Asia/Kolkata");
  const activations = await Promise.all([activateDuePrices(globalThis.testDB,effectiveAt),activateDuePrices(globalThis.testDB,effectiveAt)]);
  assert.equal(activations.reduce((sum,item)=>sum+item.completed,0),2);
  const again = await activateDuePrices(globalThis.testDB,effectiveAt);
  assert.equal(again.completed,0);
  const after = await read();
  assert.equal(after.products.find((item)=>item.id===product.id).price,product.price+31);
  assert.equal(after.products.find((item)=>item.id===product.id).stock,beforeStock);
  assert.equal(after.products.find((item)=>item.id===secondProduct.id).price,secondProduct.price+17);
  assert.deepEqual(sqlite.prepare("SELECT id,body FROM orders ORDER BY id").all(),beforeOrders);
  const history = await GET(new Request(origin+`/?desk=1&price-history=1&product=${product.id}`)).then((r)=>r.json());
  assert.equal(history.rows[0].source,"scheduled_pricing");
  assert.equal(history.rows[0].previousStock,null);
  assert.equal(history.rows[0].newStock,null);
  const terminal = await GET(new Request(origin+"/?desk=1&price-schedules=1&status=completed")).then((r)=>r.json());
  assert.equal(terminal.schedules.find((item)=>item.id===schedule.id).status,"completed");
});

test("scheduled pricing conflicts with manual edits, can be edited or cancelled, and enforces pricing permissions", async () => {
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  const d = await read(); const product = d.products.find((item)=>item.id==="f1");
  const make = (date,price)=>send({action:"schedule-prices",effectiveDate:date,effectiveTime:"09:00",schedules:[{productId:product.id,price}]});
  assert.equal((await make("2032-01-01",product.price+20)).status,200);
  assert.equal((await make("2032-01-03",product.price+30)).status,200);
  let pending=(await GET(new Request(origin+"/?desk=1&price-schedules=1&status=pending")).then(r=>r.json())).schedules.find(item=>item.productId===product.id);
  assert.equal((await send({action:"edit-price-schedule",id:pending.id,price:product.price+25,effectiveDate:"2032-01-02",effectiveTime:"10:30",timezone:"Asia/Kolkata"})).status,200);
  let schedules=(await GET(new Request(origin+"/?desk=1&price-schedules=1&status=pending")).then(r=>r.json())).schedules.filter(item=>item.productId===product.id);
  const later=schedules.find(item=>item.date==="2032-01-03");
  assert.equal(later.basePrice,product.price+25);
  assert.equal((await send({action:"cancel-price-schedule",id:pending.id})).status,200);
  schedules=(await GET(new Request(origin+"/?desk=1&price-schedules=1&status=pending")).then(r=>r.json())).schedules;
  assert.equal(schedules.find(item=>item.id===later.id).basePrice,product.price);
  assert.equal((await send({action:"cancel-price-schedule",id:later.id})).status,200);
  assert.equal((await send({action:"cancel-price-schedule",id:pending.id})).status,409);
  assert.equal((await make("2032-02-01",product.price+40)).status,200);
  pending=(await GET(new Request(origin+"/?desk=1&price-schedules=1&status=pending")).then(r=>r.json())).schedules.find(item=>item.productId===product.id);
  let current=await read(); let changed={...current.products.find(item=>item.id===product.id),price:product.price+5};
  assert.equal((await send({action:"product",product:changed,revision:current.revision})).status,200);
  const result=await activateDuePrices(globalThis.testDB,parseIstDateTime("2032-02-01","09:00"));
  assert.equal(result.conflicted,1);
  current=await read(); assert.equal(current.products.find(item=>item.id===product.id).price,product.price+5);
  globalThis.actor={email:"orders@example.test"};
  assert.equal((await send({action:"schedule-prices",effectiveDate:"2033-01-01",effectiveTime:"09:00",schedules:[{productId:product.id,price:product.price+10}]})).status,403);
});

test("public business information persists with Owner authorization and catalogue revision protection", async () => {
  globalThis.actor = null;
  const before = await read();
  assert.equal(before.settings.businessInfo.displayName, "Pookal");
  assert.equal(before.settings.businessInfo.primaryPhone, "919712564759");
  assert.equal(before.settings.businessInfo.email, "");
  assert.deepEqual(before.settings.businessInfo.workingDays, [1, 2, 3, 4, 5, 6, 0]);

  sqlite.prepare("INSERT OR REPLACE INTO staff VALUES(?,?)").run("business-manager@example.test", "Manager");
  globalThis.actor = { email: "business-manager@example.test" };
  assert.equal((await send({
    action: "business-info",
    businessInfo: before.settings.businessInfo,
    revision: before.revision,
  })).status, 403);
  assert.equal((await send({
    action: "settings",
    settings: { ...before.settings, businessInfo: { ...before.settings.businessInfo, displayName: "Changed" } },
    revision: before.revision,
  })).status, 403);

  globalThis.actor = { email: "aharsha7na@gmail.com" };
  assert.equal((await send({
    action: "business-info",
    businessInfo: { ...before.settings.businessInfo, primaryPhone: "12" },
    revision: before.revision,
  })).status, 400);

  const update = {
    ...before.settings.businessInfo,
    displayName: "Pookal",
    primaryPhone: "+91 97125 64759",
    whatsappNumber: "919712564759",
    email: "",
    workingDays: [],
    openingTime: "08:00",
    closingTime: "20:00",
  };
  assert.equal((await send({
    action: "business-info",
    businessInfo: update,
    revision: before.revision,
  })).status, 200);
  const after = await read();
  assert.equal(after.settings.businessInfo.primaryPhone, "919712564759");
  assert.equal(after.settings.businessInfo.whatsappNumber, "919712564759");
  assert.equal(after.settings.open, before.settings.open);
  assert.equal(after.settings.start, before.settings.start);
  assert.equal(after.settings.end, before.settings.end);
  assert.equal((await send({
    action: "business-info",
    businessInfo: update,
    revision: before.revision,
  })).status, 409);
  const storedRow = sqlite.prepare("SELECT body FROM catalog WHERE id=1").get();
  const storedCatalog = JSON.parse(storedRow.body);
  storedCatalog.settings.contact = "private-admin-address@example.test";
  storedCatalog.settings.instagram = "unconfirmed_account";
  sqlite.prepare("UPDATE catalog SET body=? WHERE id=1").run(JSON.stringify(storedCatalog));
  globalThis.actor = null;
  const publicResponse = await GET(new Request(origin + "/api/market"));
  const publicData = await publicResponse.json();
  assert.equal(publicData.settings.businessInfo.primaryPhone, "919712564759");
  assert.equal(publicData.settings.businessInfo.email, "");
  assert.equal("contact" in publicData.settings, false);
  assert.equal("instagram" in publicData.settings, false);
  assert.equal("whatsapp" in publicData.settings, false);
});

test("bulk stock adjustment is atomic, idempotent, revision checked, and permission controlled", async () => {
  globalThis.actor={email:"aharsha7na@gmail.com"};
  let d=await read(); const product=d.products.find((item)=>item.id==="f2"); const original=product.stock; const batchId=crypto.randomUUID();
  const request={action:"bulk-adjust-stock",batchId,operation:"add",reason:"fresh_stock_received",revision:d.revision,changes:[{productId:product.id,quantity:3}]};
  assert.equal((await send(request)).status,200);
  assert.equal((await read()).products.find((item)=>item.id===product.id).stock,original+3);
  assert.equal((await (await send(request)).json()).duplicate,true);
  d=await read();
  assert.equal((await send({...request,batchId:crypto.randomUUID(),operation:"reduce",revision:d.revision,changes:[{productId:product.id,quantity:100000}]})).status,400);
  assert.equal((await read()).products.find((item)=>item.id===product.id).stock,original+3);
  assert.equal((await send({...request,batchId:crypto.randomUUID(),revision:d.revision-1})).status,409);
  globalThis.actor={email:"orders@example.test"};
  assert.equal((await send({...request,batchId:crypto.randomUUID(),revision:d.revision})).status,403);
});

test("temporary unavailability blocks checkout and Inventory cannot alter availability or publication", async () => {
  globalThis.actor={email:"aharsha7na@gmail.com"};
  let d=await read(); const product=d.products.find((item)=>item.id==="f3");
  assert.equal((await send({action:"product",product:{...product,availability:"unavailable"},revision:d.revision})).status,200);
  d=await read();
  assert.equal((await send({...body,id:crypto.randomUUID(),cart:{[product.id]:1},revision:d.revision})).status,400);
  await send({action:"staff",email:"inventory@example.test",role:"Inventory"});
  globalThis.actor={email:"inventory@example.test"}; d=await read();
  assert.equal((await send({action:"product",product:{...d.products.find((item)=>item.id===product.id),availability:"regular"},revision:d.revision})).status,403);
});

test("stock adjustments are validated, idempotent, authorized, and fully logged", async () => {
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  assert.equal((await send({ action: "staff", email: "manager@example.test", role: "Manager" })).status, 200);
  const managerData = await read();
  globalThis.actor = { email: "manager@example.test" };
  assert.equal((await send({ action: "archive", id: "f0", archived: true, revision: managerData.revision })).status, 403);
  let d = await read();
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  d = await read();
  const originalStock = d.products.find((p) => p.id === "f0").stock;
  const movementId = crypto.randomUUID();
  const add = {
    action: "adjust-stock",
    id: "f0",
    movementId,
    operation: "add",
    quantity: 4,
    reason: "fresh_stock_received",
    note: "Morning delivery",
    revision: d.revision,
  };
  assert.equal((await send(add)).status, 200);
  assert.equal((await send(add)).status, 200);
  d = await read();
  assert.equal(d.products.find((p) => p.id === "f0").stock, originalStock + 4);
  let rows = await history("&product=f0");
  const received = rows.rows.find((row) => row.id === movementId);
  assert.equal(received.difference, 4);
  assert.equal(received.reason, "fresh_stock_received");
  assert.equal(received.note, "Morning delivery");
  assert.equal(received.actor, "aharsha7na@gmail.com");
  assert.equal(
    (await send({ ...add, movementId: crypto.randomUUID(), operation: "reduce", quantity: 99, revision: d.revision })).status,
    400,
  );
  assert.equal(
    (await send({ ...add, movementId: crypto.randomUUID(), quantity: -1, revision: d.revision })).status,
    400,
  );
  assert.equal(
    (await send({ ...add, movementId: crypto.randomUUID(), quantity: 2.5, revision: d.revision })).status,
    400,
  );

  globalThis.actor = { email: "inventory@example.test" };
  d = await read();
  assert.equal(
    (await send({ ...add, movementId: crypto.randomUUID(), operation: "reduce", quantity: 2, revision: d.revision })).status,
    200,
  );
  d = await read();
  const setMovement = crypto.randomUUID();
  assert.equal(
    (await send({ ...add, movementId: setMovement, operation: "set", quantity: 7, reason: "wastage", revision: d.revision })).status,
    200,
  );
  d = await read();
  assert.equal(d.products.find((p) => p.id === "f0").stock, 7);
  const setRow = (await history("&product=f0")).rows.find((row) => row.id === setMovement);
  assert.equal(setRow.difference, 7 - (originalStock + 2));
  assert.equal(setRow.reason, "wastage");
  assert.equal(
    (await send({ action: "archive", id: "f0", archived: true, revision: d.revision })).status,
    403,
  );
  assert.equal(
    (await send({ action: "product", product: { ...d.products[0], id: "inventory-new" }, revision: d.revision })).status,
    403,
  );

  globalThis.actor = { email: "aharsha7na@gmail.com" };
  assert.equal((await send({ action: "staff", email: "orders@example.test", role: "Orders" })).status, 200);
  globalThis.actor = { email: "orders@example.test" };
  d = await read();
  assert.equal(d.role, "Orders");
  assert.equal(
    (await send({ ...add, movementId: crypto.randomUUID(), revision: d.revision })).status,
    403,
  );
  globalThis.actor = null;
  assert.equal(
    (await send({ ...add, movementId: crypto.randomUUID() })).status,
    403,
  );
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  rows = await history("&product=f0&page=1");
  assert.equal(rows.pageSize, 50);
  assert.ok(rows.rows.length <= rows.pageSize);
  assert.equal((await GET(new Request(origin + "/?desk=1&history=1&from=invalid"))).status, 400);
  assert.equal((await GET(new Request(origin + "/?desk=1&history=1&from=2000-01-01&to=2099-12-31"))).status, 200);
});

test("concurrent bulk inventory edits use catalogue revision concurrency control", async () => {
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  const d = await read();
  const historyBefore = (await history("&product=f0")).total;
  const product = d.products.find((p) => p.id === "f0");
  const edits = [4, 5].map((stock) =>
    send({
      action: "bulk",
      revision: d.revision,
      products: [{ ...product, stock }],
    }),
  );
  const results = await Promise.all(edits);
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
  const current = await read();
  assert.ok([4, 5].includes(current.products.find((p) => p.id === "f0").stock));
  assert.equal((await history("&product=f0")).total, historyBefore + 1);
});

test("loopback demo ordering works only with its local opt-in and remains paused on production hosts", async () => {
  const { env } = await import("cloudflare:workers");
  const oldFlag = env.LOCAL_DEMO_CHECKOUT;
  try {
    env.PAYMENTS = "demo";
    env.LOCAL_DEMO_CHECKOUT = "true";
    for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
      const response = await GET(new Request(`http://${host}/api/market`));
      assert.equal(response.status, 200);
      assert.equal((await response.json()).settings.open, true, host);
    }
    const production = await GET(new Request("https://pookalfresh.in/api/market"));
    assert.equal((await production.json()).settings.open, false);
    const denied = await POST(new Request("https://pookalfresh.in/api/market", {
      method: "POST",
      headers: { origin: "https://pookalfresh.in", "Content-Type": "application/json" },
      body: JSON.stringify({ action: "checkout" }),
    }));
    assert.equal(denied.status, 403);
    env.LOCAL_DEMO_CHECKOUT = "false";
    assert.equal((await (await GET(new Request("http://127.0.0.1/api/market"))).json()).settings.open, false);
  } finally {
    env.LOCAL_DEMO_CHECKOUT = oldFlag;
    delete env.PAYMENTS;
  }
});

test("Manager can edit a Tamil product name through the existing catalogue authorization", async () => {
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  assert.equal((await send({ action: "staff", email: "bilingual-manager@example.test", role: "Manager" })).status, 200);
  globalThis.actor = { email: "bilingual-manager@example.test" };
  const d = await read();
  const product = { ...d.products.find((item) => item.id === "f0"), tamilName: "ஆரஞ்சு சாமந்தி" };
  assert.equal((await send({ action: "product", product, revision: d.revision })).status, 200);
  assert.equal((await read()).products.find((item) => item.id === "f0").tamilName, "ஆரஞ்சு சாமந்தி");
});

test("category records are owner and manager managed, ordered, and hidden from public catalogue when disabled", async () => {
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  let d = await read();
  const category = { id: "local-category", slug: "local-category", name: "Local Category", tamilName: "உள்ளூர் வகை", displayOrder: 0, visible: true };
  assert.equal((await send({ action: "category", category, revision: d.revision })).status, 200);
  d = await read();
  assert.ok(d.categories.some((item) => item.id === category.id));
  const product = { ...d.products[0], id: "local-category-product", categoryId: category.id, category: category.name, visible: true };
  assert.equal((await send({ action: "product", product, revision: d.revision })).status, 200);
  d = await read();
  const publicData = await GET(new Request(origin + "/")).then((response) => response.json());
  assert.equal(publicData.categories.some((item) => item.id === category.id), true);
  assert.equal(publicData.products.some((item) => item.id === product.id), true);
  assert.equal("catalogueDrafts" in publicData, false);
  globalThis.actor = { email: "inventory@example.test" };
  d = await read();
  assert.equal((await send({ action: "category", category: { ...category, visible: false }, revision: d.revision })).status, 403);
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  d = await read();
  assert.equal((await send({ action: "category", category: { ...category, name: "Renamed local category", visible: false }, revision: d.revision })).status, 200);
  d = await read();
  assert.equal(d.products.find((item) => item.id === product.id).category, "Renamed local category");
  const hidden = await GET(new Request(origin + "/")).then((response) => response.json());
  assert.equal(hidden.categories.some((item) => item.id === category.id), false);
  assert.equal(hidden.products.some((item) => item.id === product.id), false);
  const saved = sqlite.prepare("SELECT body FROM catalog WHERE id=1").get();
  const market = JSON.parse(saved.body);
  market.catalogueDrafts = [businessProducts[0]];
  sqlite.prepare("UPDATE catalog SET body=?, revision=revision+1 WHERE id=1").run(JSON.stringify(market));
  const publicDraftCheck = await GET(new Request(origin + "/")).then((response) => response.json());
  assert.equal("catalogueDrafts" in publicDraftCheck, false);
  assert.equal(publicDraftCheck.products.some((item) => item.id === businessProducts[0].id), false);
  assert.equal((await read()).catalogueDrafts.some((item) => item.id === businessProducts[0].id), true);
});

test("unchecked ordering and COD persist in raw storage and reload without exposing drafts", async () => {
  const { seed } = await import("../lib/market.ts");
  const previousActor = globalThis.actor;
  const owner = sqlite.prepare("SELECT email FROM staff WHERE role='Owner' LIMIT 1").get();
  const snapshot = () => sqlite.prepare("SELECT revision, body FROM catalog WHERE id=1").get();
  const previous = snapshot();
  const market = {
    ...seed, settings: { ...seed.settings, open: true, cod: true, deliveryEnabled: false },
    catalogueDrafts: [{ id: "hidden-fixture", name: "Fixture", category: "Fixture", categoryId: "fixture", status: "draft" }],
  };
  try {
    globalThis.actor = owner;
    sqlite.prepare("UPDATE catalog SET revision=2,body=? WHERE id=1").run(JSON.stringify(market));
    const before = await read();
    assert.equal(before.settings.open, true);
    assert.equal(before.settings.cod, true);
    const request = { action: "settings", revision: before.revision, settings: { ...before.settings, open: false, cod: false } };
    assert.equal((await send(request)).status, 200);
    const saved = snapshot();
    assert.equal(saved.revision, 3);
    const stored = JSON.parse(saved.body);
    assert.deepEqual(stored.settings, request.settings);
    assert.deepEqual(stored.catalogueDrafts, market.catalogueDrafts);
    const reloaded = await read();
    assert.equal(reloaded.settings.open, false);
    assert.equal(reloaded.settings.cod, false);
    assert.deepEqual(reloaded.catalogueDrafts, market.catalogueDrafts);
    assert.equal((await send({ ...request, settings: before.settings })).status, 409);
    assert.deepEqual(snapshot(), saved);
    globalThis.actor = null;
    const publicView = await GET(new Request(origin + "/")).then(r => r.json());
    assert.equal(publicView.settings.open, false);
    assert.equal(publicView.settings.cod, false);
    assert.equal("catalogueDrafts" in publicView, false);
  } finally {
    sqlite.prepare("UPDATE catalog SET revision=?,body=? WHERE id=1").run(previous.revision, previous.body);
    globalThis.actor = previousActor;
  }
});

test("manual pricing creates no schedule and checkout reserves stock-based quantities only once", async () => {
  const { seed } = await import("../lib/market.ts");
  const count = () => sqlite.prepare("SELECT count(*) AS n FROM price_schedules").get().n;
  const before = count();
  sqlite.prepare("UPDATE catalog SET body=?,revision=revision+1 WHERE id=1").run(JSON.stringify(seed));
  const owner = sqlite.prepare("SELECT email FROM staff WHERE role='Owner' LIMIT 1").get();
  globalThis.actor = owner;
  const product = { ...seed.products[0], max: null, stock: 10, price: 45 };
  assert.equal((await send({ action: "product", product, revision: (await read()).revision })).status, 200);
  globalThis.actor = undefined;
  const revision = (await read()).revision;
  const attempt = (kg, pin = body.pin) => send({ ...body, id: crypto.randomUUID(), revision,
    cart: { f0: kg }, pin, total: kg * product.price + seed.settings.fee });
  for (const kg of [0, 1.5, 11]) assert.equal((await attempt(kg)).status, 400);
  assert.equal((await attempt(1, "600999")).status, 400);
  const results = await Promise.all([attempt(10), attempt(10)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const current = await read();
  assert.equal(current.products[0].stock, 0);
  assert.equal(current.products[0].price, 45);
  assert.equal(current.products[0].max, null);
  assert.equal(count(), before);
});

test("one slot, competing guest requests, idempotent retry and expiry", async () => {
  const { seed } = await import("../lib/market.ts");
  const weekdays = [0, 1, 2, 3, 4, 5, 6],
    slotId = crypto.randomUUID();
  const settings = {
    ...seed.settings,
    schedule: {
      enabled: true,
      same: false,
      next: true,
      future: false,
      days: 1,
      weekdays,
      preparation: 0,
      cutoff: "12:00",
      blocked: [],
      slots: [
        {
          id: slotId,
          title: "Morning",
          enabled: true,
          start: "09:00",
          end: "10:00",
          weekdays,
          capacity: 1,
        },
      ],
    },
  };
  const payload = {
    action: "settings",
    settings,
    revision: (await read()).revision,
  };
  globalThis.actor = { email: "inventory@example.test" };
  assert.equal((await send(payload)).status, 403);
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  sqlite
    .prepare("UPDATE catalog SET body=?, revision=revision+1 WHERE id=1")
    .run(JSON.stringify({ ...seed, settings }));
  globalThis.actor = undefined;
  const d = await read();
  const request = {
    ...body,
    revision: d.revision,
    deliveryDate: d.calendar[1].date,
    slotId,
    phone: "+91 90000 00000",
  };
  const requests = [1, 2].map(() => ({ ...request, id: crypto.randomUUID() }));
  const results = await Promise.all(requests.map(send));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const winner = requests[results.findIndex((r) => r.ok)];
  assert.equal((await send(winner)).status, 200);
  const full = await read();
  assert.equal(full.calendar[1].slots[0].reason, "Fully booked");
  assert.equal(
    (
      await send({
        ...request,
        id: crypto.randomUUID(),
        revision: full.revision,
      })
    ).status,
    409,
  );
  assert.equal(
    (await send({ action: "track", id: winner.id, key: crypto.randomUUID() }))
      .status,
    403,
  );
  sqlite
    .prepare("UPDATE orders SET body=json_set(body,'$.expires',0) WHERE id=?")
    .run(winner.id);
  await read();
  const after = await read();
  assert.equal(after.calendar[1].slots[0].reason, "");
  assert.equal(after.products.find((p) => p.id === "f0").stock, 50);
  assert.equal(
    (await (await send({ action: "track", id: winner.id })).json()).status,
    "Cancelled",
  );
});

test("legacy receipt reads require the matching device key without a schedule", async () => {
  const legacy = { id: crypto.randomUUID(), key: crypto.randomUUID(), status: "Delivered",
    address: "Legacy street", total: 300, lines: [], demo: true, created: Date.now() };
  sqlite.prepare("INSERT INTO orders VALUES(?,?,?)").run(legacy.id,legacy.created,JSON.stringify(legacy));
  const lookup = { action: "track", id: legacy.id };
  assert.equal((await send({...lookup,key:undefined,phone:body.phone})).status,403);
  const receipt=await (await send({...lookup,key:legacy.key})).json();
  assert.equal(receipt.address,legacy.address);
  assert.equal(receipt.key,undefined);
  assert.equal(receipt.deliveryDate,undefined);
});
test("guest checkout rejects missing address fields, stale price and unavailable slots",async()=>{
  const d=await read();
  const input={...body,id:crypto.randomUUID(),revision:d.revision,deliveryDate:d.calendar[1].date,slotId:d.calendar[1].slots[0].id};
  for (const field of ["house","street","locality","city"]) {
    assert.equal((await send({...input,form:{...input.form,[field]:" "}})).status,400);
  }
  assert.equal((await send({...input,total:1})).status,400);
  assert.equal((await send({...input,deliveryDate:d.calendar[0].date})).status,409);
  assert.equal((await send({...input,slotId:crypto.randomUUID()})).status,409);
  assert.equal((await send({...input,revision:d.revision-1})).status,409);
  assert.equal((await read()).revision,d.revision);
});

test("D1 reports include older orders beyond 500, exact IST boundaries and paid states only", async () => {
  const path = "/?desk=1&analytics=1&from=2020-04-01&to=2020-04-01";
  const fetchDesk = (suffix) => GET(new Request(origin + suffix));
  globalThis.actor = { email: "aharsha7na@gmail.com" };
  const start = Date.parse("2020-04-01T00:00:00+05:30");
  const add = (created, status = "Paid", method = "Online", demo = true) => {
    const id = crypto.randomUUID();
    const order = {
      id,
      created,
      status,
      method,
      demo,
      total: 100,
      expires: Date.now() + 600000,
      lines: [{ id: "f0", name: "Fixture", kg: 2, price: 50 }],
    };
    sqlite
      .prepare("INSERT INTO orders VALUES(?,?,?)")
      .run(id, created, JSON.stringify(order));
  };
  const before = await (await fetchDesk("/?desk=1&dashboard=1")).json();
  for (let i = 0; i < 503; i++) add(start + i);
  for (const status of ["Failed", "Cancelled", "Pending", "Refunded"])
    add(start, status);
  add(start, "Paid", "Online", false);
  add(start, "Accepted", "COD");
  add(start, "Delivered", "COD");
  add(start - 1);
  add(start + 86400000);
  const data = await (await fetchDesk(path)).json();
  assert.equal(data.total, 50400);
  assert.equal(data.previous, 100);
  assert.equal(data.series[0].orders, 509);
  assert.equal(data.best[0].kg, 1008);
  assert.equal(data.categories[0].gross, 50400);
  const board = await (
    await fetchDesk("/?desk=1&dashboard=1&after=" + before.cursor)
  ).json();
  assert.equal(board.overview.all - before.overview.all, 50600);
  assert.equal(board.orders.length, 8);
  assert.ok(board.orders.every((o,i)=>!i||board.orders[i-1].created>=o.created));
  assert.equal(board.notices.length, 100);
  assert.equal(
    board.orders.some((o) => "phone" in o || "key" in o),
    false,
  );
  const empty = await (await fetchDesk(path.replaceAll("2020", "2010"))).json();
  assert.equal(empty.total, 0);
  assert.equal(empty.series[0].revenue, 0);
  for (const role of ["inventory", "orders", "guest"]) {
    globalThis.actor = { email: role + "@example.test" };
    assert.equal((await fetchDesk(path)).status, 403);
    const res = await (await fetchDesk("/?desk=1&dashboard=1&after=0")).json();
    assert.equal(res.overview, undefined);
    if (role !== "orders") {
      assert.equal(res.orders.length, 0);
      assert.equal(res.notices, undefined);
      assert.equal((await fetchDesk("/?desk=1&reference=abc")).status, 403);
    }
  }
});

// The hook commits a competing write after selection, immediately before D1's atomic batch.
const activationTime = Date.UTC(2035, 0, 2);
function activationFixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const name of ["0000_light_bullseye", "0002_activity", "0006_product_price_history", "0007_price_schedules"])
    db.exec(readFileSync("drizzle/" + name + ".sql", "utf8"));
  const market = { products: [{ id: "rose", visible: true, price: 100, stock: 12 }], settings: {} };
  db.prepare("INSERT INTO catalog VALUES(1,7,?)").run(JSON.stringify(market));
  const order = JSON.stringify({ id: "held", status: "Pending", lines: [{ id: "rose", price: 100, kg: 2 }], deliveryDate: "2035-01-03", slotId: "am" });
  db.prepare("INSERT INTO orders VALUES('held',?,?)").run(activationTime - 1, order);
  const schedule = (id, base, price, at) => db.prepare(
    "INSERT INTO price_schedules VALUES(?, 'rose','Rose',?,?,?,'pending','owner@example.test','Owner',1,1,NULL,NULL,NULL)"
  ).run(id, base, price, at);
  schedule("first", 100, 120, activationTime - 10);
  const d1 = binding(db);
  const run = (before = () => {}) => activateDuePrices({
    ...d1, batch(steps) { before(); return d1.batch(steps); },
  }, activationTime);
  const state = () => {
    const { body, revision } = db.prepare("SELECT * FROM catalog").get();
    assert.equal(db.prepare("SELECT body FROM orders WHERE id='held'").get().body, order);
    return {
      ...JSON.parse(body), revision,
      statuses: db.prepare("SELECT status FROM price_schedules ORDER BY effective_at").all().map(r => r.status),
      prices: db.prepare("SELECT previous_price,new_price FROM product_price_history ORDER BY rowid").all().map(r => [r.previous_price, r.new_price]),
      events: db.prepare("SELECT detail FROM events ORDER BY id").all().map(r => r.detail),
    };
  };
  return { db, run, state, schedule };
}

test("activation retries a simultaneous stock reservation without losing catalogue changes", async t => {
  const { db, run, state } = activationFixture(t);
  let batches = 0;
  const result = await run(() => {
    if (++batches === 1) db.exec("UPDATE catalog SET revision=revision+1,body=json_set(body,'$.products[0].stock',10,'$.settings.limit',5)");
  });
  const saved = state();
  assert.equal(saved.products[0].price, 120);
  assert.equal(saved.products[0].stock, 10);
  assert.equal(saved.settings.limit, 5);
  assert.equal(saved.revision, 9);
  assert.deepEqual(saved.statuses, ["completed"]);
  assert.deepEqual(saved.prices, [[100,120]]);
  assert.equal(saved.events.length, 1);
  assert.equal(result.retried, 1);
});

test("same-clock activation requests process overdue prices in order exactly once", async t => {
  const { run, state, schedule } = activationFixture(t);
  schedule("second", 120, 150, activationTime - 5);
  schedule("third", 150, 125, activationTime);
  const results = await Promise.all([run(), run()]);
  assert.equal(results[0].completed + results[1].completed, 3);
  const saved = state();
  assert.deepEqual(saved.prices, [[100,120], [120,150], [150,125]]);
  assert.deepEqual(saved.statuses, ["completed", "completed", "completed"]);
  assert.equal(saved.products[0].price, 125);
  assert.equal(saved.products[0].stock, 12);
  assert.equal(saved.events.length, 3);
  assert.equal(new Set(saved.events).size, 3);
  assert.equal(saved.revision, 10);
  await run();
  assert.deepEqual(state(), saved);
});

test("manual price change during activation wins with exactly one conflict audit", async t => {
  const { db, run, state } = activationFixture(t);
  let changed = false;
  const compete = () => {
    if (!changed) db.exec("UPDATE catalog SET revision=revision+1,body=json_set(body,'$.products[0].price',115)");
    changed = true;
  };
  await Promise.all([run(compete), run(compete)]);
  const saved = state();
  assert.deepEqual(saved.statuses, ["conflicted"]);
  assert.equal(saved.products[0].price, 115);
  assert.equal(saved.revision, 8);
  assert.deepEqual(saved.prices, []);
  assert.equal(saved.events.length, 1);
  assert.match(saved.events[0], /conflicted/);
});

test("activation rechecks edited, postponed and cancelled schedules before writing", async t => {
  const { db, run, state } = activationFixture(t);
  await run(() => db.exec("UPDATE price_schedules SET effective_at=effective_at+100,new_price=145,updated_at=2"));
  assert.deepEqual(state().statuses, ["pending"]);
  db.exec("UPDATE price_schedules SET effective_at=1");
  await run(() => db.exec("UPDATE price_schedules SET status='cancelled'"));
  assert.deepEqual(state().statuses, ["cancelled"]);
  assert.equal(state().revision, 7);
  assert.deepEqual(state().prices, []);
  assert.deepEqual(state().events, []);
});

test("activation bounds stale retries and defers dependent schedules until recovery", async t => {
  const { db, run, state, schedule } = activationFixture(t);
  schedule("second", 120, 150, activationTime);
  const result = await run(() => db.exec("UPDATE catalog SET revision=revision+1"));
  assert.equal(result.retried, 3);
  assert.equal(state().revision, 10);
  assert.deepEqual(state().statuses, ["pending", "pending"]);
  assert.deepEqual(state().prices, []);
  assert.deepEqual(state().events, []);
  assert.equal((await run()).completed, 2);
  assert.deepEqual(state().prices, [[100,120], [120,150]]);
});

test("activation rolls back skipped writes and audit failures before safe retry", async t => {
  const { db, run, state } = activationFixture(t);
  const before = state();
  db.exec("CREATE TRIGGER skip_write BEFORE UPDATE ON catalog BEGIN SELECT RAISE(IGNORE); END");
  await assert.rejects(run(), /NOT NULL/);
  assert.deepEqual(state(), before);
  db.exec("DROP TRIGGER skip_write; CREATE TRIGGER stop_audit BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT,'audit unavailable'); END");
  await assert.rejects(run(), /audit unavailable/);
  assert.deepEqual(state(), before);
  db.exec("DROP TRIGGER stop_audit");
  assert.equal((await run()).completed, 1);
  assert.deepEqual(state().prices, [[100,120]]);
  assert.equal(state().events.length, 1);
  assert.equal(state().products[0].price, 120);
});

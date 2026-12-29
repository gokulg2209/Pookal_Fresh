// Exercise the real route with Node SQLite and a minimal D1 binding.
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
const sqlite = new DatabaseSync(":memory:");
sqlite.exec(readFileSync("drizzle/0000_light_bullseye.sql", "utf8"));
sqlite.exec(readFileSync("drizzle/0001_orders_index.sql", "utf8"));
sqlite.exec(readFileSync("drizzle/0002_activity.sql", "utf8"));
const key = crypto.randomUUID();
globalThis.testDB = {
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
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "cloudflare:workers")
      return next(
        "data:text/javascript,export const env={DB:globalThis.testDB,OWNER_EMAIL:'aharsha7na@gmail.com'}",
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
const origin = "http://localhost";
const read = async () => (await GET(new Request(origin + "/?desk=1"))).json();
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
  address: "Test street",
  pin: "600042",
  cart: { f0: 2 },
  total: 300,
  revision: 0,
};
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

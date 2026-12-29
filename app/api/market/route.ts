import { getStaffIdentity } from "@/lib/identity";
import { verify } from "@/lib/webhook";
import { day } from "@/lib/market";
async function audit(detail: string) {
  return db()
    .prepare("INSERT INTO events(at,actor,detail) VALUES(?,?,?)")
    .bind(Date.now(), (await getStaffIdentity())?.email || "Guest", detail);
}
import { z } from "zod";
import { db, role, trusted } from "@/lib/access";
import { isDemo, payment } from "@/lib/zoho";
import {
  seed,
  settings,
  flower,
  checkout,
  quote,
  delivery,
  stages,
  type Order,
  type Market,
} from "@/lib/market";
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const fail = (error: string, status = 400) => json({ error }, status);
async function read() {
  const sql = db();
  let row = await sql
    .prepare("SELECT * FROM catalog WHERE id=1")
    .first<{ body: string; revision: number }>();
  if (!row) {
    await sql
      .prepare("INSERT OR IGNORE INTO catalog VALUES(1,0,?)")
      .bind(JSON.stringify(seed))
      .run();
    row = await sql
      .prepare("SELECT * FROM catalog WHERE id=1")
      .first<{ body: string; revision: number }>();
  }
  const m = JSON.parse(row!.body) as Market;
  if (
    isDemo() &&
    !m.updated &&
    m.products.length === 4 &&
    m.products.every((p, i) => p.id === "f" + i)
  )
    m.products.push(...seed.products.slice(4));
  return { m, revision: row!.revision };
}
// A stale revision violates the NOT NULL constraint, rolling back the entire D1 batch.
function save(m: Market, revision: number) {
  return db()
    .prepare(
      "UPDATE catalog SET body=CASE WHEN revision=? THEN ? ELSE NULL END, revision=revision+1 WHERE id=1",
    )
    .bind(revision, JSON.stringify(m));
}
// The browser needs the receipt only. Keep customer contact data in the staff view.
function receipt(o: Order) {
  const { phone, email, key, link, ...safe } = o;
  return safe;
}
function ordersPaused(req: Request) {
  return (
    isDemo() &&
    new URL(req.url).hostname !== "localhost"
  );
}
const getOrder = async (id: string) =>
  JSON.parse(
    (await db()
      .prepare("SELECT body FROM orders WHERE id=?")
      .bind(id)
      .first<string>("body")) || "null",
  ) as Order | null;
async function update(o: Order, old: string) {
  const result = await db()
    .prepare("UPDATE orders SET body=? WHERE id=? AND body=?")
    .bind(JSON.stringify(o), o.id, old)
    .run();
  if (!result.meta.changes) throw Error("Conflict");
}
async function release(o: Order) {
  const old = JSON.stringify(o),
    { m, revision } = await read();
  for (const l of o.lines) {
    const p = m.products.find((x) => x.id === l.id);
    if (p) p.stock += l.kg;
  }
  o.status = "Cancelled";
  await db().batch([
    save(m, revision),
    db()
      .prepare(
        "UPDATE orders SET body=CASE WHEN body=? THEN ? ELSE NULL END WHERE id=?",
      )
      .bind(old, JSON.stringify(o), o.id),
  ]);
}
async function reconcile(o: Order, origin: string) {
  if (o.status !== "Pending") return;
  const old = JSON.stringify(o),
    expired = Date.now() >= (o.expires ?? o.created + 600000);
  if (o.demo) {
    if (expired) await release(o);
    return;
  }
  if (!o.link) {
    if (expired) await release(o);
    return;
  }
  let link = await payment(o, origin);
  if (expired && link.status === "active") {
    await payment(o, origin, true);
    link = await payment(o, origin);
  }
  if (link.status === "paid" && Number(link.amount_paid) === o.total) {
    o.status = "Paid";
    await update(o, old);
  } else if (
    ["expired", "cancelled", "canceled"].includes(link.status) &&
    Number(link.amount_paid) === 0
  )
    await release(o);
}
export async function GET(req: Request) {
  const who = await role();
  const desk = new URL(req.url).searchParams.has("desk");
  const manage = ["Owner", "Manager", "Inventory"].includes(who);
  const rows = await db()
    .prepare(
      "SELECT body FROM orders WHERE json_extract(body,'$.status')='Pending' AND coalesce(json_extract(body,'$.expires'),created+600000)<=? LIMIT 5",
    )
    .bind(Date.now())
    .all<{ body: string }>();
  for (const r of rows.results)
    try {
      await reconcile(JSON.parse(r.body), new URL(req.url).origin);
    } catch {
      console.warn("Pending order requires review");
    }
const { m, revision } = await read();

if (ordersPaused(req)) {
  m.settings.open = false;
}

if (!manage || !desk) {
  m.products = m.products.filter((p) => p.visible);
}
  const orders =
    desk && ["Owner", "Manager", "Orders"].includes(who)
      ? (
          await db()
            .prepare("SELECT body FROM orders ORDER BY created DESC LIMIT 500")
            .all<{ body: string }>()
        ).results.map((r) => {
          const { key, url, link, ...safe } = JSON.parse(r.body);
          return safe;
        })
      : [];
  const staff =
    desk && who === "Owner"
      ? (await db().prepare("SELECT * FROM staff").all()).results
      : [];
  const events =
    desk && ["Owner", "Manager"].includes(who)
      ? (
          await db()
            .prepare("SELECT * FROM events ORDER BY id DESC LIMIT 150")
            .all()
        ).results
      : [];
  const popular = await db()
    .prepare(
      "SELECT json_extract(j.value,'$.id') AS item,SUM(json_extract(j.value,'$.kg')) AS sold FROM orders o,json_each(o.body,'$.lines') j WHERE json_extract(o.body,'$.status') IN ('Paid','Accepted','Packed','Dispatched','Delivered') AND json_extract(o.body,'$.demo')=? GROUP BY item",
    )
    .bind(Number(isDemo()))
    .all<{ item: string; sold: number }>();
  return json({
    ...m,
    revision,
    role: who,
    demo: isDemo(),
    orders,
    staff,
    events,
    popularity: Object.fromEntries(
      popular.results.map((x) => [x.item, x.sold]),
    ),
  });
}
export async function POST(req: Request) {
  if (req.headers.has("x-zoho-webhook-signature")) {
    const id = await verify(req);
    if (!id) return fail("Invalid signature or reference", 403);
    const order = await getOrder(id);
    if (order && !order.demo) await reconcile(order, new URL(req.url).origin);
    return json({ ok: true });
  }
  if (
    !trusted(req) ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return fail("Invalid origin", 403);
  try {
    const input = (await req.json()) as Record<string, unknown>;
    const action = input.action,
      origin = new URL(req.url).origin;
      if (
  ordersPaused(req) &&
  (action === "checkout" || action === "simulate")
) {
  return fail("Online ordering is paused.", 403);
}
    if (action === "track" || action === "simulate" || action === "advance") {
      const o = await getOrder(z.string().uuid().parse(input.id));
      if (!o) return fail("No matching order", 404);
      const staffAction =
        action === "advance" || (action === "track" && input.desk === true);
      if (staffAction && !["Owner", "Manager", "Orders"].includes(await role()))
        return fail("Access denied", 403);
      if (!staffAction && (!o.key || input.key !== o.key))
        return fail("Use the device that placed this order.", 403);
      await reconcile(o, origin);
      const old = JSON.stringify(o);
      if (action === "advance") {
        if (!["Owner", "Manager", "Orders"].includes(await role()))
          return fail("Access denied", 403);
        const next = stages[stages.indexOf(o.status) + 1];
        if (!next || !stages.includes(o.status) || input.status !== o.status)
          return fail("Refresh this order first.");
        o.status = next;
        await update(o, old);
        await (await audit("Order " + o.id.slice(0, 8) + " · " + next)).run();
      }
      if (
        action === "simulate" &&
        o.status === "Pending" &&
        o.demo &&
        isDemo()
      ) {
        o.status = "Paid";
        await update(o, old);
      }
      return json(receipt(o));
    }
    const { m, revision } = await read();
    if (action === "checkout") {
      const {
        cart,
        total,
        id,
        revision: expected,
        ...customer
      } = checkout.parse(input);
      const existing = await getOrder(id);
      if (existing)
        return existing.key === customer.key
          ? json(receipt(existing))
          : fail("Order unavailable", 403);
      if (expected !== revision)
        return fail(
          "Stock or pricing changed. Review your bag and retry.",
          409,
        );
      if (!delivery(m.settings, customer.pin))
        return fail("Outside our delivery area.");
      let bill;
      try {
        if (customer.method === "COD" && !m.settings.cod)
          return fail("Cash on delivery unavailable.");
        bill = quote(m, cart, customer.pin, customer.coupon);
      } catch (e) {
        return fail((e as Error).message);
      }
      if (total !== bill.total) return fail("Review the latest prices.");
      for (const p of m.products) p.stock -= cart[p.id] || 0;
      const o: Order = {
        ...customer,
        ...bill,
        id,
        status: customer.method === "COD" ? "Accepted" : "Pending",
        expires: Date.now() + (m.settings.hold || 10) * 60000,
        eta: m.settings.eta || "",
        created: Date.now(),
        demo: isDemo(),
      };
      await db().batch([
        save(m, revision),
        db()
          .prepare("INSERT INTO orders VALUES(?,?,?)")
          .bind(id, o.created, JSON.stringify(o)),
      ]);
      if (!o.demo && o.method !== "COD") {
        const old = JSON.stringify(o);
        try {
          const link = await payment(o, origin);
          o.link = link.payment_link_id;
          o.url = link.url;
          await update(o, old);
        } catch {
          return fail(
            "Payment service unavailable. Your stock hold will expire in 10 minutes.",
            503,
          );
        }
      }
      return json(receipt(o));
    }
    const who = await role();
    if (action === "staff" && who !== "Owner")
      return fail("Owner access required", 403);
    if (who === "Owner" && action === "staff") {
      const email = z.string().email().parse(input.email).toLowerCase();
      const r = z
        .enum(["Inventory", "Orders", "Manager", "Remove"])
        .parse(input.role);
      if (r === "Remove")
        await db()
          .prepare("DELETE FROM staff WHERE email=? AND role!='Owner'")
          .bind(email)
          .run();
      else
        await db()
          .prepare(
            "INSERT INTO staff VALUES (?,?) ON CONFLICT(email) DO UPDATE SET role=excluded.role WHERE staff.role!='Owner'",
          )
          .bind(email, r)
          .run();
      await (await audit("Staff · " + email + " · " + r)).run();
      return json({ ok: true });
    }
    if (!["Owner", "Manager", "Inventory"].includes(who))
      return fail("Access denied", 403);
    if (input.revision !== revision)
      return fail("Inventory changed. Reopen the editor.", 409);
    let note = "Updated shop settings";
    if (action === "product" || action === "bulk") {
      const items = z
        .array(flower)
        .min(1)
        .max(200)
        .parse(action === "product" ? [input.product] : input.products);
      const changes: string[] = [];
      for (const p of items) {
        const i = m.products.findIndex((x) => x.id === p.id),
          old = m.products[i];
        if (
          who === "Inventory" &&
          (!old ||
            [
              "name",
              "description",
              "category",
              "image",
              "images",
              "original",
            ].some(
              (k) =>
                JSON.stringify(old[k as keyof typeof old]) !==
                JSON.stringify(p[k as keyof typeof p]),
            ))
        )
          return fail("Inventory access only", 403);
        if (p.original && p.original < p.price)
          return fail("Original price must cover current price.");
        p.created = old?.created || Date.now();
        p.day = day();
        p.previous = old?.day === day() ? old.previous : old?.price;
        if (
          !old ||
          JSON.stringify({
            ...old,
            created: p.created,
            day: p.day,
            previous: p.previous,
          }) !== JSON.stringify(p)
        )
          changes.push(
            p.name +
              " · ₹" +
              (old?.price ?? "–") +
              " → ₹" +
              p.price +
              " · " +
              (old?.stock ?? 0) +
              " → " +
              p.stock +
              " kg",
          );
        if (i < 0) m.products.push(p);
        else m.products[i] = p;
      }
      note = changes.join(" | ") || "Published inventory";
    } else if (action === "settings" && ["Owner", "Manager"].includes(who)) {
      const config = settings.parse(input.settings);
      if (
        who !== "Owner" &&
        ["contact", "instagram", "whatsapp", "announcement"].some(
          (k) =>
            config[k as keyof typeof config] !==
            m.settings[k as keyof typeof config],
        )
      )
        return fail("Owner only", 403);
      m.settings = config;
    } else return fail("Access denied", 403);
    m.updated = Date.now();
    await db().batch([save(m, revision), await audit(note)]);
    return json({ ok: true });
  } catch (e) {
    if (e instanceof z.ZodError)
      return fail(
        "Check " + e.issues[0].path.join(".") + " " + e.issues[0].message,
      );
    return fail("Could not save. Refresh and check your changes.", 409);
  }
}

import {canOrder,canReport,period} from "@/lib/dashboard";
import {overview,report} from "@/lib/dashboard-data";
import { env } from "cloudflare:workers";
import { getStaffIdentity } from "@/lib/identity";
import { verify } from "@/lib/webhook";
import { day } from "@/lib/market";
import { adjustedStock, stockOperation, stockReason } from "@/lib/inventory";
import { cleanupGraceDays, imageId } from "@/lib/image";
import { activateDuePrices, istFields, parseIstDateTime } from "@/lib/scheduled-pricing";
async function audit(detail: string) {
  return db()
    .prepare("INSERT INTO events(at,actor,detail) VALUES(?,?,?)")
    .bind(Date.now(), (await getStaffIdentity())?.email || "Guest", detail);
}
import { z } from "zod";
import { businessInformationSchema } from "@/lib/business";
import { db, role, trusted } from "@/lib/access";
import { isDemo, payment } from "@/lib/zoho";
import {
  seed,
  settings,
  flower,
  category as categorySchema,
  checkout, calendar,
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
// Fail closed even if a local opt-in variable is retained on a deployed Worker.
const developmentBuild = import.meta.env?.DEV === true;
async function read() {
  const sql = db();
  let row = await sql
    .prepare("SELECT * FROM catalog WHERE id=1")
    .first<{ body: string; revision: number }>();
  if (!row) {
    // An unprovisioned deployment must never create a sellable sample catalogue.
    if (!developmentBuild) throw Error("Catalogue unavailable");
    await sql
      .prepare("INSERT OR IGNORE INTO catalog VALUES(1,0,?)")
      .bind(JSON.stringify(seed))
      .run();
    row = await sql
      .prepare("SELECT * FROM catalog WHERE id=1")
      .first<{ body: string; revision: number }>();
  }
  const m = JSON.parse(row!.body) as Market;
  const previousSettings = m.settings as Market["settings"] & {
    businessInfo?: unknown;
  };
  const previousBusinessInfo = previousSettings.businessInfo;
  const legacyLocation = previousSettings.location?.trim();
  const legacyContact = previousSettings.contact?.trim();
  const legacyContactDigits = legacyContact?.replace(/\D/g, "");
  const legacyWhatsapp = previousSettings.whatsapp?.trim();
  const legacyWhatsappDigits = legacyWhatsapp?.replace(/\D/g, "");
  m.settings = {
    ...previousSettings,
    businessInfo: businessInformationSchema.parse({
      ...(previousBusinessInfo && typeof previousBusinessInfo === "object"
        ? previousBusinessInfo
        : {}),
      ...(!previousBusinessInfo && legacyLocation && legacyLocation.length >= 8
        ? { address: legacyLocation }
        : {}),
      ...(!previousBusinessInfo &&
      legacyContactDigits &&
      (/^\d{10}$/.test(legacyContactDigits) || /^[1-9]\d{11,14}$/.test(legacyContactDigits))
        ? { primaryPhone: legacyContactDigits }
        : {}),
      ...(!previousBusinessInfo &&
      legacyWhatsappDigits &&
      (/^\d{10}$/.test(legacyWhatsappDigits) || /^[1-9]\d{11,14}$/.test(legacyWhatsappDigits))
        ? { whatsappNumber: legacyWhatsappDigits }
        : {}),
    }),
  };
  if (
    developmentBuild &&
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
function movement(input: {
  id?: string;
  productId: string;
  productName: string;
  previous: number;
  next: number;
  type: string;
  reason: string;
  actor: string;
  at: number;
  orderId?: string;
  note?: string;
}) {
  return db()
    .prepare(
      "INSERT INTO inventory_history (id,product_id,product_name,previous_stock,new_stock,difference,movement_type,reason,actor,order_id,at,note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    )
    .bind(
      input.id || crypto.randomUUID(),
      input.productId,
      input.productName,
      input.previous,
      input.next,
      input.next - input.previous,
      input.type,
      input.reason,
      input.actor,
      input.orderId || null,
      input.at,
      input.note || null,
    );
}
// The browser needs the receipt only. Keep customer contact data in the staff view.
function receipt(o: Order) {
  const { phone, email, key, link, ...safe } = o;
  return safe;
}
function ordersPaused(req: Request) {
  const localHost = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
  const explicitlyAllowedLocalDemo =
    developmentBuild &&
    env.LOCAL_DEMO_CHECKOUT === "true" &&
    localHost.has(new URL(req.url).hostname.toLowerCase()) &&
    isDemo();
  return isDemo() && !explicitlyAllowedLocalDemo;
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
async function release(
  o: Order,
  reason: "expired_reservation" | "order_cancellation" = "expired_reservation",
) {
  const old = JSON.stringify(o),
    { m, revision } = await read();
  const at = Date.now();
  const movements = [];
  for (const l of o.lines) {
    const p = m.products.find((x) => x.id === l.id);
    if (p) {
      const previous = p.stock;
      p.stock += l.kg;
      p.updatedAt = at;
      movements.push(
        movement({
          productId: p.id,
          productName: l.name,
          previous,
          next: p.stock,
          type: "release",
          reason,
          actor: "System",
          orderId: o.id,
          at,
        }),
      );
    }
  }
  o.status = "Cancelled";
  await db().batch([
    save(m, revision),
    db()
      .prepare(
        "UPDATE orders SET body=CASE WHEN body=? THEN ? ELSE NULL END WHERE id=?",
      )
      .bind(old, JSON.stringify(o), o.id),
    ...movements,
  ]);
}
async function reconcile(o: Order, origin: string) {
  if (o.status !== "Pending") return;
  const old = JSON.stringify(o),
    expired = Date.now() >= (o.expires ?? o.created + 600000);
  if (o.demo) {
    if (expired) await release(o, "expired_reservation");
    return;
  }
  if (!o.link) {
    if (expired) await release(o, "expired_reservation");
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
    await release(o, expired ? "expired_reservation" : "order_cancellation");
}
// All reservations and releases advance the catalog revision in the same
// atomic batch. A competing writer invalidates this capacity snapshot.
async function options(m: Market) {
  if (!m.settings.schedule?.enabled) return [];
  const rows = await db()
    .prepare(
      `SELECT json_extract(body,'$.deliveryDate') || json_extract(body,'$.slotId') AS bucket, count(*) AS qty
 FROM orders WHERE json_extract(body,'$.deliveryDate')>=? AND json_extract(body,'$.status')!='Cancelled' GROUP BY bucket`,
    )
    .bind(new Date(Date.now() + 19800000).toISOString().slice(0, 10))
    .all<{ bucket: string; qty: number }>();
  return calendar(
    m.settings,
    Date.now(),
    Object.fromEntries(rows.results.map((r) => [r.bucket, r.qty])),
  );
}
export async function GET(req: Request) {
  try {
    return await marketResponse(req);
  } catch {
    return fail("Catalogue temporarily unavailable. Please retry.", 503);
  }
}
async function marketResponse(req: Request) {
  const who = await role();
  const params = new URL(req.url).searchParams;
  try { await activateDuePrices(db(), Date.now()); } catch { return fail("Scheduled prices could not be reconciled. Try again shortly.", 503); }
  if (params.has("price-schedules")) {
    if (!params.has("desk") || !["Owner", "Manager", "Inventory"].includes(who)) return fail("Price schedule access required", 403);
    const status = params.get("status") || "pending";
    if (!["pending", "completed", "cancelled", "conflicted", "failed", "all"].includes(status)) return fail("Invalid schedule status");
    const rows = await db().prepare("SELECT id,product_id AS productId,product_name AS productName,base_price AS basePrice,new_price AS newPrice,effective_at AS effectiveAt,status,created_by AS createdBy,created_role AS createdRole,created_at AS createdAt,updated_at AS updatedAt,activated_at AS activatedAt,reason,failure FROM price_schedules WHERE (?='all' OR status=?) ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END,effective_at ASC,created_at ASC,id ASC LIMIT 200").bind(status,status).all<Record<string, unknown>>();
    return json({ schedules: rows.results.map((row) => ({ ...row, ...istFields(Number(row.effectiveAt)) })) });
  }
  if (params.has("price-history")) {
    if (!params.has("desk") || !["Owner", "Manager", "Inventory"].includes(who)) return fail("Price history access required", 403);
    const productId = params.get("product") || "";
    if (!/^[a-z0-9-]{1,50}$/.test(productId)) return fail("Select a product", 400);
    const page = Math.max(1, Math.min(10000, Number(params.get("page")) || 1));
    const pageSize = 50;
    const from=params.get("from")||"",to=params.get("to")||"",actor=params.get("staff")||"",source=params.get("source")||"";
    const validDate=(value:string)=>!value||(/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+"T00:00:00Z"))&&new Date(Date.parse(value+"T00:00:00Z")).toISOString().slice(0,10)===value);
    if(!validDate(from)||!validDate(to)||(from&&to&&from>to))return fail("Check the price history date range.");
    if(actor.length>254||source.length>60)return fail("Invalid price history filter.");
    const clauses=["product_id=?"],values:(string|number)[]=[productId];
    if(from){clauses.push("at>=?");values.push(Date.parse(from+"T00:00:00+05:30"));}
    if(to){clauses.push("at<?");values.push(Date.parse(to+"T00:00:00+05:30")+86400000);}
    if(actor){clauses.push("actor=?");values.push(actor);}
    if(source){clauses.push("source=?");values.push(source);}
    const where=" WHERE "+clauses.join(" AND ");
    const total = await db().prepare("SELECT COUNT(*) AS count FROM product_price_history"+where).bind(...values).first<number>("count");
    const rows = await db().prepare("SELECT id,product_id AS productId,product_name AS productName,previous_price AS previousPrice,new_price AS newPrice,difference,percentage,previous_stock AS previousStock,new_stock AS newStock,actor,role,source,at,reason FROM product_price_history"+where+" ORDER BY at DESC,id DESC LIMIT ? OFFSET ?").bind(...values,pageSize,(page-1)*pageSize).all();
    const staff=who==="Owner"||who==="Manager"?(await db().prepare("SELECT DISTINCT actor FROM product_price_history WHERE product_id=? ORDER BY actor LIMIT 100").bind(productId).all<{actor:string}>()).results.map((row)=>row.actor):[];
    return json({ rows: rows.results, total: total || 0, page, pageSize, staff });
  }
  const desk = params.has("desk");
  const board = desk && params.has("dashboard");
  if (params.has("analytics")) {
    if (!desk || !canReport(who)) return fail("Report access required", 403);
    let range;
    try {
      range = period(params.get("from") || "", params.get("to") || "");
    } catch {
      return fail("Invalid reporting period");
    }
    return json(await report(db(), isDemo(), (await read()).m, range));
  }
  if (params.has("reference")) {
    if (!desk || !canOrder(who)) return fail("Orders access required", 403);
    const prefix = params.get("reference") || "";
    if (!/^[a-f0-9-]{3,36}$/i.test(prefix)) return fail("Invalid reference");
    return json(
      (
        await db()
          .prepare(
            "SELECT id FROM orders WHERE id GLOB ? AND json_extract(body,'$.demo')=? ORDER BY created DESC LIMIT 6",
          )
          .bind(prefix.toLowerCase() + "*", Number(isDemo()))
          .all()
      ).results,
    );
  }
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

  if (m.catalogueDemo) m.settings.cod = false;
  if (m.catalogueDemo || ordersPaused(req)) {
    m.settings.open = false;
  }

  if (!manage || !desk) {
    const publicCategoryIds = new Set(
      (m.categories || [])
        .filter((item) => item.visible)
        .map((item) => item.id),
    );
    m.products = m.products.filter(
      (p) =>
        p.visible &&
        !p.archived &&
        (!p.categoryId || publicCategoryIds.has(p.categoryId)),
    );
    m.categories = (m.categories || [])
      .filter((item) => item.visible)
      .sort((a, b) => a.displayOrder - b.displayOrder);
    delete m.catalogueDrafts;
  }
  if (new URL(req.url).searchParams.has("history")) {
    if (!desk || !["Owner", "Manager", "Inventory"].includes(who))
      return fail("Inventory history access required", 403);
    const params = new URL(req.url).searchParams;
    const productId = params.get("product") || "";
    const from = params.get("from") || "";
    const to = params.get("to") || "";
    const historyActor=params.get("staff")||"";
    const movementType=params.get("type")||"";
    const page = Math.floor(
      Math.max(1, Math.min(100000, Number(params.get("page")) || 1)),
    );
    if (productId && !/^[a-z0-9-]{1,50}$/.test(productId))
      return fail("Invalid product filter");
    const validDate = (value: string) => {
      if (!value) return true;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const parsed = Date.parse(value + "T00:00:00Z");
      return (
        Number.isFinite(parsed) &&
        new Date(parsed).toISOString().slice(0, 10) === value
      );
    };
    if (!validDate(from) || !validDate(to) || (from && to && from > to))
      return fail("Check the inventory history date range");
    const clauses: string[] = [];
    const values: (string | number)[] = [];
    if (productId) {
      clauses.push("product_id=?");
      values.push(productId);
    }
    if (from) {
      clauses.push("at>=?");
      values.push(Date.parse(from + "T00:00:00+05:30"));
    }
    if (to) {
      clauses.push("at<?");
      values.push(Date.parse(to + "T00:00:00+05:30") + 86400000);
    }
    if(historyActor){clauses.push("actor=?");values.push(historyActor);}
    if(movementType){if(!/^[a-z_]{1,40}$/.test(movementType))return fail("Invalid movement type filter");clauses.push("movement_type=?");values.push(movementType);}
    const where = clauses.length ? " WHERE " + clauses.join(" AND ") : "";
    const total =
      (await db()
        .prepare("SELECT COUNT(*) AS count FROM inventory_history" + where)
        .bind(...values)
        .first<number>("count")) || 0;
    const pageSize = 50;
    const rows = await db()
      .prepare(
        "SELECT id,product_id AS productId,product_name AS productName,previous_stock AS previousStock,new_stock AS newStock,difference,movement_type AS movementType,reason,actor,order_id AS orderId,at,note FROM inventory_history" +
          where +
          " ORDER BY at DESC,id DESC LIMIT ? OFFSET ?",
      )
      .bind(...values, pageSize, (page - 1) * pageSize)
      .all();
    const staff=(await db().prepare("SELECT DISTINCT actor FROM inventory_history ORDER BY actor LIMIT 100").all<{actor:string}>()).results.map((row)=>row.actor);
    return json({ rows: rows.results, total, page, pageSize, staff });
  }
  const refreshed = Date.now();
  const profile =
    desk && who ? (await getStaffIdentity())?.email.split("@")[0] : undefined;
  if (board && who) {
    const base = {
      ...m,
      role: who,
      profile,
      refreshed,
      revision,
      demo: isDemo(),
      staff: [],
      events: [],
      popularity: {},
      orders: [],
    };
    if (!canOrder(who)) return json(base);
    const mode = Number(isDemo());
    const cursor = Number(params.get("after"));
    // Display by business timestamp, but keep insertion order for notifications.
    const recent = await db()
      .prepare(
        "SELECT (SELECT max(rowid) FROM orders) AS seq, body FROM orders WHERE json_extract(body,'$.demo')=? ORDER BY created DESC,rowid DESC LIMIT 8",
      )
      .bind(mode)
      .all<{ seq: number; body: string }>();
    const orders = recent.results.map(({ body }) => {
      const {
        id,
        name,
        created,
        total,
        status,
        method,
        deliveryDate,
        slotLabel,
        lines,
        demo,
      } = JSON.parse(body);
      return {
        id,
        name,
        created,
        total,
        status,
        method,
        deliveryDate,
        slotLabel,
        lines,
        demo,
      };
    });
    const notices =
      params.has("after") && Number.isSafeInteger(cursor) && cursor >= 0
        ? (
            await db()
              .prepare(
                "SELECT rowid AS seq,id,created,json_extract(body,'$.total') AS total FROM orders WHERE rowid>? AND json_extract(body,'$.demo')=? ORDER BY rowid LIMIT 100",
              )
              .bind(cursor, mode)
              .all<{ seq: number }>()
          ).results
        : [];
    return json({
      ...base,
      orders,
      notices,
      cursor: notices.at(-1)?.seq ?? recent.results[0]?.seq ?? 0,
      overview: canReport(who)
        ? await overview(db(), isDemo(), refreshed)
        : undefined,
    });
  }
  const detail = params.get("detail");
  const view = params.get("view");
  const orders =
    desk &&
    (!view || ["orders", "payments", "customers"].includes(view)) &&
    canOrder(who)
      ? (
          await db()
            .prepare(
              detail
                ? "SELECT body FROM orders WHERE id=?"
                : "SELECT body FROM orders ORDER BY created DESC LIMIT 500",
            )
            .bind(...(detail ? [detail] : []))
            .all<{ body: string }>()
        ).results.map((r) => {
          const { key, url, link, ...safe } = JSON.parse(r.body);
          return safe;
        })
      : [];
  const staff =
    desk && (!view || view === "staff") && who === "Owner"
      ? (await db().prepare("SELECT * FROM staff").all()).results
      : [];
  const events =
    desk && (!view || view === "activity-logs") && canReport(who)
      ? (
          await db()
            .prepare("SELECT * FROM events ORDER BY id DESC LIMIT 150")
            .all()
        ).results
      : [];
  const popular = desk
    ? { results: [] }
    : await db()
        .prepare(
          "SELECT json_extract(j.value,'$.id') AS item,SUM(json_extract(j.value,'$.kg')) AS sold FROM orders o,json_each(o.body,'$.lines') j WHERE json_extract(o.body,'$.status') IN ('Paid','Accepted','Packed','Dispatched','Delivered') AND json_extract(o.body,'$.demo')=? GROUP BY item",
        )
        .bind(Number(isDemo()))
        .all<{ item: string; sold: number }>();
  const publicSettings = { ...m.settings };
  if (!desk || !who) {
    delete publicSettings.contact;
    delete publicSettings.whatsapp;
    delete publicSettings.instagram;
    delete publicSettings.location;
  }
  return json({
    ...m,
    settings: publicSettings,
    calendar: desk && view ? [] : await options(m),
    revision,
    profile,
    // A changing server clock would invalidate every unchanged storefront poll.
    refreshed: desk ? refreshed : undefined,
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
    try { await activateDuePrices(db(), Date.now()); } catch { return fail("Scheduled prices could not be reconciled. Try again shortly.", 503); }
    if (["schedule-prices", "edit-price-schedule", "cancel-price-schedule"].includes(String(action))) {
      const who = await role();
      if (!["Owner", "Manager", "Inventory"].includes(who)) return fail("Pricing access required", 403);
      const identity = (await getStaffIdentity())?.email || "Staff";
      const now = Date.now();
      if (action === "schedule-prices") {
        const request = z.object({ action:z.literal("schedule-prices"), effectiveDate:z.string(), effectiveTime:z.string(), timezone:z.literal("Asia/Kolkata").optional(), reason:z.string().trim().max(300).optional(), schedules:z.array(z.object({productId:z.string().regex(/^[a-z0-9-]{1,50}$/),price:z.number().int().min(1).max(100000)})).min(1).max(40) }).parse(input);
        const effectiveAt = parseIstDateTime(request.effectiveDate, request.effectiveTime);
        if (effectiveAt <= now) return fail("Scheduled pricing must start in the future.");
        if (new Set(request.schedules.map((item)=>item.productId)).size !== request.schedules.length) return fail("Each product can appear only once in a schedule batch.");
        const { m } = await read();
        const statements = [];
        for (const item of request.schedules) {
          const product = m.products.find((candidate)=>candidate.id===item.productId);
          if (!product || !product.visible || product.archived || (m.catalogueDrafts||[]).some((draft)=>draft.id===item.productId)) return fail(`Product ${item.productId} is not a published product.`);
          const prior = await db().prepare("SELECT new_price AS price FROM price_schedules WHERE product_id=? AND status='pending' AND effective_at<? ORDER BY effective_at DESC,created_at DESC,id DESC LIMIT 1").bind(item.productId,effectiveAt).first<{price:number}>();
          const downstream = await db().prepare("SELECT id,new_price AS newPrice,effective_at AS effectiveAt FROM price_schedules WHERE product_id=? AND status='pending' AND effective_at>=? ORDER BY effective_at,created_at,id").bind(item.productId,effectiveAt).all<{id:string;newPrice:number;effectiveAt:number}>();
          if(downstream.results.some((entry)=>entry.effectiveAt===effectiveAt))return fail(`${product.name} already has a pending schedule at this time. Edit or cancel that schedule first.`,409);
          const basePrice = prior?.price ?? product.price;
          if (basePrice === item.price) return fail(`${product.name} already has that effective price.`);
          const id = crypto.randomUUID();
          statements.push(db().prepare("INSERT INTO price_schedules (id,product_id,product_name,base_price,new_price,effective_at,status,created_by,created_role,created_at,updated_at,reason) VALUES (?,?,?,?,?,?,'pending',?,?,?,?,?)").bind(id,product.id,product.name,basePrice,item.price,effectiveAt,identity,who,now,now,request.reason || null));
          let nextBase=item.price;
          for(const entry of downstream.results){statements.push(db().prepare("UPDATE price_schedules SET base_price=?,updated_at=? WHERE id=? AND status='pending'").bind(nextBase,now,entry.id));nextBase=entry.newPrice;}
        }
        statements.push(await audit(`Scheduled ${request.schedules.length} price update(s) for ${request.effectiveDate} ${request.effectiveTime} IST`));
        await db().batch(statements);
        return json({ ok:true, effectiveAt, timezone:"Asia/Kolkata", count:request.schedules.length });
      }
      const id = z.string().uuid().parse(input.id);
      if (action === "cancel-price-schedule") {
        const target=await db().prepare("SELECT product_id AS productId,product_name AS productName,base_price AS basePrice,effective_at AS effectiveAt,updated_at AS updatedAt FROM price_schedules WHERE id=? AND status='pending'").bind(id).first<{productId:string;productName:string;basePrice:number;effectiveAt:number;updatedAt:number}>();
        if(!target)return fail("Only a pending schedule can be cancelled.",409);
        const prior=await db().prepare("SELECT new_price AS price FROM price_schedules WHERE product_id=? AND status='pending' AND id!=? AND effective_at<? ORDER BY effective_at DESC,created_at DESC,id DESC LIMIT 1").bind(target.productId,id,target.effectiveAt).first<{price:number}>();
        const downstream=await db().prepare("SELECT id,new_price AS newPrice FROM price_schedules WHERE product_id=? AND status='pending' AND id!=? AND effective_at>? ORDER BY effective_at,created_at,id").bind(target.productId,id,target.effectiveAt).all<{id:string;newPrice:number}>();
        const operationAt=Math.max(now,target.updatedAt+1);
        const statements=[db().prepare("UPDATE price_schedules SET status='cancelled',updated_at=? WHERE id=? AND status='pending' AND updated_at=?").bind(operationAt,id,target.updatedAt)];
        let nextBase=prior?.price??target.basePrice;
        for(const entry of downstream.results){statements.push(db().prepare("UPDATE price_schedules SET base_price=?,updated_at=? WHERE id=? AND status='pending' AND EXISTS (SELECT 1 FROM price_schedules WHERE id=? AND status='cancelled' AND updated_at=?)").bind(nextBase,operationAt,entry.id,id,operationAt));nextBase=entry.newPrice;}
        statements.push(db().prepare("INSERT INTO events(at,actor,detail) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM price_schedules WHERE id=? AND status='cancelled' AND updated_at=?)").bind(operationAt,identity,`Cancelled scheduled price · ${id}`,id,operationAt));
        const result=await db().batch(statements);
        if(!result[0]?.meta.changes)return fail("Schedule changed while cancelling. Refresh and try again.",409);
        return json({ok:true});
      }
      const request = z.object({action:z.literal("edit-price-schedule"),id:z.string().uuid(),price:z.number().int().min(1).max(100000),effectiveDate:z.string(),effectiveTime:z.string(),timezone:z.literal("Asia/Kolkata").optional(),reason:z.string().trim().max(300).optional()}).parse(input);
      const effectiveAt = parseIstDateTime(request.effectiveDate,request.effectiveTime);
      if (effectiveAt <= now) return fail("Scheduled pricing must start in the future.");
      const current = await db().prepare("SELECT product_id AS productId,product_name AS productName,updated_at AS updatedAt FROM price_schedules WHERE id=? AND status='pending'").bind(id).first<{productId:string;productName:string;updatedAt:number}>();
      if (!current) return fail("Only a pending schedule can be edited.",409);
      const {m}=await read(); const product=m.products.find((item)=>item.id===current.productId);
      if (!product || !product.visible || product.archived) return fail("Product is no longer a published product.",409);
      const prior=await db().prepare("SELECT new_price AS price FROM price_schedules WHERE product_id=? AND status='pending' AND id!=? AND effective_at<? ORDER BY effective_at DESC,created_at DESC,id DESC LIMIT 1").bind(current.productId,id,effectiveAt).first<{price:number}>();
      const downstream=await db().prepare("SELECT id,new_price AS newPrice,effective_at AS effectiveAt FROM price_schedules WHERE product_id=? AND status='pending' AND id!=? AND effective_at>=? ORDER BY effective_at,created_at,id").bind(current.productId,id,effectiveAt).all<{id:string;newPrice:number;effectiveAt:number}>();
      if(downstream.results.some((entry)=>entry.effectiveAt===effectiveAt))return fail("Another pending schedule already uses this product and time.",409);
      const basePrice=prior?.price??product.price;
      if(basePrice===request.price)return fail("Scheduled price must differ from its expected current price.");
      const operationAt=Math.max(now,current.updatedAt+1);
      const statements=[db().prepare("UPDATE price_schedules SET base_price=?,new_price=?,effective_at=?,updated_at=?,reason=?,failure=NULL WHERE id=? AND status='pending' AND updated_at=?").bind(basePrice,request.price,effectiveAt,operationAt,request.reason||null,id,current.updatedAt)];
      let nextBase=request.price;
      for(const entry of downstream.results){statements.push(db().prepare("UPDATE price_schedules SET base_price=?,updated_at=? WHERE id=? AND status='pending' AND EXISTS (SELECT 1 FROM price_schedules WHERE id=? AND status='pending' AND updated_at=?)").bind(nextBase,operationAt,entry.id,id,operationAt));nextBase=entry.newPrice;}
      const results=await db().batch(statements);
      if(!results[0]?.meta.changes)return fail("Schedule changed while editing. Refresh and try again.",409);
      await (await audit(`Edited scheduled price · ${current.productName} · ${id}`)).run();
      return json({ok:true,effectiveAt,timezone:"Asia/Kolkata"});
    }
    if (action === "bulk-adjust-stock") {
      const who = await role();
      if (!["Owner","Manager","Inventory"].includes(who)) return fail("Inventory access required",403);
      const request=z.object({action:z.literal("bulk-adjust-stock"),batchId:z.string().uuid(),operation:stockOperation,reason:stockReason,note:z.string().trim().max(300).optional(),revision:z.number().int(),changes:z.array(z.object({productId:z.string().regex(/^[a-z0-9-]{1,50}$/),quantity:z.number().int().min(0).max(100000)})).min(1).max(200)}).parse(input);
      if(new Set(request.changes.map((item)=>item.productId)).size!==request.changes.length)return fail("Each product can appear only once in a stock batch.");
      if(request.operation!=="set"&&request.changes.some((item)=>item.quantity<1))return fail("Stock adjustments must be at least 1 kg.");
      const count=await db().prepare("SELECT COUNT(*) AS count FROM inventory_history WHERE id LIKE ?").bind(`${request.batchId}-%`).first<number>("count")||0;
      if(count===request.changes.length)return json({ok:true,duplicate:true});
      if(count)return fail("A partial stock batch was found; contact an Owner before retrying.",409);
      const {m,revision}=await read();
      if(request.revision!==revision)return fail("Inventory changed. Refresh before applying this batch.",409);
      const actor=(await getStaffIdentity())?.email||"Staff";
      const movements=[];
      let changedCount=0;
      for(const change of request.changes){
        const product=m.products.find((item)=>item.id===change.productId);
        if(!product||product.archived)return fail(`Product ${change.productId} is unavailable or archived.`,409);
        let next:number;
        try{next=adjustedStock(product.stock,change.quantity,request.operation);}catch(error){return fail(`${product.name}: ${(error as Error).message}`);}
        const previous=product.stock;
        const at=Date.now();
        if(next!==previous){product.stock=next;product.updatedAt=at;changedCount++;}
        movements.push(movement({id:`${request.batchId}-${product.id}`,productId:product.id,productName:product.name,previous,next,type:"bulk_adjustment",reason:request.reason,actor,at,note:request.note}));
      }
      if(!movements.length)return json({ok:true,unchanged:true});
      if(changedCount)m.updated=Date.now();
      await db().batch([...(changedCount?[save(m,revision)]:[]),...movements,await audit(`Bulk stock ${request.operation} · ${changedCount} changed of ${movements.length} products · ${request.reason}`)]);
      return json({ok:true,changed:changedCount});
    }
      if (
  (action === "checkout" || action === "simulate") &&
  (ordersPaused(req) || (action === "simulate" && (await read()).m.catalogueDemo))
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
      if (m.catalogueDemo) return fail("Catalogue demonstration only. Ordering is disabled.", 403);
      const {
        cart,
        total,
        id,
        revision: expected,
        form, deliveryDate, slotId,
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
      const slot = (await options(m))
        .find((day) => day.date === deliveryDate)
        ?.slots.find((t) => t.id === slotId);
      if (m.settings.schedule?.enabled && (!slot || slot.reason))
        return fail(
          slot?.reason || "Select a valid delivery date and slot.",
          409,
        );
      if (form)
        customer.address = [
          form.house,
          form.street,
          form.landmark,
          form.locality,
          form.city,
          form.state,
        ]
          .filter(Boolean)
          .join(", ");
      const at = Date.now();
      const movements = bill.lines.map((line) => {
        const product = m.products.find((p) => p.id === line.id)!;
        const previous = product.stock;
        product.stock -= line.kg;
        product.updatedAt = at;
        return movement({
          productId: product.id,
          productName: line.name,
          previous,
          next: product.stock,
          type: "reservation",
          reason: "order_reservation",
          actor: "Customer",
          orderId: id,
          at,
        });
      });
      const o: Order = {
        ...customer,
        ...bill,
        business: form?.business,
        ...(slot ? { deliveryDate, slotId, slotLabel: slot.label } : {}),
        id,
        status: customer.method === "COD" ? "Accepted" : "Pending",
        expires: Date.now() + (m.settings.hold || 10) * 60000,
        eta: m.settings.eta || "",
        created: at,
        demo: isDemo(),
      };
      await db().batch([
        save(m, revision),
        db()
          .prepare("INSERT INTO orders VALUES(?,?,?)")
          .bind(id, o.created, JSON.stringify(o)),
        ...movements,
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
    if (action === "archive" && who !== "Owner")
      return fail("Owner access required", 403);
    if (action === "adjust-stock") {
      const adjustment = z
        .object({
          action: z.literal("adjust-stock"),
          id: z.string().regex(/^[a-z0-9-]{1,50}$/),
          movementId: z.string().uuid(),
          operation: stockOperation,
          quantity: z.number().int().min(0).max(100000),
          reason: stockReason,
          note: z.string().trim().max(300).optional(),
          revision: z.number().int(),
        })
        .parse(input);
      const duplicate = await db()
        .prepare("SELECT id FROM inventory_history WHERE id=?")
        .bind(adjustment.movementId)
        .first<string>("id");
      if (duplicate) return json({ ok: true, duplicate: true });
      if (adjustment.revision !== revision)
        return fail("Inventory changed. Refresh before adjusting stock.", 409);
      const product = m.products.find((p) => p.id === adjustment.id);
      if (!product) return fail("Product unavailable", 404);
      let next: number;
      try {
        next = adjustedStock(
          product.stock,
          adjustment.quantity,
          adjustment.operation,
        );
      } catch (e) {
        return fail((e as Error).message);
      }
      if (next === product.stock) return json({ ok: true, unchanged: true });
      const previous = product.stock;
      product.stock = next;
      m.updated = Date.now();
      product.updatedAt = m.updated;
      const actor = (await getStaffIdentity())?.email || "Staff";
      await db().batch([
        save(m, revision),
        movement({
          id: adjustment.movementId,
          productId: product.id,
          productName: product.name,
          previous,
          next,
          type: "adjustment",
          reason: adjustment.reason,
          actor,
          at: m.updated,
          note: adjustment.note,
        }),
        await audit(
          `Stock ${adjustment.operation} · ${product.name} · ${previous} → ${next} kg`,
        ),
      ]);
      return json({ ok: true });
    }
    if (input.revision !== revision)
      return fail("Inventory changed. Reopen the editor.", 409);
    let note = "Updated shop settings";
    const movements = [];
    const imageAssets = [];
    const prices = [];
    if (action === "category" && ["Owner", "Manager"].includes(who)) {
      const item = categorySchema.parse(input.category);
      const list = m.categories || [];
      const previous = list.find((entry) => entry.id === item.id);
      if (previous) item.slug = previous.slug;
      const oldImage = previous?.image;
      const newImage = item.image;
      if (newImage && newImage !== oldImage) {
        const assetId = imageId(newImage);
        if (assetId) {
          const asset = await db().prepare("SELECT status,cleanup_locked AS cleanupLocked FROM product_images WHERE id=?").bind(assetId).first<{ status: string; cleanupLocked: number }>();
          if (!asset || asset.status === "retired" || asset.cleanupLocked) return fail("Upload this category image again before saving.", 409);
          imageAssets.push(db().prepare("UPDATE product_images SET status='attached',product_id=? WHERE id=? AND cleanup_locked=0").bind("category-" + item.id, assetId));
        }
      }
      if (oldImage && oldImage !== newImage) {
        const assetId = imageId(oldImage);
        if (assetId) imageAssets.push(db().prepare(
          `UPDATE product_images SET status='retired',product_id=NULL,eligible_after=?
           WHERE id=? AND status='attached' AND cleanup_locked=0
             AND NOT EXISTS (SELECT 1 FROM catalog c WHERE instr(c.body, '/api/image?id=' || product_images.id)>0)
             AND NOT EXISTS (SELECT 1 FROM orders o WHERE instr(o.body, '/api/image?id=' || product_images.id)>0)`,
        ).bind(Date.now() + cleanupGraceDays(env.IMAGE_CLEANUP_GRACE_DAYS) * 86400000, assetId));
      }
      m.categories = previous ? list.map((entry) => entry.id === item.id ? item : entry) : [...list, item];
      if (previous && previous.name !== item.name)
        m.products = m.products.map((product) => product.categoryId === item.id ? { ...product, category: item.name } : product);
      note = `${previous ? "Updated" : "Created"} category ${item.name}`;
    } else if (action === "category-order" && ["Owner", "Manager"].includes(who)) {
      const ids = z.array(z.string().regex(/^[a-z0-9-]{1,50}$/)).max(500).parse(input.ids);
      const list = m.categories || [];
      if (ids.length !== list.length || new Set(ids).size !== ids.length || ids.some((id) => !list.some((item) => item.id === id)))
        return fail("Refresh categories before changing their order.", 409);
      m.categories = list.map((item) => ({ ...item, displayOrder: ids.indexOf(item.id) }));
      note = "Reordered product categories";
    } else if (action === "product" || action === "bulk") {
      const draftId = action === "product" && typeof input.draftId === "string" ? input.draftId : "";
      if (draftId && !["Owner", "Manager"].includes(who)) return fail("Owner or Manager access required to publish a catalogue draft", 403);
      const items = z
        .array(flower)
        .min(1)
        .max(200)
        .parse(action === "product" ? [input.product] : input.products);
      if (new Set(items.map((p) => p.id)).size !== items.length)
        return fail("A product can only be updated once per save.");
      const changes: string[] = [];
      const actor = (await getStaffIdentity())?.email || "Staff";
      for (const p of items) {
        const i = m.products.findIndex((x) => x.id === p.id),
          old = m.products[i];
        if (m.catalogueDemo && old?.availability === "preorder" && p.availability !== "preorder")
          return fail("Keep enquiry-only items on preorder during the demonstration.", 409);
        if (draftId && (draftId !== p.id || !(m.catalogueDrafts || []).some((entry) => entry.id === draftId)))
          return fail("Catalogue draft unavailable. Refresh and try again.", 409);
        if (p.categoryId) {
          const selectedCategory = (m.categories || []).find((entry) => entry.id === p.categoryId);
          if (!selectedCategory) return fail("Select an existing product category.");
          p.category = selectedCategory.name;
        }
        if (
          who === "Inventory" &&
          (!old ||
            [
              "name",
              "tamilName",
              "description",
              "category",
              "categoryId",
              "image",
              "images",
              "original",
              "archived",
              "visible",
              "availability",
              "min",
              "max",
              "low",
            ].some(
              (k) =>
                JSON.stringify(old[k as keyof typeof old]) !==
                JSON.stringify(p[k as keyof typeof p]),
            ))
        )
          return fail("Inventory access only", 403);
        if (p.original && p.original < p.price)
          return fail("Original price must cover current price.");
        p.archived = old?.archived ?? false;
        p.updatedAt = Date.now();
        p.created = old?.created || Date.now();
        p.day = day();
        p.previous = old?.day === day() ? old.previous : old?.price;
        const oldImages = new Set([old?.image, ...(old?.images || [])].filter(Boolean));
        const nextImages = new Set([p.image, ...(p.images || [])].filter(Boolean));
        for (const reference of nextImages) {
          const assetId = imageId(reference);
          if (assetId && !oldImages.has(reference)) {
            const asset = await db()
              .prepare("SELECT status,cleanup_locked AS cleanupLocked FROM product_images WHERE id=?")
              .bind(assetId)
              .first<{ status: string; cleanupLocked: number }>();
            if (!asset || asset.status === "retired" || asset.cleanupLocked)
              return fail("Upload this product image again before saving.", 409);
          }
          if (assetId)
            imageAssets.push(
              db()
                .prepare("UPDATE product_images SET status='attached',product_id=? WHERE id=? AND status!='attached' AND cleanup_locked=0")
                .bind(p.id, assetId),
            );
        }
        const removedImages = [...oldImages].filter((reference) => !nextImages.has(reference));
        for (const reference of removedImages) {
          const assetId = imageId(reference);
          if (assetId)
            imageAssets.push(
              db()
                .prepare(
                  `UPDATE product_images SET status='retired',product_id=NULL,eligible_after=?
                   WHERE id=? AND status='attached' AND cleanup_locked=0
                     AND NOT EXISTS (SELECT 1 FROM catalog c WHERE instr(c.body, '/api/image?id=' || product_images.id)>0)
                     AND NOT EXISTS (SELECT 1 FROM orders o WHERE instr(o.body, '/api/image?id=' || product_images.id)>0)`,
                )
                .bind(Date.now() + cleanupGraceDays(env.IMAGE_CLEANUP_GRACE_DAYS) * 86400000, assetId),
            );
        }
        if (removedImages.length || [...nextImages].some((reference) => !oldImages.has(reference))) {
          const operation =
            removedImages.length && ![...nextImages].some((reference) => imageId(reference))
              ? "removed"
              : oldImages.size
                ? "replaced"
            : "uploaded";
          imageAssets.push(
            await audit(`Product image ${operation} · ${p.id} · ${p.name}`),
          );
        }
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
        if (old && old.price !== p.price) {
          const at = Date.now();
          const source=action === "product" ? "product_editor" : input.source === "daily_inventory" ? "daily_inventory" : input.source === "bulk_price_adjustment" ? "bulk_price_adjustment" : "bulk_update";
          prices.push(db().prepare("INSERT INTO product_price_history (id,product_id,product_name,previous_price,new_price,difference,percentage,previous_stock,new_stock,actor,role,source,at,reason) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),p.id,p.name,old.price,p.price,p.price-old.price,old.price ? (p.price-old.price)*100/old.price : 0,old.stock,p.stock,actor,who,source,at,typeof input.reason === "string" ? input.reason.slice(0,300) : null));
        }
        if (i < 0) m.products.push(p);
        else m.products[i] = p;
        if (draftId) m.catalogueDrafts = (m.catalogueDrafts || []).filter((entry) => entry.id !== draftId);
        const previousStock = old?.stock ?? 0;
        if (!old || previousStock !== p.stock)
          movements.push(
            movement({
              productId: p.id,
              productName: p.name,
              previous: previousStock,
              next: p.stock,
              type: old ? "product_update" : "product_created",
              reason: old ? "manual_correction" : "product_created",
              actor,
              at: Date.now(),
              note: old ? "Stock changed while editing product" : undefined,
            }),
          );
      }
      note = changes.join(" | ") || "Published inventory";
    } else if (action === "archive") {
      const request = z
        .object({
          id: z.string().regex(/^[a-z0-9-]{1,50}$/),
          archived: z.boolean(),
        })
        .parse(input);
      const product = m.products.find((p) => p.id === request.id);
      if (!product) return fail("Product unavailable", 404);
      product.archived = request.archived;
      product.updatedAt = Date.now();
      note = `${request.archived ? "Archived" : "Restored"} product ${product.name}`;
    } else if (action === "business-info") {
      if (who !== "Owner") return fail("Owner access required", 403);
      m.settings.businessInfo = businessInformationSchema.parse(input.businessInfo);
      note = "Updated public business information";
    } else if (action === "settings" && ["Owner", "Manager"].includes(who)) {
      const config = settings.parse(input.settings);
      if (m.catalogueDemo && (config.open || config.cod))
        return fail("Orders and cash on delivery must stay off during the catalogue demonstration.", 409);
      // Older forms omit businessInfo. Never reset it through a settings default.
      if (!Object.hasOwn(input.settings as object, "businessInfo"))
        config.businessInfo = m.settings.businessInfo;
      if (who !== "Owner" &&
          JSON.stringify(config.businessInfo) !== JSON.stringify(m.settings.businessInfo))
        return fail("Owner only", 403);
      if (
        who !== "Owner" &&
        ["contact", "instagram", "whatsapp", "announcement"].some(
          (k) =>
            config[k as keyof typeof config] !==
            m.settings[k as keyof typeof config],
        )
      )
        return fail("Owner only", 403);
      note =
        (config.open !== m.settings.open
          ? config.open
            ? "Opened ordering · "
            : "Paused ordering · "
          : "") +
        "Updated settings: " +
        Object.keys(config)
          .filter(
            (k) =>
              JSON.stringify(config[k as keyof typeof config]) !==
              JSON.stringify(m.settings[k as keyof typeof config]),
          )
          .join(", ");
      m.settings = config;
    } else return fail("Access denied", 403);
    m.updated = Date.now();
    await db().batch([save(m, revision), await audit(note), ...movements, ...imageAssets, ...prices]);
    return json({ ok: true });
  } catch (e) {
    if (e instanceof z.ZodError)
      return fail(
        "Check " + e.issues[0].path.join(".") + " " + e.issues[0].message,
      );
    return fail("Could not save. Refresh and check your changes.", 409);
  }
}

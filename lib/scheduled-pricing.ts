export type PriceSchedule = {
  id: string;
  productId: string;
  productName: string;
  basePrice: number;
  newPrice: number;
  effectiveAt: number;
  status: "pending" | "completed" | "cancelled" | "conflicted" | "failed";
  createdBy: string;
  createdRole: string;
  createdAt: number;
  updatedAt: number;
  activatedAt: number | null;
  reason: string | null;
  failure: string | null;
};

const IST = 330 * 60_000;

// Accepts an explicit local business date/time and converts it to an unambiguous UTC epoch.
export function parseIstDateTime(date: string, time: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
    throw new Error("Enter a valid IST date and time.");
  const local = Date.parse(`${date}T${time}:00Z`);
  if (!Number.isFinite(local) || new Date(local).toISOString().slice(0, 16) !== `${date}T${time}`)
    throw new Error("Enter a valid IST date and time.");
  return local - IST;
}

export function istFields(epoch: number) {
  const local = new Date(epoch + IST).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16), timezone: "Asia/Kolkata" as const };
}

type MarketRecord = { products: Array<Record<string, unknown>> };
type DueRow = { id: string; product_id: string; product_name: string; base_price: number; new_price: number; effective_at: number; created_by: string; created_role: string; reason: string | null };

/** Activates overdue prices without touching stock, reservations, orders, or publication fields. */
export async function activateDuePrices(database: D1Database, now: number, limit = 100) {
  let completed = 0, conflicted = 0, failed = 0, retried = 0;
  const due = await database.prepare("SELECT id,product_id,product_name,base_price,new_price,effective_at,created_by,created_role,reason FROM price_schedules WHERE status='pending' AND effective_at<=? ORDER BY effective_at ASC,created_at ASC,id ASC LIMIT ?").bind(now, Math.max(1, Math.min(500, limit))).all<DueRow>();
  for (const schedule of due.results) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const row = await database.prepare("SELECT body,revision FROM catalog WHERE id=1").first<{body:string;revision:number}>();
      if (!row) break;
      let market: MarketRecord;
      try { market = JSON.parse(row.body) as MarketRecord; } catch {
        const result=await database.prepare("UPDATE price_schedules SET status='failed',updated_at=?,failure='Catalogue JSON could not be parsed.' WHERE id=? AND status='pending' AND EXISTS (SELECT 1 FROM catalog WHERE id=1 AND revision=?)").bind(now,schedule.id,row.revision).run();
        if(result.meta.changes)failed++;
        break;
      }
      const product = market.products.find((item) => item.id === schedule.product_id);
      if (!product || product.price !== schedule.base_price) {
        const changed = await database.prepare("UPDATE price_schedules SET status='conflicted',updated_at=?,failure=? WHERE id=? AND status='pending' AND EXISTS (SELECT 1 FROM catalog WHERE id=1 AND revision=?)")
          .bind(now, product ? "Current price changed after this schedule was created." : "Product is no longer in the published catalogue.", schedule.id, row.revision).run();
        if (changed.meta.changes) {
          await database.prepare("INSERT INTO events(at,actor,detail) SELECT ?, 'System', ? WHERE EXISTS (SELECT 1 FROM price_schedules WHERE id=? AND status='conflicted' AND updated_at=?)")
            .bind(now, `Scheduled price conflicted · ${schedule.product_name} · ${schedule.id}`, schedule.id, now).run();
          conflicted++;
          break;
        }
        retried++;
        continue;
      }
      if (product.archived || product.visible !== true) {
        const statements=await Promise.all([
          database.prepare("UPDATE price_schedules SET status='conflicted',updated_at=?,failure=? WHERE id=? AND status='pending' AND EXISTS (SELECT 1 FROM catalog WHERE id=1 AND revision=?)").bind(now,"Product is hidden or archived; scheduled pricing does not publish or restore products.",schedule.id,row.revision),
          database.prepare("INSERT INTO events(at,actor,detail) SELECT ?, 'System', ? WHERE EXISTS (SELECT 1 FROM price_schedules WHERE id=? AND status='conflicted' AND updated_at=?)").bind(now,`Scheduled price conflicted · ${schedule.product_name} · ${schedule.id}`,schedule.id,now),
        ]);
        const changed=await database.batch(statements);
        if (changed[0]?.meta.changes) conflicted++;
        break;
      }
      product.price = schedule.new_price;
      product.updatedAt = now;
      const body = JSON.stringify(market);
      const result = await database.batch([
        database.prepare("UPDATE catalog SET body=?,revision=revision+1 WHERE id=1 AND revision=? AND EXISTS (SELECT 1 FROM price_schedules WHERE id=? AND status='pending')").bind(body, row.revision, schedule.id),
        database.prepare("INSERT INTO product_price_history (id,product_id,product_name,previous_price,new_price,difference,percentage,previous_stock,new_stock,actor,role,source,at,reason) SELECT ?,?,?,?,?,?,?,?,?,?,?, 'scheduled_pricing',?,? WHERE EXISTS (SELECT 1 FROM catalog WHERE id=1 AND revision=?) AND EXISTS (SELECT 1 FROM price_schedules WHERE id=? AND status='pending')").bind(crypto.randomUUID(),schedule.product_id,schedule.product_name,schedule.base_price,schedule.new_price,schedule.new_price-schedule.base_price,(schedule.new_price-schedule.base_price)*100/schedule.base_price,null,null,schedule.created_by,schedule.created_role,now,schedule.reason,row.revision+1,schedule.id),
        database.prepare("UPDATE price_schedules SET status='completed',updated_at=?,activated_at=?,failure=NULL WHERE id=? AND status='pending' AND EXISTS (SELECT 1 FROM catalog WHERE id=1 AND revision=?)").bind(now,now,schedule.id,row.revision+1),
        database.prepare("INSERT INTO events(at,actor,detail) SELECT ?, 'System', ? WHERE EXISTS (SELECT 1 FROM price_schedules WHERE id=? AND status='completed' AND activated_at=?)").bind(now,`Scheduled price activated · ${schedule.product_name} · ₹${schedule.base_price} → ₹${schedule.new_price} / kg`,schedule.id,now),
      ]);
      if ((result[0]?.meta.changes || 0) && (result[2]?.meta.changes || 0)) { completed++; break; }
      retried++;
    }
  }
  return { completed, conflicted, failed, retried };
}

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
type DueRow = {
  id: string; product_id: string; product_name: string; base_price: number; new_price: number;
  effective_at: number; updated_at: number; created_by: string; created_role: string;
  reason: string | null; body: string; revision: number;
};

// Check the schedule snapshot as well as the catalogue. A delayed predecessor must
// finish before its successor can be evaluated, even after retry exhaustion.
const eligible = `s.id=? AND s.status='pending' AND s.effective_at<=?
  AND NOT EXISTS (SELECT 1 FROM price_schedules p WHERE p.product_id=s.product_id
    AND p.status='pending' AND p.effective_at<s.effective_at)`;
const unchanged = `EXISTS (SELECT 1 FROM price_schedules s JOIN catalog c ON c.id=1
  WHERE ${eligible} AND c.revision=? AND s.updated_at=? AND s.product_id=?
    AND s.effective_at=? AND s.base_price=? AND s.new_price=? AND s.reason IS ?)`;

/** Each batch is one D1 transaction. Only stale snapshots are retried here. */
export async function activateDuePrices(database: D1Database, now: number, limit = 100) {
  let completed = 0, conflicted = 0, failed = 0, retried = 0;
  const due = await database.prepare(`SELECT id FROM price_schedules
    WHERE status='pending' AND effective_at<=? ORDER BY effective_at,created_at,id LIMIT ?`)
    .bind(now, Math.max(1, Math.min(500, limit))).all<{ id: string }>();

  for (const { id } of due.results) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const row = await database.prepare(`SELECT s.*,c.body,c.revision FROM price_schedules s
        JOIN catalog c ON c.id=1 WHERE ${eligible}`).bind(id, now).first<DueRow>();
      if (!row) break;
      const snapshot = [id, now, row.revision, row.updated_at, row.product_id,
        row.effective_at, row.base_price, row.new_price, row.reason];
      let market: MarketRecord | undefined;
      try { market = JSON.parse(row.body); } catch { /* Record invalid data below. */ }
      const valid = Array.isArray(market?.products);
      const product = valid && market?.products.find(item => item.id === row.product_id);
      const failure = !valid ? "Catalogue JSON could not be parsed."
        : !product ? "Product is no longer in the published catalogue."
        : product.price !== row.base_price ? "Current price changed after this schedule was created."
        : product.archived || product.visible !== true ? "Product is hidden or archived; scheduled pricing does not publish or restore products."
        : null;

      if (!product || failure) {
        const status = valid ? "conflicted" : "failed";
        // Both statements see the same guard. Inserting an event cannot change it.
        const result = await database.batch([
          database.prepare(`INSERT INTO events(at,actor,detail) SELECT ?, 'System', ? WHERE ${unchanged}`)
            .bind(now, `Scheduled price ${status} · ${row.product_name} · ${id}`, ...snapshot),
          database.prepare(`UPDATE price_schedules SET status=?,updated_at=?,failure=? WHERE id=? AND ${unchanged}`)
            .bind(status, now, failure, id, ...snapshot),
        ]);
        if (result[1].meta.changes) {
          if (valid) conflicted++;
          else failed++;
          break;
        }
      } else {
        product.price = row.new_price;
        product.updatedAt = now;
        const delta = row.new_price - row.base_price;
        // The guarded insert claims this attempt inside the transaction. Its fresh
        // primary key cannot be supplied by a competing revision or same-clock run.
        const historyId = crypto.randomUUID();
        const claimed = "EXISTS (SELECT 1 FROM product_price_history WHERE id=?)";
        const result = await database.batch([
          database.prepare(`INSERT INTO product_price_history
            (id,product_id,product_name,previous_price,new_price,difference,percentage,
             previous_stock,new_stock,actor,role,source,at,reason)
            SELECT ?,?,?,?,?,?,?,NULL,NULL,?,?,'scheduled_pricing',?,? WHERE ${unchanged}`)
            .bind(historyId, row.product_id, row.product_name, row.base_price, row.new_price,
              delta, delta * 100 / row.base_price, row.created_by, row.created_role, now, row.reason, ...snapshot),
          database.prepare(`UPDATE catalog SET body=?,revision=revision+1 WHERE id=1 AND ${claimed}`)
            .bind(JSON.stringify(market), historyId),
          // A skipped catalogue update must abort the entire claim via status NOT NULL.
          database.prepare(`UPDATE price_schedules SET status=CASE WHEN EXISTS
            (SELECT 1 FROM catalog WHERE id=1 AND revision=?) THEN 'completed' ELSE NULL END,
            updated_at=?,activated_at=?,failure=NULL WHERE id=? AND ${claimed}`)
            .bind(row.revision + 1, now, now, id, historyId),
          database.prepare(`INSERT INTO events(at,actor,detail) SELECT ?, 'System', ? WHERE ${claimed}`)
            .bind(now, `Scheduled price activated · ${row.product_name} · ₹${row.base_price} → ₹${row.new_price} / kg`, historyId),
        ]);
        if (result[1].meta.changes) { completed++; break; }
      }
      retried++;
    }
  }
  return { completed, conflicted, failed, retried };
}

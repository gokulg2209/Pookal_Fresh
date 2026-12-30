import {
  period,
  ist,
  midnight,
  DAY,
  type Report,
  type Overview,
} from "@/lib/dashboard";
import { stages, type Market } from "@/lib/market";
// The only COD payment confirmation is the Delivered transition.
const status = "json_extract(o.body,'$.status')";
const cod = "coalesce(json_extract(o.body,'$.method'),'Online')='COD'";
const paid =
  status +
  " IN (" +
  stages.map((x) => "'" + x + "'").join(",") +
  ") AND (NOT (" +
  cod +
  ") OR " +
  status +
  "='Delivered')";
const amount =
  "CASE WHEN " + paid + " THEN json_extract(o.body,'$.total') ELSE 0 END";
const mode = "json_extract(o.body,'$.demo')=?";
export async function overview(db: D1Database, demo: boolean, at: number) {
  const start = midnight(ist(at));
  return db
    .prepare(
      `SELECT count(*) FILTER (WHERE created>=? AND created<?) today,
 coalesce(sum(${amount}) FILTER (WHERE created>=? AND created<?),0) revenue,
 coalesce(sum(${amount}),0) AS "all",
 count(*) FILTER (WHERE ${status} IN ('Pending','Paid','Accepted')) pending,
 count(*) FILTER (WHERE ${status}='Pending' OR (${cod} AND ${status} IN ('Accepted','Packed','Dispatched'))) payments,
 count(*) FILTER (WHERE ${status}='Packed') ready,
 count(*) FILTER (WHERE ${status}='Delivered') completed,
 count(*) FILTER (WHERE ${status}='Cancelled') cancelled
 FROM orders o WHERE ${mode}`,
    )
    .bind(start, start + DAY, start, start + DAY, Number(demo))
    .first<Overview>();
}
export async function report(
  db: D1Database,
  demo: boolean,
  market: Market,
  range: ReturnType<typeof period>,
): Promise<Report> {
  const { start, end, previous, days } = range;
  const filter = "o.created>=? AND o.created<? AND " + mode;
  const rows = await db
    .prepare(
      `SELECT (o.created+19800000)/86400000 AS bucket, ${status} status,count(*) qty,sum(${amount}) revenue FROM orders o WHERE ${filter} GROUP BY bucket,status`,
    )
    .bind(previous, end, Number(demo))
    .all<{ bucket: number; status: string; qty: number; revenue: number }>();
  const series = Array.from({ length: days }, (_, i) => ({
    date: ist(start + i * DAY),
    orders: 0,
    revenue: 0,
  }));
  let prior = 0,
    total = 0;
  const statuses: Record<string, number> = {};
  for (const r of rows.results) {
    const i = r.bucket - Math.floor((start + 19800000) / DAY);
    if (i < 0) {
      prior += r.revenue;
      continue;
    }
    series[i].orders += r.qty;
    series[i].revenue += r.revenue;
    total += r.revenue;
    statuses[r.status] = (statuses[r.status] || 0) + r.qty;
  }
  const sold = await db
    .prepare(
      `SELECT json_extract(j.value,'$.id') id,max(json_extract(j.value,'$.name')) name,sum(json_extract(j.value,'$.kg')) kg,
 sum(json_extract(j.value,'$.kg')*json_extract(j.value,'$.price')) gross FROM orders o,json_each(o.body,'$.lines') j
 WHERE ${filter} AND ${paid} GROUP BY json_extract(j.value,'$.id') ORDER BY kg DESC,id`,
    )
    .bind(start, end, Number(demo))
    .all<Report["best"][number]>();
  const products = new Map(market.products.map((p) => [p.id, p.category]));
  const groups = new Map<string, number>();
  for (const line of sold.results) {
    const name = products.get(line.id) || "Unassigned";
    groups.set(name, (groups.get(name) || 0) + line.gross);
  }
  return {
    series,
    total,
    previous: prior,
    statuses,
    best: sold.results.slice(0, 6),
    categories: Array.from(groups, ([name, gross]) => ({ name, gross })).sort(
      (a, b) => b.gross - a.gross,
    ),
  };
}

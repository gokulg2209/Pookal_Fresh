import type { Market, Order } from "./market";
export const DAY = 86400000;
export const ist = (at: number) =>
  new Date(at + 19800000).toISOString().slice(0, 10);
export const midnight = (date: string) => Date.parse(date + "T00:00:00+05:30");
export function period(from: string, to: string) {
  const start = midnight(from),
    end = midnight(to) + DAY;
  if (
    !Number.isFinite(start + end) ||
    ist(start) !== from ||
    ist(end - DAY) !== to ||
    end <= start ||
    end - start > 366 * DAY
  )
    throw Error("Choose 1 to 366 valid days.");
  return {
    start,
    end,
    previous: start - (end - start),
    days: (end - start) / DAY,
  };
}
export function comparison(value: number, previous: number) {
  return previous > 0
    ? Math.round(((value - previous) * 1000) / previous) / 10
    : null;
}
export function summary(m: Market) {
  const visible = m.products.filter(
    (p) =>
      p.visible &&
      !p.archived &&
      (!p.categoryId ||
        m.categories?.some((c) => c.visible && p.categoryId === c.id)),
  );
  const active = m.products.filter((p) => !p.archived);
  const alerts = active
    .map((p) => {
      const reasons = [];
      if (p.stock < p.min) reasons.push("Out of stock");
      else if (p.stock <= (p.low ?? 5)) reasons.push("Low stock");
      if (!p.image || p.image.includes("placeholder"))
        reasons.push("Missing image");
      if (!p.price || !p.min || (p.max !== null && !p.max)) reasons.push("Missing details");
      return { p, reasons };
    })
    .filter((x) => x.reasons.length)
    .sort((a, b) => a.p.stock - b.p.stock);
  return {
    published: visible.length,
    stock: visible.reduce(
      (n, p) =>
        n + (!p.availability || p.availability === "regular" ? p.stock : 0),
      0,
    ),
    low: alerts.filter((x) => x.reasons.includes("Low stock")).length,
    out: alerts.filter((x) => x.reasons.includes("Out of stock")).length,
    alerts,
    drafts: m.catalogueDrafts?.length || 0,
  };
}
export const canReport = (role: string) =>
  role === "Owner" || role === "Manager";
export const canOrder = (role: string) => canReport(role) || role === "Orders";
export const delay = (failures: number) =>
  30000 * 2 ** Math.min(3, Math.max(0, failures - 1));
export function refreshDue(
  visible: boolean,
  inFlight: boolean,
  elapsed: number,
  failures: number,
) {
  return visible && !inFlight && elapsed >= delay(failures);
}
export type Notice = Pick<Order, "id" | "created" | "total">;
export function newestFirst<T extends Pick<Order, "id" | "created">>(items: T[]) {
  return [...items].sort((a, b) => b.created - a.created || b.id.localeCompare(a.id));
}
export function arrivals(previous: Set<string> | undefined, orders: Notice[]) {
  const added: Notice[] = [];
  if (previous)
    for (const o of orders)
      if (!previous.has(o.id)) {
        previous.add(o.id);
        added.push(o);
      }
  return added;
}
export type Daily = { date: string; orders: number; revenue: number };
export type Report = {
  series: Daily[];
  previous: number;
  total: number;
  statuses: Record<string, number>;
  best: { id: string; name: string; kg: number; gross: number }[];
  categories: { name: string; gross: number }[];
};
export type Overview = {
  today: number;
  revenue: number;
  all: number;
  pending: number;
  payments: number;
  ready: number;
  completed: number;
  cancelled: number;
};

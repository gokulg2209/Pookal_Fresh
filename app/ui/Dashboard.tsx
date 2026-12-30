import { useState } from "react";
import {
  RefreshCw,
  Wallet,
  ShoppingBag,
  Clock3,
  Coins,
  ArrowUpRight,
  PackagePlus,
  Boxes,
  Tags,
  Truck,
  CalendarClock,
  FilePenLine,
  ChartNoAxesCombined,
  Power,
  ClipboardList,
  AlertTriangle,
} from "lucide-react";
import { canReport, canOrder, summary } from "@/lib/dashboard";
import { money, stages, type Order } from "@/lib/market";
import { adminHref } from "@/lib/admin-routes";
import { useStore } from "./Store";
import { Analytics, Empty } from "./Analytics";
import { ProductImage } from "./ProductImage";
import { useSave } from "./Inventory";
import { newestFirst } from "@/lib/dashboard";
export const paid = (o: Order) =>
  stages.includes(o.status) && (o.method !== "COD" || o.status === "Delivered");
const clock = (at: number, date = false) =>
  new Date(at).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    ...(date ? { month: "short", day: "numeric" } : {}),
    hour: "numeric",
    minute: "2-digit",
  });
function Badge({ status }: { status: string }) {
  const tone: Record<string, string> = {
    Pending: "amber",
    Unpaid: "amber",
    "COD due": "amber",
    Accepted: "blue",
    Paid: "green",
    Packed: "purple",
    Dispatched: "indigo",
    Delivered: "dark-green",
    Cancelled: "red",
    Failed: "red",
  };
  return (
    <span
      className={`desk-pill ${tone[status] || ""}`}
    >
      {status}
    </span>
  );
}
export function Recent({
  items,
  full = false,
}: {
  items: Order[];
  full?: boolean;
}) {
  const recent = newestFirst(items);
  const deliveryDate = (value?: string) => {
    if (!value) return "—";
    const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T12:00:00Z`)
      : new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : new Intl.DateTimeFormat("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "Asia/Kolkata",
        }).format(date);
  };
  return (
    <article className="desk-card" id="recent">
      <div className="desk-between">
        <h3>{full ? "Order list" : "Recent orders"}</h3>
        {!full && (
          <a href={adminHref("orders")}>
            View all orders <ArrowUpRight />
          </a>
        )}
      </div>
      {!recent.length ? (
        <Empty>No orders yet.</Empty>
      ) : (
        <div className="desk-scroll">
          <table className="desk-orders">
            <thead>
              <tr>
                {[
                  "Order",
                  "Customer",
                  "Placed · IST",
                  "Weight",
                  "Amount",
                  "Payment",
                  "Status",
                  "Delivery",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recent.map((o) => (
                <tr key={o.id}>
                  <td>
                    <a href={adminHref("orders/" + o.id)}>
                      #{o.id.slice(0, 8)} <ArrowUpRight />
                    </a>
                    {o.demo && <small>Test</small>}
                  </td>
                  <td>{o.name}</td>
                  <td data-title="Placed">{clock(o.created, true)}</td>
                  <td data-title="Weight">
                    {o.lines.reduce((v, l) => v + l.kg, 0)} kg
                  </td>
                  <td data-title="Amount">
                    <b>{money(o.total)}</b>
                  </td>
                  <td data-title="Payment">
                    <Badge
                      status={
                        paid(o)
                          ? "Paid"
                          : o.method === "COD" && o.status !== "Cancelled"
                            ? "COD due"
                            : "Unpaid"
                      }
                    />
                  </td>
                  <td data-title="Status">
                    <Badge status={o.status} />
                  </td>
                  <td data-title="Delivery">
                    {deliveryDate(o.deliveryDate)}
                    <small>{o.slotLabel}</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}
function Attention() {
  const { d } = useStore(),
    stats = summary(d),
    [limit, more] = useState(5),
    edit = canReport(d.role);
  return (
    <article className="desk-card" id="attention">
      <div className="desk-between">
        <h3>Inventory attention</h3>
        <a href={adminHref("inventory")}>
          Daily inventory <ArrowUpRight />
        </a>
      </div>
      <div className="desk-counts">
        {Object.entries({
          "Published products": stats.published,
          "Available stock": stats.stock + " kg",
          "Low stock": stats.low,
          "Out of stock": stats.out,
          ...(edit ? { "Unpublished drafts": stats.drafts } : {}),
        }).map(([label, n]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{n}</b>
          </div>
        ))}
      </div>
      {!stats.low && !stats.out && (
        <Empty>No low-stock or out-of-stock products</Empty>
      )}
      {stats.alerts.slice(0, limit).map(({ p, reasons }) => (
        <div className="desk-line" key={p.id}>
          <ProductImage src={p.image} alt="" />
          <div className="grow">
            <b>
              {p.name} · {p.stock} kg
            </b>
            <small>{reasons.join(" · ")}</small>
          </div>
          <a
            href={
              edit && reasons[0].startsWith("Missing")
                ? adminHref("products/" + p.id + "/edit")
                : adminHref("inventory") + "?product=" + p.id
            }
          >
            {edit && reasons[0].startsWith("Missing")
              ? "Edit product"
              : "Update stock"}
            <ArrowUpRight />
          </a>
        </div>
      ))}
      {stats.alerts.length > limit && (
        <button onClick={() => more(limit + 10)}>
          Show more ({stats.alerts.length - limit})
        </button>
      )}
      {edit && stats.drafts > 0 && (
        <a className="desk-line" href={adminHref("catalogue-drafts")}>
          <AlertTriangle />
          {stats.drafts} drafts to review
          <ArrowUpRight />
        </a>
      )}
    </article>
  );
}
function Actions() {
  const { d } = useStore(),
    { save, busy } = useSave(),
    manager = canReport(d.role);
  const actions = [
    ["Add product", "products/new", PackagePlus, manager],
    ["Update stock", "inventory", Boxes, d.role !== "Orders"],
    ["Update prices", "inventory", Tags, d.role !== "Orders"],
    ["Pending orders", "orders?pending=1", ClipboardList, canOrder(d.role)],
    ["Delivery", "delivery", Truck, manager],
    ["Delivery slots", "delivery#schedule", CalendarClock, manager],
    ["Review drafts", "catalogue-drafts", FilePenLine, manager],
    ["Reports", "reports", ChartNoAxesCombined, manager],
  ] as const;
  return (
    <div className="desk-actions">
      {actions.map(
        ([name, route, Icon, allowed]) =>
          allowed && (
            <a href={adminHref(route)} key={name}>
              <Icon />
              {name}
            </a>
          ),
      )}
      {manager && (
        <button
          disabled={busy}
          onClick={() => {
            const open = !d.settings.open;
            if (
              confirm(
                open
                  ? "Open ordering? Checkout will still require permitted payment mode, shop hours, delivery and stock."
                  : "Pause new orders? Customers can still browse. Existing orders are unchanged.",
              )
            )
              void save({
                action: "settings",
                settings: { ...d.settings, open },
              });
          }}
        >
          <Power />
          {d.settings.open ? "Pause ordering" : "Open ordering"}
        </button>
      )}
    </div>
  );
}
export function Dashboard({ reports = false }: { reports?: boolean }) {
  const { d, reload } = useStore(),
    [busy, set] = useState(false),
    [refresh, force] = useState(0);
  const at = d.refreshed || Date.now(),
    s = d.overview,
    manager = canReport(d.role);
  const cards = s
    ? ([
        ["Today’s revenue", money(s.revenue), Wallet, "reports"],
        ["Total revenue", money(s.all), Coins, "reports"],
        ["Today’s orders", s.today, ShoppingBag, "orders"],
        ["Pending orders", s.pending, Clock3, "orders?pending=1"],
      ] as const)
    : [];
  return (
    <div className="desk-dashboard">
      <div className="desk-between">
        <div>
          <h3>
            {reports
              ? "Business reports"
              : "Welcome, " +
                (d.profile?.replace(/^./, (x) => x.toUpperCase()) || d.role)}
          </h3>
          <small>
            {new Date(at).toLocaleDateString("en-IN", {
              timeZone: "Asia/Kolkata",
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}{" "}
            · IST
          </small>
        </div>
        <div className="desk-tools">
          <small>Updated {clock(at)}</small>
          <button
            disabled={busy}
            onClick={async () => {
              set(true);
              await reload();
              force((v) => v + 1);
              set(false);
            }}
          >
            <RefreshCw />
            {busy ? "Refreshing" : "Refresh"}
          </button>
        </div>
      </div>
      <div className="desk-tools">
        <span className={"desk-pill " + (d.demo ? "amber" : "")}>
          {d.demo ? "Test data · Demo checkout" : "Live data"}
        </span>
        <span className="desk-pill slim">
          {d.settings.open ? "Open" : "Paused"}
        </span>
      </div>
      {!reports && <Actions />}
      {manager && s && (
        <>
          <div className="desk-kpis">
            {cards.map(([name, value, Icon, path]) => (
              <a className="desk-card" key={name} href={adminHref(path)}>
                <span>
                  <Icon />
                  {name}
                </span>
                <b className="desk-value">{value}</b>
              </a>
            ))}
          </div>
          <article className="desk-card desk-counts">
            {Object.entries({
              "Pending payments": s.payments,
              "Ready for delivery": s.ready,
              "Completed orders": s.completed,
              "Cancelled orders": s.cancelled,
            }).map(([label, n]) => (
              <div key={label}>
                <small>{label}</small>
                <b>{n}</b>
              </div>
            ))}
          </article>
        </>
      )}
      {manager && <Analytics refresh={refresh} />}
      {canOrder(d.role) && <Recent items={d.orders} />}
      {d.role !== "Orders" && <Attention />}
    </div>
  );
}

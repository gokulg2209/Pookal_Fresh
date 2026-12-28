"use client";
import { Logo, useStore } from "./Store";
import { Totals } from "./Purchase";
import { Settings, Inventory, Products, Editor, useSave } from "./Inventory";
import { stages, label, money, day, type Order } from "@/lib/market";
const links: Record<string, string> = {
  dashboard: "Dashboard",
  products: "Products",
  categories: "Categories",
  inventory: "Daily inventory",
  orders: "Orders",
  customers: "Customers",
  payments: "Payments",
  delivery: "Delivery",
  "cart-settings": "Cart settings",
  coupons: "Coupons",
  staff: "Staff",
  reports: "Reports",
  settings: "Shop settings",
  "activity-logs": "Activity log",
};
function Staff() {
  const { d } = useStore(),
    { busy, save } = useSave();
  return (
    <>
      {d.staff.map((s) => (
        <div key={s.email} className="line">
          <span className="grow">
            {s.email} · {s.role}
          </span>
          {s.role !== "Owner" && (
            <button
              disabled={busy}
              onClick={() =>
                save({ action: "staff", email: s.email, role: "Remove" })
              }
            >
              Revoke
            </button>
          )}
        </div>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save({
            action: "staff",
            ...Object.fromEntries(new FormData(e.currentTarget)),
          });
        }}
      >
        <label>
          Sign-in email
          <input name="email" required type="email" />
        </label>
        <label>
          Role
          <select name="role">
            <option>Inventory</option>
            <option>Orders</option>
            <option>Manager</option>
          </select>
        </label>
        <button className="primary" disabled={busy}>
          Grant or update access
        </button>
      </form>
    </>
  );
}
const paid = (o: Order) =>
  stages.includes(o.status) && (o.method !== "COD" || o.status === "Delivered");
function OrderList({ items }: { items: Order[] }) {
  return (
    <>
      {!items.length && <p>No orders yet.</p>}
      {items.map((o) => (
        <a className="line" key={o.id} href={"/admin/orders/" + o.id}>
          <span className="grow">
            #{o.id.slice(0, 8)} · {o.name} {o.demo ? "(test)" : ""}
          </span>
          <span>{label(o)}</span>
          {money(o.total)} →
        </a>
      ))}
    </>
  );
}
function Dashboard() {
  const { d } = useStore(),
    products = d.products,
    orders = d.orders.filter((o) => o.demo === d.demo);
  const today = orders.filter((o) => day(o.created) === day());
  const sum = (list: Order[]) =>
    list.filter(paid).reduce((a, b) => a + b.total, 0);
  const series = Array.from({ length: 7 }, (_, i) => {
    const date = day(Date.now() - (6 - i) * 86400000);
    return { date, value: sum(orders.filter((o) => day(o.created) === date)) };
  });
  const metrics = {
    "Today’s revenue": money(sum(today)),
    "Total revenue": money(sum(orders)),
    "Today’s orders": today.length,
    "Pending payment": orders.filter((o) => o.status === "Pending").length,
    Products: products.length,
    "Available stock": products.reduce((n, p) => n + p.stock, 0) + " kg",
    "Low stock": products.filter(
      (p) => p.stock >= p.min && p.stock <= (p.low ?? 5),
    ).length,
    "Out of stock": products.filter((p) => p.stock < p.min).length,
  };
  return (
    <>
      <p>{d.demo ? "Test" : "Live"} data · Up to 500 recent orders</p>
      <div className="grid">
        {Object.entries(metrics).map(([k, v]) => (
          <div className="box" key={k}>
            <small>{k}</small>
            <h3>{v}</h3>
          </div>
        ))}
      </div>
      <h3>Sales · last seven days</h3>
      {series.map((s) => (
        <div className="row" key={s.date}>
          <small>{s.date.slice(5)}</small>
          <div className="grow">
            <div
              className="bar"
              style={{
                width:
                  (100 * s.value) / Math.max(1, ...series.map((r) => r.value)) +
                  "%",
              }}
            />
          </div>
          {money(s.value)}
        </div>
      ))}
      <h3>Recent orders</h3>
      <OrderList items={orders.slice(0, 6)} />
    </>
  );
}
function Fulfil({ id }: { id: string }) {
  const { d } = useStore(),
    { busy, save } = useSave(),
    o = d.orders.find((x) => x.id === id);
  if (!o) return <p>Order unavailable</p>;
  const next = stages[stages.indexOf(o.status) + 1];
  return (
    <div className="box">
      <h3>
        #{id.slice(0, 8)} · {label(o)}
      </h3>
      <p>
        {o.name} · {o.phone} · {o.email}
      </p>
      <p>
        {o.address}, {o.pin}
      </p>
      <p>{o.instructions}</p>
      <Totals o={o} />
      <p>
        {o.demo ? "Test · " : ""}
        {o.method || "Online"} · {paid(o) ? "Paid" : "Unpaid"}
      </p>
      {o.status === "Pending" ? (
        <button
          disabled={busy}
          className="add"
          onClick={() => save({ action: "track", id, desk: true })}
        >
          Verify payment
        </button>
      ) : (
        next &&
        stages.includes(o.status) && (
          <button
            disabled={busy}
            className="primary"
            onClick={() => save({ action: "advance", id, status: o.status })}
          >
            {next === "Delivered" && o.method === "COD"
              ? "Confirm cash received and delivered"
              : "Mark as " + next}
          </button>
        )
      )}
    </div>
  );
}
export function Admin({ page }: { page: string }) {
  const { d } = useStore(),
    r = d.role,
    section = page.split("/")[0],
    id = location.pathname.split("/")[3];
  const allowed = (k: string) =>
    r === "Owner" ||
    (r === "Manager" && !["staff", "settings"].includes(k)) ||
    (r === "Orders" && k === "orders") ||
    (r === "Inventory" && k === "inventory");
  const menu = Object.keys(links).filter(allowed);
  if (!r || page === "login")
    return (
      <div className="narrow box">
        <Logo />
        <h3>Staff access</h3>
        {r ? (
          <a href={"/admin/" + menu[0]}>Open dashboard →</a>
        ) : (
          <>
            <p>Sign in with the account authorised by your shop owner.</p>
            <a
              className="primary"
              href="/signin-with-chatgpt?return_to=/admin/dashboard"
            >
              Staff sign in
            </a>
          </>
        )}
      </div>
    );
  return (
    <div className="admin">
      <aside>
        <Logo />
        {menu.map((k) => (
          <a
            key={k}
            className={k === section ? "active" : ""}
            href={"/admin/" + k}
          >
            {links[k]}
          </a>
        ))}
        <a href="/signout-with-chatgpt?return_to=/">Sign out</a>
      </aside>
      <main>
        <div className="row">
          <a href="/">← Storefront</a>
          <span>
            {r} · {d.demo ? "Test" : "Live"}
          </span>
        </div>
        <h2>
          {page === "products/new"
            ? "Add flower"
            : page.endsWith("edit")
              ? "Edit flower"
              : links[section]}
        </h2>
        {!allowed(section) ? (
          <a href={"/admin/" + menu[0]}>Open your {links[menu[0]]} page →</a>
        ) : page === "staff" ? (
          <Staff />
        ) : page === "inventory" ? (
          <Inventory />
        ) : page === "orders/[id]" ? (
          <Fulfil id={id} />
        ) : ["orders", "payments"].includes(page) ? (
          <OrderList items={d.orders} />
        ) : page === "customers" ? (
          <>
            {!d.orders.length && <p>No customers yet.</p>}
            {Array.from(
              new Map(d.orders.map((o) => [o.phone, o])).values(),
            ).map((o) => (
              <p key={o.phone}>
                {o.name} · {o.phone} ·{" "}
                {d.orders.filter((x) => x.phone === o.phone).length} orders
              </p>
            ))}
          </>
        ) : page === "activity-logs" ? (
          <>
            {!d.events.length && <p>No staff changes yet.</p>}
            {d.events.map((e, i) => (
              <div className="box" key={i}>
                <small>
                  {new Date(e.at).toLocaleString("en-IN")} · {e.actor}
                </small>
                <p>{e.detail}</p>
              </div>
            ))}
          </>
        ) : ["reports", "dashboard"].includes(page) ? (
          <Dashboard />
        ) : page === "products" || page === "categories" ? (
          <Products group={page === "categories"} />
        ) : section === "products" ? (
          <Editor id={page.endsWith("edit") ? id : undefined} />
        ) : (
          <Settings page={page} />
        )}
      </main>
    </div>
  );
}

"use client";
import { Logo, useStore } from "./Store";
import { Totals } from "./Purchase";
import {
  Settings,
  Inventory,
  Products,
  Editor,
  CategoryManager,
  CatalogueDrafts,
  useSave,
} from "./Inventory";
import { InventoryHistory } from "./InventoryHistory";
import { adminHref } from "@/lib/admin-routes";
import { AdminShell } from "./AdminShell";
import { Dashboard, Recent, paid } from "./Dashboard";
import {
  LayoutDashboard,
  ShoppingBag,
  Users,
  Wallet,
  Flower2,
  Tags,
  Boxes,
  History,
  Truck,
  ShoppingCart,
  Ticket,
  ChartColumn,
  UserCog,
  ScrollText,
  Settings2,
  FilePenLine,
} from "lucide-react";
import { stages, label } from "@/lib/market";
const links: Record<string, string> = {
  dashboard: "Dashboard",
  products: "Products",
  "catalogue-drafts": "Catalogue drafts",
  categories: "Categories",
  inventory: "Daily inventory",
  "inventory-history": "Inventory history",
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
const icons: Record<string, typeof Boxes> = {
  dashboard: LayoutDashboard,
  orders: ShoppingBag,
  customers: Users,
  payments: Wallet,
  products: Flower2,
  categories: Tags,
  inventory: Boxes,
  "inventory-history": History,
  delivery: Truck,
  "cart-settings": ShoppingCart,
  coupons: Ticket,
  reports: ChartColumn,
  staff: UserCog,
  "activity-logs": ScrollText,
  settings: Settings2,
  "catalogue-drafts": FilePenLine,
};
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
        {o.business} {o.address}, {o.pin}
        {o.deliveryDate && (
          <>
            <br />
            {o.deliveryDate} · {o.slotLabel} IST
          </>
        )}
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
    (k === "dashboard" && ["Inventory", "Orders"].includes(r)) ||
    r === "Owner" ||
    (r === "Manager" && !["staff", "settings"].includes(k)) ||
    (r === "Orders" && k === "orders") ||
    (r === "Inventory" && ["inventory", "inventory-history"].includes(k));
  const menu = Object.keys(links).filter(allowed);
  if (!r || page === "login")
    return (
      <div className="narrow box">
        <Logo />
        <h3>Staff access</h3>
        {r ? (
          <a href={adminHref(menu[0])}>Open dashboard →</a>
        ) : (
          <>
            <p>Sign in with the account authorised by your shop owner.</p>
            <a
              className="primary"
              href="https://admin.pookalfresh.in/admin/dashboard"
            >
              Staff sign in
            </a>
          </>
        )}
      </div>
    );
  return (
    <AdminShell
      title={
        page === "products/new"
          ? "Add flower"
          : page.endsWith("edit")
            ? "Edit flower"
            : links[section] || "Catalogue draft"
      }
      pages={Object.fromEntries(menu.map((k) => [k, links[k]]))}
      renderLink={(k) => {
        const Icon = icons[k];
        return (
          <a
            key={k}
            aria-current={section === k ? "page" : undefined}
            href={adminHref(k)}
            title={links[k]}
          >
            <Icon />
            <span>{k === "inventory" ? "Daily inventory" : links[k]}</span>
          </a>
        );
      }}
    >
      {!allowed(section) ? (
        <div role="alert">
          Access denied.{" "}
          <a href={adminHref(menu[0])}>Open your {links[menu[0]]} page →</a>
        </div>
      ) : page === "staff" ? (
        <Staff />
      ) : page === "inventory" ? (
        <Inventory />
      ) : page === "inventory-history" ? (
        <InventoryHistory />
      ) : page === "orders/[id]" ? (
        <Fulfil id={id} />
      ) : ["orders", "payments"].includes(page) ? (
        <Recent
          full
          items={
            location.search.includes("pending=1")
              ? d.orders.filter(
                  (o) =>
                    ["Pending", "Paid", "Accepted"].includes(o.status) &&
                    o.demo === d.demo,
                )
              : d.orders
          }
        />
      ) : page === "customers" ? (
        <>
          {!d.orders.length && <p>No customers yet.</p>}
          {Array.from(new Map(d.orders.map((o) => [o.phone, o])).values()).map(
            (o) => (
              <p key={o.phone}>
                {o.name} · {o.phone} ·{" "}
                {d.orders.filter((x) => x.phone === o.phone).length} orders
              </p>
            ),
          )}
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
        <Dashboard reports={page === "reports"} />
      ) : page === "categories" ? (
        <CategoryManager />
      ) : page === "catalogue-drafts" ? (
        <CatalogueDrafts />
      ) : page === "products" ? (
        <>
          <Products />
          <CatalogueDrafts />
        </>
      ) : page === "catalogue-drafts/[id]" ? (
        <Editor draftId={id} />
      ) : page === "products/new" ? (
        <Editor />
      ) : section === "products" ? (
        <Editor id={id} />
      ) : page === "products" || page === "categories" ? (
        <Products group={page === "categories"} />
      ) : (
        <Settings page={page} />
      )}
    </AdminShell>
  );
}

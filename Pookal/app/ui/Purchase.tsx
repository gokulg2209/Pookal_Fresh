"use client";
import { useState, useEffect } from "react";
import { useStore, Crumb, Pin, query, put, get } from "./Store";
import {
  money,
  quote,
  delivery,
  type Cart,
  type Order,
  label,
  stages,
} from "@/lib/market";
import { api, Stepper } from "./shared";
import { CheckCircle2, Trash2 } from "lucide-react";
function Progress({ step }: { step: number }) {
  return (
    <div className="progress">
      {["Cart", "Delivery details", "Payment", "Confirmation"].map((n, i) => (
        <span className={i <= step ? "done" : ""} key={n}>
          {i + 1}. {n}
        </span>
      ))}
    </div>
  );
}
function Empty({ message = "Your cart is empty." }: { message?: string }) {
  return (
    <div className="empty">
      <h3>{message}</h3>
      <a href="/shop" className="primary">
        Continue shopping
      </a>
    </div>
  );
}
type Draft = {
  name: string;
  phone: string;
  email: string;
  instructions: string;
  address: string;
  pin: string;
  cart: Cart;
  total: number;
  coupon: string;
  revision: number;
  id: string;
  key: string;
  buy: string;
  form: Record<string, string>;
};
function draft(): Draft | null {
  return JSON.parse(sessionStorage.getItem("review") || "null");
}
export function CartPage() {
  return <Basket />;
}
export function Checkout() {
  return <Basket checkout />;
}
function Basket({ checkout = false }: { checkout?: boolean }) {
  const { d, cart, change, pin } = useStore(),
    s = d.settings,
    buy = checkout ? query("buy") : "",
    items = buy ? { [buy]: Number(query("kg")) } : cart;
  const [coupon, set] = useState(get("coupon", "")),
    [busy, working] = useState(false);
  const keys = Object.keys(items),
    saved = draft()?.form;
  if (!keys.length) return <Empty />;
  let bill: Bill | undefined,
    issue = "";
  try {
    bill = quote(d, items, pin, coupon);
  } catch (e) {
    issue = (e as Error).message;
  }
  const area = delivery(s, pin);
  return (
    <>
      <Crumb name={checkout ? "Checkout" : "Your cart"} />
      <h2>{checkout ? "Delivery details" : "Your cart"}</h2>
      <Progress step={checkout ? 1 : 0} />
      <form
        className="columns"
        onSubmit={(e) => {
          e.preventDefault();
          if (!bill) return;
          put("coupon", coupon);
          if (!checkout) {
            location.assign("/checkout");
            return;
          }
          if (!area) return;
          working(true);
          const form = Object.fromEntries(
            new FormData(e.currentTarget),
          ) as Record<string, string>;
          const {
            house,
            street,
            landmark,
            locality,
            city,
            state,
            name,
            email,
            phone,
            instructions,
          } = form;
          const address = [house, street, landmark, locality, city, state]
            .filter(Boolean)
            .join(", ");
          const data: Draft = {
            address,
            name,
            email,
            phone,
            instructions,
            pin,
            cart: items,
            total: bill.total,
            revision: d.revision,
            coupon,
            buy,
            id: crypto.randomUUID(),
            key: crypto.randomUUID(),
            form,
          };
          sessionStorage.setItem("review", JSON.stringify(data));
          location.assign("/payment");
        }}
      >
        <section>
          {checkout ? (
            <>
              {d.demo && (
                <p className="hint">Test checkout · Use fictional details.</p>
              )}
              <div className="pair">
                {Object.entries({
                  name: "Full name",
                  phone: "Mobile number",
                  email: "Email (optional)",
                  house: "House / building",
                  street: "Street address",
                  landmark: "Landmark (optional)",
                  locality: "Area",
                  city: "City",
                  state: "State",
                  instructions: "Instructions (optional)",
                }).map(([k, v]) => (
                  <label key={k}>
                    {v}
                    <input
                      name={k}
                      defaultValue={saved?.[k]}
                      required={!v.includes("optional")}
                      type={
                        k === "email" ? "email" : k === "phone" ? "tel" : "text"
                      }
                      maxLength={k === "phone" ? 10 : 60}
                      pattern={k === "phone" ? "[6-9][0-9]{9}" : undefined}
                    />
                  </label>
                ))}
              </div>
              <Pin />
              <a href="/cart">← Back to cart</a>
            </>
          ) : (
            <>
              {keys.map((id) => {
                const p = d.products.find((p) => p.id === id);
                return (
                  <div key={id} className="line">
                    {p && <img src={p.image} alt="" />}
                    <div className="grow">
                      <b>{p?.name || "Unavailable"}</b>
                      <p>{p && money(p.price) + " / kg"}</p>
                      {p && (
                        <Stepper
                          n={items[id]}
                          set={(v) => change(id, v)}
                          min={p.min}
                          max={Math.min(p.max, p.stock)}
                        />
                      )}
                    </div>
                    <b>{p && money(items[id] * p.price)}</b>
                    <button
                      type="button"
                      aria-label="Remove"
                      onClick={() => change(id, 0)}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                );
              })}
              <div className="row heading">
                <a href="/shop">← Continue shopping</a>
                <button type="button" onClick={() => change("", 0)}>
                  Clear cart
                </button>
              </div>
              <Pin />
            </>
          )}
        </section>
        <aside className="box">
          <h3>Order summary</h3>
          <p>
            {keys.length} {keys.length === 1 ? "product" : "products"} ·{" "}
            {Object.values(items).reduce((a, b) => a + b, 0)} kg
          </p>
          <label>
            Coupon (optional)
            <input
              value={coupon}
              maxLength={18}
              onChange={(e) => set(e.target.value.toUpperCase().trim())}
            />
          </label>
          {bill ? <Totals o={bill} /> : <p className="warn">{issue}</p>}
          {!area && s.rate ? (
            <small>Enter a serviceable PIN to include distance fees.</small>
          ) : null}
          <button
            type="submit"
            className="primary full"
            disabled={busy || !bill || (checkout && !area)}
          >
            {checkout ? "Continue to payment" : "Proceed to checkout"} →
          </button>
        </aside>
      </form>
    </>
  );
}
type Bill = Pick<Order, "lines" | "total" | "fee" | "discount">;
export function Totals({ o }: { o: Bill }) {
  return (
    <div className="totals">
      {o.lines.map((l) => (
        <p className="row" key={l.id}>
          {l.name} × {l.kg} kg<b>{money(l.price * l.kg)}</b>
        </p>
      ))}
      <p className="row">
        Subtotal<b>{money(o.total - o.fee + (o.discount || 0))}</b>
      </p>
      <p className="row">
        Discount<b>−{money(o.discount || 0)}</b>
      </p>
      <p className="row">
        Delivery<b>{money(o.fee)}</b>
      </p>
      <div className="row">
        <strong>Total</strong>
        <strong>{money(o.total)}</strong>
      </div>
    </div>
  );
}
function remember(o: Order, x: Draft) {
  put("receipt-" + o.id, x.key);
  put(
    "orders",
    [o.id, ...get<string[]>("orders", []).filter((k) => k !== o.id)].slice(
      0,
      30,
    ),
  );
  if (!x.buy) put("bag", {});
  put("coupon", "");
  sessionStorage.removeItem("review");
}
const fetchOrder = (id: string, action = "track") =>
  api<Order>({ action, id, key: get("receipt-" + id, "") });
export function Payment() {
  const { d } = useStore(),
    id = query("id"),
    x = id ? null : draft(),
    [method, pick] = useState("Online"),
    [busy, work] = useState(false),
    [msg, error] = useState(""),
    [pending, show] = useState<Order>();
  useEffect(() => {
    if (id)
      fetchOrder(id)
        .then((o) => {
          if (o.status === "Pending") show(o);
          else
            location.replace(
              (o.status === "Cancelled" ? "/order-failed" : "/order-success") +
                "?id=" +
                id,
            );
        })
        .catch((e) => error(e.message));
  }, [id]);
  if (!x && !pending)
    return id ? (
      <p>
        {msg || "Verifying order…"} <a href="/orders">My orders</a>
      </p>
    ) : (
      <Empty message="Start at checkout to place an order." />
    );
  const s = d.settings,
    edit = x?.buy
      ? "/checkout?buy=" + x.buy + "&kg=" + x.cart[x.buy]
      : "/checkout";
  let bill: Bill;
  try {
    bill = pending || quote(d, x!.cart, x!.pin, x!.coupon);
  } catch {
    return <a href={edit}>Review updated availability →</a>;
  }
  const changed = x && (x.total !== bill.total || x.revision !== d.revision);
  async function submit() {
    work(true);
    try {
      const o =
        pending || (await api<Order>({ ...x, action: "checkout", method }));
      if (x) remember(o, x);
      if (o.status === "Pending") {
        if (o.demo) await fetchOrder(o.id, "simulate");
        else if (o.url) {
          location.assign(o.url);
          return;
        } else {
          location.assign("/order-failed?id=" + o.id);
          return;
        }
      }
      location.replace(
        (o.status === "Cancelled" ? "/order-failed" : "/order-success") +
          "?id=" +
          o.id,
      );
    } catch (e) {
      error((e as Error).message);
      work(false);
    }
  }
  return (
    <>
      <Crumb name="Payment" />
      <h2>Review and pay</h2>
      <Progress step={2} />
      <section className="columns">
        <div>
          <h3>Deliver to</h3>
          <p>
            {(x || pending)?.name}
            <br />
            {(x || pending)?.address} · {(x || pending)?.pin}
          </p>
          {x && <a href={edit}>Edit delivery details</a>}
          <h3>Payment method</h3>
          <label>
            <input
              type="radio"
              name="pay"
              checked={method === "Online"}
              onChange={() => pick("Online")}
            />{" "}
            Online · UPI, debit / credit card or net banking
          </label>
          {s.cod && !pending && (
            <label>
              <input
                type="radio"
                name="pay"
                checked={method === "COD"}
                onChange={() => pick("COD")}
              />{" "}
              Cash on delivery
            </label>
          )}
          <p className="hint">
            {d.demo
              ? "Test mode · No payment or delivery will be made."
              : method === "Online"
                ? "Select your payment method securely on Zoho Payments."
                : "Pay the delivery team on arrival."}
          </p>
        </div>
        <aside className="box">
          <h3>Order summary</h3>
          <Totals o={bill} />
          <p>Stock hold · {s.hold || 10} minutes</p>
          {changed ? (
            <a href={edit}>Review updated prices and availability →</a>
          ) : (
            <button className="primary full" onClick={submit} disabled={busy}>
              {busy
                ? "Processing…"
                : method === "COD"
                  ? "Place order"
                  : (d.demo ? "Place test order" : "Pay now") +
                    " · " +
                    money(bill.total)}
            </button>
          )}
          {msg && (
            <p className="warn">
              {msg} <a href={edit}>Review checkout</a>
            </p>
          )}
        </aside>
      </section>
    </>
  );
}
export function Orders() {
  const [list, set] = useState<Order[]>(),
    [msg, error] = useState("");
  useEffect(() => {
    Promise.allSettled(
      get<string[]>("orders", [])
        .filter((id) => get("receipt-" + id, ""))
        .map((id) => fetchOrder(id)),
    ).then((rows) => {
      set(rows.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])));
      if (rows.some((r) => r.status === "rejected"))
        error("Some orders could not be verified on this device.");
    });
  }, []);
  return (
    <>
      <Crumb name="Orders" />
      <div className="row">
        <h2>My orders</h2>
        <a href="/track-order">Track order →</a>
      </div>
      <p>Recent purchases on this device</p>
      {msg}
      {!list ? (
        "Checking orders…"
      ) : list.length ? (
        list.map((o) => (
          <a className="line" key={o.id} href={"/orders/" + o.id}>
            <b>#{o.id.slice(0, 8)}</b>
            <span className="grow">{label(o)}</span>
            {money(o.total)} →
          </a>
        ))
      ) : (
        <Empty message="No recent purchases" />
      )}
    </>
  );
}
export function Track() {
  const [msg, error] = useState("");
  return (
    <section className="box narrow">
      <h2>Track order</h2>
      <p>Enter your order number on the device used at checkout.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const val = String(new FormData(e.currentTarget).get("id"))
            .trim()
            .toLowerCase()
            .replace("#", "");
          const match = get<string[]>("orders", []).find(
            (id) => id === val || id.slice(0, 8) === val,
          );
          if (match) location.assign("/orders/" + match);
          else error("No matching order on this device.");
        }}
      >
        <label>
          Order number
          <input name="id" required />
        </label>
        <button className="primary">Track order</button>
        <p>{msg}</p>
      </form>
      <a href="/orders">My orders</a>
    </section>
  );
}
function invoice(o: Order) {
  const text = [
    "Pookal · " + (o.demo ? "TEST " : "") + "Order invoice",
    "#" + o.id,
    new Date(o.created).toLocaleString("en-IN"),
    o.name,
    o.address + " " + o.pin,
    ...o.lines.map(
      (l) =>
        l.name +
        " · " +
        l.kg +
        " kg × " +
        money(l.price) +
        " = " +
        money(l.kg * l.price),
    ),
    "Delivery " + money(o.fee),
    "Discount " + money(o.discount || 0),
    "Total " + money(o.total),
    label(o),
  ].join("\n");
  const a = document.createElement("a");
  a.download = "Pookal-" + o.id.slice(0, 8) + ".txt";
  a.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
export function OrderDetails() {
  const id = query("id") || location.pathname.split("/")[2],
    [o, set] = useState<Order>(),
    [msg, error] = useState("");
  useEffect(() => {
    let live = true;
    function check() {
      fetchOrder(id)
        .then((r) => {
          if (live) set(r);
        })
        .catch((e) => error(e.message));
    }
    check();
    const t = setInterval(check, 30000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [id]);
  if (!o)
    return (
      <p>
        {msg || "Loading order…"} <a href="/orders">My orders</a>
      </p>
    );
  const done = stages.includes(o.status),
    cod = o.method === "COD";
  return (
    <>
      <Crumb name={"#" + id.slice(0, 8)} parent="Orders" />
      {done && <CheckCircle2 className="success" size={50} />}
      <h2>{done ? "Order confirmed" : label(o)}</h2>
      {location.pathname === "/order-success" && <Progress step={3} />}
      <section className="columns">
        <div>
          <h3>Order #{id.slice(0, 8)}</h3>
          <p>
            {o.name} · {o.address} {o.pin}
          </p>
          <p>{o.eta}</p>
          {o.status === "Cancelled" ? (
            <p>Order cancelled. No stock is held.</p>
          ) : (
            <ol className="timeline">
              {[
                "Order placed",
                cod ? "Cash on delivery" : "Payment confirmed",
                "Order accepted",
                "Packed",
                "Out for delivery",
                "Delivered",
              ].map((s, i) => (
                <li
                  key={s}
                  className={i <= stages.indexOf(o.status) + 1 ? "done" : ""}
                >
                  {s}
                </li>
              ))}
            </ol>
          )}
          <a href="/shop">Continue shopping →</a>
        </div>
        <aside className="box">
          <h3>{o.demo ? "Test order" : "Order summary"}</h3>
          <Totals o={o} />
          <p>
            {cod && o.status !== "Delivered"
              ? "Pay on delivery"
              : done
                ? "Paid " + money(o.total)
                : label(o)}
          </p>
          {done ? (
            <>
              <button className="add full" onClick={() => invoice(o)}>
                Download invoice
              </button>
              {location.pathname === "/order-success" ? (
                <a className="primary full" href={"/orders/" + id}>
                  Track order
                </a>
              ) : (
                <a className="primary full" href="/orders">
                  All orders
                </a>
              )}
            </>
          ) : o.status === "Pending" ? (
            <a className="primary full" href={"/payment?id=" + id}>
              Retry payment
            </a>
          ) : null}
        </aside>
      </section>
    </>
  );
}
export function Failed() {
  const id = query("id");
  return (
    <div className="empty">
      <h2>Payment incomplete</h2>
      <p>Check your order before trying again.</p>
      <a
        className="primary"
        href={id ? "/orders/" + encodeURIComponent(id) : "/orders"}
      >
        Check order status
      </a>
      <a href="/shop">Return to shop</a>
    </div>
  );
}

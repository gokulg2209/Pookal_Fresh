"use client";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { useStore, Crumb, Pin, query, put, get } from "./Store";
import {
  money,
  quote,
  requirements,
  address as guestAddress,
  delivery,
  type Cart,
  type Order,
  label,
  stages,
} from "@/lib/market";
import { api, Stepper } from "./shared";
import { CheckCircle2, Trash2 } from "lucide-react";
import { ProductImage } from "./ProductImage";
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
      <img src="/favicon.svg" alt="" width="72" />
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
  deliveryDate?: string;
  slotId?: string;
  slotLabel?: string;
  form: Record<string, string>;
};
// Lives only in the active document during client navigation.
let review: Draft | null = null;
let editing: Record<string, string> | undefined;
function draft() {
  return review;
}
export function CartPage() {
  return <Basket />;
}
export function Checkout() {
  return <Basket checkout />;
}
function Basket({ checkout = false }: { checkout?: boolean }) {
  const router = useRouter();
  const { d, cart, change, pin, setPin } = useStore(),
    s = d.settings,
    buy = checkout ? query("buy") : "",
    items = buy ? { [buy]: Number(query("kg")) } : cart;
  const [coupon, set] = useState(get("coupon", "")),
    [busy, working] = useState(false);
  const keys = Object.keys(items),
    saved =
      editing || draft()?.form || get<Record<string, string>>("guest", {});
  const [date, choose] = useState(review?.deliveryDate || ""),
    [slotId, select] = useState(review?.slotId || ""),
    [prices, accept] = useState(get<Record<string, number>>("prices", {})),
    [save, opt] = useState(!!get("guest", null)),
    [problem, report] = useState("");
  const days = d.calendar || [],
    first = days.find((day) => day.slots.some((t) => !t.reason)),
    day = days.find((x) => x.date === date),
    slot = day?.slots.find((t) => t.id === slotId && !t.reason);
  const weight = Object.values(items).reduce((a, b) => a + b, 0);
  useEffect(() => {
    if (buy) return;
    const missing = d.products.filter(
      (p) => cart[p.id] && prices[p.id] == null,
    );
    if (!missing.length) return;
    const next = {
      ...prices,
      ...Object.fromEntries(missing.map((p) => [p.id, p.price])),
    };
    put("prices", next);
    accept(next);
  }, [cart, d.products, buy, prices]);
  const changes = d.products.filter(
    (p) =>
      !buy && items[p.id] && prices[p.id] != null && prices[p.id] !== p.price,
  );
  const subtotal = keys.reduce(
    (v, id) =>
      v + items[id] * (d.products.find((p) => p.id === id)?.price || 0),
    0,
  );
  if (!keys.length) return <Empty />;
  let bill: Bill | undefined,
    issue = "";
  try {
    bill = quote(d, items, pin, coupon);
  } catch (e) {
    issue = (e as Error).message;
  }
  const area = delivery(s, pin);
  const blocked =
    !!issue ||
    !!changes.length ||
    busy ||
    (checkout && (!area || (!!s.schedule?.enabled && !slot)));
  if (!bill)
    try {
      bill = quote(d, items, area ? pin : "", coupon, true);
    } catch {}
  const autocomplete: Record<string, string> = {
    name: "name",
    business: "organization",
    phone: "tel",
    email: "email",
    house: "address-line1",
    street: "address-line2",
    locality: "address-line3",
    city: "address-level2",
    state: "address-level1",
  };
  return (
    <>
      <Crumb name={checkout ? "Checkout" : "Your cart"} />
      <h2>{checkout ? "Delivery details" : "Your cart"}</h2>
      <Progress step={checkout ? 1 : 0} />
      <form
        className="columns purchase"
        onInput={(e) => {
          if (checkout)
            editing = Object.fromEntries(
              new FormData(e.currentTarget),
            ) as Record<string, string>;
        }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!bill || blocked) return;
          put("coupon", coupon);
          if (!checkout) {
            router.push("/checkout");
            return;
          }
          if (!area) return;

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
          const checked = guestAddress.safeParse({
            name,
            phone,
            email,
            address,
            pin,
            instructions,
          });
          if (!checked.success)
            return report("Check " + checked.error.issues[0].path.join("."));
          if (save) put("guest", { ...form, pin });
          else localStorage.removeItem("guest");
          working(true);
          const data: Draft = {
            ...(slot
              ? { slotId, deliveryDate: date, slotLabel: slot.label }
              : {}),
            address,
            name,
            email,
            phone: checked.data.phone,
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
          editing = undefined;
          review = data;
          router.push("/payment");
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
                  business: "Business / shop (optional)",
                  phone: "Mobile number",
                  email: "Email (optional)",
                  house: "House / building",
                  street: "Street address",
                  landmark: "Landmark (optional)",
                  locality: "Area",
                  city: "City",
                  state: "State (optional)",
                  instructions: "Instructions (optional)",
                }).map(([k, v]) => (
                  <label key={k}>
                    {v}
                    <input
                      name={k}
                      autoComplete={autocomplete[k] || "off"}
                      onInput={(e) => e.currentTarget.setCustomValidity("")}
                      onBlur={(e) => {
                        const field = e.currentTarget;
                        field.setCustomValidity(
                          k === "phone" &&
                            !guestAddress.shape.phone.safeParse(field.value)
                              .success
                            ? "Enter a 10-digit Indian mobile number starting with 6–9."
                            : field.required && !field.value.trim()
                              ? "Enter " + v
                              : "",
                        );
                      }}
                      defaultValue={saved?.[k]}
                      required={!v.includes("optional")}
                      type={
                        k === "email" ? "email" : k === "phone" ? "tel" : "text"
                      }
                      maxLength={k === "phone" ? 20 : 60}
                    />
                  </label>
                ))}
              </div>
              <Pin />
              <label>
                <input
                  type="checkbox"
                  checked={save}
                  onChange={(e) => {
                    opt(e.target.checked);
                    if (!e.target.checked) localStorage.removeItem("guest");
                  }}
                />{" "}
                Save my details on this device
              </label>
              {get("guest", null) && (
                <button
                  type="button"
                  onClick={() => {
                    localStorage.removeItem("guest");
                    editing = undefined;
                    review = null;
                    setPin("");
                    location.reload();
                  }}
                >
                  Clear saved details
                </button>
              )}
              {s.schedule?.enabled && (
                <fieldset>
                  <legend>Delivery schedule · IST</legend>
                  <label>
                    Delivery date
                    <select
                      value={date}
                      onChange={(e) => {
                        choose(e.target.value);
                        select("");
                      }}
                    >
                      <option value="">Choose a date</option>
                      {days.map((x) => (
                        <option
                          key={x.date}
                          value={x.date}
                          disabled={!x.slots.some((t) => !t.reason)}
                        >
                          {x.label}{" "}
                          {x.slots.some((t) => !t.reason)
                            ? ""
                            : x.slots.some((t) => t.reason === "Fully booked")
                              ? "· Fully booked"
                              : "· Unavailable"}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!slot && (
                    <p role="status">
                      {first
                        ? "Next available · " +
                          first.label +
                          " · " +
                          first.slots.find((t) => !t.reason)?.label
                        : "No available slots within the booking window. Dates are closed, too soon or full."}
                    </p>
                  )}
                  {day?.slots.map((t) => (
                    <label key={t.id}>
                      <input
                        type="radio"
                        checked={slotId === t.id}
                        disabled={!!t.reason}
                        onChange={() => select(t.id)}
                      />{" "}
                      {t.label} {t.reason}
                    </label>
                  ))}
                </fieldset>
              )}
              {problem && <p role="alert">{problem}</p>}
              <a
                href="/cart"
                onClick={(e) => {
                  e.preventDefault();
                  router.push("/cart");
                }}
              >
                ← Back to cart
              </a>
            </>
          ) : (
            <>
              {keys.map((id) => {
                const p = d.products.find((p) => p.id === id);
                return (
                  <div key={id} className="line">
                    {p && <ProductImage src={p.image} alt={p.name} />}
                    <div className="grow">
                      <b>{p?.name || "Unavailable"}</b>
                      {p?.tamilName && <div lang="ta">{p.tamilName}</div>}
                      <p>{p && money(p.price) + " / kg"}</p>
                      {p && (
                        <Stepper
                          n={items[id]}
                          set={(v) => change(id, v)}
                          min={p.min}
                          label={p.name}
                          max={Math.min(
                            p.max,
                            p.stock,
                            s.limit - weight + items[id],
                          )}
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
                <button
                  type="button"
                  onClick={() =>
                    confirm("Clear all products from your cart?") &&
                    change("", 0)
                  }
                >
                  Clear cart
                </button>
              </div>
              <Pin />
            </>
          )}
        </section>
        <aside className="box">
          <h3>Order summary</h3>
          {requirements(s, subtotal, weight).map((r) => {
            const gap = r.target - r.current;
            const format = (n: number) =>
              r.unit === "value" ? money(n) : n + " kg";
            return (
              <label key={r.unit}>
                {gap > 0
                  ? "Add " +
                    format(gap) +
                    " more to reach the minimum order " +
                    r.unit
                  : "Minimum " + format(r.target) + " reached"}
                <progress max={r.target} value={r.current} />
              </label>
            );
          })}
          {!!changes.length && (
            <div role="alert">
              {changes.map((p) => (
                <p key={p.id}>
                  {p.name} changed from {money(prices[p.id])} to{" "}
                  {money(p.price)} / kg
                </p>
              ))}
              <button
                type="button"
                className="add"
                onClick={() => {
                  const next = {
                    ...prices,
                    ...Object.fromEntries(changes.map((p) => [p.id, p.price])),
                  };
                  put("prices", next);
                  accept(next);
                }}
              >
                Accept revised prices
              </button>
            </div>
          )}
          <label>
            Coupon (optional)
            <input
              value={coupon}
              maxLength={18}
              onChange={(e) => set(e.target.value.toUpperCase().trim())}
            />
          </label>
          {issue && (
            <p role="alert" className="warn">
              {issue}
            </p>
          )}
          {bill && (
            <details open>
              <summary>Bill details</summary>
              <OrderSummary
                o={bill}
                unknown={!area}
                estimate={!!issue}
                coupon={coupon}
              />
            </details>
          )}
          <button type="submit" className="primary full" disabled={blocked}>
            {busy
              ? "Processing…"
              : checkout
                ? "Continue to payment"
                : "Proceed to checkout"}{" "}
            →
          </button>
        </aside>
      </form>
    </>
  );
}
type Bill = Pick<Order, "lines" | "total" | "fee" | "discount">;
export function OrderSummary({
  o,
  unknown,
  estimate,
  coupon,
}: {
  o: Bill;
  unknown?: boolean;
  estimate?: boolean;
  coupon?: string;
}) {
  return (
    <div className="totals">
      <p>
        {o.lines.length} {o.lines.length === 1 ? "product" : "products"} ·{" "}
        {o.lines.reduce((v, l) => v + l.kg, 0)} kg
      </p>
      {o.lines.map((l) => (
        <p className="row" key={l.id}>
          {l.name} × {l.kg} kg<b>{money(l.price * l.kg)}</b>
        </p>
      ))}
      <p className="row">
        Subtotal<b>{money(o.total - o.fee + (o.discount || 0))}</b>
      </p>
      <p className="row">
        Discount {coupon}
        <b>−{money(o.discount || 0)}</b>
      </p>
      <p className="row">
        Delivery<b>{unknown ? "Enter PIN" : money(o.fee)}</b>
      </p>
      <div className="row">
        <strong>
          {unknown ? "Before delivery" : estimate ? "Estimated total" : "Total"}
        </strong>
        <strong>{money(unknown ? o.total - o.fee : o.total)}</strong>
      </div>
    </div>
  );
}
export const Totals = OrderSummary;
function remember(o: Order, x: Draft) {
  put("receipt-" + o.id, x.key);
  put(
    "orders",
    [o.id, ...get<string[]>("orders", []).filter((k) => k !== o.id)].slice(
      0,
      30,
    ),
  );
  if (!x.buy && JSON.stringify(get("bag", {})) === JSON.stringify(x.cart)) {
    put("bag", {});
    put("prices", {});
  }
  put("coupon", "");
  editing = undefined;
  review = null;
}
const fetchOrder = (id: string, action = "track") =>
  api<Order>({ action, id, key: get("receipt-" + id, "") });
export function Payment() {
  const router = useRouter();
  const { d, cart } = useStore(),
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
  } catch (e) {
    return (
      <>
        <p role="alert">{(e as Error).message}</p>
        <a
          href={edit}
          onClick={(event) => {
            event.preventDefault();
            router.push(edit);
          }}
        >
          Review updated availability →
        </a>
      </>
    );
  }
  const changed =
    x &&
    (x.total !== bill.total ||
      x.revision !== d.revision ||
      (!x.buy && JSON.stringify(cart) !== JSON.stringify(x.cart)) ||
      (s.schedule?.enabled &&
        !d.calendar
          ?.find((day) => day.date === x.deliveryDate)
          ?.slots.some((t) => t.id === x.slotId && !t.reason)));
  async function submit() {
    if (busy) return;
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
      <section className="columns purchase">
        <div>
          <h3>Deliver to</h3>
          <p>
            {(x || pending)?.name} · {(x || pending)?.phone} {x?.form.business}
            <br />
            {(x || pending)?.deliveryDate} {(x || pending)?.slotLabel}{" "}
            {(x || pending)?.instructions}
            <br />
            {(x || pending)?.address} · {(x || pending)?.pin}
          </p>
          {x && (
            <button onClick={() => router.push(edit)}>
              Edit delivery details
            </button>
          )}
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
          <OrderSummary o={bill} coupon={x?.coupon || pending?.coupon} />
          <p>Stock hold · {s.hold || 10} minutes</p>
          {changed ? (
            <button onClick={() => router.push(edit)}>
              Review updated prices, cart and delivery availability →
            </button>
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
              {msg}{" "}
              <button onClick={() => router.push(edit)}>Review checkout</button>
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
      <p>
        Recent purchases on this device · Guest history requires the access keys
        stored here.
      </p>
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
          <p>
            {o.deliveryDate} {o.slotLabel} {o.eta}
          </p>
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
          <OrderSummary o={o} coupon={o.coupon} />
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

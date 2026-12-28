"use client";
import { useState } from "react";
import { useStore, categories } from "./Store";
import { upload } from "@/lib/upload";
import { day, money, type Product, type Config } from "@/lib/market";
import { api } from "./shared";
export function useSave() {
  const { reload, d, notify } = useStore(),
    [busy, work] = useState(false);
  async function save(payload: Record<string, unknown>, url?: string) {
    work(true);
    try {
      await api({ ...payload, revision: d.revision });
      if (url) location.assign(url);
      else {
        await reload();
        notify("Changes saved");
      }
    } catch (e) {
      notify((e as Error).message);
    } finally {
      work(false);
    }
  }
  return { busy, save };
}
const fields = {
  price: "Price ₹",
  stock: "Stock kg",
  min: "Min kg",
  max: "Max kg",
  low: "Low at kg",
};
const numbers = Object.keys(fields) as (keyof typeof fields)[];
export function Inventory() {
  const { d } = useStore(),
    { busy, save } = useSave();
  const [items, set] = useState(d.products);
  function edit(id: string, patch: Partial<Product>) {
    set((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }
  return (
    <>
      <p>
        Enter remaining kilos after current reservations. Publish all rows
        together.
      </p>
      <div className="table">
        <table>
          <thead>
            <tr>
              {[
                "Flower",
                "Yesterday",
                ...Object.values(fields),
                "Listed",
                "Action",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id}>
                <td>
                  <img src={p.image} alt="" />
                  {p.name}
                </td>
                <td>{p.day === day() ? (p.previous ?? "—") : p.price}</td>
                {numbers.map((k) => (
                  <td key={k}>
                    <input
                      type="number"
                      min={0}
                      aria-label={p.name + " " + fields[k]}
                      value={p[k] ?? 5}
                      onChange={(e) =>
                        edit(p.id, { [k]: Number(e.target.value) })
                      }
                    />
                  </td>
                ))}
                <td>
                  <input
                    type="checkbox"
                    aria-label={p.name + " visible"}
                    checked={p.visible}
                    onChange={(e) => edit(p.id, { visible: e.target.checked })}
                  />
                </td>
                <td>
                  <button onClick={() => edit(p.id, { stock: 0 })}>
                    Sold out
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        className="primary full"
        disabled={busy}
        onClick={() => save({ action: "bulk", products: items })}
      >
        Publish daily updates
      </button>
    </>
  );
}
export function Editor({ id }: { id?: string }) {
  const { d, notify } = useStore(),
    { busy, save } = useSave(),
    [uploading, wait] = useState(false);
  const p = d.products.find((x) => x.id === id);
  if (id && !p) return <p>Product unavailable.</p>;
  return (
    <form
      className="box"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        wait(true);
        try {
          const files = (form.getAll("images") as File[]).filter((f) => f.size);
          if (files.length > 5) throw Error("Choose up to five photos.");
          const photos = files.length
            ? await Promise.all(files.map(upload))
            : [p?.image, ...(p?.images || [])];
          const product = {
            ...p,
            id: p?.id || crypto.randomUUID(),
            name: form.get("name"),
            description: form.get("description"),
            category: form.get("category"),
            visible: form.has("visible"),
            image: photos[0],
            images: photos.slice(1),
            original: Number(form.get("original")),
            ...Object.fromEntries(numbers.map((k) => [k, Number(form.get(k))])),
          };
          await save({ action: "product", product }, "/admin/products");
        } catch (e) {
          notify((e as Error).message);
        } finally {
          wait(false);
        }
      }}
    >
      <label>
        Flower name
        <input name="name" required defaultValue={p?.name} />
      </label>
      <label>
        Category
        <input
          name="category"
          required
          list="options"
          defaultValue={p?.category}
        />
      </label>
      <datalist id="options">
        {categories(d).map((x) => (
          <option key={x.id}>{x.category}</option>
        ))}
      </datalist>
      <label>
        Description
        <textarea
          name="description"
          maxLength={500}
          defaultValue={p?.description}
        />
      </label>
      <label>
        Replace gallery · up to five images
        <input
          type="file"
          name="images"
          multiple
          required={!p}
          accept="image/*"
        />
      </label>
      <div className="pair">
        {numbers.map((k) => (
          <label key={k}>
            {fields[k]}
            <input
              type="number"
              required
              name={k}
              min={k === "stock" || k === "low" ? 0 : 1}
              defaultValue={
                p?.[k] ?? { stock: 0, price: 100, min: 1, max: 10, low: 5 }[k]
              }
            />
          </label>
        ))}
        <label>
          Original ₹ (optional)
          <input name="original" type="number" defaultValue={p?.original} />
        </label>
      </div>
      <label>
        <input
          name="visible"
          type="checkbox"
          defaultChecked={p?.visible ?? true}
        />{" "}
        Listed in store
      </label>
      <button disabled={busy || uploading} className="primary">
        Save flower
      </button>
    </form>
  );
}
export function Products({ group = false }: { group?: boolean }) {
  const { d } = useStore(),
    { busy, save } = useSave();
  return (
    <>
      <a className="add" href="/admin/products/new">
        + Add flower
      </a>
      {group ? (
        <>
          <p>
            Create a category by assigning it to a flower. Rename a category for
            every flower below.
          </p>
          {categories(d).map((p) => (
            <form
              key={p.category}
              className="line"
              onSubmit={(e) => {
                e.preventDefault();
                const category = String(
                  new FormData(e.currentTarget).get("category"),
                );
                save({
                  action: "bulk",
                  products: d.products
                    .filter((x) => x.category === p.category)
                    .map((x) => ({ ...x, category })),
                });
              }}
            >
              <input
                name="category"
                required
                aria-label="Category"
                defaultValue={p.category}
              />
              <button disabled={busy}>Rename</button>
            </form>
          ))}
        </>
      ) : (
        d.products.map((p) => (
          <div className="line" key={p.id}>
            <img src={p.image} alt="" />
            <div className="grow">
              {p.name} · {money(p.price)} / kg
              <p>{p.visible ? p.stock + " kg" : "Hidden"}</p>
            </div>
            <a href={"/admin/products/" + p.id + "/edit"}>Edit →</a>
          </div>
        ))
      )}
    </>
  );
}
const groups: Record<string, Partial<Record<keyof Config, string>>> = {
  delivery: {
    location: "Shop location",
    radius: "Radius km",
    eta: "Estimated delivery",
    fee: "Base delivery fee ₹",
    rate: "Additional ₹ / km",
    free: "Free shipping from ₹ (0 disables)",
  },
  "cart-settings": {
    min: "Minimum subtotal ₹",
    max: "Maximum subtotal ₹",
    limit: "Maximum weight kg",
    hold: "Hold minutes",
    start: "Open from (IST)",
    end: "Close at (IST)",
  },
  settings: {
    announcement: "Announcement",
    contact: "Support email or phone",
    whatsapp: "WhatsApp with country code (digits)",
    instagram: "Instagram username",
  },
  coupons: { coupon: "Active code (blank disables)", percent: "Discount %" },
};
export function Settings({ page }: { page: string }) {
  const { d } = useStore(),
    { save, busy } = useSave(),
    s = d.settings;
  return (
    <form
      className="box"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const config = {
          ...s,
          ...Object.fromEntries(
            Array.from(form.entries()).map(([k, v]) => [
              k,
              k === "coupon"
                ? String(v).trim().toUpperCase()
                : e.currentTarget
                      .querySelector('input[name="' + k + '"]')
                      ?.getAttribute("type") === "number"
                  ? Number(v)
                  : v,
            ]),
          ),
        };
        if (page === "delivery")
          config.zones = String(form.get("zones"))
            .trim()
            .split(/\n+/)
            .map((row) => {
              const [pin, km] = row.trim().split(/\s+/);
              return { pin, km: Number(km) };
            });
        if (page === "cart-settings") {
          config.open = form.has("open");
          config.cod = form.has("cod");
        }
        save({ action: "settings", settings: config });
      }}
    >
      {Object.entries(groups[page]).map(([k, v]) => {
        const type = ["start", "end"].includes(k)
          ? "time"
          : [
                "coupon",
                "location",
                "eta",
                "announcement",
                "contact",
                "whatsapp",
                "instagram",
              ].includes(k)
            ? "text"
            : "number";
        return (
          <label key={k}>
            {v}
            <input
              name={k}
              type={type}
              min={type === "number" ? 0 : undefined}
              defaultValue={String(
                s[k as keyof Config] ??
                  (k === "hold" ? 10 : type === "number" ? 0 : ""),
              )}
            />
          </label>
        );
      })}
      {page === "delivery" && (
        <label>
          PIN code and km, one pair per line
          <textarea
            rows={8}
            required
            name="zones"
            defaultValue={s.zones.map((z) => z.pin + " " + z.km).join("\n")}
          />
        </label>
      )}
      {page === "cart-settings" && (
        <>
          <label>
            <input type="checkbox" name="open" defaultChecked={s.open} /> Accept
            orders
          </label>
          <label>
            <input type="checkbox" name="cod" defaultChecked={s.cod} /> Cash on
            delivery
          </label>
        </>
      )}
      <button className="primary" disabled={busy}>
        Save changes
      </button>
    </form>
  );
}

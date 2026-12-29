"use client";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { Plus, ArrowRight } from "lucide-react";
import { useStore, Pin, Crumb, query, categories } from "./Store";
import { Reveal } from "./Motion";
import { Stepper } from "./shared";
import { type Product, money, productPath, slug } from "@/lib/market";
export function CategoryList() {
  const { d } = useStore();
  return (
    <Reveal>
      <div className="circles">
        {categories(d).map((p, i) => (
          <a
            href={"/categories/" + slug(p.category)}
            key={p.id}
            className="reveal-item"
            style={{ transitionDelay: `${i * 45}ms` }}
          >
            <img src={p.image} alt="" />
            {p.category}
          </a>
        ))}
      </div>
    </Reveal>
  );
}
export function Stock({ p }: { p: Product }) {
  return (
    <small className="stock">
      {p.stock < p.min
        ? "Sold out"
        : (p.stock <= (p.low ?? 5) ? "Only " : "") + p.stock + " kg left"}
    </small>
  );
}
function Price({ p }: { p: Product }) {
  return (
    <strong>
      {money(p.price)} <small>/ kg</small>{" "}
      {p.original && p.original > p.price ? (
        <del>{money(p.original)}</del>
      ) : null}
    </strong>
  );
}
export function Flowers({ list }: { list: Product[] }) {
  const { d, cart, change } = useStore();
  return (
    <Reveal>
      <div className="grid">
        {list.map((p, i) => {
          const n = cart[p.id] || 0,
            url = productPath(p),
            max = Math.min(p.stock, p.max);
          return (
            <article
              key={p.id}
              className="card reveal-item"
              style={{ transitionDelay: `${(i % 4) * 65}ms` }}
            >
            <a className="photo" href={url}>
              <img loading="lazy" src={p.image} alt={p.name} />
              <Stock p={p} />
            </a>
            <div className="info">
              <a className="flower" href={url}>
                {p.name}
              </a>
              <small>
                Min. {p.min} kg · Max. {p.max} kg
              </small>
              <Price p={p} />
              {n ? (
                <Stepper
                  n={n}
                  min={p.min}
                  max={max}
                  set={(v) => change(p.id, v)}
                />
              ) : (
                <button
                  className="add"
                  disabled={!d.settings.open || max < p.min}
                  onClick={() => change(p.id, p.min)}
                >
                  {!d.settings.open ? (
                    "Orders paused"
                  ) : max < p.min ? (
                    "Sold out"
                  ) : (
                    <>
                      <Plus size={17} />
                      Add to cart
                    </>
                  )}
                </button>
              )}
            </div>
          </article>
        );
      })}
      </div>
    </Reveal>
  );
}
export function Shop() {
  const { d } = useStore(),
    path = usePathname(),
    category = categories(d).find(
      (p) => "/categories/" + slug(p.category) === path,
    )?.category;
  const [q, search] = useState(query("q")),
    [cat, pick] = useState(category || ""),
    [sort, sortBy] = useState("Featured"),
    [available, check] = useState(false),
    [min, lower] = useState(""),
    [max, upper] = useState(""),
    [limit, more] = useState(8);
  const list = d.products.filter(
    (p) =>
      (!cat || p.category === cat) &&
      p.name.toLowerCase().includes(q.trim().toLowerCase()) &&
      (!available || p.stock >= p.min) &&
      p.price >= Number(min) &&
      (!max || p.price <= Number(max)),
  );
  list.sort((a, b) =>
    sort === "Lowest price"
      ? a.price - b.price
      : sort === "Highest price"
        ? b.price - a.price
        : sort === "Newest"
          ? (b.created || 0) - (a.created || 0)
          : sort === "Popularity"
            ? (d.popularity[b.id] || 0) - (d.popularity[a.id] || 0)
            : 0,
  );
  if (path.startsWith("/categories/") && !category)
    return <a href="/categories">Category unavailable · View categories</a>;
  return (
    <>
      <Crumb
        name={category || "Shop"}
        parent={category ? "Categories" : undefined}
      />
      <div className="row">
        <h2>{category || "Shop flowers"}</h2>
        <span>{list.length} products</span>
      </div>
      <div className="filters">
        <input
          type="search"
          placeholder="Search flowers"
          aria-label="Search flowers"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        {!category && (
          <select
            aria-label="Category"
            value={cat}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">All categories</option>
            {categories(d).map((p) => (
              <option key={p.id}>{p.category}</option>
            ))}
          </select>
        )}
        <select
          value={sort}
          aria-label="Sort"
          onChange={(e) => sortBy(e.target.value)}
        >
          {[
            "Featured",
            "Lowest price",
            "Highest price",
            "Popularity",
            "Newest",
          ].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <input
          type="number"
          min="0"
          value={min}
          onChange={(e) => lower(e.target.value)}
          placeholder="Min ₹"
          aria-label="Minimum price"
        />
        <input
          type="number"
          min="0"
          value={max}
          onChange={(e) => upper(e.target.value)}
          placeholder="Max ₹"
          aria-label="Maximum price"
        />
        <label>
          <input
            type="checkbox"
            checked={available}
            onChange={(e) => check(e.target.checked)}
          />{" "}
          In stock
        </label>
        <a href="/shop">Clear filters</a>
      </div>
      <Flowers list={list.slice(0, limit)} />
      {!list.length && (
        <p>No matching flowers. Try another category or price.</p>
      )}
      {list.length > limit && (
        <button className="add full" onClick={() => more(limit + 8)}>
          Load more
        </button>
      )}
    </>
  );
}
export function Details() {
  const { d, change, cart } = useStore(),
    path = usePathname(),
    p = d.products.find((x) => productPath(x) === path);
  const [n, set] = useState(p?.min || 1),
    [image, view] = useState(p?.image);
  if (!p) return <a href="/shop">Flower unavailable · Return to shop</a>;
  const max = Math.min(p.stock, p.max),
    disabled = n > max || n < p.min || !d.settings.open;
  return (
    <>
      <Crumb name={p.name} parent="Shop" />
      <section className="columns">
        <div>
          <img className="detail" src={image} alt={p.name} />
          <div className="thumbs">
            {[p.image, ...(p.images || [])].map((src) => (
              <button key={src} onClick={() => view(src)}>
                <img src={src} alt={"View " + p.name} />
              </button>
            ))}
          </div>
        </div>
        <div>
          <Stock p={p} />
          <h2>{p.name}</h2>
          <a href={"/categories/" + slug(p.category)}>
            {p.category} <ArrowRight size={15} />
          </a>
          <p>
            {p.description ||
              "Fresh " +
                p.name.toLowerCase() +
                " sold loose by weight. Natural colours and flower sizes may vary."}
          </p>
          <Price p={p} />
          <p>
            {p.min}–{p.max} kg per order
          </p>
          <div className="row">
            <Stepper min={p.min} max={max} n={n} set={(v) => set(v || p.min)} />
            <strong>{money(p.price * n)}</strong>
          </div>
          <Pin />
          <div className="actions stick">
            <button
              className="add"
              disabled={disabled}
              onClick={() => change(p.id, n)}
            >
              {cart[p.id] ? "Update cart" : "Add to cart"}
            </button>
            <button
              className="primary"
              disabled={disabled}
              onClick={() =>
                location.assign("/checkout?buy=" + p.id + "&kg=" + n)
              }
            >
              Buy now
            </button>
          </div>
          <a href="/cart" className="full">
            View cart →
          </a>
        </div>
      </section>
      <h3>You may also like</h3>
      <Flowers list={d.products.filter((v) => v.id !== p.id).slice(0, 4)} />
    </>
  );
}

"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight, Search, ShoppingBag, SlidersHorizontal } from "lucide-react";
import { useStore, Pin, Crumb, query, categories } from "./Store";
import { Reveal } from "./Motion";
import { Stepper } from "./shared";
import { type Product, money, productPath, delivery } from "@/lib/market";
import { ProductImage } from "./ProductImage";
import { availablePurchaseMaximum, productAvailability, productMatches } from "@/lib/product";

export function CategoryList() {
  const { d } = useStore(), path = usePathname();
  return <Reveal><div className="circles category-strip">
    {categories(d).filter((item) => item.visible).map((item, i) => <a href={`/categories/${item.slug}`} key={item.id} className={`reveal-item ${path === `/categories/${item.slug}` ? "selected" : ""}`} style={{ transitionDelay: `${i * 35}ms` }}>
      <ProductImage src={item.image} alt={`${item.name} category`} loading="lazy" />
      <span>{item.name}</span>{item.tamilName && <small lang="ta">{item.tamilName}</small>}
    </a>)}
  </div></Reveal>;
}

export function ProductSection({ title, list, href = "/shop", action = "View all" }: { title: string; list: Product[]; href?: string; action?: string }) {
  if (!list.length) return null;
  return <section className="product-section"><div className="heading section-heading"><h2>{title}</h2><a href={href}>{action} <ArrowRight size={16} /></a></div><Flowers list={list} /></section>;
}

export function Stock({ p }: { p: Product }) {
  const status = productAvailability(p);
  return <small className={`stock stock-${status}`}><i aria-hidden="true" />{status === "preorder" ? "Pre-order" : status === "unavailable" || p.stock < p.min ? "Unavailable" : `${p.stock} kg available`}</small>;
}

function Enquiry({ product, compact = false }: { product: Product; compact?: boolean }) {
  const { d } = useStore();
  if (d.catalogueDemo) return <a className="preorder-info" href="/contact">Enquiry only</a>;
  const message = `Hello, I would like to enquire about ${product.name}.`;
  const href = d.settings.whatsapp ? `https://wa.me/${d.settings.whatsapp}?text=${encodeURIComponent(message)}` : d.settings.contact && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.settings.contact) ? `mailto:${d.settings.contact}?subject=${encodeURIComponent("Product enquiry")}&body=${encodeURIComponent(message)}` : "";
  return href ? <a className={`add preorder-enquiry ${compact ? "compact" : ""}`} href={href} target={href.startsWith("https:") ? "_blank" : undefined} rel={href.startsWith("https:") ? "noreferrer" : undefined}>Enquire about pre-order</a> : <small className="preorder-info">Pre-order · Contact details are not available yet.</small>;
}

function Price({ p }: { p: Product }) { const { d } = useStore(); if (d.catalogueDemo) return <strong>{money(p.price)} <small>Indicative</small></strong>; return <strong>{money(p.price)} <small>/ kg</small>{p.original && p.original > p.price ? <> <del>{money(p.original)}</del></> : null}</strong>; }

export function Flowers({ list }: { list: Product[] }) {
  const { d, cart, change } = useStore();
  const otherKg = (id: string) => Object.entries(cart).reduce((sum, [key, kg]) => sum + (key === id ? 0 : kg), 0);
  return <div className="grid">{list.map((p) => {
    const n = cart[p.id] || 0, max = availablePurchaseMaximum(p, otherKg(p.id), d.settings.limit), status = productAvailability(p), url = productPath(p);
    return <article key={p.id} className={d.catalogueDemo ? "card demo-flower" : "card"}>
      <a className="photo" href={url}><ProductImage loading="lazy" src={p.image} alt={p.name + (p.tamilName ? ` (${p.tamilName})` : "")} />{!d.catalogueDemo && <Stock p={p} />}</a>
      <div className="info"><a className="flower" href={url}><span>{p.name}</span>{p.tamilName && <span className="flower-tamil" lang="ta">({p.tamilName})</span>}</a>{!d.catalogueDemo && <small className="purchase-limits">Minimum {p.min} kg</small>}<Price p={p} />
        {d.catalogueDemo ? (status === "preorder" && <Enquiry product={p} compact />) : status === "preorder" ? <><small className="preorder-badge">Pre-order</small><Enquiry product={p} compact /></> : n > 0 ? <><Stepper n={n} min={p.min} max={max} set={(value) => change(p.id, value)} label={p.name} />{n >= max && <small className="quantity-limit" role="status">{max === p.stock ? `Only ${p.stock} kg available` : max === p.max ? `Maximum ${p.max} kg per order` : `Maximum ${d.settings.limit} kg per order`}</small>}</> : <button className="add quick-add" disabled={!d.settings.open || max < p.min || status === "unavailable"} onClick={() => change(p.id, p.min)}>{!d.settings.open ? "Orders paused" : status === "unavailable" || max < p.min ? "Unavailable" : "ADD"}</button>}
      </div>
    </article>;
  })}</div>;
}

export function Shop() {
  const { d, pin } = useStore(), path = usePathname(), items = categories(d).filter((item) => item.visible);
  const routeCategory = items.find((item) => `/categories/${item.slug}` === path);
  const [q, setQ] = useState(() => query("q")), [filter, setFilter] = useState(() => query("filter") || "all"), [sort, setSort] = useState(() => query("sort") || "featured"), [min, setMin] = useState(() => query("min")), [max, setMax] = useState(() => query("max")), [limit, setLimit] = useState(24);
  const updateUrl = (key: string, value: string) => { const next = new URLSearchParams(location.search); value ? next.set(key, value) : next.delete(key); history.pushState({}, "", location.pathname + (next.size ? `?${next}` : "")); };
  useEffect(() => { const sync = () => { const next = new URLSearchParams(location.search); setQ(next.get("q") || ""); setFilter(next.get("filter") || "all"); setSort(next.get("sort") || "featured"); setMin(next.get("min") || ""); setMax(next.get("max") || ""); }; addEventListener("popstate", sync); return () => removeEventListener("popstate", sync); }, []);
  const activeFilters = Number(filter !== "all") + Number(Boolean(min)) + Number(Boolean(max));
  const list = d.products.filter((p) => {
    const cat = items.find((item) => item.id === p.categoryId || item.name === p.category), inCategory = !routeCategory || p.categoryId === routeCategory.id || (!p.categoryId && p.category === routeCategory.name), status = productAvailability(p);
    return inCategory && productMatches(p, q, cat) && (filter === "all" || (filter === "available" && ["available", "low"].includes(status)) || (filter === "preorder" && status === "preorder") || (filter === "stock" && ["available", "low"].includes(status) && p.stock >= p.min)) && (!min || p.price >= Number(min)) && (!max || p.price <= Number(max));
  }).sort((a, b) => sort === "price-asc" ? a.price - b.price : sort === "price-desc" ? b.price - a.price : sort === "alpha" ? a.name.localeCompare(b.name) : 0);
  if (path.startsWith("/categories/") && !routeCategory) return <a href="/categories">Category unavailable · View categories</a>;
  return <section className="shop-shell">
    <aside className="shop-category-sidebar" aria-label="Product categories"><a className={!routeCategory ? "selected" : ""} href="/shop"><span className="shop-category-thumb"><ShoppingBag size={20} /></span><b>All Products</b></a>{items.map((item) => <a key={item.id} className={routeCategory?.id === item.id ? "selected" : ""} href={`/categories/${item.slug}`}><span className="shop-category-thumb"><ProductImage src={item.image} alt="" loading="lazy" /></span><b>{item.name}</b>{item.tamilName && <small lang="ta">{item.tamilName}</small>}</a>)}</aside>
    <main className="shop-main"><header className="shop-local-header"><a href="/" aria-label="Back to home"><ArrowLeft size={19} /></a><div className="grow"><strong>{routeCategory?.name || "All Products"}</strong><button type="button" className="shop-location-button" onClick={() => window.dispatchEvent(new Event("pookal:open-location"))}>Deliver to {pin || "choose PIN"}{pin && !delivery(d.settings, pin) ? " · check service" : ""}</button></div><button type="button" aria-label="Search products" onClick={() => window.dispatchEvent(new Event("pookal:focus-search"))}><Search size={19} /></button><a href="/cart" aria-label="Shopping cart"><ShoppingBag size={19} /></a></header>
      <div className="shop-category-banner">{routeCategory?.image && <ProductImage src={routeCategory.image} alt="" loading="lazy" />}<div><h1>{routeCategory?.name || "Shop flowers"}</h1>{routeCategory?.tamilName && <span lang="ta">{routeCategory.tamilName}</span>}<p>{routeCategory?.description || "Fresh flowers and decoration essentials for your needs."}</p></div></div>
      <div className="shop-filterbar"><div className="shop-filter-chips" aria-label="Availability filters">{[["all", "All"], ["available", "Available"], ["preorder", "Pre-order"], ["stock", "In stock"]].filter(([key]) => !d.catalogueDemo || ["all","preorder"].includes(key)).map(([key, title]) => <button key={key} className={filter === key ? "active" : ""} onClick={() => { setFilter(key); updateUrl("filter", key === "all" ? "" : key); }}>{title}</button>)}</div><label className="shop-sort">Sort<select value={sort} onChange={(event) => { setSort(event.target.value); updateUrl("sort", event.target.value === "featured" ? "" : event.target.value); }}><option value="featured">Featured</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="alpha">Alphabetical</option></select></label><details className="shop-filter-drawer"><summary><SlidersHorizontal size={16} /> Price</summary><div className="shop-filter-sheet"><h3>{d.catalogueDemo ? "Indicative price" : "Price per kg"}</h3><label>Minimum price<input type="number" min="0" value={min} onChange={(event) => { setMin(event.target.value); updateUrl("min", event.target.value); }} /></label><label>Maximum price<input type="number" min="0" value={max} onChange={(event) => { setMax(event.target.value); updateUrl("max", event.target.value); }} /></label><button type="button" onClick={() => { setMin(""); setMax(""); updateUrl("min", ""); updateUrl("max", ""); }}>Clear price</button></div></details><span className="active-filter-count">{activeFilters} filters · {list.length} products</span></div>
      <div className="row shop-title"><h2>{q ? `Results for “${q}”` : routeCategory?.name || "Browse all flowers"}</h2><span>{list.length} products</span></div><Flowers list={list.slice(0, limit)} />{!list.length && <p className="box">No matching products. Try another filter or category.</p>}{list.length > limit && <button className="add full" onClick={() => setLimit(limit + 24)}>Load more</button>}
    </main>
  </section>;
}

export function Details() {
  const { d, change, cart } = useStore(), path = usePathname(), p = d.products.find((x) => productPath(x) === path);
  const [n, set] = useState(p?.min || 1);
  useEffect(() => { if (p) set(cart[p.id] || p.min); }, [p?.id, cart[p?.id || ""]]);
  if (!p) return <a href="/shop">Flower unavailable · Return to shop</a>;
  const otherKg = Object.entries(cart).reduce((sum, [id, kg]) => sum + (id === p.id ? 0 : kg), 0), max = availablePurchaseMaximum(p, otherKg, d.settings.limit), status = productAvailability(p), disabled = n > max || n < p.min || max < p.min || !d.settings.open || ["preorder", "unavailable"].includes(status);
  const category = categories(d).find((item) => item.id === p.categoryId || item.name === p.category);
  return <><Crumb name={p.name} parent="Shop" /><section className="columns product-detail-columns"><div><ProductImage className="detail" loading="eager" src={p.image} alt={p.name + (p.tamilName ? ` (${p.tamilName})` : "")} /></div><div className="product-detail-copy">{!d.catalogueDemo && <Stock p={p} />}<h2>{p.name}{p.tamilName && <> <span className="detail-tamil" lang="ta">({p.tamilName})</span></>}</h2><a href={`/categories/${category?.slug || p.category}`}>{category?.name || p.category} <ArrowRight size={15} /></a>{d.catalogueDemo ? <>
      {p.description && <p>{p.description}</p>}
      <p><Price p={p} /></p>
      {status === "preorder" && <Enquiry product={p} />}
      <a className="full" href="/shop">Browse all flowers →</a>
    </> : <><p>{p.description || "Fresh " + p.name.toLowerCase() + " sold loose by weight. Natural colours and flower sizes may vary."}</p><Price p={p} /><p className="detail-limits">Minimum {p.min} kg · Maximum {availablePurchaseMaximum(p, 0, d.settings.limit)} kg</p>
    {status === "preorder" ? <Enquiry product={p} /> : <><div className="detail-purchase-row"><Stepper min={p.min} max={max} n={n} set={(v) => { if (v === 0) { if (cart[p.id]) change(p.id, 0); set(p.min); } else set(v); }} label={p.name} /><strong>{money(p.price * n)}</strong></div>{n >= max && <small className="quantity-limit" role="status">{max === p.stock ? `Only ${p.stock} kg available` : max === p.max ? `Maximum ${p.max} kg per order` : `Maximum ${d.settings.limit} kg per order`}</small>}</>}
    <Pin /><div className="actions stick detail-actions">{status !== "preorder" && <><button className="add" disabled={disabled} onClick={() => change(p.id, n)}>{cart[p.id] ? "Update cart" : "Add to cart"}</button><button className="primary" disabled={disabled} onClick={() => location.assign("/checkout?buy=" + p.id + "&kg=" + n)}>Buy now</button></>}</div><a href="/cart" className="full">View cart →</a></>}</div></section><h3>You may also like</h3><Flowers list={d.products.filter((v) => v.id !== p.id).slice(0, 4)} /></>;
}

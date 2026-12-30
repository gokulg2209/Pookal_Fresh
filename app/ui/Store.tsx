"use client";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  useId,
} from "react";
import {refreshDue} from "@/lib/dashboard";
import { usePathname } from "next/navigation";
import { api, Modal, Stepper } from "./shared";
import { useScrolled } from "./Motion";
import {
  type Cart,
  type Data,
  type Category,
  delivery, deliveryFee,
  slug,
  productPath,
  money,
} from "@/lib/market";
import {
  Search,
  X,
  ShoppingBag,
  Home,
  LayoutGrid,
  MapPin,
  Package,
  ChevronDown,
} from "lucide-react";
import { productMatches, productAvailability, availablePurchaseMaximum } from "@/lib/product";
import { ProductImage } from "./ProductImage";
import { WhatsAppIcon } from "./BrandIcons";
import {
  formatBusinessTime,
  formatWorkingDays,
  formatTelephone,
  telephoneHref,
  whatsappHref,
} from "@/lib/business";
export function get<T>(key: string, base: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? base;
  } catch {
    return base;
  }
}
export function put(k: string, v: unknown) {
  localStorage.setItem(k, JSON.stringify(v));
}
export function query(key: string) {
  return new URLSearchParams(location.search).get(key) || "";
}
type State = {
  d: Data;
  cart: Cart;
  change: (id: string, n: number) => void;
  pin: string;
  setPin: (s: string) => void;
  reload: () => Promise<void>;
  notify: (s: string) => void;
};
const Context = createContext<State | null>(null);
export const useStore = () => useContext(Context)!;
function LoadingVisual({ animate }: { animate: boolean }) {
  const [playing, setPlaying] = useState(false);
  const video = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (!animate) { setPlaying(false); return; }
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return;
    try {
      if (sessionStorage.getItem("pookal-loader-played") === "true") return;
      sessionStorage.setItem("pookal-loader-played", "true");
    } catch {
      // The in-memory guard still prevents replay during this mounted session.
    }
    setPlaying(true);
    const onMotionChange = (event: MediaQueryListEvent) => {
      if (event.matches) setPlaying(false);
    };
    motion.addEventListener("change", onMotionChange);
    return () => motion.removeEventListener("change", onMotionChange);
  }, [animate]);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setPlaying(false), 4000);
    const player = video.current;
    const attempt = player?.play();
    attempt?.catch(() => setPlaying(false));
    return () => window.clearTimeout(timer);
  }, [playing]);
  return playing ? (
    <video
      ref={video}
      autoPlay
      muted
      playsInline
      preload="metadata"
      poster="/pookal-mark.webp"
      aria-hidden="true"
      onEnded={() => setPlaying(false)}
      onError={() => setPlaying(false)}
    >
      <source src="/loaderp.mp4" type="video/mp4" onError={() => setPlaying(false)} />
    </video>
  ) : (
    <img className="store-loader-static" src="/pookal-mark.webp" alt="" />
  );
}
export function Store({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    desk = path.startsWith("/admin");
  const [d, data] = useState<Data>(),
    [cart, set] = useState<Cart>({}),
    [pin, pick] = useState(""),
    [message, say] = useState(""),
    [failed, fail] = useState(false);
  const board = path === "/admin/dashboard" || path === "/admin/reports";
  const scope = desk ? path : "store";
  const failures = useRef(0),
    attempt = useRef(0),
    abort = useRef<AbortController | null>(null);
  const cartRef = useRef<Cart>({});
  const seq = useRef(0),
    inFlight = useRef<
      { desk: boolean; sequence: number; promise: Promise<void> } | undefined
    >(undefined),
    currentData = useRef<Data | undefined>(undefined),
    previousDesk = useRef(desk);
  const reload = useCallback(async () => {
    if (inFlight.current?.desk === desk) return inFlight.current.promise;
    const n = ++seq.current;
    const controller = new AbortController();
    abort.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), board ? 20000 : 30000);
    attempt.current = Date.now();
    const promise = (async () => {
      try {
        const cursor = currentData.current?.cursor;
        const detail = scope.match(/^\/admin\/orders\/([^/]+)$/)?.[1];
        const suffix = board
          ? "&dashboard=1" + (cursor != null ? "&after=" + cursor : "")
          : detail
            ? "&detail=" + encodeURIComponent(detail)
            : desk
              ? "&view=" + encodeURIComponent(scope.split("/")[2] || "")
              : "";
        const response = await fetch(
          "/api/market" + (desk ? "?desk=1" + suffix : ""),
          { cache: "no-store", signal: controller.signal },
        );
        if (!response.ok) throw Error("Refresh failed");
        const fresh = (await response.json()) as Data;
        if (n === seq.current) {
          const previous = currentData.current;
          if (!previous || JSON.stringify(previous) !== JSON.stringify(fresh)) {
            currentData.current = fresh;
            data(fresh);
          }
          failures.current = 0;
          fail(false);
        }
      } catch {
        if (n === seq.current) {
          failures.current++;
          fail(true);
        }
      } finally {
        clearTimeout(timeout);
        if (inFlight.current?.sequence === n) inFlight.current = undefined;
      }
    })();
    inFlight.current = { desk, sequence: n, promise };
    return promise;
  }, [desk, board, scope]);
  useEffect(() => {
    function sync() {
      if (previousDesk.current !== desk) {
        previousDesk.current = desk;
        currentData.current = undefined;
        data(undefined);
      }
      set(get("bag", {}));
      cartRef.current = get("bag", {});
      pick(
        (current) =>
          current ||
          sessionStorage.getItem("zone") ||
          get<{ pin?: string }>("guest", {}).pin ||
          "",
      );
      void reload();
    }
    function restore(e: PageTransitionEvent) {
      if (e.persisted) sync();
    }
    function onFocus() {
      if (!document.hidden) void reload();
    }
    function onVisibility() {
      if (!document.hidden) void reload();
    }
    sync();
    window.addEventListener("pageshow", restore);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    if (!desk) window.addEventListener("storage", sync);
    const id = setInterval(
      () => {
        if (
          (!desk && !document.hidden) ||
          (board &&
            refreshDue(
              !document.hidden,
              !!inFlight.current,
              Date.now() - attempt.current,
              failures.current,
            ))
        )
          void reload();
      },
      board ? 1000 : 30000,
    );
    return () => {
      clearInterval(id);
      seq.current++;
      abort.current?.abort();
      inFlight.current = undefined;
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("storage", sync);
    };
  }, [desk, reload]);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => say(""), 2600);
      return () => clearTimeout(t);
    }
  }, [message]);
  function change(id: string, n: number) {
    const current = cartRef.current;
    const next = id ? { ...current } : {};
    if (n) next[id] = n;
    else delete next[id];
    const prices = get<Record<string, number>>("prices", {});
    if (!n) delete prices[id];
    else {
      const p = d?.products.find((p) => p.id === id);
      if (
        !p ||
        !Number.isInteger(n) ||
        n < 1 ||
        (n > (current[id] || 0) &&
          (!d?.settings.open ||
            n < p.min ||
            n > availablePurchaseMaximum(p, 0, d.settings.limit) ||
            (p.availability && p.availability !== "regular") ||
            Object.values(next).reduce((v, k) => v + k, 0) > d.settings.limit))
      )
        return say("Check availability and quantity limits.");
      if (!current[id]) prices[id] = p.price;
    }
    put("prices", id ? prices : {});
    cartRef.current = next;
    set(next);
    put("bag", next);
    if (id && n && !cart[id]) say("Added to cart");
  }
  const loader = !d && (
    <div
      className={desk ? "store-loading desk-loading" : "store-loading"}
      ref={(node) => {
        if (node && desk)
          node.dataset.theme = get(
            "desk-dark",
            matchMedia("(prefers-color-scheme: dark)").matches,
          )
            ? "dark"
            : "light";
      }}
      role={failed ? "alert" : "status"}
      aria-label={!failed ? (desk ? "Loading admin" : "Loading flower catalogue") : undefined}
    >
      {failed ? (
        <div className="store-load-error">
          <Logo />
          <p>
            {desk
              ? "Dashboard unavailable. Check your connection."
              : "We could not load today’s flower catalogue."}
          </p>
          <button className="primary" onClick={reload}>
            Try again
          </button>
        </div>
      ) : (
        <div className="store-loading-content">
          <div className="store-loader-visual" aria-hidden="true">
            <LoadingVisual animate={!desk && !path.startsWith("/order") && !["/cart", "/checkout", "/payment"].includes(path)} />
          </div>
          <div className="store-skeleton" aria-hidden="true">
            <div />
            <div />
            <div />
            <div />
          </div>
        </div>
      )}
    </div>
  );
  return (
    <>
      {loader}
      {d && (
        <Context.Provider
          value={{
            d,
            cart,
            change,
            pin,
            setPin: (p) => {
              pick(p);
              if(path==="/checkout") sessionStorage.removeItem("zone");
              else sessionStorage.setItem("zone",p);
            },
            reload,
            notify: say,
          }}
        >
          {failed && (
            <button className={desk?"desk-retry":"warn"} onClick={reload}>
              {desk?"Offline or stale data. Retry":"Market refresh failed. Retry"}
            </button>
          )}
          {desk ? (
            children
          ) : (
            <>
              <Navigation />
              <main className="wrap content">
                {d.catalogueDemo && <aside className="catalogue-demo" role="note"><strong>Demonstration catalogue</strong> Indicative prices only. Prices and selling units are subject to confirmation. Ordering is disabled.</aside>}
                {d.catalogueDemo && ["/cart", "/checkout"].includes(path)
                  ? <a className="primary" href="/shop">Browse the catalogue</a> : children}
              </main>
              <Footer />
              { !["/cart","/checkout","/payment"].includes(path) && <MobileBottomNavigation /> }
              {!d.catalogueDemo && <FloatingCart />}
            </>
          )}
          {message && (
            <div role="status" className="toast">
              {message}
              {message === "Added to cart" && <a href="/cart">View cart →</a>}
            </div>
          )}
        </Context.Provider>
      )}
    </>
  );
}
export function Logo() {
  return (
    <a className="brand" href="/" aria-label="Pookal home">
      <img className="brand-logo" width="128" height="35" src="/pookal-logo-compact.webp" alt="Pookal" />
      <img className="brand-mark" width="36" height="36" src="/pookal-mark.webp" alt="" aria-hidden="true" />
    </a>
  );
}
export function Pin() {
  const {
      pin,
      setPin,
      d: { settings: s, demo },
    } = useStore(),
    zone = delivery(s, pin);
  return (
    <div>
      <label>
        Delivery PIN code
        <input
          value={pin}
          autoComplete="postal-code" inputMode="numeric"
          maxLength={6}
          placeholder="Enter 6 digits"
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
        />
      </label>
      {pin.length === 6 && (
        <p className={zone ? "hint" : "warn"}>
          {zone
            ? "Delivery available · " + zone.km + " km" + (s.eta ? " · " + s.eta : "") + " · Delivery fee from " + money(deliveryFee(s,pin))
            : "We don’t deliver to this PIN code yet."}
        </p>
      )}
      {s.free ? <small>Free delivery above {money(s.free)} where serviceable.</small> : null}
      {demo && <small>Test catalogue and sample delivery zones.</small>}
    </div>
  );
}
export function categories(d: Data): Category[] {
  if (d.categories?.length) return [...d.categories].sort((a, b) => a.displayOrder - b.displayOrder);
  const seen = new Set<string>();
  return d.products.flatMap((product, index) => {
    const id = slug(product.category);
    if (seen.has(id)) return [];
    seen.add(id);
    return [{ id, name: product.category, slug: id, image: product.image, displayOrder: index, visible: true }];
  });
}
function DeliverySelector({ onClick, mobile = false }: { onClick: () => void; mobile?: boolean }) {
  const { pin, d } = useStore();
  const service = delivery(d.settings, pin);
  return <button type="button" className={`delivery-selector ${mobile ? "delivery-mobile" : ""}`} onClick={onClick} aria-label="Change delivery PIN code">
    <MapPin size={19} />
    <span><small>{mobile ? "Deliver to" : "Delivery location"}</small><strong>{service ? pin : pin ? "Check " + pin : "Choose PIN"}</strong></span>
    <ChevronDown size={16} />
  </button>;
}

function SearchBar() {
  const { d, cart, change } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [focused, setFocused] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [active, setActive] = useState(0);
  const suggestionsId = useId();
  useEffect(() => {
    setQ(query("q"));
    setRecent(get("recent-searches", [] as string[]));
    const focus = () => { if (input.current?.offsetParent !== null) input.current?.focus(); };
    window.addEventListener("pookal:focus-search", focus);
    return () => window.removeEventListener("pookal:focus-search", focus);
  }, []);
  const term = q.trim();
  const results = term ? d.products.filter((p) => productMatches(p, term, categories(d).find((item) => item.id === p.categoryId || item.name === p.category))).slice(0, 5) : [];
  function submit(value = q) {
    const normalized = value.trim();
    if (!normalized) { window.location.assign("/shop"); return; }
    const next = [normalized, ...recent.filter((item) => item.toLowerCase() !== normalized.toLowerCase())].slice(0, 5);
    setRecent(next);
    put("recent-searches", next);
    window.location.assign("/shop?q=" + encodeURIComponent(normalized));
  }
  return <div className="search-wrap">
    <form className="store-search" role="search" onSubmit={(event) => { event.preventDefault(); if (focused && results[active]) window.location.assign(productPath(results[active])); else submit(); }}>
      <Search size={19} aria-hidden="true" />
      <input ref={input} type="text" value={q} onChange={(event) => { setQ(event.target.value); setActive(0); }} onKeyDown={(event) => {
        if (event.key === "ArrowDown" && results.length) { event.preventDefault(); setActive((value) => (value + 1) % results.length); }
        if (event.key === "ArrowUp" && results.length) { event.preventDefault(); setActive((value) => (value + results.length - 1) % results.length); }
        if (event.key === "Escape") setFocused(false);
      }} onFocus={() => setFocused(true)} onBlur={() => window.setTimeout(() => setFocused(false), 150)} aria-label="Search flowers and categories" aria-expanded={focused && (!!term || recent.length > 0)} aria-controls={suggestionsId} placeholder="Search flowers, colours or categories" />
      {q && <button type="button" className="search-clear" aria-label="Clear search" onMouseDown={(event) => event.preventDefault()} onClick={() => { setQ(""); input.current?.focus(); }}><X size={17} /></button>}
      <button className="search-submit" aria-label="Search"><Search size={18} /></button>
    </form>
    {focused && (term || recent.length > 0) && <div className="search-suggestions" id={suggestionsId} role="group" aria-label="Search suggestions">
      {term ? results.length ? results.map((p, index) => {
        const inCart = cart[p.id] || 0;
        const otherKg = Object.entries(cart).reduce((sum, [id, kg]) => sum + (id === p.id ? 0 : kg), 0);
        const max = availablePurchaseMaximum(p, otherKg, d.settings.limit);
        const available = d.settings.open && p.availability !== "preorder" && p.availability !== "unavailable" && max >= p.min;
        return <div className={`search-result ${index === active ? "active" : ""}`} key={p.id}>
          <a className="search-result-link" href={productPath(p)}>
            <ProductImage src={p.image} alt="" />
            <span className="search-result-copy"><strong>{p.name}{p.tamilName && <> <span lang="ta">({p.tamilName})</span></>}</strong><small>{d.catalogueDemo ? `${money(p.price)} · Indicative` : <>{money(p.price)} / kg · {productAvailability(p) === "unavailable" ? "Out of stock" : productAvailability(p) === "low" ? `Low stock · ${p.stock} kg` : `${p.stock} kg available`}</>}</small></span>
          </a>
          {d.catalogueDemo ? null : inCart > 0 ? <Stepper n={inCart} min={p.min} max={max} set={(value) => change(p.id, value)} label={p.name} /> : <button type="button" className="search-quick-add" disabled={!available} onMouseDown={(event) => event.preventDefault()} onClick={() => change(p.id, p.min)}>{!d.settings.open ? "Paused" : max < p.min ? "Unavailable" : "Add"}</button>}
        </div>;
      }) : <p>No flowers found. Try a flower or category name.</p> : <>
        <small>Recent searches</small>
        {recent.map((item) => <button type="button" key={item} onMouseDown={(event) => event.preventDefault()} onClick={() => submit(item)}>{item}</button>)}
      </>}
      {term && <button type="button" className="search-all" onMouseDown={(event) => event.preventDefault()} onClick={() => submit()}>View all matches for “{q.trim()}”</button>}
    </div>}
  </div>;
}

function CartButton() {
  const { cart, d } = useStore();
  const count = Object.keys(cart).length;
  const subtotal = Object.entries(cart).reduce((sum, [id, kg]) => sum + (d.products.find((p) => p.id === id)?.price || 0) * kg, 0);
  return <a className="header-cart" href="/cart" aria-label={`Cart, ${count} items, subtotal ${money(subtotal)}`}><span className="header-cart-icon"><ShoppingBag size={20} /><b>{count}</b></span><span><small>Cart</small><strong>{money(subtotal)}</strong></span></a>;
}

function Navigation() {
  const { pin, d } = useStore();
  const path = usePathname();
  const scrolled = useScrolled(4);
  const [locationOpen, openLocation] = useState(false);
  useEffect(() => {
    const open = () => openLocation(true);
    window.addEventListener("pookal:open-location", open);
    return () => window.removeEventListener("pookal:open-location", open);
  }, []);
  return <>
    {!d.catalogueDemo && d.settings.announcement && <div className="store-announcement">{d.settings.announcement}</div>}
    <header className={`store-header ${scrolled ? "is-scrolled" : ""}`}>
      <div className="wrap store-header-inner">
        <div className="desktop-header">
          <Logo />
          <DeliverySelector onClick={() => openLocation(true)} />
          <SearchBar />
          <a className={`header-orders ${path.startsWith("/orders") ? "active" : ""}`} href="/orders"><Package size={19} /><span>My orders</span></a>
          {!d.catalogueDemo && <CartButton />}
        </div>
        <div className="mobile-header-top">
          <DeliverySelector mobile onClick={() => openLocation(true)} />
          <Logo />
          <a className="mobile-orders" href="/orders" aria-label="My orders"><Package size={20} /></a>
        </div>
        <div className="mobile-header-search"><SearchBar /></div>
      </div>
      <nav className="category-nav" aria-label="Flower categories"><div className="wrap category-nav-inner"><a href="/shop">All flowers</a>{categories(d).map((item) => <a key={item.id} href={`/categories/${item.slug}`}>{item.name}</a>)}</div></nav>
    </header>
    {locationOpen && <Modal title="Delivery location" close={() => openLocation(false)}><p>Enter your six-digit PIN code to check delivery availability.</p><Pin /><button type="button" className="primary full" disabled={!delivery(d.settings, pin)} onClick={() => openLocation(false)}>{delivery(d.settings, pin) ? "Use this PIN" : "Enter a serviceable PIN"}</button></Modal>}
  </>;
}

function MobileBottomNavigation() {
  const { cart } = useStore();
  const path = usePathname();
  const active = (url: string) => path === url || path.startsWith(url + "/");
  const items = [
    { label: "Home", href: "/", Icon: Home },
    { label: "Categories", href: "/categories", Icon: LayoutGrid },
    { label: "Search", href: "", Icon: Search },
    { label: "Orders", href: "/orders", Icon: Package },
    { label: "Cart", href: "/cart", Icon: ShoppingBag },
  ];
  return <nav className="mobile-bottom-nav" aria-label="Main navigation">{items.map(({ label, href, Icon }) => href ? <a key={label} href={href} className={active(href) ? "active" : ""} aria-current={active(href) ? "page" : undefined}><span className="bottom-icon"><Icon size={19} />{label === "Cart" && Object.keys(cart).length > 0 && <b className="bottom-badge">{Object.keys(cart).length}</b>}</span><small>{label}</small></a> : <button key={label} type="button" onClick={() => window.dispatchEvent(new Event("pookal:focus-search"))}><span className="bottom-icon"><Icon size={19} /></span><small>{label}</small></button>)}</nav>;
}

function FloatingCart() {
  const { cart, d } = useStore();
  const path = usePathname();
  const entries = Object.entries(cart);
  if (!entries.length || ["/cart", "/checkout", "/payment", "/order-success"].includes(path)) return null;
  const weight = entries.reduce((sum, [, kg]) => sum + kg, 0);
  const subtotal = entries.reduce((sum, [id, kg]) => sum + (d.products.find((p) => p.id === id)?.price || 0) * kg, 0);
  const needsReview = entries.some(([id, kg]) => { const product = d.products.find((p) => p.id === id); return !product || kg > availablePurchaseMaximum(product, 0, d.settings.limit); });
  return <aside className="floating-cart" aria-label="Cart summary"><div className="floating-cart-summary"><strong>{entries.length} {entries.length === 1 ? "item" : "items"}</strong><span>{weight} kg</span><b>{money(subtotal)}</b>{needsReview && <small>Check availability</small>}{!d.settings.open && <small>Ordering paused</small>}</div><a href="/cart">View cart <span aria-hidden="true">→</span></a></aside>;
}
export function Contact() {
  const info = useStore().d.settings.businessInfo;
  const workingDays = formatWorkingDays(info.workingDays);
  return (
    <div className="stack footer-contact-list">
      <address>{info.address}</address>
      <div className="footer-primary-contact">
        <a href={telephoneHref(info.primaryPhone)}>{formatTelephone(info.primaryPhone)}</a>
        {info.whatsappVisible && <a className="footer-whatsapp" href={whatsappHref(info.whatsappNumber)} aria-label={`Open WhatsApp conversation with ${info.displayName}`} target="_blank" rel="noreferrer"><WhatsAppIcon size={17} /> WhatsApp</a>}
      </div>
      {info.additionalPhones.map((phone) => <a key={phone} href={telephoneHref(phone)}>{formatTelephone(phone)}</a>)}
      <span>Business hours: {formatBusinessTime(info.openingTime)} – {formatBusinessTime(info.closingTime)} IST</span>
      {workingDays && <span>Working days: {workingDays}</span>}
      {info.email && <a href={`mailto:${info.email}`}>{info.email}</a>}
      <a className="footer-directions" href={info.mapsUrl} target="_blank" rel="noreferrer">Google Maps directions ↗</a>
    </div>
  );
}
function Footer() {
  const { d } = useStore();
  const quickLinks = [["Home", "/"], ["Shop", "/shop"], ["Categories", "/categories"], ["About Us", "/about"], ["Contact Us", "/contact"], ["My Orders", "/orders"], ["FAQ", "/faq"]];
  const policyLinks = [["Privacy Policy", "/privacy-policy"], ["Terms and Conditions", "/terms"], ["Shipping Policy", "/shipping-policy"], ["Refund Policy", "/refund-policy"]];
  return (
    <footer className="store-footer">
      <div className="wrap foot footer-grid">
        <div>
          <Logo />
          <p>
            Fresh wholesale flowers from Koyambedu, Chennai. Explore daily flower prices and availability with Pookal.
          </p>
        </div>
        <div>
          <b>Quick links</b>
          {quickLinks.map(([label, href]) => <a key={href} href={href}>{label}</a>)}
        </div>
        <div>
          <b>Customer information</b>
          {policyLinks.map(([label, href]) => <a key={href} href={href}>{label}</a>)}
        </div>
        <div>
          <b>Visit and contact</b>
          <Contact />
        </div>
      </div>
      <div className="wrap copyright">
        © {new Date().getFullYear()} {d.settings.businessInfo.displayName}. All rights reserved.{d.catalogueDemo ? " · Demonstration catalogue" : d.demo ? " · Sample catalogue and test checkout" : ""}
      </div>
    </footer>
  );
}
export function Crumb({ name, parent }: { name: string; parent?: string }) {
  return (
    <div className="crumb">
      <a href="/">Home</a> /{" "}
      {parent && (
        <>
          <a href={"/" + slug(parent)}>{parent}</a> /{" "}
        </>
      )}
      {name}
    </div>
  );
}

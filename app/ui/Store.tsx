"use client";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useRef,
} from "react";
import { usePathname } from "next/navigation";
import { api, Modal } from "./shared";
import { useScrolled } from "./Motion";
import {
  type Cart,
  type Data,
  delivery,
  slug,
  productPath,
} from "@/lib/market";
import {
  Search,
  ShoppingBag,
  Menu,
  Home,
  LayoutGrid,
  MapPin,
  Package,
  Flower2,
  ChevronDown,
  Truck,
} from "lucide-react";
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
export function Store({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    desk = path.startsWith("/admin");
  const [d, data] = useState<Data>(),
    [showVideo, setShowVideo] = useState(false),
    [ready, setReady] = useState(false),
    [exiting, setExiting] = useState(false),
    [loaderDone, setLoaderDone] = useState(false),
    [cart, set] = useState<Cart>({}),
    [pin, pick] = useState(""),
    [message, say] = useState(""),
    [failed, fail] = useState(false);
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const n = ++seq.current;
    try {
      const fresh = await api<Data>(undefined, desk);
      if (n === seq.current) {
        data(fresh);
        fail(false);
      }
    } catch {
      fail(true);
    }
  }, [desk]);
  useEffect(() => {
    function sync() {
      set(get("bag", {}));
      pick(get("pin", ""));
      void reload();
    }
    function restore(e: PageTransitionEvent) {
      if (e.persisted) sync();
    }
    sync();
    window.addEventListener("pageshow", restore);
    window.addEventListener("storage", sync);
    const id = setInterval(() => {
      if (!desk && !document.hidden) void reload();
    }, 30000);
    return () => {
      clearInterval(id);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("storage", sync);
    };
  }, [desk, reload]);
  useLayoutEffect(() => {
    try {
      const nav = performance.getEntriesByType("navigation")[0] as
        | PerformanceNavigationTiming
        | undefined;
      const navType = nav?.type;
      const fromSameOrigin =
        typeof document !== "undefined" &&
        document.referrer.startsWith(window.location.origin);

      // Skip the intro video only when navigating internally between pages or using back/forward
      if (navType === "back_forward" || (navType !== "reload" && fromSameOrigin)) {
        setLoaderDone(true);
        return;
      }
    } catch {
      // Ignore navigation timing errors and fall back to showing the intro loader
    }
    setShowVideo(true);
    const t = setTimeout(() => setReady(true), 2000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (showVideo && d && ready && !exiting) {
      const start = requestAnimationFrame(() => setExiting(true));
      const done = setTimeout(() => setLoaderDone(true), 620);
      return () => {
        cancelAnimationFrame(start);
        clearTimeout(done);
      };
    }
  }, [showVideo, d, ready, exiting]);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => say(""), 2600);
      return () => clearTimeout(t);
    }
  }, [message]);
  function change(id: string, n: number) {
    const next = id ? { ...cart } : {};
    if (n) next[id] = n;
    else delete next[id];
    set(next);
    put("bag", next);
    if (id && n && !cart[id]) say("Added to cart");
  }
  const loader = !loaderDone && (
    <div
      className={`loading ${exiting ? "is-exiting" : ""}`}
      aria-hidden={exiting}
    >
      {!d && failed ? (
        <div className="loading-error">
          <Logo />
          <button className="primary" onClick={reload}>
            Could not load the market. Retry
          </button>
        </div>
      ) : showVideo ? (
        <div className="video-loader" aria-label="Opening market">
          <video
            src="/loaderp.mp4"
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
          />
        </div>
      ) : null}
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
              put("pin", p);
            },
            reload,
            notify: say,
          }}
        >
          {failed && (
            <button className="warn" onClick={reload}>
              Market refresh failed. Retry
            </button>
          )}
          {desk ? (
            children
          ) : (
            <>
              <Navigation />
              <main className="wrap content">{children}</main>
              <Footer />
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
    <a className="brand" href="/">
      <img width="42" src="/favicon.svg" alt="" />
      Pookal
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
          inputMode="numeric"
          maxLength={6}
          placeholder="Enter 6 digits"
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
        />
      </label>
      {pin.length === 6 && (
        <p className={zone ? "hint" : "warn"}>
          {zone
            ? "Delivery available · " + zone.km + " km " + (s.eta || "")
            : "We don’t deliver to this PIN code yet."}
        </p>
      )}
      {demo && <small>Sample PIN codes · 600042 inside, 600048 outside.</small>}
    </div>
  );
}
export function categories(d: Data) {
  return d.products.filter(
    (p, i, a) => a.findIndex((v) => p.category === v.category) === i,
  );
}
const links = [
  ["Home", "/"],
  ["Shop", "/shop"],
  ["Categories", "/categories"],
  ["About Us", "/about"],
  ["Contact Us", "/contact"],
];
const mobile = [Home, Flower2, LayoutGrid, ShoppingBag, Package];
function Navigation() {
  const { pin, d, cart } = useStore(),
    path = usePathname(),
    scrolled = useScrolled(16),
    [panel, open] = useState(""),
    [q, set] = useState("");
  const count = Object.keys(cart).length;
  const active = (url: string) =>
    path === url || path.startsWith(url + "/") ? "active" : "";
  return (
    <>
      <div className="announce">
        <Truck size={16} />
        <span>
          {d.settings.announcement ||
            "Fresh every morning · Local delivery within " +
              d.settings.radius +
              " km"}
        </span>
        {d.demo && <small>Demo</small>}
      </div>
      <header className={`site-header ${scrolled ? "is-scrolled" : ""}`}>
        <div className="wrap nav nav-pill">
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => open("Menu")}
          >
            <Menu />
          </button>
          <Logo />
          <nav>
            {links.map(([name, url]) => (
              <div className="navlink" key={url}>
                <a href={url} className={active(url)}>
                  {name}
                  {name === "Categories" && <ChevronDown size={15} />}
                </a>
                {name === "Categories" && (
                  <div className="drop">
                    {categories(d).map((p) => (
                      <a key={p.id} href={"/categories/" + slug(p.category)}>
                        {p.category}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </nav>
          <div className="tools">
            <button
              aria-label="Delivery location"
              onClick={() => open("Delivery area")}
            >
              <MapPin />
              <span>{delivery(d.settings, pin) ? pin : "Location"}</span>
            </button>
            <button aria-label="Search" onClick={() => open("Search flowers")}>
              <Search />
            </button>
            <a className="desktop" href="/orders" aria-label="My orders">
              <Package />
            </a>
            <a
              className="bag primary"
              href="/cart"
              aria-label={"Cart " + count}
            >
              <ShoppingBag />
              <span>Cart</span>
              <b>{count}</b>
            </a>
          </div>
        </div>
      </header>
      <nav className="bottom">
        {[...links.slice(0, 3), ["Cart", "/cart"], ["Orders", "/orders"]].map(
          ([name, url], i) => {
            const Icon = mobile[i];
            return (
              <a key={url} className={active(url)} href={url}>
                <Icon size={20} />
                {name}
                {i === 3 && count ? " (" + count + ")" : ""}
              </a>
            );
          },
        )}
      </nav>
      {panel && (
        <Modal title={panel} close={() => open("")}>
          {panel === "Delivery area" ? (
            <>
              <Pin />
              <button
                className="primary full"
                disabled={!delivery(d.settings, pin)}
                onClick={() => open("")}
              >
                Use this location
              </button>
            </>
          ) : panel === "Menu" ? (
            <div className="stack">
              {[
                ...links,
                ["Track order", "/track-order"],
                ["Staff dashboard", "https://admin.pookalfresh.in/admin/dashboard"],
              ].map(([n, u]) => (
                <a href={u} key={u}>
                  {n}
                </a>
              ))}
            </div>
          ) : (
            <form action="/shop">
              <input
                aria-label="Search flowers"
                name="q"
                value={q}
                placeholder="Search flowers"
                onChange={(e) => set(e.target.value)}
              />
              <div className="stack">
                {d.products
                  .filter((p) => p.name.toLowerCase().includes(q.toLowerCase()))
                  .slice(0, 5)
                  .map((p) => (
                    <a key={p.id} href={productPath(p)}>
                      {p.name}
                    </a>
                  ))}
              </div>
              <button className="primary full">Search shop</button>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
export function Contact() {
  const s = useStore().d.settings;
  return (
    <div className="stack">
      {s.location && <span>{s.location}</span>}
      {s.contact && <span>{s.contact}</span>}
      {s.whatsapp && <a href={"https://wa.me/" + s.whatsapp}>WhatsApp ↗</a>}
      {s.instagram && (
        <a href={"https://instagram.com/" + s.instagram}>Instagram ↗</a>
      )}
      {!s.contact && !s.whatsapp && !s.instagram && (
        <span>Contact details pending</span>
      )}
    </div>
  );
}
function Footer() {
  const { d } = useStore();
  return (
    <footer>
      <div className="wrap foot">
        <div>
          <Logo />
          <p>
            Fresh flowers by the kilo for florists, events and everyday rituals.
          </p>
          <Contact />
        </div>
        <div>
          <b>Explore</b>
          {links.slice(1).map(([n, u]) => (
            <a key={u} href={u}>
              {n}
            </a>
          ))}
          <a href="https://admin.pookalfresh.in/admin/dashboard">Staff dashboard</a>
        </div>
        <div>
          <b>Flowers</b>
          {categories(d)
            .slice(0, 5)
            .map((p) => (
              <a key={p.id} href={"/categories/" + slug(p.category)}>
                {p.category}
              </a>
            ))}
        </div>
        <div>
          <b>Support</b>
          {[
            "Track order",
            "FAQ",
            "Privacy policy",
            "Terms",
            "Shipping policy",
            "Refund policy",
          ].map((n) => (
            <a key={n} href={"/" + slug(n)}>
              {n}
            </a>
          ))}
        </div>
      </div>
      <div className="wrap copyright">
        © {new Date().getFullYear()} Pookal{" "}
        {d.demo ? " · Sample catalogue and test checkout" : ""}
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

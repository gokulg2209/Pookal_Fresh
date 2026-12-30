import { useEffect, useState, useRef, type ReactNode } from "react";
import {
  Bell,
  Sun,
  Moon,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Store,
  MoreHorizontal,
  X,
  LogOut,
  Volume2,
  VolumeX,
  CheckCheck,
} from "lucide-react";
import { get, put, useStore, Logo } from "./Store";
import { adminHref } from "@/lib/admin-routes";
import { arrivals, canOrder, type Notice } from "@/lib/dashboard";
import { money } from "@/lib/market";
import { Modal } from "./shared";

function SearchMenu({ pages }: { pages: Record<string, string> }) {
  const { d } = useStore();
  const [term, set] = useState(""),
    [ids, results] = useState<string[]>([]);
  const q = term.trim().toLowerCase().replace(/^#/, "");
  useEffect(() => {
    results([]);
    if (!canOrder(d.role) || !/^[a-f0-9-]{3,36}$/.test(q)) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch("/api/market?desk=1&reference=" + q, {
          signal: controller.signal,
        });
        if (r.ok) {
          const rows = (await r.json()) as { id: string }[];
          if (!controller.signal.aborted) results(rows.map((r) => r.id));
        }
      } catch {}
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, d.role]);
  const pagesFound = Object.entries(pages).filter(([, label]) =>
    label.toLowerCase().includes(q),
  );
  const products =
    pages.inventory && q
      ? d.products
          .filter(
            (p) =>
              !p.archived &&
              (p.name + " " + (p.tamilName || "")).toLowerCase().includes(q),
          )
          .slice(0, 6)
      : [];
  return (
    <div className="desk-search">
      <input
        aria-label="Search admin"
        autoFocus
        placeholder="Search pages, flowers or order reference"
        value={term}
        onChange={(e) => set(e.target.value)}
      />
      {pagesFound.map(([k, title]) => (
        <a key={k} href={adminHref(k)}>
          {title}
        </a>
      ))}
      {products.map((p) => (
        <a
          key={p.id}
          href={
            pages.products
              ? adminHref("products/" + p.id + "/edit")
              : adminHref("inventory") + "?product=" + p.id
          }
        >
          {p.name} {p.tamilName && <span lang="ta">({p.tamilName})</span>}
        </a>
      ))}
      {ids.map((id) => (
        <a key={id} href={adminHref("orders/" + id)}>
          Order #{id.slice(0, 8)}
        </a>
      ))}
      {!pagesFound.length && !products.length && !ids.length && (
        <p>No matches. Use at least three characters for an order reference.</p>
      )}
    </div>
  );
}
function Notifications() {
  const { d } = useStore();
  const [open, toggle] = useState(false),
    [sound, setSound] = useState(get("desk-sound", false)),
    [blocked, warn] = useState(false);
  const key = "desk-unread-" + d.role + "-" + d.profile + "-" + d.demo;
  const [unread, set] = useState<string[]>(() => get(key, [])),
    [toast, show] = useState<Notice[]>([]);
  const amounts = useRef(new Map<string, number>());
  const context = useRef<AudioContext | null>(null),
    seen = useRef<Set<string> | undefined>(undefined);
  const save = (ids: string[]) => {
    put(key, ids);
    set(ids);
  };
  async function chime() {
    try {
      const audio = (context.current ??= new AudioContext());
      if (audio.state !== "running") {
        if (!navigator.userActivation?.isActive) {
          warn(true);
          return;
        }
        await audio.resume();
      }
      const osc = audio.createOscillator(),
        gain = audio.createGain(),
        at = audio.currentTime;
      osc.type = "sine";
      osc.frequency.setValueAtTime(860, at);
      osc.frequency.exponentialRampToValueAtTime(1180, at + 0.085);
      gain.gain.setValueAtTime(0.001, at);
      gain.gain.linearRampToValueAtTime(0.09, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.39);
      osc.connect(gain).connect(audio.destination);
      osc.start();
      osc.stop(at + 0.4);
      warn(false);
    } catch {
      warn(true);
    }
  }
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === key) set(get(key, []));
      if (e.key === "desk-sound") setSound(get("desk-sound", false));
    }
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("storage", sync);
      void context.current?.close();
      context.current = null;
    };
  }, [key]);
  useEffect(() => {
    if (!seen.current) {
      seen.current = new Set(d.orders.map((o) => o.id));
      return;
    }
    const added = arrivals(seen.current, d.notices || []);
    if (!added.length) return;
    const fresh = added.reverse();
    for (const o of fresh) amounts.current.set(o.id, o.total);
    show(fresh);
    const announce = () => {
      const last = get<string[]>(key + "-announced", []);
      const ids = fresh.map((x) => x.id).filter((id) => !last.includes(id));
      if (!ids.length) return;
      put(key + "-announced", [...ids, ...last].slice(0, 500));
      save(Array.from(new Set([...ids, ...get<string[]>(key, [])])));
      if (sound && !document.hidden) void chime();
    };
    if (navigator.locks) void navigator.locks.request(key, announce);
    else announce();
  }, [d.refreshed]);
  useEffect(() => {
    if (!toast.length) return;
    const t = setTimeout(() => show([]), 8000);
    return () => clearTimeout(t);
  }, [toast]);
  function read(id: string) {
    save(unread.filter((x) => x !== id));
    show(toast.filter((o) => o.id !== id));
  }
  return (
    <>
      <button
        className="desk-icon"
        aria-label={"Notifications, " + unread.length + " unread"}
        onClick={() => toggle(true)}
      >
        <Bell />
        {unread.length > 0 && <b>{unread.length}</b>}
      </button>
      {toast.length > 0 && (
        <div className="desk-alert" role="status">
          <a
            href={adminHref("orders/" + toast[0].id)}
            onClick={() => read(toast[0].id)}
          >
            New order #{toast[0].id.slice(0, 8)} · {money(toast[0].total)}{" "}
            {toast.length > 1 ? " + " + (toast.length - 1) + " more" : ""}
          </a>
          <button aria-label="Dismiss" onClick={() => show([])}>
            <X />
          </button>
        </div>
      )}
      {open && (
        <Modal title="Notifications" close={() => toggle(false)}>
          <div className="desk-tools">
            <button
              onClick={() => {
                if (!sound) void chime();
                put("desk-sound", !sound);
                setSound(!sound);
              }}
            >
              {sound ? <Volume2 /> : <VolumeX />}
              {sound ? "Disable sound" : "Enable sound"}
            </button>
            {sound && <button onClick={chime}>Test sound</button>}
          </div>
          {blocked && (
            <p role="alert">Sound blocked. Choose Test sound to allow audio.</p>
          )}
          <p>New orders while the dashboard is open.</p>
          {unread.length ? (
            <>
              <button
                onClick={() => {
                  save([]);
                  show([]);
                }}
              >
                <CheckCheck />
                Mark all as read
              </button>
              {unread.map((id) => {
                const order = d.orders.find((x) => x.id === id);
                const o = order || d.notices?.find((x) => x.id === id);
                return (
                  <div className="desk-line" key={id}>
                    <a
                      className="desk-notice-link"
                      href={adminHref("orders/" + id)}
                      onClick={() => read(id)}
                    >
                      <strong>#{id.slice(0, 8)}</strong>
                      {order && <span>{order.name}</span>}
                      <small>{o ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(o.created) : "New order"}</small>
                      {o ? money(o.total) : amounts.current.has(id) ? money(amounts.current.get(id)!) : ""}
                    </a>
                    <button onClick={() => read(id)}>Mark as read</button>
                  </div>
                );
              })}
            </>
          ) : (
            <p>No unread notifications</p>
          )}
        </Modal>
      )}
    </>
  );
}

export function AdminShell({
  title,
  pages,
  renderLink,
  children,
}: {
  title: string;
  pages: Record<string, string>;
  renderLink: (k: string) => ReactNode;
  children: ReactNode;
}) {
  const { d } = useStore();
  const [dark, theme] = useState(() =>
      get("desk-dark", matchMedia("(prefers-color-scheme: dark)").matches),
    ),
    [small, collapse] = useState(get("desk-small", false)),
    [panel, dialog] = useState("");
  const groups: Record<string, string[]> = {
    Overview: ["dashboard"],
    Sales: ["orders", "customers", "payments"],
    Catalogue: ["products", "catalogue-drafts", "categories"],
    Inventory: ["inventory", "inventory-history"],
    Operations: ["delivery", "cart-settings", "coupons"],
    Analytics: ["reports"],
    Administration: ["staff", "activity-logs", "settings"],
  };
  const nav = (
    <>
      <Logo />
      {Object.entries(groups).map(
        ([title, keys]) =>
          keys.some((k) => pages[k]) && (
            <section key={title}>
              <small>{title}</small>
              {keys.filter((k) => pages[k]).map(renderLink)}
            </section>
          ),
      )}
      <a href="/" title="View storefront">
        <Store />
        <span>View storefront</span>
      </a>
      <a href="/cdn-cgi/access/logout" title="Sign out">
        <LogOut />
        <span>Sign out</span>
      </a>
    </>
  );
  return (
    <div
      className={"admin desk" + (small ? " mini" : "")}
      data-theme={dark ? "dark" : "light"}
    >
      <nav aria-label="Admin navigation" className="desk-side">
        {nav}
      </nav>
      <main>
        <header className="desk-head">
          <button
            className="desk-icon wide"
            aria-expanded={!small}
            aria-label={small ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => {
              collapse(!small);
              put("desk-small", !small);
            }}
          >
            {small ? <PanelLeftOpen /> : <PanelLeftClose />}
          </button>
          <button
            className="desk-icon slim"
            aria-label="Open menu"
            onClick={() => dialog("nav")}
          >
            <Menu />
          </button>
          <h2>{title}</h2>
          <button
            className="desk-find"
            aria-label="Find in admin"
            onClick={() => dialog("search")}
          >
            <Search />
            <span>Search admin</span>
          </button>
          <span
            className={"desk-pill wide " + (!d.settings.open ? "amber" : "")}
          >
            {d.settings.open ? "Open" : "Paused"}
          </span>
          <a
            className="desk-icon wide"
            href="/"
            aria-label="View storefront"
            title="View storefront"
          >
            <Store />
          </a>
          {canOrder(d.role) && <Notifications />}
          <button
            className="desk-icon"
            aria-label={dark ? "Light mode" : "Dark mode"}
            onClick={() => {
              theme(!dark);
              put("desk-dark", !dark);
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <div className="desk-profile">
            <strong>{d.profile || d.role}</strong>
            <small>
              {d.role} · {d.demo ? "Test" : "Live"}
            </small>
          </div>
        </header>
        <div className="desk-body">{d.catalogueDemo && <p className="box" role="note"><strong>Demonstration catalogue</strong> · Prices are indicative. Kilogram controls are for future sales. Verify units before approval. Orders and COD are locked.</p>}{children}</div>
      </main>
      <nav aria-label="Mobile staff navigation" className="desk-tabs">
        {["dashboard", "orders", "inventory", "products"]
          .filter((k) => pages[k])
          .map(renderLink)}
        <button onClick={() => dialog("nav")}>
          <MoreHorizontal />
          More
        </button>
      </nav>
      {panel === "nav" && (
        <Modal title="Navigation" close={() => dialog("")}>
          <nav className="desk-drawer">{nav}</nav>
        </Modal>
      )}
      {panel === "search" && (
        <Modal title="Search" close={() => dialog("")}>
          <SearchMenu pages={pages} />
        </Modal>
      )}
    </div>
  );
}

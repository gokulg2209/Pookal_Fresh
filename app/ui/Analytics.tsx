import { useState, useEffect } from "react";
import { useStore } from "./Store";
import { ProductImage } from "./ProductImage";
import {
  comparison,
  ist,
  DAY,
  midnight,
  period,
  type Report,
  type Daily,
} from "@/lib/dashboard";
import { money } from "@/lib/market";
import { CalendarDays, TrendingUp, ChartColumn } from "lucide-react";
export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="desk-empty">{children}</div>;
}
export function Loading() {
  return (
    <div role="status" aria-label="Loading overview" className="desk-load">
      <i />
      <i />
      <i />
    </div>
  );
}
function chartDate(date: string) {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });
}
function Chart({
  rows,
  field,
}: {
  rows: Daily[];
  field: "orders" | "revenue";
}) {
  const [index, pick] = useState<number | null>(null);
  const line = field === "revenue",
    max = Math.max(...rows.map((r) => r[field])),
    n = rows.length;
  if (!max) return <Empty>No {field} in this period</Empty>;
  const x = (i: number) => 10 + (580 * (i + 0.5)) / n,
    y = (i: number) => 160 - (145 * rows[i][field]) / max;
  const points = rows.map((_, i) => x(i) + "," + y(i)).join(" ");
  const format = (v: number) => (line ? money(v) : String(v));
  const active = index === null ? null : rows[index];
  return (
    <div className="desk-plot">
      <div className="desk-axis">
        <span>{format(max)}</span>
        <strong aria-live="polite">
          {active
            ? chartDate(active.date) + " · " + format(active[field])
            : "Explore by day"}
        </strong>
      </div>
      <svg
        role="img"
        aria-label={"Daily " + field}
        viewBox="0 0 600 170"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="sale-tint" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".28" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {[15, 51, 87, 123, 160].map((v) => (
          <path
            key={v}
            d={"M0 " + v + "H600"}
            stroke="var(--rule)"
            strokeDasharray="4 4"
          />
        ))}
        {line ? (
          <>
            <polygon
              points={x(0) + ",160 " + points + " " + x(n - 1) + ",160"}
              fill="url(#sale-tint)"
            />
            <polyline
              points={points}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </>
        ) : null}
        {rows.map((r, i) =>
          line ? (
            (n < 16 || i === index) && (
              <circle
                key={i}
                cx={x(i)}
                cy={y(i)}
                r={i === index ? 7 : 4}
                fill="currentColor"
              />
            )
          ) : (
            <rect
              key={i}
              x={x(i) - Math.min(24, 190 / n)}
              y={y(i)}
              height={160 - y(i)}
              width={Math.min(48, 380 / n)}
              rx="4"
              fill={i === index ? "#f5a623" : "currentColor"}
            />
          ),
        )}
        {active && (
          <line
            x1={x(index!)}
            x2={x(index!)}
            y1="0"
            y2="160"
            stroke="currentColor"
          />
        )}
      </svg>
      <input
        type="range"
        min="0"
        max={n - 1}
        value={index ?? 0}
        aria-label={"Explore daily " + field}
        aria-valuetext={
          active ? active.date + " " + format(active[field]) : "Select day"
        }
        onChange={(e) => pick(+e.target.value)}
        onFocus={() => pick(index ?? 0)}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          pick(
            Math.max(
              0,
              Math.min(
                n - 1,
                Math.floor(((e.clientX - rect.left) / rect.width) * n),
              ),
            ),
          );
        }}
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          pick(
            Math.max(
              0,
              Math.min(
                n - 1,
                Math.floor(((e.clientX - rect.left) / rect.width) * n),
              ),
            ),
          );
        }}
      />
      <div className="desk-axis">
        {rows.map(
          (r, i) =>
            (i === n - 1 ||
              (i % Math.ceil(n / 5) === 0 &&
                n - 1 - i >= Math.ceil(n / 10))) && (
              <span key={i}>{chartDate(r.date)}</span>
            ),
        )}
      </div>
    </div>
  );
}
export function Analytics({ refresh }: { refresh: number }) {
  const { d } = useStore();
  const today = ist(d.refreshed || Date.now()),
    [range, choose] = useState("Last 7 days"),
    [start, setStart] = useState(today),
    [end, setEnd] = useState(today);
  const ago = (i: number) => ist(midnight(today) - DAY * i);
  const from =
      range === "Custom"
        ? start
        : range === "Yesterday"
          ? ago(1)
          : range === "This month"
            ? today.slice(0, 8) + "01"
            : range === "Today"
              ? today
              : ago(range === "Last 7 days" ? 6 : 29),
    to = range === "Custom" ? end : range === "Yesterday" ? ago(1) : today;
  const [result, set] = useState<{ key: string; data: Report }>(),
    [error, fail] = useState(""),
    [retry, bump] = useState(0),
    [loading, wait] = useState(true);
  const key = from + "/" + to + "/" + d.demo;
  const signature =
    d.orders.map((o) => o.id + o.status).join("|") +
    "/" +
    d.overview?.all +
    "/" +
    d.overview?.completed +
    "/" +
    d.overview?.cancelled;
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      wait(true);
      fail("");
      try {
        period(from, to);
        if (to > today) throw Error("Choose a range ending today or earlier.");
        const response = await fetch(
          "/api/market?desk=1&analytics=1&from=" + from + "&to=" + to,
          { signal: controller.signal },
        );
        if (!response.ok) throw Error("Report unavailable.");
        const data: Report = await response.json();
        if (!controller.signal.aborted) set({ key, data });
      } catch (e) {
        if (!controller.signal.aborted) fail((e as Error).message);
      } finally {
        if (!controller.signal.aborted) wait(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [key, signature, retry, refresh, today]);
  const data = result?.key === key ? result.data : undefined;
  const delta = data && comparison(data.total, data.previous);
  const gross = data?.categories.reduce((a, c) => a + c.gross, 0) || 0;
  return (
    <section className="desk-section" id="analytics">
      <div className="desk-between">
        <h3>Sales overview</h3>
        <div className="desk-tools">
          <CalendarDays />
          <select
            aria-label="Date range"
            value={range}
            onChange={(e) => choose(e.target.value)}
          >
            {[
              "Today",
              "Yesterday",
              "Last 7 days",
              "Last 30 days",
              "This month",
              "Custom",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
      </div>
      {range === "Custom" && (
        <div className="desk-tools">
          <label>
            From
            <input
              type="date"
              value={start}
              max={today}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={end}
              max={today}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
        </div>
      )}
      {error && (
        <p role="alert">
          {error} {data && "Showing previous results."}{" "}
          <button onClick={() => bump(retry + 1)}>Retry</button>
        </p>
      )}
      {loading && !data && <Loading />}
      {data && (
        <>
          <div className="desk-pair">
            <article className="desk-card">
              <h4>
                <TrendingUp />
                Revenue {d.demo ? "· Test" : ""}
              </h4>
              <b className="desk-value">{money(data.total)}</b>
              <small>
                {delta != null
                  ? (delta > 0 ? "+" : "") +
                    delta +
                    "% vs previous " +
                    money(data.previous)
                  : "Previous period " +
                    money(data.previous) +
                    " · No percentage baseline"}
              </small>
              <Chart key={key} rows={data.series} field="revenue" />
            </article>
            <article className="desk-card">
              <h4>
                <ChartColumn />
                Orders
              </h4>
              <b className="desk-value">
                {data.series.reduce((n, r) => n + r.orders, 0)}
              </b>
              <small>
                {chartDate(from)} – {chartDate(to)} · IST
              </small>
              <Chart key={key} rows={data.series} field="orders" />
            </article>
          </div>
          <div className="desk-tools">
            {Object.entries(data.statuses).map(([name, n]) => (
              <span className="desk-pill" key={name}>
                {name} · {n}
              </span>
            ))}
          </div>
          <div className="desk-pair">
            <article className="desk-card">
              <h4>Best sellers</h4>
              <small>Paid orders · Gross merchandise</small>
              {!data.best.length && <Empty>No product sales</Empty>}
              {data.best.map((l) => {
                const p = d.products.find((x) => x.id === l.id);
                return (
                  <div className="desk-line" key={l.id}>
                    <ProductImage src={p?.image} alt="" />
                    <div className="grow">
                      {p?.name || l.name}{" "}
                      {p?.tamilName && <span lang="ta">({p.tamilName})</span>}
                      <small>{l.kg} kg</small>
                    </div>
                    <b>{money(l.gross)}</b>
                  </div>
                );
              })}
            </article>
            <article className="desk-card">
              <h4>Category performance</h4>
              <small>Share of gross merchandise</small>
              {!gross ? (
                <Empty>No category sales</Empty>
              ) : (
                data.categories.map((c) => (
                  <div className="desk-category" key={c.name}>
                    <div className="desk-between">
                      <span>{c.name}</span>
                      <b>{((100 * c.gross) / gross).toFixed(1)}%</b>
                    </div>
                    <progress value={c.gross} max={gross} />
                  </div>
                ))
              )}
            </article>
          </div>
        </>
      )}
    </section>
  );
}

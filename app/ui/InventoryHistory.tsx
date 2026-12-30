"use client";
import { useEffect, useState } from "react";
import { useStore } from "./Store";

type Movement = {
  id: string;
  productId: string;
  productName: string;
  previousStock: number;
  newStock: number;
  difference: number;
  movementType: string;
  reason: string;
  actor: string;
  orderId: string | null;
  at: number;
  note: string | null;
};
type Result = { rows: Movement[]; total: number; page: number; pageSize: number; staff?: string[] };

const reasonLabel: Record<string, string> = {
  fresh_stock_received: "Fresh stock received",
  damaged_flowers: "Damaged flowers",
  wastage: "Wastage",
  manual_correction: "Manual correction",
  other: "Other",
  product_created: "Product created",
  order_reservation: "Order reservation",
  order_cancellation: "Order cancellation",
  expired_reservation: "Expired reservation",
};

function timestamp(value: number) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(value);
}

export function InventoryHistory() {
  const { d } = useStore();
  const [product, setProduct] = useState(() => typeof location === "undefined" ? "" : new URLSearchParams(location.search).get("product") || "");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [period,setPeriod]=useState("all");
  const [staff,setStaff]=useState("");
  const [movementType,setMovementType]=useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Result>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [priceResult, setPriceResult] = useState<{rows:{productName:string;previousPrice:number;newPrice:number;difference:number;percentage:number;previousStock:number|null;newStock:number|null;actor:string;role:string;source:string;reason:string|null;at:number}[];total:number;page:number;pageSize:number;staff:string[]}>({rows:[],total:0,page:1,pageSize:50,staff:[]});
  const [pricePeriod,setPricePeriod]=useState("all");
  const [priceFrom,setPriceFrom]=useState("");
  const [priceTo,setPriceTo]=useState("");
  const [priceStaff,setPriceStaff]=useState("");
  const [priceSource,setPriceSource]=useState("");
  const [pricePage,setPricePage]=useState(1);
  const [priceError,setPriceError]=useState("");

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ desk: "1", history: "1", page: String(page) });
    if (product) params.set("product", product);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (staff) params.set("staff", staff);
    if (movementType) params.set("type", movementType);
    setLoading(true);
    setError("");
    fetch(`/api/market?${params}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = (await response.json()) as Result & { error?: string };
        if (!response.ok) throw new Error(body.error || "Could not load inventory history");
        return body as Result;
      })
      .then(setResult)
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError((reason as Error).message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [product, from, to, staff, movementType, page]);

  function choosePeriod(value:string){
    setPeriod(value);
    if(value==="custom")return;
    const today=new Date(Date.now()+330*60_000).toISOString().slice(0,10);
    const offset=value==="yesterday"?1:value==="7d"?6:value==="30d"?29:0;
    const start=value==="all"?"":new Date(Date.parse(today+"T00:00:00Z")-offset*86400000).toISOString().slice(0,10);
    const end=value==="all"?"":value==="yesterday"?start:today;
    setFrom(start);setTo(end);setPage(1);
  }

  useEffect(() => {
    if (!product) { setPriceResult({rows:[],total:0,page:1,pageSize:50,staff:[]}); return; }
    const now=new Date(Date.now()+330*60_000).toISOString().slice(0,10);
    const yesterday=new Date(Date.parse(now+"T00:00:00Z")-86400000).toISOString().slice(0,10);
    const start=pricePeriod==="today"?now:pricePeriod==="yesterday"?yesterday:pricePeriod==="7d"?new Date(Date.parse(now+"T00:00:00Z")-6*86400000).toISOString().slice(0,10):pricePeriod==="30d"?new Date(Date.parse(now+"T00:00:00Z")-29*86400000).toISOString().slice(0,10):pricePeriod==="custom"?priceFrom:"";
    const end=pricePeriod==="yesterday"?yesterday:pricePeriod==="custom"?priceTo:pricePeriod==="all"?"":now;
    const controller = new AbortController();
    const params=new URLSearchParams({desk:"1", "price-history":"1",product,page:String(pricePage)});
    if(start)params.set("from",start);if(end)params.set("to",end);if(priceStaff)params.set("staff",priceStaff);if(priceSource)params.set("source",priceSource);
    setPriceError("");
    fetch(`/api/market?${params}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => { const body = await response.json() as typeof priceResult & { error?: string }; if (!response.ok) throw Error(body.error || "Could not load price history"); return body; })
      .then(setPriceResult)
      .catch((reason:unknown) => { if (!controller.signal.aborted) setPriceError((reason as Error).message); });
    return () => controller.abort();
  }, [product,pricePeriod,priceFrom,priceTo,priceStaff,priceSource,pricePage]);

  const prices=priceResult.rows;
  const chartRows=[...prices].reverse();
  const minimum=chartRows.length?Math.min(...chartRows.map(row=>row.newPrice)):0;
  const maximum=chartRows.length?Math.max(...chartRows.map(row=>row.newPrice)):0;
  const chartPoints=chartRows.map((row,index)=>`${chartRows.length===1?150:index*300/(chartRows.length-1)},${maximum===minimum?50:92-(row.newPrice-minimum)*82/(maximum-minimum)}`).join(" ");

  function setFilter(update: () => void) {
    update();
    setPage(1);
  }

  return (
    <>
      <p>Stock movements are recorded with each inventory change and order reservation.</p>
      <section className="box inventory-controls" aria-label="History filters">
        <label>Period<select value={period} onChange={event=>choosePeriod(event.target.value)}><option value="all">All recorded</option><option value="today">Today</option><option value="yesterday">Yesterday</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="custom">Custom dates</option></select></label>
        <label>
          Product
          <select aria-label="Product filter" value={product} onChange={(event) => setFilter(() => setProduct(event.target.value))}>
            <option value="">All products</option>
            {d.products.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        {period==="custom"&&<><label>From date<input type="date" value={from} onChange={(event) => setFilter(() => setFrom(event.target.value))} /></label><label>To date<input type="date" value={to} onChange={(event) => setFilter(() => setTo(event.target.value))} /></label></>}
        {(d.role==="Owner"||d.role==="Manager")&&<label>Staff<select value={staff} onChange={event=>{setStaff(event.target.value);setPage(1);}}><option value="">All staff</option>{(result?.staff||[]).map(name=><option key={name}>{name}</option>)}</select></label>}
        <label>Change type<select value={movementType} onChange={event=>{setMovementType(event.target.value);setPage(1);}}><option value="">All movement types</option><option value="adjustment">Stock adjustment</option><option value="bulk_adjustment">Bulk adjustment</option><option value="product_update">Product update</option><option value="product_created">Product creation</option><option value="reservation">Order reservation</option><option value="release">Reservation release</option></select></label>
      </section>
      {error && <p className="warn" role="alert">{error}</p>}
      <p aria-live="polite">{loading ? "Loading inventory history…" : `${result?.total ?? 0} movements`}</p>
      <div className="table">
        <table>
          <thead><tr>{["Date · IST", "Flower", "Movement", "Stock change", "Reason", "Staff / source", "Order", "Note"].map((heading) => <th key={heading}>{heading}</th>)}</tr></thead>
          <tbody>
            {result?.rows.map((row) => (
              <tr key={row.id}>
                <td>{timestamp(row.at)}</td>
                <td>{row.productName}</td>
                <td>{row.movementType.replaceAll("_", " ")}</td>
                <td>{row.previousStock} → {row.newStock} kg ({row.difference > 0 ? "+" : ""}{row.difference})</td>
                <td>{reasonLabel[row.reason] || row.reason}</td>
                <td>{row.actor}</td>
                <td>{row.orderId ? `#${row.orderId.slice(0, 8)}` : "—"}</td>
                <td>{row.note || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!loading && result && !result.rows.length && <p className="box">No inventory movements match these filters.</p>}
      {product && <section className="box"><h3>Recorded price history</h3><p>Last recorded price before each change is shown; yesterday’s price is unavailable unless a record exists for that business day.</p><div className="price-history-filters"><label>Period<select value={pricePeriod} onChange={event=>{setPricePeriod(event.target.value);setPricePage(1);}}><option value="all">All recorded</option><option value="today">Today</option><option value="yesterday">Yesterday</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="custom">Custom dates</option></select></label>{pricePeriod==="custom"&&<><label>From<input type="date" value={priceFrom} onChange={event=>{setPriceFrom(event.target.value);setPricePage(1);}}/></label><label>To<input type="date" value={priceTo} onChange={event=>{setPriceTo(event.target.value);setPricePage(1);}}/></label></>}{(d.role==="Owner"||d.role==="Manager")&&<label>Staff<select value={priceStaff} onChange={event=>{setPriceStaff(event.target.value);setPricePage(1);}}><option value="">All staff</option>{priceResult.staff.map(name=><option key={name}>{name}</option>)}</select></label>}<label>Change source<select value={priceSource} onChange={event=>{setPriceSource(event.target.value);setPricePage(1);}}><option value="">All changes</option><option value="product_editor">Product editor</option><option value="daily_inventory">Daily inventory</option><option value="bulk_price_adjustment">Bulk price adjustment</option><option value="bulk_update">Other bulk update</option><option value="scheduled_pricing">Scheduled pricing</option></select></label></div>{priceError&&<p role="alert" className="warn">{priceError}</p>}{prices.length>0&&<svg className="price-history-chart" viewBox="0 0 300 100" role="img" aria-label={`Recorded price history from ₹${minimum} to ₹${maximum} per kilogram`}><line x1="0" y1="92" x2="300" y2="92"/><polyline points={chartPoints} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>{chartRows.map((row,index)=><circle key={`${row.at}-${index}`} cx={chartRows.length===1?150:index*300/(chartRows.length-1)} cy={maximum===minimum?50:92-(row.newPrice-minimum)*82/(maximum-minimum)} r="3"><title>{timestamp(row.at)} · ₹{row.newPrice}/kg</title></circle>)}</svg>}{prices.length ? <div className="table"><table><thead><tr><th>Date · IST</th><th>Previous price</th><th>New price</th><th>Difference</th><th>Stock snapshot</th><th>Staff / role</th><th>Reason / source</th></tr></thead><tbody>{prices.map((item,index)=><tr key={`${item.at}-${index}`}><td>{timestamp(item.at)}</td><td>₹{item.previousPrice} / kg</td><td>₹{item.newPrice} / kg</td><td>{item.difference>0?"+":""}₹{item.difference} ({item.percentage>0?"+":""}{item.percentage.toFixed(1)}%)</td><td>{item.previousStock===null||item.newStock===null?"Not recorded":`${item.previousStock} → ${item.newStock} kg`}</td><td>{item.actor} · {item.role}</td><td>{item.reason||"—"} · {item.source.replaceAll("_"," ")}</td></tr>)}</tbody></table></div> : !priceError&&<p>No price changes are recorded for this selection. Yesterday’s price is unavailable when no dated record exists.</p>}<div className="row"><button type="button" disabled={pricePage<=1} onClick={()=>setPricePage(page=>page-1)}>Previous price history</button><span>{priceResult.total} recorded price changes</span><button type="button" disabled={pricePage*priceResult.pageSize>=priceResult.total} onClick={()=>setPricePage(page=>page+1)}>Next price history</button></div></section>}
      <div className="row inventory-pagination">
        <button disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>Previous</button>
        <span>Page {result?.page ?? page} · {result?.total ?? 0} movements</span>
        <button disabled={!result || page * result.pageSize >= result.total || loading} onClick={() => setPage((current) => current + 1)}>Next</button>
      </div>
    </>
  );
}

"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "./shared";
import { categories, useStore } from "./Store";
import { money, type Product } from "@/lib/market";
import {
  lowStock,
  stockOperation,
  stockReason,
  type StockOperation,
  type StockReason,
} from "@/lib/inventory";
import { ProductImage } from "./ProductImage";

const editable = ["stock", "price", "min", "max", "low", "visible"] as const;
type Editable = (typeof editable)[number];

function timestamp(value?: number) {
  if (!value) return "Not updated";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(value);
}

type ScheduledPrice = {id:string;productId:string;productName:string;basePrice:number;newPrice:number;effectiveAt:number;date:string;time:string;timezone:string;status:"pending"|"completed"|"cancelled"|"conflicted"|"failed";createdBy:string;createdRole:string;failure:string|null;reason:string|null};

function futureIstDate(){return new Date(Date.now()+330*60_000+86_400_000).toISOString().slice(0,10);}

export function ScheduledPrices({onBack}:{onBack?:()=>void}) {
  const {d,notify}=useStore();
  const [rows,setRows]=useState<ScheduledPrice[]>([]);
  const [status,setStatus]=useState("pending");
  const [date,setDate]=useState(futureIstDate);
  const [time,setTime]=useState("06:00");
  const [term,setTerm]=useState("");
  const [selected,setSelected]=useState<string[]>(()=>{const id=new URLSearchParams(location.search).get("product");return id?[id]:[];});
  const [prices,setPrices]=useState<Record<string,string>>({});
  const [review,setReview]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [editing,setEditing]=useState<ScheduledPrice|null>(null);
  const [editPrice,setEditPrice]=useState("");
  const [editDate,setEditDate]=useState("");
  const [editTime,setEditTime]=useState("");
  const canManage=["Owner","Manager","Inventory"].includes(d.role||"");
  async function load(){
    setError("");
    try{const response=await fetch(`/api/market?desk=1&price-schedules=1&status=${status}`,{cache:"no-store"});const body=await response.json() as {schedules?:ScheduledPrice[];error?:string};if(!response.ok)throw Error(body.error||"Could not load scheduled prices.");setRows(body.schedules||[]);}
    catch(reason){setError((reason as Error).message);}
  }
  useEffect(()=>{void load();},[status]);
  const filtered=d.products.filter(product=>`${product.name} ${product.tamilName||""} ${product.category}`.normalize("NFC").toLocaleLowerCase().includes(term.trim().normalize("NFC").toLocaleLowerCase()));
  const chosen=selected.map(id=>d.products.find(product=>product.id===id)).filter((product):product is Product=>!!product&&!product.archived&&product.visible);
  const pending=rows.filter(row=>row.status==="pending");
  async function create(){
    if(busy||!chosen.length)return;
    setBusy(true);setError("");
    try{await api({action:"schedule-prices",effectiveDate:date,effectiveTime:time,timezone:"Asia/Kolkata",schedules:chosen.map(product=>({productId:product.id,price:Number(prices[product.id])}))});setReview(false);setSelected([]);setPrices({});await load();notify(`${chosen.length} price schedule(s) created`);}
    catch(reason){setError((reason as Error).message);}
    finally{setBusy(false);}
  }
  function beginEdit(row:ScheduledPrice){setEditing(row);setEditPrice(String(row.newPrice));setEditDate(row.date);setEditTime(row.time);}
  async function saveEdit(){if(!editing||busy)return;setBusy(true);setError("");try{await api({action:"edit-price-schedule",id:editing.id,price:Number(editPrice),effectiveDate:editDate,effectiveTime:editTime,timezone:"Asia/Kolkata",reason:editing.reason||undefined});setEditing(null);await load();notify("Schedule updated");}catch(reason){setError((reason as Error).message);}finally{setBusy(false);}}
  async function cancel(row:ScheduledPrice){if(busy||!confirm(`Cancel the scheduled price for ${row.productName}?`))return;setBusy(true);setError("");try{await api({action:"cancel-price-schedule",id:row.id});if(status==="pending")setRows(current=>current.filter(item=>item.id!==row.id));else await load();notify("Schedule cancelled");}catch(reason){setError((reason as Error).message);}finally{setBusy(false);}}
  return <section className="scheduled-prices box"><div className="row"><div><h2>Scheduled prices</h2><p>Activation uses server time. Times are entered and shown in Asia/Kolkata (IST).</p></div>{onBack&&<button type="button" onClick={onBack}>Back to daily inventory</button>}</div>
    {error&&<div className="inventory-error" role="alert"><span>{error}</span><button type="button" onClick={()=>void load()}>Retry</button></div>}
    {canManage&&<section className="schedule-create"><h3>Prepare future prices</h3><div className="schedule-form-grid"><label>Search English or Tamil<input value={term} onChange={event=>setTerm(event.target.value)} placeholder="Find products"/></label><label>Activation date<input type="date" min={futureIstDate()} value={date} onChange={event=>setDate(event.target.value)}/></label><label>Activation time (IST)<input type="time" value={time} onChange={event=>setTime(event.target.value)}/></label><span className="schedule-timezone">Timezone: Asia/Kolkata (UTC+05:30)</span></div>
      <div className="schedule-product-list">{filtered.map(product=><label className="schedule-product-row" key={product.id}><input type="checkbox" disabled={product.archived||!product.visible} checked={selected.includes(product.id)} onChange={event=>setSelected(event.target.checked?[...selected,product.id]:selected.filter(id=>id!==product.id))}/><ProductImage src={product.image} alt={product.name}/><span className="grow"><strong>{product.name}{product.tamilName&&<> <span lang="ta">({product.tamilName})</span></>}</strong><small>Current {money(product.price)} / kg {product.archived?"· Archived":!product.visible?"· Hidden":""}</small></span><label>Proposed ₹ / kg<input type="number" inputMode="numeric" min="1" max="100000" step="1" value={prices[product.id]??""} disabled={!selected.includes(product.id)} onChange={event=>setPrices(values=>({...values,[product.id]:event.target.value}))} aria-label={`${product.name} proposed price per kilogram`}/></label></label>)}</div>
      <button type="button" disabled={!chosen.length||chosen.some(product=>!Number.isInteger(Number(prices[product.id]))||Number(prices[product.id])<1)} onClick={()=>setReview(true)}>Review {chosen.length} schedule(s)</button>
      {review&&<div className="schedule-review" role="region" aria-label="Review scheduled prices"><h3>Confirm future prices · {date} at {time} IST</h3>{chosen.map(product=><p key={product.id}><strong>{product.name}</strong> {money(product.price)} → {money(Number(prices[product.id]))} / kg</p>)}<button type="button" onClick={()=>setReview(false)}>Back</button><button type="button" className="primary" disabled={busy} onClick={()=>void create()}>{busy?"Saving…":"Confirm schedule"}</button></div>}
    </section>}
    <section className="schedule-list"><div className="row"><h3>Price schedule history</h3><label>Status<select value={status} onChange={event=>setStatus(event.target.value)}><option value="pending">Upcoming</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option><option value="conflicted">Conflicted</option><option value="failed">Failed</option><option value="all">All statuses</option></select></label><button type="button" onClick={()=>void load()}>Refresh</button></div>
      {!rows.length&&!error&&<p className="box">No {status==="all"?"":status+" "}scheduled prices.</p>}
      {rows.map(row=><article className={`schedule-card schedule-${row.status}`} key={row.id}><div className="grow"><strong>{row.productName}</strong><small>{money(row.basePrice)} → {money(row.newPrice)} / kg</small><small>{row.date}, {row.time} IST ({row.timezone}) · Added by {row.createdBy} · {row.createdRole}</small><span className={`schedule-status status-${row.status}`}>{row.status}</span>{row.failure&&<p role="alert">{row.failure}</p>}{row.reason&&<small>Reason: {row.reason}</small>}{row.status==="conflicted"&&<p>Current price changed or the product was hidden. Review the live product and create a new future schedule if needed.</p>}{row.status==="failed"&&<p>Activation failed. Contact an Owner to review the catalogue state before scheduling again.</p>}</div>{row.status==="pending"&&canManage&&<div className="row"><button type="button" disabled={busy} onClick={()=>beginEdit(row)}>Edit</button><button type="button" disabled={busy} onClick={()=>void cancel(row)}>Cancel</button></div>}</article>)}
    </section>
    {editing&&<dialog open className="inventory-bottom-sheet" aria-label={`Edit scheduled price for ${editing.productName}`}><div className="row"><h3>Edit schedule</h3><button type="button" onClick={()=>setEditing(null)}>Close</button></div><p>{editing.productName} · currently expected {money(editing.basePrice)} / kg</p><div className="schedule-form-grid"><label>Proposed price ₹ / kg<input type="number" inputMode="numeric" min="1" max="100000" value={editPrice} onChange={event=>setEditPrice(event.target.value)}/></label><label>Effective date<input type="date" min={futureIstDate()} value={editDate} onChange={event=>setEditDate(event.target.value)}/></label><label>Effective time (IST)<input type="time" value={editTime} onChange={event=>setEditTime(event.target.value)}/></label></div><button className="primary" type="button" disabled={busy||!Number.isInteger(Number(editPrice))} onClick={()=>void saveEdit()}>{busy?"Saving…":"Save schedule"}</button></dialog>}
  </section>;
}

export function DailyInventory() {
  const { d, reload, notify } = useStore();
  const editableKeys: Editable[] = d.role === "Inventory" ? ["stock","price"] : [...editable];
  const [draft, setDraft] = useState(d.products);
  const draftRef = useRef(d.products);
  const baseRef = useRef(d.products);
  const [search, setSearch] = useState(()=>d.products.find(p=>p.id===new URLSearchParams(location.search).get("product"))?.name||"");
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("all");
  const [changedOnly, setChangedOnly] = useState(false);
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [quickEdit, setQuickEdit] = useState("");
  const [review, setReview] = useState(false);
  const [mode, setMode] = useState<"daily"|"scheduled">(()=>new URLSearchParams(location.search).get("view")==="scheduled"?"scheduled":"daily");
  const [conflicts, setConflicts] = useState<{id:string;name:string;key:Editable;previous:unknown;latest:unknown;proposed:unknown}[]>([]);
  const [scheduledPrices,setScheduledPrices]=useState<{productId:string;newPrice:number;date:string;time:string;status:string}[]>([]);
  const [saving, setSaving] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [adjustId, setAdjustId] = useState(d.products[0]?.id || "");
  const [operation, setOperation] = useState<StockOperation>("add");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState<StockReason>("fresh_stock_received");
  const [note, setNote] = useState("");
  const pendingMovement = useRef<{ fingerprint: string; id: string } | undefined>(undefined);
  useEffect(()=>{const controller=new AbortController();fetch("/api/market?desk=1&price-schedules=1&status=pending",{cache:"no-store",signal:controller.signal}).then(async response=>{const body=await response.json() as {schedules?:typeof scheduledPrices};if(response.ok)setScheduledPrices(body.schedules||[]);}).catch(()=>undefined);return()=>controller.abort();},[d.revision,mode]);
  const original = useMemo(() => new Map(d.products.map((p) => [p.id, p])), [d.products]);
  const changed = draft.filter((product) => {
    const before = original.get(product.id);
    return before && editableKeys.some((key) => product[key] !== before[key]);
  });

  useEffect(() => {
    if (baseRef.current === d.products) return;
    const previous = new Map(baseRef.current.map((item) => [item.id,item]));
    const proposed = new Map(draftRef.current.map((item) => [item.id,item]));
    const nextConflicts: typeof conflicts = [];
    const merged=d.products.map((latest)=>{
      const old=previous.get(latest.id); const user=proposed.get(latest.id);
      if(!old||!user)return latest;
      const patch:Partial<Product>={};
      for(const key of editableKeys){
        if(user[key]!==old[key]){
          Object.assign(patch,{[key]:user[key]});
          if(latest[key]!==old[key]&&latest[key]!==user[key])nextConflicts.push({id:latest.id,name:latest.name,key,previous:old[key],latest:latest[key],proposed:user[key]});
        }
      }
      return {...latest,...patch};
    });
    baseRef.current=d.products;
    draftRef.current=merged;
    setDraft(merged);
    setConflicts(nextConflicts);
  }, [d.revision]);

  useEffect(()=>{
    const beforeUnload=(event:BeforeUnloadEvent)=>{if(changed.length){event.preventDefault();event.returnValue="";}};
    const beforeNavigate=(event:MouseEvent)=>{
      if(!changed.length)return;
      const target=event.target as HTMLElement|null;
      const anchor=target?.closest("a[href]") as HTMLAnchorElement|null;
      if(anchor&&anchor.origin===location.origin&&!confirm("You have unsaved inventory edits. Leave this page and discard them?")){event.preventDefault();event.stopPropagation();}
    };
    window.addEventListener("beforeunload",beforeUnload);
    document.addEventListener("click",beforeNavigate,true);
    return()=>{window.removeEventListener("beforeunload",beforeUnload);document.removeEventListener("click",beforeNavigate,true);};
  },[changed.length]);

  const products = draft.filter((product) => {
    const term = search.trim().toLowerCase();
    const categoryRecord = categories(d).find((item) => item.id === product.categoryId || item.name === product.category);
    const textMatch = !term || `${product.name} ${product.tamilName || ""} ${product.category} ${categoryRecord?.tamilName || ""}`.normalize("NFC").toLocaleLowerCase().includes(term.normalize("NFC"));
    const categoryMatch = category === "all" || product.categoryId === category || (!product.categoryId && product.category === categories(d).find((item) => item.id === category)?.name);
    const statusMatch =
      status === "all" ||
      (status === "available" && !product.archived && product.visible && product.stock >= product.min) ||
      (status === "out" && !product.archived && product.stock < product.min) ||
      (status === "low" && !product.archived && product.stock >= product.min && lowStock(product.stock, product.min, product.low ?? 5)) ||
      (status === "hidden" && !product.archived && !product.visible) ||
      (status === "archived" && !!product.archived);
    const originalProduct=original.get(product.id);
    const isChanged=!!originalProduct&&editableKeys.some((key)=>product[key]!==originalProduct[key]);
    const needsAttention=!product.archived&&(product.stock===0||lowStock(product.stock,product.min,product.low??5));
    return textMatch && categoryMatch && statusMatch && (!changedOnly||isChanged) && (!attentionOnly||needsAttention);
  });
  const selected = draft.find((product) => product.id === adjustId);

  function update(id: string, patch: Partial<Product>) {
    const next=draftRef.current.map((product) => (product.id === id ? { ...product, ...patch } : product));
    draftRef.current=next;
    setDraft(next);
  }

  async function publish() {
    if (!changed.length || saving) return;
    setSaving(true);
    try {
      await api({ action: "bulk", source:"daily_inventory", products: changed, revision: d.revision });
      await reload();
      setConflicts([]); setReview(false);
      notify(`${changed.length} inventory ${changed.length === 1 ? "change" : "changes"} saved`);
    } catch (error) {
      notify((error as Error).message);
      if((error as Error).message.toLowerCase().includes("inventory changed"))await reload();
    } finally {
      setSaving(false);
    }
  }

  async function adjust(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adjusting || !selected) return;
    setAdjusting(true);
    const request = {
      id: selected.id,
      operation,
      quantity: Number(quantity),
      reason,
      note: note.trim(),
      revision: d.revision,
    };
    const fingerprint = JSON.stringify(request);
    if (pendingMovement.current?.fingerprint !== fingerprint) {
      pendingMovement.current = { fingerprint, id: crypto.randomUUID() };
    }
    try {
      await api({
        action: "adjust-stock",
        id: selected.id,
        movementId: pendingMovement.current.id,
        operation,
        quantity: Number(quantity),
        reason,
        note: note.trim(),
        revision: d.revision,
      });
      await reload();
      pendingMovement.current = undefined;
      setQuantity("1");
      setNote("");
      notify("Stock adjustment saved");
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setAdjusting(false);
    }
  }

  function fields(product: Product) {
    const numberFields: [Exclude<Editable, "visible">, string, number][] = [
      ["stock", "Stock (kg)", product.stock],
      ["price", "Price (₹ / kg)", product.price],
      ["min", "Minimum (kg)", product.min],
      ["max", "Maximum (kg)", product.max ?? product.stock],
      ["low", "Low stock at (kg)", product.low ?? 5],
    ];
    return (
      <div className="inventory-fields">
        {product.max === null && <small>Maximum follows stock ({product.stock} kg)</small>}
        {numberFields.filter(([key]) => (key !== "max" || product.max !== null) && (d.role !== "Inventory" || key === "stock" || key === "price")).map(([key, label, value]) => (
          <label key={key}>
            {label}
            <input
              type="number"
              min={key === "stock" || key === "low" ? 0 : 1}
              max="100000"
              step="1"
              value={value}
              aria-label={`${product.name} ${label}`}
              onChange={(event) => update(product.id, { [key]: Number(event.target.value) })}
            />
          </label>
        ))}
        {d.role !== "Inventory" && <label className="inventory-toggle">
          Available in store
          <input
            type="checkbox"
            checked={product.visible && !product.archived}
            disabled={!!product.archived}
            aria-label={`${product.name} available in store`}
            onChange={(event) => update(product.id, { visible: event.target.checked })}
          />
        </label>}
      </div>
    );
  }

  return (
    <>
      <div className="inventory-workspace-heading"><div><h2>Daily market update</h2><p>{new Intl.DateTimeFormat("en-IN",{dateStyle:"full",timeZone:"Asia/Kolkata"}).format(new Date())} · IST</p><small>Last catalogue update: {timestamp(Math.max(0,...d.products.map(product=>product.updatedAt||product.created||0)))}</small></div><div className="row"><button type="button" aria-pressed={mode==="daily"} onClick={()=>setMode("daily")}>Daily inventory</button><button type="button" aria-pressed={mode==="scheduled"} onClick={()=>setMode("scheduled")}>Scheduled prices</button></div></div>
      {mode==="scheduled"&&<ScheduledPrices onBack={()=>setMode("daily")}/>}
      {mode==="daily"&&<>
      <section className="inventory-summary"><article><small>Products</small><strong>{d.products.filter(p=>!p.archived).length}</strong></article><article><small>Available stock</small><strong>{d.products.filter(p=>!p.archived).reduce((sum,p)=>sum+p.stock,0)} kg</strong></article><article><small>Low stock</small><strong>{d.products.filter(p=>!p.archived&&p.stock>0&&lowStock(p.stock,p.min,p.low??5)).length}</strong></article><article><small>Sold out</small><strong>{d.products.filter(p=>!p.archived&&p.stock===0).length}</strong></article><article><small>Modified</small><strong>{changed.length}</strong></article></section>
      {!!d.catalogueDrafts?.length && <section className="catalogue-inventory-notice box"><strong>{d.catalogueDrafts.length} unpublished catalogue entries</strong><p>These entries have no commercial price or stock yet and are hidden from customers. An Owner or Manager can complete their records from Products.</p><a href="/admin/products">Review catalogue entries →</a></section>}
      <p><a href="/admin/inventory/history">View inventory history →</a></p>
      <section className="inventory-controls box" aria-label="Inventory filters">
        <label>
          Search English or Tamil products
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Flower or category" />
        </label>
        <label>
          Stock status
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All products</option>
            <option value="available">Available</option>
            <option value="out">Out of stock</option>
            <option value="low">Low stock</option>
            <option value="hidden">Hidden</option>
            <option value="archived">Archived</option>
          </select>
        </label>
        <label>
          Category
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="all">All categories</option>
            {categories(d).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="inventory-filter-check"><input type="checkbox" checked={changedOnly} onChange={event=>setChangedOnly(event.target.checked)}/>Changed only</label>
        <label className="inventory-filter-check"><input type="checkbox" checked={attentionOnly} onChange={event=>setAttentionOnly(event.target.checked)}/>Needs attention</label>
      </section>
      <p aria-live="polite">{changed.length} modified products · {changed.length} unsaved changes</p>
      <div className="table inventory-desktop">
        <table>
          <thead>
            <tr>
              {["Product", "Category", "Previous price", "New price / kg", "Available stock", "New stock / kg", "Limits", "Availability", "Updated"].map((heading) => <th key={heading}>{heading}</th>)}
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product.id}>
                <td>
                  <ProductImage src={product.image} alt={product.name} />
                  <strong>{product.name}</strong>{product.tamilName&&<small lang="ta">({product.tamilName})</small>}
                  {lowStock(product.stock, product.min, product.low ?? 5) && !product.archived && <small className="inventory-low">Low stock</small>}
                  {product.archived && <small>Archived</small>}
                </td>
                <td>{product.category}</td>
                <td>{money(original.get(product.id)?.price ?? product.price)}</td>
                <td><input className={product.price !== original.get(product.id)?.price ? "inventory-edited" : ""} type="number" inputMode="numeric" min="1" max="100000" step="1" aria-label={`${product.name} proposed price per kilogram`} value={product.price} onChange={(event) => update(product.id, { price: Number(event.target.value) })} /></td>
                <td>{original.get(product.id)?.stock ?? product.stock} kg</td>
                <td><input className={product.stock !== original.get(product.id)?.stock ? "inventory-edited" : ""} type="number" inputMode="numeric" min="0" max="100000" step="1" aria-label={`${product.name} proposed available stock kilograms`} value={product.stock} onChange={(event) => update(product.id, { stock: Number(event.target.value) })} /></td>
                <td>{d.role === "Inventory" ? `${product.min}–${product.max ?? "stock"} kg` : <span className="inventory-limit-inputs"><input type="number" min="1" max="100000" aria-label={`${product.name} minimum kilograms`} value={product.min} onChange={event=>update(product.id,{min:Number(event.target.value)})}/>{product.max === null ? <small>Stock ({product.stock} kg)</small> : <input type="number" min="1" max="100000" aria-label={`${product.name} maximum kilograms`} value={product.max} onChange={event=>update(product.id,{max:Number(event.target.value)})}/>}</span>}</td>
                <td>{product.archived ? "Archived" : product.availability === "unavailable" ? "Temporarily unavailable" : product.availability === "preorder" ? "Preorder enquiry" : product.stock === 0 ? "Sold out" : "Regular"}{scheduledPrices.filter(item=>item.productId===product.id).map(item=><small key={`${item.date}-${item.time}`}>Scheduled {money(item.newPrice)} · {item.date} {item.time} IST</small>)}</td>
                <td>{timestamp(product.updatedAt ?? product.created)}{changed.some(item=>item.id===product.id)&&<button type="button" className="inventory-reset" onClick={()=>{const before=original.get(product.id);if(before)update(product.id,Object.fromEntries(editableKeys.map(key=>[key,before[key]])) as Partial<Product>);}}>Reset row</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="inventory-cards">
        {products.map((product) => (
          <article className="box inventory-card" key={product.id}>
            <div className="row">
              <ProductImage className="inventory-thumb" src={product.image} alt={product.name} />
              <div className="grow"><strong>{product.name}{product.tamilName&&<> <span lang="ta">({product.tamilName})</span></>}</strong><small>{product.category}</small><small>Price {money(original.get(product.id)?.price??product.price)} → {money(product.price)} / kg</small><small>Stock {original.get(product.id)?.stock??product.stock} → {product.stock} kg · {product.availability==="unavailable"?"Temporarily unavailable":product.availability==="preorder"?"Preorder enquiry":product.stock===0?"Sold out":"Available"}</small>{scheduledPrices.filter(item=>item.productId===product.id).map(item=><small key={`${item.date}-${item.time}`}>Upcoming: {money(item.newPrice)} / kg on {item.date} at {item.time} IST</small>)}</div>
              {lowStock(product.stock, product.min, product.low ?? 5) && !product.archived && <span className="inventory-low">Low stock</span>}
            </div>
            <button type="button" className="inventory-quick-edit" onClick={()=>setQuickEdit(product.id)}>Quick edit price and stock</button>
            <small>Last updated {timestamp(product.updatedAt ?? product.created)}</small>
          </article>
        ))}
      </div>
      {!products.length && <p className="box">No products match these filters.</p>}
      {quickEdit&&(()=>{const item=draft.find(product=>product.id===quickEdit);return item?<dialog open className="inventory-bottom-sheet" aria-label={`Quick edit ${item.name}`}><div className="row"><h3>{item.name}{item.tamilName&&<> <span lang="ta">({item.tamilName})</span></>}</h3><button type="button" onClick={()=>setQuickEdit("")}>Close</button></div><p>Current price {money(original.get(item.id)?.price??item.price)} · current stock {original.get(item.id)?.stock??item.stock} kg</p>{fields(item)}<button type="button" className="primary" onClick={()=>setQuickEdit("")}>Done</button></dialog>:null;})()}
      <form className="box inventory-adjust" onSubmit={adjust}>
        <h3>Stock adjustment</h3>
        <p>Record received, damaged, wasted, or corrected stock with a reason.</p>
        <div className="pair">
          <label>Flower<select required value={adjustId} onChange={(event) => setAdjustId(event.target.value)}>{draft.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.stock} kg</option>)}</select></label>
          <label>Operation<select value={operation} onChange={(event) => setOperation(stockOperation.parse(event.target.value))}><option value="add">Add stock</option><option value="reduce">Reduce stock</option><option value="set">Set corrected stock</option></select></label>
          <label>{operation === "set" ? "Correct stock (kg)" : "Quantity (kg)"}<input required type="number" min={operation === "set" ? 0 : 1} max="100000" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
          <label>Reason<select value={reason} onChange={(event) => setReason(stockReason.parse(event.target.value))}><option value="fresh_stock_received">Fresh stock received</option><option value="damaged_flowers">Damaged flowers</option><option value="wastage">Wastage</option><option value="manual_correction">Manual correction</option><option value="other">Other</option></select></label>
          <label>Optional note<input maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} /></label>
        </div>
        {changed.length > 0 && <p className="hint">Save or cancel the daily changes before making a stock adjustment.</p>}
        <button className="primary" disabled={adjusting || !selected || changed.length > 0}>{adjusting ? "Saving adjustment…" : "Save stock adjustment"}</button>
      </form>
      <div className="inventory-actions stick">
        <button type="button" disabled={saving || adjusting || !changed.length} onClick={() => {if(confirm(`Discard all ${changed.length} modified product(s)?`)){draftRef.current=d.products;setDraft(d.products);setConflicts([]);setReview(false);}}}>Discard all</button>
        <button type="button" disabled={!changed.length} onClick={()=>setReview(true)}>Review changes</button>
        <button type="button" className="primary" disabled={saving || adjusting || !changed.length || conflicts.length>0} onClick={publish}>{saving ? "Saving…" : `Save all · ${changed.length}`}</button>
      </div>
      {review&&<section className="inventory-review box" aria-label="Review daily market changes"><h3>Review proposed changes</h3><div className="table"><table><thead><tr><th>Product</th><th>Price</th><th>Available stock</th></tr></thead><tbody>{changed.map(item=>{const before=original.get(item.id)!;return <tr key={item.id}><td>{item.name}{item.tamilName&&<small lang="ta"> ({item.tamilName})</small>}</td><td>{money(before.price)} → {money(item.price)}</td><td>{before.stock} → {item.stock} kg</td></tr>})}</tbody></table></div><button type="button" onClick={()=>setReview(false)}>Back to editing</button><button type="button" className="primary" disabled={saving||conflicts.length>0} onClick={publish}>{saving?"Saving…":"Confirm and save all"}</button></section>}
      {!!conflicts.length&&<section className="inventory-conflicts box" role="alert"><h3>Catalogue changed while you were editing</h3><p>Proposed values are preserved. Resolve these fields before saving.</p>{conflicts.map((conflict,index)=><div className="inventory-conflict-row" key={`${conflict.id}-${conflict.key}-${index}`}><strong>{conflict.name} · {conflict.key}</strong><span>Previous: {String(conflict.previous)} · Latest: {String(conflict.latest)} · Proposed: {String(conflict.proposed)}</span><button type="button" onClick={()=>setConflicts(rows=>rows.filter((_,i)=>i!==index))}>Keep proposed</button><button type="button" onClick={()=>{update(conflict.id,{[conflict.key]:conflict.latest} as Partial<Product>);setConflicts(rows=>rows.filter((_,i)=>i!==index));}}>Use latest</button></div>)}</section>}
      </>}
    </>
  );
}

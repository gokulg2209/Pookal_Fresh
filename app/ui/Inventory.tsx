"use client";
import { useEffect, useRef, useState } from "react";
import { useStore, categories } from "./Store";
import { upload } from "@/lib/upload";
import {DeliverySettings} from "./DeliverySettings";
import { settings, money, type Product, type Config, type Category } from "@/lib/market";
import { api } from "./shared";
import { DailyInventory } from "./DailyInventory";
import { ImageField } from "./ImageField";
import { ProductImage } from "./ProductImage";
import { summary as catalogueSummary } from "@/lib/dashboard";
import {
  businessInformationSchema,
  formatTelephone,
  type BusinessInformation,
} from "@/lib/business";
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
      return true;
    } catch (e) {
      notify((e as Error).message);
      return false;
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
export function Inventory() { return <DailyInventory />; }

export function CategoryManager() {
  const { d, notify } = useStore();
  const { save, busy } = useSave();
  const [name, setName] = useState("");
  const [tamilName, setTamilName] = useState("");
  const items = [...(d.categories || [])].sort((a, b) => a.displayOrder - b.displayOrder);
  async function reorder(from: number, to: number) {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    await save({ action: "category-order", ids: next.map((item) => item.id) });
  }
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = name.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!normalized) return;
    const item: Category = { id: normalized, slug: normalized, name: name.trim(), tamilName: tamilName.trim() || undefined, displayOrder: items.length, visible: true };
    if (await save({ action: "category", category: item })) { setName(""); setTamilName(""); }
  }
  return <section className="category-manager">
    <p>Categories have stable IDs. Hiding a category keeps its products and existing URLs intact.</p>
    {!items.length && <p className="box">No managed categories yet. Import the local business catalogue or create a category below.</p>}
    {items.map((item, index) => <CategoryRow key={item.id} item={item} index={index} count={items.length} onMove={reorder} />)}
    <form className="box pair" onSubmit={create}>
      <h3 className="wide">Add category</h3>
      <label>English category name<input required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>Tamil category name (optional)<input lang="ta" maxLength={60} value={tamilName} onChange={(event) => setTamilName(event.target.value)} /></label>
      <button className="primary" disabled={busy || !name.trim()}>Add category</button>
    </form>
  </section>;
}

function CategoryRow({ item, index, count, onMove }: { item: Category; index: number; count: number; onMove: (from: number, to: number) => void }) {
  const { notify } = useStore();
  const { save, busy } = useSave();
  const [file, setFile] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    if (!file) { setPreview(undefined); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <form className="box category-edit-row" onSubmit={async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setUploading(true);
    try {
      const image = removeImage ? undefined : file ? await upload(file) : item.image;
      if (await save({ action: "category", category: { ...item, name: String(form.get("name")).trim(), tamilName: String(form.get("tamilName") || "").trim() || undefined, description: String(form.get("description") || "").trim() || undefined, image, visible: form.has("visible") } })) { setFile(null); setRemoveImage(false); }
    } catch (error) { notify((error as Error).message); }
    finally { setUploading(false); }
  }}>
    <div className="category-edit-heading"><ProductImage src={removeImage ? undefined : preview || item.image} alt={item.name + " category"} /><div><strong>{item.name}</strong>{item.tamilName && <small lang="ta">{item.tamilName}</small>}<small>/{item.slug}</small></div><div className="category-order-controls"><button type="button" disabled={index === 0 || busy} aria-label={`Move ${item.name} up`} onClick={() => onMove(index, index - 1)}>↑</button><button type="button" disabled={index === count - 1 || busy} aria-label={`Move ${item.name} down`} onClick={() => onMove(index, index + 1)}>↓</button></div></div>
    <div className="pair"><label>English name<input name="name" required maxLength={60} defaultValue={item.name} /></label><label>Tamil name (optional)<input name="tamilName" lang="ta" maxLength={60} defaultValue={item.tamilName} /></label><label className="wide">Description (optional)<textarea name="description" maxLength={500} defaultValue={item.description} /></label><label className="wide">Category image<input key={item.image || "empty"} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" disabled={removeImage || uploading} onChange={(event) => setFile(event.target.files?.[0] || null)} /></label>
      {item.image && <label><input type="checkbox" checked={removeImage} disabled={uploading} onChange={event=>setRemoveImage(event.target.checked)} /> Remove category image on save</label>}<label><input name="visible" type="checkbox" defaultChecked={item.visible} /> Show category in store</label></div>
    <button className="primary" disabled={busy || uploading}>{uploading ? "Uploading…" : "Save category"}</button>
  </form>;
}

export function Editor({ id, draftId }: { id?: string; draftId?: string }) {
  const { d, notify } = useStore(),
    { busy, save } = useSave(),
    [tamilName, setTamilName] = useState(() => d.products.find((x) => x.id === id)?.tamilName || d.catalogueDrafts?.find((x) => x.id === draftId)?.tamilName || ""),
    [englishName, setEnglishName] = useState(() => d.products.find((x) => x.id === id)?.name || d.catalogueDrafts?.find((x) => x.id === draftId)?.name || ""),
    [previewPrice,setPreviewPrice]=useState(()=>d.products.find((x)=>x.id===id)?.price??0),
    [dirty,setDirty]=useState(false),
    [previewAvailability,setPreviewAvailability]=useState<string>(()=>d.products.find((x)=>x.id===id)?.availability||d.catalogueDrafts?.find((x)=>x.id===draftId)?.availability||"regular"),
    [scheduled,setScheduled]=useState<{newPrice:number;date:string;time:string;status:string}[]>([]),
    [uploading, wait] = useState(false),
    [imageFile, setImageFile] = useState<File | null>(null),
    [imageRemoved, setImageRemoved] = useState(false),
    [imageProgress, setImageProgress] = useState<number | null>(null),
    [localPreview,setLocalPreview]=useState<string>(),
    [stagedImage, setStagedImage] = useState<string | undefined>(),
    [cleanup, setCleanup] = useState<{ count: number; candidates: { id: string; status: string; eligibleAfter: number }[] } | null>(null),
    [cleanupBusy, setCleanupBusy] = useState(false);
  const p = d.products.find((x) => x.id === id);
  const catalogueDraft = d.catalogueDrafts?.find((x) => x.id === draftId);
  const [stockMaximum, setStockMaximum] = useState(() => p?.max == null);
  const canEditDetails=["Owner","Manager"].includes(d.role||"");
  const canEditInventory=canEditDetails||d.role==="Inventory";
  const editorNumbers=d.role==="Inventory"?( ["price","stock"] as const ):canEditDetails?numbers:[];
  useEffect(()=>{if(!p)return;const controller=new AbortController();fetch(`/api/market?desk=1&price-schedules=1&status=pending`,{cache:"no-store",signal:controller.signal}).then(async response=>{const body=await response.json() as {schedules?:{productId:string;newPrice:number;date:string;time:string;status:string}[]};if(response.ok)setScheduled((body.schedules||[]).filter(item=>item.productId===p.id));}).catch(()=>undefined);return()=>controller.abort();},[p?.id,d.revision]);
  useEffect(()=>{if(!imageFile){setLocalPreview(undefined);return;}const url=URL.createObjectURL(imageFile);setLocalPreview(url);return()=>URL.revokeObjectURL(url);},[imageFile]);
  useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(dirty){event.preventDefault();event.returnValue="";}};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[dirty]);
  if (id && !p) return <p>Product unavailable.</p>;
  if (draftId && !catalogueDraft) return <p>Catalogue draft unavailable.</p>;
  return (
    <form
      className="box product-editor"
      onChange={()=>setDirty(true)}
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        wait(true);
        try {
          const uploaded = imageFile
            ? stagedImage || await upload(imageFile, setImageProgress)
            : undefined;
          if (uploaded) setStagedImage(uploaded);
          const product = {
            ...p,
            id: p?.id || catalogueDraft?.id || crypto.randomUUID(),
            name: canEditDetails ? String(form.get("name")||"") : p?.name || catalogueDraft?.name,
            tamilName: canEditDetails ? String(form.get("tamilName") || "").trim() || undefined : p?.tamilName,
            description: canEditDetails ? String(form.get("description")||"") : p?.description,
            categoryId: canEditDetails ? String(form.get("categoryId") || "") || undefined : p?.categoryId,
            category: categories(d).find((item) => item.id === String(form.get("categoryId")))?.name || p?.category || catalogueDraft?.category || String(form.get("category") || ""),
            availability: canEditDetails ? form.get("availability") : p?.availability,
            visible: canEditDetails ? form.has("visible") : p?.visible ?? false,
            image: imageRemoved ? "/product-placeholder.svg" : uploaded || p?.image || catalogueDraft?.image || (catalogueDraft ? undefined : "/product-placeholder.svg"),
            images: p?.images || [],
            original: String(form.get("original") || "").trim()
              ? Number(form.get("original"))
              : p?.original,
            ...Object.fromEntries(numbers.map((k) => [k,
              k === "low" && !form.get(k) ? p?.low : form.has(k) ? Number(form.get(k)) : p?.[k] ?? 0])),
            max: canEditDetails ? stockMaximum ? null : Number(form.get("max")) : p?.max,
          };
          const saved=await save({ action: "product", product, ...(catalogueDraft ? { draftId: catalogueDraft.id } : {}) }, "/admin/products");
          if(saved)setDirty(false);
        } catch (e) {
          notify((e as Error).message);
        } finally {
          wait(false);
        }
      }}
    >
      <section className="product-editor-section"><h3>Basic information</h3><div className="pair product-name-fields">
        <label>
          English flower name
          <input name="name" required defaultValue={p?.name||catalogueDraft?.name} disabled={!canEditDetails} onChange={(event) => setEnglishName(event.target.value)} />
        </label>
        <label>
          Tamil flower name (optional)
          <input name="tamilName" lang="ta" maxLength={60} value={tamilName} disabled={!canEditDetails} onChange={(event) => setTamilName(event.target.value)} placeholder="Enter the Tamil name" />
        </label>
        <p className="bilingual-preview" aria-live="polite">
          Preview: <strong>{englishName.trim() || "Flower name"}</strong>{tamilName.trim() && <> <span lang="ta">({tamilName.trim()})</span></>}
        </p>
      </div>
      <label>
        Business category
        <select name="categoryId" required disabled={!canEditDetails} defaultValue={p?.categoryId || catalogueDraft?.categoryId || categories(d).find((item) => item.name === p?.category)?.id || ""}>
          <option value="" disabled>Select a category</option>
          {categories(d).map((item) => <option key={item.id} value={item.id}>{item.name}{item.tamilName ? ` (${item.tamilName})` : ""}</option>)}
        </select>
      </label>
      <label>
        Description
        <textarea
          name="description"
          maxLength={500}
          defaultValue={p?.description}
          disabled={!canEditDetails}
        />
      </label>
      </section>
      <section className="product-editor-section"><h3>Product image</h3>{canEditDetails ? <>
      <ImageField
        image={p?.image || catalogueDraft?.image}
        file={imageFile}
        removed={imageRemoved}
        progress={imageProgress}
        onProgress={setImageProgress}
        onChange={(file, removed) => {
          setImageFile(file);
          setImageRemoved(removed);
          setStagedImage(undefined);
        }}
      />
      </> : <p>Image changes require Owner or Manager access.</p>}</section>
      <section className="product-editor-section"><h3>Pricing and inventory</h3>{p&&<p>Current price: {money(p.price)}{d.catalogueDemo ? " indicative" : " / kg"} · {p.previous!==undefined?`Previous recorded price: ${money(p.previous)}${d.catalogueDemo ? "" : " / kg"}`:"Previous price unavailable"}</p>}
      <div className="pair">
        {canEditDetails && <label>Maximum purchase quantity
          <select value={stockMaximum ? "stock" : "fixed"} onChange={event => setStockMaximum(event.target.value === "stock")}>
            <option value="stock">Available stock</option>
            <option value="fixed">Fixed cap (kg)</option>
          </select>
        </label>}
        {editorNumbers.filter(k => k !== "max" || !stockMaximum).map((k) => (
          <label key={k}>
            {fields[k]}
            <input
              type="number"
              required={k !== "low" || !d.catalogueDemo || p?.low !== undefined}
              name={k}
              min={k === "stock" || k === "low" ? 0 : 1}
              defaultValue={p?.[k] ?? (k === "min" ? 1 : undefined)}
              disabled={!canEditInventory}
              onChange={k==="price"?(event)=>setPreviewPrice(Number(event.target.value)):undefined}
            />
          </label>
        ))}
        {canEditDetails&&<label>
          Original ₹ (optional)
          <input name="original" type="number" min={1} defaultValue={p?.original} />
        </label>}
      </div>
      </section>
      {canEditDetails&&<section className="product-editor-section"><h3>Publication and availability</h3><label>
        Availability
        <select name="availability" value={previewAvailability} onChange={event=>setPreviewAvailability(event.target.value)}>
          <option value="regular">Regular</option><option value="preorder">Pre-order enquiry</option><option value="unavailable">Temporarily unavailable</option>
        </select>
      </label><label>
        <input
          name="visible"
          type="checkbox"
          defaultChecked={p?.visible ?? false}
        />{" "}
        Publish in storefront when saved
      </label>
      </section>}
      <section className="product-preview"><h3>Customer preview</h3><div className="row"><ProductImage src={imageRemoved?undefined:localPreview||stagedImage||p?.image||catalogueDraft?.image} alt={englishName||p?.name||catalogueDraft?.name||"Flower product"}/><div><strong>{englishName||p?.name||catalogueDraft?.name}</strong>{tamilName&&<small lang="ta">({tamilName})</small>}<p>{previewPrice?money(previewPrice):"Price not set"}{d.catalogueDemo ? " indicative" : " / kg"} · {previewAvailability==="unavailable"?"Temporarily unavailable":previewAvailability==="preorder"?"Preorder enquiry":"Regular"}</p></div></div></section>
      {p&&scheduled.map(item=><p className="schedule-status status-pending" key={`${item.date}-${item.time}`}>Scheduled {money(item.newPrice)} / kg · {item.date} {item.time} IST</p>)}
      {p&&canEditDetails&&<a className="button" href={`/admin/inventory?view=scheduled&product=${encodeURIComponent(p.id)}`} onClick={event=>{if(dirty&&!confirm("Leave with unsaved product edits?"))event.preventDefault();}}>Schedule future price</a>}
      <div className="product-editor-save stick"><button type="submit" disabled={!canEditInventory || busy || uploading || ((!p && !catalogueDraft) && !imageFile) || (!!catalogueDraft && !imageFile && !catalogueDraft.image)} className="primary">
        {uploading ? "Saving flower…" : "Save flower"}
      </button>
      <a className="button" href="/admin/products" onClick={event=>{if(dirty&&!confirm("Discard unsaved product edits and leave?"))event.preventDefault();}}>Cancel changes</a></div>
      {d.role === "Owner" && <section className="image-cleanup box">
        <h3>Unused image cleanup</h3>
        <p>Only unattached images older than the seven day grace period are listed. Catalogue, archived product, and historical order references are protected.</p>
        <button type="button" disabled={cleanupBusy} onClick={async () => {
          setCleanupBusy(true);
          try {
            const response = await fetch("/api/image?cleanup=1", { cache: "no-store" });
            const report = await response.json() as { count: number; candidates: { id: string; status: string; eligibleAfter: number }[]; error?: string };
            if (!response.ok) throw Error(report.error || "Could not load cleanup report.");
            setCleanup(report);
          } catch (error) { notify((error as Error).message); }
          finally { setCleanupBusy(false); }
        }}>{cleanupBusy ? "Checking…" : "Review dry-run cleanup report"}</button>
        {cleanup && <p role="status">{cleanup.count} eligible image {cleanup.count === 1 ? "object" : "objects"}. {cleanup.candidates.map((item) => item.id).join(", ") || "Nothing is eligible."}</p>}
      </section>}
      {p && d.role === "Owner" && (
        <button
          type="button"
          disabled={busy || uploading}
          onClick={async () => {
            const archived = !p.archived;
            if (
              archived &&
              !confirm(
                `Archive ${p.name}? It will be removed from the storefront, while existing orders remain intact.`,
              )
            )
              return;
            if (await save({ action: "archive", id: p.id, archived }))
              location.assign("/admin/products");
          }}
        >
          {p.archived ? "Restore product" : "Archive product"}
        </button>
      )}
    </form>
  );
}
export function Products({ group = false }: { group?: boolean }) {
  const { d } = useStore(),
    { busy, save } = useSave();
  const [term, setTerm] = useState("");
  const [category, setCategory] = useState("all");
  const [availability, setAvailability] = useState("all");
  const [publication, setPublication] = useState("all");
  const [missingImage, setMissingImage] = useState(false);
  const [sort, setSort] = useState("name");
  const [view, setView] = useState(() => typeof localStorage === "undefined" ? "table" : localStorage.getItem("pookal-products-view") || "table");
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkMode, setBulkMode] = useState("increase-fixed");
  const [bulkValue, setBulkValue] = useState("10");
  const [review, setReview] = useState(false);
  const pendingBulk=useRef<{fingerprint:string;id:string}|undefined>(undefined);
  const allowed = ["Owner", "Manager", "Inventory"].includes(d.role || "");
  const counts=catalogueSummary(d);
  const products = [...d.products].filter((p) => {
    const categoryMatch = category === "all" || p.categoryId === category;
    const availabilityMatch = availability === "all" || (availability === "unavailable" ? p.availability === "unavailable" : availability === "preorder" ? p.availability === "preorder" : availability === "regular" ? (!p.availability || p.availability === "regular") : availability === "out" ? p.stock < p.min : availability === "low" ? p.stock >= p.min && p.stock <= (p.low ?? 5) : true);
    const publicationMatch = publication === "all" || (publication === "archived" ? !!p.archived : publication === "published" ? !!p.visible && !p.archived : !p.visible && !p.archived);
    const q = term.trim().toLocaleLowerCase();
    return categoryMatch && availabilityMatch && publicationMatch && (!missingImage || !p.image || p.image === "/product-placeholder.svg") && (!q || `${p.name} ${p.tamilName || ""} ${p.category}`.normalize("NFC").toLocaleLowerCase().includes(q));
  }).sort((a,b) => sort === "price" ? a.price-b.price : sort === "stock" ? a.stock-b.stock : sort === "updated" ? (b.updatedAt||b.created||0)-(a.updatedAt||a.created||0) : a.name.localeCompare(b.name));
  const drafts = (d.catalogueDrafts || []).filter((draft)=>!d.products.some((product)=>product.id===draft.id));
  const temporarilyUnavailable = d.products.filter((p) => p.availability === "unavailable" && !p.archived).length;
  const changePreview = selected.map((id) => d.products.find((p) => p.id === id)).filter((p): p is Product => !!p).map((p) => {
    const amount = Number(bulkValue);
    if(bulkMode==="add-stock")return {...p,stock:p.stock+amount};
    if(bulkMode==="reduce-stock")return {...p,stock:p.stock-amount};
    if(bulkMode==="set-stock")return {...p,stock:amount};
    if(bulkMode==="unavailable")return {...p,availability:"unavailable" as const};
    if(bulkMode==="restore-availability")return p.availability==="unavailable"?{...p,availability:"regular" as const}:p;
    const price = bulkMode === "set-price" ? amount : bulkMode === "increase-percent" ? Math.round(p.price * (100 + amount) / 100) : bulkMode === "decrease-percent" ? Math.round(p.price * (100 - amount) / 100) : bulkMode === "decrease-fixed" ? p.price-amount : p.price+amount;
    return { ...p, price };
  });
  const stockMode=["add-stock","reduce-stock","set-stock"].includes(bulkMode);
  const bulkSkipped=bulkMode==="restore-availability"?changePreview.filter(p=>!p.archived&&(p.availability!=="regular"||d.products.find(old=>old.id===p.id)?.availability!=="unavailable")):[];
  const bulkInvalid=changePreview.filter(p=>p.archived||!Number.isInteger(p.price)||p.price<1||p.price>100000||!Number.isInteger(p.stock)||p.stock<0||p.stock>100000||(!["set-price","set-stock","unavailable","restore-availability"].includes(bulkMode)&&(!Number.isInteger(Number(bulkValue))||Number(bulkValue)<1)));
  const validPreview=changePreview.filter(p=>!bulkInvalid.some(invalid=>invalid.id===p.id)&&!bulkSkipped.some(skipped=>skipped.id===p.id));
  function setViewMode(next: string) { setView(next); localStorage.setItem("pookal-products-view", next); }
  async function applyBulk() {
    if (!validPreview.length || busy) return;
    if (!confirm(`Apply this change to ${validPreview.length} valid products? ${bulkInvalid.length} invalid product(s) will be skipped.`)) return;
    let payload:Record<string,unknown>;
    if(stockMode){
      const operation=bulkMode==="add-stock"?"add":bulkMode==="reduce-stock"?"reduce":"set";
      const changes=validPreview.map(p=>({productId:p.id,quantity:operation==="set"?p.stock:Number(bulkValue)}));
      const fingerprint=JSON.stringify({operation,changes,revision:d.revision});
      if(pendingBulk.current?.fingerprint!==fingerprint)pendingBulk.current={fingerprint,id:crypto.randomUUID()};
      payload={action:"bulk-adjust-stock",batchId:pendingBulk.current.id,operation,reason:"manual_correction",changes,revision:d.revision};
    }else if(bulkMode==="unavailable"||bulkMode==="restore-availability")payload={action:"bulk",products:validPreview,revision:d.revision};
    else payload={action:"bulk",source:"bulk_price_adjustment",products:validPreview,revision:d.revision};
    if (await save(payload)) { pendingBulk.current=undefined;setSelected([]); setReview(false); }
  }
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
              key={p.id}
              className="line"
              onSubmit={(e) => {
                e.preventDefault();
                const category = String(
                  new FormData(e.currentTarget).get("category"),
                );
                save({
                  action: "bulk",
                  products: d.products
                    .filter((x) => x.categoryId === p.id || (!x.categoryId && x.category === p.name))
                    .map((x) => ({ ...x, category, categoryId: p.id })),
                });
              }}
            >
              <input
                name="category"
                required
                aria-label="Category"
                defaultValue={p.name}
              />
              <button disabled={busy}>Rename</button>
            </form>
          ))}
        </>
      ) : (
        <section className="product-manager" aria-label="Product management">
          <div className="product-stats"><span><b>{d.products.length + drafts.length}</b> Products</span><span><b>{counts.published}</b> Published</span><span><b>{drafts.length}</b> Drafts</span><span><b>{counts.low+counts.out}</b> Low / out</span><span><b>{temporarilyUnavailable}</b> Temporarily unavailable</span><span><b>{d.products.filter(p=>p.archived).length}</b> Archived</span></div>
          <div className="product-toolbar">
            <label>Search English or Tamil<input value={term} onChange={e=>setTerm(e.target.value)} placeholder="Search products" /></label>
            <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">All categories</option>{categories(d).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label>Availability<select aria-label="Product availability filter" value={availability} onChange={e=>setAvailability(e.target.value)}><option value="all">All availability</option><option value="regular">Regular</option><option value="preorder">Preorder</option><option value="unavailable">Temporarily unavailable</option><option value="low">Low stock</option><option value="out">Out of stock</option></select></label>
            <label>Publication<select value={publication} onChange={e=>setPublication(e.target.value)}><option value="all">All products</option><option value="published">Published</option><option value="draft">Hidden / draft</option><option value="archived">Archived</option></select></label>
            <label>Sort<select value={sort} onChange={e=>setSort(e.target.value)}><option value="name">Name</option><option value="price">Price: low to high</option><option value="stock">Stock: low to high</option><option value="updated">Recently updated</option></select></label>
            <label className="product-check"><input type="checkbox" checked={missingImage} onChange={e=>setMissingImage(e.target.checked)} /> Missing image</label>
            <div className="product-view-switch" role="group" aria-label="Product view"><button type="button" aria-pressed={view==="table"} onClick={()=>setViewMode("table")}>Table</button><button type="button" aria-pressed={view==="grid"} onClick={()=>setViewMode("grid")}>Grid</button></div>
          </div>
          {allowed && <div className="product-bulk"><button type="button" disabled={!products.length} onClick={()=>{if(confirm(`Select all ${products.length} filtered products?`))setSelected(Array.from(new Set([...selected,...products.map(p=>p.id)])));}}>Select all filtered ({products.length})</button><span>{selected.length} selected</span><label>Bulk action<select value={bulkMode} onChange={e=>setBulkMode(e.target.value)}><option value="increase-fixed">Increase price by ₹</option><option value="decrease-fixed">Decrease price by ₹</option><option value="increase-percent">Increase price by %</option><option value="decrease-percent">Decrease price by %</option><option value="set-price">Set common price ₹</option><option value="add-stock">Add stock kg</option><option value="reduce-stock">Reduce stock kg</option><option value="set-stock">Set available stock kg</option>{["Owner","Manager"].includes(d.role||"")&&<><option value="unavailable">Temporarily unavailable</option><option value="restore-availability">Restore regular availability</option></>}</select></label>{!["unavailable","restore-availability"].includes(bulkMode)&&<input type="number" min="0" step="1" aria-label="Bulk price or stock amount" value={bulkValue} onChange={e=>setBulkValue(e.target.value)} />}<button type="button" disabled={!selected.length} onClick={()=>setReview(true)}>Review changes</button><button type="button" onClick={()=>setSelected([])}>Clear selection</button></div>}
          {review && <section className="product-review box"><h3>Review bulk changes</h3><p>{validPreview.length} affected · {bulkInvalid.length+bulkSkipped.length} invalid or skipped</p>{bulkInvalid.map(p=><p className="warn" key={`invalid-${p.id}`}>{p.name}: proposed price or stock is out of range, or product is archived.</p>)}{bulkSkipped.map(p=><p key={`skipped-${p.id}`}>{p.name}: only temporarily unavailable products can be restored.</p>)}{validPreview.map(p=>{const old=d.products.find(x=>x.id===p.id)!;return <p key={p.id}><strong>{p.name}</strong>{p.price!==old.price&&<> Price {money(old.price)} → {money(p.price)} ({p.price-old.price>0?"+":""}{money(p.price-old.price)})</>}{p.stock!==old.stock&&<> · Stock {old.stock} → {p.stock} kg ({p.stock-old.stock>0?"+":""}{p.stock-old.stock} kg)</>}{p.availability!==old.availability&&<> · {p.availability==="unavailable"?"Temporarily unavailable":"Regular availability"}</>}</p>})}<div className="row"><button type="button" onClick={()=>setReview(false)}>Cancel</button><button type="button" className="primary" disabled={busy||validPreview.length===0} onClick={applyBulk}>{busy?"Saving…":"Confirm and save"}</button></div></section>}
          <p aria-live="polite">Showing {products.length} products. Draft catalogue entries: {drafts.length}. Drafts are not included in published product totals.</p>
            {!products.length ? <p className="box">No products match these filters.</p> : view === "table" ? <div className="table product-table-wrap"><table><thead><tr><th>Select</th><th>Product</th><th>Category</th><th>{d.catalogueDemo ? "Indicative price" : "Price / kg"}</th><th>Stock kg</th><th>Limits kg</th><th>Availability</th><th>Publication</th><th>Updated</th><th>Actions</th></tr></thead><tbody>{products.map(p=><tr key={p.id}><td><input type="checkbox" aria-label={`Select ${p.name}`} checked={selected.includes(p.id)} onChange={e=>setSelected(e.target.checked?[...selected,p.id]:selected.filter(id=>id!==p.id))} /></td><td><div className="product-table-name"><ProductImage src={p.image} alt={p.name}/><span><strong>{p.name}</strong>{p.tamilName&&<small lang="ta">({p.tamilName})</small>}</span></div></td><td>{p.category}</td><td>{money(p.price)}</td><td>{p.stock}</td><td>{p.min}–{p.max ?? "stock"}</td><td>{p.archived?"Archived":p.availability==="unavailable"?"Temporarily unavailable":p.availability==="preorder"?"Preorder":"Regular"}</td><td>{p.archived?"Archived":p.visible?"Published":"Hidden"}</td><td>{p.updatedAt?new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeZone:"Asia/Kolkata"}).format(p.updatedAt):"—"}</td><td><div className="product-row-actions"><a href={`/admin/products/${p.id}/edit`}>Edit</a>{allowed&&<a href={`/admin/inventory/history?product=${encodeURIComponent(p.id)}`}>History</a>}{p.visible&&!p.archived&&["Owner","Manager"].includes(d.role||"")&&<button type="button" disabled={busy} onClick={()=>save({action:"product",product:{...p,availability:p.availability==="unavailable"?"regular":"unavailable"},revision:d.revision})}>{p.availability==="unavailable"?"Show":"Hide"}</button>}{d.role==="Owner"&&!p.archived&&<button type="button" onClick={()=>confirm(`Archive ${p.name}?`)&&save({action:"archive",id:p.id,archived:true,revision:d.revision})}>Archive</button>}</div></td></tr>)}</tbody></table></div> : <div className="product-grid">{products.map(p=><article className="product-card box" key={p.id}><label className="product-card-select"><input type="checkbox" aria-label={`Select ${p.name}`} checked={selected.includes(p.id)} onChange={e=>setSelected(e.target.checked?[...selected,p.id]:selected.filter(id=>id!==p.id))}/> Select</label><ProductImage src={p.image} alt={p.name}/><div><strong>{p.name}</strong>{p.tamilName&&<small lang="ta">({p.tamilName})</small>}<small>{p.category} · {p.archived?"Archived":p.availability==="unavailable"?"Temporarily unavailable":p.availability||"Regular"}</small><p>{money(p.price)} / kg · {p.stock} kg</p></div><a href={`/admin/products/${p.id}/edit`}>Quick edit</a></article>)}</div>}
        </section>
      )}
    </>
  );
}

export function CatalogueDrafts() {
  const { d } = useStore();
  const [term, setTerm] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [completionFilter,setCompletionFilter]=useState("all");
  const [page, setPage] = useState(0);
  const drafts = (d.catalogueDrafts || []).filter((draft)=>!d.products.some((product)=>product.id===draft.id));
  const filtered = drafts.filter((item) => {
    const category = categories(d).find((value) => value.id === item.categoryId);
    const search = `${item.name} ${item.tamilName || ""} ${item.category} ${category?.tamilName || ""}`.normalize("NFC").toLocaleLowerCase();
    const missingImage=!item.image||item.image==="/product-placeholder.svg";
    const missingCategory=!category;
    const missingPrice=true;
    const missingStockLimits=true;
    const ready=!missingImage&&!missingCategory&&!missingPrice&&!missingStockLimits;
    const matchesCompletion=completionFilter==="all"||(completionFilter==="ready"&&ready)||(completionFilter==="price"&&missingPrice)||(completionFilter==="image"&&missingImage)||(completionFilter==="stock"&&missingStockLimits)||(completionFilter==="category"&&missingCategory);
    return matchesCompletion&&(categoryId === "all" || item.categoryId === categoryId) && search.includes(term.normalize("NFC").trim().toLocaleLowerCase());
  });
  const pageSize = 20;
  return <section className="catalogue-drafts">
    <div className="row"><h3>Unpublished catalogue</h3><span>{drafts.length} unique drafts · prices and stock are not supplied</span></div>
    <p>Business catalogue entries stay hidden until an authorized editor adds required stock, pricing and an accurate product image.</p>
    <div className="catalogue-draft-toolbar"><label>Search English, Tamil or category<input value={term} onChange={(event) => { setTerm(event.target.value); setPage(0); }} /></label><label>Category<select value={categoryId} onChange={(event) => { setCategoryId(event.target.value); setPage(0); }}><option value="all">All categories</option>{categories(d).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Completion<select value={completionFilter} onChange={event=>{setCompletionFilter(event.target.value);setPage(0);}}><option value="all">All drafts</option><option value="ready">Ready for review</option><option value="price">Missing price</option><option value="image">Missing image</option><option value="stock">Missing stock or limits</option><option value="category">Missing category</option></select></label></div>
    <div className="catalogue-draft-list">{filtered.slice(page * pageSize, (page + 1) * pageSize).map((item) => {const category=categories(d).find(value=>value.id===item.categoryId);const missing=[!category,!item.image||item.image==="/product-placeholder.svg",true,true].filter(Boolean).length;const complete=4-missing;return <article className="line" key={item.id}><ProductImage src={item.image} alt={item.name} /><div className="grow"><strong>{item.name}</strong>{item.tamilName && <small lang="ta">{item.tamilName}</small>}<small>{item.category} · Missing: {!category?"category, ":""}{!item.image||item.image==="/product-placeholder.svg"?"image, ":""}price and stock (limits default to 1 kg through available stock)</small><progress value={complete} max="4" aria-label={`${complete} of 4 publication requirements completed`}/><small>{complete}/4 publication requirements completed</small></div>{["Owner", "Manager"].includes(d.role || "") && <a href={`/admin/catalogue-drafts/${item.id}`}>Complete details →</a>}</article>;})}</div>
    {!filtered.length && <p className="box">No catalogue drafts match.</p>}
    {filtered.length > pageSize && <div className="row"><button disabled={!page} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page + 1} of {Math.ceil(filtered.length / pageSize)}</span><button disabled={(page + 1) * pageSize >= filtered.length} onClick={() => setPage(page + 1)}>Next</button></div>}
  </section>;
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
    minWeight:"Minimum weight kg",
    min: "Minimum subtotal ₹",
    max: "Maximum subtotal ₹",
    limit: "Maximum weight kg",
    hold: "Hold minutes",
    start: "Open from (IST)",
    end: "Close at (IST)",
  },
  settings: {
    announcement: "Announcement",
  },
  coupons: { coupon: "Active code (blank disables)", percent: "Discount %" },
};
export function Settings({ page }: { page: string }) {
  const { d } = useStore(),
    { save, busy } = useSave(),
    [s, set] = useState(d.settings),
    [revision] = useState(d.revision),
    [error, report] = useState("");
  const stale = !busy && revision !== d.revision;
  if (stale && page !== "settings")
    return <a href={location.href}>Settings changed. Reload before editing.</a>;
  return (
    <>
    {stale && <p role="alert">Shop settings changed while this page was open. Reload before editing those settings. Business information remains available below and keeps its own revision protection.</p>}
    {!stale && <form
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
        if (page === "cart-settings") {
          config.minEnabled = form.has("minEnabled");
          config.weightEnabled = form.has("weightEnabled");
          config.open = form.has("open");
          config.cod = form.has("cod");
        }
        const check = settings.safeParse(config);
        if (!check.success)
          return report(
            check.error.issues
              .map((i) => i.path.join(".") + " " + i.message)
              .join(" · "),
          );
        if (confirm("Save these settings?"))
          save({ action: "settings", settings: config }, location.href);
      }}
    >
      {page === "settings" && (
        <p>
          <a href="/admin/delivery">Delivery charges and schedules</a> ·{" "}
          <a href="/admin/cart-settings">Order limits and hours</a>
        </p>
      )}
      <h3>
        {page === "delivery"
          ? "Delivery charges"
          : page === "cart-settings"
            ? "Order limits"
            : "Settings"}
      </h3>
      {Object.entries(groups[page]).map(([k, v]) => {
        const type = ["start", "end"].includes(k)
          ? "time"
          : [
                "coupon",
                "location",
                "eta",
                "announcement",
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
      {page === "delivery" && <DeliverySettings s={s} set={set} />}
      {page === "cart-settings" && (
        <>
          <label>
            <input
              type="checkbox"
              name="minEnabled"
              defaultChecked={s.minEnabled !== false}
            />{" "}
            Require minimum subtotal before discounts and delivery
          </label>
          <label>
            <input
              type="checkbox"
              name="weightEnabled"
              defaultChecked={s.weightEnabled}
            />{" "}
            Require minimum weight
          </label>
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
      </button>{" "}
      <button type="button" onClick={() => location.reload()}>
        Cancel
      </button>
      {error && <p role="alert">{error}</p>}
    </form>}
    {page === "settings" && <BusinessInformationSettings />}
    </>
  );
}

function BusinessInformationSettings() {
  const { d, reload, notify } = useStore();
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const viewport = window.visualViewport;
    function positionField() {
      const field = document.activeElement;
      const toolbar = form?.querySelector(".business-settings-actions");
      if (!toolbar || !form) return;
      const inset = viewport ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop) : 0;
      form.style.setProperty("--keyboard", inset + "px");
      if (!(field instanceof HTMLElement) || !form.contains(field) || toolbar.contains(field)) return;
      const rect = field.getBoundingClientRect();
      const top = (viewport?.offsetTop || 0) + 76;
      const bottom = toolbar.getBoundingClientRect().top - 12;
      if (rect.top < top || rect.bottom > bottom)
        window.scrollBy({top: rect.top - top - Math.max(0, (bottom - top - rect.height) / 2), behavior: "instant"});
    }
    const adjust = () => requestAnimationFrame(positionField);
    form.addEventListener("focusin", adjust);
    viewport?.addEventListener("resize", adjust);
    return () => {
      form.removeEventListener("focusin", adjust);
      viewport?.removeEventListener("resize", adjust);
    };
  }, [d.role]);
  const [draft, setDraft] = useState<BusinessInformation>(d.settings.businessInfo);
  const [additional, setAdditional] = useState(d.settings.businessInfo.additionalPhones.map(formatTelephone).join("\n"));
  const [baseRevision, setBaseRevision] = useState(d.revision);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const baseline = useRef({ draft: JSON.stringify(draft), additional });
  const dirty = JSON.stringify(draft) !== baseline.current.draft || additional !== baseline.current.additional;
  const stale = baseRevision !== d.revision;

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const guardLink = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a[href]");
      if (!link || link.getAttribute("href")?.startsWith("#")) return;
      if (!window.confirm("Discard unsaved business information?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", guardLink, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", guardLink, true);
    };
  }, [dirty]);

  function update<K extends keyof BusinessInformation>(key: K, value: BusinessInformation[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setError("");
  }

  function useLatest() {
    setDraft(d.settings.businessInfo);
    const nextAdditional = d.settings.businessInfo.additionalPhones.map(formatTelephone).join("\n");
    setAdditional(nextAdditional);
    baseline.current = { draft: JSON.stringify(d.settings.businessInfo), additional: nextAdditional };
    setBaseRevision(d.revision);
    setError("");
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stale) return;
    const additionalPhones = additional.split(/[\n,]/).map((value) => value.trim()).filter(Boolean);
    const checked = businessInformationSchema.safeParse({ ...draft, additionalPhones });
    if (!checked.success) {
      setError(checked.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join(" · "));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api({ action: "business-info", businessInfo: checked.data, revision: baseRevision });
      baseline.current = { draft: JSON.stringify(checked.data), additional: checked.data.additionalPhones.map(formatTelephone).join("\n") };
      setDraft(checked.data);
      setAdditional(checked.data.additionalPhones.map(formatTelephone).join("\n"));
      setBaseRevision(baseRevision + 1);
      await reload();
      notify("Business information saved");
    } catch (cause) {
      setError((cause as Error).message || "Could not save business information.");
      try { await reload(); } catch { /* Keep the proposed values visible while offline. */ }
    } finally {
      setBusy(false);
    }
  }

  if (d.role !== "Owner")
    return <section className="box business-settings"><h3>Business information</h3><p>Only an Owner can edit public business contact details.</p></section>;

  return (
    <form ref={formRef} className="box business-settings" onSubmit={save}>
      <div className="row"><h3>Business information</h3><span className="business-settings-zone">Display hours use IST and do not control ordering.</span></div>
      <p>These confirmed details appear on the customer contact page and footer. Leave the business email blank until confirmed.</p>
      {stale && <section className="business-settings-conflict" role="alert">
        <strong>Business information changed in another session.</strong>
        <p>Your draft is preserved. Latest saved primary contact: {formatTelephone(d.settings.businessInfo.primaryPhone)}. Latest saved address: {d.settings.businessInfo.address}</p>
        <div className="row"><button type="button" onClick={useLatest}>Use latest saved details</button><button type="button" onClick={() => { setBaseRevision(d.revision); setError("Draft is now based on the latest revision. Review it and save to reapply these business details."); }}>Reapply my draft to latest revision</button></div>
      </section>}
      <div className="business-settings-grid">
        <label>Business display name<input value={draft.displayName} onChange={(event) => update("displayName", event.target.value)} maxLength={80} autoComplete="organization" required /></label>
        <label>Primary contact number<input type="tel" inputMode="tel" autoComplete="tel" value={formatTelephone(draft.primaryPhone)} onChange={(event) => update("primaryPhone", event.target.value as BusinessInformation["primaryPhone"])} /></label>
        <label>WhatsApp number<input type="tel" inputMode="tel" value={formatTelephone(draft.whatsappNumber)} onChange={(event) => update("whatsappNumber", event.target.value as BusinessInformation["whatsappNumber"])} /></label>
        <label>Additional contact numbers <small>One per line</small><textarea value={additional} onChange={(event) => setAdditional(event.target.value)} rows={3} autoComplete="tel" /></label>
        <label className="business-address-field">Business address<textarea value={draft.address} onChange={(event) => update("address", event.target.value)} rows={4} autoComplete="street-address" required /></label>
        <label>Google Maps URL<input type="url" inputMode="url" value={draft.mapsUrl} onChange={(event) => update("mapsUrl", event.target.value)} placeholder="https://maps.app.goo.gl/..." required /></label>
        <label>Business email <small>Optional · pending confirmation</small><input type="email" autoComplete="email" value={draft.email} onChange={(event) => update("email", event.target.value)} placeholder="Leave blank until confirmed" /></label>
        <label>Opening time (IST)<input type="time" value={draft.openingTime} onChange={(event) => update("openingTime", event.target.value)} required /></label>
        <label>Closing time (IST)<input type="time" value={draft.closingTime} onChange={(event) => update("closingTime", event.target.value)} required /></label>
      </div>
      <fieldset className="business-working-days"><legend>Working days <small>Display only · independent of ordering hours</small></legend>{[[1,"Monday"],[2,"Tuesday"],[3,"Wednesday"],[4,"Thursday"],[5,"Friday"],[6,"Saturday"],[0,"Sunday"]].map(([day,label]) => <label key={day}><input type="checkbox" checked={draft.workingDays.includes(Number(day))} onChange={(event) => update("workingDays", event.target.checked ? [...draft.workingDays, Number(day)] : draft.workingDays.filter((value) => value !== Number(day)))} />{label}</label>)}</fieldset>
      <label className="business-whatsapp-toggle"><input type="checkbox" checked={draft.whatsappVisible} onChange={(event) => update("whatsappVisible", event.target.checked)} /> Show direct WhatsApp link beside the primary number</label>
      {error && <p role="alert" className="business-settings-error">{error}</p>}
      <div className="business-settings-actions"><button className="primary" disabled={busy || stale || !dirty}>{busy ? "Saving…" : "Save business information"}</button><button type="button" disabled={busy || !dirty} onClick={useLatest}>Cancel changes</button><span role="status">{dirty ? "Unsaved changes" : "Saved"}</span></div>
    </form>
  );
}

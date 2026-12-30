import { z } from "zod";
import {
  businessInformationSchema,
  defaultBusinessInformation,
} from "./business.ts";
const amount = z.number().int().min(0).max(100000);
const photo = z
  .string()
  .regex(
    /^\/(flower[0-7]\.webp|catalogue\/(jasmine|crossandra|lotus|tulsi|gerbera|rose|amaranth|cockscomb|samanthi)\.webp|product-placeholder\.svg|api\/image\?id=[a-f0-9-]{36})$/,
  );
const name = z.string().trim().min(1).max(60);
export const flower = z
  .object({
    id: z.string().regex(/^[a-z0-9-]{1,50}$/),
    name,
    tamilName: z.string().trim().max(60).optional(),
    category: name,
    categoryId: z
      .string()
      .regex(/^[a-z0-9-]{1,50}$/)
      .optional(),
    availability: z.enum(["regular", "preorder", "unavailable"]).optional(),
    image: photo,
    images: z.array(photo).max(4).optional(),
    description: z.string().max(500).optional(),
    archived: z.boolean().optional(),
    updatedAt: z.number().int().min(0).optional(),
    original: amount.optional(),
    low: amount.optional(),
    previous: amount.optional(),
    day: z.string().optional(),
    created: amount.or(z.number().int()).optional(),
    price: amount.min(1),
    stock: amount,
    min: amount.min(1).default(1),
    // Null follows available stock. Existing numeric caps remain explicit.
    max: amount.min(1).nullable(),
    visible: z.boolean(),
  })
  .refine((p) => p.max === null || p.min <= p.max, "Minimum exceeds maximum");
export const category = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,50}$/),
  name,
  tamilName: z.string().trim().max(60).optional(),
  slug: z.string().regex(/^[a-z0-9-]{1,80}$/),
  image: photo.optional(),
  displayOrder: z.number().int().min(0).max(10000),
  visible: z.boolean(),
  description: z.string().max(500).optional(),
});
export const catalogueDraft = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,50}$/),
  name,
  tamilName: z.string().trim().max(60).optional(),
  categoryId: z.string().regex(/^[a-z0-9-]{1,50}$/),
  category: name,
  status: z.literal("draft"),
  availability: z.enum(["regular", "preorder", "unavailable"]).optional(),
  image: photo.optional(),
});

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const weekdays = z.array(amount.max(6)).min(1).max(7);
const schedule = z
  .object({
    enabled: z.boolean(),
    same: z.boolean(),
    next: z.boolean(),
    future: z.boolean(),
    days: amount.max(90),
    preparation: amount,
    cutoff: time,
    weekdays,
    blocked: z.array(z.string().date()).max(366),
    slots: z
      .array(
        z
          .object({
            id: z.string().uuid(),
            title: name,
            start: time,
            end: time,
            enabled: z.boolean(),
            weekdays,
            capacity: amount.positive().optional(),
          })
          .refine((x) => x.start < x.end, "Slot must end after it starts"),
      )
      .max(50),
  })
  .refine(
    (x) =>
      new Set(x.slots.map((t) => t.id)).size === x.slots.length &&
      (!x.enabled || x.slots.some((t) => t.enabled)),
    "Use unique slots and enable at least one when scheduling",
  );
export const settings = z
  .object({
    deliveryEnabled: z.boolean().optional(),
    paused: z.boolean().optional(),
    mode: z.enum(["legacy", "fixed", "distance"]).optional(),
    ranges: z
      .array(
        z.object({
          from: amount,
          to: amount,
          fee: amount,
          enabled: z.boolean(),
        }),
      )
      .max(100)
      .optional(),
    schedule: schedule.optional(),
    businessInfo: businessInformationSchema.default({}),
    minEnabled: z.boolean().optional(),
    weightEnabled: z.boolean().optional(),
    minWeight: amount.optional(),
    radius: amount.min(1),
    location: z.string().max(150).optional(),
    announcement: z.string().max(140).optional(),
    eta: z.string().max(80).optional(),
    contact: z.string().max(120).optional(),
    whatsapp: z
      .string()
      .regex(/^([0-9]{10,15})?$/)
      .optional(),
    instagram: z
      .string()
      .regex(/^[a-zA-Z0-9._]{0,30}$/)
      .optional(),
    cod: z.boolean().optional(),
    hold: amount.min(1).max(120).optional(),
    free: amount.optional(),
    rate: amount.optional(),
    start: z
      .string()
      .regex(/^(|(?:[01]\d|2[0-3]):[0-5]\d)$/)
      .optional(),
    end: z
      .string()
      .regex(/^(|(?:[01]\d|2[0-3]):[0-5]\d)$/)
      .optional(),
    coupon: z
      .string()
      .regex(/^[A-Z0-9]{0,18}$/)
      .optional(),
    percent: amount.max(95).optional(),

    fee: amount,
    min: amount,
    max: amount.min(1),
    limit: amount.min(1),
    open: z.boolean(),
    zones: z
      .array(
        z.object({
          pin: z.string().regex(/^[1-9]\d{5}$/),
          km: amount,
          enabled: z.boolean().optional(),
          override: amount.optional(),
        }),
      )
      .min(1)
      .max(500),
  })
  .refine(
    (s) =>
      Boolean(s.start) === Boolean(s.end) &&
      (!s.start || s.start !== s.end) &&
      (!s.weightEnabled || (!!s.minWeight && s.minWeight <= s.limit)) &&
      (s.minEnabled === false || s.min <= s.max) &&
      new Set(s.zones.map((x) => x.pin)).size === s.zones.length,
    "Check shop hours, totals, weight limits and duplicate PIN codes",
  )
  .refine((s) => {
    const rows = (s.ranges || [])
      .filter((r) => r.enabled)
      .sort((a, b) => a.from - b.from);
    return (
      (s.ranges || []).every((r) => r.from < r.to) &&
      (!rows.length
        ? s.mode !== "distance"
        : rows.every((r, i) => r.from === (rows[i - 1]?.to ?? 0)) &&
          (s.mode !== "distance" || rows[rows.length - 1].to >= s.radius))
    );
  }, "Active ranges must meet without gaps or overlaps from zero and cover the radius in distance mode");
export type Product = z.infer<typeof flower>;
export type Category = z.infer<typeof category>;
export type CatalogueDraft = z.infer<typeof catalogueDraft>;
export type Config = z.infer<typeof settings>;
export type Cart = Record<string, number>;
export type Market = {
  catalogueDemo?: boolean;
  products: Product[];
  settings: Config;
  updated: number;
  categories?: Category[];
  catalogueDrafts?: CatalogueDraft[];
};
export const seed: Market = {
  updated: 0,
  settings: {
    radius: 40,
    fee: 60,
    min: 0,
    minEnabled: false,
    max: 50000,
    limit: 50,
    open: true,
    businessInfo: defaultBusinessInformation,
    zones: [
      { pin: "600001", km: 5 },
      { pin: "600017", km: 12 },
      { pin: "600042", km: 24 },
      { pin: "600045", km: 37 },
      { pin: "600048", km: 46 },
    ],
  },
  products: [
    "Orange marigold",
    "Jasmine buds",
    "Country rose",
    "Yellow chrysanthemum",
    "Pink lotus",
    "Crossandra",
    "White tuberose",
    "Purple orchid",
  ].map((name, i) => ({
    name,
    tamilName: [
      "ஆரஞ்சு சாமந்தி",
      "மல்லிகை",
      "நாட்டுரோஜா",
      "மஞ்சள் செவ்வந்தி",
      "தாமரை",
      "கனகாம்பரம்",
      "சம்பங்கி",
      "ஆர்க்கிட்",
    ][i],
    id: "f" + i,
    image: "/flower" + i + ".webp",
    category: [
      "Marigold",
      "Jasmine",
      "Rose",
      "Chrysanthemum",
      "Lotus",
      "Crossandra",
      "Tuberose",
      "Orchid",
    ][i],
    price: [120, 640, 240, 160, 480, 320, 290, 760][i],
    stock: [50, 12, 25, 35, 8, 22, 18, 7][i],
    min: 1,
    max: [10, 5, 10, 15, 5, 10, 10, 5][i],
    visible: true,
  })),
};
export const money = (v: number) => "₹" + v.toLocaleString("en-IN");
export const address = z.object({
  name,
  email: z.union([z.literal(""), z.string().email()]).optional(),
  instructions: z.string().max(180).optional(),
  phone: z
    .string()
    .max(20)
    .transform((v) =>
      v.replace(/[ ()-]/g, "").replace(/^(?:[+]?91|0)(?=[6-9]\d{9}$)/, ""),
    )
    .pipe(z.string().regex(/^[6-9]\d{9}$/)),
  address: z.string().trim().min(6).max(500),
  pin: z.string().regex(/^\d{6}$/),
});
const details = z.object({
  house: name,
  street: name,
  locality: name,
  city: name,
  landmark: z.string().max(60).optional(),
  business: z.string().max(60).optional(),
  state: z.string().max(60).optional(),
});
export const checkout = address.extend({
  form: details,
  deliveryDate: z.string().date().optional(),
  slotId: z.string().uuid().optional(),
  key: z.string().uuid(),
  coupon: z.string().max(18).optional(),
  method: z.enum(["Online", "COD"]).optional(),
  cart: z.record(z.string().regex(/^[a-z0-9-]{1,50}$/), amount.min(1)),
  total: amount.max(200000),
  id: z.string().uuid(),
  revision: z.number().int(),
});
// Coverage is the shop's explicit list of approved Chennai PINs, never a prefix.
function deliveryQuote(s: Config, pin: string) {
  const zone = s.zones?.find((x) => x.pin === pin);
  if (!zone || !/^[1-9]\d{5}$/.test(pin) || s.deliveryEnabled === false ||
      s.paused || zone.enabled === false || !Number.isInteger(zone.km) ||
      zone.km < 0 || !Number.isInteger(s.radius) || s.radius < 1 || zone.km > s.radius)
    return null;
  if (s.mode !== "distance" && (!Number.isSafeInteger(s.fee) || s.fee < 0)) return null;
  const fee =
    s.mode === "distance"
      ? s.ranges?.find(
          (r) =>
            r.enabled && (zone.km > r.from || r.from === 0) && zone.km <= r.to,
        )?.fee
      : s.fee + (s.mode === "fixed" ? 0 : zone.km * (s.rate ?? 0));
  if (fee == null || !Number.isSafeInteger(fee) || fee < 0 ||
      (zone.override !== undefined && (!Number.isSafeInteger(zone.override) || zone.override < 0)))
    return null;
  return { zone, fee: zone.override ?? fee };
}
export function delivery(s: Config, pin: string) {
  return deliveryQuote(s, pin)?.zone ?? null;
}
export function deliveryFee(s: Config, pin: string, net?: number) {
  const result = deliveryQuote(s, pin);
  if (!result) throw Error("Delivery is unavailable for this PIN code.");
  return s.free && net !== undefined && net >= s.free
    ? 0
    : result.fee;
}
export function requirements(s: Config, value: number, kg: number) {
  return [
    {
      target: s.minEnabled === false ? 0 : s.min,
      current: value,
      unit: "value",
    },
    {
      target: s.weightEnabled ? s.minWeight || 0 : 0,
      current: kg,
      unit: "weight",
    },
  ].filter((r) => r.target);
}
export function calendar(
  s: Config,
  at: number,
  counts: Record<string, number> = {},
) {
  const c = s.schedule;
  if (!c?.enabled) return [];
  const local = new Date(at + 19800000);
  return Array.from({ length: c.days + 1 }, (_, i) => {
    const day = new Date(+local + i * 86400000),
      date = day.toISOString().slice(0, 10),
      weekday = day.getUTCDay();
    const closed =
      s.paused ||
      s.deliveryEnabled === false ||
      !(i === 0 ? c.same : i === 1 ? c.next : c.future) ||
      !c.weekdays.includes(weekday) ||
      c.blocked.includes(date);
    const slots = c.slots
      .filter((t) => t.enabled)
      .sort((a, b) => a.start.localeCompare(b.start))
      .map((t) => {
        const reason =
          closed || !t.weekdays.includes(weekday)
            ? "Unavailable"
            : !i && local.toISOString().slice(11, 16) >= c.cutoff
              ? "Cutoff passed"
              : Date.parse(date + "T" + t.start + ":00+05:30") <=
                  at + c.preparation * 60000
                ? "Too soon"
                : t.capacity && counts[date + t.id] >= t.capacity
                  ? "Fully booked"
                  : "";
        return {
          id: t.id,
          label: t.title + " · " + t.start + "–" + t.end,
          reason,
        };
      });
    return {
      date,
      label: (i === 0 ? "Today · " : i === 1 ? "Tomorrow · " : "") + date,
      slots,
    };
  });
}
export function quote(
  m: Market,
  cart: Cart,
  pin = "",
  coupon = "",
  estimate = false,
) {
  const lines = Object.entries(cart).map(([id, kg]) => {
    const p = m.products.find((p) => p.id === id && p.visible && !p.archived);
    if (!p) throw Error("A flower is unavailable. Remove it from your bag.");
    if (p.availability === "preorder")
      throw Error(
        p.name + ": pre-order items need an enquiry and cannot be checked out.",
      );
    if (p.availability === "unavailable")
      throw Error(p.name + ": currently unavailable. Remove it from your bag.");
    if (!Number.isInteger(kg) || kg < 1)
      throw Error(p.name + ": enter a whole kilogram quantity.");
    if (kg < p.min)
      throw Error(p.name + ": minimum order is " + p.min + " kg.");
    if (p.max !== null && kg > p.max)
      throw Error(p.name + ": maximum order is " + p.max + " kg.");
    if (kg > p.stock)
      throw Error(
        p.stock
          ? p.name + ": only " + p.stock + " kg available. Adjust your bag."
          : p.name + ": currently out of stock. Remove it from your bag.",
      );
    return { id, name: p.name, price: p.price, kg };
  });
  const total = lines.reduce((sum, l) => sum + l.price * l.kg, 0),
    s = m.settings;
  if (!estimate) {
    const now = new Date(Date.now() + 19800000).toISOString().slice(11, 16);
    if (
      s.start &&
      s.end &&
      (s.start < s.end
        ? now < s.start || now >= s.end
        : now < s.start && now >= s.end)
    )
      throw Error("Orders open " + s.start + " – " + s.end + " IST.");
    if (!s.open) throw Error("Orders are paused.");
    if (!lines.length || total > s.max)
      throw Error(
        "Order value must be between " +
          money(s.minEnabled === false ? 0 : s.min) +
          " and " +
          money(s.max) +
          ".",
      );
    if (lines.reduce((sum, l) => sum + l.kg, 0) > s.limit)
      throw Error("Maximum " + s.limit + " kg per order.");
    for (const r of requirements(
      s,
      total,
      lines.reduce((n, l) => n + l.kg, 0),
    )) {
      if (r.current < r.target)
        throw Error(
          r.unit === "value"
            ? "Minimum order value is " + money(r.target) + "."
            : "Minimum weight is " + r.target + " kg.",
        );
    }
    if (s.paused || s.deliveryEnabled === false)
      throw Error("Delivery is paused.");
  }
  if (coupon && coupon !== s.coupon) throw Error("Coupon is invalid.");
  const discount = coupon ? Math.floor((total * (s.percent || 0)) / 100) : 0;
  const fee = pin
    ? deliveryFee(s, pin, total - discount)
    : estimate
      ? 0
      : s.free && total - discount >= s.free
        ? 0
        : s.fee;
  return { total: total + fee - discount, fee, discount, lines };
}
export const stages = ["Paid", "Accepted", "Packed", "Dispatched", "Delivered"];
export type Order = z.infer<typeof address> &
  ReturnType<typeof quote> & {
    id: string;
    deliveryDate?: string;
    slotId?: string;
    slotLabel?: string;
    coupon?: string;
    business?: string;
    created: number;
    status: string;
    demo: boolean;
    key?: string;
    method?: string;
    expires?: number;
    eta?: string;
    link?: string;
    url?: string;
  };
export type Data = Market & {
  profile?:string;
  refreshed?:number;
  cursor?:number;
  notices?:import("./dashboard").Notice[];
  overview?:import("./dashboard").Overview;
  calendar?: ReturnType<typeof calendar>;
  revision: number;
  role: string;
  demo: boolean;
  orders: Order[];
  popularity: Record<string, number>;
  events: { actor: string; at: number; detail: string }[];
  staff: { email: string; role: string }[];
};

export const day = (n = Date.now()) =>
  new Date(n + 19800000).toISOString().slice(0, 10);
export const slug = (s: string) =>
  encodeURIComponent(s.trim().toLowerCase().replace(/\s+/g, "-"));
export const productPath = (p: Product) => "/shop/" + slug(p.name) + "-" + p.id;
export const label = (o: Order) =>
  o.status === "Dispatched"
    ? "Out for delivery"
    : o.method === "COD" && o.status === "Accepted"
      ? "Accepted · COD"
      : o.status;

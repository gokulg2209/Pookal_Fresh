import { z } from "zod";
const amount = z.number().int().min(0).max(100000);
const photo = z
  .string()
  .regex(/^\/(flower[0-7]\.webp|api\/image\?id=[a-f0-9-]{36})$/);
const name = z.string().trim().min(1).max(60);
export const flower = z
  .object({
    id: z.string().regex(/^[a-z0-9-]{1,50}$/),
    name,
    category: name,
    image: photo,
    images: z.array(photo).max(4).optional(),
    description: z.string().max(500).optional(),
    original: amount.optional(),
    low: amount.optional(),
    previous: amount.optional(),
    day: z.string().optional(),
    created: amount.or(z.number().int()).optional(),
    price: amount.min(1),
    stock: amount,
    min: amount.min(1),
    max: amount.min(1),
    visible: z.boolean(),
  })
  .refine((p) => p.min <= p.max, "Minimum exceeds maximum");
export const settings = z
  .object({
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
      .regex(/^(|[0-2]\d:[0-5]\d)$/)
      .optional(),
    end: z
      .string()
      .regex(/^(|[0-2]\d:[0-5]\d)$/)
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
      .array(z.object({ pin: z.string().regex(/^[1-9]\d{5}$/), km: amount }))
      .min(1)
      .max(500),
  })
  .refine(
    (s) =>
      s.min <= s.max &&
      new Set(s.zones.map((x) => x.pin)).size === s.zones.length,
    "Check totals and duplicate PIN codes",
  );
export type Product = z.infer<typeof flower>;
export type Config = z.infer<typeof settings>;
export type Cart = Record<string, number>;
export type Market = { products: Product[]; settings: Config; updated: number };
export const seed: Market = {
  updated: 0,
  settings: {
    radius: 40,
    fee: 60,
    min: 100,
    max: 50000,
    limit: 50,
    open: true,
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
  phone: z.string().regex(/^[6-9]\d{9}$/),
  address: z.string().trim().min(6).max(500),
  pin: z.string().regex(/^\d{6}$/),
});
export const checkout = address.extend({
  key: z.string().uuid(),
  coupon: z.string().max(18).optional(),
  method: z.enum(["Online", "COD"]).optional(),
  cart: z.record(z.string().regex(/^[a-z0-9-]{1,50}$/), amount.min(1)),
  total: amount.max(200000),
  id: z.string().uuid(),
  revision: z.number().int(),
});
export function delivery(s: Config, pin: string) {
  const area = s.zones.find((x) => x.pin === pin);
  return area && area.km <= s.radius ? area : null;
}
export function quote(m: Market, cart: Cart, pin = "", coupon = "") {
  const lines = Object.entries(cart).map(([id, kg]) => {
    const p = m.products.find((p) => p.id === id && p.visible);
    if (!p) throw Error("A flower is unavailable. Remove it from your bag.");
    if (!Number.isInteger(kg) || kg < p.min || kg > Math.min(p.max, p.stock))
      throw Error(p.name + ": check quantity and available stock.");
    return { id, name: p.name, price: p.price, kg };
  });
  const total = lines.reduce((sum, l) => sum + l.price * l.kg, 0),
    s = m.settings;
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
  if (!lines.length || total < s.min || total > s.max)
    throw Error(
      "Order value must be between " +
        money(s.min) +
        " and " +
        money(s.max) +
        ".",
    );
  if (lines.reduce((sum, l) => sum + l.kg, 0) > s.limit)
    throw Error("Maximum " + s.limit + " kg per order.");
  if (coupon && coupon !== s.coupon) throw Error("Coupon is invalid.");
  const discount = coupon ? Math.floor((total * (s.percent || 0)) / 100) : 0;
  const fee =
    s.free && total - discount >= s.free
      ? 0
      : s.fee + (delivery(s, pin)?.km || 0) * (s.rate || 0);
  return { total: total + fee - discount, fee, discount, lines };
}
export const stages = ["Paid", "Accepted", "Packed", "Dispatched", "Delivered"];
export type Order = z.infer<typeof address> &
  ReturnType<typeof quote> & {
    id: string;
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

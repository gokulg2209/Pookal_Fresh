import { sql } from "drizzle-orm";
import { sqliteTable, integer, real, text, index } from "drizzle-orm/sqlite-core";
export const catalog = sqliteTable("catalog", {
  id: integer().primaryKey(),
  revision: integer().notNull(),
  body: text().notNull(),
});
export const orders = sqliteTable(
  "orders",
  {
    id: text().primaryKey(),
    created: integer().notNull(),
    body: text().notNull(),
  },
  (t) => [
    index("by_date").on(t.created),
    index("expired_holds")
      .on(t.created)
      .where(sql`json_extract(body, '$.status')='Pending'`),
  ],
);
export const staff = sqliteTable("staff", {
  email: text().primaryKey(),
  role: text().notNull(),
});
export const events = sqliteTable("events", {
  id: integer().primaryKey(),
  at: integer().notNull(),
  actor: text().notNull(),
  detail: text().notNull(),
});
export const inventoryHistory = sqliteTable(
  "inventory_history",
  {
    id: text().primaryKey(),
    productId: text("product_id").notNull(),
    productName: text("product_name").notNull(),
    previousStock: integer("previous_stock").notNull(),
    newStock: integer("new_stock").notNull(),
    difference: integer().notNull(),
    movementType: text("movement_type").notNull(),
    reason: text().notNull(),
    actor: text().notNull(),
    orderId: text("order_id"),
    at: integer().notNull(),
    note: text(),
  },
  (t) => [
    index("inventory_history_by_at").on(t.at, t.id),
    index("inventory_history_by_product_at").on(t.productId, t.at, t.id),
  ],
);
export const productImages = sqliteTable(
  "product_images",
  {
    id: text().primaryKey(),
    status: text().notNull(),
    productId: text("product_id"),
    createdAt: integer("created_at").notNull(),
    eligibleAfter: integer("eligible_after").notNull(),
    cleanupLocked: integer("cleanup_locked").notNull().default(0),
  },
  (t) => [index("product_images_cleanup").on(t.status, t.eligibleAfter)],
);
export const productPriceHistory = sqliteTable(
  "product_price_history",
  {
    id: text().primaryKey(),
    productId: text("product_id").notNull(),
    productName: text("product_name").notNull(),
    previousPrice: integer("previous_price").notNull(),
    newPrice: integer("new_price").notNull(),
    difference: integer().notNull(),
    percentage: real().notNull(),
    previousStock: integer("previous_stock"),
    newStock: integer("new_stock"),
    actor: text().notNull(),
    role: text().notNull(),
    source: text().notNull(),
    at: integer().notNull(),
    reason: text(),
  },
  (t) => [
    index("product_price_history_by_product_at").on(t.productId, t.at, t.id),
    index("product_price_history_by_at").on(t.at, t.id),
  ],
);
export const priceSchedules = sqliteTable(
  "price_schedules",
  {
    id: text().primaryKey(),
    productId: text("product_id").notNull(),
    productName: text("product_name").notNull(),
    basePrice: integer("base_price").notNull(),
    newPrice: integer("new_price").notNull(),
    effectiveAt: integer("effective_at").notNull(),
    status: text().notNull(),
    createdBy: text("created_by").notNull(),
    createdRole: text("created_role").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
    activatedAt: integer("activated_at"),
    reason: text(),
    failure: text(),
  },
  (t) => [
    index("price_schedules_due").on(t.status,t.effectiveAt,t.createdAt,t.id),
    index("price_schedules_product").on(t.productId,t.effectiveAt,t.status),
  ],
);

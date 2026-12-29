import { sql } from "drizzle-orm";
import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";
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

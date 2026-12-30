CREATE TABLE product_price_history (
  id TEXT PRIMARY KEY NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  previous_price INTEGER NOT NULL,
  new_price INTEGER NOT NULL,
  difference INTEGER NOT NULL,
  percentage REAL NOT NULL,
  previous_stock INTEGER,
  new_stock INTEGER,
  actor TEXT NOT NULL,
  role TEXT NOT NULL,
  source TEXT NOT NULL,
  at INTEGER NOT NULL,
  reason TEXT
);
CREATE INDEX product_price_history_by_product_at
  ON product_price_history(product_id, at DESC, id DESC);
CREATE INDEX product_price_history_by_at
  ON product_price_history(at DESC, id DESC);

CREATE TABLE price_schedules (
  id TEXT PRIMARY KEY NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  base_price INTEGER NOT NULL CHECK (base_price > 0),
  new_price INTEGER NOT NULL CHECK (new_price > 0),
  effective_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','completed','cancelled','conflicted','failed')),
  created_by TEXT NOT NULL,
  created_role TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  activated_at INTEGER,
  reason TEXT,
  failure TEXT
);
CREATE INDEX price_schedules_due ON price_schedules(status, effective_at, created_at, id);
CREATE INDEX price_schedules_product ON price_schedules(product_id, effective_at, status);
CREATE UNIQUE INDEX price_schedules_one_pending_product_time
  ON price_schedules(product_id, effective_at) WHERE status='pending';

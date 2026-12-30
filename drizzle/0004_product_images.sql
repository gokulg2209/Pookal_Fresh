CREATE TABLE product_images (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('pending', 'attached', 'retired')),
  product_id TEXT,
  created_at INTEGER NOT NULL,
  eligible_after INTEGER NOT NULL
);

CREATE INDEX product_images_cleanup
  ON product_images(status, eligible_after);

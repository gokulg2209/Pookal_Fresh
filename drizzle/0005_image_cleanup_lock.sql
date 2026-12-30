ALTER TABLE product_images
  ADD COLUMN cleanup_locked INTEGER NOT NULL DEFAULT 0;

CREATE TRIGGER product_images_cleanup_revision
AFTER UPDATE OF cleanup_locked ON product_images
WHEN OLD.cleanup_locked=0 AND NEW.cleanup_locked=1
BEGIN
  UPDATE catalog SET revision=revision+1 WHERE id=1;
END;

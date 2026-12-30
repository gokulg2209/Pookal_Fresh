CREATE TABLE `inventory_history` (
  `id` text PRIMARY KEY NOT NULL,
  `product_id` text NOT NULL,
  `product_name` text NOT NULL,
  `previous_stock` integer NOT NULL,
  `new_stock` integer NOT NULL,
  `difference` integer NOT NULL,
  `movement_type` text NOT NULL,
  `reason` text NOT NULL,
  `actor` text NOT NULL,
  `order_id` text,
  `at` integer NOT NULL,
  `note` text
);
--> statement-breakpoint
CREATE INDEX `inventory_history_by_at` ON `inventory_history` (`at`, `id`);
--> statement-breakpoint
CREATE INDEX `inventory_history_by_product_at` ON `inventory_history` (`product_id`, `at`, `id`);

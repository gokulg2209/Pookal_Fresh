CREATE INDEX `by_date` ON `orders` (`created`);--> statement-breakpoint
CREATE INDEX `expired_holds` ON `orders` (`created`) WHERE json_extract(body, '$.status')='Pending';
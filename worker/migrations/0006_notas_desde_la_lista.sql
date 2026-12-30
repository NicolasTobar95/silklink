ALTER TABLE `group_items` ADD `listed_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `group_items` ADD `listed_by` text REFERENCES profiles(id);--> statement-breakpoint
-- R-CA-26 (T-66): lo que ya estaba en una lista cuenta como puesto al crearse y por quien lo agregó. Se suma
-- 1 ms a updated_at para que el trigger set_updated_at no lo pise con la hora de la migración (y la lista
-- conserve su orden).
UPDATE `group_items` SET `listed_at` = `created_at`, `listed_by` = `added_by`, `updated_at` = `updated_at` + 1;

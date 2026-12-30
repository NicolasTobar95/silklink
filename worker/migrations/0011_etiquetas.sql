CREATE TABLE `group_item_tags` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`group_item_id` text NOT NULL,
	`label` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`deleted_by` text,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`group_item_id`) REFERENCES `group_items`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`deleted_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "group_item_tags_label_len" CHECK(length("group_item_tags"."label") between 1 and 40)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `group_item_tags_unique_label` ON `group_item_tags` (`group_item_id`,lower("label")) WHERE "group_item_tags"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX `group_item_tags_by_group` ON `group_item_tags` (`group_id`) WHERE "group_item_tags"."deleted_at" is null;--> statement-breakpoint
-- T-93: triggers de group_item_tags (patrones §3.3)
CREATE TRIGGER `group_item_tags_forbid_delete` BEFORE DELETE ON `group_item_tags` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `group_item_tags_set_updated_at` AFTER UPDATE ON `group_item_tags` WHEN NEW.`updated_at` = OLD.`updated_at`
BEGIN UPDATE `group_item_tags` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE `id` = NEW.`id`; END;--> statement-breakpoint
-- check_group_consistency (DB-T07): la etiqueta es del mismo grupo que su item, y nunca cambia de item ni de grupo
CREATE TRIGGER `group_item_tags_group_check` BEFORE INSERT ON `group_item_tags`
WHEN (SELECT `group_id` FROM `group_items` WHERE `id` = NEW.`group_item_id`) IS NOT NEW.`group_id`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
CREATE TRIGGER `group_item_tags_group_immutable` BEFORE UPDATE OF `group_id`, `group_item_id`, `label` ON `group_item_tags`
WHEN NEW.`group_id` IS NOT OLD.`group_id` OR NEW.`group_item_id` IS NOT OLD.`group_item_id` OR NEW.`label` IS NOT OLD.`label`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;

CREATE TABLE `memories` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`title` text NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`happened_on` text NOT NULL,
	`happened_precision` text DEFAULT 'day' NOT NULL,
	`pos_x` real NOT NULL,
	`pos_y` real NOT NULL,
	`created_by` text,
	`updated_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`deleted_by` text,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`updated_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`deleted_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "memories_title_len" CHECK(length("memories"."title") between 1 and 80),
	CONSTRAINT "memories_body_len" CHECK(length("memories"."body") <= 5000),
	CONSTRAINT "memories_precision" CHECK("memories"."happened_precision" in ('day', 'month', 'year')),
	CONSTRAINT "memories_happened_on" CHECK("memories"."happened_on" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' and date("memories"."happened_on") = "memories"."happened_on"
        and ("memories"."happened_precision" = 'day' or substr("memories"."happened_on", 9, 2) = '01')
        and ("memories"."happened_precision" <> 'year' or substr("memories"."happened_on", 6, 2) = '01')),
	CONSTRAINT "memories_pos" CHECK(abs("memories"."pos_x") <= 1000000 and abs("memories"."pos_y") <= 1000000)
);
--> statement-breakpoint
CREATE INDEX `memories_by_group` ON `memories` (`group_id`) WHERE "memories"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `memory_edges` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`memory_a` text NOT NULL,
	`memory_b` text NOT NULL,
	`label` text,
	`created_by` text,
	`created_at` integer NOT NULL,
	`deleted_at` integer,
	`deleted_by` text,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`memory_a`) REFERENCES `memories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`memory_b`) REFERENCES `memories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`deleted_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "memory_edges_order" CHECK("memory_edges"."memory_a" < "memory_edges"."memory_b"),
	CONSTRAINT "memory_edges_label_len" CHECK(length("memory_edges"."label") between 1 and 40)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `memory_edges_pair` ON `memory_edges` (`memory_a`,`memory_b`);--> statement-breakpoint
CREATE INDEX `memory_edges_by_group` ON `memory_edges` (`group_id`) WHERE "memory_edges"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `memory_links` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`memory_id` text NOT NULL,
	`group_item_id` text,
	`place_text` text,
	`created_by` text,
	`created_at` integer NOT NULL,
	`deleted_at` integer,
	`deleted_by` text,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`memory_id`) REFERENCES `memories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`group_item_id`) REFERENCES `group_items`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`deleted_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "memory_links_place_len" CHECK(length("memory_links"."place_text") between 1 and 80),
	CONSTRAINT "memory_links_kind" CHECK(("memory_links"."group_item_id" is null) <> ("memory_links"."place_text" is null))
);
--> statement-breakpoint
CREATE INDEX `memory_links_by_group` ON `memory_links` (`group_id`) WHERE "memory_links"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `memory_photos` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`memory_id` text NOT NULL,
	`r2_key` text NOT NULL,
	`r2_thumb_key` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`bytes` integer NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`uploaded_by` text,
	`created_at` integer NOT NULL,
	`deleted_at` integer,
	`deleted_by` text,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`memory_id`) REFERENCES `memories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`uploaded_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`deleted_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "memory_photos_dims" CHECK("memory_photos"."width" > 0 and "memory_photos"."height" > 0 and "memory_photos"."bytes" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `memory_photos_r2_key_unique` ON `memory_photos` (`r2_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `memory_photos_r2_thumb_key_unique` ON `memory_photos` (`r2_thumb_key`);--> statement-breakpoint
CREATE INDEX `memory_photos_by_group` ON `memory_photos` (`group_id`) WHERE "memory_photos"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX `memory_photos_by_memory` ON `memory_photos` (`memory_id`) WHERE "memory_photos"."deleted_at" is null;--> statement-breakpoint
-- ===== Triggers (a mano; patrones §3.3) =====
CREATE TRIGGER `memories_forbid_delete` BEFORE DELETE ON `memories` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `memory_edges_forbid_delete` BEFORE DELETE ON `memory_edges` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `memory_links_forbid_delete` BEFORE DELETE ON `memory_links` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `memory_photos_forbid_delete` BEFORE DELETE ON `memory_photos` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
-- Solo memories tiene updated_at; las hijas no se editan más allá de etiqueta, posición o borrado
CREATE TRIGGER `memories_set_updated_at` AFTER UPDATE ON `memories` WHEN NEW.`updated_at` = OLD.`updated_at`
BEGIN UPDATE `memories` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE `id` = NEW.`id`; END;--> statement-breakpoint
-- Nada cambia de grupo ni de padre
CREATE TRIGGER `memories_group_immutable` BEFORE UPDATE OF `group_id` ON `memories`
WHEN NEW.`group_id` IS NOT OLD.`group_id`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
CREATE TRIGGER `memory_edges_group_immutable` BEFORE UPDATE OF `group_id`, `memory_a`, `memory_b` ON `memory_edges`
WHEN NEW.`group_id` IS NOT OLD.`group_id` OR NEW.`memory_a` IS NOT OLD.`memory_a` OR NEW.`memory_b` IS NOT OLD.`memory_b`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
CREATE TRIGGER `memory_links_group_immutable` BEFORE UPDATE OF `group_id`, `memory_id`, `group_item_id` ON `memory_links`
WHEN NEW.`group_id` IS NOT OLD.`group_id` OR NEW.`memory_id` IS NOT OLD.`memory_id` OR NEW.`group_item_id` IS NOT OLD.`group_item_id`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
CREATE TRIGGER `memory_photos_group_immutable` BEFORE UPDATE OF `group_id`, `memory_id`, `r2_key`, `r2_thumb_key` ON `memory_photos`
WHEN NEW.`group_id` IS NOT OLD.`group_id` OR NEW.`memory_id` IS NOT OLD.`memory_id`
  OR NEW.`r2_key` IS NOT OLD.`r2_key` OR NEW.`r2_thumb_key` IS NOT OLD.`r2_thumb_key`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
-- check_group_consistency (DB-T07): las hijas son del mismo grupo que su padre
CREATE TRIGGER `memory_edges_group_check` BEFORE INSERT ON `memory_edges`
WHEN (SELECT `group_id` FROM `memories` WHERE `id` = NEW.`memory_a`) IS NOT NEW.`group_id`
  OR (SELECT `group_id` FROM `memories` WHERE `id` = NEW.`memory_b`) IS NOT NEW.`group_id`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
CREATE TRIGGER `memory_links_group_check` BEFORE INSERT ON `memory_links`
WHEN (SELECT `group_id` FROM `memories` WHERE `id` = NEW.`memory_id`) IS NOT NEW.`group_id`
  OR (NEW.`group_item_id` IS NOT NULL AND (SELECT `group_id` FROM `group_items` WHERE `id` = NEW.`group_item_id`) IS NOT NEW.`group_id`)
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
CREATE TRIGGER `memory_photos_group_check` BEFORE INSERT ON `memory_photos`
WHEN (SELECT `group_id` FROM `memories` WHERE `id` = NEW.`memory_id`) IS NOT NEW.`group_id`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
-- Respaldo del tope de 10 fotos activas (R-MR-13); el registro lo aplica antes en su INSERT … SELECT
CREATE TRIGGER `memory_photos_max_insert` BEFORE INSERT ON `memory_photos`
WHEN NEW.`deleted_at` IS NULL
  AND (SELECT count(*) FROM `memory_photos` WHERE `memory_id` = NEW.`memory_id` AND `deleted_at` IS NULL) >= 10
BEGIN SELECT RAISE(ABORT, 'too_many_photos'); END;--> statement-breakpoint
CREATE TRIGGER `memory_photos_max_restore` BEFORE UPDATE OF `deleted_at` ON `memory_photos`
WHEN OLD.`deleted_at` IS NOT NULL AND NEW.`deleted_at` IS NULL
  AND (SELECT count(*) FROM `memory_photos` WHERE `memory_id` = NEW.`memory_id` AND `deleted_at` IS NULL) >= 10
BEGIN SELECT RAISE(ABORT, 'too_many_photos'); END;

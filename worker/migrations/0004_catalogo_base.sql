CREATE TABLE `catalog_items` (
	`id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`external_id` text NOT NULL,
	`media_type` text NOT NULL,
	`title` text NOT NULL,
	`original_title` text,
	`year` integer,
	`genres` text DEFAULT '[]' NOT NULL,
	`overview` text,
	`global_rating_5` real,
	`image_url` text,
	`image_options` text DEFAULT '[]' NOT NULL,
	`raw_snapshot` text,
	`created_by` text,
	`fetched_at` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "catalog_items_source" CHECK("catalog_items"."source" in ('tmdb', 'igdb', 'anilist', 'manual')),
	CONSTRAINT "catalog_items_media_type" CHECK("catalog_items"."media_type" in ('movie', 'series', 'anime', 'game')),
	CONSTRAINT "catalog_items_title_len" CHECK(length("catalog_items"."title") between 1 and 300),
	CONSTRAINT "catalog_items_year" CHECK("catalog_items"."year" between 1870 and 2100),
	CONSTRAINT "catalog_items_genres_json" CHECK(json_valid("catalog_items"."genres")),
	CONSTRAINT "catalog_items_rating" CHECK("catalog_items"."global_rating_5" between 0 and 5),
	CONSTRAINT "catalog_items_image_options_json" CHECK(json_valid("catalog_items"."image_options")),
	CONSTRAINT "catalog_items_raw_json" CHECK("catalog_items"."raw_snapshot" is null or json_valid("catalog_items"."raw_snapshot"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `catalog_items_source_external` ON `catalog_items` (`source`,`external_id`);--> statement-breakpoint
CREATE TABLE `group_items` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`catalog_item_id` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`custom_image_url` text,
	`added_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`updated_by` text,
	`deleted_at` integer,
	`deleted_by` text,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`catalog_item_id`) REFERENCES `catalog_items`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`added_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`updated_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`deleted_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "group_items_status" CHECK("group_items"."status" in ('pending', 'in_progress', 'done'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `group_items_group_item` ON `group_items` (`group_id`,`catalog_item_id`);--> statement-breakpoint
CREATE INDEX `group_items_by_group` ON `group_items` (`group_id`) WHERE "group_items"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX `group_items_by_item` ON `group_items` (`catalog_item_id`) WHERE "group_items"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `user_items` (
	`user_id` text NOT NULL,
	`catalog_item_id` text NOT NULL,
	`status` text,
	`notes` text,
	`custom_image_url` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	PRIMARY KEY(`user_id`, `catalog_item_id`),
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`catalog_item_id`) REFERENCES `catalog_items`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "user_items_status" CHECK("user_items"."status" in ('pending', 'in_progress', 'done')),
	CONSTRAINT "user_items_notes_len" CHECK(length("user_items"."notes") <= 2000)
);
--> statement-breakpoint
CREATE TABLE `user_ratings` (
	`user_id` text NOT NULL,
	`catalog_item_id` text NOT NULL,
	`rating` real NOT NULL,
	`rated_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	PRIMARY KEY(`user_id`, `catalog_item_id`),
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`catalog_item_id`) REFERENCES `catalog_items`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "user_ratings_rating" CHECK("user_ratings"."rating" between 0.5 and 5 and "user_ratings"."rating" * 2 = cast("user_ratings"."rating" * 2 as integer))
);
--> statement-breakpoint
CREATE INDEX `ratings_by_item` ON `user_ratings` (`catalog_item_id`) WHERE "user_ratings"."deleted_at" is null;--> statement-breakpoint
-- ===== Triggers (a mano; patrones §3.3) =====
CREATE TRIGGER `catalog_items_forbid_delete` BEFORE DELETE ON `catalog_items` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `user_ratings_forbid_delete` BEFORE DELETE ON `user_ratings` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `user_items_forbid_delete` BEFORE DELETE ON `user_items` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `group_items_forbid_delete` BEFORE DELETE ON `group_items` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
-- catalog_items no tiene updated_at (usa fetched_at, que fija la importación)
CREATE TRIGGER `user_ratings_set_updated_at` AFTER UPDATE ON `user_ratings` WHEN NEW.`updated_at` = OLD.`updated_at`
BEGIN UPDATE `user_ratings` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE `user_id` = NEW.`user_id` AND `catalog_item_id` = NEW.`catalog_item_id`; END;--> statement-breakpoint
CREATE TRIGGER `user_items_set_updated_at` AFTER UPDATE ON `user_items` WHEN NEW.`updated_at` = OLD.`updated_at`
BEGIN UPDATE `user_items` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE `user_id` = NEW.`user_id` AND `catalog_item_id` = NEW.`catalog_item_id`; END;--> statement-breakpoint
CREATE TRIGGER `group_items_set_updated_at` AFTER UPDATE ON `group_items` WHEN NEW.`updated_at` = OLD.`updated_at`
BEGIN UPDATE `group_items` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE `id` = NEW.`id`; END;--> statement-breakpoint
-- Un item de la lista nunca cambia de grupo ni de item del catálogo
CREATE TRIGGER `group_items_group_immutable` BEFORE UPDATE OF `group_id`, `catalog_item_id` ON `group_items`
WHEN NEW.`group_id` IS NOT OLD.`group_id` OR NEW.`catalog_item_id` IS NOT OLD.`catalog_item_id`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
-- Las notas y la biblioteca nunca cambian de dueño ni de item
CREATE TRIGGER `user_ratings_owner_immutable` BEFORE UPDATE OF `user_id`, `catalog_item_id` ON `user_ratings`
WHEN NEW.`user_id` IS NOT OLD.`user_id` OR NEW.`catalog_item_id` IS NOT OLD.`catalog_item_id`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
CREATE TRIGGER `user_items_owner_immutable` BEFORE UPDATE OF `user_id`, `catalog_item_id` ON `user_items`
WHEN NEW.`user_id` IS NOT OLD.`user_id` OR NEW.`catalog_item_id` IS NOT OLD.`catalog_item_id`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;
CREATE TABLE `user_season_ratings` (
	`user_id` text NOT NULL,
	`catalog_item_id` text NOT NULL,
	`season` integer NOT NULL,
	`rating` real NOT NULL,
	`rated_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	PRIMARY KEY(`user_id`, `catalog_item_id`, `season`),
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`catalog_item_id`) REFERENCES `catalog_items`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "user_season_ratings_season" CHECK("user_season_ratings"."season" between 1 and 200),
	CONSTRAINT "user_season_ratings_rating" CHECK("user_season_ratings"."rating" between 0.5 and 5 and "user_season_ratings"."rating" * 2 = cast("user_season_ratings"."rating" * 2 as integer))
);
--> statement-breakpoint
-- T-92: nota fuera de escala. ADD COLUMN en vez de reconstruir la tabla: conserva sus triggers.
ALTER TABLE `user_ratings` ADD `rating_custom` real CONSTRAINT "user_ratings_rating_custom" CHECK("rating_custom" is null or ("rating_custom" between -1000 and 1000 and abs("rating_custom" * 10 - round("rating_custom" * 10)) < 0.000001));--> statement-breakpoint
-- T-94: triggers de user_season_ratings (patrones §3.3)
CREATE TRIGGER `user_season_ratings_forbid_delete` BEFORE DELETE ON `user_season_ratings` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `user_season_ratings_set_updated_at` AFTER UPDATE ON `user_season_ratings` WHEN NEW.`updated_at` = OLD.`updated_at`
BEGIN UPDATE `user_season_ratings` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE `user_id` = NEW.`user_id` AND `catalog_item_id` = NEW.`catalog_item_id` AND `season` = NEW.`season`; END;--> statement-breakpoint
CREATE TRIGGER `user_season_ratings_owner_immutable` BEFORE UPDATE OF `user_id`, `catalog_item_id`, `season` ON `user_season_ratings`
WHEN NEW.`user_id` IS NOT OLD.`user_id` OR NEW.`catalog_item_id` IS NOT OLD.`catalog_item_id` OR NEW.`season` IS NOT OLD.`season`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;

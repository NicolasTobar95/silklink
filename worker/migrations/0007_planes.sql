CREATE TABLE `plan_reminders` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`user_id` text NOT NULL,
	`offset_minutes` integer NOT NULL,
	`remind_at` integer NOT NULL,
	`claimed_at` integer,
	`sent_at` integer,
	`skipped_at` integer,
	FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plan_reminders_unique` ON `plan_reminders` (`plan_id`,`user_id`,`offset_minutes`);--> statement-breakpoint
CREATE INDEX `due_reminders` ON `plan_reminders` (`remind_at`) WHERE "plan_reminders"."sent_at" is null and "plan_reminders"."skipped_at" is null;--> statement-breakpoint
CREATE TABLE `plans` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`title` text NOT NULL,
	`starts_at` integer NOT NULL,
	`group_item_id` text,
	`notes` text,
	`reminder_offsets` text DEFAULT '[1440,60]' NOT NULL,
	`status` text DEFAULT 'scheduled' NOT NULL,
	`memory_id` text,
	`created_by` text,
	`updated_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`deleted_by` text,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`group_item_id`) REFERENCES `group_items`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`memory_id`) REFERENCES `memories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`updated_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`deleted_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "plans_title_len" CHECK(length("plans"."title") between 1 and 80),
	CONSTRAINT "plans_notes_len" CHECK(length("plans"."notes") <= 2000),
	CONSTRAINT "plans_offsets_json" CHECK(json_valid("plans"."reminder_offsets") and json_type("plans"."reminder_offsets") = 'array'),
	CONSTRAINT "plans_status" CHECK("plans"."status" in ('scheduled', 'done', 'cancelled'))
);
--> statement-breakpoint
CREATE INDEX `plans_by_group` ON `plans` (`group_id`,`starts_at`) WHERE "plans"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `plans_memory_unique` ON `plans` (`memory_id`);--> statement-breakpoint
-- ===== Triggers (a mano; patrones §3.3) =====
CREATE TRIGGER `plans_forbid_delete` BEFORE DELETE ON `plans` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `plan_reminders_forbid_delete` BEFORE DELETE ON `plan_reminders` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `plans_set_updated_at` AFTER UPDATE ON `plans` WHEN NEW.`updated_at` = OLD.`updated_at`
BEGIN UPDATE `plans` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE `id` = NEW.`id`; END;--> statement-breakpoint
CREATE TRIGGER `plans_group_immutable` BEFORE UPDATE OF `group_id` ON `plans`
WHEN NEW.`group_id` IS NOT OLD.`group_id`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
CREATE TRIGGER `plan_reminders_owner_immutable` BEFORE UPDATE OF `plan_id`, `user_id`, `offset_minutes` ON `plan_reminders`
WHEN NEW.`plan_id` IS NOT OLD.`plan_id` OR NEW.`user_id` IS NOT OLD.`user_id` OR NEW.`offset_minutes` IS NOT OLD.`offset_minutes`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
-- check_group_consistency (DB-T07): el item y el recuerdo del plan son de su mismo grupo
CREATE TRIGGER `plans_group_check_insert` BEFORE INSERT ON `plans`
WHEN (NEW.`group_item_id` IS NOT NULL AND (SELECT `group_id` FROM `group_items` WHERE `id` = NEW.`group_item_id`) IS NOT NEW.`group_id`)
  OR (NEW.`memory_id` IS NOT NULL AND (SELECT `group_id` FROM `memories` WHERE `id` = NEW.`memory_id`) IS NOT NEW.`group_id`)
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
CREATE TRIGGER `plans_group_check_update` BEFORE UPDATE OF `group_item_id`, `memory_id` ON `plans`
WHEN (NEW.`group_item_id` IS NOT NULL AND (SELECT `group_id` FROM `group_items` WHERE `id` = NEW.`group_item_id`) IS NOT NEW.`group_id`)
  OR (NEW.`memory_id` IS NOT NULL AND (SELECT `group_id` FROM `memories` WHERE `id` = NEW.`memory_id`) IS NOT NEW.`group_id`)
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
-- Anticipaciones (R-PN-03): al menos una, sin repetidas, cada una de {15, 60, 180, 1440, 2880, 10080}.
-- Va como trigger porque SQLite no permite subconsultas (json_each) en un CHECK.
CREATE TRIGGER `plans_offsets_insert` BEFORE INSERT ON `plans`
WHEN json_array_length(NEW.`reminder_offsets`) = 0
  OR EXISTS (SELECT 1 FROM json_each(NEW.`reminder_offsets`) WHERE `value` NOT IN (15, 60, 180, 1440, 2880, 10080) OR `type` <> 'integer')
  OR (SELECT count(DISTINCT `value`) FROM json_each(NEW.`reminder_offsets`)) <> json_array_length(NEW.`reminder_offsets`)
BEGIN SELECT RAISE(ABORT, 'invalid_input'); END;--> statement-breakpoint
CREATE TRIGGER `plans_offsets_update` BEFORE UPDATE OF `reminder_offsets` ON `plans`
WHEN json_array_length(NEW.`reminder_offsets`) = 0
  OR EXISTS (SELECT 1 FROM json_each(NEW.`reminder_offsets`) WHERE `value` NOT IN (15, 60, 180, 1440, 2880, 10080) OR `type` <> 'integer')
  OR (SELECT count(DISTINCT `value`) FROM json_each(NEW.`reminder_offsets`)) <> json_array_length(NEW.`reminder_offsets`)
BEGIN SELECT RAISE(ABORT, 'invalid_input'); END;

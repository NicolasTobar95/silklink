CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `account_by_user` ON `account` (`user_id`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`avatar_key` text,
	`timezone` text DEFAULT 'UTC' NOT NULL,
	`notify_plan_reminders` integer DEFAULT true NOT NULL,
	`notify_plan_created` integer DEFAULT true NOT NULL,
	`notify_memory_activity` integer DEFAULT false NOT NULL,
	`deactivated_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "profiles_display_name_len" CHECK(length("profiles"."display_name") between 1 and 40),
	CONSTRAINT "profiles_flags" CHECK("profiles"."notify_plan_reminders" in (0, 1) and "profiles"."notify_plan_created" in (0, 1) and "profiles"."notify_memory_activity" in (0, 1))
);
--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_by_user` ON `session` (`user_id`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`timezone` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE INDEX `verification_by_identifier` ON `verification` (`identifier`);--> statement-breakpoint
-- ===== Triggers (a mano: Drizzle no los genera; patrones §3.3) =====
-- Nunca DELETE sobre datos de usuario (spec 00 §7). session y verification quedan fuera: Better Auth las limpia.
CREATE TRIGGER `user_forbid_delete` BEFORE DELETE ON `user` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `account_forbid_delete` BEFORE DELETE ON `account` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `profiles_forbid_delete` BEFORE DELETE ON `profiles` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `profiles_set_updated_at` AFTER UPDATE ON `profiles` WHEN NEW.`updated_at` = OLD.`updated_at`
BEGIN UPDATE `profiles` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE `id` = NEW.`id`; END;

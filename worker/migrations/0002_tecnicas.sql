CREATE TABLE `activity_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`group_id` text NOT NULL,
	`actor_id` text,
	`action` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`summary` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "activity_log_summary_json" CHECK(json_valid("activity_log"."summary"))
);
--> statement-breakpoint
CREATE INDEX `activity_by_group` ON `activity_log` (`group_id`,"id" desc);--> statement-breakpoint
CREATE TABLE `api_rate_limits` (
	`user_id` text NOT NULL,
	`bucket` integer NOT NULL,
	`hits` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`user_id`, `bucket`),
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `cron_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`ok` integer,
	`stats` text DEFAULT '{}' NOT NULL,
	`error` text,
	CONSTRAINT "cron_runs_stats_json" CHECK(json_valid("cron_runs"."stats"))
);
--> statement-breakpoint
CREATE TABLE `service_tokens` (
	`name` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
-- ===== Triggers (a mano; patrones §3.3) =====
-- activity_log no se purga nunca (spec 00 §3.6). api_rate_limits, service_tokens y cron_runs sí pueden borrarse.
CREATE TRIGGER `activity_log_forbid_delete` BEFORE DELETE ON `activity_log` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;

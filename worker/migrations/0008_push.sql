CREATE TABLE `notification_outbox` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`url` text NOT NULL,
	`tag` text,
	`created_at` integer NOT NULL,
	`claimed_at` integer,
	`sent_at` integer,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "notification_outbox_kind" CHECK("notification_outbox"."kind" in ('plan_reminder', 'plan_created', 'memory_activity'))
);
--> statement-breakpoint
CREATE INDEX `pending_outbox` ON `notification_outbox` (`created_at`) WHERE "notification_outbox"."sent_at" is null;--> statement-breakpoint
CREATE TABLE `push_subscriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`endpoint` text NOT NULL,
	`p256dh` text NOT NULL,
	`auth` text NOT NULL,
	`user_agent` text,
	`created_at` integer NOT NULL,
	`last_used_at` integer,
	`disabled_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `push_subscriptions_endpoint_unique` ON `push_subscriptions` (`endpoint`);--> statement-breakpoint
CREATE INDEX `push_by_user` ON `push_subscriptions` (`user_id`) WHERE "push_subscriptions"."disabled_at" is null;--> statement-breakpoint
-- ===== Triggers (a mano; patrones §3.3) =====
CREATE TRIGGER `push_subscriptions_forbid_delete` BEFORE DELETE ON `push_subscriptions` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `notification_outbox_forbid_delete` BEFORE DELETE ON `notification_outbox` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;

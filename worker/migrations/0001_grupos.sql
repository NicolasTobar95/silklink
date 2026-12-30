CREATE TABLE `group_invites` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text NOT NULL,
	`code` text NOT NULL,
	`created_by` text NOT NULL,
	`expires_at` integer NOT NULL,
	`max_uses` integer NOT NULL,
	`uses` integer DEFAULT 0 NOT NULL,
	`revoked_at` integer,
	`last_redeem_op` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "group_invites_max_uses" CHECK("group_invites"."max_uses" between 1 and 20),
	CONSTRAINT "group_invites_uses" CHECK("group_invites"."uses" <= "group_invites"."max_uses"),
	CONSTRAINT "group_invites_code" CHECK("group_invites"."code" glob '[A-HJ-NP-Z2-9][A-HJ-NP-Z2-9][A-HJ-NP-Z2-9][A-HJ-NP-Z2-9][A-HJ-NP-Z2-9][A-HJ-NP-Z2-9][A-HJ-NP-Z2-9][A-HJ-NP-Z2-9]')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `group_invites_code_unique` ON `group_invites` (`code`);--> statement-breakpoint
CREATE INDEX `invites_by_group` ON `group_invites` (`group_id`);--> statement-breakpoint
CREATE TABLE `group_members` (
	`group_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text DEFAULT 'member' NOT NULL,
	`joined_at` integer NOT NULL,
	`left_at` integer,
	PRIMARY KEY(`group_id`, `user_id`),
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "group_members_role" CHECK("group_members"."role" in ('owner', 'member'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_active_owner` ON `group_members` (`group_id`) WHERE "group_members"."role" = 'owner' and "group_members"."left_at" is null;--> statement-breakpoint
CREATE INDEX `members_by_user` ON `group_members` (`user_id`) WHERE "group_members"."left_at" is null;--> statement-breakpoint
CREATE TABLE `groups` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`created_by` text NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "groups_name_len" CHECK(length("groups"."name") between 1 and 50),
	CONSTRAINT "groups_kind" CHECK("groups"."kind" in ('pareja', 'grupo'))
);
--> statement-breakpoint
ALTER TABLE `profiles` ADD `last_group_id` text REFERENCES groups(id);--> statement-breakpoint
-- ===== Triggers (a mano; patrones §3.3) =====
CREATE TRIGGER `groups_forbid_delete` BEFORE DELETE ON `groups` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `group_members_forbid_delete` BEFORE DELETE ON `group_members` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `group_invites_forbid_delete` BEFORE DELETE ON `group_invites` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `groups_set_updated_at` AFTER UPDATE ON `groups` WHEN NEW.`updated_at` = OLD.`updated_at`
BEGIN UPDATE `groups` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE `id` = NEW.`id`; END;--> statement-breakpoint
-- Una membresía o invitación nunca cambia de grupo
CREATE TRIGGER `group_members_group_immutable` BEFORE UPDATE OF `group_id`, `user_id` ON `group_members`
WHEN NEW.`group_id` IS NOT OLD.`group_id` OR NEW.`user_id` IS NOT OLD.`user_id`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;--> statement-breakpoint
CREATE TRIGGER `group_invites_group_immutable` BEFORE UPDATE OF `group_id` ON `group_invites`
WHEN NEW.`group_id` IS NOT OLD.`group_id`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;

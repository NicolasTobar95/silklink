-- La regla del código de 0001 usa un GLOB de 8 clases seguidas, y D1 rechaza patrones de más de 50 bytes
-- ("LIKE or GLOB pattern too complex"): ninguna invitación se podía insertar. SQLite no cambia un CHECK
-- en su lugar, así que se reconstruye la tabla (generada con drizzle-kit y revisada a mano):
-- sin PRAGMA foreign_keys (D1 no lo permite dentro de una migración; nadie referencia esta tabla)
-- y con los triggers de 0001, que DROP TABLE se lleva consigo.
CREATE TABLE `__new_group_invites` (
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
	CONSTRAINT "group_invites_max_uses" CHECK("max_uses" between 1 and 20),
	CONSTRAINT "group_invites_uses" CHECK("uses" <= "max_uses"),
	CONSTRAINT "group_invites_code" CHECK(length("code") = 8 and "code" not glob '*[^A-HJ-NP-Z2-9]*')
);
--> statement-breakpoint
INSERT INTO `__new_group_invites`("id", "group_id", "code", "created_by", "expires_at", "max_uses", "uses", "revoked_at", "last_redeem_op", "created_at") SELECT "id", "group_id", "code", "created_by", "expires_at", "max_uses", "uses", "revoked_at", "last_redeem_op", "created_at" FROM `group_invites`;--> statement-breakpoint
-- DROP TABLE no dispara triggers de DELETE: forbid_delete no lo bloquea
DROP TABLE `group_invites`;--> statement-breakpoint
ALTER TABLE `__new_group_invites` RENAME TO `group_invites`;--> statement-breakpoint
CREATE UNIQUE INDEX `group_invites_code_unique` ON `group_invites` (`code`);--> statement-breakpoint
CREATE INDEX `invites_by_group` ON `group_invites` (`group_id`);--> statement-breakpoint
-- ===== Triggers (copiados de 0001) =====
CREATE TRIGGER `group_invites_forbid_delete` BEFORE DELETE ON `group_invites` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;--> statement-breakpoint
CREATE TRIGGER `group_invites_group_immutable` BEFORE UPDATE OF `group_id` ON `group_invites`
WHEN NEW.`group_id` IS NOT OLD.`group_id`
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;

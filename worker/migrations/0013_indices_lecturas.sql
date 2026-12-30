-- T-100: índices para no pasar el cupo diario de lecturas de D1 (plan gratis).
-- cron_runs: el tick busca cada 5 min si ya purgó hoy; sin índice recorría la tabla entera.
-- group_item_tags: la lista del grupo busca las etiquetas de cada item; sin índice recorría todas las del grupo.
CREATE INDEX `cron_runs_by_started` ON `cron_runs` (`started_at`);--> statement-breakpoint
CREATE INDEX `group_item_tags_by_item` ON `group_item_tags` (`group_item_id`,`created_at`) WHERE "group_item_tags"."deleted_at" is null;

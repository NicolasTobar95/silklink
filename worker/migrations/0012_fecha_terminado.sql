-- T-97: cuándo se marcó como terminado (visto/jugado). ADD COLUMN conserva los triggers de group_items.
ALTER TABLE `group_items` ADD `done_at` integer;

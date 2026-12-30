-- P-07: service_tokens (token de Twitch/IGDB en caché) tampoco acepta DELETE (spec 00 §5 y §7).
-- El token se renueva con INSERT ... ON CONFLICT DO UPDATE, nunca borrando la fila.
CREATE TRIGGER `service_tokens_forbid_delete` BEFORE DELETE ON `service_tokens` BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;

# Instrucciones para GitHub Copilot

Las instrucciones completas del proyecto están en **`AGENTS.md`** en la raíz. Léelo antes de proponer cambios. Resumen de lo que nunca debe romperse:

- Fuentes de verdad, en orden: `specs/` → `docs/diseno/` → `docs/implementacion/` → `docs/plan-cloudflare.md` y `docs/plan.md`.
- Trabajar una fase a la vez siguiendo `docs/implementacion/fase-N-*.md`.
- Stack: SPA React 19 + Vite + React Router; Worker de Cloudflare con Hono, Better Auth, D1 (Drizzle), R2, Durable Object `GroupRoom` y Cron Trigger. Plan gratis: 10 ms de CPU y 3 MB por Worker.
- Nunca `DELETE` sobre datos de usuario: borrado suave con `deleted_at` (el trigger `forbid_delete` lo bloquea).
- D1 no tiene RLS: solo `worker/src/data/` usa `env.DB`, y cada función empieza con su guarda (`requireMember`, `requireOwner`, `requireActiveUser`). Toda tabla nueva con guardas, fila en la matriz de permisos y pruebas de acceso.
- `user_items` y `user_ratings` son privados; las notas de otros solo vía el servicio `groupItemsWithRatings`.
- Operaciones de varias tablas: un servicio con un solo `db.batch` y SQL condicional, nunca leer-decidir-escribir.
- Secretos solo en el Worker (`wrangler secret`, `.dev.vars`); en la SPA solo variables `VITE_*` públicas.
- TypeScript estricto, Zod en todo input, instantes en milisegundos UTC en la base y en la zona del usuario en pantalla.
- UI: solo tokens de `docs/diseno/tokens.css`, textos exactos de `docs/diseno/pantallas.md`, accesibilidad AA.
- Antes de terminar: `pnpm verify` en verde.

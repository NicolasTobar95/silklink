# Plan de implementación sobre Cloudflare

> **Versión 1** (27-oct-2026). Reemplaza la parte técnica de `docs/plan.md` §3, §7 y §8 y de `specs/05-plataforma.md`. El producto (qué hace SilkLink, reglas `R-…`, criterios `AC-…`, diseño) **no cambia**. Decisiones D-13 a D-17 en `docs/decisiones.md`.

## 1. Decisiones del dueño

| # | Decisión |
|---|---|
| D-13 | Todo en Cloudflare: se eliminan Supabase y Vercel. |
| D-14 | Auth con **Better Auth** sobre D1 (email + contraseña, verificación, recuperación). |
| D-15 | Correo con **Cloudflare Email Sending** (con Resend como respaldo si no está disponible en el plan gratis). **En pausa por D-19** (no hay dominio). |
| D-16 | **Plan gratis** de Workers (sin Workers Paid). |
| D-18 | **Todo gratis, sin excepción**: pagar no es una opción. App para dos personas, con muy pocas solicitudes. |
| D-17 | Frontend como **SPA** (React 19 + Vite + React Router) servida como assets estáticos; API en un Worker con **Hono**. Se deja Next.js. |

## 2. Arquitectura

```
Navegador (SPA + service worker)
   │  assets estáticos (gratis, sin CPU)       ┌─────────────────────────────┐
   ├──────────────────────────────────────────▶│ Worker "silklink"           │
   │  /api/*  (Hono)                           │  · Static Assets (SPA)      │
   ├──────────────────────────────────────────▶│  · API Hono + Better Auth   │
   │  /ws/g/:groupId  (WebSocket)              │  · scheduled() cada 5 min   │
   └──────────────────────────────────────────▶│  · DO GroupRoom (por grupo) │
                                               └──┬──────────┬───────────┬───┘
   Fotos: GET/PUT directo con URL firmada        │          │           │
   ◀──────────────────────────────────────────▶ R2     D1 (SQLite)   Email Sending
                                                  TMDB / IGDB (fetch + Cache API)
```

Un solo Worker con todo (assets, API, cron y la clase del Durable Object). Menos piezas, un solo `wrangler.jsonc`, un solo deploy.

| Pieza original | Reemplazo en Cloudflare |
|---|---|
| Next.js 16 en Vercel | Vite + React Router (modo SPA) en **Workers Static Assets** con `not_found_handling: "single-page-application"` y `run_worker_first: ["/api/*", "/ws/*"]` |
| Route handlers `app/api/*` | Rutas **Hono** en `worker/src/routes/` |
| `proxy.ts` (sesión y redirecciones) | Middleware Hono para `/api/*` + *loaders* de React Router que piden `/api/me` y redirigen |
| Postgres + RLS | **D1** + capa de acceso a datos con guardas obligatorias (ver §3) |
| RPC `security definer` | Servicios TypeScript que ejecutan `db.batch([...])` (atómico) con SQL condicional |
| Triggers Postgres | Triggers SQLite (auditoría, consistencia de `group_id`, bloqueo de `DELETE`) + lógica en servicios |
| pgTAP | **Vitest + `@cloudflare/vitest-plugin`** con D1 real en Miniflare |
| `supabase gen types` | **Drizzle ORM** (esquema en TS = tipos) + `drizzle-kit` para generar migraciones SQL |
| Supabase Auth + SMTP | **Better Auth** (tablas en D1) + binding de **Email Sending** |
| Supabase Realtime (Postgres Changes, Broadcast, Presence) | **Durable Object `GroupRoom`** por grupo con WebSocket Hibernation |
| Worker reloj → `/api/cron/tick` en Vercel | `scheduled()` en el mismo Worker; el envío de cada push corre en su propia invocación (ver §6) |
| `@aws-sdk/client-s3` + presigner | **`aws4fetch`** (firmas SigV4 con Web Crypto, ~10 KB) |
| `web-push` (Node) | Librería de Web Push sobre Web Crypto (`@block65/webcrypto-web-push` o PushForge; se elige en la prueba de la Fase 0) |
| `@serwist/turbopack` | **`@serwist/vite`** |
| `next/font/google` | **Fontsource** (`@fontsource/fredoka`, `@fontsource/nunito`, `@fontsource/dm-serif-display`), autoalojadas para la PWA |
| Keepalive anti-pausa | Ya no hace falta (D1 no se pausa). Se elimina del tick. |

## 3. Datos y permisos en D1

### 3.1 Traducción del modelo (spec 00)

| Postgres | D1 / SQLite |
|---|---|
| `uuid default gen_random_uuid()` | `text primary key`, generado con `crypto.randomUUID()` en el servicio |
| `timestamptz` | `integer` con milisegundos UTC (`Date.now()`); helpers de `lib/fechas.ts` convierten |
| `date` (`happened_on`) | `text` `YYYY-MM-DD` con `CHECK` |
| `enum` | `text` + `CHECK (col IN (...))`; los valores se comparten con Zod desde un solo archivo |
| `text[]`, `jsonb` | `text` con JSON + `CHECK (json_valid(col))` |
| `interval[]` (`reminder_offsets`) | JSON de minutos: `[1440, 60]` |
| `numeric(2,1)` (nota) | `real` + `CHECK (rating BETWEEN 0.5 AND 5 AND rating * 2 = CAST(rating * 2 AS INTEGER))` |
| Índices parciales (`one_active_owner`, `due_reminders`) | Iguales: SQLite soporta `CREATE UNIQUE INDEX ... WHERE` |
| `bigserial` | `integer primary key autoincrement` |
| `auth.users` | Tablas `user`, `session`, `account`, `verification` de Better Auth; `profiles.id` las referencia |

Las claves foráneas se declaran y D1 las aplica (`PRAGMA foreign_keys` está activo por defecto).

### 3.2 Cómo se reemplaza RLS (lo más delicado)

D1 no tiene roles ni RLS: **toda la seguridad vive en el Worker**. Para que sea tan difícil de saltarse como RLS:

1. **Nadie toca `env.DB` fuera de `worker/src/data/`.** Una regla de ESLint (`no-restricted-imports` / `no-restricted-properties`) lo prohíbe en rutas y servicios.
2. Cada función de `data/` recibe un `Actor` (`{userId}`) ya autenticado y empieza con su guarda: `requireActiveUser`, `requireMember(groupId)`, `requireOwner(groupId)`. Son el equivalente de `is_active_user()`, `is_group_member()`, `is_group_owner()` y `shares_group_with()`.
3. Toda consulta de datos de grupo filtra por `group_id = ?` **y** `deleted_at IS NULL` (salvo papelera). Helpers de Drizzle (`activeIn(groupId)`) para no olvidarlo.
4. `user_items` y `user_ratings` solo se leen con `where user_id = actor.userId`. Las notas de otros salen **solo** de `groupItemsWithRatings(actor, groupId)`, que hace el join contra `group_items` no borrados del grupo (R-CA-18, R-CA-23, R-CA-24).
5. Columnas que el cliente no puede escribir (`created_by`, `updated_by`, `deleted_by`, `deactivated_at`…) nunca vienen del body: Zod con `.strict()` y el servicio las fija desde el `Actor`.

### 3.3 Atomicidad sin transacciones interactivas

D1 no tiene `BEGIN … COMMIT` interactivo, pero `db.batch()` es atómico (todo o nada). Patrón para las RPC:

- Validaciones que dependen de otras filas → **SQL condicional** dentro del batch. Ej. `accept_invite`:
  `UPDATE group_invites SET uses = uses + 1 WHERE code = ? AND revoked_at IS NULL AND expires_at > ? AND uses < max_uses AND (cupo del grupo) RETURNING group_id` y en el mismo batch `INSERT … SELECT … WHERE changes() = 1`. Si la condición falla, no se inserta y el servicio traduce el motivo (`invite_invalid:expired`, `group_full`…).
- Invariantes estructurales → restricciones y **triggers SQLite** con `RAISE(ABORT, 'codigo_error')`:
  - `check_group_consistency` (el `group_id` del hijo coincide con el del padre; ambos extremos de una conexión del mismo grupo).
  - `memory_a < memory_b` y `UNIQUE (memory_a, memory_b)` igual que en el spec.
  - **`BEFORE DELETE … RAISE(ABORT, 'delete_forbidden')`** en todas las tablas de usuario: garantiza "nunca `DELETE`" incluso ante un error de código (reemplaza DB-T04).
  - `updated_at` por trigger; `activity_log` desde el servicio (necesita el actor y el resumen).
- Concurrencia: SQLite en D1 tiene un único escritor, así que cada sentencia es serializable. `claim_due_reminders` y `claim_outbox` quedan como `UPDATE … WHERE id IN (SELECT … LIMIT ?) AND claimed_at IS NULL RETURNING *`: dos ticks simultáneos nunca reclaman la misma fila (reemplaza `FOR UPDATE SKIP LOCKED`, R-PL-10).

### 3.4 Pruebas de acceso (reemplazan pgTAP)

`worker/test/acceso/*.test.ts` con `@cloudflare/vitest-plugin`: cada prueba levanta D1 con las migraciones y el seed, inicia sesión como Ana, Beto o un tercero y llama a la **API real** (`SELF.fetch`). Se portan DB-T01 a DB-T08 y todas las "Pruebas obligatorias" de cada spec. Como no hay RLS de respaldo, se agrega una prueba que recorre **todas** las rutas de grupo con un no integrante y exige `403`.

## 4. Auth (Better Auth)

- Tablas de Better Auth en D1 (adaptador Drizzle). `profiles` se crea en el hook `databaseHooks.user.create.after` con `display_name` y `timezone` (reemplaza `handle_new_user`).
- **Hash de contraseña con PBKDF2 de Web Crypto** (`password.hash` / `password.verify` personalizados). El scrypt en JS que trae por defecto supera los 10 ms de CPU del plan gratis. Iteraciones: el máximo que Workers acepta y quepa en el presupuesto (se mide en la Fase 0).
- ~~Verificación de correo y recuperación por correo~~ → reemplazado por D-19: registro con lista cerrada (`ALLOWED_EMAILS`) y enlaces de restablecer generados por el administrador. Sin correos.
- Invitaciones sin cuenta: el código viaja en `next=/invitar/{code}` durante el registro, en la misma pestaña.
- **Cuenta desactivada**: hook `session.create.before` que rechaza si `profiles.deactivated_at` no es nulo, y al desactivar se revocan todas las sesiones del usuario. `requireActiveUser` lo vuelve a comprobar en cada request.
- Sesión por cookie `httpOnly`, `SameSite=Lax`, mismo dominio que la SPA (no hay CORS en la API).

## 5. Tiempo real (Durable Object `GroupRoom`)

- Un DO por grupo (`idFromName(groupId)`), con **WebSocket Hibernation** para no cobrar duración mientras no hay mensajes.
- Conexión: `GET /ws/g/:groupId` → el Worker valida sesión y pertenencia **antes** de pasar el upgrade al DO, y adjunta `{userId, displayName, color}` al socket.
- **Cambios guardados** (reemplaza Postgres Changes, R-MR-21, R-PL-18): después de cada escritura exitosa en D1, el servicio llama `room.notify({table, id, op})` vía RPC del DO (con `ctx.waitUntil`). El DO reenvía a los sockets; el cliente invalida o actualiza la caché de TanStack Query (R-PL-19).
- **Efímero** (Broadcast): `node:drag` (máx. 20/s por cliente, el DO descarta el exceso) y `node:drop`.
- **Presence** (R-MR-23): el DO mantiene la lista de sockets abiertos y emite `presence` al entrar o salir.
- **`rating_changed`** (T-07): al evaluar, el servicio busca los grupos activos del usuario cuya lista contiene el item y notifica a esos DO **sin la nota**. La tabla `group_events` deja de ser necesaria.
- Salir del grupo, ser quitado o desactivar la cuenta → el servicio pide al DO cerrar los sockets de ese usuario (R-CG, DB-T02 en tiempo real).
- Al reconectar, el cliente vuelve a pedir el estado completo (R-MR-24, R-PL-20).

## 6. Tick, recordatorios y push

- `scheduled()` con Cron Trigger `*/5 * * * *` en el mismo Worker. Registra `cron_runs`.
- Paso 1: `claimDueReminders(500)` pasa recordatorios vencidos al outbox (sentencias SQL, poca CPU).
- Paso 2: cifrar y firmar cada push cuesta CPU, y el plan gratis da 10 ms por invocación. Por eso el tick **no envía**: reclama hasta 40 filas del outbox y por cada una hace `env.SELF.fetch("/internal/push/{id}")` (service binding a sí mismo). Cada envío corre en **su propia invocación con sus propios 10 ms**. El límite de 50 subrequests por invocación del plan gratis fija el lote en 40; lo que sobre sale en el siguiente tick (precisión de 5 min, R-PN-12, se mantiene para grupos chicos).
- `/internal/*` solo acepta llamadas por service binding (cabecera interna + secreto `TICK_SECRET`; se rechaza desde Internet con `401`, AC-PL-02).
- Respuestas 404/410 → `disabled_at` (R-PN-21). TTL y urgencia según R-PN-22.
- `sync_plan_reminders` y `reminders_for_new_member`: funciones del servicio de planes que regeneran recordatorios en el mismo `batch` que guarda el plan o el integrante (`INSERT … SELECT … FROM group_members, json_each(reminder_offsets)`).
- Purgas diarias: `cron_runs` > 90 días, `api_rate_limits` > 1 día. (Son tablas técnicas: el trigger anti-`DELETE` no se les aplica.)
- Si Cloudflare Queues está disponible en el plan gratis al llegar a la Fase 4, se puede cambiar el fan-out por una cola sin tocar el resto.

## 7. Fotos en R2

- Mismo bucket privado y mismas claves (R-PL-13).
- Subida: `POST /api/subidas/foto` valida sesión, pertenencia, `image/webp` y tamaño, y devuelve una URL `PUT` firmada con `aws4fetch` por 10 min (R-PL-14). El navegador sube directo a R2: no gasta CPU ni requests del Worker.
- Lectura: URLs `GET` firmadas (1 h fotos, 24 h avatares y portadas, R-PL-15). Se firman en lote al leer el mapa. Firmar es HMAC con Web Crypto: barato.
- Se descarta servir imágenes a través del Worker: con 300 miniaturas por carga del mapa se gastarían los 100.000 requests diarios.

## 8. Catálogo externo

- `/api/catalogo/buscar` y `/api/catalogo/detalle` en Hono, con **Cache API** de Workers (`caches.default`) para respuestas de TMDB/IGDB, y límite de 30 búsquedas/min por usuario en D1 (`api_rate_limits`, T-04).
- Token de Twitch/IGDB guardado en D1 (fila técnica) hasta su vencimiento.
- Respuestas externas validadas con Zod (sin cambios).

## 9. Límites del plan gratis a vigilar

Valores a **confirmar contra la documentación vigente** en la Fase 0 y anotar en `decisiones.md`:

| Recurso | Límite gratis (aprox.) | Uso esperado |
|---|---|---|
| Requests a Workers | 100.000/día (los assets estáticos no cuentan) | Bajo: solo `/api` y `/ws` |
| CPU por invocación | 10 ms | **Riesgo principal**: hash de contraseña, push, respuestas grandes del mapa |
| Tamaño del Worker | 3 MB comprimido | Hono + Better Auth + Drizzle + Zod deberían caber; se mide en cada build |
| Subrequests | 50 por invocación | Lote de push de 40 |
| D1 | 5 M filas leídas/día, 100.000 escritas/día, 500 MB por base | Sobrado para grupos chicos; índices en todas las consultas por `group_id` |
| Durable Objects (SQLite) | 100.000 requests/día | Mensajes WebSocket con hibernación |
| R2 | 10 GB, 1 M ops clase A, 10 M clase B al mes | Igual que antes |
| Cron Triggers | 5 por cuenta | Usamos 1 |
| D1 Time Travel | Restauración a un punto de los últimos días | Respaldo; además un export semanal (`wrangler d1 export`) a R2 en la Fase 5 |

Panel `/admin/estado` (R-PL-12): últimos 50 `cron_runs`, tamaño de D1 y uso de R2.

## 10. Estructura del repo

```
src/                    SPA (Vite + React Router)
  routes/               (auth)/, (app)/inicio, biblioteca, item/$id, ajustes, g/$groupId/…
  features/<modulo>/    components/, hooks/, queries.ts, schemas.ts
  components/ui/        sistema visual (igual que antes)
  lib/                  api.ts (cliente fetch tipado), realtime.ts, fechas.ts, notas.ts, errors.ts
  sw.ts                 service worker (Serwist)
worker/
  src/index.ts          fetch + scheduled + export de GroupRoom
  src/routes/           rutas Hono por módulo
  src/services/         lógica de cada "RPC" (create_group, accept_invite, rate_item…)
  src/data/             única capa con acceso a D1 (guardas + consultas Drizzle)
  src/db/schema.ts      esquema Drizzle (fuente de los tipos)
  src/auth.ts           Better Auth
  src/realtime/GroupRoom.ts
  src/lib/              r2.ts, tmdb.ts, igdb.ts, push.ts, email.ts
  migrations/           SQL versionado (NNNN_descripcion.sql), aplicado con wrangler d1 migrations
  seed.sql              Ana, Beto y datos de desarrollo
  test/                 Vitest en el runtime de Workers (acceso, servicios, rutas)
shared/                 esquemas Zod y constantes compartidas SPA ↔ Worker
tests/e2e/              Playwright contra `wrangler dev`
wrangler.jsonc          bindings: DB, BUCKET, GROUP_ROOM, SELF, EMAIL, ASSETS; entornos dev/staging/production
```

`shared/` evita duplicar enums y esquemas: el cliente y la API validan con el mismo Zod.

## 11. Comandos nuevos

```bash
pnpm dev            # vite con @cloudflare/vite-plugin: SPA + Worker (API, D1, R2, DO en Miniflare) en un solo origen. Sin Docker.
pnpm db:migrate     # wrangler d1 migrations apply DB --local
pnpm db:reset       # borra el estado local de D1, migra y carga seed.sql
pnpm db:generate    # drizzle-kit generate (nueva migración desde schema.ts)
pnpm test           # vitest: SPA (jsdom) + worker (vitest-plugin)
pnpm e2e            # playwright
pnpm verify         # lint + typecheck + test (incluye pruebas de acceso)
pnpm deploy         # build SPA + d1 migrations apply --remote + wrangler deploy
```

## 12. Dependencias

**Salen:** `next`, `@supabase/supabase-js`, `@supabase/ssr`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `web-push`, `@serwist/turbopack`, CLI de Supabase y Docker.

**Entran** (registradas en `decisiones.md` y en AGENTS.md §6): `vite`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `@cloudflare/vite-plugin` (dev), `react-router`, `hono`, `@hono/zod-validator`, `better-auth`, `drizzle-orm`, `drizzle-kit` (dev), `aws4fetch`, librería de Web Push con Web Crypto, `@serwist/vite`, `@fontsource/*`, `wrangler` (dev, en la raíz), `@cloudflare/vitest-plugin` (dev), `@cloudflare/workers-types` (dev).

**Se mantienen:** React 19, TypeScript estricto, Tailwind v4, Zod, TanStack Query, Radix, lucide-react, sonner, `@xyflow/react`, date-fns(-tz), `browser-image-compression`, Vitest, Testing Library, MSW, Playwright.

## 13. Fases

Se conserva el orden y el contenido de producto de cada fase; cambia el "cómo". Antes de la Fase 0 se actualizan las fuentes de verdad, porque AGENTS.md dice que si el código no coincide con el spec, el código está mal.

### Fase P · Actualizar specs y guías (antes de escribir código) — hecha el 27-oct-2026 (P-01b)
- [x] `specs/00`: traducción de tipos a SQLite (§3.1), matriz de permisos expresada como guardas del Worker, triggers SQLite, eliminar `group_events`, pruebas DB-T como pruebas Vitest.
- [x] `specs/05`: stack, estructura, tick (§6), R2 con `aws4fetch`, tiempo real con `GroupRoom`, variables de entorno y bindings, despliegue con Wrangler.
- [x] `specs/01–04`: cambiar menciones de RPC/Postgres Changes/JWT por servicios, eventos del DO y sesión de Better Auth. Reglas y AC sin cambios de comportamiento.
- [x] `AGENTS.md` (§1, §4, §5, §6, §7, §9), `.github/copilot-instructions.md`, `00-preparacion.md`, `errores-comunes.md`, `patrones.md` (reescrito completo), `plantillas-correo.md`, guías de fase.
- [x] `.dev.vars.example` (secretos del Worker) y `.env.example` (solo `VITE_*` públicas); bindings en spec 05 §11.
- **Listo cuando:** ningún doc de `specs/` o `docs/implementacion/` menciona Supabase, Vercel ni Next.js salvo como historia.

### Fase 0 · Base + prueba de límites
- [ ] **0.0 Prueba de límites (primero, en una rama desechable):** Worker con Hono + Better Auth + Drizzle + D1. Medir con `wrangler deploy --dry-run` el tamaño y en producción el CPU (`wrangler tail`, métricas) de: registro/login con PBKDF2, firma de URL R2, envío de un push con la librería elegida, lectura de un mapa de 300 recuerdos. Anotar resultados. **Si algo no cabe en 10 ms, parar y decidir** (menos trabajo por invocación o mover trabajo al cliente; pagar no es opción, D-18). Hecha: resultados en `decisiones.md` T-21..T-26.
- [ ] 0.1 Repo: Vite + React Router + TS estricto + Tailwind v4; `worker/` con Hono; `shared/`; `wrangler.jsonc` con Static Assets y entornos; scripts de §11.
- [ ] 0.2 Sistema visual: tokens, Fontsource, componentes de `components/ui/`, ruta `/dev/ui` solo en desarrollo (igual que la guía actual).
- [ ] 0.3 Capa de datos: esquema Drizzle, migraciones `0001_auth_y_perfiles` (Better Auth + `profiles`), `0002_grupos`, `0003_tecnicas`; triggers anti-`DELETE` y de `updated_at`; guardas de §3.2; regla ESLint que aísla `env.DB`.
- [ ] 0.4 Pruebas de acceso con vitest-plugin: DB-T02, DB-T03, DB-T04, DB-T08.
- [ ] 0.5 `lib/errors.ts` compartido (códigos de error de los servicios → mensajes en español).
- [ ] 0.6 Tick mínimo: `scheduled()` que escribe `cron_runs`; `/internal/*` protegido (AC-PL-02 como prueba).
- [ ] 0.7 PWA mínima con `@serwist/vite`, manifest, `/offline`, banner de actualización.
- [ ] 0.8 CI (GitHub Actions): `pnpm verify`, build, Playwright contra `wrangler dev`, y aviso si el bundle del Worker pasa de 2,5 MB. Deploy a `staging` en cada PR fusionado y a `production` manual o por tag.
- [ ] 0.9 Cuenta Cloudflare: dominio en Cloudflare DNS, bases D1 `silklink-dev`/`silklink-staging`/`silklink-prod`, buckets R2, Email Sending verificado en el dominio.
- **Listo cuando:** la app vacía está desplegada en el dominio, instalable y `cron_runs` registra un tick cada 5 min (AC-PL-04).

### Fase 1 · Cuentas y grupos
- [ ] Better Auth: registro, verificación, entrar, recuperar, restablecer, cuenta desactivada (pantallas A1–A6 con textos exactos).
- [ ] Servicios `createGroup`, `createInvite`, `revokeInvite`, `invitePreview`, `acceptInvite`, `leaveGroup`, `removeMember`, `archiveGroup` con SQL condicional en `batch` y sus pruebas (las "obligatorias" del spec 01).
- [ ] Cascarón de la app (barra inferior móvil / lateral escritorio), selector de grupo, inicio, ajustes del grupo, mi cuenta con zona horaria, desactivar cuenta (revoca sesiones).
- [ ] E2E de `cuentas.spec.ts`.

### Fase 2 · Mapa de recuerdos
- [ ] Migraciones `0005_catalogo_base`, `0006_mapa` (triggers de consistencia de `group_id`).
- [ ] Lectura del mapa, crear/editar/borrar recuerdos, conexiones (`connectMemories` normaliza el par y restaura), acomodo determinista (sin `Math.random()` en render).
- [ ] **`GroupRoom`**: conexión autenticada, eventos de cambios, arrastre, presencia, cierre al salir del grupo, reconexión.
- [ ] Fotos: compresión en el navegador, URLs firmadas con `aws4fetch`, máx. 10 por recuerdo.
- [ ] Lista mínima del grupo con alta manual; papelera.
- [ ] `db:seed:grande` (300 recuerdos, 400 conexiones) y medir CPU de la lectura del mapa en el Worker.

### Fase 3 · Catálogo
- [ ] Migración `0008_notas`; servicios `rateItem`, `unrateItem`, `addGroupItem`, `createManualItem`, `groupItemsWithRatings` con las pruebas de privacidad (DB-T05, DB-T06) **antes** de la implementación.
- [ ] Proxy TMDB/IGDB con Cache API y límite por usuario; validación Zod de respuestas (pruebas con MSW).
- [ ] Biblioteca privada, estados por contexto, estrellas, ficha, vínculos con el mapa; `rating_changed` vía `GroupRoom`.

### Fase 4 · Planes y push
- [ ] Migraciones `0009_planes`, `0010_push`; regeneración de recordatorios en los servicios de planes y de integrantes.
- [ ] Tick completo con fan-out por service binding (§6); prueba de no duplicados (AC-PL-03).
- [ ] Suscripción push por dispositivo, guía de iPhone, service worker de notificaciones, pantallas de planes, convertir plan en recuerdo.

### Fase 5 · Pulido
- [ ] Actividad, filtros del mapa, estados globales, accesibilidad, rendimiento móvil.
- [ ] `/admin/estado`, export semanal de D1 a R2, `scripts/reactivate-user.ts` y `scripts/report-orphans.ts` como comandos `wrangler` (`--remote`).
- [ ] Revisión final contra todos los `AC-…`.

## 14. Riesgos

| Riesgo | Mitigación |
|---|---|
| CPU de 10 ms (hash, push, mapa grande) | Medido en la prueba 0.0 (T-21). Push y lectura del mapa caben. Hash de contraseñas: 100.000 iteraciones con sesiones de 30 días, plan B 50.000 (T-25). Firmas de fotos: firmador propio (T-26). Sin opción de pagar (D-18). |
| Sin RLS: un olvido en una ruta filtra datos | Capa `data/` única con guardas, regla de ESLint, prueba que barre todas las rutas con un no integrante, triggers anti-`DELETE`. |
| D1 sin transacciones interactivas | SQL condicional + `batch` + restricciones; cada servicio con pruebas de carrera. |
| Email Sending no disponible o limitado en plan gratis | Verificar en la Fase 0; respaldo Resend (solo cambia `lib/email.ts`). |
| Better Auth + D1 en plan gratis poco probado | Cubierto por la prueba 0.0; alternativa: auth propio mínimo con PBKDF2. |
| Límites diarios gratis | Assets estáticos no cuentan; fotos directo a R2; métricas en `/admin/estado`. |

# 00 · Modelo de datos y permisos

> **Cloudflare D1** (SQLite). El esquema se define en `worker/src/db/schema.ts` (Drizzle) y se versiona como SQL en `worker/migrations/`, aplicado con `wrangler d1 migrations apply`. Ningún cambio de esquema se hace a mano en el panel. Arquitectura general en `docs/plan-cloudflare.md` (D-13..D-17).

## 1. Convenciones

- **Identificadores:** `text primary key` con un UUID v4 generado en el servicio (`crypto.randomUUID()`). Tablas técnicas: `integer primary key autoincrement`.
- **Instantes:** `integer` con **milisegundos UTC** desde epoch (`Date.now()`), nunca texto con zona. Columnas `*_at`. Se convierten para mostrar con `lib/fechas.ts`.
- **Fechas de calendario** (`happened_on`): `text` `YYYY-MM-DD` con `CHECK (happened_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')`.
- **Enumerados:** `text` + `CHECK (col IN (...))`. Los valores viven una sola vez en `shared/enums.ts` y se reutilizan en Drizzle y Zod.
- **Listas y objetos:** `text` con JSON y `CHECK (json_valid(col))`.
- **Booleanos:** `integer` 0/1 con `CHECK (col IN (0, 1))` (Drizzle `mode: "boolean"`).
- Toda tabla de datos de usuario tiene `created_at` y, si es editable, `updated_at` mantenido por trigger.
- Tablas editables por el grupo tienen `deleted_at integer null` y `deleted_by text null`.
- `created_by`, `updated_by` y `deleted_by` los rellena **el servicio** con el `Actor` autenticado; el cliente nunca los envía (Zod `.strict()` los rechaza).
- Textos con límites en `CHECK` (además de la validación Zod).
- Claves foráneas declaradas (D1 las aplica).
- **Ninguna tabla de usuario acepta `DELETE`:** trigger `forbid_delete` (§7). Solo las tablas técnicas se purgan.
- **Toda tabla nueva** nace con: guardas de acceso en `worker/src/data/`, fila en la matriz de §5, los triggers de §7 que le correspondan y pruebas de acceso (§9).

## 2. Valores enumerados (`shared/enums.ts`)

```ts
groupKind        = ['pareja', 'grupo']
memberRole       = ['owner', 'member']
mediaType        = ['movie', 'series', 'anime', 'game']
catalogSource    = ['tmdb', 'igdb', 'anilist', 'manual']
itemStatus       = ['pending', 'in_progress', 'done']
datePrecision    = ['day', 'month', 'year']
planStatus       = ['scheduled', 'done', 'cancelled']
notificationKind = ['plan_reminder', 'plan_created', 'memory_activity']
```

## 3. Tablas

SQL de SQLite abreviado. `ts` = `integer` (ms UTC). `id` = `text primary key`.

### 3.1 Autenticación (Better Auth)

Tablas propias de Better Auth: `user`, `session`, `account`, `verification`. Se generan con su CLI y se versionan como una migración más. No se editan a mano salvo lo indicado:

- `user.email` único. `user.emailVerified` no se usa: no hay verificación de correo (R-CG-03, D-19).
- `account.password` guarda el hash PBKDF2 (D-14, formato en `docs/implementacion/patrones.md` §4).

La app nunca lee `account` ni `verification` fuera de `worker/src/auth.ts`. Única excepción: `scripts/enlace-restablecer.ts` inserta el token de restablecer en `verification` con `wrangler d1 execute` (R-CG-05), igual que `reactivate-user.ts` toca `profiles`.

### 3.2 Cuentas y grupos

```sql
profiles (
  id                      text primary key references user(id),
  display_name            text not null check (length(display_name) between 1 and 40),
  avatar_key              text null,                        -- clave en R2
  timezone                text not null default 'UTC',      -- IANA, validada con Intl en el servicio
  last_group_id           text null references groups(id),
  notify_plan_reminders   integer not null default 1,
  notify_plan_created     integer not null default 1,
  notify_memory_activity  integer not null default 0,
  deactivated_at          ts null,
  created_at ts, updated_at ts
)

groups (
  id, name text not null check (length(name) between 1 and 50),
  kind        text not null check (kind in ('pareja','grupo')),
  created_by  text not null references profiles(id),
  archived_at ts null,
  created_at ts, updated_at ts
)

group_members (
  group_id  text not null references groups(id),
  user_id   text not null references profiles(id),
  role      text not null default 'member' check (role in ('owner','member')),
  joined_at ts not null,
  left_at   ts null,
  primary key (group_id, user_id)
)
-- exactamente un owner activo por grupo
create unique index one_active_owner on group_members (group_id)
  where role = 'owner' and left_at is null;
create index members_by_user on group_members (user_id) where left_at is null;

group_invites (
  id, group_id text not null references groups(id),
  code        text not null unique,          -- 8 caracteres, alfabeto sin ambiguos
  created_by  text not null references profiles(id),
  expires_at  ts not null,
  max_uses    integer not null check (max_uses between 1 and 20),
  uses        integer not null default 0 check (uses <= max_uses),
  revoked_at  ts null,
  last_redeem_op  text null,     -- marca de operación del último canje (patrones §5.2)
  created_at ts
)
```

### 3.3 Catálogo

```sql
catalog_items (
  id, source text not null check (source in ('tmdb','igdb','anilist','manual')),
  external_id       text not null,               -- en 'manual' es un uuid generado
  media_type        text not null check (media_type in ('movie','series','anime','game')),
  title             text not null,
  original_title    text null,
  year              integer null check (year between 1870 and 2100),
  genres            text not null default '[]' check (json_valid(genres)),         -- ["Acción", ...]
  overview          text null,
  global_rating_5   real null check (global_rating_5 between 0 and 5),            -- un decimal
  image_url         text null,
  image_options     text not null default '[]' check (json_valid(image_options)), -- [{url, kind}]
  raw_snapshot      text null check (raw_snapshot is null or json_valid(raw_snapshot)),
  created_by        text null references profiles(id),   -- solo en 'manual'
  fetched_at        ts not null,
  unique (source, external_id)
)

user_ratings (
  user_id          text not null references profiles(id),
  catalog_item_id  text not null references catalog_items(id),
  rating           real not null
                   check (rating between 0.5 and 5 and rating * 2 = cast(rating * 2 as integer)),
  rating_custom    real null      -- nota fuera de escala (R-CA-27): −1000..1000, un decimal; `rating` es su valor acotado
  rated_at ts not null, updated_at ts, deleted_at ts null,
  primary key (user_id, catalog_item_id)
)

user_season_ratings (               -- notas por temporada de series y anime (R-CA-28..30), privadas como user_ratings
  user_id          text not null references profiles(id),
  catalog_item_id  text not null references catalog_items(id),
  season           integer not null check (season between 1 and 200),
  rating           real not null
                   check (rating between 0.5 and 5 and rating * 2 = cast(rating * 2 as integer)),
  rated_at ts not null, updated_at ts, deleted_at ts null,
  primary key (user_id, catalog_item_id, season)
)

user_items (
  user_id           text not null references profiles(id),
  catalog_item_id   text not null references catalog_items(id),
  status            text null check (status in ('pending','in_progress','done')),  -- null = solo evaluado
  notes             text null check (length(notes) <= 2000),
  custom_image_url  text null,
  created_at ts, updated_at ts, deleted_at ts null,
  primary key (user_id, catalog_item_id)
)

group_items (
  id, group_id text not null references groups(id),
  catalog_item_id   text not null references catalog_items(id),
  status            text not null default 'pending' check (status in ('pending','in_progress','done')),
  custom_image_url  text null,
  added_by          text not null references profiles(id),
  listed_at         integer not null,           -- alta o última restauración (R-CA-26)
  listed_by         text null references profiles(id),
  done_at           integer null,               -- cuándo se terminó (R-CA-34); null fuera de 'done'
  created_at, updated_at, updated_by, deleted_at, deleted_by,
  unique (group_id, catalog_item_id)
)

group_item_tags (                   -- etiquetas del grupo en los items de su lista (R-CA-31..33)
  id, group_id text not null references groups(id),
  group_item_id     text not null references group_items(id),
  label             text not null check (length(label) between 1 and 40),
  created_by        text not null references profiles(id),
  created_at, updated_at, deleted_at, deleted_by,
  unique (group_item_id, lower(label)) where deleted_at is null
)
create index group_items_by_item on group_items (catalog_item_id) where deleted_at is null;
```

### 3.4 Mapa de recuerdos

```sql
memories (
  id, group_id text not null references groups(id),
  title               text not null check (length(title) between 1 and 80),
  body                text not null default '' check (length(body) <= 5000),
  happened_on         text not null,          -- YYYY-MM-DD
  happened_precision  text not null default 'day' check (happened_precision in ('day','month','year')),
  pos_x               real not null,
  pos_y               real not null,
  created_by, updated_by, created_at, updated_at, deleted_at, deleted_by
)
create index memories_by_group on memories (group_id) where deleted_at is null;

memory_edges (
  id, group_id text not null references groups(id),
  memory_a    text not null references memories(id),
  memory_b    text not null references memories(id),
  label       text null check (length(label) <= 40),
  created_by, created_at, deleted_at, deleted_by,
  check (memory_a < memory_b),          -- arista no dirigida normalizada; impide lazos
  unique (memory_a, memory_b)           -- incluye borradas: reconectar = restaurar
)

memory_links (
  id, group_id text not null references groups(id),
  memory_id      text not null references memories(id),
  group_item_id  text null references group_items(id),
  place_text     text null check (length(place_text) between 1 and 80),
  created_by, created_at, deleted_at, deleted_by,
  check ((group_item_id is null) <> (place_text is null))
)

memory_photos (
  id, group_id text not null references groups(id),
  memory_id     text not null references memories(id),
  r2_key        text not null unique,
  r2_thumb_key  text not null unique,
  width integer not null, height integer not null, bytes integer not null,
  position      integer not null default 0,
  uploaded_by, created_at, deleted_at, deleted_by
)
```

Índices `(group_id) where deleted_at is null` también en `memory_edges`, `memory_links` y `memory_photos`.

`group_id` se repite en tablas hijas a propósito: toda consulta de grupo filtra por una sola columna y los eventos de tiempo real se enrutan al `GroupRoom` del grupo. El trigger `check_group_consistency` verifica que coincida con el del padre.

### 3.5 Planes y notificaciones

```sql
plans (
  id, group_id text not null references groups(id),
  title             text not null check (length(title) between 1 and 80),
  starts_at         ts not null,
  group_item_id     text null references group_items(id),
  notes             text null check (length(notes) <= 2000),
  reminder_offsets  text not null default '[1440,60]'    -- minutos de anticipación, JSON
                    check (json_valid(reminder_offsets)),
  status            text not null default 'scheduled' check (status in ('scheduled','done','cancelled')),
  memory_id         text null references memories(id),
  created_by, updated_by, created_at, updated_at, deleted_at, deleted_by
)

plan_reminders (
  id, plan_id text not null references plans(id),
  user_id         text not null references profiles(id),
  offset_minutes  integer not null,
  remind_at       ts not null,
  claimed_at      ts null,      -- reclamado por un tick (se libera si pasan 10 min sin sent_at)
  sent_at         ts null,
  skipped_at      ts null,
  unique (plan_id, user_id, offset_minutes)
)
create index due_reminders on plan_reminders (remind_at)
  where sent_at is null and skipped_at is null;

push_subscriptions (
  id, user_id text not null references profiles(id),
  endpoint      text not null unique,
  p256dh        text not null,
  auth          text not null,
  user_agent    text null,
  created_at ts, last_used_at ts null, disabled_at ts null
)

notification_outbox (
  id, user_id text not null references profiles(id),
  kind        text not null check (kind in ('plan_reminder','plan_created','memory_activity')),
  title       text not null,
  body        text not null,
  url         text not null,          -- ruta interna, ej. /g/{id}/planes/{planId}
  tag         text null,              -- reemplaza notificaciones con el mismo tag
  created_at ts,
  claimed_at ts null, sent_at ts null,
  attempts integer not null default 0, last_error text null
)
create index pending_outbox on notification_outbox (created_at) where sent_at is null;
```

### 3.6 Técnicas

```sql
activity_log (
  id integer primary key autoincrement,
  group_id    text not null references groups(id),
  actor_id    text null references profiles(id),
  action      text not null,             -- 'memory.created', 'memory.deleted', 'photo.restored', ...
  entity_type text not null,
  entity_id   text not null,
  summary     text not null default '{}' check (json_valid(summary)),   -- {"title": "Viaje a Pucón"}
  created_at  ts not null
)
create index activity_by_group on activity_log (group_id, id desc);

api_rate_limits (   -- límite de búsquedas externas por usuario (30/min, T-04)
  user_id text not null references profiles(id),
  bucket  ts not null,              -- minuto truncado
  hits    integer not null default 0,
  primary key (user_id, bucket)
)

service_tokens (    -- tokens de servicios externos (ej. Twitch/IGDB) cacheados
  name text primary key, value text not null, expires_at ts not null
)

cron_runs (
  id integer primary key autoincrement,
  started_at ts not null, finished_at ts null,
  ok integer null, stats text not null default '{}' check (json_valid(stats)), error text null
)
```

`api_rate_limits` (más de 1 día) y `cron_runs` (más de 90 días) se purgan. `activity_log` no se purga. La antigua tabla `group_events` ya no existe: las señales sin fila (como `rating_changed`) viajan solo por `GroupRoom` (§8).

## 4. Guardas de acceso (`worker/src/data/guards.ts`)

Reemplazan las funciones `security definer` y RLS. Cada función de `worker/src/data/` recibe un `Actor` (`{userId}`) ya autenticado por el middleware de sesión y llama a su guarda **antes** de cualquier otra consulta. Si falla, lanza `AppError` con el código indicado.

| Guarda | Condición | Error |
|---|---|---|
| `requireActiveUser(actor)` | Existe `profiles` con `deactivated_at is null`. | `account_deactivated` |
| `requireMember(actor, groupId)` | Lo anterior + fila en `group_members` con `left_at is null` + grupo con `archived_at is null`. | `not_member` |
| `requireOwner(actor, groupId)` | `requireMember` + `role = 'owner'`. | `not_owner` |
| `sharesGroupWith(actor, userId)` | Ambos son integrantes activos de algún grupo común no archivado. | (devuelve booleano) |
| `groupOf(table, id)` | Devuelve el `group_id` de una fila hija para poder aplicar `requireMember`. | `not_found` |

Reglas de la capa de datos:

1. **Solo `worker/src/data/` usa `env.DB`** (más `worker/src/auth.ts`, que se lo pasa al adaptador de Better Auth). ESLint lo prohíbe en `routes/`, `services/`, `realtime/` y `lib/` (DB-T10).
2. Toda lectura de datos de grupo filtra `group_id = ?` y `deleted_at is null` (salvo la papelera, que pide explícitamente lo borrado). Helper `activeIn(table, groupId)`.
3. Toda escritura de datos de grupo incluye `group_id = ?` en el `WHERE` además del `id`, para que un id de otro grupo nunca coincida.
4. Las columnas que la matriz marca como no editables no aparecen en los tipos de entrada de la función (ej. `updateGroupItem` solo acepta `status`, `customImageUrl` y `deleted`).

## 5. Matriz de permisos

Leyenda: ✅ permitido con la condición indicada · SV = solo mediante un servicio (§6) · ❌ prohibido · SIS = solo procesos del sistema (tick, importación, scripts), nunca desde una ruta de usuario.

| Tabla | Leer | Crear | Editar | Borrar |
|---|---|---|---|---|
| `profiles` | propio completo; de otros solo `id, display_name, avatar_key, deactivated_at` si `sharesGroupWith` (`publicProfiles`) | hook de registro | propio (excepto `deactivated_at`) | ❌ |
| `groups` | `requireMember` | SV | nombre con `requireMember`; archivar SV | ❌ |
| `group_members` | `requireMember` | SV | SV | ❌ |
| `group_invites` | `requireMember` | SV | SV (revocar) | ❌ |
| `catalog_items` | autenticados | SIS (importación) / SV (manual) | SIS | ❌ |
| `user_ratings` | propio | SV | SV | ❌ |
| `user_season_ratings` | propio | SV | SV | ❌ |
| `user_items` | propio | propio | propio | ❌ |
| `group_items` | `requireMember` | SV | `requireMember` (status, custom_image_url, deleted_at) | ❌ |
| `group_item_tags` | `requireMember` (con la lista) | SV | SV (solo quitar: deleted_at) | ❌ |
| `memories` | `requireMember` | `requireMember` | `requireMember` | ❌ |
| `memory_edges` | `requireMember` | SV | `requireMember` (label, deleted_at) | ❌ |
| `memory_links` | `requireMember` | `requireMember` | `requireMember` (deleted_at) | ❌ |
| `memory_photos` | `requireMember` | `requireMember` | `requireMember` (position, deleted_at) | ❌ |
| `plans` | `requireMember` | SV | SV | ❌ |
| `plan_reminders` | ❌ | SV (servicio de planes) | SV / SIS | ❌ |
| `push_subscriptions` | propio | propio | propio | ❌ |
| `notification_outbox` | ❌ | SV / SIS | SIS | ❌ |
| `activity_log` | `requireMember` | SV | ❌ | ❌ |
| `api_rate_limits` | ❌ | SV `hitRateLimit` | SIS | SIS (purga) |
| `service_tokens` | SIS | SIS | SIS | ❌ |
| `cron_runs` | admin (`ADMIN_EMAILS`) | SIS | SIS | SIS (purga) |

Las notas de otros integrantes **no** se leen de `user_ratings` directamente: solo mediante `groupItemsWithRatings` (ver 03-catalogo). Ninguna función de `data/` acepta un `userId` distinto del `Actor` para leer `user_items` o `user_ratings`.

## 6. Servicios (antes RPC)

Viven en `worker/src/services/`. Cada uno valida con Zod y llama a una función de `worker/src/data/` que aplica la guarda y ejecuta todas las escrituras en **un solo `db.batch([...])`** (atómico: todo o nada). El servicio después avisa al `GroupRoom`, envía correos, etc. Las validaciones que dependen de otras filas se escriben como SQL condicional dentro del batch (`UPDATE … WHERE <condiciones>` + sentencias siguientes condicionadas a una **marca de operación**), nunca como "leer, decidir en JS, escribir" (ver `patrones.md` §5). Los errores usan los mismos códigos de siempre (`invite_invalid:expired`, `group_full`, `not_member`…).

| Servicio | Antes | Módulo | Resumen |
|---|---|---|---|
| `createGroup(name, kind) → id` | `create_group` | CG | Crea grupo y owner. |
| `createInvite(groupId, maxUses?, expiresInDays?) → code` | `create_invite` | CG | Devuelve código. |
| `revokeInvite(inviteId)` | `revoke_invite` | CG | |
| `invitePreview(code)` | `invite_preview` | CG | Datos para la pantalla de invitación. |
| `acceptInvite(code) → groupId` | `accept_invite` | CG | Une al usuario. |
| `leaveGroup(groupId)` | `leave_group` | CG | Traspasa owner si corresponde. |
| `removeMember(groupId, userId)` | `remove_member` | CG | Solo owner. |
| `archiveGroup(groupId)` | `archive_group` | CG | Solo owner. |
| `deactivateAccount(password)` | ruta `/api/cuenta/desactivar` | CG | R-CG-27. |
| `connectMemories(a, b, label?) → id` | `connect_memories` | MR | Normaliza par, crea o restaura. |
| `createManualItem(mediaType, title, year?, imageUrl?) → id` | `create_manual_item` | CA | |
| `rateItem(catalogItemId, rating)` | `rate_item` | CA | Upsert nota + asegura `user_items`. |
| `unrateItem(catalogItemId)` | `unrate_item` | CA | Borrado suave de la nota. |
| `addGroupItem(groupId, catalogItemId, customImageUrl?) → id` | `add_group_item` | CA | Crea o restaura. |
| `groupItemsWithRatings(groupId, mediaType?)` | `group_items_with_ratings` | CA | Lista del grupo con notas de integrantes (respuesta tipada, T-03). |
| `savePlan(...)` | insert/update de `plans` + triggers | PN | Guarda el plan y regenera recordatorios y outbox en el mismo batch. |
| `convertPlanToMemory(planId, posX, posY) → memoryId` | `convert_plan_to_memory` | PN | Crea el recuerdo y marca el plan hecho. |
| `claimDueReminders(limit)` | `claim_due_reminders` | PN · SIS | Pasa recordatorios vencidos al outbox. |
| `claimOutbox(limit)` | `claim_outbox` | PN · SIS | Reclama notificaciones para enviar. |

Toda escritura de datos de grupo **registra `activity_log` en el mismo batch** (cuando corresponde, §7) y, después de confirmar, **avisa al `GroupRoom`** del grupo (§8) con `ctx.waitUntil`.

## 7. Triggers y efectos

**Triggers SQLite** (en las migraciones):

| Trigger | Tablas | Efecto |
|---|---|---|
| `set_updated_at` | tablas con `updated_at` | `AFTER UPDATE` fija `updated_at` si el servicio no lo cambió. |
| `check_group_consistency` | `memory_edges`, `memory_links`, `memory_photos`, `plans` (con `group_item_id` o `memory_id`), `group_item_tags` | `BEFORE INSERT/UPDATE`: el `group_id` coincide con el del padre; ambos extremos de una conexión son del mismo grupo. `RAISE(ABORT, 'group_mismatch')`. |
| `forbid_delete` | todas las tablas de §3.2–§3.5, `activity_log` y `service_tokens` (P-07) | `BEFORE DELETE … RAISE(ABORT, 'delete_forbidden')`. Las de Better Auth (`session`, `verification`) quedan fuera: son técnicas y la librería las limpia. |

**Efectos en servicios** (antes triggers de Postgres; necesitan el actor o lógica de fechas):

| Efecto | Dónde | Qué hace |
|---|---|---|
| Crear perfil | hook `databaseHooks.user.create.after` de Better Auth | Inserta `profiles` con `display_name` y `timezone` del registro. |
| Auditoría | todos los servicios | Fija `created_by`, `updated_by`, `deleted_by` desde el `Actor`. |
| `activity_log` | servicios de `memories`, `memory_edges`, `memory_photos`, `group_items`, `plans`, `group_members` | Inserta la acción con `summary` (T-11: mover un nodo no registra). |
| Recordatorios de plan | `savePlan`, borrar y restaurar plan | Regenera recordatorios no enviados (R-PN-08..10). |
| Recordatorios de integrante nuevo | `acceptInvite` | Crea recordatorios de planes futuros del grupo (R-PN-11). |
| Outbox de plan creado | `savePlan` (alta) | Notificación para los demás integrantes con la preferencia activa (R-PN-14). |
| Outbox de recuerdo nuevo | crear recuerdo | Ídem con `notify_memory_activity` (R-PN-15). |
| Señal `rating_changed` | `rateItem`, `unrateItem` | Avisa a cada `GroupRoom` de los grupos activos del usuario cuya lista contiene el item (sin la nota, T-07). |

## 8. Tiempo real

Un Durable Object `GroupRoom` por grupo (`idFromName(groupId)`), con WebSocket Hibernation. Detalle en 05-plataforma §7.

- **Cambios de datos:** después de confirmar el batch, el servicio llama `room.notify({table, id, op})`. Tablas que emiten: `memories`, `memory_edges`, `memory_links`, `memory_photos`, `group_items`, `plans`, `group_members`.
- **Señales:** `rating_changed {catalogItemId}`.
- **Nunca emiten:** `user_ratings`, `user_items`, `profiles` (privados). El evento lleva solo `{table, id, op}`; el cliente vuelve a pedir los datos por la API, que aplica las guardas.

## 9. Pruebas obligatorias de acceso

Viven en `worker/test/acceso/` y corren con Vitest + `@cloudflare/vitest-plugin` contra D1 real (Miniflare) con migraciones y seed. Cada prueba inicia sesión como un usuario del seed y llama a la **API real** (`SELF.fetch`), no a funciones internas.

- **DB-T01** Un usuario que no es integrante no puede leer ni escribir ninguna fila de un grupo (`403 not_member`).
- **DB-T02** Un integrante que salió (`left_at`) pierde acceso de inmediato, también en `GroupRoom`.
- **DB-T03** Una cuenta desactivada no puede leer ni escribir nada (sus sesiones quedan revocadas).
- **DB-T04** `DELETE` sobre cualquier tabla de usuario falla (`delete_forbidden`), probado directamente contra D1.
- **DB-T05** Nadie puede leer `user_items` ni `user_ratings` de otro usuario por ninguna ruta.
- **DB-T06** `groupItemsWithRatings` nunca devuelve notas de items que no están en la lista (no borrados) del grupo consultado.
- **DB-T07** No se puede crear una conexión entre recuerdos de grupos distintos ni de un recuerdo consigo mismo.
- **DB-T08** El índice de owner único impide dos owners activos.
- **DB-T09** Barrido: para **cada** ruta registrada bajo `/api/g/:groupId/*`, un usuario no integrante recibe `403`. La prueba recorre las rutas registradas en Hono, así que una ruta nueva sin guarda la hace fallar.
- **DB-T10** Ningún archivo fuera de `worker/src/data/` usa `env.DB` (regla de ESLint que corre en CI).

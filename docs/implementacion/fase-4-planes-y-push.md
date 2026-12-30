# Fase 4 · Planes y notificaciones push

**Objetivo:** el grupo propone planes con fecha y hora, cada integrante recibe recordatorios push en todos sus dispositivos (en su zona horaria), y un plan que ya pasó se puede convertir en recuerdo del mapa.

**Prerrequisito:** Fase 3 completa. El tick de la Fase 0 lleva días escribiendo en `cron_runs` sin fallas.

**Spec:** `specs/04-planes-y-notificaciones.md` completo; `specs/05` §4 (PWA), §5 (tick completo); `specs/00` §3.5, §6 (servicios PN), §7 (efectos de planes y outbox).

**Diseño:** `pantallas.md` E1, E2, F3 (notificaciones), F4. Mockups `PlanesMovilB`, `PlanesEscritorioB`, `NuevoPlanMovilB`, `AjustesCuentaMovilB`, `InstalarMovilB`. Componente §7.18 `PlanTicket`.

**Patrones:** §8 (`planDate`, `localToUtc`), §12.2 (`placeNewNode` para convertir), §13 (push y tick), §14 (service worker).

> Regla de oro de esta fase: **todo instante se guarda en milisegundos UTC** y se muestra en la zona del perfil de quien mira. Las anticipaciones son relativas al instante, no al calendario (spec 04, casos borde).

---

## Tareas

### 4.1 Migración `0009_planes.sql` y servicio `savePlan`
- [x] Tablas `plans` y `plan_reminders` (spec 00 §3.5) con sus triggers (`forbid_delete`, `set_updated_at`, `*_group_immutable`, `check_group_consistency` para `group_item_id` y `memory_id` del mismo grupo).
- [x] `reminder_offsets`: JSON de minutos. Cada valor ∈ {15, 60, 180, 1440, 2880, 10080} (R-PN-03), sin repetidos, al menos uno. Validado con Zod en `shared/schemas/planes.ts` y con un `check` en la tabla: `NOT EXISTS (SELECT 1 FROM json_each(reminder_offsets) WHERE value NOT IN (15,60,180,1440,2880,10080))`. **Verificar** que D1 acepta subconsultas sobre `json_each` dentro de un `CHECK`; si no, trigger `BEFORE INSERT/UPDATE` con `RAISE(ABORT, 'invalid_input')`.
- [x] `plan_reminders`: ninguna ruta de usuario la lee (solo servicios y el tick).
- [x] `savePlan` en `worker/src/data/planes.ts` (R-PN-08..10), un solo batch:
  1. Inserta o actualiza `plans` (+ `activity_log`: `plan.created`, `plan.deleted`, `plan.restored`; textos en `pantallas.md` F6).
  2. Marca `skipped_at = now` en los recordatorios del plan **no enviados** (`sent_at IS NULL AND skipped_at IS NULL`) cuando cambia `starts_at`, `reminder_offsets`, `status` o `deleted_at`.
  3. Si el plan queda `scheduled` y no borrado: `INSERT INTO plan_reminders … SELECT … FROM group_members m JOIN profiles p … , json_each(?offsets) o WHERE <integrante activo> AND ?startsAt - o.value * 60000 > ?now ON CONFLICT (plan_id, user_id, offset_minutes) DO UPDATE SET remind_at = excluded.remind_at, claimed_at = NULL, sent_at = NULL, skipped_at = NULL WHERE plan_reminders.sent_at IS NULL OR ?startsAtChanged = 1`.
     - Como la restricción única incluye la anticipación, un recordatorio ya **enviado** con la misma anticipación se vuelve a programar solo si cambió `starts_at`. Documentar el razonamiento en un comentario SQL.
  4. En un alta: outbox de "nuevo plan" (4.3).
  - Después: `change` de `plans` al `GroupRoom`.
- [x] Completar el `TODO(fase-4)` de la Fase 1 en `acceptInvite`: en el mismo batch, crear los recordatorios futuros del nuevo integrante para los planes `scheduled` del grupo (R-PN-11).
- [x] `convertPlanToMemory` (R-PN-06), con el orden de spec 04 (primero el recuerdo, luego el plan; marca de operación = el id del recuerdo nuevo): `happened_on` = fecha local del plan en la zona del perfil de quien convierte (calculada en JS con `formatInTimeZone(startsAt, tz, "yyyy-MM-dd")`), precisión `day`, `body = notes ?? ""`; si hay `group_item_id`, crea `memory_links`; marca el plan `done` con `memory_id`. Error `already_converted`. `activity_log` `plan.converted`. Avisa `change` de `plans` y de `memories`.
- [x] Rutas de planes de spec 04.

**Pruebas** `worker/test/servicios/planes.test.ts`:
- [x] AC-PN-01: plan mañana 21:00 → 2 recordatorios por integrante activo con `remind_at` correcto.
- [x] AC-PN-02: cambiar la hora omite los anteriores y crea nuevos.
- [x] Plan en 30 min con {60, 15} → solo el de 15 min.
- [x] Cancelar, marcar hecho y borrar omiten todo lo pendiente; restaurar regenera (R-PN-10).
- [x] Nuevo integrante recibe los recordatorios futuros; integrante desactivado no recibe nuevos.
- [x] `convertPlanToMemory` dos veces (también en paralelo) → un solo recuerdo y `already_converted` en la segunda; crea el vínculo si hay item.
- [x] Ninguna ruta devuelve filas de `plan_reminders`.

### 4.2 Migración `0010_push.sql`
- [x] `push_subscriptions` y `notification_outbox` (spec 00 §3.5) con `forbid_delete`.
- [x] `push_subscriptions`: lectura y escritura propias. El upsert por `endpoint` reasigna `user_id` si el mismo navegador cambia de persona (cerró sesión y entró otra): `ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = …, auth = …, disabled_at = NULL`.
- [x] `notification_outbox`: ninguna ruta de usuario la lee.
- [x] Completar el `TODO(fase-4)` de la Fase 1: al desactivar la cuenta, `disabled_at` en todas sus suscripciones (en el mismo batch).

### 4.3 Textos y outbox (R-PN-13..16)
- [x] `shared/textos-notificaciones.ts` con Vitest (`America/Santiago`, `Europe/Madrid` y un cambio de horario):
  - Recordatorio: mismo día local → "{Grupo} · hoy a las 21:00"; día siguiente → "{Grupo} · mañana a las 21:00"; otro → "{Grupo} · sábado 4 de octubre a las 21:00".
  - Nuevo plan: "{Nombre} propuso: {título}" con la fecha en la zona de **cada destinatario**, `url = /g/{id}/planes/{planId}`, `tag = plan:{planId}` (R-PN-14).
  - Nuevo recuerdo: "{Nombre} agregó un recuerdo: {título}", `url = /g/{id}/mapa?r={memoryId}` (R-PN-15).
- [x] Los textos se arman en JS (en SQL no hay zonas horarias). En `savePlan` (alta) y al crear un recuerdo, el servicio lee los destinatarios (integrantes activos ≠ autor con la preferencia encendida, R-PN-16) y agrega al batch un `INSERT` en `notification_outbox` por cada uno.
- [x] `claimDueReminders(env, {limit: 100, now})` (T-77; antes 500) (spec 04 contratos, R-PN-12, R-PN-16, R-PL-10):
  1. `UPDATE plan_reminders SET claimed_at = ?now WHERE id IN (SELECT id FROM plan_reminders WHERE remind_at <= ?now AND sent_at IS NULL AND skipped_at IS NULL AND (claimed_at IS NULL OR claimed_at < ?now - 600000) ORDER BY remind_at LIMIT ?) RETURNING …` + datos del plan, del grupo y del perfil del destinatario (segunda consulta por ids).
  2. En JS, omitir (`skipped_at`) si: el plan ya empezó, no está `scheduled` o está borrado, el integrante no está activo, o `notify_plan_reminders = 0`. Si no, armar el texto de R-PN-13 en la zona del destinatario.
  3. Un batch: `INSERT` en `notification_outbox` (kind `plan_reminder`, `tag = plan:{planId}`) + `sent_at` de esos recordatorios + `skipped_at` de los omitidos. Devuelve cuántos encoló.
- [x] `claimOutbox(env, {limit: 40, now})` (spec 04 contratos).
- [x] Pruebas `worker/test/servicios/push.test.ts`: AC-PN-05 (preferencia apagada no encola `plan_created` pero sí recordatorios); `claimDueReminders` omite planes empezados, integrantes inactivos y preferencias apagadas; dos `claimDueReminders` y dos `claimOutbox` en paralelo (`Promise.all`) no devuelven la misma fila; nunca se encola para el autor ni para desactivados.

### 4.4 Tick completo
- [x] Completar `runTick` según patrones §13.2 y spec 05 §5 (pasos 1–7), y `POST /internal/push/:id` (patrones §13.3–13.4):
  - Por cada suscripción activa del destinatario: `sendPush`. 404/410 → `disabled_at` en esa suscripción (R-PN-21, AC-PN-07). Otros errores → `last_error`; la notificación queda pendiente y `claimOutbox` la reintenta hasta 5 intentos.
  - La notificación se marca `sent_at` si se entregó a **al menos una** suscripción o si el usuario no tiene ninguna activa (no tiene sentido reintentar).
  - Actualizar `last_used_at` de las suscripciones que funcionaron.
- [x] Purga diaria (paso 6): `cron_runs` > 90 días, `api_rate_limits` > 1 día. Marca de "ya purgué hoy": buscar un `cron_runs` de hoy con `json_extract(stats, '$.purged') = 1`.
- [x] `/admin/estado` (R-PL-12): ruta de la SPA + `GET /api/admin/estado`, que exige que el correo del `Actor` esté en `ADMIN_EMAILS` (separados por coma, comparar en minúsculas; si no, `404`). Devuelve los últimos 50 `cron_runs`, pendientes en outbox y el tamaño de la base (`meta.size_after` de una consulta liviana de D1, o `PRAGMA page_count * page_size`; **verificar** qué expone D1).
- [x] Vitest: AC-PL-02 (ya existe), AC-PL-03 (dos `runTick` en paralelo con datos sembrados → cada notificación se reclama una vez; `fetchMock` para los endpoints de push), manejo de 410 y 500.
- [x] Medir en staging el CPU de `runTick` con 500 recordatorios vencidos y de `/internal/push/:id` con 3 suscripciones. Anotar. *(2026-11-04: 42 ms y 12 ms máx., sin errores; tabla de límites en `decisiones.md`, T-76.)*

### 4.5 Suscripción push y ajustes
- [x] `POST /api/push/suscribir`, `/desuscribir`, `/probar` (spec 04, contratos) con Zod y `requireActor`. `/probar` encola una notificación para el propio usuario y la envía con `SELF.fetch` al momento.
- [x] `src/features/push/useDevicePush.ts`: estado del dispositivo = `unsupported` | `ios-needs-install` | `denied` | `off` | `on`. `on` cuando existe `reg.pushManager.getSubscription()` y el servidor lo tiene activo.
- [x] Sección notificaciones de F3: tarjetas mint/cream según estado; "Activar" llama `activarPush()` **solo en el `onClick`** (R-PN-18, errores comunes 48); "Probar" llama `/api/push/probar`; "Desactivar en este dispositivo" → `unsubscribe()` + `/desuscribir` (R-PN-19). `denied`: explicar cómo habilitarlas en el navegador.
- [x] iPhone sin instalar → link a `/instalar` (R-PN-20, AC-PN-06).
- [x] Al cerrar sesión: `unsubscribe()` en el navegador y `/desuscribir` antes de `signOut` (si no, la siguiente persona en ese navegador recibe las notificaciones de la anterior).

### 4.6 Service worker
- [x] Manejadores `push` y `notificationclick` de patrones §14 en `src/sw.ts` (R-PN-17).
- [x] Ícono `badge-72.png` monocromo (silueta del logo en blanco sobre transparente) en `public/icons/`.

### 4.7 Pantallas de planes
- [x] `/g/:groupId/planes` (E1): `GET /api/g/:groupId/planes` con clave `qk.plans(groupId)`. Partición en el cliente: "¿Se hizo?" (`scheduled` con `startsAt < now`), "Próximos" (`scheduled` futuros, asc), "Pasados" (`done`/`cancelled`, desc, colapsado). Tiempo real ya cubierto por `useGroupSocket`.
- [x] `PlanTicket` (§7.18) con `planDate(startsAt, perfil.timezone)`.
- [x] Acciones de "¿Se hizo?" (R-PN-05):
  - "Convertir en recuerdo": leer los nodos del mapa (`qk.map`), calcular `placeNewNode(fechaLocal, nodos)`, llamar `POST …/convertir` y navegar a `/g/{id}/mapa?r={memoryId}` (AC-PN-04).
  - "Sí, sin recuerdo" → `status = 'done'`. "No se hizo" → `status = 'cancelled'`.
- [x] Nuevo / editar plan (E2): día y hora en la zona del perfil → `localToUtc` (patrones §8, errores comunes 37). Ayuda "Hora de {ciudad}" con la ciudad sacada de la zona (`America/Santiago` → "Santiago"). Chips de recordatorios con los 6 valores; por defecto 1 día y 1 hora (D-07). Item opcional de la lista del grupo. Banner de E2 si este dispositivo no tiene push activo.
- [x] `/g/:groupId/planes/:planId`: en móvil, pantalla de detalle/edición; en escritorio, la lista con el plan seleccionado en el panel derecho. Plan `done` con recuerdo: acceso "Ver el recuerdo" (R-PN-07). "Cancelar plan" (danger-soft, confirmación).
- [x] Papelera: agregar `plans` a la consulta y al filtro "Planes" (F5).
- [x] Barra inferior y lateral: habilitar "Planes".

### 4.8 Pruebas
- [x] Playwright: AC-PN-01, AC-PN-02, AC-PN-04 (UI + comprobación en base con `wrangler d1 execute --local`).
- [ ] Manual en dispositivos reales contra staging (anotar resultado y fecha en `docs/decisiones.md`): AC-PN-03 en Android; iPhone con la PWA instalada (iOS ≥ 16.4); AC-PN-06 en iPhone sin instalar; 3 dispositivos del mismo usuario reciben la misma notificación. *(Pendiente del dueño: T-76.)*

---

## Listo cuando
- [ ] Todas las casillas marcadas; `pnpm verify` y CI en verde.
- [ ] Demo: A crea un plan para dentro de 20 minutos con aviso de 15 min; B (en otro país simulado, zona distinta en su perfil) recibe en su teléfono el push con la hora en su zona; al pasar la hora, el plan aparece en "¿Se hizo?" y se convierte en recuerdo que aparece en el mapa.
- [x] `/admin/estado` muestra ticks cada 5 minutos con `ok = true` durante 24 h (AC-PL-04). *(Hecho el 2026-11-04 en staging: 288 ticks en 24 h, ver `docs/revision-mvp.md`.)*

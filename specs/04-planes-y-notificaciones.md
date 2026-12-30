# 04 · Planes y notificaciones

## Objetivo

Que el grupo agende cosas por hacer juntos (ver una peli, ir a un evento), reciba recordatorios en el celular y, cuando el plan se cumpla, lo convierta en un recuerdo del mapa.

## Alcance

**Incluye:** crear, editar, cancelar y borrar planes; recordatorios push; notificaciones de nuevo plan y de nuevos recuerdos; preferencias por usuario; suscripción push por dispositivo; guía de instalación en iPhone; convertir plan en recuerdo.

**No incluye:** planes recurrentes, confirmación de asistencia, integración con calendarios externos, recordatorios por correo, planes sin hora (D-06).

## Pantallas y rutas

Diseño de cada pantalla: `docs/diseno/pantallas.md` (sección E y F3–F4).

| Ruta | Pantalla |
|---|---|
| `/g/[groupId]/planes` | Próximos (orden ascendente) y Pasados (descendente, con los "por confirmar" arriba) |
| `/g/[groupId]/planes/[planId]` | Detalle del plan |
| `/ajustes#notificaciones` | Activar push en este dispositivo y preferencias |

## Reglas

### Planes
- **R-PN-01** Un plan tiene título (1–80), fecha y hora (D-06), item opcional de la lista del grupo, notas (≤ 2000) y recordatorios.
- **R-PN-02** La fecha y hora se ingresan en la zona horaria del perfil de quien crea el plan y se guardan en UTC (`starts_at`, milisegundos UTC). Cada integrante las ve en su zona horaria; si difiere de la de quien lo creó, se muestra también la hora original ("21:00 en Santiago").
- **R-PN-03** Recordatorios: lista de anticipaciones elegidas de {15 min, 1 h, 3 h, 1 día, 2 días, 1 semana}, por defecto 1 día y 1 hora (D-07). Aplican a todos los integrantes.
- **R-PN-04** Cualquier integrante puede editar, cancelar o borrar (borrado suave) cualquier plan del grupo.
- **R-PN-05** Un plan cuya hora ya pasó y sigue `scheduled` aparece como "¿Se hizo?" con tres acciones: *Convertir en recuerdo*, *Marcar como hecho* (sin recuerdo) y *No se hizo* (pasa a `cancelled`).
- **R-PN-06** *Convertir en recuerdo* crea un recuerdo con el título del plan, fecha local del plan (precisión día), las notas como texto, el item como vínculo y posición automática (R-MR-10); marca el plan `done` con `memory_id` y abre el recuerdo para agregar fotos. Solo se puede convertir una vez.
- **R-PN-07** Un plan `done` con recuerdo muestra un acceso directo a ese recuerdo.

### Recordatorios
- **R-PN-08** Por cada plan `scheduled` no borrado, existe una fila en `plan_reminders` por cada integrante activo y cada anticipación cuya hora (`starts_at - offset`) sea futura.
- **R-PN-09** Al cambiar `starts_at` o `reminder_offsets`: se marcan `skipped_at` los recordatorios no enviados que ya no corresponden y se crean los nuevos (en el mismo batch de `savePlan`). Los ya enviados no se tocan.
- **R-PN-10** Al cancelar, marcar como hecho o borrar un plan: se marcan `skipped_at` todos sus recordatorios pendientes. Al restaurarlo desde la papelera, se regeneran los futuros.
- **R-PN-11** Al unirse un integrante, se crean sus recordatorios para planes futuros del grupo. Al salir o desactivar la cuenta, sus pendientes se omiten al momento de procesarse (no se borran).
- **R-PN-12** El tick (cada 5 minutos) pasa al outbox los recordatorios con `remind_at <= now()` cuya hora del plan aún no pasó, respetando la preferencia `notify_plan_reminders`. Si el tick se atrasa y el plan ya empezó, el recordatorio se marca `skipped_at`. Precisión esperada: hasta 5 minutos de atraso.
- **R-PN-13** Texto del recordatorio: título "{Título del plan}", cuerpo "{Grupo} · hoy a las 21:00" (o "mañana a las…", o fecha completa), en la zona horaria del destinatario. `tag = plan:{id}` para que un recordatorio nuevo reemplace al anterior en el celular.

### Otras notificaciones
- **R-PN-14** Nuevo plan: los demás integrantes con `notify_plan_created` reciben "{Nombre} propuso: {título}" con fecha.
- **R-PN-15** Nuevo recuerdo: los demás integrantes con `notify_memory_activity` (apagada por defecto) reciben "{Nombre} agregó un recuerdo: {título}".
- **R-PN-16** Nunca se notifica a quien hizo la acción ni a cuentas desactivadas.
- **R-PN-17** Tocar una notificación abre la app en la URL del outbox (`/g/{id}/planes/{planId}` o `/g/{id}/mapa?r={memoryId}`); si la app ya está abierta, enfoca esa ventana y navega.

### Push
- **R-PN-18** La suscripción se pide **solo** tras una acción del usuario (botón "Activar notificaciones en este dispositivo"), nunca al cargar la página.
- **R-PN-19** Cada dispositivo tiene su propia suscripción (`endpoint` único). Se puede desactivar por dispositivo en ajustes.
- **R-PN-20** En iPhone/iPad con Safari sin la app instalada, el botón se reemplaza por una guía de instalación ("Compartir → Agregar a pantalla de inicio") porque Web Push requiere la PWA instalada (iOS 16.4 o superior).
- **R-PN-21** Si el servicio de push responde 404 o 410, la suscripción se marca `disabled_at`. Otros errores incrementan `attempts`; tras 5 intentos fallidos la notificación queda con `last_error` y no se reintenta.
- **R-PN-22** El envío usa Web Push con claves VAPID y cifrado `aes128gcm` hecho con Web Crypto en el Worker (librería elegida en la Fase 0); `TTL` de 4 horas para recordatorios, 24 h para el resto; urgencia `high` para recordatorios.

## Contratos

### Servicios

```ts
savePlan(actor, {groupId, planId?, title, startsAt, groupItemId?, notes?, reminderOffsets, status?, deleted?}): planId
  // requireMember. En un batch:
  //   - inserta o actualiza plans (+ activity_log);
  //   - marca skipped_at los recordatorios no enviados que ya no corresponden (R-PN-09/10);
  //   - INSERT … SELECT de los recordatorios nuevos: integrantes activos × json_each(reminder_offsets)
  //     con remind_at futuro, ON CONFLICT DO NOTHING (R-PN-08);
  //   - en un alta, outbox de "nuevo plan" para los demás integrantes con la preferencia activa (R-PN-14, R-PN-16).
  // Después: change de plans al GroupRoom.

convertPlanToMemory(actor, {groupId, planId, posX, posY}): memoryId
  // requireMember; el cliente calcula la posición con R-MR-10 y la envía.
  // El servicio genera el id del recuerdo nuevo (:mid). En un batch:
  //   1. INSERT INTO memories SELECT … FROM plans WHERE id = ? AND group_id = ? AND memory_id IS NULL AND deleted_at IS NULL
  //   2. INSERT de memory_links (si hay item) SELECT … WHERE EXISTS (memories con id = :mid)
  //   3. UPDATE plans SET status = 'done', memory_id = :mid WHERE id = ? AND memory_id IS NULL
  //      AND EXISTS (memories con id = :mid)
  // Si el recuerdo :mid no quedó creado, el plan ya estaba convertido: error 'already_converted'.

claimDueReminders(env, {limit = 100}): number                     // solo el tick
  // 1. UPDATE plan_reminders SET claimed_at = now WHERE id IN (SELECT … vencidos, sin reclamar
  //    o con reclamo de más de 10 min, LIMIT ?) RETURNING …
  // 2. En JS: descarta (skipped_at) planes ya empezados, integrantes inactivos y preferencias apagadas
  //    (R-PN-11/12/16) y arma título y cuerpo en la zona horaria de cada destinatario (R-PN-13).
  // 3. Un batch: INSERT en notification_outbox + sent_at / skipped_at de esos recordatorios.

claimOutbox(env, {limit = 40}): Outbox[]                          // solo el tick
  // UPDATE notification_outbox SET claimed_at = now, attempts = attempts + 1
  // WHERE id IN (SELECT … sent_at IS NULL AND attempts < 5 AND (claimed_at IS NULL OR claimed_at < now - 10 min) LIMIT ?)
  // RETURNING *
```

### Rutas HTTP

| Método y ruta | Cuerpo | Respuesta |
|---|---|---|
| `GET /api/g/:groupId/planes` | — | próximos y pasados |
| `GET /api/g/:groupId/planes/:planId` | — | detalle |
| `POST /api/g/:groupId/planes` | `{title, startsAt, groupItemId?, notes?, reminderOffsets}` | `{planId}` (`savePlan`) |
| `PATCH /api/g/:groupId/planes/:planId` | campos editables, `{status}` o `{deleted: boolean}` | `204` (`savePlan`) |
| `POST /api/g/:groupId/planes/:planId/convertir` | `{posX, posY}` | `{memoryId}` |
| `POST /api/push/suscribir` | `{endpoint, keys: {p256dh, auth}}` | `204` (upsert por endpoint, reactiva si estaba deshabilitada) |
| `POST /api/push/desuscribir` | `{endpoint}` | `204` (marca `disabled_at`) |
| `POST /api/push/probar` | — | `204` (envía "Las notificaciones funcionan" a los dispositivos del usuario) |

El envío desde el tick está en 05-plataforma.

### Service worker

- Evento `push`: muestra la notificación con `title`, `body`, `tag`, ícono de la app y `data.url`.
- Evento `notificationclick`: busca una ventana abierta de la app y navega a `data.url`; si no hay, abre una nueva.

## Casos borde

- Plan creado para dentro de 30 minutos con recordatorio de 1 hora: ese recordatorio no se crea (ya pasó); se envía el de 15 min si está elegido.
- Integrante en otra zona horaria: el recordatorio "1 día antes" es relativo al instante del plan, no al calendario local.
- Cambio de horario de verano: no afecta porque todo se calcula en UTC.
- El mismo usuario tiene la app en 3 dispositivos: recibe la notificación en los 3.
- Tick caído varias horas: al volver, los recordatorios de planes ya empezados se omiten (no se envía spam atrasado).

## Criterios de aceptación

- **AC-PN-01** *Dado* un plan creado para mañana 21:00 con recordatorios por defecto, *entonces* existen 2 recordatorios por integrante activo con las horas correctas en UTC.
- **AC-PN-02** *Dado* un plan al que se le cambia la hora, *entonces* los recordatorios pendientes anteriores quedan omitidos y se crean los nuevos.
- **AC-PN-03** *Dado* un integrante con push activado en Android, *cuando* llega la hora de un recordatorio, *entonces* recibe la notificación en menos de 6 minutos y al tocarla se abre el plan.
- **AC-PN-04** *Dado* un plan pasado sin confirmar, *cuando* un integrante elige *Convertir en recuerdo*, *entonces* se crea el recuerdo con título, fecha e item vinculado, aparece en el mapa de todos y el plan queda como hecho.
- **AC-PN-05** *Dado* un integrante con `notify_plan_created` apagado, *cuando* otro crea un plan, *entonces* no recibe esa notificación pero sí los recordatorios.
- **AC-PN-06** *Dado* un iPhone con Safari sin la app instalada, *cuando* abre ajustes de notificaciones, *entonces* ve la guía de instalación en lugar del botón de activar.
- **AC-PN-07** *Dado* una suscripción que responde 410, *entonces* queda deshabilitada y no se vuelve a intentar.

## Pruebas obligatorias

- Servicios (Vitest en Workers): generación y regeneración de recordatorios (R-PN-08 a R-PN-11); `claimDueReminders` omite planes ya empezados, integrantes inactivos y preferencias apagadas; no hay doble envío con dos ticks en paralelo (AC-PL-03); `convertPlanToMemory` dos veces en paralelo crea un solo recuerdo.
- Unitarias: textos de recordatorio por zona horaria (R-PN-13); manejo de respuestas del servicio push (R-PN-21).
- E2E: AC-PN-01, AC-PN-02, AC-PN-04 (el envío real de push se prueba manualmente en dispositivo).

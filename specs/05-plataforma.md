# 05 · Plataforma

Aspectos transversales: estructura del proyecto, PWA, tareas programadas, almacenamiento de archivos, tiempo real, navegación, pruebas, variables de entorno y despliegue. Todo corre en **Cloudflare, plan gratis** (D-13, D-16). Razones y alternativas en `docs/plan-cloudflare.md`.

## 1. Stack y versiones

| Pieza | Elección |
|---|---|
| Frontend | SPA con React 19 + Vite + React Router (modo SPA), TypeScript `strict` (D-17) |
| Estilos | Tailwind CSS v4 (`@tailwindcss/vite`) con los tokens de `docs/diseno/tokens.css` + componentes propios (Radix UI para diálogos, menús y selects accesibles) |
| Fuentes | Fontsource autoalojadas: Fredoka (títulos), Nunito (texto), DM Serif Display itálica (palabra destacada) |
| API | Hono en un Cloudflare Worker |
| Base de datos | Cloudflare D1 (SQLite) con Drizzle ORM; migraciones con Wrangler |
| Auth | Better Auth sobre D1, correo + contraseña, hash PBKDF2 con Web Crypto (D-14) |
| Correo | Ninguno por ahora: registro con lista cerrada y enlaces de contraseña generados por el administrador (D-19). Cloudflare Email Sending queda para cuando haya dominio propio (`docs/mejoras.md`) |
| Tiempo real | Durable Object `GroupRoom` con WebSocket Hibernation |
| Archivos | Cloudflare R2; URLs firmadas con `aws4fetch` |
| Programador | Cron Trigger del mismo Worker |
| Push | Librería de Web Push sobre Web Crypto (se elige en la Fase 0, `docs/decisiones.md`) |
| Validación | Zod en todo input de formularios, rutas y respuestas externas; esquemas compartidos en `shared/` |
| Estado de servidor en cliente | TanStack Query |
| Mapa | `@xyflow/react` (React Flow) |
| PWA | Serwist con `@serwist/vite` |
| Pruebas | Vitest (jsdom para la SPA, `@cloudflare/vitest-plugin` para el Worker), MSW, Playwright |
| Gestor de paquetes | pnpm |

## 2. Estructura del repositorio

```
/
├─ src/                      # SPA
│  ├─ routes/                # (auth)/, (app)/inicio, biblioteca, item/$id, ajustes, g/$groupId/…, invitar/$code, instalar, offline, admin/estado, dev/ui
│  ├─ features/<modulo>/     # components/, hooks/, queries.ts
│  ├─ components/ui/         # sistema visual
│  ├─ lib/                   # api.ts, realtime.ts, fechas.ts, notas.ts, errors.ts
│  └─ sw.ts                  # service worker
├─ worker/
│  ├─ src/index.ts           # fetch (Hono), scheduled y export de GroupRoom
│  ├─ src/routes/            # rutas HTTP por módulo
│  ├─ src/services/          # operaciones de varias tablas (antes RPC)
│  ├─ src/data/              # única capa con acceso a D1 (guardas + consultas)
│  ├─ src/db/schema.ts       # esquema Drizzle
│  ├─ src/auth.ts            # Better Auth
│  ├─ src/realtime/GroupRoom.ts
│  ├─ src/lib/               # r2.ts, tmdb.ts, igdb.ts, push.ts, email.ts
│  ├─ migrations/            # SQL versionado (NNNN_descripcion.sql)
│  ├─ seed.sql               # datos de desarrollo
│  └─ test/                  # Vitest en el runtime de Workers
├─ shared/                   # enums, esquemas Zod, tipos de la API y códigos de error
├─ scripts/                  # reactivate-user.ts, report-orphans.ts, seed-grande.ts
├─ tests/e2e/                # Playwright
├─ wrangler.jsonc            # bindings y entornos
├─ specs/  docs/
```

Los tipos de la base salen del esquema Drizzle (no se generan con un comando aparte). Los tipos de la API se comparten con la SPA mediante `shared/` y el cliente RPC de Hono (`hc<AppType>`).

## 3. Navegación y diseño responsivo

- **R-PL-01** Móvil primero. Ancho mínimo soportado 360 px.
- **R-PL-02** En móvil (< 1024 px): barra inferior flotante con *Mapa*, *Catálogo*, *Planes* y *Más*. *Más* lleva a Mi biblioteca, Actividad, Papelera, Ajustes del grupo e Instalar la app. El selector de grupo es la píldora con avatares arriba a la izquierda.
- **R-PL-03** En escritorio (≥ 1024 px): barra lateral azul de 290 px con logo, selector de grupo, secciones (Mapa, Catálogo, Planes, Actividad), accesos (Mi biblioteca, Papelera, Ajustes del grupo) y la tarjeta de la cuenta abajo. Los detalles se abren en un panel a la derecha (recuerdo, ficha, plan) y los formularios largos en un diálogo centrado.
- **R-PL-04** Solo modo claro en el MVP (D-11). `color-scheme: light` en `<html>`; todos los colores salen de las variables definidas en `docs/diseno/tokens.css`, nunca valores sueltos en componentes.
- **R-PL-05** Accesibilidad: contraste AA, navegación por teclado en formularios y listas, etiquetas en botones con ícono. El mapa ofrece además una vista de lista de recuerdos ordenada por fecha como alternativa accesible.

### Sesión y redirecciones

- La SPA se sirve con **Workers Static Assets** (`not_found_handling: "single-page-application"`). Las rutas `/api/*` y `/ws/*` pasan primero por el Worker (`run_worker_first`).
- Las rutas protegidas tienen un *loader* de React Router que pide `GET /api/me` (con caché de TanStack Query): sin sesión → `/entrar?next=...`; cuenta desactivada → `/cuenta-desactivada`.
- **La seguridad nunca depende de la SPA.** Cada ruta de la API vuelve a validar la sesión y los permisos (spec 00 §4).

## 4. PWA

- **R-PL-06** Manifest con nombre, nombre corto, íconos (192, 512, maskable), `display: standalone`, `start_url: /inicio`, colores de tema.
- **R-PL-07** El service worker precachea el shell de la app y, sin conexión, muestra una página que solo informa que no hay conexión. No hay lectura ni edición offline en el MVP. `/api/*` y `/ws/*` nunca se cachean.
- **R-PL-08** Banner de instalación propio en Android/escritorio (evento `beforeinstallprompt`) y guía en iOS (R-PN-20), descartable y que no reaparece en 30 días.
- **R-PL-09** Al publicar una versión nueva, la app muestra "Hay una actualización" con botón para recargar.

## 5. Tareas programadas (tick)

### Componentes

- **Cron Trigger** `*/5 * * * *` en el mismo Worker: `scheduled(controller, env, ctx)`.
- **Ruta interna** `POST /internal/push/:outboxId`: envía una notificación. Solo se llama por el service binding `SELF`.

### Comportamiento del tick

El plan gratis limita la CPU a 10 ms por invocación y a 50 subrequests. Cifrar un push cuesta CPU, así que el tick **reparte** el envío.

1. Inserta `cron_runs` (inicio).
2. `claimDueReminders(100)` (T-77): reclama recordatorios vencidos, aplica R-PN-11/12/16, arma los textos (R-PN-13) y los pasa al outbox. Libera reclamos de más de 10 minutos sin `sent_at`.
3. `claimOutbox(40)`: reclama hasta 40 notificaciones (`attempts < 5`) e incrementa `attempts`.
4. Por cada una, `ctx.waitUntil(env.SELF.fetch("https://interno/internal/push/{id}", {headers: {Authorization: "Bearer " + TICK_SECRET}}))`. Cada envío corre en **su propia invocación** con su propio presupuesto de CPU.
5. La ruta interna envía a todas las suscripciones activas del destinatario, marca `sent_at` o registra `last_error`, y actualiza `push_subscriptions.last_used_at` y `disabled_at` (R-PN-21).
6. Purgas técnicas una vez al día (primer tick después de las 04:00 UTC): `cron_runs` > 90 días, `api_rate_limits` > 1 día.
7. Cierra `cron_runs` con `ok` y `stats` `{reminders, queued, ms}`. Los envíos dejan su resultado en el outbox.

Lo que no quepa en un tick sale en el siguiente (5 minutos después).

- **R-PL-10** El tick es idempotente: dos ticks simultáneos no envían duplicados. Los reclamos son `UPDATE … WHERE id IN (SELECT … LIMIT ?) AND claimed_at IS NULL RETURNING`; D1 tiene un solo escritor, así que ninguna fila se reclama dos veces.
- **R-PL-11** `/internal/*` rechaza con `401` toda petición sin el secreto correcto (comparación de tiempo constante) y no hace nada más.
- **R-PL-12** Página interna `/admin/estado` (solo correos en `ADMIN_EMAILS`) con los últimos 50 `cron_runs`, outbox pendiente, tamaño de la base D1 y uso aproximado de R2.

## 6. Archivos en R2

- **R-PL-13** Un bucket privado por entorno. Estructura de claves:
  - `avatars/{userId}/{uuid}.webp`
  - `groups/{groupId}/memories/{memoryId}/{photoId}.webp` y `..._thumb.webp`
  - `covers/{userId}/{uuid}.webp` (portadas propias del catálogo)
  - `backups/d1/{fecha}.sql` (exportación semanal, R-PL-27)
- **R-PL-14** Subida: la ruta valida sesión y permiso, valida `contentType = image/webp` y tamaño declarado, y firma con `aws4fetch` un `PUT` de 10 minutos con `Content-Type` y `Content-Length` fijados. El navegador sube directo a R2.
- **R-PL-15** Lectura: avatares y portadas se sirven con URLs firmadas por 24 h; fotos de recuerdos por 1 h (R-MR-17). El cliente cachea URLs firmadas hasta 5 minutos antes de su vencimiento. Las imágenes **no** pasan por el Worker (cuidar los 100.000 requests diarios del plan gratis).
- **R-PL-16** CORS del bucket: solo el origen de producción, el de staging y `http://localhost:5173`; métodos `PUT` y `GET`.
- **R-PL-17** Objetos huérfanos (subidos sin fila en la base): se aceptan. Un script opcional `scripts/report-orphans.ts` los lista sin borrarlos.

## 7. Tiempo real (`GroupRoom`)

- **R-PL-18** Un Durable Object por grupo (`env.GROUP_ROOM.idFromName(groupId)`). El cliente abre un solo WebSocket por grupo activo: `GET /ws/g/:groupId`.
  - El Worker valida sesión y `requireMember` **antes** de pasar el upgrade al DO y adjunta `{userId, displayName, color}` al socket (`serializeAttachment`).
  - Mensajes del servidor: `change {table, id, op}`, `signal {kind: 'rating_changed', catalogItemId}`, `presence {users: [...]}`, `drag {userId, memoryId, x, y}`, `drop {userId, memoryId}`.
  - Mensajes del cliente: `drag` (el DO descarta más de 20/s por socket) y `drop`. Cualquier otro mensaje se ignora.
  - Los servicios avisan al DO con su método RPC `notify(event)` después de confirmar el batch.
  - `kick(userId)`: cierra los sockets de un usuario (salir, ser quitado, desactivar la cuenta).
- **R-PL-19** Los cambios recibidos actualizan o invalidan la caché de TanStack Query; no se recarga la página.
- **R-PL-20** Al reconectar (con reintento exponencial) se invalidan las consultas del grupo activo. Al volver de segundo plano también, salvo que el socket siga abierto y hayan pasado menos de 10 minutos: los cambios ya llegaron por el socket (T-100, cupo de lecturas de D1). La lista del catálogo se pone al día item por item: ante un cambio de `group_items` o una nota, se pide solo ese item (`?groupItemId=`).
- **R-PL-21** Al cambiar de grupo se cierra el socket del grupo anterior.

## 8. Actividad del grupo

- **R-PL-22** Pantalla "Actividad" (`/g/[id]/actividad`, textos de cada acción en `docs/diseno/pantallas.md` F6): últimas 100 acciones del grupo con avatar, texto ("Ana agregó el recuerdo *Viaje a Pucón*") y hora relativa, con enlace al elemento si sigue activo. Paginada hacia atrás.

## 9. Errores y mensajes

- **R-PL-23** Los servicios lanzan `AppError` con códigos conocidos (`invite_invalid:*`, `group_full`, `not_member`, …). La API responde `{error: "codigo"}` con el estado HTTP que corresponda. La SPA los traduce a español en un único mapa (`src/lib/errors.ts`, códigos en `shared/errors.ts`).
- **R-PL-24** Acciones de guardado muestran estado (guardando, guardado, error con *Reintentar*). Las acciones rápidas (cambiar estado, evaluar, mover nodo) son optimistas con reversión si fallan.

## 10. Pruebas y calidad

| Nivel | Herramienta | Qué cubre |
|---|---|---|
| Acceso y servicios | Vitest + `@cloudflare/vitest-plugin` (D1, R2 y DO reales en Miniflare) | Guardas, servicios, triggers SQLite, pruebas DB-T* y las "obligatorias" de cada módulo |
| Unitarias | Vitest (jsdom) | Lógica pura: fechas, normalizadores, ubicación de nodos, compresión, textos |
| Integración de APIs externas | Vitest + MSW | Rutas `/api/catalogo/*` con respuestas simuladas |
| Extremo a extremo | Playwright | Criterios de aceptación marcados como E2E, contra `wrangler dev` con D1 local |

- **R-PL-25** CI en GitHub Actions en cada PR: `typecheck`, `lint`, `vitest` (SPA y Worker), build y `playwright` (Chromium y WebKit móvil). Falla si el Worker comprimido supera 2,5 MB.
- **R-PL-26** Ningún PR se fusiona con pruebas fallando ni con una tabla nueva sin guardas, fila en la matriz de permisos y pruebas de acceso.

## 11. Variables, secretos y bindings

**Bindings** (en `wrangler.jsonc`, por entorno):

| Binding | Tipo | Uso |
|---|---|---|
| `ASSETS` | Static Assets | La SPA compilada (`dist/`) |
| `DB` | D1 | Base de datos |
| `BUCKET` | R2 | Comprobar que una subida existe (`head`), respaldos y scripts. Las fotos se suben y descargan con URLs firmadas, nunca a través del Worker |
| `GROUP_ROOM` | Durable Object (SQLite) | Tiempo real |
| `SELF` | Service binding al propio Worker | Envío de push por invocación |
| `EMAIL` | `send_email` | Sin uso mientras no haya dominio (D-19); se mantiene para no tocar los bindings al activarlo |

**Variables** (`vars`) y **secretos** (`wrangler secret put`; en local, `.dev.vars`):

| Nombre | Tipo | Uso |
|---|---|---|
| `APP_URL` | var | Links de invitación y de restablecer contraseña |
| `ENVIRONMENT` | var | `development` / `staging` / `production` |
| `EMAIL_FROM` | var | Remitente de los correos (sin uso, D-19) |
| `ADMIN_EMAILS` | var | Acceso a `/admin/estado` |
| `ALLOWED_EMAILS` | secreto | Correos que pueden registrarse, separados por coma; acepta `*@dominio` (R-CG-03). Es secreto para no dejar correos personales en el repo |
| `BETTER_AUTH_SECRET` | secreto | Firma de sesiones |
| `TMDB_API_TOKEN` | secreto | Token de lectura v4 |
| `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` | secreto | IGDB |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | secreto / var | Firmas S3 con `aws4fetch` |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | var (pública) / secreto | Web Push |
| `TICK_SECRET` | secreto | Autenticación de `/internal/*` |
| `VITE_VAPID_PUBLIC_KEY` | build de la SPA | Única variable que llega al navegador |

En la SPA solo existen variables `VITE_*`, y solo valores públicos. `.dev.vars.example` lista todos los secretos sin valores.

## 12. Despliegue

- **Entornos:** `development` (local, Miniflare), `staging` y `production`, cada uno con su base D1, bucket R2 y secretos. Nunca se apunta local ni staging a producción.
- **Deploy:** `pnpm deploy:staging` en cada fusión a `main` (GitHub Actions); `pnpm deploy:production` manual o por tag. Cada deploy: build de la SPA → `wrangler d1 migrations apply DB --remote --env <entorno>` → `wrangler deploy --env <entorno>`.
- **Migraciones:** solo hacia adelante y compatibles con la versión anterior del Worker (primero se agrega, después se usa).
- **Dominio:** ninguno por ahora (D-18, D-19). Cada entorno vive en su subdominio de `workers.dev`: staging en `silklink-staging.ejemplo.workers.dev` y producción en `silklink.ejemplo.workers.dev`. Un dominio propio con Custom Domain y Email Sending queda en `docs/mejoras.md`.
- **R-PL-27** Respaldos: D1 Time Travel para restauraciones recientes + exportación semanal (`wrangler d1 export`) a `backups/d1/` en R2 desde CI.

## Criterios de aceptación

- **AC-PL-01** La app se puede instalar en Android (Chrome) y en iPhone (Safari → Agregar a inicio) y abre en modo standalone en `/inicio`.
- **AC-PL-02** Una petición a `/internal/push/:id` sin el secreto correcto recibe `401` y no cambia ninguna fila.
- **AC-PL-03** Dos ticks simultáneos con notificaciones pendientes no generan envíos duplicados.
- **AC-PL-04** Con el Worker desplegado, `cron_runs` registra una ejecución cada 5 minutos (±2) durante 24 horas.
- **AC-PL-05** Un usuario que no es integrante no puede obtener URLs firmadas de fotos ni de subida para un grupo ajeno (`403`).
- **AC-PL-06** La app es usable a 360 px de ancho sin desplazamiento horizontal en todas las pantallas.
- **AC-PL-07** Un usuario que no es integrante no puede abrir el WebSocket de un grupo ajeno (`403`), y un integrante que sale pierde su socket en menos de 2 s.

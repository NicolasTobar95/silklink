# Fase 1 · Cuentas y grupos

**Objetivo:** una persona de la lista `ALLOWED_EMAILS` puede registrarse, entrar, crear un grupo, invitar a otra persona por código o link, cambiar de grupo, salir, ser quitada y desactivar su cuenta. Al terminar existe el "cascarón" de la app (barra inferior en móvil, barra lateral en escritorio) con las secciones vacías.

**Prerrequisito:** Fase 0 completa (`pnpm verify` y CI en verde, tick escribiendo en `cron_runs`, prueba de límites aprobada).

**Spec:** `specs/01-cuentas-y-grupos.md` completo; `specs/00` §3.2, §4, §5 (filas de cuentas y grupos), §6 (servicios CG), §9 DB-T01..T04, T08, T09; `specs/05` §3, §7, §9.

**Diseño:** `docs/diseno/pantallas.md` A1–A5, B1–B2, F1–F4 y G. Mockups `EntrarMovilB`, `EntrarEscritorioB`, `RegistroMovilB`, `VerificarMovilB` (solo como patrón de A4 y A5), `InicioMovilB`, `InicioEscritorioB`, `InvitacionMovilB`, `MasMovilB`, `AjustesGrupoMovilB`, `AjustesGrupoEscritorioB`, `AjustesCuentaMovilB`, `AjustesCuentaEscritorioB`, `InstalarMovilB`.

**Patrones a usar:** `patrones.md` §1.4–1.5 (rutas), §2 (errores), §4 (auth), §5.1–5.2 (guardas y marca de operación), §6 (pruebas de acceso), §7 (cliente y `GroupRoom`), §10 (subida de avatar).

---

## Tareas

### 1.1 Datos y servicios de grupos (`worker/src/data/grupos.ts`, `invites.ts`, `members.ts` + `worker/src/services/grupos.ts`)
No hace falta migración nueva: las tablas son de `0002_grupos.sql`. Cada función de `data/` empieza con su guarda (`requireActiveUser`, `requireMember` o `requireOwner`) y hace todas sus escrituras en un solo `db.batch`, incluido `activity_log` (`member.joined`, `member.left`, `member.removed`, `group.renamed`, `group.archived`; textos en `pantallas.md` F6).

- [x] `createGroup(actor, {name, kind})`
  - Zod: nombre recortado 1–50 (`invalid_input`).
  - Batch: inserta `groups`, `group_members` con rol `owner` y `joined_at = now`, actualiza `profiles.last_group_id`.
- [x] `createInvite(actor, {groupId, maxUses?, expiresInDays?})`
  - `requireMember`.
  - Defaults: pareja → 1 uso; grupo → 10 usos; vence en 7 días (R-CG-15).
  - Límites en grupo: 1–20 usos, 1–30 días. En pareja `max_uses` es siempre 1 (ignora lo que venga).
  - Si el grupo ya está completo (integrantes activos = capacidad): `group_full`.
  - Código: 8 caracteres de `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` con `crypto.getRandomValues` (no `Math.random()`), sin sesgo (descartar bytes ≥ 224 o usar rechazo). Reintenta si choca con el índice único (máx. 5 intentos).
- [x] `revokeInvite(actor, {inviteId})`: `requireMember` del grupo de la invitación (`groupOf`); marca `revoked_at`.
- [x] `invitePreview(actor | null, {code})`
  - Ruta sin `requireActor`: funciona para anónimos.
  - Siempre devuelve `{status: "valid" | "expired" | "revoked" | "used_up" | "full" | "archived" | "not_found"}`.
  - Solo si hay sesión y la invitación es válida agrega `groupName`, `groupKind`, `inviterName` y `alreadyMember` (R-CG-17). Para anónimos, nunca datos del grupo.
  - Normaliza el código: mayúsculas, sin espacios ni guiones.
- [x] `acceptInvite(actor, {code})`: copiar `redeemInvite` de patrones §5.2 **sin simplificar** la marca de operación. Incluye en el mismo batch la actualización de `last_group_id` y el `activity_log`. Errores: `invite_invalid:not_found|expired|revoked|used_up|full|archived`, `group_full`. (Los recordatorios de planes futuros se agregan en la Fase 4; dejar `TODO(fase-4)` y casilla en esa guía.)
- [x] `leaveGroup(actor, {groupId})` (R-CG-23)
  - Un solo batch, en este orden (el índice único de DB-T08 no admite dos owners ni por un instante):
    1. si es owner, bajar su rol a `member`;
    2. marcar `left_at` en su membresía;
    3. subir a `owner` al integrante activo de menor `joined_at` (empate: menor `user_id`), si existe: `UPDATE … WHERE (group_id, user_id) = (SELECT … ORDER BY joined_at, user_id LIMIT 1)`;
    4. si no quedan integrantes activos, archivar el grupo (`UPDATE groups SET archived_at = ? WHERE id = ? AND NOT EXISTS (…)`);
    5. si `profiles.last_group_id` apuntaba a ese grupo, ponerlo en `null`.
  - Después: `room(groupId).kick(userId)` y `notify({table: "group_members", …})`.
- [x] `removeMember(actor, {groupId, userId})` (R-CG-24): `requireOwner`; no a sí mismo (`invalid_input`); mismo efecto que salir para la persona quitada (sin traspaso de owner, porque no es owner).
- [x] `archiveGroup(actor, {groupId})` (R-CG-13): `requireOwner`; marca `archived_at`; `kick` a todos.
- [x] Rutas de spec 01 "Rutas HTTP" en `worker/src/routes/grupos.ts`, con el middleware `memberOf("groupId")` montado en `/api/g/:groupId/*` antes de los validadores (patrones §6.3).

**Pruebas** (`worker/test/acceso/grupos.test.ts` y `worker/test/servicios/invitaciones.test.ts`):
- [x] `createGroup` deja exactamente un owner y actualiza `last_group_id`.
- [x] `createInvite` en pareja da 1 uso y 7 días; en grupo respeta límites; código cumple `^[A-HJ-NP-Z2-9]{8}$`.
- [x] `acceptInvite`: válida, vencida, revocada, sin usos, grupo archivado, grupo lleno (AC-CG-05), ya integrante sin consumir uso (R-CG-19), reingreso consumiendo uso (R-CG-20).
- [x] `acceptInvite` lanzado dos veces en paralelo (`Promise.all`) por dos usuarios sobre la última plaza de una pareja: entra uno, el otro recibe `group_full`, `uses` sube en 1.
- [x] `invitePreview` sin sesión no devuelve `groupName`.
- [x] `leaveGroup` del owner con 3 integrantes traspasa al más antiguo (AC-CG-07); el único integrante archiva.
- [x] `removeMember` por no owner falla (`not_owner`); el quitado recibe `403` en `GET /api/g/:id` (DB-T02).
- [x] DB-T01 para todas las rutas de grupo de esta fase y DB-T09 (barrido) en verde.

**Verificado (1.1):** `worker/test/acceso/grupos.test.ts` y `worker/test/servicios/invitaciones.test.ts` (27 pruebas) en verde con `pnpm verify`, incluido el canje en paralelo de la última plaza. Apareció un error de la migración 0001: D1 rechaza el `GLOB` de ocho clases del código de invitación, así que ninguna invitación se podía guardar; lo corrige `0003_invites_code_check.sql` (T-34).

### 1.2 Acceso (`src/routes/(auth)/`)
Pantallas A1, A2, A4 y A5 de `pantallas.md` (A3 se eliminó, D-19). Formularios con Zod en `shared/schemas/cuentas.ts`, compartidos entre la SPA y el Worker. No se envían correos.

- [x] `worker/src/auth.ts`, sin correos (D-19):
  - `requireEmailVerification: false`; quitar `emailVerification` y `sendResetPassword` (el import de `lib/email` y `lib/plantillas` deja de usarse; los archivos quedan para `docs/mejoras.md`). `autoSignIn` al registrarse queda activo (es el valor por defecto; **verificar**).
  - Lista cerrada (R-CG-03): helper `emailPermitido(lista, correo)` en `worker/src/lib/acceso.ts` (entradas separadas por coma, recortadas, sin distinguir mayúsculas; `*@dominio` acepta todo el dominio; lista vacía = nadie). Se aplica en `databaseHooks.user.create.before`, que lanza `APIError` con `registration_closed` para que no se cree ni `user` ni `account` (**verificar** que Better Auth no deje filas a medias). Agregar `registration_closed` a `shared/errors.ts` y a `src/lib/errors.ts` con el texto de A2.
  - `ALLOWED_EMAILS` en `.dev.vars.example` (`*@silklink.test`), en `.dev.vars`, en `worker-configuration.d.ts` (`pnpm types:worker`) y en el paso "Secretos locales de prueba" de `ci.yml` y `deploy.yml`. En staging: `wrangler secret put ALLOWED_EMAILS --env staging` con los correos reales (lo carga el dueño; **pendiente**).

- [x] `/registro` (A2): nombre (1–40), correo, contraseña (≥ 8, una letra y un número; mostrar la regla bajo el campo). `authClient.signUp.email({ name, email, password, timezone, callbackURL })` con `timezone = Intl.DateTimeFormat().resolvedOptions().timeZone` (R-CG-02) y Al terminar, ya con sesión, ir a `next` validado si venía de una invitación, o a `/inicio` (R-CG-18). `registration_closed` → banner de A2.
- [x] `/entrar` (A1): `authClient.signIn.email({ email, password })`. Errores:
  - credenciales inválidas → "Correo o contraseña incorrectos" (R-CG-04);
  - cuenta desactivada (el hook rechazó la sesión) → `/cuenta-desactivada`;
  - Tras entrar, ir a `next` (validado: empieza con `/` y no con `//`) o `/inicio`.
- [x] `/recuperar` (A4): pantalla estática, sin formulario.
- [x] `/restablecer?token=…` (A4): `authClient.resetPassword({ newPassword, token })` y luego `/entrar` con toast "Listo, ya puedes entrar." Token inválido, vencido o usado → banner de A4. (**Verificar** el nombre exacto del método en la versión instalada de Better Auth.)
- [x] `scripts/enlace-restablecer.ts <email> --env <entorno>` (R-CG-05), primer script de administración (`reactivate-user.ts`, §1.6, reutiliza su esqueleto):
  - Valida el correo con Zod; busca el `user.id` con `wrangler d1 execute DB --remote --env … --json`; si no existe, lo dice y termina con código 1.
  - Genera un token de 32 bytes aleatorios (`crypto.getRandomValues`, base64url) e inserta en `verification` la fila que Better Auth espera para un restablecimiento: `identifier = "reset-password:{token}"`, `value = userId`, `expires_at = ahora + 1 h`. (**Verificar** el formato exacto de `identifier` y de las columnas en la versión instalada, leyendo cómo lo hace `requestPasswordReset`.)
  - Imprime `{APP_URL del entorno}/restablecer?token={token}`. Con `--local` usa la D1 local (para probarlo en desarrollo).
  - Prueba en `worker/test/auth/restablecer.test.ts`: inserta la fila igual que el script (extraer la función que arma el SQL a `scripts/lib/` para usarla en ambos), y `POST /api/auth/reset-password` cambia la contraseña una vez; la segunda vez y tras 1 h falla.
- [x] `/cuenta-desactivada` (A5): pantalla estática con Seda `durmiendo` y botón "Volver a entrar" que hace `authClient.signOut()` y va a `/entrar`.
- [x] `GET /api/me`: `{user, profile, groups}` (grupos activos ordenados por actividad reciente) o `401`. Si el perfil está desactivado, `403 account_deactivated`.
- [x] Loader `requireSessionLoader` para las rutas de `(app)`: usa `qc.ensureQueryData(qk.me)`; `401` → `/entrar?next=…`; `account_deactivated` → `/cuenta-desactivada`.

**Verificar:** registro con un correo `@silklink.test` → entra directo; con `@otro.test` → banner y ninguna fila nueva en `user`. `pnpm tsx scripts/enlace-restablecer.ts ana@silklink.test --local` → el enlace cambia la contraseña y no sirve una segunda vez. En staging: el dueño se registra con su correo real y prueba un enlace de restablecer.

**Verificado (1.2):** pruebas del Worker `auth/registro.test.ts`, `auth/restablecer.test.ts` y `rutas/me.test.ts`; E2E `tests/e2e/cuentas.spec.ts` (AC-CG-01 con correo permitido y rechazado, credenciales malas, `next`, `/recuperar`, enlace vencido y axe sin violaciones en las cinco pantallas) en Chromium y WebKit móvil. A mano en 390 px y 1440 px contra `EntrarMovilB`, `EntrarEscritorioB` y `RegistroMovilB`: registro → `/inicio`; `pnpm tsx scripts/enlace-restablecer.ts … --local` → enlace → contraseña nueva → `/entrar` con el aviso. Decisiones en T-35.

### 1.3 Cascarón de la app
- [x] `src/components/shell/BottomNav.tsx` (sistema visual §7.9): Mapa, Catálogo, Planes, Más. Flotante, oculta en ≥ 1024 px. Pestaña activa con `useLocation()`.
- [x] `src/components/shell/Sidebar.tsx` (§7.10): 290 px, fondo royal, logo sobre azul, `GroupSwitcher`, secciones Mapa, Catálogo, Planes, Actividad; accesos Mi biblioteca, Papelera, Ajustes del grupo; pie con avatar y nombre → `/ajustes`. Visible en ≥ 1024 px.
- [x] `src/components/shell/GroupSwitcher.tsx` (§7.8): Radix `DropdownMenu`; grupos de `qk.me` (ya vienen ordenados); al elegir, `PATCH /api/perfil {lastGroupId}` y navegar a `/g/{id}/mapa` (R-CG-12). Opciones al final: "Crear grupo" e "Ingresar código" (abren los mismos diálogos de `/inicio`).
- [x] Layout de `/g/:groupId`: el loader pide `GET /api/g/:groupId` (`403` → `/inicio` con toast "Ya no eres parte de este grupo"; `404` → página no encontrada). Monta `useGroupSocket(groupId)` (patrones §7.4).
- [x] `GroupRoom` real (patrones §7.3) y la ruta `/ws/g/:groupId`. Prueba: un no integrante recibe `403` al abrir el socket; tras `leaveGroup`, el socket del que salió se cierra con `4403` (AC-PL-07, DB-T02).
- [x] Páginas vacías temporales para `mapa`, `catalogo`, `planes`, `actividad`, `papelera` con `EmptyState` y Seda `tejiendo` ("Muy pronto").
- [x] `/g/:groupId/mas` (F1): en escritorio redirigir a `mapa` desde el cliente (`matchMedia("(min-width: 1024px)")`). La fila "Instalar la app" solo si `!matchMedia("(display-mode: standalone)").matches`.
- [x] Espacio inferior libre de 100 px + `env(safe-area-inset-bottom)` en móvil (errores comunes 57).

**Verificado (1.3):** `worker/test/rutas/ws.test.ts` (socket: 401 sin sesión, 403 ajeno y con origen ajeno, presencia, cierre con `4403` en menos de 2 s al salir y aviso `change` a los demás; `PATCH /api/perfil`). E2E `tests/e2e/cascaron.spec.ts`: barra inferior con `aria-current`, selector de grupo en hoja (móvil) y menú (escritorio) que guarda `last_group_id`, Más con sus filas, Más → mapa en escritorio, grupo ajeno → `/inicio` con aviso, y axe sin violaciones. A mano en 390 px contra `MasMovilB` y la barra de `MapaMovilB`; en escritorio se revisó la estructura (las capturas del panel fallaron). Decisiones en T-36.

### 1.4 Inicio e invitaciones
- [x] `/inicio` (B1): con los datos de `qk.me`. Si tiene `lastGroupId` activo → `/g/{id}/mapa`; si tiene otros grupos activos → al más reciente; si no, mostrar "Hola, *{nombre}*" y las tarjetas "Crear un grupo" y "Tengo un código" (AC-CG-02).
- [x] Tarjeta "Crear un grupo" (textos exactos en B1): nombre y dos opciones grandes Pareja / Grupo. "Crear y obtener invitación" llama `POST /api/grupos` y luego `POST /api/g/:id/invitaciones` (defaults) y navega a `/g/{id}/ajustes`, donde la invitación ya aparece lista para compartir. El mismo formulario se reutiliza en el diálogo "Crear grupo" del `GroupSwitcher`.
- [x] Tarjeta "Tengo un código": campo de 8 caracteres en mayúsculas (`autoCapitalize="characters"`; al pegar quita espacios y guiones y pasa a mayúsculas). "Unirme" llama `POST /api/invitaciones/:code/aceptar`; los errores se muestran **debajo del campo** con `toUserMessage` (R-CG-21). Éxito → `/g/{id}/mapa`.
- [x] `/invitar/:code` (B2): pide `GET /api/invitaciones/:code`.
  - Anónimo + válida → "Te invitaron a un grupo en SilkLink" con "Crear cuenta" (`/registro?next=/invitar/{code}`) y "Entrar" (`/entrar?next=…`). El código viaja solo en `next` (sin correos no hace falta la cookie de respaldo, D-19).
  - Autenticado + válida → composición de B2 (avatares, Seda `tejiendo`, invitante, nombre del grupo, píldora de tipo); "Unirme al grupo" → aceptar → `/g/{id}/mapa` con toast "Te uniste a {grupo}"; "Ahora no" → `/inicio`.
  - `alreadyMember` → redirigir directo al grupo (R-CG-19).
  - Cualquier otro estado → mensaje del motivo (textos en `pantallas.md` B2) y botón "Ir al inicio" (AC-CG-06).

**Verificado (1.4):** E2E `tests/e2e/grupos.spec.ts` en Chromium y WebKit móvil: AC-CG-02 (B1 sin grupos y redirección con grupos), AC-CG-04 (anónimo → registro → dentro del grupo sin reingresar el código), B2 con sesión y `alreadyMember`, R-CG-21 (código pegado con minúsculas, espacio y guion; error debajo del campo), AC-CG-05 y AC-CG-06 (motivos). A mano en 390 px contra `InicioMovilB` e `InvitacionMovilB`; en escritorio el panel no dejó tomar capturas. Decisiones en T-37.

### 1.5 Ajustes del grupo (F2)
- [x] Nombre editable (`PATCH /api/g/:groupId {name}`).
- [x] Integrantes desde `GET /api/g/:groupId` (perfiles públicos de `publicProfiles`), con "Creador/a", "Tú" y "cuenta desactivada" (R-CG-28).
- [x] Invitación vigente: la más nueva no revocada, no vencida y con usos. Link `${APP_URL}/invitar/{code}` (lo devuelve la API). "Compartir link" usa `navigator.share` si existe; si no, `navigator.clipboard.writeText` y toast "Link copiado". En grupo, "Nueva invitación" abre opciones de usos (1–20) y días (1–30).
- [x] Pareja completa: tarjeta con Seda `hola` (sin botón de invitar).
- [x] Owner: "Quitar del grupo" con confirmación; "Archivar grupo" con confirmación → `/inicio`.
- [x] "Salir del grupo" con confirmación → `/inicio`.
- [x] Si el socket se cierra con `4403`, o cualquier respuesta trae `not_member`, mostrar toast "Ya no eres parte de este grupo" y navegar a `/inicio` (AC-CG-08). Manejarlo en el `onError` global de TanStack Query y en `useGroupSocket`.

**Verificado (1.5):** prueba del Worker para `GET /api/g/:groupId/invitaciones`; E2E `tests/e2e/ajustes-grupo.spec.ts` en Chromium y WebKit móvil: nueva invitación con usos y días, revocar, renombrar (botón en escritorio, al salir del campo en móvil) y que la otra persona lo vea, pareja completa, AC-CG-08 (la persona quitada sale a `/inicio` con el aviso), salir y archivar, y axe sin violaciones. A mano en 390 px contra `AjustesGrupoMovilB`, con el diálogo de quitar. Decisiones en T-38.

### 1.6 Mi cuenta (F3)
- [x] Perfil: nombre y zona horaria (select con buscador sobre `Intl.supportedValuesOf("timeZone")`), con `PATCH /api/perfil`. El Worker valida la zona con la misma lista.
- [x] Avatar: recorte cuadrado en el navegador (canvas propio, sin dependencia nueva), 256×256 WebP calidad 0,85; `POST /api/subidas/avatar` → `PUT` a R2 → `PATCH /api/perfil {avatarKey}` (el Worker comprueba que la clave empiece con `avatars/{actor.userId}/` y que exista). Clave `avatars/{userId}/{uuid}.webp` (R-PL-13). Lectura con URL firmada de 24 h (R-PL-15): `GET /api/me` y `GET /api/g/:groupId` devuelven `avatarUrl` ya firmada solo para perfiles visibles (`sharesGroupWith`).
- [x] Sección notificaciones: por ahora solo los 3 interruptores (se guardan en `profiles`). El estado del dispositivo llega en la Fase 4; mostrar la tarjeta cream con el botón deshabilitado y texto "Disponible pronto".
- [x] "Cambiar contraseña": diálogo con contraseña actual y nueva → `authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true })`.
- [x] "Cerrar sesión": `authClient.signOut()` → `/entrar`.
- [x] Desactivar (R-CG-26..28): diálogo de `pantallas.md` F3 → `POST /api/cuenta/desactivar {password}` → servicio `deactivateAccount`:
  1. Verificar la contraseña: leer el hash de `account` (en `auth.ts`, único módulo que lo toca) y `verifyPassword`. Error → `400 { error: "wrong_password" }` → "Esa no es tu contraseña."
  2. Un batch en `data/`: `profiles.deactivated_at = now`; traspaso de owner en cada grupo donde era owner con otros integrantes (mismo orden que `leaveGroup`, sin marcar `left_at`); archivar los grupos donde era el único integrante activo.
  3. Revocar todas sus sesiones (`auth.api.revokeUserSessions` o borrar sus filas de `session`; **verificar** la API vigente).
  4. Marcar `disabled_at` en sus `push_subscriptions` (la tabla llega en la Fase 4: dejar un `TODO(fase-4)` en el código y una casilla en esa guía).
  5. `kick(userId)` en cada `GroupRoom` de sus grupos y responder `204`. La SPA navega a `/cuenta-desactivada`.
  - **No** se marca `left_at`: su contenido sigue en los grupos (R-CG-28) y deja de contar como integrante activo porque `deactivated_at` no es nulo (errores comunes 15).
- [x] `scripts/reactivate-user.ts <email> --env <entorno>` (R-CG-29): ejecuta con `wrangler d1 execute DB --remote --env … --command "UPDATE profiles SET deactivated_at = NULL WHERE id = (SELECT id FROM \"user\" WHERE email = ?)"` (con el correo escapado o validado con Zod). Ejecutar con `pnpm tsx scripts/reactivate-user.ts correo@x.com --env production`.

**Verificado (1.6):** pruebas del Worker `rutas/perfil.test.ts` (perfil, avatar, subida firmada, R-CG-08), `servicios/desactivar.test.ts` (R-CG-27..29, incluido el SQL del script) y `lib/r2.test.ts` (firma de AWS); el firmador también contra el R2 real de desarrollo. E2E `tests/e2e/mi-cuenta.spec.ts` en Chromium y WebKit móvil: nombre, zona con buscador y avisos tras recargar, avatar recortado a 256 px, cambiar contraseña y volver a entrar, desactivar con contraseña equivocada y correcta, y axe sin violaciones. Capturas a 390 px y 1440 px comparadas con `AjustesCuentaMovilB` y `AjustesCuentaEscritorioB`. Decisiones en T-39.

### 1.7 Instalar (F4)
- [x] `/instalar`: detectar iOS (`/iPad|iPhone|iPod/` o `Macintosh` con `maxTouchPoints > 1`) y Safari. Mostrar los pasos o el botón que dispara el `beforeinstallprompt` guardado en un contexto global (`src/components/pwa/InstallPromptProvider.tsx`).
- [x] Banner de instalación (R-PL-08) en `/g/...`: descartable; guardar la fecha de descarte en `localStorage` con `try/catch` y no mostrar por 30 días.

**Verificado (1.7):** E2E `tests/e2e/instalar.spec.ts`: en Chromium, `/instalar` sin diálogo nativo explica el menú y con un `beforeinstallprompt` simulado el botón lo abre; el banner aparece, se descarta, no vuelve tras recargar y vuelve pasados 30 días; axe sin violaciones. En WebKit móvil (iPhone), los tres pasos, "Requiere iOS 16.4 o superior.", el banner con "Cómo instalar" y "Ahora no" de vuelta al grupo. Captura a 390 px comparada con `InstalarMovilB`. La instalación en un teléfono real queda para la 1.7b y la demo en staging. Decisiones en T-40.

### 1.7b Pendiente de la Fase 0
- [x] Aviso de versión nueva (R-PL-09) en un teléfono con la app instalada: abrir la app, desplegar a staging un cambio de código y comprobar que aparece "Hay una actualización" y que el botón carga la versión nueva. *(Verificado el 2026-11-02 por el dueño: con la app de la Fase 0 instalada, la fusión del PR #2 desplegó la Fase 1 y el botón cargó la versión nueva.)*

### 1.8 Pruebas E2E (`tests/e2e/cuentas.spec.ts`)
Correos de prueba únicos por corrida (`e2e-{aleatorio}@silklink.test`); no hay buzón que leer.
- [x] AC-CG-01 (incluido el correo `@otro.test` rechazado), AC-CG-02, AC-CG-03, AC-CG-04 (anónimo → registro → queda dentro del grupo sin volver a ingresar el código), AC-CG-07 (tres contextos de navegador), AC-CG-09.
- [x] AC-CG-10 en Vitest o E2E corto.
- [x] Revisión visual a 390 px y 1440 px de cada pantalla contra su mockup.

**Verificado (1.8):** `tests/e2e/cuentas.spec.ts` suma AC-CG-03 (código, 1 uso y vencimiento en la tarjeta), AC-CG-07 (tres navegadores: sale el owner y Beto, el más antiguo, queda como owner; Ana deja de ver el grupo), AC-CG-09 (desactivar cierra la sesión, no deja entrar y la pareja ve "cuenta desactivada"; recuerdos y notificaciones se completan en las Fases 2 y 4) y AC-CG-10 (selector y recarga, en E2E). AC-CG-01 sigue en ese archivo; AC-CG-02, 04, 05 y 06 en `grupos.spec.ts`; AC-CG-08 en `ajustes-grupo.spec.ts`. Revisión visual con capturas de Playwright a 390 px (WebKit, iPhone 14) y 1440 px (Chromium) de A1, A2, A5, B1, B2, el cascarón, F1, F2, F3 y F4: coinciden con sus mockups; se corrigió la mancha cortada de `/instalar` en escritorio.

---

## Listo cuando
- [x] Todas las casillas marcadas; `pnpm verify` y CI en verde. *(PR #2: CI en verde tras migrar la D1 local antes de las E2E.)*
- [x] Demo en staging: dos personas en dos navegadores crean una pareja por link, cambian de grupo, una sale y la otra queda como owner; una tercera intenta entrar y ve "El grupo está completo". *(Hecha por el dueño el 2026-11-02, junto con la subida del avatar a R2 de staging.)*
- [x] La desactivación bloquea el ingreso y `scripts/reactivate-user.ts` la revierte.

**Nota del cierre (2026-11-02):** staging necesita los secretos `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` y `R2_BUCKET` además del CORS del bucket (R-PL-16). Si la foto de perfil falla con "Algo se enredó" y `POST /api/subidas/avatar` responde bien pero nunca llega `PATCH /api/perfil`, R2 está rechazando la firma: revisar esos secretos.

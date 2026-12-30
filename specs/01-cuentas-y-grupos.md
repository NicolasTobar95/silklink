# 01 · Cuentas y grupos

## Objetivo

Que una persona cree su cuenta, arme un grupo (pareja o grupo de amigos), invite a otros con un código o link y pueda moverse entre sus grupos. Incluye salir de un grupo y desactivar la cuenta sin perder datos.

## Alcance

**Incluye:** registro con lista cerrada de correos, inicio y cierre de sesión, restablecer contraseña con un enlace que genera el administrador, perfil, crear y archivar grupos, invitaciones, unirse, salir, quitar integrantes, selector de grupo, desactivar cuenta.

**No incluye:** envío de correos (D-19), login social, magic link, 2FA, roles más allá de owner/member, reactivación de cuenta desde la app (D-10).

## Pantallas y rutas

Diseño de cada pantalla: `docs/diseno/pantallas.md` (secciones A, B y F).

| Ruta | Pantalla | Acceso |
|---|---|---|
| `/entrar` | Inicio de sesión | Anónimo |
| `/registro` | Registro | Anónimo |
| `/recuperar` | Explica cómo pedir un enlace al administrador (sin formulario) | Anónimo |
| `/restablecer?token=...` | Nueva contraseña | Token del enlace que genera el administrador (R-CG-05) |
| `/invitar/[code]` | Aceptar invitación | Cualquiera |
| `/inicio` | Sin grupos: crear grupo o ingresar código. Con grupos: redirige al último grupo | Autenticado |
| `/g/[groupId]/...` | Espacio del grupo (mapa, catálogo, planes) | Integrante |
| `/g/[groupId]/ajustes` | Nombre, integrantes, invitaciones, salir, archivar | Integrante |
| `/ajustes` | Perfil, notificaciones, cuenta | Autenticado |
| `/g/[groupId]/mas` | Menú "Más" (solo móvil; en escritorio redirige al mapa) | Integrante |
| `/g/[groupId]/actividad` | Actividad del grupo (R-PL-22) | Integrante |
| `/g/[groupId]/papelera` | Papelera del grupo (R-MR-26) | Integrante |
| `/biblioteca` | Biblioteca personal privada (03) | Autenticado |
| `/item/[catalogItemId]` | Ficha de item (03) | Autenticado |
| `/instalar` | Guía para instalar la PWA (R-PN-20, R-PL-08) | Cualquiera |
| `/cuenta-desactivada` | Aviso para sesiones de cuentas desactivadas | Cualquiera |

La sesión es una cookie `httpOnly` de Better Auth. El *loader* de las rutas de `(app)` pide `GET /api/me`: sin sesión redirige a `/entrar?next=...`; con `deactivated_at` no nulo, a `/cuenta-desactivada`. Cada ruta de la API vuelve a validar sesión y permisos (spec 00 §4); la SPA solo decide qué pantalla mostrar.

## Reglas

### Registro y sesión
- **R-CG-01** Registro con nombre visible (1–40), correo y contraseña (mínimo 8 caracteres, al menos una letra y un número).
- **R-CG-02** La zona horaria se detecta del navegador (`Intl.DateTimeFormat().resolvedOptions().timeZone`) y se envía como campo adicional del registro; si no es válida se usa `UTC`.
- **R-CG-03** Solo pueden registrarse los correos de la lista `ALLOWED_EMAILS` (secreto del entorno, separados por coma, sin distinguir mayúsculas). Cualquier otro correo recibe `registration_closed` y no se crea nada. Dar acceso a alguien nuevo = agregar su correo a la lista. No hay verificación de correo: la lista cumple esa función (D-19). Una entrada puede ser un correo completo o `*@dominio` (todo ese dominio; en desarrollo y pruebas, `*@silklink.test`). Lista vacía o sin definir = nadie puede registrarse.
- **R-CG-04** Los mensajes de error de inicio de sesión no revelan si el correo existe ("Correo o contraseña incorrectos").
- **R-CG-05** Para restablecer una contraseña, el administrador corre `scripts/enlace-restablecer.ts <email> --env <entorno>`: crea un token de Better Auth que vence en 1 hora y sirve una sola vez, e imprime `{APP_URL}/restablecer?token=…` para mandarlo por mensaje. Si el correo no existe, el script lo dice (solo lo usa el administrador). `/recuperar` no tiene formulario.
- **R-CG-06** La app no envía correos (D-19). El código de envío (`lib/email.ts`, plantillas) queda apagado hasta que exista un dominio propio (`docs/mejoras.md`).

### Perfil
- **R-CG-07** El usuario puede editar nombre, avatar (imagen cuadrada, recortada y comprimida en el navegador a 256×256 WebP, subida a R2) y zona horaria (selector con buscador de zonas IANA).
- **R-CG-08** Otros usuarios solo ven nombre y avatar de quienes comparten un grupo activo con ellos.

### Grupos
- **R-CG-09** Crear grupo pide nombre (1–50) y tipo (`pareja` o `grupo`). El creador queda como owner.
- **R-CG-10** Capacidad: pareja máx. 2 integrantes activos, grupo máx. 20 (D-01).
- **R-CG-11** Cualquier integrante puede renombrar el grupo.
- **R-CG-12** El selector de grupo muestra los grupos activos del usuario ordenados por actividad reciente. Al cambiar de grupo se guarda `profiles.last_group_id`.
- **R-CG-13** Solo el owner puede archivar el grupo (D-03). Un grupo archivado desaparece para todos sus integrantes; sus datos se conservan.

### Invitaciones
- **R-CG-14** Cualquier integrante crea invitaciones (D-02). Código de 8 caracteres del alfabeto `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`; link `https://{dominio}/invitar/{code}`.
- **R-CG-15** Por defecto expiran a los 7 días; usos por defecto 1 (pareja) o 10 (grupo). En grupo se puede elegir 1–20 usos y 1–30 días.
- **R-CG-16** Una invitación es válida si no está revocada, no expiró, `uses < max_uses`, el grupo no está archivado y hay cupo.
- **R-CG-17** La pantalla de invitación muestra nombre del grupo, tipo e invitante solo a usuarios autenticados. A anónimos les muestra "Te invitaron a un grupo" con botones *Entrar* y *Crear cuenta*, conservando el código.
- **R-CG-18** El código se conserva durante el registro (parámetro `next=/invitar/{code}` que sobrevive el flujo) y se acepta al terminar.
- **R-CG-19** Aceptar es idempotente: si ya es integrante activo, solo redirige al grupo sin consumir un uso.
- **R-CG-20** Si el usuario había salido del grupo, aceptar lo reincorpora (`left_at = null`, rol `member`) y consume un uso.
- **R-CG-21** Ingresar un código manualmente en `/inicio` sigue el mismo flujo.
- **R-CG-22** La página de ajustes del grupo lista invitaciones vigentes con código, link copiable, usos y vencimiento, y permite revocarlas o compartir con la Web Share API cuando exista.

### Salir y quitar
- **R-CG-23** Cualquier integrante puede salir. Si es el owner y quedan otros integrantes, el rol pasa al integrante activo más antiguo (`joined_at`). Si era el único integrante, el grupo se archiva.
- **R-CG-24** El owner puede quitar a otro integrante (equivale a salir forzado). No puede quitarse a sí mismo con esta acción.
- **R-CG-25** Al salir o ser quitado, todo lo que la persona creó se queda en el grupo con su nombre. Pierde el acceso de inmediato: la API le responde `403` y `GroupRoom` cierra su socket (`kick`).

### Desactivar cuenta
- **R-CG-26** Desde `/ajustes` → Cuenta, el usuario puede desactivar su cuenta escribiendo su contraseña y confirmando en un diálogo que explica qué pasa.
- **R-CG-27** Desactivar: (1) marca `profiles.deactivated_at`; (2) revoca todas sus sesiones de Better Auth; (3) desde ese momento el hook de creación de sesión rechaza el inicio de sesión de esa cuenta; (4) marca `disabled_at` en sus suscripciones push; (5) si era owner de algún grupo con otros integrantes, traspasa el rol como en R-CG-23; (6) cierra sus sockets en todos sus grupos. Los pasos 1, 4 y 5 van en un solo batch.
- **R-CG-28** No se borra nada. En los grupos, su nombre aparece con la etiqueta "cuenta desactivada" y su contenido sigue visible y editable por los demás.
- **R-CG-29** La reactivación se hace con `scripts/reactivate-user.ts <email> --env <entorno>` (ejecuta SQL con `wrangler d1 execute --remote`): quita `deactivated_at`. No restaura membresías perdidas por traspaso de owner: el rol queda como `member`.

## Contratos

### Servicios (`worker/src/services/`, antes RPC)

```ts
createGroup(actor, {name, kind}): groupId
  // requireActiveUser; en un batch: inserta groups, group_members(role='owner'),
  // actualiza profiles.last_group_id y registra activity_log.

createInvite(actor, {groupId, maxUses?, expiresInDays?}): code
  // requireMember; aplica defaults según kind; límites R-CG-15;
  // genera código único (reintenta ante colisión del índice único).

revokeInvite(actor, {inviteId})                          // requireMember del grupo de la invitación

invitePreview(actor | null, {code})
  // {valid, reason: 'expired'|'revoked'|'full'|'used_up'|'archived'|'not_found'|null,
  //  group: {id, name, kind} | null, inviter: {displayName} | null, alreadyMember}
  // A anónimos solo devuelve {valid, reason} (R-CG-17).

acceptInvite(actor, {code}): groupId
  // Un solo batch con SQL condicional y una marca de operación `op` (UUID nuevo por llamada, patrones §5.2):
  //   1. UPDATE group_invites SET uses = uses + 1, last_redeem_op = :op WHERE code = ? AND <válida R-CG-16>
  //      AND <hay cupo> AND <el usuario no es integrante activo>
  //   2. INSERT … SELECT … WHERE <la invitación tiene last_redeem_op = :op>
  //      ON CONFLICT(group_id, user_id) DO UPDATE SET left_at = null, role = 'member', joined_at = ?
  //   3. con la misma condición: recordatorios de planes futuros (R-PN-11), last_group_id, activity_log.
  // Si 1. no tocó filas, se consulta el motivo y se lanza 'invite_invalid:<reason>' o 'group_full';
  // si ya era integrante activo, devuelve el groupId sin consumir uso (R-CG-19).

leaveGroup(actor, {groupId})                             // R-CG-23; cierra sockets (kick)
removeMember(actor, {groupId, userId})                   // R-CG-24, requireOwner; kick
archiveGroup(actor, {groupId})                           // R-CG-13, requireOwner
deactivateAccount(actor, {password})                     // R-CG-27
```

### Rutas HTTP

| Método y ruta | Cuerpo | Respuesta | Servicio |
|---|---|---|---|
| `GET /api/me` | — | `{user, profile, groups}` / `401` | — |
| `PATCH /api/perfil` | `{displayName?, timezone?, avatarKey?, notify*?, lastGroupId?}` | `204` | `data/profiles` |
| `POST /api/grupos` | `{name, kind}` | `{groupId}` | `createGroup` |
| `PATCH /api/g/:groupId` | `{name}` | `204` | `data/groups` |
| `POST /api/g/:groupId/invitaciones` | `{maxUses?, expiresInDays?}` | `{code, url}` | `createInvite` |
| `POST /api/g/:groupId/invitaciones/:id/revocar` | — | `204` | `revokeInvite` |
| `GET /api/invitaciones/:code` | — | vista previa | `invitePreview` (no exige sesión) |
| `POST /api/invitaciones/:code/aceptar` | — | `{groupId}` | `acceptInvite` |
| `POST /api/g/:groupId/salir` | — | `204` | `leaveGroup` |
| `POST /api/g/:groupId/integrantes/:userId/quitar` | — | `204` | `removeMember` |
| `POST /api/g/:groupId/archivar` | — | `204` | `archiveGroup` |
| `POST /api/cuenta/desactivar` | `{password}` | `204` / `400 wrong_password` | `deactivateAccount` (verifica la contraseña con Better Auth) |
| `POST /api/subidas/avatar` | `{contentType, bytes}` | `{uploadUrl, key}` | URL firmada PUT a R2 (ver 05) |

Registro, inicio y cierre de sesión, reenvío de verificación, recuperación y cambio de contraseña usan las rutas de Better Auth bajo `/api/auth/*` mediante su cliente (`better-auth/react`).

## Casos borde

- Dos personas aceptan la última plaza de una pareja al mismo tiempo: solo una entra; la otra recibe `group_full`.
- Invitación abierta por alguien ya integrante: no consume uso (R-CG-19).
- Owner desactiva su cuenta en una pareja donde es el único integrante activo: el grupo se archiva.
- Usuario con sesión abierta en otro dispositivo cuando se desactiva: su sesión ya fue revocada; su siguiente petición recibe `403 account_deactivated` (o `401` si la sesión ya no está en la caché de 5 minutos, T-51) y la SPA lo manda a `/cuenta-desactivada`.
- Zona horaria guardada inválida (por cambio de base IANA): se muestra en UTC y se pide corregir en ajustes.

## Criterios de aceptación

- **AC-CG-01** *Dado* un visitante con un correo de `ALLOWED_EMAILS`, *cuando* se registra con datos válidos, *entonces* entra directo a `/inicio` con su sesión iniciada. *Dado* un correo que no está en la lista, *entonces* ve "Este correo no tiene acceso a SilkLink." y no se crea la cuenta.
- **AC-CG-02** *Dado* un usuario sin grupos, *cuando* entra, *entonces* ve `/inicio` con las opciones "Crear grupo" e "Ingresar código".
- **AC-CG-03** *Dado* un usuario que crea un grupo tipo pareja, *cuando* genera una invitación, *entonces* el código tiene 8 caracteres válidos, 1 uso y vence en 7 días.
- **AC-CG-04** *Dado* un anónimo que abre `/invitar/{code}`, *cuando* crea cuenta, *entonces* queda como integrante del grupo sin volver a ingresar el código.
- **AC-CG-05** *Dado* una pareja con 2 integrantes, *cuando* un tercero intenta aceptar otra invitación válida, *entonces* recibe el error "El grupo está completo" y no se consume el uso.
- **AC-CG-06** *Dado* una invitación revocada o vencida, *cuando* alguien la abre, *entonces* ve el motivo y no puede unirse.
- **AC-CG-07** *Dado* el owner de un grupo con 3 integrantes, *cuando* sale, *entonces* el integrante activo más antiguo pasa a ser owner y el que salió deja de ver el grupo.
- **AC-CG-08** *Dado* un integrante quitado por el owner, *cuando* tiene el mapa abierto, *entonces* su socket del grupo se cierra, el siguiente intento de lectura recibe `403`, deja de recibir datos y es redirigido a `/inicio`.
- **AC-CG-09** *Dado* un usuario que desactiva su cuenta con la contraseña correcta, *entonces* se cierra su sesión, no puede volver a entrar, sus recuerdos siguen visibles en sus grupos con la etiqueta "cuenta desactivada" y no recibe más notificaciones.
- **AC-CG-10** *Dado* un usuario que pertenece a dos grupos, *cuando* cambia de grupo en el selector y recarga la app, *entonces* se abre el último grupo elegido.

## Pruebas obligatorias

- Acceso (Vitest en Workers): DB-T01, DB-T02, DB-T03, DB-T08; `acceptInvite` lanzado dos veces en paralelo sobre la última plaza respeta la capacidad.
- E2E (Playwright): AC-CG-01 a AC-CG-04, AC-CG-07, AC-CG-09. Las E2E registran correos `@silklink.test` (permitidos por `*@silklink.test` en `.dev.vars`) y usan uno `@otro.test` para el caso negativo de AC-CG-01.
- Worker (Vitest): el token que crea `scripts/enlace-restablecer.ts` funciona con `POST /api/auth/reset-password` una sola vez y vence a la hora (R-CG-05).

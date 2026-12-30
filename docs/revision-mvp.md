# Revisión final del MVP (tarea 5.8)

Cómo se verificó cada criterio de aceptación de los specs 01–05. "E2E" = Playwright (`tests/e2e/`), "Worker" = Vitest en el runtime de Workers (`worker/test/`), "Unidad" = Vitest de la SPA o de `shared/`. Las pruebas automáticas corren en `pnpm verify` (Unidad y Worker) y `pnpm e2e` (CI de cada PR).

Estado: ✅ verificado · ⏳ pendiente de prueba manual del dueño.

Fecha de la revisión: 2026-11-04, rama `fase-5/pulido`.

## Spec 01 · Cuentas y grupos

| AC | Estado | Cómo se verificó |
|---|---|---|
| AC-CG-01 | ✅ | E2E `cuentas.spec.ts` "AC-CG-01: un correo de la lista se registra y entra directo" y "… un correo fuera de la lista ve el aviso y no entra"; Worker `auth/registro.test.ts` "registro con lista cerrada". |
| AC-CG-02 | ✅ | E2E `grupos.spec.ts` "AC-CG-02: sin grupos, /inicio ofrece crear y unirse…". |
| AC-CG-03 | ✅ | E2E `cuentas.spec.ts` "AC-CG-03: la invitación de una pareja tiene 8 caracteres, 1 uso y vence en 7 días"; Worker `servicios/invitaciones.test.ts` "createInvite". |
| AC-CG-04 | ✅ | E2E `grupos.spec.ts` "AC-CG-04: un anónimo con el link crea su cuenta y queda dentro del grupo". |
| AC-CG-05 | ✅ | E2E `grupos.spec.ts` "AC-CG-05 y AC-CG-06…"; Worker `invitaciones.test.ts` "grupo lleno: group_full y no consume el uso". |
| AC-CG-06 | ✅ | E2E `grupos.spec.ts` "AC-CG-05 y AC-CG-06…"; Worker `invitaciones.test.ts` "vencida, revocada, sin usos y de grupo archivado dan su motivo". |
| AC-CG-07 | ✅ | E2E `cuentas.spec.ts` "AC-CG-07: si el owner sale, el integrante activo más antiguo pasa a ser owner"; Worker `acceso/grupos.test.ts` "salir". |
| AC-CG-08 | ✅ | E2E `ajustes-grupo.spec.ts` "AC-CG-08: a quien quitan mientras mira el grupo lo saca a /inicio con el aviso". |
| AC-CG-09 | ✅ | E2E `cuentas.spec.ts` "AC-CG-09: al desactivar se cierra la sesión, no puede entrar y los demás ven la etiqueta". |
| AC-CG-10 | ✅ | E2E `cuentas.spec.ts` "AC-CG-10: al recargar se abre el último grupo elegido en el selector". |

## Spec 02 · Mapa de recuerdos

| AC | Estado | Cómo se verificó |
|---|---|---|
| AC-MR-01 | ✅ | E2E `mapa.spec.ts` "AC-MR-01 y AC-MR-02: el primer recuerdo con foto va al centro con su portada…". |
| AC-MR-02 | ✅ | Misma prueba: la otra persona lo ve en menos de 2 s, con dos navegadores. |
| AC-MR-03 | ✅ | E2E `mapa.spec.ts` "AC-MR-03: arrastrar del asa de un recuerdo a otro los conecta para los dos; repetir no duplica". |
| AC-MR-04 | ✅ | E2E `mapa.spec.ts` "AC-MR-04: la otra persona ve el arrastre en vivo y la posición queda al recargar". |
| AC-MR-05 | ✅ | E2E `mapa.spec.ts` "AC-MR-05: borrar un recuerdo quita sus 2 hilos; restaurarlo…"; Worker `acceso/papelera.test.ts`. |
| AC-MR-06 | ✅ | E2E `mapa.spec.ts` "AC-MR-06: un recuerdo con precisión año muestra solo el año…". |
| AC-MR-07 | ✅ | E2E `mapa.spec.ts` "AC-MR-07: con el filtro por autor, los recuerdos de otros se atenúan y los hilos se siguen viendo"; Unidad `features/mapa/filtros.test.ts`. |
| AC-MR-08 | ✅ | Worker `acceso/fotos.test.ts` "firmar fotos" (403 para quien no es integrante). |

R-MR-28 (rendimiento con 300 recuerdos): 2,7–2,8 s hasta la primera polaroid con CPU 4× y 4G simulado (T-81).

## Spec 03 · Catálogo

| AC | Estado | Cómo se verificó |
|---|---|---|
| AC-CA-01 | ✅ | E2E `catalogo.spec.ts` "AC-CA-01: buscar …" (respuestas de TMDB grabadas, T-65). |
| AC-CA-02 | ✅ | E2E `catalogo.spec.ts` "AC-CA-02: marcar …"; Worker `acceso/notas.test.ts` "evaluar nunca toca group_items, y cambiar el estado del grupo no toca la biblioteca". |
| AC-CA-03 | ✅ | E2E `catalogo.spec.ts` "AC-CA-03: evaluar con 4 estrellas desde el grupo lo lleva a Evaluadas…". |
| AC-CA-04 | ✅ | E2E `catalogo.spec.ts` "AC-CA-04: cambiar la nota de 4 a 3,5 desde la ficha se ve en el grupo en menos de 2 s". |
| AC-CA-05 | ✅ | E2E `catalogo.spec.ts` "AC-CA-05: lo que Ana evalúa solo en su biblioteca no aparece en ninguna respuesta que vea Beto"; Worker `notas.test.ts` "DB-T05". |
| AC-CA-06 | ✅ | E2E `catalogo.spec.ts` "AC-CA-06: un item que no está en las APIs se crea a mano…". |
| AC-CA-07 | ✅ | Unidad `shared/notas.test.ts` "normaliza TMDB e IGDB a un decimal" (`igdbTo5(87) = 4.4`). |

## Spec 04 · Planes y notificaciones

| AC | Estado | Cómo se verificó |
|---|---|---|
| AC-PN-01 | ✅ | E2E `planes.spec.ts` "AC-PN-01 y AC-PN-02: crear un plan desde la UI y cambiarle la hora"; Worker `servicios/planes.test.ts` "AC-PN-01: 2 recordatorios por integrante activo…". |
| AC-PN-02 | ✅ | Worker `planes.test.ts` "AC-PN-02: al cambiar la hora, los pendientes quedan con la hora nueva…"; misma E2E. |
| AC-PN-03 | ⏳ | Push real en Android: manual en staging, cuando la app esté completa (pedido del dueño). La cadena tick → outbox → envío está cubierta en Worker `servicios/push.test.ts`. |
| AC-PN-04 | ✅ | E2E `planes.spec.ts` "AC-PN-04: un plan pasado se convierte en recuerdo…"; Worker `planes.test.ts` "AC-PN-04: crea el recuerdo con título, fecha local, notas e item…". |
| AC-PN-05 | ✅ | Worker `planes.test.ts` y `push.test.ts` "AC-PN-05: …preferencia de planes nuevos apagada no afecta los recordatorios". |
| AC-PN-06 | ✅ | E2E `mi-cuenta.spec.ts` en WebKit móvil (iPhone): sin instalar, el estado del dispositivo enlaza a `/instalar` en vez de "Activar". Falta confirmarlo en un iPhone real. |
| AC-PN-07 | ✅ | Worker `push.test.ts` "AC-PN-07: 410 deshabilita la suscripción y no se vuelve a intentar". |

## Spec 05 · Plataforma

| AC | Estado | Cómo se verificó |
|---|---|---|
| AC-PL-01 | ⏳ | E2E `pwa.spec.ts` revisa el manifest, los íconos y el service worker. Falta la instalación real en Android e iPhone (manual, con el dueño). |
| AC-PL-02 | ✅ | Worker `rutas/internal.test.ts` "AC-PL-02: /internal/* sin el secreto correcto". |
| AC-PL-03 | ✅ | Worker `push.test.ts` "dos reclamos en paralelo no toman la misma fila" y "dos ticks en paralelo envían cada notificación una sola vez". |
| AC-PL-04 | ✅ | Manual el 2026-11-04 contra la D1 de staging: 288 `cron_runs` en las últimas 24 h, con saltos entre 4 min 58 s y 5 min 2 s. |
| AC-PL-05 | ✅ | Worker `acceso/fotos.test.ts` "firmar fotos" (subida y lectura, 403 para ajenos). |
| AC-PL-06 | ✅ | E2E `accesibilidad.spec.ts` "AC-PL-06: a 360 px ninguna ruta tiene scroll horizontal" (19 rutas). |
| AC-PL-07 | ✅ | Worker `rutas/ws.test.ts` "WebSocket del grupo" (403 para ajenos, cierre al salir). |

## Otras revisiones de la tarea 5.8

- **Seguridad** (2026-11-04, agente que no escribió el código): ningún hallazgo crítico ni alto. Secretos solo en el Worker (en el bundle aparece solo la clave pública VAPID); `env.DB` solo en `data/` y `auth.ts`; 20 tablas de usuario con `forbid_delete`; DB-T09 recorre las 27 rutas `/api/g/:groupId`; `GroupRoom` solo reenvía `drag`/`drop`. Arreglado: `GroupRoom` valida con Zod el integrante que le pasa el Worker. Pendiente: `service_tokens` sin `forbid_delete` (el spec se contradice, ver P-07 en `decisiones.md`).
- **`errores-comunes.md`**: revisado punto por punto (ver abajo).

## errores-comunes.md contra el código

Revisado el 2026-11-04. "Prueba" = lo cubre una prueba automática; "Revisión" = leído o buscado en el código; "Agente" = lo comprobó la revisión de seguridad independiente.

| # | Punto | Resultado |
|---|---|---|
| 1 | Autorizar solo en la SPA | ✅ Agente: toda ruta `/api` pasa por `requireActor` y las guardas de `data/`; DB-T09 prueba el 403 en las 27 rutas de grupo. |
| 2 | Hash de contraseña en JS | ✅ Revisión: PBKDF2 de Web Crypto; ni bcrypt, ni scrypt, ni argon en el Worker ni en `package.json`. |
| 3 | Bajar iteraciones de PBKDF2 | ✅ Revisión: 100.000 (T-76 midió la CPU en staging). |
| 4 | Cookies que no llegan | ✅ Prueba: E2E de cuentas en local (vite-plugin, mismo origen) y uso real en staging. |
| 5 | Enlaces de correo | — Fuera de alcance: sin correos (D-19). |
| 6 | `next` abierto | ✅ Revisión: `entrar.tsx` usa `safeNext()`, que acepta solo rutas internas. |
| 7 | Cuenta desactivada que sigue entrando | ✅ Prueba: E2E AC-CG-09. |
| 8 | "No puedo crear la cuenta" | ✅ Prueba: E2E AC-CG-01 (aviso fuera de la lista). |
| 9 | D1 fuera de `data/` | ✅ Agente + ESLint (`no-restricted-syntax` sobre `DB`). |
| 10 | `UPDATE` sin `group_id` | ✅ Agente: todos los `UPDATE` de tablas de grupo lo filtran. |
| 11 | Olvidar `deleted_at IS NULL` | ✅ Agente: ningún `SELECT` de pantalla lo omite. |
| 12 | Leer, decidir en JS y escribir | ✅ Prueba: invitaciones y cupo con SQL condicional dentro del batch (`invitaciones.test.ts`, carreras en `push.test.ts`). |
| 13 | `changes()` para encadenar | ✅ Revisión: no se usa `changes()` en `worker/src`. |
| 14 | `db.batch` como transacción interactiva | ✅ Revisión: los servicios arman todo el batch antes de ejecutarlo; la única lectura previa está justificada en T-74. |
| 15 | Contar integrantes desactivados | ✅ Prueba: AC-CG-05, AC-CG-07 y AC-PN-01 cuentan solo activos. |
| 16 | Notas filtradas | ✅ Prueba: DB-T05 y AC-CA-05. |
| 17 | Columnas sensibles en el body | ✅ Revisión: ningún esquema de `shared/schemas` acepta `createdBy`, `deletedBy` ni `deactivatedAt`; `groupId` va en la ruta, salvo en firmar y subir fotos (`mapa.ts:95,124`), que lo pasan por `requireMember` (`acceso/fotos.test.ts`). |
| 18 | Fechas como texto | ✅ Revisión: instantes `integer` en ms UTC en el esquema Drizzle. |
| 19 | Booleanos y JSON sin validar | ✅ Revisión: `data/` parsea con Zod al salir (p. ej. `summary` de actividad, `reminder_offsets`). |
| 20 | Editar migraciones aplicadas | ✅ Revisión: la fase 5 no agregó ni tocó migraciones. |
| 21 | Olvidar los triggers | ✅ Agente: las 20 tablas de usuario tienen `forbid_delete`; las que tienen `updated_at`, `set_updated_at`. Pendiente P-07 (`service_tokens`). |
| 22 | Consultas sin índice | ✅ Revisión: índices por `group_id` en todas las tablas de grupo (`activity_by_group` para la actividad). |
| 23 | `wrangler d1 execute --remote` a mano | ✅ Revisión: solo scripts versionados (`reactivate-user`, `report-orphans`, `seed-grande`). Las consultas de esta revisión fueron solo de lectura. |
| 24 | "No llegan los cambios" | ✅ Prueba: AC-MR-02, AC-CA-04 y AC-CG-08 con dos navegadores. |
| 25 | Datos por el socket | ✅ Agente: solo `{table, id, op}`, `rating_changed`, presencia y `drag`/`drop`. |
| 26 | Cabeceras del navegador al DO | ✅ Agente: `routes/ws.ts` arma un `Request` nuevo; ahora `GroupRoom` además valida `x-silklink-member` con Zod. |
| 27 | Integrante que sale y sigue recibiendo | ✅ Prueba: AC-PL-07 y AC-CG-08. |
| 28 | Sockets que no se cierran | ✅ Revisión: `useGroupSocket` cierra en la limpieza del efecto. |
| 29 | Spam de escrituras al arrastrar | ✅ Prueba: AC-MR-04 (`drag` por socket, una escritura al soltar). |
| 30 | Estado importante en memoria del DO | ✅ Revisión: solo el límite de ráfagas de `drag` vive en memoria; el integrante va en `serializeAttachment`. |
| 31 | "Exceeded CPU Limit" | ✅ Medido en staging (T-50, T-76). El tope de recordatorios por tick baja a 100 en el PR #9 (abierto). |
| 32 | Worker de más de 3 MB | ✅ 460 KiB comprimido (T-81). |
| 33 | Más de 50 subrequests | ✅ Revisión: `claimOutbox` toma 40 por tick. |
| 34 | 100.000 requests diarios | ✅ Revisión: fotos directo a R2 con URL firmada; los eventos invalidan solo la consulta afectada. Falta mirar el uso real en el panel (dueño). |
| 35 | `new Date("AAAA-MM-DD")` | ✅ Revisión: ninguno en `src`; se usa `formatMemoryDate`. |
| 36 | Formatear en el Worker sin zona | ✅ Prueba: `shared/textos-notificaciones.test.ts` con la zona de cada persona. |
| 37 | Hora del plan | ✅ Prueba: AC-PN-01 (hora local → UTC). |
| 38 | CORS del bucket | ✅ Uso real: subidas desde localhost y staging funcionan. |
| 39 | `SignatureDoesNotMatch` | ✅ Prueba: `acceso/fotos.test.ts` firma con el mismo `Content-Type`. |
| 40 | Registrar fotos no subidas | ✅ Prueba: `upload_missing` en `fotos.test.ts`. |
| 41 | HEIC en iPhone | ⏳ Manual en iPhone real (con la prueba en dispositivos). |
| 42 | Borrar en R2 | ✅ Revisión: no hay `BUCKET.delete`; `report-orphans` solo lista. |
| 43 | Claves de TMDB/IGDB en el navegador | ✅ Agente: ninguna clave en `src`, `shared` ni el bundle. |
| 44 | Notas globales en otra escala | ✅ Prueba: AC-CA-07. |
| 45 | Duplicados en la lista | ✅ Prueba: upsert por `(group_id, catalog_item_id)` en las pruebas de catálogo. |
| 46 | Mezclar estado y nota | ✅ Prueba: AC-CA-02. |
| 47 | Cache API en `*.workers.dev` | ✅ Revisión: no se depende de la Cache API. |
| 48 | Pedir permiso al cargar | ✅ Revisión: `requestPermission` solo en `activarPush`, desde el botón "Activar". |
| 49 | iPhone sin instalar | ✅ Prueba: AC-PN-06 en WebKit móvil. |
| 50 | Doble envío | ✅ Prueba: AC-PL-03. |
| 51 | Suscripciones muertas | ✅ Prueba: AC-PN-07. |
| 52 | `/internal/*` sin secreto | ✅ Prueba: AC-PL-02. |
| 53 | Colores sueltos | ✅ Revisión: ningún hex en componentes de `src` (fuera del catálogo `/dev/ui`). |
| 54 | Blanco sobre mostaza, coral chico | ✅ Prueba: regla `color-contrast` de axe en 19 pantallas (T-81). |
| 55 | Bordes en tarjetas | ✅ Revisión: `Card` sin borde, con `shadow-card`. |
| 56 | Rotaciones aleatorias | ✅ Revisión: no hay `Math.random` en `src`; `nodeRotation(id)`. |
| 57 | Contenido tapado por la barra inferior | ✅ Revisión: las pantallas con `BottomNav` dejan `116px + safe-area-inset-bottom`. |
| 58 | Botones de ícono sin `aria-label` | ✅ Prueba: regla `button-name` de axe en 19 pantallas. |

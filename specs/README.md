# SilkLink · Especificación funcional y técnica

> Fuente de verdad para implementar la app. Deriva de `docs/plan.md` (v4, producto) y `docs/plan-cloudflare.md` (arquitectura, D-13..D-17). El diseño visual está en `docs/diseno/` y es igual de obligatorio que este spec. Si el código y el spec no coinciden, **el spec gana** hasta que se actualice explícitamente.

## Índice

| Archivo | Contenido | Fase |
|---|---|---|
| [00-modelo-de-datos.md](00-modelo-de-datos.md) | Tablas D1, restricciones, índices, triggers, guardas, servicios y matriz de permisos | 0 en adelante |
| [01-cuentas-y-grupos.md](01-cuentas-y-grupos.md) | Registro, sesión, perfil, grupos, invitaciones, salir, desactivar cuenta | 1 |
| [02-mapa-de-recuerdos.md](02-mapa-de-recuerdos.md) | Recuerdos, conexiones, fotos, vínculos, acomodo, tiempo real, papelera | 2 |
| [03-catalogo.md](03-catalogo.md) | Búsqueda externa, biblioteca personal, lista del grupo, estados, evaluaciones | 2 (mínimo) y 3 |
| [04-planes-y-notificaciones.md](04-planes-y-notificaciones.md) | Planes, recordatorios, push, preferencias, plan → recuerdo | 4 |
| [05-plataforma.md](05-plataforma.md) | Stack Cloudflare, PWA, tick programado, R2, tiempo real (`GroupRoom`), actividad, pruebas, bindings y despliegue | 0 en adelante |

## Cómo leer este spec

- **Reglas** (`R-XX-nn`): comportamiento obligatorio. Toda regla debe estar cubierta por al menos una prueba.
- **Criterios de aceptación** (`AC-XX-nn`): escenarios *Dado / Cuando / Entonces* que definen "terminado".
- **Contratos**: firmas de servicios del Worker (antes RPC), rutas HTTP y mensajes de tiempo real, con sus validaciones.
- **Decisiones (`D-nn`)**: confirmadas por el dueño del producto. Cambiar una exige actualizar este spec primero.

Prefijos: `CG` cuentas y grupos · `MR` mapa de recuerdos · `CA` catálogo · `PN` planes y notificaciones · `PL` plataforma · `DB` modelo de datos.

## Glosario

| Término | Significado |
|---|---|
| Grupo | Espacio compartido. Tipo `pareja` (máx. 2) o `grupo` (máx. 20). |
| Integrante | Usuario con fila activa en `group_members` (`left_at` nulo) y cuenta no desactivada. |
| Owner | Integrante con rol `owner`. Exactamente uno activo por grupo. |
| Recuerdo | Nodo del mapa: título, fecha, texto, fotos, vínculos. |
| Conexión | Arista manual no dirigida entre dos recuerdos del mismo grupo. |
| Item de catálogo | Peli, serie, anime o juego. Vive una sola vez en `catalog_items` (snapshot de la API o alta manual). |
| Biblioteca personal | Items de un usuario en `user_items`. **Privada.** |
| Lista del grupo | Items de un grupo en `group_items`. |
| Estado | `pending` / `in_progress` / `done`. Propio de cada contexto (biblioteca o grupo). |
| Evaluación | Nota única de un usuario para un item (`user_ratings`). Visible en todos sus contextos. |
| Borrado suave | Marcar `deleted_at`; nunca `DELETE` sobre datos de usuario. |
| Tick | Invocación programada cada 5 minutos que ejecuta tareas de fondo. |

## Principios transversales

1. **No se borran datos de usuario.** Toda eliminación es borrado suave y se puede restaurar. Solo las tablas técnicas (`cron_runs`, `api_rate_limits`) pueden purgarse.
2. **Privacidad por defecto.** La biblioteca personal y las notas de items que no están en un grupo nunca se exponen a otros usuarios.
3. **El Worker es la autoridad.** D1 no tiene RLS: todo acceso a datos pasa por la capa `worker/src/data/` con guardas obligatorias (spec 00 §4). Operaciones que tocan varias tablas o requieren validación cruzada viven en servicios que ejecutan un `db.batch` atómico. La base refuerza con restricciones y triggers (`forbid_delete`, `check_group_consistency`).
4. **Secretos solo en el Worker.** El navegador nunca recibe claves de APIs externas, R2, VAPID privada, `BETTER_AUTH_SECRET` ni `TICK_SECRET`.
5. **Español neutro**, un solo idioma. Fechas y horas siempre mostradas en la zona horaria del perfil del usuario.

## Decisiones confirmadas

| ID | Decisión |
|---|---|
| D-01 | Grupo tipo `pareja`: máximo 2 integrantes. Tipo `grupo`: máximo 20. |
| D-02 | Cualquier integrante puede crear invitaciones. Expiran a los 7 días. Usos por defecto: 1 en pareja, 10 en grupo. |
| D-03 | Solo el owner puede quitar integrantes y archivar el grupo. Si el owner sale, el rol pasa al integrante activo más antiguo. Cualquier integrante puede renombrar el grupo. |
| D-04 | La fecha de un recuerdo admite precisión día, mes o año ("verano 2019" = año 2019). |
| D-05 | Máximo 10 fotos por recuerdo. |
| D-06 | Un plan siempre tiene fecha **y hora**. |
| D-07 | Recordatorios por defecto: 1 día y 1 hora antes. Los define quien crea el plan y aplican a todos los integrantes. |
| D-08 | Notas en estrellas de 0,5 a 5, con medias estrellas (pasos de 0,5). Se puede quitar una evaluación (borrado suave). |
| D-09 | En el MVP, "anime" se busca en TMDB (series de animación). AniList queda para después. |
| D-10 | La reactivación de cuentas desactivadas la hace un administrador con un script. |
| D-11 | Solo modo claro en el MVP. Los colores viven en variables CSS para poder agregar un tema oscuro después sin tocar componentes. |
| D-12 | Dirección visual: **B · Pastel redondito** (ver `docs/diseno/`). Las direcciones A, C y D del lienzo son descartes y no se implementan. |

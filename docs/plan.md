# Plan inicial: SilkLink

> Documento base del proyecto. **Versión 4** (2-oct-2026): nombre SilkLink, notas en estrellas de 0,5 a 5, diseño elegido (B · Pastel redondito, con la mascota Seda), solo modo claro en el MVP y decisiones D-01 a D-12 confirmadas (ver `specs/README.md`).
>
> **Actualización 27-oct-2026:** la parte técnica cambió a Cloudflare (D-13..D-17). Las secciones §2 (fila "Backend"), §3 Stack, §5 Modelo de datos, §6 Seguridad (RLS y grants), §7 Tiempo real, las tareas técnicas de §8 y los riesgos de Supabase en §9 quedan **reemplazados** por `docs/plan-cloudflare.md` y los specs. Se conservan aquí como historia. El producto (§1, §4 y el resto de §2) no cambia.

## 1. Visión

Una web app instalable (PWA) para que grupos pequeños (parejas, amigos, familia) guarden cosas en común: pelis, series, anime y juegos, además de planes futuros y recuerdos. Cada grupo tiene su propio espacio con:

- Un **catálogo**: una biblioteca personal privada para cada uno y una lista compartida por grupo.
- Un **mapa de recuerdos** visual, tipo constelación de nodos conectados a mano.
- Una pestaña de **planes** con fecha y recordatorios por notificación push.

Proyecto personal y de aprendizaje, sin fecha límite.

## 2. Decisiones tomadas

| Tema | Decisión |
|---|---|
| Plataforma | Web app instalable (PWA), sin apps nativas separadas |
| Prioridad del MVP | Mapa de recuerdos |
| Conexión entre personas | Invitación por código o link |
| Grupos | Un usuario puede estar en varios; cada grupo/pareja tiene su propio mapa |
| Edición | Cualquier integrante puede crear, editar y borrar libremente (con papelera) |
| Mapa | Constelación de nodos; **conexiones solo manuales**; auto-acomodo inicial con reordenamiento manual |
| Contenido de un recuerdo | Texto, fecha, fotos propias y vínculos a items del catálogo; lugares como texto libre |
| Categorías de catálogo | Pelis, series, anime y juegos |
| Series y anime | Solo estado general (sin progreso por episodio) |
| Biblioteca personal | **Privada**: nadie más la ve |
| Estado (pendiente / en curso / visto) | **Por contexto**: cada biblioteca personal y cada grupo tiene el suyo; no se comparte |
| Evaluación | **Separada del estado**: una sola nota por persona, visible en todos los contextos donde aparezca el item |
| Calificaciones en el grupo | Nota de cada integrante + promedio del grupo + nota global de la API |
| Cuentas | Login con email + contraseña; "eliminar cuenta" = **desactivación sin borrar datos** |
| Datos borrados | Nada se elimina definitivamente; borrado suave con papelera |
| Tiempo real | Los cambios de otros integrantes se ven al instante |
| Recordatorios | Notificaciones push en la PWA instalada |
| Backend | Supabase + Cloudflare R2 (fotos) + Cloudflare Worker (reloj) + ruta en Vercel (trabajo programado) |
| Notas | Estrellas de 0,5 a 5 con medias estrellas; las notas globales de las APIs se convierten a la misma escala |
| Diseño | B · Pastel redondito: celeste, rosa, crema y lila; azul rey; mostaza para la acción principal; Fredoka + Nunito; mascota Seda (gusanito de seda). Ver `docs/diseno/` |
| Tema | Solo modo claro en el MVP |

## 3. Stack

- **Frontend:** Next.js (App Router) + TypeScript + Tailwind, con manifest y service worker (Serwist o equivalente) para PWA.
- **Base de datos, auth y realtime:** Supabase (Postgres, Auth, Realtime, RLS).
- **Correo de autenticación:** SMTP propio (Resend, SES o similar) conectado a Supabase Auth. Requiere un dominio propio.
- **Fotos:** Cloudflare R2, bucket privado, subida con URLs prefirmadas.
- **Mapa de recuerdos:** React Flow (xyflow); layout automático para nodos nuevos, posiciones manuales guardadas.
- **Búsqueda de contenido:** endpoints propios en Next.js que hacen de proxy a las APIs externas, con caché.
- **Tareas programadas:** Cloudflare Worker con cron cada 5 minutos que solo llama a una ruta protegida en Vercel; esa ruta hace el trabajo real (ver 3.1).
- **Push:** librería `web-push` de Node en la ruta de Vercel, con claves VAPID.
- **Despliegue:** Vercel (app y ruta de tareas) + Cloudflare (Worker y R2).

### 3.1 Tareas programadas: por qué el Worker solo hace de reloj

Límites verificados del plan gratis de Cloudflare Workers:

| Límite | Valor |
|---|---|
| Requests por día | 100.000 |
| CPU por invocación (HTTP y cron) | 10 ms |
| Duración máxima de un cron | 15 min |
| Cron triggers por cuenta | 5 |
| Subrequests por invocación | 50 |

Un cron cada 5 minutos son 288 invocaciones al día, muy lejos del límite. El problema es la **CPU de 10 ms**: cifrar y firmar cada notificación push consume CPU, así que enviar varios recordatorios desde el Worker podría cortarse. Esperar respuestas de red, en cambio, no cuenta como CPU.

Por eso el diseño queda así:

1. El **Worker** (cron `*/5 * * * *`) solo hace un `fetch` a `/api/cron/tick` en Vercel con un secreto en el header. Gasta casi nada de CPU.
2. La **ruta en Vercel** valida el secreto y:
   - reclama los recordatorios vencidos y envía los push;
   - hace una consulta real a Supabase, lo que mantiene el proyecto activo y evita la pausa de 7 días.
3. Si la ruta falla varias veces seguidas, se registra el error para poder revisarlo.

Esto resuelve los tres problemas detectados en la versión 1:

| Problema | Detalle verificado | Solución |
|---|---|---|
| Correos de registro y recuperación | El SMTP integrado de Supabase permite solo 2 correos por hora en todo el proyecto y está pensado solo para pruebas | SMTP propio desde la Fase 0; el límite por defecto sube a 30 por hora y es ajustable |
| Recordatorios con hora precisa | El cron de Vercel en plan Hobby corre como máximo una vez al día | El reloj lo pone el Worker cada 5 minutos |
| Ping anti-pausa | En repos públicos, GitHub desactiva los workflows programados tras 60 días sin actividad | El mismo tick consulta Supabase cada 5 minutos |

Alternativa si algún día se quiere todo dentro de Cloudflare: existen librerías de Web Push basadas en Web Crypto compatibles con Workers (por ejemplo `@block65/webcrypto-web-push` o PushForge), pero habría que medir si caben en los 10 ms de CPU.

### 3.2 APIs externas

| Categoría | API | Notas |
|---|---|---|
| Pelis y series | TMDB | Gratis para uso no comercial; el comercial requiere acuerdo aparte. Exige atribución. |
| Juegos | IGDB | Gratis para uso no comercial vía cuenta de Twitch con 2FA. Límite de 4 req/s. Solo desde servidor. |
| Anime | AniList (GraphQL) o Jikan | Revisar términos al integrarla. En el MVP, TMDB ya cubre bastante anime. |

**Notas en estrellas:** las notas de usuarios van de 0,5 a 5 estrellas, con medias estrellas. Las notas globales se normalizan a la misma escala: TMDB (0–10) se divide por 2; IGDB y AniList (0–100), por 20.

**Imágenes:** se eligen entre las que entregan las APIs (varios pósters y portadas por título) o se sube una propia. No se buscan imágenes sueltas en internet, por derechos de autor y enlaces que se rompen.

## 4. Módulos

### 4.1 Cuenta y grupos
- Registro con email y contraseña, verificación de correo y recuperación de contraseña (vía SMTP propio).
- Perfil con nombre, avatar y **zona horaria**.
- Crear grupo (nombre, tipo: pareja o grupo). Un usuario puede pertenecer a varios.
- Invitación por código o link con expiración y límite de usos; se puede regenerar o revocar. Si quien abre el link no tiene cuenta, se registra y entra directo al grupo.
- Selector de grupo activo en la barra superior.
- **Desactivar cuenta** (en lugar de eliminar):
  - Se marca el perfil como desactivado y se bloquea el inicio de sesión en Supabase Auth.
  - No se borra nada: biblioteca, notas, recuerdos, fotos y planes se conservan.
  - En los grupos, su contenido sigue visible con el nombre y la marca "cuenta desactivada".
  - Se dejan de enviar sus notificaciones push.
  - En el MVP, la reactivación la haces tú como administrador; más adelante puede ser un flujo propio.

### 4.2 Catálogo (pestañas: Pelis, Series, Anime, Juegos)

**Flujo de agregado:** escribir un título → el servidor busca en la API → se muestran resultados con póster → se elige uno → se elige imagen → se guarda un snapshot (título, año, géneros, sinopsis, nota global normalizada, imagen).

**Dos conceptos separados:**

| | Estado | Evaluación |
|---|---|---|
| Qué es | Pendiente / en curso / visto | "Ya lo evalué" + nota |
| Alcance | Solo el contexto donde lo cambias (tu biblioteca o un grupo) | Tuya, una sola, en todas partes |
| Ejemplo | Marcar "visto" en el grupo de amigos no cambia nada en tu biblioteca ni en el grupo con tu pareja | Ponerle 4 estrellas a Superman en cualquier lado hace que tus 4 estrellas aparezcan en tu biblioteca y en todos los grupos donde esté Superman |

**Reglas:**

1. **Biblioteca personal privada.** Solo tú ves tu biblioteca, sus estados y qué items contiene.
2. **Lista del grupo.** Cualquier integrante puede agregar items, con un estado propio del grupo que cualquiera puede cambiar.
3. **Evaluar desde cualquier lugar.** Al evaluar un item (desde tu biblioteca o desde un grupo):
   - se guarda tu nota única;
   - si el item no estaba en tu biblioteca, aparece en ella en la sección "Evaluados", **sin estado**;
   - no se cambia ningún estado en ningún contexto.
4. **Cambiar una nota** la actualiza en tu biblioteca y en todos los grupos a la vez.
5. **Agregar al grupo un item que ya evaluaste:** tu nota aparece automáticamente en el grupo. Quien no lo haya evaluado figura como "sin evaluar".
6. **Qué ve el grupo de tus notas:** solo las de items que están en la lista de ese grupo. Las notas de items que solo están en tu biblioteca siguen privadas.

**Calificaciones visibles en el grupo:** nota de cada integrante (o "sin evaluar"), promedio del grupo (solo con notas existentes) y nota global de la API.

**Vistas de la biblioteca personal:** filtros por estado (pendiente, en curso, visto) y una sección "Evaluados" con todo lo que tiene nota, tenga o no estado.

**Nota sobre "cosas en común":** como la biblioteca es privada, lo "en común" del grupo es su lista compartida. Ya no se cruzan bibliotecas personales para detectar coincidencias. Si más adelante se quiere, puede agregarse como opción voluntaria ("comparar mi biblioteca con este grupo").

### 4.3 Mapa de recuerdos (núcleo del MVP)
- Un mapa por grupo. Cada recuerdo es un nodo con título, descripción, fecha, fotos y autor.
- **Conexiones solo manuales:** el usuario une dos recuerdos arrastrando de uno a otro. Opcionalmente, una etiqueta corta en la conexión.
- **Acomodo:** los nodos nuevos se ubican automáticamente (por fecha, cerca de los recuerdos más próximos en el tiempo) y luego se pueden arrastrar. La posición queda guardada para todo el grupo.
- Vínculos a items de la lista del grupo y lugares como texto libre. (No se pueden vincular items de bibliotecas personales, porque son privadas.)
- Fotos con miniatura generada en el navegador al subir; la foto completa se carga solo al abrir el recuerdo.
- Edición en tiempo real con "última escritura gana", suficiente para grupos pequeños.
- Filtros por persona, rango de fechas e item vinculado.

### 4.4 Planes
- Plan con título, fecha y hora, item opcional de la lista del grupo y notas.
- Recordatorios push configurables (ej. 1 día antes y 1 hora antes). La hora del plan se guarda en UTC y se muestra en la zona horaria de cada integrante.
- Un plan cumplido puede convertirse en recuerdo con un clic, conservando item y fecha.

### 4.5 Notificaciones
- Suscripción push por dispositivo.
- Tipos: recordatorio de plan, invitación a grupo, cambios en el grupo (configurable por usuario).
- En iPhone, push solo funciona con la PWA instalada en la pantalla de inicio (iOS 16.4+). La app muestra una guía de instalación.
- Suscripciones que el servicio de push rechaza como vencidas se marcan inactivas (no se borran).

### 4.6 Papelera e historial
- Borrado suave en recuerdos, conexiones, fotos, planes e items del grupo.
- La papelera del grupo muestra lo borrado y permite restaurarlo. No hay purga automática, coherente con no borrar datos.
- Registro de actividad del grupo ("Ana editó el recuerdo X", "Juan agregó Superman", "Ana restauró una foto").

## 5. Modelo de datos (borrador)

```
profiles(id → auth.users, display_name, avatar_url, timezone,
         deactivated_at NULL, created_at)

groups(id, name, kind, created_by, created_at, deleted_at NULL)
group_members(group_id, user_id, role, joined_at, left_at NULL)   PK (group_id, user_id)
group_invites(id, group_id, code, expires_at, max_uses, uses, revoked)

catalog_items(id, source, external_id, media_type, title, year, genres[],
              overview, global_rating_5, image_url, raw_snapshot jsonb, fetched_at)
              UNIQUE (source, external_id)

-- Evaluación: una nota por persona e item, visible en todos sus contextos.
user_ratings(user_id, catalog_item_id, rating, rated_at, updated_at)
             PK (user_id, catalog_item_id)

-- Biblioteca personal privada. El estado es opcional (NULL = solo evaluado).
user_items(user_id, catalog_item_id, status NULL, notes, custom_image_url NULL,
           created_at, updated_at, deleted_at NULL)
           PK (user_id, catalog_item_id)

-- Lista del grupo. Estado propio del grupo.
group_items(id, group_id, catalog_item_id, status, added_by,
            created_at, updated_at, deleted_at NULL)
            UNIQUE (group_id, catalog_item_id)

memories(id, group_id, title, body, happened_on, pos_x, pos_y,
         created_by, updated_at, deleted_at NULL)
memory_edges(id, group_id, from_memory_id, to_memory_id, label NULL, deleted_at NULL)
memory_links(id, memory_id, group_item_id NULL, place_text NULL)
memory_photos(id, memory_id, r2_key, r2_thumb_key, width, height,
              uploaded_by, deleted_at NULL)

plans(id, group_id, title, starts_at timestamptz, group_item_id NULL, notes,
      created_by, deleted_at NULL)
plan_reminders(id, plan_id, user_id, remind_at timestamptz, sent_at NULL)
push_subscriptions(id, user_id, endpoint, p256dh, auth, created_at, disabled_at NULL)

activity_log(id, group_id, actor_id, action, entity_type, entity_id, created_at)
cron_runs(id, started_at, finished_at, ok, error NULL)
```

Notas:
- **Evaluar** = `upsert` en `user_ratings` + asegurar fila en `user_items` (con `status` en NULL si no existía). Nunca toca `group_items.status`.
- **Cambiar estado** en tu biblioteca = `user_items.status`; en un grupo = `group_items.status`. Son independientes.
- **Vista del grupo:** función SQL que devuelve cada `group_item` con la nota de cada integrante leída desde `user_ratings`, el promedio y la nota global.
- **Recordatorios sin duplicados:** la ruta los reclama con `UPDATE plan_reminders SET sent_at = now() WHERE sent_at IS NULL AND remind_at <= now() RETURNING ...`, así un tick repetido no envía dos veces.
- **Integrantes desactivados:** se filtran de los recordatorios y del envío de push, pero sus datos siguen visibles en el grupo.

## 6. Seguridad y privacidad

- RLS en todas las tablas. Reglas base:
  - **Datos de grupo:** solo integrantes activos del grupo leen y escriben.
  - **`user_items`:** solo el dueño lee y escribe.
  - **`user_ratings`:** el dueño lee y escribe. Otro usuario solo puede leer una nota si ambos son integrantes de un mismo grupo **y** ese item está en la lista de ese grupo (sin borrar).
- La regla de `user_ratings` es la más delicada: conviene implementarla con una función `SECURITY DEFINER` y cubrirla con pruebas que verifiquen que una nota de un item solo personal nunca se filtra.
- Grants explícitos para la Data API de Supabase en las tablas nuevas (requisito vigente en proyectos nuevos). Revisar la documentación oficial al crear el esquema.
- Códigos de invitación aleatorios, con expiración y revocación.
- Claves de TMDB, IGDB/Twitch, R2, SMTP y VAPID solo en variables de entorno del servidor. El Worker solo guarda la URL de la ruta y el secreto del tick.
- Fotos: el servidor valida tipo y tamaño y emite URLs prefirmadas de corta duración; el cliente comprime antes de subir. Bucket privado; se sirven con URLs firmadas solo a integrantes.
- Desactivar cuenta bloquea el acceso sin borrar datos. Salir de un grupo marca `left_at`: la persona deja de ver el grupo y su contenido se queda.

## 7. Tiempo real

- **Postgres Changes** por grupo para datos guardados: `memories`, `memory_edges`, `memory_photos`, `group_items`, `plans`.
- **Notas:** al evaluar, el cliente emite un aviso por **Broadcast** a los grupos donde está el item y los demás refrescan la vista de ese item. Así no se exponen eventos de `user_ratings` de items privados.
- **Broadcast** también para lo efímero: posición de un nodo mientras se arrastra; al soltarlo se guarda en la base.
- **Presence** para mostrar quién está viendo el mapa en ese momento.
- Al reconectar, refrescar el estado del grupo para cubrir eventos perdidos.

## 8. Hoja de ruta por fases

**Fase 0: base**
- Repo, Next.js, Tailwind, proyecto Supabase, esquema inicial con RLS y grants.
- SMTP propio conectado a Supabase Auth.
- Ruta `/api/cron/tick` (por ahora solo la consulta anti-pausa) + Worker con cron que la llama.
- PWA mínima instalable.

**Fase 1: cuentas y grupos**
- Registro, verificación, recuperación, perfil con zona horaria.
- Crear grupo, invitaciones por código o link, selector de grupo, salir de un grupo.
- Desactivar cuenta.

**Fase 2: mapa de recuerdos (MVP)**
- Crear, editar y borrar recuerdos con papelera; conexiones manuales; acomodo automático de nodos nuevos con posiciones manuales.
- Fotos con R2 y miniaturas.
- Realtime (Postgres Changes, Broadcast y Presence).
- Lista del grupo mínima con **alta manual** (título, año, imagen propia) para poder vincular items desde ya.

**Fase 3: catálogo completo**
- Proxy a TMDB e IGDB, elección de resultado e imagen, snapshot en caché.
- Biblioteca personal privada, estados por contexto, evaluación única y vista de notas del grupo.
- Anime con AniList si TMDB no alcanza.

**Fase 4: planes y push**
- Pestaña de planes, suscripción push, envío de recordatorios desde la ruta del tick, guía de instalación para iPhone.
- Convertir un plan cumplido en recuerdo.

**Fase 5: pulido**
- Registro de actividad, filtros del mapa, estados vacíos, accesibilidad, rendimiento en móvil, exportar datos.

## 9. Riesgos y puntos abiertos

- **Pausa de Supabase:** el plan gratis pausa proyectos tras 7 días sin actividad. El tick lo evita mientras funcione; `cron_runs` permite detectar fallas. Alternativa definitiva: plan Pro (25 USD al mes).
- **Almacenamiento sin purga:** como no se borra nada, R2 (10 GB gratis) y la base (500 MB gratis) crecen siempre. Con fotos comprimidas debería alcanzar mucho tiempo para grupos chicos; conviene mostrar el uso en un panel de administración.
- **Privacidad de notas:** la regla de visibilidad de `user_ratings` es el punto con más riesgo de filtración; necesita pruebas automáticas.
- **Términos de APIs:** TMDB e IGDB son gratis solo para uso no comercial.
- **Push en iPhone:** solo con la PWA instalada.
- **Conflictos de edición:** "última escritura gana" basta para grupos chicos.
- **Rendimiento del mapa en celular:** con muchos nodos y fotos, React Flow puede ponerse lento; usar miniaturas, renderizar solo nodos visibles y probar temprano con 200+ recuerdos.
- **Por definir:** nombre de la app, identidad visual, dominio (necesario para el SMTP), idioma.

## 10. Convenciones para trabajar con agentes

- Un `SPEC.md` por módulo (cuentas y grupos, mapa, catálogo, planes) derivado de este plan, con criterios de aceptación.
- Las reglas de la sección 4.2 van como casos de prueba explícitos, por ejemplo:
  - Marcar "visto" en un grupo no cambia `user_items.status` ni el estado de otro grupo.
  - Evaluar desde un grupo crea `user_ratings` y una fila en `user_items` con `status` NULL.
  - Un integrante no puede leer la nota de otro para un item que no está en la lista de un grupo común.
- Reglas de repo: TypeScript estricto, Zod en todos los endpoints, ninguna clave en el cliente, toda tabla nueva nace con RLS, grants y `deleted_at` si es editable.
- Migraciones SQL versionadas en el repo; nada de cambios manuales en el panel de Supabase.
- Cada fase termina con una demo funcional antes de empezar la siguiente.

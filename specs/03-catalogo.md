# 03 · Catálogo

## Objetivo

Que cada persona lleve su biblioteca privada de pelis, series, anime y juegos, y que cada grupo tenga una lista compartida con su propio estado. Las notas son una sola por persona y aparecen en todos los lugares donde está el item.

## Alcance

**Fase 2 (mínimo):** alta manual de items (título, año, tipo, imagen propia) y lista del grupo con estados, para poder vincular items desde recuerdos y planes.

**Fase 3 (completo):** búsqueda en TMDB e IGDB, elección de imagen, biblioteca personal, evaluaciones, vista de notas del grupo.

**No incluye:** progreso por episodio, reseñas de texto, recomendaciones, comparación de bibliotecas, AniList (D-09).

## Conceptos

| | Estado | Evaluación |
|---|---|---|
| Valores | `pending` (Pendiente), `in_progress` (En curso), `done` (Terminado) | Estrellas de 0,5 a 5, con medias estrellas (D-08) |
| Dónde vive | `user_items.status` (biblioteca) y `group_items.status` (cada grupo) | `user_ratings` (una por usuario e item) |
| Alcance | Solo el contexto donde se cambia | Todos los contextos del usuario |
| Quién lo cambia | Biblioteca: su dueño. Grupo: cualquier integrante | Solo su dueño |

Etiquetas visibles: `pending` → "Pendiente"; `in_progress` → "Viendo" (pelis, series, anime) o "Jugando" (juegos); `done` → "Vista/Visto" o "Jugado" según el género gramatical del tipo (peli → "Vista", serie → "Vista", anime → "Visto", juego → "Jugado"). Items de la biblioteca sin estado muestran "Sin estado".

## Pantallas y rutas

Diseño de cada pantalla: `docs/diseno/pantallas.md` (sección D).

| Ruta | Pantalla |
|---|---|
| `/biblioteca?tipo=movie\|series\|anime\|game&estado=...` | Biblioteca personal privada, con pestañas por tipo y filtro por estado o "Evaluados" |
| `/g/[groupId]/catalogo?tipo=...` | Lista del grupo, agrupada por estado |
| `/item/[catalogItemId]` | Ficha del item (datos de la API, mi estado, mi nota, mis notas privadas, grupos donde está) |
| Diálogo "Agregar" | Búsqueda → resultados → imagen → destino |

## Reglas

### Búsqueda y alta
- **R-CA-01** El diálogo "Agregar" pide tipo y texto. La búsqueda se dispara tras 350 ms sin escribir y al menos 2 caracteres.
- **R-CA-02** Fuente por tipo: `movie` → TMDB `/search/movie`; `series` → TMDB `/search/tv`; `anime` → TMDB `/search/tv` filtrando género animación (D-09); `game` → IGDB `games` (búsqueda por nombre, excluyendo DLC y ediciones cuando sea posible).
- **R-CA-03** Cada resultado muestra póster, título, año y, si existe, título original. Máximo 20 resultados.
- **R-CA-04** Al elegir un resultado, el servidor importa el detalle y hace upsert en `catalog_items` por `(source, external_id)`. Si ya existe y `fetched_at` tiene menos de 30 días, no vuelve a consultar la API.
- **R-CA-05** Datos guardados: título, título original, año, géneros (en español cuando la API lo permita, `language=es-ES` en TMDB), sinopsis, nota global normalizada a estrellas 0–5 con un decimal (TMDB `vote_average / 2`; IGDB `total_rating / 20`), imagen por defecto e `image_options` (hasta 12 pósters o portadas).
- **R-CA-06** Paso de imagen: se muestran las opciones de la API y "Subir una propia". La imagen elegida, si no es la por defecto, se guarda como `custom_image_url` del contexto donde se agrega (biblioteca o grupo). La imagen propia se recorta 2:3, se comprime a 600×900 WebP y se sube a R2.
- **R-CA-07** Paso de destino: "Mi biblioteca" o un grupo (selector). Por defecto, el contexto desde el que se abrió el diálogo.
- **R-CA-08** Alta manual (siempre disponible como "No lo encuentro"): tipo, título (1–120), año opcional e imagen propia opcional. Crea `catalog_items` con `source = 'manual'`.
- **R-CA-09** Agregar a un grupo un item que ya está en su lista no lo duplica; si estaba borrado, lo restaura con estado `pending`.
- **R-CA-10** La UI muestra la atribución de TMDB ("Este producto usa la API de TMDB pero no está respaldado ni certificado por TMDB") en la ficha de items de TMDB y en una página "Acerca de". Igual para IGDB.

### Biblioteca personal
- **R-CA-11** Solo su dueño ve la biblioteca, sus estados y sus notas privadas. Ninguna consulta, función ni canal de tiempo real la expone a otros (DB-T05).
- **R-CA-12** Un item de la biblioteca puede tener estado, nota o ambos. La biblioteca muestra los items activos que tienen estado, nota activa o notas privadas; uno que se queda sin ninguno de los tres (por ejemplo, tras quitar su evaluación) deja de mostrarse sin borrarse. Vista "Evaluados": items con nota activa, con o sin estado.
- **R-CA-13** Quitar un item de la biblioteca es borrado suave de `user_items`; **no** quita su evaluación (sigue visible en los grupos donde esté el item).
- **R-CA-14** Acción "Llevar a un grupo" desde la biblioteca o la ficha: agrega el item a la lista del grupo elegido con estado `pending` (es una acción explícita de compartir).

### Lista del grupo
- **R-CA-15** Cualquier integrante agrega items, cambia su estado o los quita (borrado suave, va a la papelera).
- **R-CA-16** Cambiar el estado en un grupo no modifica la biblioteca ni otros grupos.
- **R-CA-17** La lista se muestra en secciones En curso → Pendiente → Terminado, ordenadas por última actualización. Filtro por tipo con pestañas.
- **R-CA-18** Cada item muestra: imagen, título, año, nota global, promedio del grupo (si hay al menos una nota) y una fila de avatares de integrantes con su nota o "sin evaluar".

### Evaluaciones
- **R-CA-19** Evaluar está disponible en la biblioteca, en la ficha y en cada item de la lista del grupo, con un control de 5 estrellas que admite medias estrellas (toque en la mitad izquierda = media). En móvil, arrastrar sobre las estrellas ajusta la nota.
- **R-CA-20** Evaluar: guarda la nota (upsert en `user_ratings`, `deleted_at = null`) y, si el item no está en la biblioteca, crea `user_items` con `status = null`. No cambia ningún estado.
- **R-CA-21** Cambiar la nota en cualquier contexto la cambia en todos (hay una sola fila).
- **R-CA-22** Quitar la evaluación (D-08) es borrado suave de la nota; desaparece de todos los contextos.
- **R-CA-23** En un grupo, la nota de un integrante es visible solo si el item está en la lista activa de ese grupo. El promedio usa solo notas de integrantes activos.
- **R-CA-26** En un grupo solo se ven las notas puestas o vueltas a guardar **después** de que el item entró a la lista (alta o restauración, `group_items.listed_at`) y después de que la persona entró al grupo (`group_members.joined_at`). Excepción: quien puso el item en la lista comparte su nota previa (agregar es compartir). Una nota previa oculta sigue siendo de su dueño: en su chip ve "sin evaluar" como los demás y puede mostrarla volviéndola a guardar ("Mostrarla") o cambiándola. Así nadie puede sondear notas agregando y quitando un item (T-66).
- **R-CA-24** Integrantes desactivados o que salieron no aparecen en los avatares de nota ni cuentan para el promedio.
- **R-CA-27** *Nota fuera de escala* (T-92): en la ficha, además de las estrellas, se puede escribir un número de −1000 a 1000 con un decimal como máximo (10, 100, −10, 4,9). Se muestra tal cual en todos los lugares donde se ve la nota; en promedios, filtros y estrellas cuenta acotado a 0,5–5 y redondeado a 0,5 (10 → 5, −10 → 0,5, 4,9 → 5). Un número que ya es una nota normal (4,5) se guarda como estrellas. Evaluar con estrellas borra el número especial.
- **R-CA-28** *Notas por temporada* (T-94): en series y anime cada persona puede evaluar temporadas (1 a 200) en la ficha. Mientras tenga alguna, su nota del item es el promedio de sus temporadas redondeado a 0,5, sin número especial, y se ve en los grupos como cualquier nota.
- **R-CA-29** Con temporadas evaluadas la nota del item no se pone a mano (`rating_from_seasons`). "Quitar" la nota del item quita también sus temporadas.
- **R-CA-30** Las temporadas son privadas: nadie más las ve, solo la nota del item. Quitar una temporada recalcula el promedio; al quitar la última, la nota del item queda como estaba y vuelve a ser editable.
- **R-CA-31** *Etiquetas del grupo* (T-93): cualquier integrante puede poner etiquetas de texto libre (1 a 40 caracteres, como "SOLOS" o "Remote Play") a un item de la lista del grupo, y quitar cualquiera. Son del grupo: las ven todos sus integrantes, no salen de ese grupo ni llegan a la biblioteca. Quitar es borrado suave.
- **R-CA-32** Un item no repite etiquetas sin distinguir mayúsculas (agregar "solos" donde ya está "SOLOS" no hace nada) y tiene como máximo 20 activas (`too_many_tags`).
- **R-CA-33** "Filtros" de la lista del grupo incluye "Etiquetas": muestra los items que tienen cualquiera de las elegidas. El filtro vive en la URL (`?et=`).
- **R-CA-34** Fecha de terminado (T-97): al pasar un item de la lista del grupo a `done` se guarda `done_at` = ahora; al salir de `done` se borra; repetir `done` no la cambia. Cualquier integrante la cambia a mano desde la ficha (`doneAt`), solo si el item está o queda terminado (si no, no cambia nada) y nunca más de un día en el futuro (`invalid_input`). Lo terminado antes de existir la columna no tiene fecha. La lista y la ficha la devuelven (`doneAt`).
- **R-CA-25** Cuando un integrante evalúa un item que está en la lista de un grupo, los demás integrantes con el catálogo abierto ven la nota actualizada sin recargar (señal `rating_changed` de `GroupRoom`).

## Contratos

### Servicios

```ts
createManualItem(actor, {mediaType, title, year?, imageUrl?}): catalogItemId

rateItem(actor, {catalogItemId, rating})
  // valida 0,5 ≤ nota ≤ 5 en pasos de 0,5; en un batch: upsert user_ratings (deleted_at = null)
  // y asegura user_items (status null; restaura si estaba borrado). Nunca toca group_items.
  // Después: señal rating_changed a cada GroupRoom de los grupos activos del usuario cuya lista contiene el item.

unrateItem(actor, {catalogItemId})                       // borrado suave + misma señal

addGroupItem(actor, {groupId, catalogItemId, customImageUrl?}): groupItemId
  // requireMember; INSERT … ON CONFLICT(group_id, catalog_item_id) DO UPDATE SET deleted_at = null, status = 'pending'.

groupItemsWithRatings(actor, {groupId, mediaType?, groupItemId?})
  // requireMember. Una sola consulta: group_items activos del grupo
  // JOIN catalog_items
  // LEFT JOIN user_ratings de integrantes ACTIVOS del grupo (left_at null, cuenta no desactivada), deleted_at null.
  // Por cada group_item:
  // { id, status, doneAt, updatedAt, customImageUrl,
  //   item: {id, source, mediaType, title, year, genres, globalRating5, imageUrl},
  //   ratings: [{userId, rating}],
  //   groupAvg: number | null }
```

Estados, notas privadas e imagen propia de la biblioteca: `data/userItems`, siempre con `user_id = actor.userId`.

### Rutas HTTP

| Método y ruta | Parámetros | Respuesta |
|---|---|---|
| `GET /api/catalogo/buscar` | `tipo`, `q` (2–100) | `[{source, externalId, mediaType, title, originalTitle, year, posterUrl}]` |
| `POST /api/catalogo/importar` | `{source, externalId, mediaType}` | `{catalogItemId, imageOptions: [{url, kind}]}` |
| `POST /api/catalogo/manual` | `{mediaType, title, year?, imageUrl?}` | `{catalogItemId}` |
| `GET /api/catalogo/:catalogItemId` | — | ficha: datos del item, mi estado, mi nota, mis notas privadas, mis grupos donde está |
| `GET /api/biblioteca` | `tipo?`, `estado?` o `evaluados=1` | items de mi biblioteca |
| `PUT /api/biblioteca/:catalogItemId` | `{status?, notes?, customImageUrl?}` | `204` |
| `PATCH /api/biblioteca/:catalogItemId` | `{deleted: boolean}` | `204` |
| `PUT /api/notas/:catalogItemId` | `{rating}` o `{custom}` (R-CA-27) | `204` (`rateItem`); `409 rating_from_seasons` con temporadas |
| `DELETE /api/notas/:catalogItemId` | — | `204` (`unrateItem`; es un borrado suave, no un `DELETE` en la base; también quita las temporadas) |
| `PUT /api/notas/:catalogItemId/temporadas/:season` | `{rating}` | `204` (`rateSeason`, R-CA-28); `seasons_not_allowed` si no es serie ni anime |
| `DELETE /api/notas/:catalogItemId/temporadas/:season` | — | `204` (`unrateSeason`, R-CA-30) |
| `GET /api/g/:groupId/catalogo` | `tipo?` | `groupItemsWithRatings` |
| `POST /api/g/:groupId/catalogo` | `{catalogItemId, customImageUrl?}` | `{groupItemId}` (`addGroupItem`) |
| `PATCH /api/g/:groupId/catalogo/:groupItemId` | `{status?, customImageUrl?, deleted?, doneAt?}` | `204` (`doneAt`: R-CA-34) |
| `POST /api/g/:groupId/catalogo/:groupItemId/etiquetas` | `{label}` (1–40) | `201 {id}` (R-CA-31/32; si ya estaba, el id de la existente); `too_many_tags` |
| `PATCH /api/g/:groupId/etiquetas/:tagId` | `{deleted: true}` | `204` (borrado suave) |
| `POST /api/subidas/portada` | `{contentType, bytes}` | `{uploadUrl, key}` (se guarda la clave `covers/...`; se firma al mostrar, T-08) |

- Requieren sesión. Límite por usuario: 30 búsquedas por minuto (`429` si se excede, `hitRateLimit` en D1).
- Búsquedas cacheadas 24 h por `(tipo, q normalizada)` con la **Cache API** del Worker (`caches.default`, clave sintética sin datos del usuario).
- IGDB: el token de Twitch (client credentials) se obtiene en el Worker, se guarda en `service_tokens` y se reutiliza hasta su vencimiento; ante `429` se reintenta con espera exponencial (máx. 3 intentos).
- Importar escribe `catalog_items` como proceso del sistema (no lleva `created_by`).
- Imágenes externas: se muestran directo desde `image.tmdb.org` e `images.igdb.com` (permitidos en la CSP `img-src`).

### Tiempo real

- `change` de `group_items` por el socket del grupo.
- `signal` `rating_changed {catalogItemId}`: el cliente vuelve a pedir ese item con `GET /api/g/:groupId/catalogo?groupItemId=…`. La señal nunca lleva la nota (T-07).

## Casos borde

- Item importado de TMDB que luego cambia de datos: se refresca solo al reimportar pasados 30 días.
- Dos integrantes agregan el mismo item al mismo tiempo: la restricción única hace que el segundo reciba el existente.
- Usuario evalúa un item que solo está en su biblioteca y después otro integrante lo agrega al grupo: su nota **no** aparece hasta que la vuelva a guardar o la cambie (R-CA-26). Si lo agrega él mismo, su nota aparece desde ese momento.
- Un item se quita de la lista y se restaura: cuenta como recién agregado; las notas anteriores se ocultan salvo la de quien lo restauró (R-CA-26).
- Alguien entra a un grupo con notas puestas antes: no se ven en ese grupo hasta que las vuelva a guardar (R-CA-26).
- La API externa no responde: el diálogo muestra el error y ofrece el alta manual.

## Criterios de aceptación

- **AC-CA-01** *Dado* el diálogo Agregar con tipo "Peli", *cuando* se escribe "superman", *entonces* aparecen resultados con póster y año, y al elegir uno se puede escoger entre varias imágenes.
- **AC-CA-02** *Dado* un item en la lista del grupo con estado Pendiente, *cuando* un integrante lo marca "Visto", *entonces* cambia para todos en ese grupo y no cambia en la biblioteca de nadie ni en otros grupos.
- **AC-CA-03** *Dado* un item del grupo que el usuario no tiene en su biblioteca, *cuando* lo evalúa con 4 estrellas, *entonces* aparece en su biblioteca en "Evaluados" sin estado, y sus 4 estrellas se ven en todos sus grupos que tengan ese item.
- **AC-CA-04** *Dado* un usuario que cambia su nota de 4 a 3,5 estrellas en su biblioteca, *entonces* el grupo muestra 3,5 y el promedio se recalcula en menos de 2 s para quien tenga la lista abierta.
- **AC-CA-05** *Dado* un usuario con un item evaluado solo en su biblioteca, *entonces* ningún otro usuario puede saber que ese item existe en su biblioteca ni su nota, tampoco agregando ese item a la lista de un grupo que comparten (R-CA-26).
- **AC-CA-06** *Dado* un item que no existe en las APIs, *cuando* se usa "No lo encuentro", *entonces* se crea con título, año e imagen propia y se puede vincular desde un recuerdo.
- **AC-CA-08** *Dado* un usuario que escribe 10 como nota fuera de escala de una peli de la lista, *entonces* el grupo ve "10" en su chip y el promedio la cuenta como 5 (R-CA-27).
- **AC-CA-09** *Dado* un usuario que evalúa las temporadas 1, 2 y 3 de una serie con 4, 5 y 4, *entonces* su nota de la serie es 4,5 y el otro integrante ve 4,5 pero no las temporadas (R-CA-28, R-CA-30).
- **AC-CA-10** *Dado* un juego de la lista de un grupo, *cuando* un integrante le pone la etiqueta "SOLOS", *entonces* el otro integrante la ve en la vista Lista (T-97), puede filtrar la lista por ella y la etiqueta no aparece en otros grupos que tengan el mismo juego (R-CA-31, R-CA-33).
- **AC-CA-07** *Dado* un juego de IGDB con `total_rating` 87, *entonces* su nota global se muestra como 4,4 estrellas (87 / 20 = 4,35, redondeado a un decimal).

## Pruebas obligatorias

- Acceso (Vitest en Workers): DB-T05, DB-T06; `rateItem` crea `user_items` con `status` nulo y no toca `group_items`; cambiar estado en un grupo no altera otros contextos; la señal `rating_changed` solo llega a grupos cuya lista contiene el item.
- Unitarias: normalización de respuestas de TMDB e IGDB a la forma común; normalización de notas.
- E2E: AC-CA-02, AC-CA-03, AC-CA-04 (dos navegadores), AC-CA-06. Las APIs externas se simulan con MSW en pruebas.

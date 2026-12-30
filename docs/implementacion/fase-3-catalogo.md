# Fase 3 · Catálogo completo

**Objetivo:** buscar pelis, series, anime y juegos en TMDB/IGDB, agregarlos a un grupo o a la biblioteca personal privada, cambiar estados por contexto, evaluar con estrellas (una sola nota por persona e item) y ver las notas y el promedio del grupo en vivo.

**Prerrequisito:** Fase 2 completa (tablas del catálogo ya creadas en `0005_catalogo_base.sql`).

**Spec:** `specs/03-catalogo.md` completo; `specs/00` §3.3, §5, §6 (servicios CA), §7 (señal `rating_changed`), DB-T05, DB-T06.

**Diseño:** `pantallas.md` D1–D5. Mockups `CatalogoMovilB`, `CatalogoEscritorioB`, `FichaMovilB`, `AgregarMovilB`, `AgregarEscritorioB`, `AgregarManualMovilB`, `BibliotecaMovilB`, `BibliotecaEscritorioB`. Componentes §7.6 `StatusPill`, §7.16 `StarRating`, §7.17 `PosterCard`.

**Patrones:** §5.3 (`rateItem`), §5.4 (`groupItemsWithRatings`), §5.5 (límite), §9 (notas), §11 (APIs).

> **Lo más delicado de la fase es la privacidad de las notas** (plan §9, errores comunes 16). Sin RLS de respaldo, las pruebas DB-T05 y DB-T06 son la única red: escríbelas **antes** que la UI.

### Conceptos que no se pueden mezclar (spec 03, "Conceptos")
| Concepto | Dónde vive | Quién lo ve | Lo cambia |
|---|---|---|---|
| Estado en un grupo | `group_items.status` | Integrantes del grupo | Cualquier integrante, solo en ese grupo |
| Estado personal | `user_items.status` (puede ser `null`) | Solo el dueño | El dueño, solo en su biblioteca/ficha |
| Nota | `user_ratings.rating` (una fila por persona e item) | El dueño siempre; integrantes solo si el item está en la lista activa de un grupo común | El dueño, desde cualquier contexto |
| Notas privadas | `user_items.notes` | Solo el dueño | El dueño |

Evaluar **no** cambia ningún estado. Cambiar un estado **no** evalúa (errores comunes 46).

---

## Tareas

### 3.1 Servicios de notas (`worker/src/data/notas.ts`, `worker/src/services/notas.ts`)
No hace falta migración de tablas (ya existen). Si se necesita un índice nuevo (por ejemplo `user_ratings (catalog_item_id) WHERE deleted_at IS NULL`), va en `0008_notas.sql`.
- [x] `rateItem` copiando patrones §5.3: valida con `isValidRating` (`invalid_rating`); upsert en `user_ratings` con `deleted_at = NULL`; asegura `user_items` (insert con `status` nulo o restaura si estaba borrado **sin tocar su estado ni sus notas**) (R-CA-20).
- [x] `unrateItem`: `deleted_at = now` en la nota (R-CA-22). No toca `user_items`.
- [x] `groupItemsWithRatings` copiando patrones §5.4 (respuesta tipada, T-03).
- [x] Señal `rating_changed` desde el servicio después de `rateItem` y `unrateItem`: por cada grupo activo del usuario donde el item está en la lista activa, `room(groupId).notify({type: "signal", kind: "rating_changed", catalogItemId})`. **No** incluir la nota: el cliente la vuelve a pedir por la API (T-07).
- [x] `hitRateLimit` (patrones §5.5).
- [x] Rutas de spec 03 "Rutas HTTP" (`/api/notas/*`, `/api/biblioteca/*`, `/api/g/:groupId/catalogo*`).

**Pruebas** `worker/test/acceso/notas.test.ts` (escribirlas primero):
- [x] DB-T05: B no puede obtener `user_ratings` ni `user_items` de A por **ninguna** ruta (`/api/biblioteca`, `/api/catalogo/:id`, `/api/notas/*` responden solo datos de B).
- [x] DB-T06: A evalúa un item que **no** está en la lista del grupo común → `GET /api/g/:id/catalogo` como B no lo devuelve. Se agrega a la lista → aparece la nota de A. Se quita de la lista (borrado suave) → desaparece.
- [x] R-CA-24: A sale del grupo o desactiva su cuenta → su nota deja de aparecer y no cuenta en `groupAvg`.
- [x] `rateItem(…, 4.3)` y `rateItem(…, 0)` fallan; `4.5` funciona; evaluar dos veces actualiza la misma fila (R-CA-21).
- [x] Evaluar crea `user_items` con `status` nulo; evaluar de nuevo no cambia un `status` existente.
- [x] Marcar `group_items.status = 'done'` no cambia `user_items.status` (y viceversa).
- [x] La señal `rating_changed` no contiene la nota y solo llega a sockets de grupos cuya lista contiene el item (socket de prueba en otro grupo de A no recibe nada).
- [x] `GET /api/g/:id/catalogo` de un grupo ajeno → `403 not_member`.

**Verificado (3.1):** `worker/test/acceso/notas.test.ts` (16 pruebas, escritas antes que el código) y `shared/notas.test.ts`. Sin migración: `ratings_by_item` ya existe desde `0004`. Decisiones en T-55.

### 3.2 APIs externas (Worker)
- [x] `worker/src/lib/tmdb.ts` y `worker/src/lib/igdb.ts` según patrones §11, con Zod para cada respuesta. Normalizar a `CatalogSearchResult`.
- [x] **Verificar** antes de implementar los valores vigentes de `game_type` en IGDB para excluir DLC/expansiones (marcado en patrones §11). Registrar los valores usados en `docs/decisiones.md`.
- [x] `GET /api/catalogo/buscar?tipo&q` (R-CA-01..03): `requireActor` → 401; Zod (`q` 2–100); `hitRateLimit(actor, 30)` → 429 `rate_limited`; caché 24 h con `cachedSearch` (patrones §11); máximo 20 resultados. Anime: `/search/tv` con `genre_ids` que incluye 16; Series: el resto (D-09).
- [x] `POST /api/catalogo/importar` (R-CA-04, R-CA-05): upsert por `(source, external_id)` como proceso del sistema. Si existe y `fetched_at` tiene menos de 30 días, no vuelve a llamar a la API. Guarda título, título original, año, géneros (`es-ES`), sinopsis, `global_rating_5` normalizada (`tmdbTo5`, `igdbTo5`; `null` si `vote_count < 10`), `image_url` por defecto, `image_options` (hasta 12) y `raw_snapshot` (recortado: D1 tiene límite de tamaño por fila; **verificar** y guardar solo los campos útiles). Responde `{ catalogItemId, imageOptions }`.
- [x] CSP de la SPA (cabecera en el Worker para `index.html` o `<meta>`): `img-src 'self' data: blob: https://image.tmdb.org https://images.igdb.com https://*.r2.cloudflarestorage.com`.
- [x] MSW: handlers en `tests/msw/` con respuestas grabadas reales (recortadas) de TMDB e IGDB para "superman", una búsqueda vacía y un error 500. Vitest y Playwright los usan; **nunca** llamar a las APIs reales en CI. En el Worker, las pruebas usan `fetchMock` de `cloudflare:test` con las mismas respuestas grabadas.

**Verificado (3.2):** `worker/test/rutas/catalogo-externo.test.ts` (15 pruebas: 401, 400, 429 por cupo y de IGDB, caché, anime/series, token de Twitch, importación y frescura de 30 días). Clave externa de TMDB en T-57. Con las claves: `game_type` verificado contra la API (T-65) y respuestas grabadas reales en `tests/fixtures/catalogo.ts`, que usan MSW, el Worker (interceptando `fetch`; `fetchMock` no existe en la versión actual del plugin, T-56) y el E2E (`EXTERNO_SIMULADO=1`). En el navegador, la búsqueda real de pelis ("dune"), anime ("frieren") y juegos ("hollow knight silksong") trae resultados con póster.

### 3.3 Componentes
- [x] `StarRating` de entrada y `RatingChip` (sistema visual §7.16) con `shared/notas.ts` (patrones §9). Accesible como `role="slider"` (teclado: flechas ±0,5, Inicio, Fin). Prueba de componente: tocar la mitad izquierda de la 4.ª estrella = 3,5.
- [x] `StatusPill` (§7.6) con los textos por tipo: Pendiente; Viendo / Jugando; Vista (peli, serie) / Visto (anime) / Jugado (juego); "Sin estado" solo en la biblioteca. Helper `statusLabel(status, mediaType)` en `src/features/catalogo/textos.ts` con prueba unitaria.
- [x] `PosterCard` y `Poster` (§7.17) con la URL de imagen que entrega la API (Fase 2) y atribución.

**Verificado (3.3):** `src/components/ui/StarRating.test.tsx` (toque en la mitad izquierda de la 4.ª estrella = 3,5, arrastre, teclado), `Poster.test.tsx` y `estados.test.ts`; revisado en `/dev/ui` a 390 px. Decisiones en T-58.

### 3.4 Agregar (D3, D4)
- [x] Diálogo/pantalla "Agregar" con tipo, buscador (debounce 350 ms y mínimo 2 letras, R-CA-01), resultados, "Ya está" si el item ya está activo en el destino.
- [x] Al elegir: `importar` → paso de imagen (opciones + "Propia", R-CA-06) → destino (R-CA-07, por defecto el contexto de origen) → "Agregar".
  - Destino grupo: `POST /api/g/:groupId/catalogo {catalogItemId, customImageUrl}`.
  - Destino "Mi biblioteca": `PUT /api/biblioteca/:catalogItemId {status: "pending", customImageUrl}` (crea o restaura).
- [x] Estados de D3: menos de 2 letras, buscando (4 esqueletos), sin resultados (Seda + "Agregarlo a mano"), error de API (banner + "Agregarlo a mano"), 429 ("Vas muy rápido. Espera un momento.").
- [x] Alta manual D4 completa con destino biblioteca habilitado (R-CA-08, AC-CA-06).
- [x] Atribución "Datos de TMDB" / "Datos de IGDB" en el pie (R-CA-10).

**Verificado (3.4):** probado en el navegador a 390 y 1440 px con las respuestas simuladas (T-59): buscar, "Ya está", importar, elegir imagen, agregar al grupo y a la biblioteca, sin resultados → alta manual con el texto. Prueba del Worker para `externalId` en las listas. El E2E de AC-CA-06 queda para la tarea 3.9. Decisiones en T-59.

### 3.5 Lista del grupo (D1)
- [x] Reemplazar la lista provisional de la Fase 2. Datos: `GET /api/g/:groupId/catalogo?tipo=` con clave `qk.catalog(groupId, tipo)` + integrantes activos (`useMembers`) para pintar "sin evaluar" a quien no tiene nota.
- [x] Secciones En curso → Pendiente → Terminado (R-CA-17), ordenadas por `updatedAt desc`. Pestañas de tipo en la URL (`?tipo=`). Escritorio: 3 columnas con arrastrar entre columnas.
- [x] Tarjeta: póster, título, año y hasta 2 géneros, `RatingChip` por integrante activo, "Juntos x,x ★" si hay al menos una nota, "{global} ★ en el mundo" (R-CA-18).
- [x] Cambiar estado: `PATCH … {status}`, optimista (R-PL-24). No toca la biblioteca (R-CA-16, AC-CA-02).
- [x] Evaluar desde la tarjeta: abrir un popover con `StarRating` → `PUT /api/notas/:catalogItemId` (optimista sobre la caché del grupo) (R-CA-19).
- [x] Tiempo real: `change` de `group_items` y `signal` `rating_changed` ya invalidan `["group", id, "catalog"]` en `useGroupSocket` (patrones §7.4). Verificar AC-CA-04 (< 2 s).
- [x] Estados vacíos por sección con los textos exactos de D1.

**Verificado (3.5):** `ItemCard.test.tsx` (chips por integrante, "sin evaluar", promedio) y en el navegador: evaluar 3,5 desde la tarjeta (se guarda y aparece "Juntos 3,5"), arrastrar de Pendientes a Viendo en escritorio. La señal ya está probada en el Worker; la casilla de tiempo real queda abierta hasta el E2E de dos navegadores de AC-CA-04 (tarea 3.9). Decisiones en T-60.

### 3.6 Ficha del item (D2)
- [x] `/item/:catalogItemId`. Datos: `GET /api/catalogo/:catalogItemId`, que devuelve `catalog_items`, `user_items` y `user_ratings` **propios**, y la lista de grupos del usuario donde el item está activo con su estado y promedio (reutiliza la consulta de `groupItemsWithRatings` filtrada por item; son pocos grupos).
- [x] "Tu nota" con "Quitar" (`DELETE /api/notas/:id`) y el texto de D2. Estado personal con segmentado (tocar el activo = `status null`). "Notas privadas" guarda al salir del campo (≤ 2000).
- [x] "Llevar a otro grupo" (R-CA-14): selector de grupos donde **no** está activo → `POST /api/g/:groupId/catalogo`.
- [x] Atribución al final (R-CA-10). Escritorio: se muestra en el panel derecho de la biblioteca.

Verificado (3.6): `Ficha.test.tsx` (cabecera, nota, estado que se desmarca, grupos, "Llevar a otro grupo") y en el navegador con la sesión de Ana a 375 y 1440 px: abrir desde el título de la tarjeta, marcar "Vista", guardar notas privadas (persisten en `GET /api/catalogo/:id`), Volver al catálogo e item inexistente ("No encontramos este item"). El panel de escritorio está hecho (`variant="panel"`) y se monta en la biblioteca en 3.7.

### 3.7 Biblioteca (D5)
- [x] `GET /api/biblioteca?tipo=…&estado=…`: una consulta con `user_items` activos propios + `user_ratings` propios activos + `catalog_items`, siempre con `user_id = actor.userId`.
- [x] Qué se muestra (R-CA-12): items activos con estado, con nota activa o con notas privadas. Filtros Todas | Pendientes | Viendo | Vistas | Evaluadas ("Evaluadas" = tiene nota activa, cualquiera sea su estado).
- [x] Quitar de la biblioteca = borrado suave de `user_items`; **no** quita la nota (R-CA-13). Mostrar en la confirmación: "Tu nota se mantiene en tus grupos."
- [x] Nada de la biblioteca pasa por `GroupRoom` (R-CA-11).
- [x] Habilitar "Mi biblioteca" en la fila de `MasMovilB` y la barra lateral.

Verificado (3.7): `GET /api/biblioteca` y su privacidad ya estaban probados en `worker/test/acceso/notas.test.ts` (DB-T05, R-CA-12, R-CA-13); `biblioteca.test.ts` prueba los filtros y sus etiquetas. En el navegador, con la sesión de Ana:
- **375 px**: grilla de 2 columnas con mi nota y el estado; "Evaluadas" deja solo lo que tiene nota; Series vacía muestra "Tu biblioteca está vacía"; la tarjeta abre `/item/:id`.
- **1440 px**: barra lateral con "Mi biblioteca" activa; la ficha en el panel derecho cambia al elegir otra tarjeta, que queda marcada; "Cerrar ficha" cierra el panel.

### 3.8 Vínculos con el mapa
- [x] El buscador de vínculos del recuerdo (Fase 2) ahora muestra póster y año; desde ahí, "Agregar algo nuevo a la lista" abre D3 con destino el grupo y, al terminar, vincula el item creado.

Verificado (3.8): `LinkChips.test.tsx` (póster y año, sin los ya vinculados, vincular y abrir D3). En el navegador a 375 px con la sesión de Ana: nuevo recuerdo → "Lugares, pelis o juegos" → "Agregar algo nuevo a la lista" → buscar "superman" ("Ya está" en la de 1978) → "Agregarlo a mano" → "Superman Returns" queda como chip; al guardar, `GET /api/g/:g/mapa` trae el vínculo. La importación de esa peli falló porque los datos simulados no tienen su detalle (T-59), no por la app.

### 3.9 Pruebas
- [x] Vitest: `shared/notas.ts` (casos de patrones §9), `statusLabel`, normalización TMDB/IGDB con las respuestas grabadas, ruta de búsqueda (401, 400, 429, éxito con `fetchMock`), AC-CA-07.
- [x] Playwright: AC-CA-01 (con MSW), AC-CA-02, AC-CA-03, AC-CA-04 (dos navegadores), AC-CA-06.
- [x] AC-CA-05 queda cubierto por DB-T05/DB-T06; además, revisar en la pestaña Network que ninguna respuesta del grupo incluya items que no están en la lista.

Verificado (3.9):
- **Vitest**: `shared/notas.test.ts` (AC-CA-07: 87 → 4,4), `estados.test.ts` (`statusLabel`) y `catalogo-externo.test.ts` (normalización y ruta de búsqueda: 401, 400, 429 y éxito). Desde T-65 usan las respuestas grabadas reales.
- **E2E**: `tests/e2e/catalogo.spec.ts` cubre AC-CA-01, 02, 03, 04 (dos navegadores, < 2 s), 05 y 06 en Chromium de escritorio (T-64).
- **Suite completa**: 92 pasadas y 18 omitidas, en Chromium y WebKit móvil.

**Fuera de alcance:** AniList para anime (plan Fase 3 lo menciona "si TMDB no alcanza"; D-09 fijó TMDB para el MVP). Si las búsquedas de anime resultan malas, anotarlo en `docs/decisiones.md` como "Pendiente" y preguntar.

---

## Listo cuando
- [x] Todas las casillas marcadas; `pnpm verify` y CI en verde.
- [x] Demo: A busca "superman", lo agrega al grupo, B lo marca "Viendo" sin que cambie la biblioteca de nadie, A lo evalúa con 4 estrellas y B ve "Juntos 4 ★" en vivo; A cambia a 3,5 desde su biblioteca y el grupo se actualiza.
- [x] Revisión de privacidad hecha por alguien (o un agente aparte) que no escribió la capa de datos: con la cookie de otro usuario, intentar leer notas o la biblioteca ajena por todas las rutas de `/api` (incluidas variaciones de ids y parámetros). Hecha el 2026-11-03: `docs/revisiones/privacidad-fase-3.md`. Ninguna ruta ni el socket dejan leer lo ajeno; H1 (sondeo de notas agregando el item a la lista) quedó resuelto con R-CA-26 (T-66).

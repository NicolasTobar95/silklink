# Fase 2 · Mapa de recuerdos (MVP) + lista mínima del catálogo

**Objetivo:** el grupo crea, edita, conecta, mueve y borra recuerdos con fotos, ve los cambios de los demás en vivo y puede restaurar desde la papelera. Además existe una **lista del grupo mínima con alta manual** para poder vincular pelis o juegos a los recuerdos desde ya (la búsqueda en TMDB/IGDB llega en la Fase 3).

**Prerrequisito:** Fase 1 completa.

**Spec:** `specs/02-mapa-de-recuerdos.md` completo; `specs/03` R-CA-08, R-CA-09, R-CA-15 y los contratos de `createManualItem` y `addGroupItem`; `specs/00` §3.3–3.4, §5, §7, §8, DB-T01, DB-T04, DB-T07, DB-T09; `specs/05` §6–§8.

**Diseño:** `pantallas.md` C1–C6, D4 (solo alta manual), F5. Mockups `MapaMovilB`, `MapaEscritorioB`, `RecuerdoMovilB`, `NuevoRecuerdoMovilB`, `NuevoRecuerdoEscritorioB`, `ListaRecuerdosMovilB`, `AgregarManualMovilB`, `PapeleraMovilB`, `PapeleraEscritorioB`. Componentes `sistema-visual.md` §7.13 `PolaroidNode`, §7.14 hilo, §7.15 `DateTag`.

**Patrones:** `patrones.md` §3 (esquema y triggers), §5 (datos y servicios), §7 (cliente y tiempo real), §8 (fechas), §10 (fotos y R2), §12 (mapa).

> El orden de las tareas importa: primero el esquema y sus pruebas, después la lectura del mapa sin tiempo real, después la escritura, después tiempo real, y al final fotos y papelera.

---

## Tareas

### 2.1 Migración `0005_catalogo_base.sql`
Se crea **todo** el esquema del catálogo ahora (aunque la Fase 3 use la mayoría), para no tener que modificar tablas ya publicadas. *(Quedó como `0004_catalogo_base.sql`, T-41.)*
- [x] Tablas `catalog_items`, `user_ratings`, `user_items`, `group_items` (spec 00 §3.3) en el esquema Drizzle, con sus `check`.
- [x] Triggers: `forbid_delete` en las cuatro; `set_updated_at` donde hay `updated_at`; `group_items_group_immutable`.
- [x] `worker/src/data/catalogo.ts` según la matriz (spec 00 §5): *(las funciones de `user_items` y `user_ratings` llegan con la biblioteca en la Fase 3, T-41)*
  - `catalog_items`: lectura para cualquier sesión; escritura solo desde la importación (Fase 3) y `createManualItem`.
  - `user_ratings`: lectura solo propia (`user_id = actor.userId`); **ninguna** función que deje leer las de otros (errores comunes 16). Escritura solo por servicios (Fase 3).
  - `user_items`: lectura y escritura propias; columnas editables `status`, `notes`, `custom_image_url`, `deleted_at`.
  - `group_items`: lectura con `requireMember`; alta solo por `addGroupItem`; columnas editables `status`, `custom_image_url`, `deleted_at`.
- [x] `createManualItem(actor, {mediaType, title, year?, imageUrl?})` (R-CA-08): título recortado 1–120; `source = 'manual'`, `external_id = crypto.randomUUID()`, `created_by = actor.userId`.
  - `imageUrl` solo se acepta si es `null` o una clave `covers/{actor.userId}/…` (no URLs arbitrarias). Ver 2.7.
- [x] `addGroupItem(actor, {groupId, catalogItemId, customImageUrl?})` (R-CA-09): `requireMember`; `INSERT … ON CONFLICT (group_id, catalog_item_id) DO UPDATE SET deleted_at = NULL, deleted_by = NULL, status = CASE WHEN group_items.deleted_at IS NOT NULL THEN 'pending' ELSE group_items.status END RETURNING id`. Si el item ya estaba activo, no cambia el estado. `activity_log` (`group_item.created`, `group_item.restored`) en el mismo batch.
- [x] Cambiar estado, quitar y restaurar `group_items` registran `group_item.status`, `group_item.deleted`, `group_item.restored` y avisan al `GroupRoom` (`table: "group_items"`).
- [x] Pruebas `worker/test/acceso/catalogo-base.test.ts`: DB-T01 y DB-T04 para estas tablas; DB-T05 (no se leen `user_items` ni `user_ratings` ajenos por ninguna ruta); `addGroupItem` dos veces no duplica; restaurar deja `pending`.

### 2.2 Migración `0006_mapa.sql` *(quedó como `0005_mapa.sql`, T-41 y T-42)*
- [x] `memories`, `memory_edges`, `memory_links`, `memory_photos` (spec 00 §3.4), copiando la plantilla de `patrones.md` §3.2 y los triggers de §3.3.
  - Columnas editables (las únicas que aceptan los esquemas Zod de entrada): `memories (title, body, happened_on, happened_precision, pos_x, pos_y, deleted)`; `memory_edges (label, deleted)`; `memory_links (deleted)`; `memory_photos (position, deleted)`. **Nunca** `group_id`, `memory_id`, `created_by` ni claves de R2.
  - `memories`: `check` adicional para R-MR-02: `happened_precision = 'day' OR substr(happened_on, 9, 2) = '01'`, y `'year'` exige además `substr(happened_on, 6, 2) = '01'`.
  - `memory_photos`: el tope de 10 fotos activas se aplica en el `INSERT … SELECT … WHERE (SELECT count(*) …) < 10` del registro (patrones §10.3) y con un trigger `BEFORE INSERT` de respaldo que lanza `too_many_photos` (R-MR-13).
- [x] Triggers `check_group_consistency` en `memory_edges` (ambos extremos con el mismo `group_id` que la fila), `memory_links` (recuerdo y `group_item` del mismo grupo), `memory_photos` (recuerdo del mismo grupo). Error `group_mismatch`.
- [x] `connectMemories(actor, {groupId, a, b, label?})` (R-MR-07): si `a = b` → `invalid_input`; ambos activos y del grupo (si no, `not_found`); `requireMember`; normaliza con `[min, max]`; `INSERT … ON CONFLICT (memory_a, memory_b) DO UPDATE SET deleted_at = NULL, deleted_by = NULL, label = COALESCE(excluded.label, memory_edges.label) RETURNING id`.
- [x] `activity_log` desde los servicios: `memories` (`memory.created`, `memory.updated` — solo si cambió título, cuerpo o fecha, **no** por mover el nodo (T-11) —, `memory.deleted`, `memory.restored`), `memory_edges` (`edge.created`, `edge.deleted`, `edge.restored`, con `summary` `{a: título, b: título}`), `memory_photos` (`photo.created`, `photo.deleted`, `photo.restored`).
 *(las de `memory_photos` llegan con el registro de fotos en 2.7)*
- [x] Toda escritura de estas cuatro tablas avisa al `GroupRoom` (`change {table, id, op}`).
 *(fotos en 2.7)*
- [x] Pruebas `worker/test/acceso/mapa.test.ts`: DB-T01, DB-T04, DB-T07 (incluye recuerdos de grupos distintos y lazo), reconectar restaura, mover nodo no genera actividad, 11.ª foto falla, un integrante no puede cambiar `group_id` (el esquema Zod lo rechaza y el trigger `*_group_immutable` también), un `PATCH` con el id de un recuerdo de otro grupo no cambia nada.
- [x] `worker/seed.sql`: una pareja entre Ana y Beto, 12 recuerdos con conexiones y 3 items manuales. Documentar los usuarios en el README del repo.
- [x] `scripts/seed-grande.ts` y el script `"db:seed:grande": "tsx scripts/seed-grande.ts"`: genera un SQL con 300 recuerdos y 400 conexiones sobre el seed normal y lo aplica con `wrangler d1 execute DB --local --file …` (o `--remote --env staging` con una bandera) para la prueba de rendimiento (R-MR-28).

### 2.3 Lectura del mapa (sin tiempo real todavía)
- [x] `GET /api/g/:groupId/mapa` (contrato de spec 02 "Lectura del mapa"): cuatro consultas en un batch de lectura, sin conexiones con extremos borrados, miniaturas ya firmadas (patrones §10.1).
- [x] `src/features/mapa/queries.ts`: `useMapData(groupId)` con la clave `qk.map(groupId)` (patrones §7.2), que devuelve `{ memories, edges, photosByMemory, linksByMemory }`.
- [x] Integrantes del grupo (`useMembers(groupId)`) con su índice por `joined_at` para `memberColor` (patrones §12.1).
- [x] `src/features/mapa/components/MapCanvas.tsx` (`@xyflow/react`, cargado con `lazy` solo en esta ruta): `PolaroidNode` y `ThreadEdge` personalizados, opciones de patrones §12.3. Nodo: miniatura de portada (o tarjeta de color con la inicial si no tiene foto), `DateTag` con `formatMemoryDate`, título, rotación `nodeRotation(id)`.
- [x] Importar `@xyflow/react/dist/style.css` **solo** en el componente del mapa y sobrescribir lo necesario con tokens.
- [x] Viewport por dispositivo (R-MR-12): guardar `{x, y, zoom}` en `localStorage` con clave `silklink:viewport:{groupId}` (con `try/catch`); usar `fitView` solo si no hay guardado.
- [x] Controles y minimapa en escritorio (C1). Estado vacío y de carga (C1).
- [x] Vista lista `?vista=lista` (C2): agrupada por año descendente, con buscador local.
- [x] `useSearchParams` de React Router para `?r=` y `?vista=`.

### 2.4 Crear, editar y borrar recuerdos
- [x] `shared/schemas/mapa.ts`: Zod con título 1–80, cuerpo ≤ 5000, fecha + precisión. Normalizar la fecha según precisión **antes** de enviar (mes → día 1; año → 1 de enero) (R-MR-02); el Worker vuelve a validar.
- [x] Formulario C4 (pantalla completa en móvil, diálogo en escritorio). El campo de fecha cambia según la precisión: `type="date"`, `type="month"` o un `select` de años (desde 1900 hasta el año actual + 1).
- [x] Posición al crear con "+": `placeNewNode(fecha, nodos)` (patrones §12.2). Con doble clic/toque en vacío: `screenToFlowPosition` del evento (R-MR-03). El pie del diálogo de escritorio muestra el recuerdo ancla (C4).
- [x] Guardar = `POST /api/g/:groupId/recuerdos`; actualizar la caché con `setQueryData` (optimista) y revertir si falla (R-PL-24).
- [x] Vínculos (R-MR-19): el buscador combinado lista `group_items` activos del grupo + opción "Agregar lugar: {texto}". Al guardar, crear o borrar suave filas de `memory_links` comparando con las existentes. Vínculo a item quitado de la lista: chip con "(quitado de la lista)" (R-MR-20).
- [x] Detalle C3 (hoja inferior en móvil vía `?r=`, panel de 430 px en escritorio). Fecha larga con `formatMemoryDate(fecha, precision, "long")`.
- [x] Enviar a la papelera: `PATCH … {deleted: true}` (el servicio fija `deleted_at` y `deleted_by`). Confirmación con el texto exacto de C3. Sus conexiones, fotos y vínculos **no se tocan** (R-MR-05); simplemente dejan de verse porque el recuerdo no está.
- [x] Mover: `onNodeDragStop` → una sola escritura de `posX, posY` (R-MR-11; errores comunes 29).

### 2.5 Conexiones
- [x] Asa circular de 14 px (C1). `onConnect` → `POST /api/g/:groupId/conexiones`. Conectar dos ya conectados no hace nada visible (el servicio devuelve el mismo `id`) (AC-MR-03).
- [x] "Conectar con…" (C6) desde el detalle y la vista lista, con etiqueta opcional.
- [x] Tocar un hilo: popover con la etiqueta, "Editar etiqueta" y "Cortar hilo" (borrado suave, R-MR-09).

### 2.6 Tiempo real
- [x] `useGroupSocket` (ya montado en la Fase 1): cada `change` de `memories`, `memory_edges`, `memory_photos`, `memory_links` invalida `qk.map(groupId)`; al (re)conectar invalida `qk.group(groupId)` (R-MR-24); `visibilitychange` invalida al volver a primer plano (R-PL-20). Empezar así (simple); solo si la prueba de rendimiento o el cupo diario de requests lo piden, pedir solo el recuerdo cambiado y aplicarlo con `setQueryData`, y registrar la decisión.
- [x] Mientras el usuario arrastra un nodo, ignorar la invalidación de ese nodo hasta soltarlo (si no, "salta" a la posición vieja).
- [x] Arrastre en vivo: `sendDrag` limitado a 20/s (`throttle` de 50 ms o `requestAnimationFrame` + marca de tiempo) y `sendDrop` al soltar; el DO descarta el exceso (patrones §7.3).
- [x] Presencia `{userId, displayName, color}` desde el evento `presence`. Nodo arrastrado por otra persona: borde de 3 px con su color + avatar pequeño (R-MR-23). Píldora "{Nombre} está mirando" (C1).
- [x] Edición concurrente (R-MR-22): si el formulario de edición está abierto y llega un `change` del mismo recuerdo, volver a pedir el recuerdo y, si `updatedBy` es otra persona, mostrar el banner de C3 sin pisar el formulario. "Ver cambios" recarga los valores; "Mantener lo mío" lo cierra.
- [x] Recuerdo borrado por otra persona con el detalle abierto: banner de C3 con "Restaurar".
- [x] Prueba en `worker/test/realtime/group-room.test.ts`: dos sockets de integrantes; crear un recuerdo por la API → el otro recibe `change`; un tercer usuario no integrante no puede conectarse; un mensaje `drag` número 21 en el mismo segundo no se reenvía.

### 2.7 Fotos
- [x] `worker/src/lib/r2.ts` (patrones §10.1) y rutas `POST /api/subidas/fotos`, `POST /api/g/:groupId/fotos` y `POST /api/fotos/firmar` con Zod. Todas verifican pertenencia con `requireMember` y responden `403` si no (AC-MR-08, AC-PL-05). Claves: `groups/{groupId}/memories/{memoryId}/{photoId}.webp` y `{photoId}_thumb.webp` (R-PL-13).
- [x] `prepararFoto` (patrones §10.2). Rechazar archivos de más de 25 MB antes de comprimir con "Esa foto es muy pesada".
- [x] Al crear un recuerdo nuevo con fotos: primero crear el recuerdo, después subir fotos (necesitan `memoryId`) y registrarlas. Mostrar progreso por miniatura (C4) y "Reintentar" en error.
- [x] URLs firmadas: las miniaturas llegan con el mapa; la versión completa con `useSignedPhotos(groupId, photoIds, "full")` que pide en lotes de hasta 300 y cachea cada URL con `staleTime` = 55 min (R-PL-15).
- [x] Portada = foto activa de menor `position` (R-MR-16). Reordenar arrastrando en el detalle (actualiza `position` de las afectadas en orden 0..n, en un batch). "Hacer portada" en el visor.
- [x] Visor C5. Borrar foto = borrado suave (R-MR-18; nunca borrar en R2).
- [x] Portadas propias del catálogo (para el alta manual, 2.8): `POST /api/subidas/portada` con clave `covers/{userId}/{uuid}.webp`, imagen 2:3 recortada a 600×900 WebP. Guardar en la base **la clave** (`covers/...`), no una URL firmada (vence; T-08). Las respuestas de la API que incluyen imágenes del catálogo devuelven la URL ya resuelta: si el valor empieza con `covers/`, firmada por 24 h (R-PL-15); si empieza con `https://`, tal cual (TMDB/IGDB). Helper `catalogImageUrl(env, value)` en `worker/src/lib/r2.ts`.

### 2.8 Lista del grupo mínima
- [x] `/g/:groupId/catalogo` provisional: pestañas de tipo y lista simple de `group_items` activos con imagen, título, año y `StatusPill` (cambiar estado = `PATCH … {status}`, optimista). Sin notas todavía.
- [x] Botón "Agregar" → formulario D4 (alta manual): tipo, portada opcional, título, año. Llama `POST /api/catalogo/manual` y luego `POST /api/g/:groupId/catalogo`. El destino "Mi biblioteca" queda deshabilitado hasta la Fase 3.
- [x] Quitar de la lista = borrado suave (va a la papelera).

### 2.9 Papelera (F5)
- [x] `GET /api/g/:groupId/papelera?tipo=`: filas con `deleted_at IS NOT NULL` del grupo en `memories`, `memory_photos`, `memory_edges`, `group_items` (y `plans` en la Fase 4), con el perfil público de `deleted_by`, ordenadas por `deleted_at desc`, máx. 200.
- [x] Filtros por tipo (F5). Restaurar = `PATCH … {deleted: false}` (el servicio limpia `deleted_at` y `deleted_by`). Hilo con un extremo borrado: botón deshabilitado con "Primero restaura el recuerdo" (R-MR-09); el servicio también lo rechaza. Foto cuyo recuerdo está borrado: igual.
- [x] Toast "{Título} volvió a su lugar." y el elemento reaparece en el mapa por tiempo real.

### 2.10 Pruebas
- [x] Vitest: `placeNewNode` (vacío, determinístico, distancia mínima), `formatMemoryDate` por precisión y en zona `America/Santiago` (sin desfase de un día), `nodeRotation` estable, `prepararFoto` (dimensiones de salida con un canvas simulado o en Playwright).
- [x] Playwright con dos contextos (`browser.newContext()` × 2, usuarios del seed): AC-MR-01 a AC-MR-05.
- [x] AC-MR-06 y AC-MR-07 (este último puede esperar a la Fase 5, cuando existan filtros) como prueba de componente.
- [x] Rendimiento en el navegador (R-MR-28): con `db:seed:grande`, abrir el mapa en Chrome con perfil "Mid-tier mobile" + "Fast 4G" y medir con Performance: carga < 3 s y arrastre sin tirones.
- [x] Rendimiento en el Worker: con `db:seed:grande` en staging, medir el CPU de `GET /api/g/:groupId/mapa` con `wrangler tail`. Si se acerca a 10 ms, aplicar lo previsto en patrones §10.1 (firmas cacheadas o solo miniaturas visibles). Anotar ambos resultados en `docs/decisiones.md`.

---

## Listo cuando
- [x] Todas las casillas marcadas; `pnpm verify` y CI en verde.
- [x] Demo en staging: en dos teléfonos, una persona crea un recuerdo con 3 fotos y lo conecta a otro; la otra lo ve aparecer y mover en vivo; se borra y se restaura desde la papelera; se vincula una peli creada a mano.
- [x] ~~Probado en un iPhone real que la selección de fotos HEIC llega como JPEG y se sube bien (errores comunes 41).~~ No aplica: la app se usará solo en Android (T-54).

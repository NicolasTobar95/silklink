# 02 · Mapa de recuerdos

## Objetivo

Cada grupo construye una constelación de recuerdos compartidos: nodos con fecha, texto y fotos, unidos a mano por conexiones con significado para el grupo. Es el núcleo del MVP.

## Alcance

**Incluye:** crear, ver, editar, borrar y restaurar recuerdos; conexiones manuales; fotos; vínculos a la lista del grupo y a lugares (texto); acomodo de nodos nuevos; arrastrar y guardar posiciones; edición en tiempo real; quién está mirando; filtros; papelera.

**No incluye (después del MVP):** reacomodar todo el mapa automáticamente, lugares con coordenadas, videos, comentarios en recuerdos, reacciones.

## Pantallas y rutas

| Ruta | Pantalla |
|---|---|
| `/g/[groupId]/mapa` | Lienzo del mapa (vista principal del grupo) |
| `/g/[groupId]/mapa?r=[memoryId]` | Mapa con el detalle del recuerdo abierto (panel lateral en escritorio, hoja inferior en móvil) |
| `/g/[groupId]/mapa?vista=lista` | Lista de recuerdos agrupada por año (alternativa accesible, R-PL-05) |
| `/g/[groupId]/papelera` | Papelera del grupo (recuerdos, fotos, conexiones, items, planes) |

La URL con `?r=` permite compartir y volver atrás con el botón del navegador. Diseño: `docs/diseno/pantallas.md` sección C.

## Reglas

### Recuerdos
- **R-MR-01** Un recuerdo tiene título (1–80), fecha (obligatoria), precisión de fecha `day | month | year` (D-04), texto opcional (≤ 5000, texto plano con saltos de línea y enlaces detectados automáticamente), fotos, vínculos y autor.
- **R-MR-02** Fechas con precisión `month` se guardan como día 1 del mes; con `year`, como 1 de enero. Se muestran como "marzo 2024" o "2019".
- **R-MR-03** Crear un recuerdo: botón flotante "+" o doble clic/doble toque en un espacio vacío del lienzo. En el segundo caso, el nodo se crea en esa posición.
- **R-MR-04** Cualquier integrante puede editar cualquier campo de cualquier recuerdo del grupo.
- **R-MR-05** Borrar un recuerdo es borrado suave con confirmación. Sus conexiones, fotos y vínculos no se modifican, pero dejan de mostrarse mientras el recuerdo esté borrado. Restaurarlo los vuelve a mostrar.

### Conexiones
- **R-MR-06** Las conexiones son manuales y no dirigidas. Se crean arrastrando desde el asa de un nodo hasta otro nodo, o desde el detalle con "Conectar con…" y un buscador de recuerdos por título.
- **R-MR-07** No se permite conectar un recuerdo consigo mismo ni duplicar una conexión. Reconectar dos recuerdos cuya conexión estaba borrada la restaura (`connect_memories`).
- **R-MR-08** Una conexión puede tener etiqueta opcional (≤ 40), visible sobre la línea al pasar el cursor o al tocarla.
- **R-MR-09** Borrar una conexión es borrado suave y aparece en la papelera. Solo se puede restaurar si ambos recuerdos están activos.

### Posiciones y acomodo
- **R-MR-10** Un recuerdo nuevo creado con "+" se ubica automáticamente: junto al recuerdo activo con la fecha más cercana, en la primera posición libre de una espiral alrededor de él (separación mínima de 1,5 veces el diámetro del nodo). El primer recuerdo del grupo va en (0, 0).
- **R-MR-11** Cualquier integrante puede arrastrar nodos. La posición se guarda al soltar (una sola escritura). Mientras se arrastra, los demás ven el movimiento en vivo (mensajes `drag` del socket del grupo, sin escribir en la base).
- **R-MR-12** Al abrir el mapa, la vista se ajusta para mostrar todos los nodos (fit view). La app recuerda por dispositivo la última vista del usuario en ese grupo (zoom y desplazamiento) en `localStorage`; si no existe o falla la lectura, usa fit view.

### Fotos
- **R-MR-13** Hasta 10 fotos por recuerdo (D-05). Formatos aceptados en el selector: JPEG, PNG, WebP (en iPhone el sistema convierte HEIC a JPEG al elegir con ese filtro; verificar en dispositivo real).
- **R-MR-14** Antes de subir, el navegador genera: versión completa (lado mayor 2048 px, WebP calidad 0,8) y miniatura (lado mayor 400 px, WebP calidad 0,75). Se rechazan archivos originales de más de 25 MB y resultados comprimidos de más de 3 MB.
- **R-MR-15** Flujo de subida: pedir URLs firmadas → subir ambas versiones directo a R2 con `PUT` → registrar con `POST /api/g/:groupId/fotos`, que comprueba que los objetos existen y el tope de 10 fotos antes de insertar `memory_photos`. Si la inserción falla, el objeto queda huérfano en R2 (aceptado; ver 05).
- **R-MR-16** La primera foto activa (menor `position`) es la portada del nodo. Las fotos se reordenan arrastrando en el detalle.
- **R-MR-17** Las fotos se sirven con URLs GET firmadas de 1 hora, pedidas en lote. El mapa usa solo miniaturas; la versión completa se carga al abrir el visor.
- **R-MR-18** Borrar una foto es borrado suave; el objeto en R2 no se elimina.

### Vínculos
- **R-MR-19** Un recuerdo puede vincular items de la lista del grupo (selector con buscador sobre `group_items` activos) y lugares como texto (≤ 80). Sin límite práctico (máx. 20 de cada uno en la UI).
- **R-MR-20** Si un item vinculado se borra de la lista del grupo, el vínculo se sigue mostrando con el título y la marca "quitado de la lista".

### Tiempo real y concurrencia
- **R-MR-21** Cambios guardados (recuerdos, conexiones, fotos, vínculos) llegan a los demás integrantes por el socket del grupo (`GroupRoom`, evento `change`) y se aplican sin recargar.
- **R-MR-22** Si un integrante está editando un recuerdo y llega un cambio remoto de ese mismo recuerdo, se muestra un aviso "{Nombre} modificó este recuerdo" con las opciones *Ver cambios* (descarta lo local) y *Mantener lo mío* (al guardar, sobrescribe). Regla general: última escritura gana.
- **R-MR-23** La presencia (`GroupRoom`, evento `presence`) muestra los avatares de quienes tienen el mapa abierto. Un nodo que otro integrante está arrastrando muestra el borde con el color de esa persona.
- **R-MR-24** Al reconectar tras una pérdida de conexión, el cliente vuelve a pedir el estado completo del mapa.

### Filtros
- **R-MR-25** Filtros combinables: autor, rango de fechas, item vinculado y texto (título y cuerpo). Los nodos que no cumplen se atenúan (opacidad 20 %) en lugar de ocultarse, para conservar la forma de la constelación.

### Papelera y actividad
- **R-MR-26** La papelera del grupo lista elementos borrados con fecha y quién los borró, filtrable por tipo, y permite restaurar. No hay purga (principio 1).
- **R-MR-27** Toda creación, edición, borrado y restauración queda en `activity_log`.

## Contratos

### Lectura del mapa

`GET /api/g/:groupId/mapa` (requireMember) devuelve en una respuesta, con cuatro consultas en un `db.batch` de solo lectura (todas con `group_id = ?` y `deleted_at is null`):

```ts
{
  memories: [{id, title, body, happenedOn, happenedPrecision, posX, posY, createdBy, updatedBy, updatedAt}],
  edges:    [{id, memoryA, memoryB, label}],          // sin las que tienen un extremo borrado
  photos:   [{id, memoryId, thumbUrl, width, height, position}],   // thumbUrl firmada (1 h) solo en la portada de cada recuerdo; null en las demás (T-53)
  links:    [{id, memoryId, groupItemId, placeText}]
}
```

`GET /api/g/:groupId/recuerdos/:id` devuelve un solo recuerdo con lo mismo (para aplicar un evento `change`), con todas sus miniaturas firmadas. Al abrir el detalle, las miniaturas que no son portada se piden en lote con `POST /api/fotos/firmar` (`variant: "thumb"`).

### Servicios

```ts
connectMemories(actor, {groupId, a, b, label?}): edgeId
  // requireMember; los dos recuerdos son del grupo y están activos; a <> b;
  // normaliza (min, max); INSERT … ON CONFLICT(memory_a, memory_b) DO UPDATE SET deleted_at = null, label = ?
  // (restaura si estaba borrada) + activity_log, en un batch.
```

Crear, editar, mover y borrar recuerdos, vínculos, fotos y etiquetas de conexiones: rutas de `data/` con `requireMember`, en un batch con `activity_log` cuando corresponde.

### Rutas HTTP

| Método y ruta | Cuerpo | Respuesta |
|---|---|---|
| `POST /api/g/:groupId/recuerdos` | `{title, body?, happenedOn, happenedPrecision, posX, posY}` | `{id}` |
| `PATCH /api/g/:groupId/recuerdos/:id` | campos editables, `posX`/`posY` o `{deleted: boolean}` | `204` |
| `POST /api/g/:groupId/conexiones` | `{a, b, label?}` | `{id}` |
| `PATCH /api/g/:groupId/conexiones/:id` | `{label?}` o `{deleted: boolean}` | `204` |
| `POST /api/g/:groupId/recuerdos/:id/vinculos` | `{groupItemId}` o `{placeText}` | `{id}` |
| `PATCH /api/g/:groupId/vinculos/:id` | `{deleted: boolean}` | `204` |
| `POST /api/subidas/fotos` | `{groupId, memoryId, files: [{contentType: 'image/webp', bytes, thumbBytes}]}` (máx. 10) | `[{photoId, key, thumbKey, uploadUrl, thumbUploadUrl}]` |
| `POST /api/g/:groupId/fotos` | `{memoryId, photos: [{photoId, key, thumbKey, width, height, bytes}]}` | `204` |
| `PATCH /api/g/:groupId/fotos/:id` | `{position?}` o `{deleted: boolean}` | `204` |
| `POST /api/fotos/firmar` | `{groupId, photoIds: string[] (máx. 300), variant: 'thumb' \| 'full'}` | `{[photoId]: url}` |
| `GET /api/g/:groupId/papelera?tipo=` | — | elementos borrados con quién y cuándo |

Todas verifican sesión y pertenencia al grupo antes de leer, escribir o firmar. Ver detalles de R2 en 05.

### Tiempo real (`GroupRoom`, ver 05 §7)

| Mensaje | Origen | Contenido |
|---|---|---|
| `change` | servidor, tras guardar | `{table: 'memories'\|'memory_edges'\|'memory_photos'\|'memory_links', id, op: 'insert'\|'update'\|'delete'}` (`delete` = borrado suave) |
| `drag` | cliente → todos | `{memoryId, x, y}` (máx. 20/s por cliente) |
| `drop` | cliente → todos | `{memoryId}` |
| `presence` | servidor | `{users: [{userId, displayName, color}]}` |

## Componentes de UI (orientativo)

- Lienzo con React Flow: nodos personalizados (miniatura circular o ícono, título debajo, fecha pequeña), aristas rectas suaves, minimapa en escritorio, controles de zoom.
- Panel de detalle: carrusel de fotos, título, fecha, texto, vínculos como chips, conexiones listadas con acceso rápido, autor y última edición.
- Formulario de recuerdo en hoja/diálogo con validación Zod.
- Visor de fotos a pantalla completa con gestos (deslizar, pellizcar).
- Estado vacío: ilustración y texto "Su primer recuerdo empieza aquí" con botón para crearlo.

## Rendimiento

- **R-MR-28** Con 300 recuerdos y 400 conexiones, el mapa debe abrir en menos de 3 s en un teléfono de gama media con 4G y mantener desplazamiento fluido. Usar `onlyRenderVisibleElements`, miniaturas con `loading="lazy"` y memoización de nodos.

## Casos borde

- Dos integrantes arrastran el mismo nodo a la vez: cada cliente ve el último `drag` recibido; gana la última escritura al soltar.
- Recuerdo borrado mientras otro lo tiene abierto: el panel muestra "Este recuerdo fue enviado a la papelera" con botón *Restaurar*.
- Subida de fotos interrumpida: las fotos subidas se registran; las fallidas muestran *Reintentar*.
- Recuerdo con fecha futura: permitido (puede ser un plan convertido o un error); sin advertencia.

## Criterios de aceptación

- **AC-MR-01** *Dado* un grupo sin recuerdos, *cuando* un integrante crea el primero con título, fecha y una foto, *entonces* aparece en el centro del mapa con la miniatura como portada.
- **AC-MR-02** *Dado* dos integrantes con el mapa abierto, *cuando* uno crea un recuerdo, *entonces* el otro lo ve aparecer en menos de 2 s sin recargar.
- **AC-MR-03** *Dado* dos recuerdos, *cuando* un integrante arrastra del asa de uno al otro, *entonces* se crea la conexión y es visible para todos; repetir el gesto no crea un duplicado.
- **AC-MR-04** *Dado* un integrante que arrastra un nodo, *entonces* el otro integrante ve el movimiento en vivo y, al soltar y recargar, la posición se mantiene.
- **AC-MR-05** *Dado* un recuerdo con 2 conexiones, *cuando* se borra, *entonces* desaparece del mapa junto con sus conexiones, aparece en la papelera y, al restaurarlo, vuelven el nodo y sus conexiones.
- **AC-MR-06** *Dado* un recuerdo con fecha de precisión "año" 2019, *entonces* se muestra "2019" en el nodo y en el detalle.
- **AC-MR-07** *Dado* el filtro por autor activo, *entonces* los recuerdos de otros autores se ven atenuados y las conexiones se mantienen visibles.
- **AC-MR-08** *Dado* un usuario que no es integrante, *cuando* pide firmar fotos de ese grupo, *entonces* recibe `403`.

## Pruebas obligatorias

- Acceso (Vitest en Workers): DB-T07; borrado suave de recuerdos y fotos sin `DELETE`; `connectMemories` restaura; no se registran más de 10 fotos activas por recuerdo; AC-MR-08.
- Rendimiento: con `pnpm db:seed:grande`, `GET /api/g/:groupId/mapa` cabe en el presupuesto de CPU del plan gratis (medido en staging).
- Unitarias (Vitest): algoritmo de ubicación de nodos nuevos (R-MR-10); formateo de fechas con precisión (R-MR-02); compresión de imágenes (dimensiones de salida).
- E2E: AC-MR-01 a AC-MR-05 con dos contextos de navegador simultáneos.

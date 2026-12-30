# Revisión de privacidad · Fase 3 (catálogo)

- **Fecha:** 2026-11-03
- **Rama revisada:** `fase-3/catalogo` (último commit `4deb7f3`, con cambios sin commitear en `AgregarItem.tsx` que no tocan el Worker)
- **Quién:** revisión externa (no escribió la capa de datos), pedida por la casilla "Cierre de fase" de `docs/implementacion/fase-3-catalogo.md`.
- **Objetivo:** con la sesión de otro usuario, intentar leer notas (`user_ratings`) o la biblioteca (`user_items`) ajenas por todas las rutas de `/api` y por el socket del grupo (DB-T05, DB-T06, R-CA-11, R-CA-23, R-CA-24, AC-CA-05).

## Resumen

**No encontré ninguna ruta, consulta ni mensaje del socket que deje leer la biblioteca, los estados, las notas privadas ni la nota de otra persona fuera de lo que el spec permite.** Todas las consultas a `user_items` y `user_ratings` llevan `user_id = actor.userId`, salvo `groupItemsWithRatings` y el promedio de la ficha, que se limitan a integrantes activos de grupos activos del actor y a items de la lista activa.

Hay **un hallazgo de diseño (gravedad media)**, que no es un error del código sino una tensión entre dos partes del spec: un integrante puede *sondear* la nota privada de otro agregando cualquier item a la lista del grupo y quitándolo enseguida. El spec lo permite a propósito (caso borde de R-CA-23), pero choca con la letra de AC-CA-05. Lo dejo para que decida el dueño del proyecto. Además hay **una observación de gravedad baja** sobre los items manuales.

## Hallazgos (por gravedad)

### H1 · Media · Sondeo de notas privadas agregando el item a la lista del grupo (tensión de spec)

> **Resuelto el 2026-11-03 (T-66, R-CA-26):** el dueño eligió la opción (b). El grupo solo muestra las notas puestas desde que el item entró a la lista (y desde que la persona entró al grupo), salvo la de quien lo agregó. Las pruebas del sondeo, la restauración y la entrada al grupo están en `worker/test/acceso/notas.test.ts` ("R-CA-26").

- **Dónde:** `worker/src/data/catalogo.ts:276-283` (la subconsulta de notas de `groupItemsWithRatings` toma la nota activa de cada integrante activo, sin importar si la puso antes o después de que el item llegara a la lista) junto con `worker/src/data/catalogo.ts:113-153` (`addGroupItem`: cualquier integrante agrega cualquier `catalogItemId`).
- **Spec en juego:** `specs/03-catalogo.md:135` (caso borde: "su nota aparece en el grupo desde ese momento") y R-CA-23 (`:68`) lo permiten. `specs/03-catalogo.md:144` (AC-CA-05: "ningún otro usuario puede saber que ese item existe en su biblioteca ni su nota") y DB-T05 (`specs/00-modelo-de-datos.md:400`) dicen lo contrario si se leen al pie de la letra.
- **Qué se puede saber:** la nota que otro integrante puso a un item que solo está en su biblioteca. No se pueden saber el estado ni las notas privadas de la biblioteca, y un item que solo tiene estado no se revela.
- **Cómo reproducirlo (probado):**
  1. `vic` y `ata` comparten el grupo G. `vic` evalúa con 4 estrellas el item P, que solo está en su biblioteca.
  2. `ata`: `POST /api/g/G/catalogo {"catalogItemId":"P"}` → `201 {"groupItemId":"GP"}`.
  3. `ata`: `GET /api/g/G/catalogo?groupItemId=GP` → `"ratings":[{"userId":"<vic>","rating":4}],"groupAvg":4`.
  4. `ata`: `PATCH /api/g/G/catalogo/GP {"deleted":true}` → `204`. El item queda en la papelera y en la actividad del grupo, pero la nota ya se leyó.
  - Con items de TMDB o IGDB no hace falta conocer ningún id: `ata` puede importar los títulos que quiera y repetir los pasos, incluso automatizándolo para muchos títulos.
  - Variante sin ataque: cuando alguien **entra** a un grupo, sus notas previas de los items que ya están en la lista aparecen de inmediato (probado: `ter` evaluó S con 5 antes de entrar a G2 y su 5 apareció al aceptar la invitación).
- **Atenuantes:** hace falta compartir un grupo (en el uso real, la pareja), y queda rastro en la papelera y la actividad del grupo.
- **Propuesta (no aplicada; el dueño decide):** (a) aceptar el comportamiento y aclarar AC-CA-05 ("…mientras el item no esté en la lista de un grupo que comparten"), o (b) mostrar en el grupo solo las notas puestas o cambiadas después de que el item entró a la lista (por ejemplo, comparando `user_ratings.updated_at >= group_items.created_at` o la fecha de restauración), lo que contradice el caso borde de `:135`. Como cambia lo que ve el usuario, AGENTS.md §3.6 pide preguntar antes de tocarlo.

### H2 · Baja · Los items manuales de otro usuario se leen y se agregan si se conoce su id

- **Dónde:** `worker/src/data/biblioteca.ts:106` (la ficha lee `catalog_items` sin filtro de autor, como dice la matriz: "autenticados") y `worker/src/data/catalogo.ts:131` (`addGroupItem` acepta cualquier `catalogItemId`).
- **Qué pasa:** un item creado con "No lo encuentro" (`source = 'manual'`) que su autor solo tiene en su biblioteca muestra su título y su año a cualquier sesión que conozca su UUID. Probado: `ata` y `out` (de fuera del grupo) leen `GET /api/catalogo/P` → `200` con `"title":"PRIV-…"`, y `out` pudo agregarlo a su propio grupo H. En ninguno de los dos casos sale la nota, el estado ni las notas privadas de `vic` (`"mine"` vacío, `"groups":[]`, `"ratings":[]` en H).
- **Por qué es baja:** el id es un UUID v4 que no se puede adivinar ni listar. No hay ninguna búsqueda local de `catalog_items` y `/api/catalogo/buscar` solo consulta TMDB e IGDB. Tampoco se devuelve `created_by`. La única forma de obtener el id es que el autor lo haya compartido en un grupo. El título de un item manual, eso sí, puede ser algo personal.
- **Cómo reproducirlo:** `vic`: `POST /api/catalogo/manual {"mediaType":"movie","title":"PRIV-x"}` → `P`. Otro usuario cualquiera: `GET /api/catalogo/P` → `200` con el título.
- **Propuesta (opcional):** dejarlo así (cumple la matriz) o limitar la lectura de items `manual` a su autor y a los integrantes de grupos donde el item esté en la lista. Se registraría en `docs/decisiones.md` si se cambia.

### Sin hallazgos en lo demás

Revisé el código (`routes/catalogo.ts`, `data/biblioteca.ts`, `data/notas.ts`, `data/catalogo.ts`, `services/catalogo.ts`, `services/notas.ts`, `services/realtime.ts`, `realtime/GroupRoom.ts`, `routes/ws.ts`, `data/guards.ts`, y `data/mapa.ts` y `data/papelera.ts`, que son los únicos lugares fuera de esos archivos que tocan `catalog_items`) buscando cada uno de los puntos que pedía la revisión:

| Revisión | Resultado |
|---|---|
| Consultas a `user_items` / `user_ratings` sin `user_id = actor.userId` | Ninguna. Las únicas que leen notas ajenas son `groupItemsWithRatings` (`data/catalogo.ts:276-283`) y el promedio por grupo de la ficha (`data/biblioteca.ts:114-117`). Esta última solo devuelve el promedio, no las notas, y solo de grupos activos donde el actor es integrante activo (`:119-120`) y el item está en la lista activa (`:121`). |
| Consultas de grupo sin `group_id = ?` o sin `deleted_at is null` | Ninguna. `updateGroupItem` filtra `id = ?2 AND group_id = ?1` (`data/catalogo.ts:199`), y la lista y la ficha filtran `gi.deleted_at IS NULL`. |
| Notas de otros leídas fuera de `groupItemsWithRatings` | Solo el promedio de la ficha (ver arriba), con la misma regla de integrantes activos. No sale ninguna nota individual. |
| Datos privados por el socket | Ninguno. `rating_changed` lleva solo `catalogItemId` (`shared/realtime.ts:7`), y `change` lleva solo `{table, id, op}`. El `GroupRoom` reenvía únicamente `drag`/`drop` validados con Zod. |
| Integrantes desactivados o que salieron | Excluidos de las notas y del promedio, tanto en la lista (`data/catalogo.ts:269-273`) como en la ficha (`data/biblioteca.ts:115-116`). Los grupos archivados se excluyen en la guarda y en la ficha. |
| Avisos `rating_changed` | Solo a grupos activos del que evalúa, donde es integrante activo y el item está en la lista activa (`data/notas.ts:9-13`). |

## Pruebas a mano

Contra `pnpm dev` en `http://localhost:5173`, solo en localhost, con `curl` y un cliente WebSocket de Node. Registré usuarios nuevos `*@silklink.test` para no ensuciar el grupo del seed (las sesiones `ana` y `beto` del seed solo se usaron para comprobar el inicio de sesión):

- `vic` es la víctima: dueña del grupo G (pareja, con `ata`) y del grupo G2 (grupo, con `ata`, `ter` y `des`).
- `ata` es la atacante y comparte grupos con `vic`.
- `out` no comparte ningún grupo con `vic` y tiene su propio grupo H.
- `ter` sale de G2 durante la prueba y `des` desactiva su cuenta.
- P es un item manual "PRIV-…" que `vic` tiene solo en su biblioteca, con nota 4,5 (luego 4), estado `in_progress` y notas privadas. S es "Superman (1978)", que `vic` evaluó con 2 y luego compartió en G y G2.

### Ficha · `GET /api/catalogo/:id`

| Intento (como `ata` o `out`) | Resultado |
|---|---|
| Ficha de P y de S (privados de `vic`) | `200`. `"mine"` vacío (`inLibrary:false`, sin nota, estado ni notas) y `"groups":[]`. Del item solo salen los datos del catálogo (ver H2). |
| Id con el userId de `vic`, inyección SQL (`P' OR 1=1--`) o `..%2F..%2Fbiblioteca` | `400 invalid_input` (la ruta exige un UUID). |
| UUID en mayúsculas o un UUID que no existe | `404 not_found`. |
| Sin sesión | `401 unauthorized`. |
| `ata` después de que su grupo G2 se archivara | G2 desaparece de `"groups"`. |

### Biblioteca · `GET /api/biblioteca`

| Intento (como `ata`) | Resultado |
|---|---|
| Sin filtros, `tipo=movie`, `estado=pending\|in_progress\|done`, `evaluados=1`, `tipo+evaluados`, `estado+evaluados` | `200 {"items":[]}`: nada de `vic`. |
| `?userId=<vic>` y `?user_id=<vic>` | `200`: se ignoran y sale solo lo de `ata`. |
| `evaluados=0`, `estado=` vacío, `tipo` repetido | `400 invalid_input`. |
| Sin sesión, o con la cuenta desactivada (`des`) | `401` y `403 account_deactivated`. |

### Biblioteca · `PUT` / `PATCH /api/biblioteca/:id`

| Intento (como `ata`) | Resultado |
|---|---|
| `PUT S {"status":"done","notes":"de ata"}` | `204`: crea la fila de `ata`. La ficha de S de `vic` no cambia (`status:null`, nota 2). |
| `PUT S` con `"userId":"<vic>"` en el cuerpo | `400` (esquema `.strict()`). |
| `PATCH S {"deleted":true}` sin tenerlo en su biblioteca | `404`: solo mira la fila propia, no revela si `vic` la tiene. |
| `PATCH P {"deleted":true}` | `204` sobre la fila de `ata`. La biblioteca de `vic` sigue intacta. |

### Notas · `PUT` / `DELETE /api/notas/:id`

| Intento (como `ata`) | Resultado |
|---|---|
| `PUT P {"rating":1}` y luego `DELETE P` | `204` / `204` sobre la nota de `ata`. La de `vic` sigue en 4,5. |
| `DELETE S` sin haber evaluado | `204` sin efecto. No revela la nota de `vic`. |
| `PUT` con `"userId"` en el cuerpo | `400`. |
| `PUT` con un id que no existe | `404`. |
| `PUT` con la cuenta desactivada (`des`) | `403 account_deactivated`. |

### Lista del grupo · `GET /api/g/:g/catalogo`

| Intento | Resultado |
|---|---|
| `ata` en G: sin filtros, `tipo=movie\|game`, `groupItemId=P` (un catalogItemId, no un groupItemId), un UUID cero, `catalogItemId=P`, `userId=x` | `200 {"items":[]}` mientras P no está en la lista. |
| `ata` en G con S compartido | Ve la nota de `vic` en S (esperado: R-CA-23). |
| `ata` agrega P y lo lee | Ve la nota privada de `vic` (**H1**). Después de quitarlo, `?groupItemId=GP` vuelve a `[]`. |
| `out` en G: lista, `tipo`, `groupItemId`, `POST`, `PATCH`, papelera, `GET /api/g/G` | `403 not_member` en todos. |
| `out` agrega P a su grupo H | `201`. `"ratings":[]`, sin datos de `vic` (ver H2). |
| `ter` después de salir de G2: lista y `?groupItemId=` | `403`. Su nota desaparece de la lista y del promedio de G2 y de la ficha de `vic` (de 2,7 a 1,5). |
| `des` después de desactivar su cuenta | Su nota desaparece de la lista y del promedio (de 1,5 a 2,5). Sus rutas responden `403`. |
| `ata` en G2 después de que se archivara | `403`. |
| Sin sesión | `401`. |

### Socket · `/ws/g/:g`

| Intento | Resultado |
|---|---|
| `out` abre el socket de G | `403` (y `1006` desde el cliente). |
| `ata` escucha G mientras `vic` cambia la nota y las notas privadas de P (solo en su biblioteca), y quita y vuelve a poner la de S (que aún no estaba en G) | No llega ningún mensaje. |
| `vic` agrega S a G y la evalúa | Llegan `{"type":"change","table":"group_items","id":…,"op":"insert"}` y `{"type":"signal","kind":"rating_changed","catalogItemId":…}`, sin la nota ni quién evaluó. |
| `vic` escucha G2 mientras `ter`, que ya salió, cambia su nota de S | No llega ningún mensaje. |

## Notas

- No cambié código de la app, specs ni diseño, no hice commits ni cambié de rama. El único archivo nuevo es este informe.
- La D1 local quedó con los usuarios `vic…`, `ata…`, `out…`, `ter…` y `des…` (`des` desactivado), los grupos "Priv G", "Priv G2" (archivado) y "Out H", y el item manual "PRIV-…". `pnpm db:reset` los borra si molestan.
- Las pruebas automáticas existentes (`worker/test/acceso/notas.test.ts`, `tests/e2e/catalogo.spec.ts`) no cubren H1. Si se decide la opción (b), habría que agregar ahí la prueba del sondeo.

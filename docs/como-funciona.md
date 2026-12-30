# Cómo funciona SilkLink

Resumen de toda la lógica, con enlaces al código. Se lee en unos diez minutos.

1. [La idea](#la-idea)
2. [El camino de una petición](#el-camino-de-una-petición)
3. [Permisos](#permisos)
4. [Guardar sin errores cuando dos personas actúan a la vez](#guardar-sin-errores-cuando-dos-personas-actúan-a-la-vez)
5. [Tiempo real](#tiempo-real)
6. [El mapa](#el-mapa)
7. [El catálogo y las notas](#el-catálogo-y-las-notas)
8. [Fotos](#fotos)
9. [Planes y recordatorios](#planes-y-recordatorios)
10. [La app instalable](#la-app-instalable)
11. [Vivir dentro del plan gratis](#vivir-dentro-del-plan-gratis)
12. [Cómo se prueba](#cómo-se-prueba)
13. [Límites conocidos](#límites-conocidos)

## La idea

Cada persona tiene una cuenta y puede estar en varios **grupos**: una pareja admite 2 integrantes y un grupo, hasta 20. Se entra a un grupo con una invitación. Casi todo pertenece al grupo; la **biblioteca** es lo único privado de cada persona.

```mermaid
erDiagram
  PERSONA ||--o{ INTEGRANTE : "participa como"
  GRUPO ||--o{ INTEGRANTE : tiene
  GRUPO ||--o{ RECUERDO : guarda
  RECUERDO ||--o{ HILO : "se une con"
  RECUERDO ||--o{ FOTO : tiene
  GRUPO ||--o{ ITEM_DEL_GRUPO : lista
  ITEM_DEL_CATALOGO ||--o{ ITEM_DEL_GRUPO : "aparece en"
  PERSONA ||--o{ BIBLIOTECA : "tiene privada"
  ITEM_DEL_CATALOGO ||--o{ BIBLIOTECA : "aparece en"
  PERSONA ||--o{ NOTA : pone
  ITEM_DEL_CATALOGO ||--o{ NOTA : recibe
  GRUPO ||--o{ PLAN : organiza
  PLAN ||--o{ RECORDATORIO : genera
```

Las tablas reales están en [`schema.ts`](../worker/src/db/schema.ts).

## El camino de una petición

```mermaid
flowchart LR
  R["Ruta<br/>valida la entrada"] --> S["Servicio<br/>coordina y avisa"] --> D["Datos<br/>comprueba el permiso<br/>y escribe"] --> B[("Base")]
```

| Capa | Carpeta | De qué se ocupa |
|---|---|---|
| Ruta | [`worker/src/routes`](../worker/src/routes) | Lee la sesión y valida la entrada con Zod |
| Servicio | [`worker/src/services`](../worker/src/services) | Llama a los datos y, si algo cambió, avisa al grupo |
| Datos | [`worker/src/data`](../worker/src/data) | Comprueba el permiso y ejecuta el SQL |

Las consultas simples pasan directo de la ruta a los datos.

**Los errores** tienen un solo formato: `{ "error": "group_full" }`. El servidor nunca devuelve el error técnico; la app traduce cada código a un mensaje claro en [`errors.ts`](../src/lib/errors.ts). Los códigos posibles están en [`shared/errors.ts`](../shared/errors.ts), y `pnpm verify` falla si alguno no tiene su mensaje.

**Las validaciones** de [`shared/schemas`](../shared/schemas) se escriben una vez y las usan la app y el servidor.

## Permisos

La base (D1, que es SQLite) no puede decidir por sí sola quién lee cada fila. Por eso el control está en el código, con tres barreras:

1. **Guardas.** Cada función de datos que actúa por una persona empieza con `requireActiveUser`, `requireMember` o `requireOwner`, de [`guards.ts`](../worker/src/data/guards.ts).
2. **El grupo va en cada consulta.** Conocer el identificador de un recuerdo ajeno no sirve: la consulta también exige `group_id`.
3. **El lint vigila.** [`eslint.config.js`](../eslint.config.js) hace fallar la revisión si un archivo fuera de `data/` o `auth.ts` toca la base.

La base agrega sus propios seguros con disparadores: impiden mezclar datos de dos grupos y **bloquean cualquier borrado real** de datos de usuario. Borrar es marcar con una fecha, y por eso existe la papelera.

La cuenta usa Better Auth. El registro está cerrado a una lista de correos permitidos, y las contraseñas se guardan con PBKDF2, en [`password.ts`](../worker/src/lib/password.ts).

## Guardar sin errores cuando dos personas actúan a la vez

El error clásico es *leer, decidir y después escribir*: entre medio, otra persona pudo cambiar los datos. Aquí la condición va **dentro** de la escritura.

Ejemplo: queda un solo cupo y dos personas abren la invitación al mismo tiempo. `redeemInvite`, en [`invites.ts`](../worker/src/data/invites.ts), ejecuta un lote atómico:

1. Suma un uso a la invitación **solo si** sigue vigente y hay cupo, y la marca con un código único de esta operación.
2. Agrega al integrante **solo si** encuentra esa marca.
3. Registra la actividad y crea sus recordatorios, con la misma condición.

La segunda persona no encuentra su marca, así que no se escribe nada para ella y recibe "el grupo está lleno". La conversión de un plan en recuerdo usa la misma técnica.

## Tiempo real

![Ana mueve un recuerdo y Beto lo ve moverse](capturas/en-vivo.webp)

Cada grupo tiene una **sala**: un Durable Object que mantiene abiertas las conexiones de sus integrantes.

```mermaid
sequenceDiagram
  participant Ana
  participant Worker
  participant Sala as Sala del grupo
  participant Beto
  Ana->>Worker: Guarda un recuerdo
  Worker->>Worker: Comprueba el permiso y escribe
  Worker-->>Ana: Listo
  Worker->>Sala: Cambió el recuerdo 42
  Sala-->>Beto: Cambió el recuerdo 42
  Beto->>Worker: Pide los datos nuevos
  Worker-->>Beto: Los datos que Beto puede ver
```

**El aviso nunca lleva el contenido.** Solo dice qué tabla y qué identificador cambiaron. Así cada persona recibe los datos por el camino normal, con sus permisos, y la sala no puede filtrar nada privado.

Otros detalles, en [`GroupRoom.ts`](../worker/src/realtime/GroupRoom.ts) y [`useGroupSocket.ts`](../src/features/grupos/hooks/useGroupSocket.ts):

- La sesión, la pertenencia al grupo y el sitio de origen se comprueban **antes** de abrir la conexión.
- El arrastre en el mapa sí viaja en vivo, con un máximo de 20 mensajes por segundo. Solo se guarda la posición final.
- Si se corta la conexión, la app reintenta con esperas cada vez más largas y vuelve a pedir el estado completo.
- A quien sale o es quitado del grupo se le cierra la conexión de inmediato.

En la app, los cambios propios se ven al instante y se deshacen si el servidor los rechaza.

## El mapa

![Crear un recuerdo nuevo](capturas/nuevo-recuerdo.webp)

Está en [`src/features/mapa`](../src/features/mapa) y usa React Flow.

- **Dónde aparece un recuerdo nuevo:** cerca del recuerdo con la fecha más próxima. Desde ahí se recorre una espiral hasta encontrar un lugar que no choque con otros (`placeNewNode`, en [`mapa.ts`](../src/features/mapa/mapa.ts)).
- **Inclinación de cada tarjeta:** se calcula a partir de su identificador y no al azar; así no cambia cada vez que se dibuja.
- **Hilos:** unir A con B es lo mismo que unir B con A. El par se ordena antes de guardar, y no puede haber dos hilos iguales.
- **Posición y zoom:** se recuerdan en cada dispositivo.

## El catálogo y las notas

![Catálogo de películas, series y juegos](capturas/catalogo.webp)

Una película existe **una vez** en el catálogo. Lo que cambia es dónde se usa:

| Dato | De quién es | Quién lo ve |
|---|---|---|
| Ficha (título, año, póster) | Común | Cualquier persona con sesión |
| Estado en la lista: pendiente, en curso o terminado | Del grupo | Sus integrantes |
| Estado y notas escritas en la biblioteca | De la persona | Solo ella |
| Calificación, de 0,5 a 5 estrellas | De la persona, una sola | Ella y, con una condición, sus grupos |

**La condición de las calificaciones** salió de una revisión de privacidad. Antes, bastaba con agregar una película al grupo para descubrir qué nota le había puesto otra persona en su biblioteca. Ahora una nota se ve en el grupo solo si se guardó después de que la película entró a la lista y de que la persona entró al grupo, o si es de quien agregó la película. Es la regla `VISIBLE_RATING` de [`catalogo.ts`](../worker/src/data/catalogo.ts).

**La búsqueda** consulta TMDB para películas y series, e IGDB para juegos. Las respuestas externas se validan antes de usarlas, hay un límite de 30 búsquedas por minuto por persona, y lo importado no se vuelve a pedir en 30 días. Si el servicio externo falla, se puede agregar el título a mano.

En series y anime se puede calificar cada temporada: la nota general pasa a ser el promedio.

## Fotos

```mermaid
sequenceDiagram
  participant App
  participant Worker
  participant R2 as Almacén de fotos
  App->>App: Reduce la foto y crea la miniatura
  App->>Worker: Pide permiso para subir
  Worker-->>App: Direcciones firmadas, válidas 10 minutos
  App->>R2: Sube los archivos directo
  App->>Worker: Ya subí la foto
  Worker->>R2: ¿Existe de verdad?
  Worker->>Worker: La registra en el recuerdo
```

Las fotos no pasan por el servidor. El navegador las deja en 2.048 píxeles como máximo y crea una miniatura de 400, en [`fotos.ts`](../src/features/mapa/fotos.ts). Para verlas también se usan direcciones firmadas que vencen. Un recuerdo admite 10 fotos, y ese tope lo aplica la base.

## Planes y recordatorios

![Planes con recordatorios](capturas/planes.webp)

Al crear un plan se genera un recordatorio por cada integrante y cada anticipación elegida. Después, un reloj trabaja cada 5 minutos:

```mermaid
flowchart LR
  T["Reloj<br/>cada 5 min"] --> A["Reclama los<br/>recordatorios vencidos"]
  A --> Q{"¿Sigue<br/>siendo válido?"}
  Q -->|"no"| O["Lo omite"]
  Q -->|"sí"| C[("Cola de salida")]
  C --> E["Envía cada aviso<br/>por separado"]
  E -->|"falla"| C
  E -->|"llega"| L["Queda como enviado"]
```

- **Reclamar** marca las filas en una sola operación: dos relojes a la vez no toman el mismo recordatorio. Si el proceso muere a la mitad, el reclamo vence a los 10 minutos.
- **Se omite** si el plan ya empezó, se canceló, o la persona salió del grupo o apagó los avisos.
- **La hora** se guarda en UTC y se escribe en la zona de cada persona.
- **Los envíos fallidos** se reintentan hasta 5 veces, y los dispositivos que ya no existen se desactivan.

El código está en [`tick.ts`](../worker/src/services/tick.ts) y [`push.ts`](../worker/src/data/push.ts).

## La app instalable

El service worker, en [`sw.ts`](../src/sw.ts), guarda la estructura de la app y las miniaturas ya vistas. **Nunca guarda respuestas de la API**, para no dejar datos privados ni viejos en el equipo. Sin conexión, la app lo avisa y desactiva los botones de guardar. Cuando hay una versión nueva, la persona decide cuándo actualizar.

## Vivir dentro del plan gratis

El proyecto se diseñó para no costar nada, y ese límite explica varias decisiones:

| Límite | Qué se hizo |
|---|---|
| 10 ms de procesador por petición | SQLite arma el JSON del mapa completo; antes el servidor convertía cada fila |
| 10 ms por petición, también para los avisos | Cada notificación se envía en su propia ejecución, y se toman 100 recordatorios por vez |
| 5 millones de filas leídas al día | Al cambiar un título se vuelve a pedir solo ese título, no la lista entera; dos índices nuevos quitaron las lecturas más caras |
| 3 MB para el Worker | La compilación falla si pasa de 2,5 MB |

Las mediciones están en el [registro de decisiones](decisiones.md): `T-50`, `T-51`, `T-77` y `T-100`.

## Cómo se prueba

| Qué | Dónde | Cómo |
|---|---|---|
| Permisos | [`worker/test/acceso`](../worker/test/acceso) | Una persona ajena intenta leer y cambiar datos |
| Invitaciones, planes y avisos | [`worker/test/servicios`](../worker/test/servicios) | Base real dentro del entorno de Cloudflare |
| Salas en vivo | [`worker/test/realtime`](../worker/test/realtime) | Conexiones abiertas a la sala |
| Lógica y componentes | `src/**/*.test.ts(x)` | Junto al código que prueban |
| Recorridos completos | [`tests/e2e`](../tests/e2e) | Chromium, WebKit de iPhone y la app instalada; incluye accesibilidad |

La [integración continua](../.github/workflows/ci.yml) está preparada para ejecutar todo en cada cambio.

## Límites conocidos

- **Sin edición sin conexión.** Se necesita internet para leer datos nuevos y para guardar.
- **Sin correos.** Recuperar la contraseña requiere un enlace creado por quien administra la app.
- **Sesión revocada:** puede seguir abierta hasta 5 minutos, porque se guarda ese tiempo para ahorrar consultas. El permiso sobre cada grupo sí se comprueba siempre.
- **El mapa se carga completo.** Alcanza de sobra para cientos de recuerdos; para miles habría que cargarlo por partes.

Las mejoras posibles, y qué haría falta para cada una, están en [mejoras.md](mejoras.md).

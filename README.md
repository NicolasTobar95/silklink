# SilkLink

[![CI](https://github.com/NicolasTobar95/silklink/actions/workflows/ci.yml/badge.svg)](https://github.com/NicolasTobar95/silklink/actions/workflows/ci.yml)

App instalable para que una pareja o un grupo pequeño guarde sus recuerdos, su lista de películas, series, anime y juegos, y sus planes. La acompaña Seda, una gusana de seda.

![Ana mueve un recuerdo en su computador y Beto lo ve moverse en su celular](docs/capturas/en-vivo.webp)

*Dos personas en el mismo mapa: lo que Ana arrastra en su computador se mueve en el celular de Beto.*

**[Ver el proyecto en mi portafolio](https://portfolio-218.pages.dev/proyectos/silklink/)** · **[Cómo funciona por dentro](docs/como-funciona.md)** · **[Probarla](#probarla)**

> **In short:** an installable web app where couples and small groups share a live map of memories, a movie and game list, and plans with reminders. React 19 on the front, a single Cloudflare Worker on the back, designed to run entirely on the free plan. The docs are in Spanish.

## Qué hace

SilkLink reúne en un solo lugar lo que una pareja o un grupo de amigos (hasta 20 personas) suele tener repartido entre chats, fotos y listas sueltas:

- **Películas, series, anime y juegos.** Se buscan por nombre y se agregan a la lista del grupo con su póster y sus datos. Cada persona los califica con estrellas, y la app muestra la nota de cada una y el promedio del grupo. La lista se organiza en pendiente, en curso y terminado, con filtros y etiquetas.
- **Recuerdos.** Son tarjetas con fotos sobre un mapa libre, que se mueven y se unen con hilos.
- **Planes.** Tienen fecha, hora y recordatorios. Cuando un plan se cumple, se puede convertir en recuerdo.

Lo que cambia una persona aparece al momento en la pantalla de las demás. Cada una tiene también una biblioteca privada que el grupo no ve, y lo que se borra va a una papelera desde la que se puede restaurar.

| Películas del grupo | Juegos del grupo |
|---|---|
| ![Películas de la lista, con sus pósters y promedios](docs/capturas/catalogo.webp) | ![Juegos de la lista, con sus portadas y promedios](docs/capturas/juegos.webp) |

| Crear un recuerdo con foto | Planes con recordatorios |
|---|---|
| ![Formulario para crear un recuerdo](docs/capturas/nuevo-recuerdo.webp) | ![Planes con recordatorios](docs/capturas/planes.webp) |

| La lista en el celular | Calificar una película |
|---|---|
| <img src="docs/capturas/celular-catalogo.webp" alt="La lista de películas en un celular" width="240"> | <img src="docs/capturas/celular-ficha.webp" alt="Ficha de una película con la nota en estrellas y el promedio del grupo" width="240"> |

Las personas y los recuerdos son inventados, con fotos de uso libre. Los pósters y portadas pertenecen a sus dueños y se muestran solo como ejemplo. La demo local trae datos parecidos, sin estas imágenes.

## Cómo está hecho

Es un proyecto propio que abarca las reglas del producto, el diseño, la app, el servidor, la base de datos y las pruebas.

**Tecnologías:** React 19, TypeScript, TanStack Query, Hono, Better Auth, Cloudflare (Workers, D1, R2 y Durable Objects), Drizzle, Vitest y Playwright.

```mermaid
flowchart LR
  A["App en el navegador<br/>React 19 + TanStack Query"] -->|"API"| W["Worker de Cloudflare<br/>Hono + Better Auth"]
  A <-->|"WebSocket"| G["Sala del grupo<br/>Durable Object"]
  A -->|"sube fotos con<br/>una URL firmada"| F[("Fotos<br/>R2")]
  W --> D[("Base de datos<br/>D1 / SQLite")]
  W -->|"avisa qué cambió"| G
  W --> X["TMDB e IGDB"]
  C["Reloj, cada 5 min"] --> W
  W -->|"recordatorios"| P["Notificaciones push"]
```

Todo el servidor es un solo Worker. Las peticiones pasan siempre por las mismas capas: **ruta → servicio → datos → base**.

## Decisiones que vale la pena mirar

Para empezar por un solo archivo, [`guards.ts`](worker/src/data/guards.ts) reúne los permisos de la app: decide quién puede ver y cambiar cada cosa.

| Problema | Solución | Código |
|---|---|---|
| La base no controla quién puede leer cada fila | Una sola carpeta toca la base, cada función empieza comprobando el permiso, y el lint falla si alguien se la salta | [`guards.ts`](worker/src/data/guards.ts) · [`eslint.config.js`](eslint.config.js) |
| Dos personas usan a la vez la última invitación | La condición se comprueba dentro de la misma escritura, en un lote atómico | [`invites.ts`](worker/src/data/invites.ts) |
| El tiempo real puede filtrar datos privados | El aviso solo dice qué cambió; cada persona vuelve a pedirlo con sus propios permisos | [`GroupRoom.ts`](worker/src/realtime/GroupRoom.ts) |
| Un recordatorio no debe perderse si algo falla | Primero se guarda en una cola y después se envía, con hasta 5 intentos | [`push.ts`](worker/src/data/push.ts) |
| El plan gratis da 10 ms de procesador por petición | El navegador reduce las fotos y las sube directo; la base arma el JSON del mapa | [`fotos.ts`](src/features/mapa/fotos.ts) · [`mapa.ts`](worker/src/data/mapa.ts) |

El porqué de cada una está en [Cómo funciona](docs/como-funciona.md).

## Probarla

Necesitas Node 24 y pnpm.

```bash
pnpm install
pnpm dev        # http://localhost:5173
```

Todo funciona en tu computador, sin cuentas ni claves: la base, las fotos y el tiempo real corren en un Cloudflare simulado. La primera vez se crean solos los secretos locales y los datos de ejemplo.

1. Entra con **Probar como Ana**.
2. Abre otro navegador y entra con **Probar como Beto**.
3. Arrastra un recuerdo: se mueve en las dos pantallas.
4. En el catálogo, busca **superman**. La búsqueda usa respuestas grabadas; los pósters sí se cargan desde internet.

## Pruebas

```bash
pnpm verify     # lint, tipos y 365 pruebas de la app y del Worker
pnpm e2e        # recorridos completos en Chromium y en WebKit de iPhone
pnpm build      # compila y revisa el tamaño del Worker
pnpm db:reset   # vuelve a los datos de ejemplo
```

Las pruebas del Worker corren en el mismo entorno de ejecución de Cloudflare, con una base real. Un grupo completo, [`worker/test/acceso`](worker/test/acceso), comprueba que nadie pueda leer ni cambiar lo de otro grupo.

## Carpetas

```
src/        la app: pantallas (routes), módulos (features) y componentes
worker/     el servidor: rutas, servicios, acceso a datos, tiempo real y migraciones
shared/     lo que usan los dos: validaciones, tipos y códigos de error
specs/      las reglas del producto, numeradas
docs/       cómo funciona, diseño, decisiones y guías
tests/      recorridos en el navegador
```

## Cómo se construyó

Primero escribí las reglas y después el código. Cada regla tiene un código, como `R-MR-07`, que se repite en el código que la cumple y en sus pruebas: búscalo en el repositorio y verás el recorrido completo. Las decisiones quedaron en un [registro con su fecha y su razón](docs/decisiones.md), y [`AGENTS.md`](AGENTS.md) reúne las normas que siguen las personas y los agentes de IA que trabajan en el proyecto.

El [índice de la documentación](docs/README.md) dice qué contiene cada documento.

## Usar servicios reales

Copia las claves de TMDB, Twitch (IGDB) y Web Push en `.dev.vars` (ver `.dev.vars.example`) y deja `EXTERNO_SIMULADO` vacío en `wrangler.jsonc`. Para publicarla, agrega tus entornos en ese archivo con tu base D1 y tu bucket de R2.

Datos de películas y series de [TMDB](https://www.themoviedb.org) y de juegos de [IGDB](https://www.igdb.com). Este producto usa la API de TMDB, pero no está avalado ni certificado por TMDB.

## Licencia

Todos los derechos reservados. El código se muestra como parte de mi portafolio; ver [`LICENSE`](LICENSE).

Hecho por Nicolás Tobar · [Portafolio](https://portfolio-218.pages.dev/) · [GitHub](https://github.com/NicolasTobar95)

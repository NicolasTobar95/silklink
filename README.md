# SilkLink

[![CI](https://github.com/NicolasTobar95/silklink/actions/workflows/ci.yml/badge.svg)](https://github.com/NicolasTobar95/silklink/actions/workflows/ci.yml)

App instalable para que una pareja o un grupo pequeño guarde sus recuerdos, su lista de películas, series, anime y juegos, y sus planes. La acompaña Seda, una gusana de seda.

![Ana mueve un recuerdo en su computador y Beto lo ve moverse en su celular](docs/capturas/en-vivo.webp)

*Dos personas en el mismo mapa: lo que Ana arrastra en su computador se mueve en el celular de Beto.*

**[Ver el proyecto en mi portafolio](https://portfolio-218.pages.dev/proyectos/silklink/)** · **[Cómo funciona por dentro](docs/como-funciona.md)** · **[Probarla](#probarla)**

> **In short:** an installable web app where couples and small groups share a live map of memories, a movie and game list, and plans with reminders. React 19 on the front, a single Cloudflare Worker on the back, designed to run entirely on the free plan. The docs are in Spanish.

## En un minuto

- **Qué es:** un proyecto propio que abarca reglas del producto, diseño, app, servidor, base de datos y pruebas.
- **El problema:** varias personas cambian lo mismo a la vez, y cada una solo debe ver lo que le corresponde.
- **La parte más interesante:** los avisos en vivo dicen qué cambió, pero no llevan los datos. Cada persona los vuelve a pedir con sus propios permisos.
- **La calidad:** 365 pruebas automáticas, más recorridos completos en el navegador.
- **Tecnologías:** React 19, TypeScript, TanStack Query, Hono, Better Auth, Cloudflare (Workers, D1, R2 y Durable Objects), Drizzle, Vitest y Playwright.

Si vas a mirar un solo archivo, que sea [`guards.ts`](worker/src/data/guards.ts): todos los permisos de la app pasan por ahí.

## Qué hace

| Función | Detalle |
|---|---|
| **Mapa de recuerdos** | Tarjetas con fotos que se arrastran y se unen con hilos |
| **Catálogo compartido** | Lista del grupo con estados, notas en estrellas, filtros y etiquetas; cada persona tiene además su biblioteca privada |
| **Planes** | Fecha, hora y recordatorios; un plan cumplido se convierte en recuerdo |
| **Cambios en vivo** | Lo que hace una persona aparece en la pantalla de las demás, incluido el arrastre en el mapa |
| **Nada se pierde** | Lo borrado va a una papelera y se puede restaurar; la actividad queda registrada |

| Mapa de recuerdos | Catálogo compartido |
|---|---|
| ![Mapa de recuerdos unidos con hilos](docs/capturas/mapa.webp) | ![Catálogo de películas, series y juegos](docs/capturas/catalogo.webp) |

| Planes con recordatorios | En el celular |
|---|---|
| ![Planes con recordatorios](docs/capturas/planes.webp) | <img src="docs/capturas/celular.webp" alt="El mapa de recuerdos en un celular" width="220"> |

Todos los datos son inventados.

## Cómo está armado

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

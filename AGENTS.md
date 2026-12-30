# AGENTS.md · Instrucciones para agentes de código

Este archivo es para cualquier agente (Codex, Copilot, Claude, Cursor…) y para personas que trabajen en el repo. **Léelo completo antes de tocar código.** Si algo aquí contradice tu intuición, gana este archivo.

---

## 1. Qué es SilkLink

Web app instalable (PWA) en español para que **parejas y grupos pequeños** guarden cosas en común:

- **Mapa de recuerdos**: constelación de "polaroids" unidas a mano por hilos. Es el corazón del producto.
- **Catálogo**: pelis, series, anime y juegos. Cada persona tiene una **biblioteca privada** y cada grupo una **lista compartida** con su propio estado. La nota (estrellas de 0,5 a 5) es una sola por persona y se ve en todos sus grupos.
- **Planes** con fecha, hora y recordatorios push; un plan cumplido se convierte en recuerdo.

Stack (todo en **Cloudflare, plan gratis**; D-13..D-17): SPA con React 19 + Vite + React Router + TypeScript estricto + Tailwind v4 · un **Worker** con Hono (API), Better Auth, Cron Trigger y el Durable Object `GroupRoom` (tiempo real) · **D1** (SQLite, con Drizzle) · **R2** (fotos). Sin correos ni dominio propio por ahora (D-19): registro con lista cerrada `ALLOWED_EMAILS`. Detalle y razones en `docs/plan-cloudflare.md`.

---

## 2. Fuentes de verdad (en este orden)

1. **`specs/`** — reglas (`R-XX-nn`), contratos, permisos y criterios de aceptación (`AC-XX-nn`). Si el código no coincide con el spec, el código está mal.
2. **`docs/diseno/`** — sistema visual, especificación de componentes, pantallas con textos exactos y mockups. El diseño es tan obligatorio como el spec.
3. **`docs/implementacion/`** — cómo construir cada fase, paso a paso, con patrones de código y errores comunes.
4. **`docs/plan-cloudflare.md`** (arquitectura) y **`docs/plan.md`** (producto) — contexto y razones de las decisiones.
5. **`docs/decisiones.md`** — registro de decisiones tomadas durante la implementación.

Antes de implementar algo, busca su regla en `specs/` (`grep -rn "R-MR-10" specs`) y su pantalla en `docs/diseno/pantallas.md`.

---

## 3. Cómo trabajar

1. **Una fase a la vez**, en orden: `docs/implementacion/fase-0-base.md` → … → `fase-5-pulido.md`. No empieces una fase sin terminar la anterior (todas sus casillas marcadas y pruebas en verde).
2. Dentro de una fase, sigue las tareas en orden. Cada tarea dice qué archivos crear, qué reglas cumple y cómo verificarla.
3. **Ramas y commits pequeños**: una rama por tarea o grupo de tareas (`fase-2/subida-fotos`). Mensajes en español, en imperativo, mencionando reglas: `Agrega subida de fotos a R2 (R-MR-13..15)`.
4. **Pruebas primero en lo delicado**: para permisos, servicios y reglas de catálogo, escribe primero la prueba de acceso que falla (Vitest en Workers, `worker/test/`) y luego la migración o el servicio.
5. **Al terminar una tarea**: `pnpm verify` debe pasar (ver §5). Marca la casilla en el archivo de la fase.
6. **Si algo no está definido** en spec ni diseño: elige la opción más simple que respete los principios (§4), regístrala en `docs/decisiones.md` con fecha y razón, y sigue. Si la decisión cambia datos, permisos o algo visible para el usuario de forma importante, **detente y pregunta** al dueño del proyecto.
7. **Nunca** cambies el spec o el diseño para que calce con tu código. Si crees que el spec está mal, propón el cambio en `docs/decisiones.md` como "Pendiente" y pregunta.

---

## 4. Reglas de oro (no negociables)

### Datos y permisos
- **Nunca `DELETE` sobre datos de usuario.** Todo borrado es `deleted_at` (borrado suave). El trigger `forbid_delete` lo bloquea en la base; no lo quites ni lo "esquives".
- **D1 no tiene RLS: la seguridad vive en el Worker.**
  - **Solo `worker/src/data/` (y `worker/src/auth.ts`, para Better Auth) usa `env.DB`.** Rutas, servicios y el Durable Object llaman funciones de `data/`, nunca a D1 directo (lo vigila ESLint).
  - Toda función de `data/` recibe el `Actor` autenticado y empieza con su guarda (`requireActiveUser`, `requireMember`, `requireOwner`). Sin guarda no hay consulta.
  - Toda consulta de datos de grupo filtra `group_id = ?` y `deleted_at is null`; toda escritura incluye `group_id = ?` en el `WHERE`.
- **Toda tabla nueva** nace con: migración, esquema Drizzle, guardas en `data/`, fila en la matriz de permisos (spec 00 §5), triggers que le correspondan (`forbid_delete`, `set_updated_at`, `check_group_consistency`) y pruebas de acceso. Sin excepción.
- **La biblioteca personal es privada.** `user_items` y `user_ratings` solo se leen con `user_id = actor.userId`. Las notas de otros se leen **solo** con el servicio `groupItemsWithRatings`. No agregues atajos "para simplificar".
- Operaciones que tocan varias tablas o validan reglas cruzadas → **servicio** en `worker/src/services/` con **un solo `db.batch([...])`** (atómico). Las validaciones dependientes de otras filas van como SQL condicional dentro del batch; nunca "leer, decidir en JS y escribir" (ver `patrones.md` §5).
- **Esquema solo por migraciones** en `worker/migrations/` (generadas con `pnpm db:generate` desde `worker/src/db/schema.ts` y revisadas a mano). Nunca cambios en el panel ni `wrangler d1 execute` contra remoto para cambiar esquema. Una migración publicada no se edita.
- Después de guardar datos de grupo, el servicio avisa al `GroupRoom` con eventos `{table, id, op}`. **Nunca** se envían datos privados por el socket.

### Secretos
- El navegador nunca recibe: `BETTER_AUTH_SECRET`, claves de TMDB/IGDB/Twitch, R2, VAPID privada, `TICK_SECRET`. En la SPA solo existen variables `VITE_*`, y solo valores públicos.
- Los secretos se cargan con `wrangler secret put` (remoto) y `.dev.vars` (local). Solo el código de `worker/` puede leer `env`.
- Nunca imprimas secretos en logs ni los subas al repo. `.dev.vars` está en `.gitignore`.

### Código
- TypeScript `strict`, sin `any` (usa `unknown` y estrecha). Sin `// @ts-ignore`.
- **Zod** valida todo input: formularios, rutas HTTP (`@hono/zod-validator`), mensajes del socket y respuestas de APIs externas. Los esquemas compartidos viven en `shared/`.
- **Fechas**: en la base siempre milisegundos UTC (`integer`); en pantalla siempre en la zona del perfil del usuario (helpers de `src/lib/fechas.ts`). Nunca `new Date().toLocaleString()` suelto.
- **Notas**: número de 0,5 a 5 en pasos de 0,5. Se muestran con coma decimal ("4,5"). Helpers en `src/lib/notas.ts`.
- **Errores**: los servicios lanzan `AppError` con códigos (`invite_invalid:expired`, `group_full`, `not_member`…). La API responde `{error: codigo}`. La SPA los traduce con `src/lib/errors.ts`. Nunca muestres un error técnico al usuario.
- **CPU del plan gratis (10 ms por invocación)**: nada de trabajo pesado en el Worker. Hash de contraseña solo con PBKDF2 de Web Crypto; nada de bucles grandes en JS; respuestas paginadas; cada push en su propia invocación. Si una ruta se acerca al límite, avisa antes de seguir.
- **UI**: solo colores, radios y sombras de `docs/diseno/tokens.css`. Nada de hex sueltos en componentes. Textos de la UI exactamente como en `docs/diseno/pantallas.md`.
- Accesibilidad: elementos reales (`button`, `a`, `label` + `input`), `aria-label` en botones de ícono, foco visible, contraste AA, áreas táctiles ≥ 44 px.

### Alcance
- **Todo gratis, sin excepción (D-18).** La app es para dos personas. Nunca propongas ni configures un plan o servicio de pago; si algo no cabe en el plan gratis, se simplifica o se mueve al navegador.
- Solo español, solo modo claro, sin login social, sin offline, sin progreso por episodio, sin AniList (todo está fuera del MVP).
- No agregues dependencias sin necesidad. Antes de instalar algo, revisa §6. Si agregas una, anótala en `docs/decisiones.md`. Vigila el tamaño del Worker: máx. 3 MB comprimido en el plan gratis (CI avisa a los 2,5 MB).

---

## 5. Comandos

```bash
pnpm install
pnpm dev                 # Vite con @cloudflare/vite-plugin: SPA + Worker + D1/R2/DO locales en http://localhost:5173
pnpm db:generate         # drizzle-kit: nueva migración SQL desde worker/src/db/schema.ts
pnpm db:migrate          # aplica migraciones a la D1 local
pnpm db:reset            # borra la D1 local, migra y carga worker/seed.sql
pnpm test                # Vitest: SPA (jsdom) + Worker (vitest-plugin, incluye pruebas de acceso)
pnpm e2e                 # Playwright (levanta pnpm dev)
pnpm lint                # ESLint (incluye la regla que aísla env.DB)
pnpm typecheck           # tsc --noEmit en src/, worker/ y shared/
pnpm verify              # lint + typecheck + test (lo que corre CI)
pnpm build               # build de la SPA y del Worker; informa el tamaño comprimido
pnpm db:seed:grande      # 300 recuerdos y 400 conexiones para medir rendimiento (se agrega en la Fase 2)
```

Los scripts se definen en la Fase 0 (`docs/implementacion/fase-0-base.md`); `db:seed:grande` en la Fase 2. No se necesita Docker. Usuarios de prueba del seed: `ana@silklink.test` y `beto@silklink.test`, contraseña `silklink123`. La app no envía correos (D-19); `.dev.vars` permite registrar cualquier `*@silklink.test`.

---

## 6. Dependencias aprobadas

| Uso | Paquete |
|---|---|
| UI | `react@19`, `react-dom@19`, `react-router` |
| Build | `vite`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `tailwindcss@4`, `@cloudflare/vite-plugin` (dev) |
| Worker | `hono`, `@hono/zod-validator`, `wrangler` (dev; `wrangler types` genera los tipos del runtime) |
| Lenguaje y lint | `typescript@~6.0` (dev; no la 7 hasta que `typescript-eslint` la soporte), `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `globals`, `@types/react`, `@types/react-dom`, `@types/node` (dev) |
| Base de datos | `drizzle-orm`, `drizzle-kit` (dev) |
| Auth | `better-auth` |
| Validación | `zod` |
| Estado de servidor | `@tanstack/react-query` |
| UI accesible | `@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-select`, `@radix-ui/react-popover`, `@radix-ui/react-slider` |
| Íconos | `lucide-react` |
| Toasts | `sonner` |
| Fuentes | `@fontsource/fredoka`, `@fontsource/nunito`, `@fontsource/dm-serif-display` |
| Mapa | `@xyflow/react` |
| Fechas | `date-fns`, `date-fns-tz` |
| Imágenes | `browser-image-compression` (o canvas propio) |
| R2 (firmas) | `aws4fetch` |
| Push | `@block65/webcrypto-web-push` (T-22) |
| PWA | `serwist`, `@serwist/vite` |
| Pruebas | `vitest`, `@cloudflare/vitest-plugin`, `@testing-library/react`, `jsdom`, `msw`, `@playwright/test`, `@axe-core/playwright` |
| Scripts | `tsx` (dev) |

Prohibidas por el entorno: `next`, `@supabase/*`, `@aws-sdk/*` (pesan demasiado para el Worker), `web-push` (usa `crypto` de Node), `bcrypt`/`argon2`/scrypt en JS (superan los 10 ms de CPU).

---

## 7. Estructura del repo

```
src/                    SPA (Vite + React Router). Archivos de ruta finos: delegan a features/
  routes/
    (auth)/             entrar, registro, recuperar, restablecer, cuenta-desactivada
    (app)/              inicio, biblioteca, item/$id, ajustes (requieren sesión)
    (app)/g/$groupId/   mapa, catalogo, planes, mas, actividad, papelera, ajustes
    invitar/$code/  instalar/  offline/   públicas (sin sesión)
    admin/estado/       solo ADMIN_EMAILS (R-PL-12)
    dev/ui/             catálogo de componentes, solo en desarrollo
  components/ui/        componentes genéricos del sistema visual (Button, Card, Sheet…)
  features/<modulo>/    components/, hooks/, queries.ts
  lib/                  api.ts, realtime.ts, fechas.ts, notas.ts, errors.ts
  sw.ts                 service worker (Serwist)
worker/
  src/index.ts          fetch (Hono) + scheduled + export de GroupRoom
  src/routes/           rutas HTTP por módulo (finas: validan y llaman servicios o data/)
  src/services/         operaciones atómicas (antes RPC)
  src/data/             ÚNICA capa con acceso a D1: guardas + consultas
  src/db/schema.ts      esquema Drizzle
  src/auth.ts           Better Auth
  src/realtime/         GroupRoom (Durable Object)
  src/lib/              r2.ts, tmdb.ts, igdb.ts, push.ts, email.ts
  migrations/           SQL versionado (NNNN_descripcion.sql)
  seed.sql              datos de desarrollo
  test/                 Vitest en el runtime de Workers (acceso/, servicios/, rutas/)
shared/                 enums, esquemas Zod, códigos de error y tipos de la API
scripts/                reactivate-user.ts, report-orphans.ts, seed-grande.ts
tests/e2e/              Playwright
wrangler.jsonc          bindings (DB, BUCKET, GROUP_ROOM, SELF, EMAIL, ASSETS) y entornos
specs/  docs/           especificación, diseño, guías
```

---

## 8. Definición de "terminado" para cualquier tarea

- [ ] Cumple las reglas `R-…` que la tarea menciona y sus `AC-…` pasan.
- [ ] Se ve como el mockup (comparar lado a lado en 390 px y 1440 px) y usa los textos exactos.
- [ ] Estados de carga, vacío y error implementados según `pantallas.md`.
- [ ] Funciona con teclado y lector de pantalla básico (etiquetas, foco).
- [ ] Pruebas nuevas: de acceso para datos y servicios, Vitest para lógica, Playwright para los AC marcados como E2E.
- [ ] `pnpm verify` en verde y el Worker por debajo de 2,5 MB comprimido. Sin `console.log` olvidados.
- [ ] Casilla marcada en la guía de la fase y decisiones nuevas en `docs/decisiones.md`.

---

## 9. Errores que ya sabemos que pasan

Lee `docs/implementacion/errores-comunes.md` antes de la Fase 1. Los más graves:

- Consultar D1 desde una ruta o servicio "solo esta vez", saltándose las guardas de `data/`.
- Olvidar `group_id = ?` en el `WHERE` de un `UPDATE` (se puede editar una fila de otro grupo con su id).
- Olvidar `deleted_at is null` en consultas de lectura.
- "Leer, decidir en JS y escribir" en vez de SQL condicional dentro de un `db.batch` (condiciones de carrera: cupo de grupo, usos de invitación).
- Guardar una escritura de grupo y olvidar avisar al `GroupRoom` → "no llegan los cambios".
- Mandar datos (no solo `{table, id, op}`) por el socket.
- Usar `Date` como texto o `timestamptz` en D1: los instantes son `integer` en milisegundos UTC.
- Calcular la posición de nodos o rotaciones con `Math.random()` en cada render.
- Mostrar fechas en UTC en vez de la zona del usuario.
- Pasar los 10 ms de CPU: hash de contraseña en JS, firmar push en el tick, respuestas enormes.
- Texto blanco sobre mostaza, coral en texto chico, bordes en tarjetas.

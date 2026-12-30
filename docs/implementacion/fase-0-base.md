# Fase 0 · Base del proyecto

**Objetivo:** confirmar que el stack cabe en el plan gratis de Cloudflare y dejar el repo funcionando: SPA con Vite, Worker con Hono, D1 con el esquema base y sus guardas, Better Auth configurado, tick programado mínimo, PWA instalable y CI en verde. Todavía no hay pantallas de producto.

**Prerrequisito:** `00-preparacion.md` completo (al menos cuenta de Cloudflare, bucket `silklink-dev` con su token y `.dev.vars`).

**Spec:** 00 §1–§5, §7, §9; 05 §1–§5, §10–§12.

**Patrones:** §1 (Worker, SPA, entornos), §2 (errores), §3 (migraciones y triggers), §4 (auth), §5.1 y §5.6 (guardas y aislamiento de D1), §6 (pruebas), §13.2–13.3 (tick), §14 (PWA).

---

## Tareas

### 0.0 Prueba de límites (primero, en una rama desechable `fase-0/prueba-limites`)

Antes de construir nada, medir lo que puede no caber en el plan gratis (10 ms de CPU, 3 MB por Worker). Desplegar en un Worker de prueba (`silklink-prueba`, con su D1 y bucket de prueba) y medir con `wrangler tail` y las métricas de CPU del panel. Cada caso, 20 repeticiones; anotar la mediana y el máximo.

- [x] Tamaño comprimido del Worker con Hono + Better Auth + Drizzle + Zod + aws4fetch + la librería de push (`wrangler deploy --dry-run --outdir dist-prueba`). → 466 KiB (T-21).
- [x] Registro e inicio de sesión con PBKDF2 a 100.000 iteraciones (patrones §4.2). → no cabe; decisión pendiente P-02.
- [x] Firmar 300 URLs GET de R2 en una respuesta. → no cabe; propuesta P-03.
- [x] Leer y serializar un mapa de 300 recuerdos, 400 conexiones y 300 fotos desde D1. → 3 ms sin firmar.
- [x] Cifrar y enviar un push con `@block65/webcrypto-web-push` y con PushForge (elegir una). → block65 (T-22). Solo se midió armar el push; el envío real a un navegador queda para la Fase 4.
- [x] Service binding a sí mismo (`SELF`) desde `scheduled()`: ¿cada llamada tiene su propio presupuesto de CPU? → sí (T-23).
- [x] Un batch de D1 con la marca de operación de patrones §5.2. → funciona (T-24).
- [x] ~~Email Service: enviar un correo a una dirección no verificada.~~ → no aplica: la app no envía correos (D-19, reemplaza P-04).

**Resultado:** fila en `docs/decisiones.md` con los números y la librería de push elegida. Si algún caso supera el límite y no hay arreglo simple (menos trabajo por invocación, mover cálculo al navegador), **detenerse y preguntar al dueño**. Pagar no es opción (D-18). Para las contraseñas ya está definido el plan B (T-25); no bajar de 50.000 iteraciones sin aprobación del dueño.

**Limpieza (28-oct-2026):** con los resultados aprobados (T-21, T-25, T-26), se borraron el Worker `silklink-prueba` y su D1 (`wrangler delete` y `wrangler d1 delete`). No tenía bucket propio. La rama `fase-0/prueba-limites` queda como registro.

### 0.1 Crear la app
- [x] En la raíz del repo (sin pisar `specs/`, `docs/`, `AGENTS.md`): `package.json`, `tsconfig.json` con referencias a `src/`, `worker/` y `shared/` (`"strict": true`, `"noUncheckedIndexedAccess": true`; `worker/` con los tipos de runtime que genera `wrangler types` y sin tipos del DOM; `src/` sin tipos de Workers). Hecho con `tsconfig.app.json`, `tsconfig.worker.json` y `tsconfig.node.json` sobre `tsconfig.base.json` (T-27).
- [x] Instalar las dependencias de AGENTS.md §6 que se usan en esta fase: `react react-dom react-router hono @hono/zod-validator better-auth drizzle-orm zod @tanstack/react-query lucide-react sonner date-fns date-fns-tz @fontsource/fredoka @fontsource/nunito @fontsource/dm-serif-display serwist` y dev: `vite @vitejs/plugin-react @tailwindcss/vite tailwindcss @cloudflare/vite-plugin wrangler @cloudflare/workers-types @cloudflare/vitest-plugin drizzle-kit @serwist/vite vitest @testing-library/react @testing-library/jest-dom jsdom msw @playwright/test tsx`. Además `eslint @eslint/js typescript-eslint eslint-plugin-react-hooks globals @types/react @types/react-dom @types/node`; sin `@cloudflare/workers-types` (lo reemplaza `wrangler types`). Versiones en T-27.
- [x] `vite.config.ts` y `wrangler.jsonc` (patrones §1.1–§1.2). `pnpm types:worker` genera `Env` y los tipos de runtime en `worker/worker-configuration.d.ts` (se versiona). `@serwist/vite` se agrega en la tarea 0.6; los entornos staging y production, en la 0.7.
- [x] Scripts en `package.json` (`test` queda como `vitest run` hasta que la tarea 0.4 agregue los proyectos `spa` y `worker`; se sumó `types:worker`):
  ```json
  {
    "dev": "vite",
    "build": "vite build && node scripts/worker-size.mjs",
    "preview": "vite preview",
    "lint": "eslint .",
    "typecheck": "tsc -b",
    "test": "vitest run --project spa && vitest run --project worker",
    "e2e": "playwright test",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "wrangler d1 migrations apply DB --local",
    "db:reset": "node scripts/db-reset.mjs",
    "verify": "pnpm lint && pnpm typecheck && pnpm test",
    "deploy:staging": "pnpm build && wrangler d1 migrations apply DB --remote --env staging && wrangler deploy --env staging",
    "deploy:production": "pnpm build && wrangler d1 migrations apply DB --remote --env production && wrangler deploy --env production"
  }
  ```
  `scripts/db-reset.mjs` borra `.wrangler/state/v3/d1`, aplica migraciones y ejecuta `wrangler d1 execute DB --local --file worker/seed.sql`. `scripts/worker-size.mjs` imprime el tamaño comprimido del Worker y falla si supera 2,5 MB (R-PL-25).
- [x] `.gitignore` incluye `.dev.vars`, `.env*.local`, `.wrangler/`, `dist/`, `worker-configuration.d.ts` solo si se regenera en CI (si no, se versiona).
- [x] `.dev.vars.example` con todos los secretos de spec 05 §11 sin valores.

**Verificado (0.1):** `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build` pasan (Worker de 15 KiB comprimido). `pnpm dev` sirve la SPA y `GET /api/salud` en `http://localhost:5173`, con las rutas de la SPA cayendo en `index.html`.

### 0.2 Sistema visual base
- [x] Copiar `docs/diseno/tokens.css` a `src/styles/globals.css` (bloque `@theme` + estilos base). Además se apaga la paleta por defecto de Tailwind (T-28).
- [x] Fuentes con Fontsource en `src/main.tsx` (se importan solo los archivos `latin-*`, que cubren tildes y ñ):
  ```ts
  import "@fontsource/fredoka/500.css"; import "@fontsource/fredoka/600.css";
  import "@fontsource/nunito/400.css"; import "@fontsource/nunito/600.css"; import "@fontsource/nunito/700.css"; import "@fontsource/nunito/800.css";
  import "@fontsource/dm-serif-display/400-italic.css";
  ```
  En `tokens.css`, las variables `--font-fredoka`, `--font-nunito` y `--font-dm-serif` apuntan a `"Fredoka"`, `"Nunito"` y `"DM Serif Display"`. `index.html` con `<html lang="es" style="color-scheme: light">`.
- [x] Componentes de `src/components/ui/` según `docs/diseno/sistema-visual.md` §7: `Button`, `IconButton`, `TextField`, `TextArea`, `Select`, `SegmentedControl`, `Chip`, `StatusPill`, `Avatar`, `AvatarStack`, `Card`, `Banner`, `Switch`, `EmptyState`, `Seda` (SVG de `docs/diseno/assets/`), `Logo`, `Toast` (sonner configurado), `Dialog` y `Sheet` (Radix). Además `Blob` (manchas decorativas, §2) y `Field` (etiqueta y error compartidos).
- [x] Ruta `/dev/ui` (solo con `import.meta.env.DEV`; en producción no existe) que muestre todos los componentes y estados, imitando el mockup `EstiloB`. Sirve para revisar visualmente. Hasta la tarea 0.3 se resuelve en `src/main.tsx` sin router.
- [x] Copiar los SVG de `docs/diseno/assets/` a `public/` y generar íconos PWA (192, 512, 512 maskable) del logo sobre `#EAF2FC`. Los SVG van a `src/assets/` (Seda se importa en línea) y el logo a `public/favicon.svg`; los PNG en `public/icons/` se generan con `pnpm tsx scripts/generar-iconos.ts` (incluye `apple-touch-icon.png`).

**Verificar:** `/dev/ui` se ve como `EstiloB` en 1440 px; Lighthouse de accesibilidad ≥ 95 en esa página.
**Verificado (0.2):** comparado a ojo con `EstiloB` en 1440 px y revisado a 390 px. En vez de Lighthouse se usa `tests/e2e/dev-ui.spec.ts` con `@axe-core/playwright` (el mismo motor que la auditoría de accesibilidad de Lighthouse): 0 violaciones WCAG 2.1 AA, sin desborde a 360 px, y teclado y foco correctos en pestañas, interruptor y diálogo.

### 0.3 Worker base
- [x] `worker/src/index.ts` con Hono, `onError`, `sessionMiddleware` y la exportación de `GroupRoom` vacío (patrones §1.3, §2, §4.3). `GET /api/salud` → `{ok: true}`. Además `notFound` → `404 {error: "not_found"}`. `sessionMiddleware` deja `actor = null` hasta que la tarea 0.4 conecte Better Auth (`TODO(fase-0 0.4)`).
- [x] `shared/errors.ts`, `worker/src/lib/errors.ts` y `src/lib/errors.ts` (patrones §2).
- [x] `src/lib/api.ts` (un `fetch` tipado en vez de `hc<AppType>`, T-29; patrones §7.1 actualizado) y `QueryClientProvider` en `src/main.tsx` (`src/lib/query.ts`).
- [x] Router de la SPA (patrones §1.5) con `/inicio` simple, `/entrar` vacío, `/offline` y `/dev/ui`. Más el 404 y el error inesperado de `pantallas.md` G.
- [x] ESLint con la regla que aísla `env.DB` (patrones §5.6). Probada a mano: marca `env.DB` y `{ DB }` fuera de `data/` y `auth.ts`. La prueba automática DB-T10 llega con la tarea 0.4.

**Verificar:** `pnpm dev` sirve la SPA y `GET http://localhost:5173/api/salud` responde desde el mismo origen.
**Verificado (0.3):** `tests/e2e/base.spec.ts`: `/` redirige a `/inicio`, que llama a `/api/salud` en el mismo origen; ruta desconocida → 404 del diseño; `/offline`; `/api/no-existe` → `404 {error: "not_found"}`. `pnpm verify` y `pnpm build` en verde (Worker de 16 KiB).

### 0.4 Esquema base (migraciones)
Una migración por bloque, cada una con sus pruebas de acceso en la misma rama:
- [x] `0000_auth_y_perfiles.sql`: tablas de Better Auth (escritas en `worker/src/db/schema.ts` según su esquema, con `user.timezone` como campo adicional), `profiles` y sus triggers. drizzle-kit numera desde `0000` (T-30).
- [x] `0001_grupos.sql`: `groups`, `group_members` (+ índice de owner único), `group_invites` (+ `last_redeem_op`), `profiles.last_group_id`; triggers `forbid_delete`, `set_updated_at`, `*_group_immutable`.
- [x] `0002_tecnicas.sql`: `activity_log`, `api_rate_limits`, `service_tokens`, `cron_runs`.
- [x] Las tablas del catálogo, mapa y planes se crean en sus fases.
- [x] `worker/src/data/guards.ts` (patrones §5.1) y `worker/src/data/profiles.ts` (`createProfile`, `isDeactivated`; `publicProfiles` llega con la Fase 1, que es quien la usa).
- [x] `worker/src/auth.ts` y `worker/src/lib/password.ts` (patrones §4.1–§4.2), con el hash elegido en 0.0. `sendEmail` con el buzón de desarrollo (patrones §4.4) y `GET /api/dev/correos` solo en `development`.
- [x] `vitest.config.ts` (raíz, proyectos `spa`, `worker` y `node`), `worker/test/setup.ts` y `worker/test/helpers.ts` (patrones §6). Pruebas: DB-T02, DB-T03, DB-T04 (recorre todas las tablas de usuario existentes y comprueba `delete_forbidden`), DB-T08, DB-T10 (corre ESLint sobre un archivo de ejemplo que usa `env.DB` fuera de `data/` y espera error). Además el flujo de registro, verificación y entrada (`worker/test/auth/registro.test.ts`).
- [x] `worker/seed.sql`: usuarios `ana@silklink.test` y `beto@silklink.test` (contraseña `silklink123`, ya verificados). Como el hash depende de PBKDF2, generar las filas con `pnpm tsx scripts/hash-seed.ts` y pegar el resultado; documentarlo en el seed. (El script escribe `worker/seed.sql` directamente.)

**Verificar:** `pnpm db:reset && pnpm test` en verde.
**Verificado (0.4):** `pnpm db:reset` aplica las 3 migraciones (12 tablas, 11 triggers) y el seed; `pnpm verify` con 20 pruebas en verde. DB-T03 se probó también al revés: quitando el bloqueo de `auth.ts`, la prueba falla. En `pnpm dev`, Ana entra con `silklink123` y `get-session` devuelve su nombre y zona horaria. El Worker con Better Auth pesa 383 KiB comprimido.

### 0.5 Tick mínimo
- [x] `scheduled()` que escribe `cron_runs` (inicio y fin) (patrones §13.2, sin recordatorios todavía). En `worker/src/services/tick.ts` con `worker/src/data/cron.ts`.
- [x] `/internal/*` con `internalAuth` (patrones §13.3) y una ruta `POST /internal/ping` que responde `204`. Sin `TICK_SECRET` configurado rechaza todo.
- [x] AC-PL-02 como prueba en `worker/test/rutas/internal.test.ts`: sin secreto → `401` y ninguna fila nueva. Más una prueba del tick con `createScheduledController`.
- [x] Probar el cron en local (patrones §13.2). Con `pnpm dev`: `curl "http://localhost:5173/cdn-cgi/handler/scheduled?cron=*/5+*+*+*+*"` (no `/__scheduled`, que es de `wrangler dev` y aquí devuelve la SPA). Verificado: cada llamada agrega una fila en `cron_runs`.

### 0.6 PWA mínima
- [x] Serwist con `@serwist/vite` (patrones §14), `public/manifest.webmanifest`, página `/offline` ("Sin conexión" con Seda `durmiendo`). El service worker (`src/sw.ts`, con su `tsconfig.sw.json`) precachea solo el shell (21 archivos, 560 KiB) y no cachea nada en tiempo de ejecución.
- [x] Banner de actualización (R-PL-09) con sonner: toast persistente "Hay una versión nueva" + "Actualizar" (`src/lib/pwa.ts`).

**Verificar:** AC-PL-01 en Chrome Android (o emulación) y Safari iOS contra staging: se instala y abre en `/inicio` (que por ahora puede ser una página simple).
**Verificado (0.6), en local contra el build de producción** (`tests/e2e/pwa.spec.ts`, proyecto Playwright `pwa` con `vite preview`): manifest e íconos válidos, el service worker toma el control, sin conexión cualquier ruta muestra "Sin conexión" y "Reintentar" vuelve a la misma URL, y `/api` nunca sale del caché. **Verificado en staging (AC-PL-01, 28-oct-2026):** el dueño instaló la app en sus dos teléfonos desde `https://silklink-staging.ejemplo.workers.dev`. **Pasa a la Fase 1:** probar el aviso de versión nueva en un teléfono con el primer despliegue que cambie código (uno que solo toca documentos no cambia el service worker).

### 0.7 CI y despliegue
- [x] `.github/workflows/ci.yml`: en cada PR, `pnpm install --frozen-lockfile`, `pnpm verify`, `pnpm build` (con el control de tamaño), `pnpm exec playwright install --with-deps` y `pnpm e2e` (Chromium y WebKit móvil, contra `pnpm dev`). Además el proyecto `pwa` contra `vite preview`. Crea un `.dev.vars` de usar y tirar (en CI no existe).
- [x] `.github/workflows/deploy.yml`: al fusionar en `main`, `pnpm deploy:staging` con `CLOUDFLARE_API_TOKEN`. Producción: `workflow_dispatch` o tag `v*` → `pnpm deploy:production`. Solo staging por ahora: producción espera la decisión del dominio (P-05).
- [x] `.github/workflows/respaldo.yml` (semanal, R-PL-27): `wrangler d1 export DB --remote --env production --output backup.sql` y subirlo a `backups/d1/{fecha}.sql` en R2 con `wrangler r2 object put`. Se puede dejar desactivado hasta tener datos reales, pero creado. Creado solo con disparo manual (staging); la programación semanal se activa cuando exista producción. La exportación se probó a mano contra staging.
- [x] ~~Custom Domain de staging y producción asociados al Worker.~~ → no aplica por ahora (D-18, D-19): sin dominio propio, staging vive en `https://silklink-staging.ejemplo.workers.dev`.

**Verificado (0.7):** staging desplegado con `pnpm deploy:staging` (build con `CLOUDFLARE_ENV=staging`, 3 migraciones remotas, deploy). Responden la API, la SPA (incluidas rutas profundas), el manifest, `sw.js` y los íconos; `/internal/ping` sin secreto da 401 y `/api/dev/correos` no existe (404). Las 4 pruebas de la PWA pasan contra staging (`PWA_BASE_URL=… pnpm e2e --project pwa`). E2E completo estable: 18 de 18 en tres corridas en frío.
**Verificar:** AC-PL-04 (registros en `cron_runs` cada 5 min durante una hora como mínimo antes de seguir), consultando con `wrangler d1 execute DB --remote --env staging --command "select * from cron_runs order by id desc limit 15"`.
**Verificado (AC-PL-04):** en staging, 22 ticks entre las 02:50 y las 04:35 UTC del 28-oct-2026 (105 min), todos con `ok = 1` y siempre separados por 5 minutos.
**CI (R-PL-25):** el PR #1 (`fase-0/base` → `main`) pasó el workflow CI en GitHub Actions: lint, tipos, 27 pruebas, build y E2E en Chromium, WebKit móvil y PWA.

---

## Listo cuando
- [x] Todas las casillas marcadas, `pnpm verify` y CI en verde.
- [x] Resultados de la prueba de límites anotados y aprobados.
- [x] La app vacía está desplegada en staging, instalable, el Worker pesa menos de 2,5 MB comprimido y el tick escribe en `cron_runs`.

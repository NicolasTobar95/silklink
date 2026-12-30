# Patrones de código

> Código de referencia para las piezas donde es fácil equivocarse. Úsalo como base, no lo copies a ciegas: cada fragmento indica qué regla del spec cumple. El SQL y las APIs de librerías están escritos con cuidado pero **deben validarse con las pruebas de acceso** (§6) y contra la documentación vigente antes de darlos por buenos. Lo marcado **Verificar** se confirma en la prueba de límites de la Fase 0 (tarea 0.0) y se anota en `docs/decisiones.md`.

Índice: 1 Worker, SPA y entornos · 2 Errores · 3 Migraciones, esquema y triggers · 4 Auth · 5 Capa de datos y servicios · 6 Pruebas de acceso · 7 Datos en el cliente y tiempo real · 8 Fechas · 9 Notas · 10 Fotos y R2 · 11 APIs de catálogo · 12 Mapa · 13 Push y tick · 14 PWA

---

## 1. Worker, SPA y entornos

### 1.1 `wrangler.jsonc`

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "silklink",
  "main": "worker/src/index.ts",
  "compatibility_date": "2026-10-01",
  "compatibility_flags": ["nodejs_compat"],          // Better Auth usa AsyncLocalStorage
  "assets": {
    "not_found_handling": "single-page-application", // cualquier ruta desconocida → index.html
    "run_worker_first": ["/api/*", "/ws/*", "/internal/*"]
  },
  "d1_databases": [
    { "binding": "DB", "database_name": "silklink-dev", "database_id": "local", "migrations_dir": "worker/migrations" }
  ],
  "r2_buckets": [{ "binding": "BUCKET", "bucket_name": "silklink-dev" }],
  "durable_objects": { "bindings": [{ "name": "GROUP_ROOM", "class_name": "GroupRoom" }] },
  "migrations": [{ "tag": "v1", "new_sqlite_classes": ["GroupRoom"] }],   // DO con SQLite: disponible en el plan gratis
  "services": [{ "binding": "SELF", "service": "silklink" }],
  "send_email": [{ "name": "EMAIL" }],
  "triggers": { "crons": ["*/5 * * * *"] },
  "vars": { "ENVIRONMENT": "development", "APP_URL": "http://localhost:5173", "EMAIL_FROM": "SilkLink <hola@TU-DOMINIO>", "ADMIN_EMAILS": "" },
  "env": {
    "staging": {
      "vars": { "ENVIRONMENT": "staging", "APP_URL": "https://staging.TU-DOMINIO" /* … */ },
      "d1_databases": [{ "binding": "DB", "database_name": "silklink-staging", "database_id": "…", "migrations_dir": "worker/migrations" }],
      "r2_buckets": [{ "binding": "BUCKET", "bucket_name": "silklink-staging" }],
      "services": [{ "binding": "SELF", "service": "silklink-staging" }],
      "routes": [{ "pattern": "staging.TU-DOMINIO", "custom_domain": true }]
      // durable_objects, send_email y triggers se repiten: los bindings no se heredan entre entornos
    },
    "production": { /* ídem con silklink-prod y TU-DOMINIO */ }
  }
}
```

**Verificar:** que el service binding a sí mismo (`SELF`) se acepta; si no, usar `ctx.exports` (loopback) o un segundo Worker mínimo `silklink-push`. Que `send_email` corresponde al Email Service que envía a cualquier destinatario (el binding antiguo de Email Routing solo envía a direcciones verificadas).

### 1.2 Vite

```ts
// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { serwist } from "@serwist/vite";

export default defineConfig({
  plugins: [
    react(),
    tailwind(),
    cloudflare(),   // corre el Worker (API, DO, D1, R2) dentro de workerd en `vite dev`
    serwist({ swSrc: "src/sw.ts", swDest: "sw.js", globDirectory: "dist/client", injectionPoint: "self.__SW_MANIFEST" }),
  ],
  resolve: { alias: { "@": "/src", "@shared": "/shared" } },
});
```

`pnpm dev` = `vite`. Un solo servidor en `http://localhost:5173` sirve la SPA y la API con el mismo origen: no hay CORS ni cookies entre dominios.

### 1.3 Entrada del Worker

```ts
// worker/src/index.ts
import { Hono } from "hono";
import { getAuth } from "./auth";
import { sessionMiddleware } from "./middleware/session";
import { onError } from "./middleware/errors";
import { gruposRoutes } from "./routes/grupos";
import { mapaRoutes } from "./routes/mapa";
// …
import { runTick } from "./services/tick";
export { GroupRoom } from "./realtime/GroupRoom";

export type AppEnv = { Bindings: Env; Variables: { actor: Actor | null } };

const app = new Hono<AppEnv>()
  .on(["GET", "POST"], "/api/auth/*", (c) => getAuth(c.env).handler(c.req.raw))
  .use("/api/*", sessionMiddleware)
  .route("/api", gruposRoutes)
  .route("/api", mapaRoutes)
  // …
  .route("/ws", wsRoutes)
  .route("/internal", internalRoutes);
app.onError(onError);

export type AppType = typeof app;   // la SPA lo usa con hc<AppType>()

export default {
  fetch: app.fetch,
  scheduled: (_c, env, ctx) => ctx.waitUntil(runTick(env, ctx)),
} satisfies ExportedHandler<Env>;
```

`Env` sale de `wrangler types` (`worker/worker-configuration.d.ts`, se regenera al cambiar bindings).

### 1.4 Rutas finas

```ts
// worker/src/routes/mapa.ts
import { zValidator } from "@hono/zod-validator";
import { memoryCreateSchema } from "@shared/schemas/mapa";

export const mapaRoutes = new Hono<AppEnv>()
  .post("/g/:groupId/recuerdos", requireActor, zValidator("json", memoryCreateSchema), async (c) => {
    const id = await createMemory(c, c.req.param("groupId"), c.req.valid("json")); // servicio
    return c.json({ id }, 201);
  });
```

La ruta valida y delega. Nunca toca `c.env.DB`.

### 1.5 Rutas de la SPA

React Router en modo datos, con carga diferida para que el primer bundle sea chico:

```tsx
// src/routes/index.tsx
export const router = createBrowserRouter([
  { path: "/entrar", lazy: () => import("./(auth)/entrar") },
  {
    path: "/",
    loader: requireSessionLoader,           // GET /api/me; redirige a /entrar?next=… o /cuenta-desactivada
    lazy: () => import("./(app)/layout"),
    children: [
      { path: "inicio", lazy: () => import("./(app)/inicio") },
      { path: "g/:groupId/mapa", lazy: () => import("./(app)/g/mapa") },
      // …
    ],
  },
  { path: "/dev/ui", lazy: () => (import.meta.env.DEV ? import("./dev/ui") : import("./not-found")) },
]);
```

`next` solo acepta rutas internas: debe empezar con `/` y no con `//`.

---

## 2. Errores

```ts
// shared/errors.ts — códigos conocidos (los únicos que la API devuelve)
export const ERROR_CODES = [
  "unauthorized", "account_deactivated", "not_member", "not_owner", "not_found", "group_full",
  "invite_invalid:not_found", "invite_invalid:expired", "invite_invalid:revoked", "invite_invalid:used_up",
  "invite_invalid:full", "invite_invalid:archived", "invalid_rating", "already_converted", "rate_limited",
  "wrong_password", "group_mismatch", "delete_forbidden", "too_many_photos", "upload_missing", "invalid_input",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
```

```ts
// worker/src/lib/errors.ts
const STATUS: Partial<Record<ErrorCode, number>> = { unauthorized: 401, account_deactivated: 403, not_member: 403, not_owner: 403, not_found: 404, rate_limited: 429 };
export class AppError extends Error {
  constructor(public code: ErrorCode) { super(code); }
  get status() { return STATUS[this.code] ?? 400; }
}

// worker/src/middleware/errors.ts
export const onError: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof AppError) return c.json({ error: err.code }, err.status);
  // Errores de triggers SQLite: el mensaje de D1 incluye el texto de RAISE(ABORT, '…'). Verificar el formato exacto.
  const sqlCode = ["group_mismatch", "delete_forbidden"].find((k) => String(err.message).includes(k));
  if (sqlCode) return c.json({ error: sqlCode }, 400);
  console.error(err);                       // queda en los logs del Worker (wrangler tail / panel)
  return c.json({ error: "internal" }, 500);
};
```

```ts
// src/lib/errors.ts (SPA)
const MESSAGES: Record<string, string> = {
  account_deactivated: "Tu cuenta no está activa.",
  not_member: "Ya no eres parte de este grupo.",
  not_owner: "Solo quien administra el grupo puede hacer esto.",
  group_full: "El grupo está completo.",
  "invite_invalid:not_found": "No encontramos esa invitación.",
  "invite_invalid:expired": "Esta invitación ya venció. Pide una nueva.",
  "invite_invalid:revoked": "Esta invitación ya no funciona.",
  "invite_invalid:used_up": "Esta invitación ya se usó.",
  "invite_invalid:full": "El grupo está completo.",
  "invite_invalid:archived": "Ese grupo ya no existe.",
  invalid_rating: "La nota debe ir de 0,5 a 5 estrellas.",
  already_converted: "Este plan ya se convirtió en recuerdo.",
  rate_limited: "Vas muy rápido. Espera un momento y vuelve a buscar.",
  wrong_password: "Esa no es tu contraseña.",
  too_many_photos: "Un recuerdo puede tener hasta 10 fotos.",
};
export const GENERIC = "Algo se enredó. Prueba de nuevo.";
export const toUserMessage = (code: unknown) => (typeof code === "string" && MESSAGES[code]) || GENERIC;
```

Los textos visibles deben coincidir con `docs/diseno/pantallas.md`; si la pantalla define otro texto, gana la pantalla.

---

## 3. Migraciones, esquema y triggers

### 3.1 Nombres y orden

`worker/migrations/0001_auth_y_perfiles.sql`, `0002_grupos.sql`, … (orden de T-09 en `docs/decisiones.md`). Flujo:

1. Cambiar `worker/src/db/schema.ts`.
2. `pnpm db:generate` (drizzle-kit) genera el SQL de tablas e índices. Renombrar el archivo al formato `NNNN_descripcion.sql` si hace falta.
3. Agregar a mano en el mismo archivo los **triggers** (Drizzle no los genera). Para migraciones solo de triggers: `drizzle-kit generate --custom`.
4. `pnpm db:reset && pnpm test`.

Nunca edites una migración ya aplicada en staging o producción: crea otra. **Verificar:** que `wrangler d1 migrations apply` ignora la carpeta `meta/` de drizzle-kit (si no, configurar `out` de drizzle-kit a otra carpeta y copiar solo los `.sql`).

### 3.2 Plantilla de tabla de grupo (ej. `memories`)

```ts
// worker/src/db/schema.ts
import { sqliteTable, text, integer, real, index, check } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

const ts = (name: string) => integer(name, { mode: "number" });   // ms UTC; nunca mode: "timestamp"

export const memories = sqliteTable("memories", {
  id: text("id").primaryKey(),
  groupId: text("group_id").notNull().references(() => groups.id),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  happenedOn: text("happened_on").notNull(),
  happenedPrecision: text("happened_precision", { enum: datePrecision }).notNull().default("day"),
  posX: real("pos_x").notNull(),
  posY: real("pos_y").notNull(),
  createdBy: text("created_by").references(() => profiles.id),
  updatedBy: text("updated_by").references(() => profiles.id),
  createdAt: ts("created_at").notNull(),
  updatedAt: ts("updated_at").notNull(),
  deletedAt: ts("deleted_at"),
  deletedBy: text("deleted_by").references(() => profiles.id),
}, (t) => [
  index("memories_by_group").on(t.groupId).where(sql`${t.deletedAt} is null`),
  check("memories_title_len", sql`length(${t.title}) between 1 and 80`),
  check("memories_body_len", sql`length(${t.body}) <= 5000`),
  check("memories_precision", sql`${t.happenedPrecision} in ('day','month','year')`),
]);
```

`text(..., { enum })` solo tipa; el `check` es lo que impide valores inválidos en la base.

### 3.3 Triggers (en la migración, a mano)

```sql
-- forbid_delete: uno por tabla de usuario (spec 00 §7)
CREATE TRIGGER memories_forbid_delete BEFORE DELETE ON memories
BEGIN SELECT RAISE(ABORT, 'delete_forbidden'); END;

-- set_updated_at: solo si el servicio no lo cambió (recursive_triggers está apagado por defecto)
CREATE TRIGGER memories_set_updated_at AFTER UPDATE ON memories
WHEN NEW.updated_at = OLD.updated_at
BEGIN UPDATE memories SET updated_at = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE id = NEW.id; END;

-- group_id no se puede cambiar
CREATE TRIGGER memories_group_immutable BEFORE UPDATE OF group_id ON memories
WHEN NEW.group_id IS NOT OLD.group_id
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;

-- check_group_consistency: ambos extremos del mismo grupo que la conexión (DB-T07)
CREATE TRIGGER memory_edges_group_check BEFORE INSERT ON memory_edges
WHEN (SELECT group_id FROM memories WHERE id = NEW.memory_a) IS NOT NEW.group_id
  OR (SELECT group_id FROM memories WHERE id = NEW.memory_b) IS NOT NEW.group_id
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;

-- hijos de memories (links, photos): el padre es del mismo grupo
CREATE TRIGGER memory_photos_group_check BEFORE INSERT ON memory_photos
WHEN (SELECT group_id FROM memories WHERE id = NEW.memory_id) IS NOT NEW.group_id
BEGIN SELECT RAISE(ABORT, 'group_mismatch'); END;
```

**Verificar:** que la versión de SQLite de D1 tiene `unixepoch('subsec')` (3.42+). Si no: `CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)`.

Las tablas técnicas que se purgan (`cron_runs`, `api_rate_limits`) **no** llevan `forbid_delete`. Las de Better Auth tampoco.

---

## 4. Auth (Better Auth sobre D1)

### 4.1 Configuración

```ts
// worker/src/auth.ts — junto con data/, el único módulo que accede a D1 (vía el adaptador)
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./db/schema";
import { hashPassword, verifyPassword } from "./lib/password";
import { sendEmail, plantillas } from "./lib/email";
import { createProfile, isDeactivated } from "./data/profiles";

export function getAuth(env: Env) {
  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.APP_URL,
    basePath: "/api/auth",
    database: drizzleAdapter(drizzle(env.DB, { schema }), { provider: "sqlite" }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,           // sin correos: la lista ALLOWED_EMAILS reemplaza la verificación (R-CG-03, D-19)
      minPasswordLength: 8,                       // + letra y número con Zod en el formulario (R-CG-01)
      password: { hash: hashPassword, verify: verifyPassword },
      resetPasswordTokenExpiresIn: 60 * 60,       // el token lo crea scripts/enlace-restablecer.ts (R-CG-05)
    },
    user: { additionalFields: { timezone: { type: "string", required: false, input: true } } },
    databaseHooks: {
      user: {
        create: {
          // Lista cerrada (R-CG-03): sin correo permitido no se crea nada
          before: async (user) => {
            if (!emailPermitido(env.ALLOWED_EMAILS, user.email)) throw new APIError("FORBIDDEN", { message: "registration_closed" });
          },
          after: async (user) => createProfile(env, user), // antes handle_new_user
        },
      },
      session: { create: { before: async (s) => ((await isDeactivated(env, s.userId)) ? false : { data: s }) } }, // R-CG-27
    },
    advanced: { cookiePrefix: "silklink", useSecureCookies: env.ENVIRONMENT !== "development" },
  });
}
```

`createProfile` usa `user.name` como `display_name` (recortado a 40) y valida `timezone` con `Intl.supportedValuesOf("timeZone")`; si no es válida, `UTC` (R-CG-02). **Verificar** en la documentación vigente de Better Auth: la forma de los hooks (`before` que devuelve `false` cancela) y la generación del esquema para Drizzle (`@better-auth/cli generate`).

En la SPA:

```ts
// src/lib/auth-client.ts
import { createAuthClient } from "better-auth/react";
export const authClient = createAuthClient({ basePath: "/api/auth" });

// registro (R-CG-01, R-CG-02, R-CG-18)
await authClient.signUp.email({
  name, email, password,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  callbackURL: next ?? "/inicio",            // ej. /invitar/ABCD2345: sobrevive la verificación
});
```

### 4.2 Contraseñas con PBKDF2 (D-14)

```ts
// worker/src/lib/password.ts
const ITERATIONS = 100_000;   // máximo que acepta Web Crypto en Workers. Medir CPU en la tarea 0.0.
const enc = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2-sha256$${ITERATIONS}$${b64(salt)}$${b64(await derive(password, salt, ITERATIONS))}`;
}

export async function verifyPassword({ hash, password }: { hash: string; password: string }) {
  const [alg, iter, salt, want] = hash.split("$");
  if (alg !== "pbkdf2-sha256" || !iter || !salt || !want) return false;
  const got = new Uint8Array(await derive(password, unb64(salt), Number(iter)));
  const exp = unb64(want);
  return constantTimeEqual(got, exp); // propia (XOR de 32 bytes): también corre en Node para scripts/hash-seed.ts
}
```

Las iteraciones quedan en el hash: se pueden cambiar más adelante sin invalidar contraseñas existentes. **Medido (T-21):** 100.000 iteraciones cuestan 28–55 ms de CPU, por encima de los 10 ms del plan gratis, aunque Cloudflare no cortó ninguna petición en la prueba. Como la app es para dos personas, se mantienen las 100.000 con sesiones de 30 días que se renuevan solas (`session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 }`), así que casi nunca se vuelve a entrar. Plan B si aparecen errores de CPU al entrar o registrarse: 50.000 (~10 ms) y avisar al dueño (T-25). Pagar no es opción (D-18).

### 4.3 Middleware de sesión y `Actor`

```ts
// worker/src/middleware/session.ts
export const sessionMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const session = await getAuth(c.env).api.getSession({ headers: c.req.raw.headers });
  c.set("actor", session ? { userId: session.user.id, email: session.user.email } : null);
  await next();
};
export const requireActor: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get("actor")) throw new AppError("unauthorized");
  await next();
};
```

`requireActor` solo dice "hay sesión". Si la cuenta está activa o si es integrante lo deciden las guardas de `data/` (§5.1), siempre.

### 4.4 Correo

> **Sin uso por ahora (D-19).** La app no envía correos; este código queda para cuando haya dominio propio (`docs/mejoras.md`).

```ts
// worker/src/lib/email.ts
export async function sendEmail(env: Env, m: { to: string; subject: string; html: string; text: string }) {
  if (env.ENVIRONMENT === "development") {
    // Buzón local para pruebas y E2E: GET /api/dev/correos (solo en desarrollo)
    await env.BUCKET.put(`dev-mail/${Date.now()}-${crypto.randomUUID()}.json`, JSON.stringify(m));
    return;
  }
  await env.EMAIL.send({ from: env.EMAIL_FROM, to: m.to, subject: m.subject, html: m.html, text: m.text });
  // Verificar la firma exacta de Email Service. Respaldo (D-15): fetch a https://api.resend.com/emails con RESEND_API_KEY.
}
```

Plantillas en `worker/src/lib/plantillas/` a partir de `docs/implementacion/plantillas-correo.md`.

---

## 5. Capa de datos y servicios

### 5.1 Guardas (spec 00 §4)

```ts
// worker/src/data/guards.ts
export type Actor = { userId: string; email: string };

export async function requireActiveUser(db: D1Database, actor: Actor) {
  const row = await db.prepare("SELECT 1 FROM profiles WHERE id = ? AND deactivated_at IS NULL").bind(actor.userId).first();
  if (!row) throw new AppError("account_deactivated");
}

const MEMBER_SQL = `
  SELECT m.role FROM group_members m
  JOIN groups g   ON g.id = m.group_id AND g.archived_at IS NULL
  JOIN profiles p ON p.id = m.user_id  AND p.deactivated_at IS NULL
  WHERE m.group_id = ?1 AND m.user_id = ?2 AND m.left_at IS NULL`;

export async function requireMember(db: D1Database, actor: Actor, groupId: string) {
  const row = await db.prepare(MEMBER_SQL).bind(groupId, actor.userId).first<{ role: "owner" | "member" }>();
  if (!row) throw new AppError("not_member");
  return row.role;
}

export async function requireOwner(db: D1Database, actor: Actor, groupId: string) {
  if ((await requireMember(db, actor, groupId)) !== "owner") throw new AppError("not_owner");
}
```

Una sola consulta cubre `is_active_user` + `is_group_member` (la cuenta desactivada no pasa el `JOIN profiles`).

### 5.2 Patrón "marca de operación" (validación cruzada atómica)

D1 no tiene transacciones interactivas, pero `db.batch()` corre todas sus sentencias en una transacción y D1 tiene un solo escritor: nada se intercala dentro del batch. Para que las sentencias siguientes dependan de que la primera "pasó la validación", la primera deja una **marca** (`:op`, UUID nuevo por llamada) y las demás la buscan. (No uses `changes()`: solo mira la sentencia inmediatamente anterior.)

`acceptInvite` (R-CG-16..20, AC-CG-05):

```ts
// worker/src/data/invites.ts
export async function redeemInvite(db: D1Database, actor: Actor, rawCode: string, now: number) {
  await requireActiveUser(db, actor);
  const code = rawCode.trim().toUpperCase().replace(/-/g, "");
  const op = crypto.randomUUID();
  const u = actor.userId;

  const valid = `
    code = ?1 AND revoked_at IS NULL AND expires_at > ?2 AND uses < max_uses
    AND EXISTS (SELECT 1 FROM groups g WHERE g.id = group_invites.group_id AND g.archived_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM group_members m
                    WHERE m.group_id = group_invites.group_id AND m.user_id = ?3 AND m.left_at IS NULL)
    AND (SELECT count(*) FROM group_members m JOIN profiles p ON p.id = m.user_id AND p.deactivated_at IS NULL
         WHERE m.group_id = group_invites.group_id AND m.left_at IS NULL)
      < (SELECT CASE g.kind WHEN 'pareja' THEN 2 ELSE 20 END FROM groups g WHERE g.id = group_invites.group_id)`;
  const redeemed = `SELECT group_id FROM group_invites WHERE code = ?1 AND last_redeem_op = ?4`;

  const [, , , groupRow] = await db.batch([
    db.prepare(`UPDATE group_invites SET uses = uses + 1, last_redeem_op = ?4 WHERE ${valid}`).bind(code, now, u, op),
    db.prepare(`INSERT INTO group_members (group_id, user_id, role, joined_at)
                SELECT group_id, ?3, 'member', ?2 FROM group_invites WHERE code = ?1 AND last_redeem_op = ?4
                ON CONFLICT (group_id, user_id) DO UPDATE SET left_at = NULL, role = 'member', joined_at = excluded.joined_at`)
      .bind(code, now, u, op),
    db.prepare(`UPDATE profiles SET last_group_id = (${redeemed}), updated_at = ?2 WHERE id = ?3 AND EXISTS (${redeemed})`)
      .bind(code, now, u, op),
    db.prepare(redeemed).bind(code, now, u, op),
    // + recordatorios de planes futuros (R-PN-11) y activity_log, ambos con "… WHERE EXISTS (${redeemed})"
  ]);

  const groupId = groupRow.results[0]?.group_id as string | undefined;
  if (groupId) return groupId;
  // No se canjeó: averiguar por qué (lectura, ya sin riesgo de carrera porque no se escribe nada)
  return explainInviteFailure(db, code, u, now); // devuelve groupId si ya era integrante (R-CG-19) o lanza invite_invalid:* / group_full
}
```

Con dos personas aceptando la última plaza a la vez, D1 ejecuta un batch y después el otro: el segundo ya no cumple `count(*) < cupo` y no escribe nada (prueba obligatoria del spec 01).

### 5.3 `rateItem` (R-CA-20)

```ts
export async function rateItem(db: D1Database, actor: Actor, catalogItemId: string, rating: number, now: number) {
  if (!isValidRating(rating)) throw new AppError("invalid_rating");
  await requireActiveUser(db, actor);
  const [, , groups] = await db.batch([
    db.prepare(`INSERT INTO user_ratings (user_id, catalog_item_id, rating, rated_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)
                ON CONFLICT (user_id, catalog_item_id) DO UPDATE SET rating = excluded.rating, deleted_at = NULL, updated_at = excluded.updated_at`)
      .bind(actor.userId, catalogItemId, rating, now),
    // Asegura "Evaluados" sin tocar el estado. NUNCA tocar group_items aquí.
    db.prepare(`INSERT INTO user_items (user_id, catalog_item_id, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)
                ON CONFLICT (user_id, catalog_item_id) DO UPDATE SET deleted_at = NULL`)
      .bind(actor.userId, catalogItemId, now),
    // Grupos a avisar (rating_changed): activos del usuario cuya lista activa contiene el item
    db.prepare(`SELECT DISTINCT gi.group_id FROM group_items gi
                JOIN group_members m ON m.group_id = gi.group_id AND m.user_id = ?1 AND m.left_at IS NULL
                JOIN groups g ON g.id = gi.group_id AND g.archived_at IS NULL
                WHERE gi.catalog_item_id = ?2 AND gi.deleted_at IS NULL`).bind(actor.userId, catalogItemId),
  ]);
  return groups.results.map((r) => r.group_id as string);
}
```

El servicio recibe la lista y llama `room.notify({kind: "rating_changed", catalogItemId})` en cada grupo. Nunca envía la nota (T-07).

### 5.4 `groupItemsWithRatings` (R-CA-18, R-CA-23, R-CA-24, DB-T06)

```sql
-- ?1 group_id · ?2 media_type o NULL · ?3 group_item_id o NULL
WITH active_members AS (
  SELECT m.user_id FROM group_members m
  JOIN profiles p ON p.id = m.user_id AND p.deactivated_at IS NULL
  WHERE m.group_id = ?1 AND m.left_at IS NULL
)
SELECT gi.id, gi.status, gi.updated_at, gi.custom_image_url,
       ci.id AS item_id, ci.source, ci.media_type, ci.title, ci.year, ci.genres, ci.global_rating_5, ci.image_url,
       (SELECT json_group_array(json_object('userId', ur.user_id, 'rating', ur.rating))
          FROM user_ratings ur
         WHERE ur.catalog_item_id = gi.catalog_item_id AND ur.deleted_at IS NULL
           AND ur.user_id IN (SELECT user_id FROM active_members)) AS ratings,
       (SELECT round(avg(ur.rating), 1)
          FROM user_ratings ur
         WHERE ur.catalog_item_id = gi.catalog_item_id AND ur.deleted_at IS NULL
           AND ur.user_id IN (SELECT user_id FROM active_members)) AS group_avg
FROM group_items gi
JOIN catalog_items ci ON ci.id = gi.catalog_item_id
WHERE gi.group_id = ?1
  AND gi.deleted_at IS NULL                       -- solo items de la lista activa: nunca filtra notas privadas
  AND (?2 IS NULL OR ci.media_type = ?2)
  AND (?3 IS NULL OR gi.id = ?3)
ORDER BY gi.updated_at DESC;
```

Siempre después de `requireMember(db, actor, groupId)`. `ratings` y `genres` llegan como texto JSON: parsearlos con Zod. Integrantes sin nota no aparecen en `ratings`: la SPA cruza con la lista de integrantes activos para mostrar "sin evaluar".

### 5.5 Límite de búsquedas (T-04, 30/min)

```ts
export async function hitRateLimit(db: D1Database, actor: Actor, limit: number, now: number) {
  const bucket = now - (now % 60_000);
  const row = await db.prepare(`INSERT INTO api_rate_limits (user_id, bucket, hits) VALUES (?1, ?2, 1)
                                ON CONFLICT (user_id, bucket) DO UPDATE SET hits = hits + 1 RETURNING hits`)
    .bind(actor.userId, bucket).first<{ hits: number }>();
  if ((row?.hits ?? 0) > limit) throw new AppError("rate_limited");
}
```

### 5.6 Regla de ESLint que aísla D1 (DB-T10)

```js
// eslint.config.js (fragmento)
{
  files: ["worker/src/**/*.ts"],
  ignores: ["worker/src/data/**", "worker/src/auth.ts"],
  rules: {
    "no-restricted-syntax": ["error",
      { selector: "MemberExpression[property.name='DB']", message: "Solo worker/src/data/ accede a D1 (AGENTS.md §4)." }],
    "no-restricted-imports": ["error", { patterns: [{ group: ["drizzle-orm/d1"], message: "Solo worker/src/data/ crea clientes de D1." }] }],
  },
}
```

Los servicios reciben el contexto de Hono (o `env`) y se lo pasan a `data/`, que es quien lee `env.DB`.

---

## 6. Pruebas de acceso

### 6.1 Configuración

Implementado en la tarea 0.4 (T-30). Un solo `vitest.config.ts` en la raíz con tres proyectos: `spa` (jsdom), `worker` (runtime de Workers con D1 real) y `node` (herramientas, p. ej. DB-T10 corre ESLint). La API de `@cloudflare/vitest-plugin` es un plugin de Vite:

```ts
// vitest.config.ts (proyecto "worker")
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";

{
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations("<ruta absoluta>/worker/migrations"),
          BETTER_AUTH_SECRET: "secreto-solo-para-pruebas…", // las pruebas no dependen de .dev.vars
          ENVIRONMENT: "development",
        },
      },
    })),
  ],
  test: { name: "worker", include: ["worker/test/**/*.test.ts"], setupFiles: ["./worker/test/setup.ts"] },
}
```

```ts
// worker/test/setup.ts
import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers"; // "env" de cloudflare:test quedó obsoleto
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
```

Para llamar al Worker desde una prueba: `exports.default.fetch(request)` de `cloudflare:workers` (reemplaza a `SELF`). El tipo de `TEST_MIGRATIONS` se declara en `worker/test/env.d.ts`. Cada archivo de prueba tiene almacenamiento aislado: lo que escribe no lo ve el siguiente.

### 6.2 Ayudas

Viven en `worker/test/helpers.ts` (tarea 0.4); copiarlas de ahí, no de aquí:

- `call(path, { method, body, cookie })`: llama a la API real con `exports.default.fetch`, origen `http://localhost:5173` y `redirect: "manual"`.
- `signUp(email, name?, timezone?)` y `signIn(email, password?)`: rutas de Better Auth.
- `crearUsuario(email)`: registra, marca el correo como verificado directo en la base (atajo solo de pruebas; el flujo real tiene su propia prueba en `worker/test/auth/registro.test.ts`) y devuelve `{ actor, cookie }`.
- `crearGrupo(owner, kind)` y `agregarIntegrante(groupId, actor)`: insertan directo en la base hasta que existan los servicios de la Fase 1.
- `cookieFrom(res)`: arma la cabecera `cookie` con lo que devolvió `set-cookie`.

Las pruebas **sí** pueden usar `env.DB` directamente: para preparar datos y para DB-T04.

### 6.3 Ejemplos

> Escritos antes de la tarea 0.4: donde dicen `api(cookie, método, ruta, cuerpo)`, usar `call(ruta, { method, body, cookie })` de `worker/test/helpers.ts`; donde dicen `SELF` o `cloudflare:test`, usar `exports` y `env` de `cloudflare:workers`. Las pruebas reales de la Fase 0 están en `worker/test/acceso/base.test.ts`.

```ts
// worker/test/acceso/grupos.test.ts
describe("acceso a grupos", () => {
  it("DB-T01: un no integrante no lee ni escribe el grupo", async () => {
    const ana = await crearUsuario("ana@test.cl");
    const beto = await crearUsuario("beto@test.cl");
    const { groupId } = await (await api(ana.cookie, "POST", "/api/grupos", { name: "A", kind: "pareja" })).json<{ groupId: string }>();

    expect((await api(beto.cookie, "GET", `/api/g/${groupId}/mapa`)).status).toBe(403);
    const res = await api(beto.cookie, "POST", `/api/g/${groupId}/recuerdos`, { title: "x", happenedOn: "2024-01-01", happenedPrecision: "day", posX: 0, posY: 0 });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "not_member" });
  });

  it("DB-T04: DELETE prohibido en la base", async () => {
    await expect(env.DB.prepare("DELETE FROM groups").run()).rejects.toThrow(/delete_forbidden/);
  });
});
```

```ts
// worker/test/acceso/barrido.test.ts — DB-T09
import { app } from "../../src/index";  // exportar también la instancia de Hono

it("DB-T09: toda ruta de grupo exige integrante", async () => {
  const ajeno = await crearUsuario("ajeno@test.cl");
  const { groupId } = await crearGrupoDe("duena@test.cl");
  const rutas = app.routes.filter((r) => r.path.startsWith("/api/g/:groupId"));
  expect(rutas.length).toBeGreaterThan(0);
  for (const r of rutas) {
    const path = r.path.replace(":groupId", groupId).replace(/:(\w+)/g, crypto.randomUUID());
    const res = await api(ajeno.cookie, r.method, path, {});
    expect([403], `${r.method} ${r.path}`).toContain(res.status);
  }
});
```

Nombra las pruebas con el ID (`DB-T06: …`) para poder buscarlas. **El orden de las guardas importa:** la validación Zod no debe correr antes de `requireMember` en rutas de grupo, o el barrido recibirá `400` en vez de `403`. Usa un middleware `memberOf("groupId")` montado en `/api/g/:groupId/*` antes que los validadores.

---

## 7. Datos en el cliente y tiempo real

### 7.1 Cliente de la API

No se usa el cliente tipado de Hono (`hc<AppType>`): obliga a la SPA a importar los tipos del Worker, que arrastran los del runtime de Cloudflare y chocan con los del navegador (T-29). En su lugar, un `fetch` mínimo con los tipos de respuesta en `shared/` (o inferidos de los esquemas Zod de `shared/schemas/`):

```ts
// src/lib/api.ts (implementado en la tarea 0.3)
export async function api<T>(path: `/api/${string}`, { body, headers, ...init }: Options = {}): Promise<T> {
  // credentials "same-origin": la cookie de sesión viaja sola
  // 2xx → JSON (o undefined en 204); error → ApiError con el código de { error } (o "internal")
}

// uso
const salud = useQuery({ queryKey: qk.salud, queryFn: () => api<SaludResponse>("/api/salud") });
await api<{ groupId: string }>("/api/grupos", { method: "POST", body: { name, kind } });
```

### 7.2 Claves de TanStack Query

```ts
export const qk = {
  me: ["me"] as const,
  group: (g: string) => ["group", g] as const,
  map: (g: string) => ["group", g, "map"] as const,
  catalog: (g: string, t: MediaType) => ["group", g, "catalog", t] as const,
  plans: (g: string) => ["group", g, "plans"] as const,
  activity: (g: string) => ["group", g, "activity"] as const,
  library: (t: MediaType) => ["library", t] as const,
  item: (id: string) => ["item", id] as const,
};
```

Todo lo del grupo cuelga de `["group", g]`: invalidar esa clave refresca el grupo entero (R-PL-20).

### 7.3 `GroupRoom` (Durable Object)

```ts
// worker/src/realtime/GroupRoom.ts
import { DurableObject } from "cloudflare:workers";

type Meta = { userId: string; displayName: string; color: string };

export class GroupRoom extends DurableObject<Env> {
  private dragCount = new Map<WebSocket, { windowStart: number; n: number }>();   // se pierde al hibernar: está bien

  // Solo lo llama el Worker DESPUÉS de validar sesión y pertenencia (ruta /ws/g/:groupId)
  async fetch(req: Request) {
    const meta = JSON.parse(req.headers.get("x-silklink-member") ?? "null") as Meta | null;
    if (!meta) return new Response(null, { status: 400 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [meta.userId]);   // tag = userId, para kick()
    server.serializeAttachment(meta);
    this.broadcastPresence();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const parsed = clientMessageSchema.safeParse(JSON.parse(String(raw)));   // solo drag y drop
    if (!parsed.success) return;
    if (parsed.data.type === "drag" && !this.allowDrag(ws)) return;          // máx. 20/s (R-MR-11)
    const from = ws.deserializeAttachment() as Meta;
    this.broadcast({ ...parsed.data, userId: from.userId }, ws);
  }

  async webSocketClose(ws: WebSocket) { this.dragCount.delete(ws); this.broadcastPresence(); }

  // RPC desde los servicios
  async notify(event: ServerEvent) { this.broadcast(event); }
  async kick(userId: string) {
    for (const ws of this.ctx.getWebSockets(userId)) ws.close(4403, "not_member");
    this.broadcastPresence();
  }

  private broadcast(msg: unknown, except?: WebSocket) {
    const data = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) if (ws !== except) ws.send(data);
  }
  private broadcastPresence() {
    const users = this.ctx.getWebSockets().map((ws) => ws.deserializeAttachment() as Meta);
    this.broadcast({ type: "presence", users: dedupeBy(users, "userId") });
  }
  private allowDrag(ws: WebSocket) {
    const now = Date.now(), s = this.dragCount.get(ws) ?? { windowStart: now, n: 0 };
    if (now - s.windowStart >= 1000) { s.windowStart = now; s.n = 0; }
    s.n += 1; this.dragCount.set(ws, s);
    return s.n <= 20;
  }
}
```

```ts
// worker/src/routes/ws.ts
export const wsRoutes = new Hono<AppEnv>().get("/g/:groupId", requireActor, async (c) => {
  if (c.req.header("upgrade") !== "websocket") return c.text("", 426);
  const groupId = c.req.param("groupId");
  const meta = await memberMeta(c, groupId);                      // data/: requireMember + nombre + color
  const stub = c.env.GROUP_ROOM.get(c.env.GROUP_ROOM.idFromName(groupId));
  // Request nueva: ninguna cabecera del navegador llega al DO
  return stub.fetch(new Request("https://room/connect", {
    headers: { upgrade: "websocket", "x-silklink-member": JSON.stringify(meta) },
  }));
});
```

Desde un servicio, después de guardar:

```ts
export const room = (env: Env, groupId: string) => env.GROUP_ROOM.get(env.GROUP_ROOM.idFromName(groupId));
c.executionCtx.waitUntil(room(c.env, groupId).notify({ type: "change", table: "memories", id, op: "insert" }));
```

### 7.4 Hook del cliente (R-PL-18..21, R-MR-24)

```ts
// src/features/grupos/hooks/useGroupSocket.ts
const TABLE_TO_KEY = {
  memories: qk.map, memory_edges: qk.map, memory_photos: qk.map, memory_links: qk.map,
  group_items: (g: string) => ["group", g, "catalog"], plans: qk.plans, group_members: qk.group,
} as const;

export function useGroupSocket(groupId: string, handlers: { onPresence?: (u: Meta[]) => void; onDrag?: (d: DragMsg) => void }) {
  const qc = useQueryClient();
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    let retry = 0, closed = false, timer: ReturnType<typeof setTimeout>;
    const connect = () => {
      const ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}/ws/g/${groupId}`);
      wsRef.current = ws;
      ws.onopen = () => { retry = 0; qc.invalidateQueries({ queryKey: qk.group(groupId) }); }; // al (re)conectar: estado completo
      ws.onmessage = (e) => {
        const msg = serverMessageSchema.parse(JSON.parse(e.data));
        if (msg.type === "change") qc.invalidateQueries({ queryKey: TABLE_TO_KEY[msg.table](groupId) });
        else if (msg.type === "signal") qc.invalidateQueries({ queryKey: ["group", groupId, "catalog"] });
        else if (msg.type === "presence") handlers.onPresence?.(msg.users);
        else if (msg.type === "drag" || msg.type === "drop") handlers.onDrag?.(msg);
      };
      ws.onclose = (e) => {
        if (closed) return;
        if (e.code === 4403) { qc.invalidateQueries({ queryKey: qk.me }); return; }   // expulsado: la SPA lo saca del grupo
        timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** retry++));
      };
    };
    connect();
    const onVisible = () => document.visibilityState === "visible" && qc.invalidateQueries({ queryKey: qk.group(groupId) });
    document.addEventListener("visibilitychange", onVisible);
    return () => { closed = true; clearTimeout(timer); wsRef.current?.close(); document.removeEventListener("visibilitychange", onVisible); }; // R-PL-21
  }, [groupId, qc]);

  return {
    sendDrag: throttle((memoryId: string, x: number, y: number) => wsRef.current?.send(JSON.stringify({ type: "drag", memoryId, x, y })), 50),
    sendDrop: (memoryId: string) => wsRef.current?.send(JSON.stringify({ type: "drop", memoryId })),
  };
}
```

Para empezar, invalidar y volver a pedir es suficiente y simple. Si el mapa se siente lento, pedir solo el recuerdo cambiado (`GET /api/g/:groupId/recuerdos/:id`) y aplicarlo con `setQueryData`. Ojo con el cupo diario: cada invalidación es un request al Worker.

---

## 8. Fechas

```ts
// src/lib/fechas.ts
import { format } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { es } from "date-fns/locale";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Instante (ms UTC de la base) → texto en la zona del usuario. */
export function formatInstant(ms: number, tz: string, pattern: string) {
  return cap(formatInTimeZone(ms, tz, pattern, { locale: es }));
}
// "Sábado 4 de octubre · 21:00"
export const planDate = (ms: number, tz: string) => formatInstant(ms, tz, "EEEE d 'de' MMMM '·' HH:mm");

/** Fecha y hora escritas por el usuario en SU zona → ms UTC para guardar en starts_at. */
export function localToUtc(dateYYYYMMDD: string, timeHHmm: string, tz: string): number {
  return fromZonedTime(`${dateYYYYMMDD}T${timeHHmm}:00`, tz).getTime();
}

/**
 * happened_on es una fecha de calendario sin zona ('YYYY-MM-DD'). NUNCA hagas new Date("2024-02-14"):
 * eso es medianoche UTC y en Chile se muestra como 13 de febrero.
 */
export function formatMemoryDate(dateStr: string, precision: "day" | "month" | "year", style: "short" | "long" = "long") {
  const [y, m, d] = dateStr.split("-").map(Number);
  const local = new Date(y!, m! - 1, d); // construida y formateada en la misma zona: no se corre de día
  if (precision === "year") return String(y);
  if (precision === "month") return cap(format(local, style === "long" ? "MMMM 'de' yyyy" : "MMM yyyy", { locale: es }));
  return cap(format(local, style === "long" ? "EEEE d 'de' MMMM, yyyy" : "d MMM yyyy", { locale: es }));
}
```

Guardar `happened_on` según precisión (R-MR-02): mes → `YYYY-MM-01`; año → `YYYY-01-01`. El Worker usa las mismas funciones (están en `shared/fechas.ts` y `src/lib/fechas.ts` las reexporta) para los textos de recordatorios (R-PN-13).

---

## 9. Notas

```ts
// shared/notas.ts (la SPA y el Worker validan igual)
export const RATING_MIN = 0.5, RATING_MAX = 5, RATING_STEP = 0.5;

export const isValidRating = (v: number) => v >= RATING_MIN && v <= RATING_MAX && Number.isInteger(v * 2);
export const formatRating = (v: number) => v.toLocaleString("es-CL", { maximumFractionDigits: 1 }); // 4.5 → "4,5"
export const roundTo1 = (v: number) => Math.round(v * 10) / 10;

/** Normalización de notas globales (R-CA-05). */
export const tmdbTo5 = (voteAverage: number) => roundTo1(voteAverage / 2);   // 0–10 → 0–5
export const igdbTo5 = (totalRating: number) => roundTo1(totalRating / 20);  // 0–100 → 0–5

/** Para dibujar 5 estrellas. */
export function starStates(v: number): Array<"full" | "half" | "empty"> {
  return [1, 2, 3, 4, 5].map((i) => (v >= i ? "full" : v >= i - 0.5 ? "half" : "empty"));
}

/** Valor a partir de un toque: x relativo dentro de la estrella i (1..5). */
export const ratingFromTap = (i: number, xRatio: number) => (xRatio < 0.5 ? i - 0.5 : i);
```

Prueba unitaria obligatoria: `igdbTo5(87) === 4.4`, `tmdbTo5(7.2) === 3.6`, `formatRating(4.5) === "4,5"`, `starStates(3.5)`.

---

## 10. Fotos y R2

### 10.1 Firmas con `aws4fetch`

```ts
// worker/src/lib/r2.ts
import { AwsClient } from "aws4fetch";

const client = (env: Env) => new AwsClient({
  accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, service: "s3", region: "auto",
});
const objectUrl = (env: Env, key: string) =>
  new URL(`https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET}/${key}`);

/** PUT firmado por 10 min con tipo y tamaño fijos (R-PL-14). */
export async function signPut(env: Env, key: string, contentLength: number) {
  const url = objectUrl(env, key);
  url.searchParams.set("X-Amz-Expires", "600");
  const req = new Request(url, { method: "PUT", headers: { "content-type": "image/webp", "content-length": String(contentLength) } });
  return (await client(env).sign(req, { aws: { signQuery: true, allHeaders: true } })).url;
}

/** GET firmado (1 h fotos, 24 h avatares y portadas, R-PL-15). */
export async function signGet(env: Env, key: string, expiresIn = 3600) {
  const url = objectUrl(env, key);
  url.searchParams.set("X-Amz-Expires", String(expiresIn));
  return (await client(env).sign(new Request(url), { aws: { signQuery: true } })).url;
}
```

Firmar es HMAC con Web Crypto (barato), pero el mapa firma hasta 300 miniaturas por carga: **medir en la tarea 0.0**. Si no cabe, firmar con un `X-Amz-Date` redondeado a la hora y cachear las URLs en la Cache API, o firmar solo las miniaturas visibles. **Verificar** que firmar `content-length` no rompe la subida desde el navegador (el navegador fija ese encabezado solo).

### 10.2 Compresión en el navegador (R-MR-14)

```ts
import imageCompression from "browser-image-compression";

const MAX_ORIGINAL = 25 * 1024 * 1024, MAX_RESULT = 3 * 1024 * 1024;

export async function prepararFoto(file: File) {
  if (file.size > MAX_ORIGINAL) throw new Error("foto_muy_grande");
  const full = await imageCompression(file, { maxWidthOrHeight: 2048, fileType: "image/webp", initialQuality: 0.8, useWebWorker: true });
  const thumb = await imageCompression(file, { maxWidthOrHeight: 400, fileType: "image/webp", initialQuality: 0.75, useWebWorker: true });
  if (full.size > MAX_RESULT) throw new Error("foto_muy_grande");
  const { width, height } = await createImageBitmap(full);
  return { full, thumb, width, height };
}
```

### 10.3 Flujo completo

1. `POST /api/subidas/fotos` con `{ groupId, memoryId, files: [{ bytes, thumbBytes }] }` → `requireMember`, el recuerdo es del grupo y está activo, `activas + nuevas <= 10`; genera `photoId` y claves; devuelve URLs firmadas.
2. El navegador hace `fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": "image/webp" }, body: blob })` para la versión completa y la miniatura, directo a R2.
3. `POST /api/g/:groupId/fotos` registra las subidas: comprueba cada clave con `env.BUCKET.head(key)` (`upload_missing` si falta) y vuelve a comprobar el tope de 10 dentro del batch (`INSERT … SELECT … WHERE (SELECT count(*) …) < 10`).
4. Para mostrar: las miniaturas vienen firmadas en `GET /api/g/:groupId/mapa`; la versión completa con `POST /api/fotos/firmar` al abrir el visor. Cachear cada URL hasta 5 min antes de vencer.

CORS del bucket (panel de Cloudflare → R2 → bucket → CORS), R-PL-16:

```json
[{ "AllowedOrigins": ["http://localhost:5173", "https://staging.TU-DOMINIO", "https://TU-DOMINIO"],
   "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
```

---

## 11. APIs de catálogo

Todo en `worker/src/lib/tmdb.ts` y `worker/src/lib/igdb.ts`, validando respuestas con Zod y devolviendo la forma común:

```ts
export type CatalogSearchResult = {
  source: "tmdb" | "igdb" | "manual"; externalId: string; mediaType: MediaType;
  title: string; originalTitle: string | null; year: number | null; posterUrl: string | null;
};
```

**TMDB** (cabecera `Authorization: Bearer ${TMDB_API_TOKEN}`, base `https://api.themoviedb.org/3`):
- Pelis: `/search/movie?query=…&language=es-ES&include_adult=false`.
- Series y anime: `/search/tv?query=…&language=es-ES`. Anime = resultados cuyo `genre_ids` incluye `16` (Animación) (D-09). Series = el resto.
- Detalle: `/movie/{id}?language=es-ES` o `/tv/{id}?language=es-ES`. Imágenes: `/movie/{id}/images?include_image_language=es,en,null`.
- URL de imagen: `https://image.tmdb.org/t/p/w500{path}` (miniaturas `w185`).
- Año: de `release_date` / `first_air_date` (`YYYY-…`). Nota: `tmdbTo5(vote_average)`; si `vote_count < 10`, guardar `null`.

**IGDB** (token de Twitch con `client_credentials` en `https://id.twitch.tv/oauth2/token`, guardado en `service_tokens` hasta 1 min antes de vencer):
- `POST https://api.igdb.com/v4/games` con cabeceras `Client-ID` y `Authorization: Bearer …`, cuerpo en texto:
  ```
  search "superman";
  fields name, first_release_date, cover.image_id, artworks.image_id, screenshots.image_id, total_rating, genres.name, summary;
  where version_parent = null;
  limit 20;
  ```
  Para excluir DLC y expansiones, filtrar por el tipo de juego (campo `game_type`, que reemplazó a `category`): revisar los valores vigentes en la documentación de IGDB antes de implementar.
- Imágenes: `https://images.igdb.com/igdb/image/upload/t_cover_big/{image_id}.jpg` (opciones: `t_cover_big` para portadas, `t_screenshot_big` para capturas).
- Año: `first_release_date` (segundos Unix). Nota: `igdbTo5(total_rating)`.
- Ante `429`: reintentar con espera 500 ms, 1 s, 2 s; luego error `rate_limited`.

**Caché de búsquedas (24 h)** con la Cache API del Worker:

```ts
export async function cachedSearch(c: Context<AppEnv>, tipo: MediaType, q: string, run: () => Promise<CatalogSearchResult[]>) {
  const key = new Request(`https://cache.silklink.internal/catalogo/${tipo}/${encodeURIComponent(q.trim().toLowerCase())}`);
  const hit = await caches.default.match(key);
  if (hit) return hit.json<CatalogSearchResult[]>();
  const data = await run();
  c.executionCtx.waitUntil(caches.default.put(key, Response.json(data, { headers: { "cache-control": "public, max-age=86400" } })));
  return data;
}
```

La Cache API funciona en dominios propios, no en `*.workers.dev`; en local (Miniflare) sí funciona. El límite de 30/min (§5.5) se aplica antes de mirar la caché.

---

## 12. Mapa

### 12.1 Rotación y color determinísticos

```ts
export function hash(str: string) { let h = 0; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
export const nodeRotation = (id: string) => (hash(id) % 9) - 4;              // −4..4 grados
export const memberColor = (index: number) => `var(--color-member-${(index % 8) + 1})`; // index = orden por joined_at
```

### 12.2 Ubicar un recuerdo nuevo (R-MR-10)

```ts
const NODE = 156, GAP = NODE * 1.5; // distancia mínima entre centros

export function placeNewNode(newDate: string, nodes: { x: number; y: number; date: string }[]) {
  if (nodes.length === 0) return { x: 0, y: 0 };
  const target = new Date(newDate).getTime();
  const anchor = [...nodes].sort((a, b) => Math.abs(new Date(a.date).getTime() - target) - Math.abs(new Date(b.date).getTime() - target))[0]!;
  for (let i = 0; i < 400; i++) {
    const angle = i * (35 * Math.PI / 180);
    const radius = GAP + Math.floor(i / 10) * 40;
    const p = { x: Math.round(anchor.x + radius * Math.cos(angle)), y: Math.round(anchor.y + radius * Math.sin(angle)) };
    if (nodes.every((n) => Math.hypot(n.x - p.x, n.y - p.y) >= GAP)) return p;
  }
  return { x: anchor.x + GAP, y: anchor.y + GAP };
}
```

Corre en el navegador (no gasta CPU del Worker). Probar con Vitest: vacío → (0,0); determinístico; nunca a menos de `GAP` de otro nodo.

### 12.3 React Flow

- Nodo personalizado `PolaroidNode` con `memo`; aristas personalizadas `ThreadEdge` (curva del sistema visual 7.14).
- `onlyRenderVisibleElements`, `minZoom 0.3`, `maxZoom 2`, `fitView` la primera vez (R-MR-12).
- Conectar: `onConnect` → `POST /api/g/:groupId/conexiones` (el servicio normaliza el par).
- `nodesDraggable` sí; mientras arrastra, `sendDrag` (§7.4); al soltar (`onNodeDragStop`), `PATCH` de la posición y `sendDrop`.
- Las posiciones se guardan en coordenadas del lienzo (no de pantalla).

---

## 13. Push y tick

### 13.1 Suscribirse (R-PN-18)

```ts
export async function activarPush() {
  const reg = await navigator.serviceWorker.ready;
  const permission = await Notification.requestPermission(); // SOLO tras un toque del usuario
  if (permission !== "granted") return { ok: false as const };
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(import.meta.env.VITE_VAPID_PUBLIC_KEY),
  });
  await fetch("/api/push/suscribir", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
  return { ok: true as const };
}
```

Detección iOS sin instalar: `const ios = /iphone|ipad|ipod/i.test(navigator.userAgent); const standalone = matchMedia("(display-mode: standalone)").matches;` → si `ios && !standalone`, mostrar la guía `/instalar`.

### 13.2 Tick (`scheduled`)

```ts
// worker/src/services/tick.ts
export async function runTick(env: Env, ctx: ExecutionContext) {
  const started = Date.now();
  const runId = await startCronRun(env, started);
  try {
    const reminders = await claimDueReminders(env, { limit: 100, now: started });   // SQL + textos, poca CPU
    const batch = await claimOutbox(env, { limit: 40, now: started });             // 40 < 50 subrequests del plan gratis
    for (const n of batch) {
      ctx.waitUntil(env.SELF.fetch(`https://silklink.internal/internal/push/${n.id}`, {
        method: "POST", headers: { authorization: `Bearer ${env.TICK_SECRET}` },
      }));
    }
    await purgeIfDue(env, started);                                                // 1 vez al día después de las 04:00 UTC
    await finishCronRun(env, runId, { ok: true, stats: { reminders, queued: batch.length, ms: Date.now() - started } });
  } catch (e) {
    await finishCronRun(env, runId, { ok: false, error: String(e) });
  }
}
```

Probar en local con `pnpm dev`: `curl "http://localhost:5173/cdn-cgi/handler/scheduled?cron=*/5+*+*+*+*"` (verificado en la tarea 0.5; `/__scheduled` es solo de `wrangler dev --test-scheduled` y con el plugin de Vite devuelve la SPA).

### 13.3 Ruta interna de envío

```ts
// worker/src/routes/internal.ts
const internalAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const got = new TextEncoder().encode(c.req.header("authorization") ?? "");
  const want = new TextEncoder().encode(`Bearer ${c.env.TICK_SECRET}`);
  if (!c.env.TICK_SECRET || !constantTimeEqualText(c.req.header("authorization") ?? "", `Bearer ${c.env.TICK_SECRET}`)) return c.body(null, 401); // AC-PL-02 (lib/crypto.ts)
  await next();
};

export const internalRoutes = new Hono<AppEnv>().use("*", internalAuth).post("/push/:id", async (c) => {
  await sendOutboxNotification(c.env, c.req.param("id"));   // envía a todas las suscripciones activas del destinatario
  return c.body(null, 204);
});
```

### 13.4 Envío

```ts
// worker/src/lib/push.ts — adaptar a la API de la librería elegida en la Fase 0
import { buildPushPayload } from "@block65/webcrypto-web-push";

export async function sendPush(env: Env, s: PushSubscriptionRow, n: OutboxRow) {
  const payload = await buildPushPayload(
    { data: JSON.stringify({ title: n.title, body: n.body, url: n.url, tag: n.tag }),
      options: { ttl: n.kind === "plan_reminder" ? 4 * 3600 : 24 * 3600, urgency: n.kind === "plan_reminder" ? "high" : "normal" } },
    { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
    { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY },
  );
  const res = await fetch(s.endpoint, payload);
  if (res.status === 404 || res.status === 410) return "disabled";   // R-PN-21: marcar disabled_at
  return res.ok ? "sent" : "failed";
}
```

Un destinatario con 3 dispositivos = 3 `fetch` en la misma invocación: dentro del límite.

---

## 14. PWA (Serwist con Vite)

Implementado en la tarea 0.6 (T-32): `src/sw.ts`, `src/lib/pwa.ts`, `public/manifest.webmanifest` y `serwist()` en `vite.config.ts`. Copiar de ahí. Lo que hay que saber:

- **Fallback sin conexión:** en Serwist, `fallbacks` solo actúa sobre rutas que tienen una estrategia. Por eso las navegaciones tienen una `NetworkOnly` (siempre a la red, no guarda nada: no hay lectura offline, R-PL-07) y, si falla, se entrega el `index.html` precacheado. La SPA ve `navigator.onLine === false` al arrancar y muestra solo `<Offline />`; "Reintentar" recarga la misma URL.
- **Nada de caché de `/api` ni `/ws`:** no hay otras entradas en `runtimeCaching`.
- **Versión nueva (R-PL-09):** `skipWaiting: false`; la SPA muestra el toast persistente "Hay una versión nueva" + "Actualizar", que manda `{ type: "SKIP_WAITING" }`. Se recarga en `controllerchange` **solo si la persona tocó "Actualizar"**: con `clientsClaim`, la primera instalación también dispara `controllerchange` y recargar ahí sería una recarga inesperada.
- **Solo en producción:** `registerServiceWorker()` no hace nada en `pnpm dev`. La PWA se prueba con `pnpm build && vite preview` (proyecto `pwa` de Playwright).
- **Registro a mano** (`navigator.serviceWorker.register("/sw.js")`), no con el módulo `virtual:serwist`: este importa `@serwist/window`, que no es dependencia del proyecto.

Los manejadores de `push` y `notificationclick` se agregan en la Fase 4:

```ts
self.addEventListener("push", (event) => {
  const data = event.data?.json() ?? {};
  event.waitUntil(self.registration.showNotification(data.title ?? "SilkLink", {
    body: data.body, tag: data.tag, icon: "/icons/icon-192.png", badge: "/icons/badge-72.png", data: { url: data.url ?? "/inicio" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? "/inicio", self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const win = wins.find((w) => w.url.startsWith(self.location.origin));
    if (win) { await win.focus(); return win.navigate(url); }
    return self.clients.openWindow(url);
  })());
});
```

import { Hono } from "hono";
import { getAuth } from "./auth";
import { onError, onNotFound } from "./middleware/errors";
import { sessionMiddleware } from "./middleware/session";
import { catalogoRoutes } from "./routes/catalogo";
import { cuentaRoutes } from "./routes/cuenta";
import { devRoutes } from "./routes/dev";
import { gruposRoutes } from "./routes/grupos";
import { internalRoutes } from "./routes/internal";
import { mapaRoutes } from "./routes/mapa";
import { planesRoutes } from "./routes/planes";
import { pushRoutes } from "./routes/push";
import { wsRoutes } from "./routes/ws";
import { runTick } from "./services/tick";
import type { AppEnv } from "./types";
export { GroupRoom } from "./realtime/GroupRoom";

// Entrada del Worker (patrones §1.3). Las rutas de cada módulo se montan aquí con .route().
export const app = new Hono<AppEnv>()
  // Better Auth responde sus propias rutas (registro, entrada, salida, nueva contraseña)
  .on(["GET", "POST"], "/api/auth/*", (c) => getAuth(c.env).handler(c.req.raw))
  .use("/api/*", sessionMiddleware)
  .use("/ws/*", sessionMiddleware)
  .get("/api/salud", (c) => c.json({ ok: true as const }))
  .route("/api", cuentaRoutes)
  // gruposRoutes primero: su middleware de /g/:groupId/* protege las rutas de grupo de los módulos siguientes
  .route("/api", gruposRoutes)
  .route("/api", catalogoRoutes)
  .route("/api", mapaRoutes)
  .route("/api", planesRoutes)
  .route("/api", pushRoutes)
  .route("/api/dev", devRoutes)
  .route("/ws", wsRoutes)
  // Sin sesión de usuario: protegidas con TICK_SECRET
  .route("/internal", internalRoutes);

app.onError(onError);
app.notFound(onNotFound);

export default {
  fetch: app.fetch,
  // Cron Trigger "*/5 * * * *" de wrangler.jsonc
  scheduled: async (_controller, env, ctx) => {
    ctx.waitUntil(runTick(env, ctx));
  },
} satisfies ExportedHandler<Env>;

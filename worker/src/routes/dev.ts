import { Hono } from "hono";
import { DEV_MAIL_PREFIX } from "../lib/email";
import { AppError } from "../lib/errors";
import type { Correo } from "../lib/plantillas";
import { verifyDevUrl } from "../lib/r2";
import type { AppEnv } from "../types";

// Solo en desarrollo: buzón de correos para pruebas y E2E (T-18). En staging y producción no existe.
export const devRoutes = new Hono<AppEnv>()
  .use("*", async (c, next) => {
    if (c.env.ENVIRONMENT !== "development") throw new AppError("not_found");
    await next();
  })
  // GET /api/dev/correos?para=correo  →  los más nuevos primero
  .get("/correos", async (c) => {
    const para = c.req.query("para")?.toLowerCase();
    const listed = await c.env.BUCKET.list({ prefix: DEV_MAIL_PREFIX, limit: 200 });
    const correos: Array<Correo & { at: number }> = [];
    for (const obj of listed.objects) {
      const body = await c.env.BUCKET.get(obj.key);
      if (!body) continue;
      const correo = await body.json<Correo & { at: number }>();
      if (!para || correo.to.toLowerCase() === para) correos.push(correo);
    }
    correos.sort((a, b) => b.at - a.at);
    return c.json(correos);
  })
  // Reemplazo local de las URLs firmadas de R2 (T-39): misma firma, tipo y tamaño que exigiría R2
  .put("/r2/*", async (c) => {
    const key = c.req.path.replace(/^\/api\/dev\/r2\//, "");
    const query = new URL(c.req.url).searchParams;
    const body = await c.req.arrayBuffer();
    const ok =
      (await verifyDevUrl(c.env, "PUT", key, query)) &&
      c.req.header("content-type") === query.get("type") &&
      String(body.byteLength) === query.get("len");
    if (!ok) return c.body(null, 403);
    await c.env.BUCKET.put(key, body, { httpMetadata: { contentType: query.get("type") ?? undefined } });
    return c.body(null, 204);
  })
  .get("/r2/*", async (c) => {
    const key = c.req.path.replace(/^\/api\/dev\/r2\//, "");
    if (!(await verifyDevUrl(c.env, "GET", key, new URL(c.req.url).searchParams))) return c.body(null, 403);
    const obj = await c.env.BUCKET.get(key);
    if (!obj) return c.body(null, 404);
    return c.body(obj.body, 200, {
      "content-type": obj.httpMetadata?.contentType ?? "application/octet-stream",
      "cache-control": "private, max-age=3600",
    });
  });

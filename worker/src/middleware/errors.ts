import type { ErrorHandler, NotFoundHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ApiErrorBody } from "@shared/errors";
import { AppError, sqlErrorCode } from "../lib/errors";
import type { AppEnv } from "../types";

// Toda respuesta de error de la API es { error: código } (R-PL-23). Nunca se expone el error técnico.
export const onError: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof AppError) return c.json<ApiErrorBody>({ error: err.code }, err.status);
  // Validación de @hono/zod-validator u otro error HTTP de Hono
  if (err instanceof HTTPException && err.status < 500) return c.json<ApiErrorBody>({ error: "invalid_input" }, err.status);
  const sql = sqlErrorCode(err);
  if (sql) return c.json<ApiErrorBody>({ error: sql }, 400);
  // Queda en los logs del Worker (wrangler tail / panel de Cloudflare)
  console.error(err);
  return c.json<ApiErrorBody>({ error: "internal" }, 500);
};

export const onNotFound: NotFoundHandler<AppEnv> = (c) => c.json<ApiErrorBody>({ error: "not_found" }, 404);

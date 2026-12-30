import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ErrorCode } from "@shared/errors";

const STATUS: Partial<Record<ErrorCode, ContentfulStatusCode>> = {
  unauthorized: 401,
  account_deactivated: 403,
  not_member: 403,
  not_owner: 403,
  registration_closed: 403,
  not_found: 404,
  rating_from_seasons: 409,
  rate_limited: 429,
  external_unavailable: 502,
  internal: 500,
};

/** Error de negocio con un código conocido. Lo traduce el manejador de errores de Hono. */
export class AppError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code);
    this.name = "AppError";
  }
  get status(): ContentfulStatusCode {
    return STATUS[this.code] ?? 400;
  }
}

// Errores que lanzan los triggers SQLite con RAISE(ABORT, '…').
// D1 los entrega como "D1_ERROR: delete_forbidden: SQLITE_CONSTRAINT …" (medido, T-24).
const SQL_CODES = ["group_mismatch", "delete_forbidden", "too_many_photos"] as const satisfies readonly ErrorCode[];

export function sqlErrorCode(err: unknown): ErrorCode | null {
  const message = err instanceof Error ? err.message : String(err);
  return SQL_CODES.find((code) => message.includes(code)) ?? null;
}

// Códigos de error conocidos: los únicos que la API devuelve en `{ error }` (R-PL-23, patrones §2).
// La SPA los traduce en src/lib/errors.ts; el Worker los lanza con AppError.
export const ERROR_CODES = [
  "unauthorized",
  "account_deactivated",
  "not_member",
  "not_owner",
  "not_found",
  "group_full",
  "invite_invalid:not_found",
  "invite_invalid:expired",
  "invite_invalid:revoked",
  "invite_invalid:used_up",
  "invite_invalid:full",
  "invite_invalid:archived",
  "invalid_rating",
  "rating_from_seasons",
  "seasons_not_allowed",
  "too_many_tags",
  "already_converted",
  "rate_limited",
  "wrong_password",
  "registration_closed",
  "invalid_credentials",
  "email_taken",
  "invalid_token",
  "group_mismatch",
  "delete_forbidden",
  "too_many_photos",
  "upload_missing",
  "invalid_input",
  "external_unavailable",
  "internal",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export const isErrorCode = (value: unknown): value is ErrorCode =>
  typeof value === "string" && (ERROR_CODES as readonly string[]).includes(value);

/** Forma de toda respuesta de error de la API */
export type ApiErrorBody = { error: ErrorCode };

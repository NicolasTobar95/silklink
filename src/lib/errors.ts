import { isErrorCode, type ErrorCode } from "@shared/errors";

// Traducción de los códigos de error de la API a español (R-PL-23).
// Si docs/diseno/pantallas.md define otro texto para una pantalla, gana la pantalla.
// Todos los códigos tienen texto (Record completo; scripts/check-error-codes.ts revisa también los triggers).
// Los que solo aparecen por un error de programación usan el genérico de G.
export const GENERIC = "Algo se enredó. Prueba de nuevo.";

const MESSAGES: Record<ErrorCode, string> = {
  unauthorized: "Tu sesión terminó. Vuelve a entrar.",
  not_found: "No encontramos esto. Puede que ya no exista.",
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
  rating_from_seasons: "Tu nota es el promedio de tus temporadas.",
  seasons_not_allowed: "Solo las series y el anime tienen temporadas.",
  too_many_tags: "Un item puede tener hasta 20 etiquetas.",
  already_converted: "Este plan ya se convirtió en recuerdo.",
  rate_limited: "Vas muy rápido. Espera un momento y vuelve a buscar.",
  wrong_password: "Esa no es tu contraseña.",
  registration_closed: "Este correo no tiene acceso a SilkLink.",
  invalid_credentials: "Correo o contraseña incorrectos.",
  email_taken: "Ya hay una cuenta con ese correo. Entra con tu contraseña.",
  invalid_token: "Ese enlace ya no sirve. Pide uno nuevo.",
  too_many_photos: "Un recuerdo puede tener hasta 10 fotos.",
  external_unavailable: "No pudimos buscar ahora.",
  upload_missing: "La foto no alcanzó a subir. Prueba de nuevo.",
  invalid_input: "Revisa los datos y prueba de nuevo.",
  group_mismatch: GENERIC,
  delete_forbidden: GENERIC,
  internal: GENERIC,
};

/** Error que devuelve el cliente de la API cuando la respuesta no es 2xx */
export class ApiError extends Error {
  constructor(public readonly code: ErrorCode, public readonly status: number) {
    super(code);
    this.name = "ApiError";
  }
}

/** Mensaje para mostrar. Nunca devuelve un error técnico. */
export function toUserMessage(error: unknown): string {
  const code = error instanceof ApiError ? error.code : isErrorCode(error) ? error : null;
  return code ? MESSAGES[code] : GENERIC;
}

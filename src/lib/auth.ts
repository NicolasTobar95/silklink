import type { ErrorCode } from "@shared/errors";
import { ApiError } from "./errors";

// Llamadas a Better Auth (/api/auth/*) con fetch, igual que el cliente de la API (T-29, T-35).
// Better Auth responde sus errores como { code, message }: aquí se traducen a nuestros códigos.

const BETTER_AUTH: Record<string, ErrorCode> = {
  INVALID_EMAIL_OR_PASSWORD: "invalid_credentials",
  INVALID_TOKEN: "invalid_token",
  PASSWORD_TOO_SHORT: "invalid_input",
  USER_ALREADY_EXISTS: "email_taken",
  // /change-password con la contraseña actual equivocada
  INVALID_PASSWORD: "wrong_password",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "email_taken",
  // El hook de sesión la rechaza cuando la cuenta está desactivada (R-CG-27)
  FAILED_TO_CREATE_SESSION: "account_deactivated",
};

async function post(path: string, body: Record<string, unknown> = {}): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`/api/auth${path}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("internal", 0);
  }
  if (res.ok) return;
  const payload: unknown = await res.json().catch(() => null);
  const { code, message } = (payload && typeof payload === "object" ? payload : {}) as { code?: string; message?: string };
  if (message === "registration_closed") throw new ApiError("registration_closed", res.status);
  throw new ApiError((code && BETTER_AUTH[code]) || "internal", res.status);
}

export const signUp = (input: { name: string; email: string; password: string; timezone: string }) => post("/sign-up/email", input);
export const signIn = (input: { email: string; password: string }) => post("/sign-in/email", input);
export const signOut = () => post("/sign-out");
/** Mi cuenta (F3): cierra las demás sesiones y deja esta abierta con una cookie nueva */
export const changePassword = (currentPassword: string, newPassword: string) =>
  post("/change-password", { currentPassword, newPassword, revokeOtherSessions: true });
export const resetPassword = (token: string, newPassword: string) => post("/reset-password", { token, newPassword });

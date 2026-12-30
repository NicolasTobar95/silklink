import { isErrorCode } from "@shared/errors";
import { ApiError } from "./errors";

// Cliente de la API (T-29). Mismo origen que la SPA: la cookie de sesión viaja sola.
// Los tipos de respuesta viven en shared/api.ts y shared/schemas/.

type Json = Record<string, unknown> | unknown[];
type Options = Omit<RequestInit, "body"> & { body?: Json };

export async function api<T>(path: `/api/${string}`, { body, headers, ...init }: Options = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      credentials: "same-origin",
      ...init,
      headers: body === undefined ? headers : { "content-type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    // Sin conexión o la red falló: se muestra el mensaje genérico
    throw new ApiError("internal", 0);
  }
  if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T;

  const payload: unknown = await res.json().catch(() => null);
  const code = payload && typeof payload === "object" && "error" in payload ? payload.error : null;
  throw new ApiError(isErrorCode(code) ? code : "internal", res.status);
}

import { redirect, type LoaderFunctionArgs } from "react-router";
import type { MeResponse } from "@shared/api";
import { api } from "./api";
import { ApiError } from "./errors";
import { qk, queryClient } from "./query";

export const fetchMe = () => api<MeResponse>("/api/me");

/**
 * Loader de las rutas que requieren sesión (spec 01 "Pantallas y rutas"). La API vuelve a validar todo;
 * esto solo decide qué pantalla mostrar.
 */
export async function requireSessionLoader({ request }: LoaderFunctionArgs): Promise<MeResponse> {
  try {
    return await queryClient.ensureQueryData({ queryKey: qk.me, queryFn: fetchMe });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      const url = new URL(request.url);
      throw redirect(`/entrar?next=${encodeURIComponent(url.pathname + url.search)}`);
    }
    if (error instanceof ApiError && error.code === "account_deactivated") throw redirect("/cuenta-desactivada");
    throw error;
  }
}

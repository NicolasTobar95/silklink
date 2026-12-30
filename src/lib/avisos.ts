import { toast } from "sonner";
import { ApiError, toUserMessage } from "./errors";

/**
 * Toast de error de una acción rápida (optimista, ya revertida). Si el error es de red o del servidor ofrece
 * "Reintentar" (tarea 5.6); si es de permisos o de datos, reintentar daría lo mismo y solo se explica.
 */
export function avisarError(error: unknown, reintentar?: () => void) {
  const reintentable = !(error instanceof ApiError) || error.status === 0 || error.status >= 500;
  toast(toUserMessage(error), reintentar && reintentable ? { action: { label: "Reintentar", onClick: reintentar } } : undefined);
}

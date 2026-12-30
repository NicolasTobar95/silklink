import { useCallback, useEffect, useState } from "react";
import { toast } from "@/components/ui/Toast";
import { toUserMessage } from "@/lib/errors";
import { activarPush, desactivarPush, leerEstado, probarPush, type DevicePush } from "./push";

/** Estado de push de este dispositivo y sus acciones (F3, banner de E2). `null` mientras se averigua. */
export function useDevicePush() {
  const [estado, setEstado] = useState<DevicePush | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    leerEstado()
      .then((e) => vivo && setEstado(e))
      .catch(() => vivo && setEstado("off"));
    return () => {
      vivo = false;
    };
  }, []);

  const correr = useCallback(async (fn: () => Promise<void>) => {
    setOcupado(true);
    try {
      await fn();
    } catch (err) {
      toast(toUserMessage(err));
    } finally {
      setOcupado(false);
    }
  }, []);

  return {
    estado,
    ocupado,
    activar: () =>
      correr(async () => {
        const e = await activarPush();
        setEstado(e);
        if (e === "on") toast("Notificaciones activadas en este dispositivo");
      }),
    probar: () =>
      correr(async () => {
        await probarPush();
        toast("Te mandamos una notificación de prueba");
      }),
    desactivar: () =>
      correr(async () => {
        await desactivarPush();
        setEstado("off");
      }),
  };
}

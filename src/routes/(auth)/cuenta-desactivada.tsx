import { useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/Button";
import { CenterCard } from "@/features/cuentas/components/CenterCard";
import { signOut } from "@/lib/auth";
import { borrarPortadas } from "@/lib/portadas";
import { queryClient } from "@/lib/query";

// A5 · Cuenta desactivada (R-CG-27..29). Se reactiva solo con scripts/reactivate-user.ts.
export function CuentaDesactivada() {
  const navigate = useNavigate();
  const [saliendo, setSaliendo] = useState(false);

  async function volver() {
    setSaliendo(true);
    // Si la sesión ya no existe, igual se va a /entrar
    await signOut().catch(() => undefined);
    queryClient.clear();
    await borrarPortadas();
    navigate("/entrar", { replace: true });
  }

  return (
    <CenterCard
      pose="despedida"
      title={
        <>
          Tu cuenta está <em className="font-accent font-normal text-coral">desactivada</em>
        </>
      }
      actions={
        <Button variant="secondary" onSurface={false} loading={saliendo} onClick={volver} className="lg:bg-sky lg:shadow-none">
          Volver al inicio
        </Button>
      }
    >
      <p className="mt-3 mb-0 text-[17px] leading-normal text-navy-2">
        Tus recuerdos siguen guardados en tus grupos. Si quieres volver, escríbele al administrador.
      </p>
    </CenterCard>
  );
}

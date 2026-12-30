import { Link, useSearchParams } from "react-router";
import { CenterCard } from "@/features/cuentas/components/CenterCard";

// A4 · ¿Olvidaste tu contraseña? Sin formulario: el administrador genera el enlace (R-CG-05, D-19).
export function Recuperar() {
  const [params] = useSearchParams();
  const next = params.get("next");
  return (
    <CenterCard
      pose="llave"
      title={
        <>
          ¿Olvidaste tu <em className="font-accent font-normal text-coral">contraseña</em>?
        </>
      }
      actions={
        <Link
          to={{ pathname: "/entrar", search: next ? `?next=${encodeURIComponent(next)}` : "" }}
          className="flex h-14 items-center justify-center rounded-full bg-surface font-display text-[17px] font-semibold text-navy shadow-float lg:bg-sky lg:shadow-none"
        >
          Volver a entrar
        </Link>
      }
    >
      <p className="mt-3 mb-0 text-[17px] leading-normal text-navy-2">
        Pídele a quien administra SilkLink un enlace para crear una nueva. Te lo manda por mensaje y sirve por 1 hora.
      </p>
    </CenterCard>
  );
}

import type { ReactNode } from "react";
import { Blob } from "@/components/ui/Blob";
import { Seda, type SedaArte, type SedaPose } from "@/components/ui/Seda";

// Patrón de VerificarMovilB para A4 y A5 (pantallas.md A3): en móvil, columna centrada sobre sky con la
// acción abajo; en escritorio, tarjeta blanca de 520 px centrada.
type Props = { pose: SedaPose | SedaArte; title: ReactNode; children?: ReactNode; actions?: ReactNode };

export function CenterCard({ pose, title, children, actions }: Props) {
  return (
    <main className="relative flex min-h-dvh flex-col items-center overflow-hidden bg-sky px-[22px] pt-[18px] pb-6 text-center lg:justify-center lg:p-8">
      <Blob tone="pink" width={300} height={280} className="top-[120px] left-1/2 -ml-[150px] lg:hidden" />
      <div className="relative flex w-full max-w-[520px] flex-1 flex-col items-center lg:flex-none lg:rounded-dialog lg:bg-surface lg:px-10 lg:py-12 lg:shadow-card">
        <Seda pose={pose} size={160} className="mt-[70px] lg:mt-0" />
        <h1 className="mt-[30px] mb-0 font-display text-[32px] leading-[1.1] font-semibold">{title}</h1>
        {children}
        {actions && <div className="mt-auto flex w-full flex-col gap-2.5 pt-8 lg:mt-8 lg:pt-0">{actions}</div>}
      </div>
    </main>
  );
}

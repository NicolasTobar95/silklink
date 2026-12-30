import type { ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Blob } from "@/components/ui/Blob";
import { Logo } from "@/components/ui/Logo";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Seda } from "@/components/ui/Seda";

// Pantallas A1 y A2 (pantallas.md). Móvil: una columna sobre sky. Escritorio (≥ 1024 px): panel pink a la
// izquierda y, a la derecha, el control "Entrar | Crear cuenta" (cambia de ruta) y el formulario de 420 px.

type Tab = "entrar" | "registro";

export function AuthLayout({ tab, children }: { tab: Tab; children: ReactNode }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next");
  const ir = (t: Tab) => navigate({ pathname: `/${t}`, search: next ? `?next=${encodeURIComponent(next)}` : "" });

  return (
    <div className="min-h-dvh bg-sky lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <PanelEscritorio />
      <main className="relative flex min-h-dvh flex-col overflow-hidden px-[22px] pt-7 pb-6 lg:items-center lg:justify-center lg:overflow-visible lg:p-8">
        {tab === "entrar" ? (
          <>
            <Blob tone="pink" width={280} height={250} className="-top-[60px] -right-[90px] lg:hidden" />
            <Blob tone="cream" shape={1} width={240} height={220} className="bottom-[120px] -left-[110px] lg:hidden" />
          </>
        ) : (
          <Blob tone="lilac" shape={2} width={260} height={240} className="-right-[100px] bottom-[60px] lg:hidden" />
        )}
        <div className="relative mx-auto flex w-full max-w-[420px] flex-1 flex-col lg:flex-none lg:gap-[22px]">
          <div className="hidden lg:block">
            <SegmentedControl
              role="tablist"
              label="Acceso"
              className="w-full"
              value={tab}
              onChange={ir}
              segments={[
                { value: "entrar", label: "Entrar" },
                { value: "registro", label: "Crear cuenta" },
              ]}
            />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

function PanelEscritorio() {
  return (
    <section
      aria-label="SilkLink"
      className="relative m-4 hidden flex-col justify-between overflow-hidden rounded-dialog bg-pink px-12 py-10 lg:flex"
    >
      <Blob tone="lilac" shape={2} width={340} height={340} className="top-20 -right-20" />
      <Blob tone="cream" shape={1} width={380} height={300} className="-bottom-20 -left-[60px]" />
      <Logo withName size={44} nameSize={28} className="relative" />
      <div className="relative flex max-w-[520px] flex-col gap-5">
        <p className="m-0 font-display text-[56px] leading-[1.02] font-semibold">
          Guarden lo que viven <em className="font-accent font-normal text-coral">juntos</em>
        </p>
        <p className="m-0 text-[19px] leading-normal text-navy-2">
          Recuerdos unidos con hilos, las pelis y juegos que quieren compartir y los planes que vienen.
        </p>
      </div>
      <div className="relative flex items-end gap-[18px]">
        <Seda pose="tejiendo" size={200} />
        <div aria-hidden="true" className="mb-[30px] w-[150px] rotate-[5deg] rounded-card bg-surface p-[9px] pb-3.5 shadow-polaroid">
          <div className="h-[104px] rounded-chip bg-blue-tint" />
        </div>
      </div>
    </section>
  );
}

/** "Hola de nuevo" / "Crea tu cuenta": el único h1 de la pantalla (la frase del panel es decorativa) */
export function AuthTitle({ children }: { children: ReactNode }) {
  return <h1 className="m-0 font-display text-[34px] leading-[1.05] font-semibold lg:text-[36px]">{children}</h1>;
}

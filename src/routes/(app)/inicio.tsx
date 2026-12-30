import { useQuery } from "@tanstack/react-query";
import { Link, redirect } from "react-router";
import { AvatarFace } from "@/components/ui/Avatar";
import { Blob } from "@/components/ui/Blob";
import { Logo } from "@/components/ui/Logo";
import { Seda } from "@/components/ui/Seda";
import { CreateGroupForm } from "@/features/grupos/components/CreateGroupForm";
import { JoinCodeForm } from "@/features/grupos/components/JoinCodeForm";
import { qk, queryClient } from "@/lib/query";
import { fetchMe } from "@/lib/session";

// B1 · Inicio (pantallas.md, AC-CG-02). Con grupos, redirige al último grupo elegido o al más reciente (R-CG-12);
// esta pantalla solo se ve sin grupos. La redirección va en el loader (solo al llegar): si estuviera en el
// componente, crear un grupo aquí y navegar a sus ajustes terminaría en el mapa al refrescarse /api/me.
export async function inicioLoader() {
  const me = await queryClient.ensureQueryData({ queryKey: qk.me, queryFn: fetchMe });
  const destino = me.groups.find((g) => g.id === me.profile.lastGroupId) ?? me.groups[0];
  return destino ? redirect(`/g/${destino.id}/mapa`) : null;
}

export function Inicio() {
  const { data: me } = useQuery({ queryKey: qk.me, queryFn: fetchMe });
  if (!me) return <div className="min-h-dvh bg-sky" aria-busy="true" />;

  const nombre = me.profile.displayName;
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-sky">
      <Blob tone="cream" shape={2} width={240} height={220} className="-top-10 -right-20 lg:hidden" />
      <Blob tone="pink" width={460} height={400} className="-top-20 -right-[120px] hidden lg:block" />
      <Blob tone="cream" shape={1} width={440} height={380} className="-bottom-[120px] -left-[140px] hidden lg:block" />

      <header className="relative hidden items-center justify-between px-10 py-6 lg:flex">
        <Logo withName size={36} nameSize={26} />
        <Link to="/ajustes" className="flex h-[52px] items-center gap-2.5 rounded-full bg-surface pr-[18px] pl-1.5 font-extrabold text-navy shadow-float">
          <span aria-hidden="true" className="flex size-10 items-center justify-center overflow-hidden rounded-full bg-royal font-display text-[17px] font-semibold text-white">
            <AvatarFace name={nombre} src={me.profile.avatarUrl} />
          </span>
          {nombre}
        </Link>
      </header>

      <main className="relative flex flex-1 flex-col gap-4 px-4 pt-[22px] pb-5 lg:items-center lg:justify-center lg:gap-8 lg:px-6 lg:pt-0 lg:pb-12">
        <div className="flex items-center justify-between gap-3 px-1.5 lg:flex-row-reverse lg:justify-center lg:gap-[22px] lg:px-0">
          <div className="flex min-w-0 flex-1 flex-col gap-1 lg:flex-none lg:gap-1.5">
            <h1 className="m-0 font-display text-[34px] leading-[1.05] font-semibold lg:text-[50px]">
              Hola, <em className="font-accent font-normal text-coral">{nombre}</em>
            </h1>
            <p className="m-0 text-base text-navy-2 lg:text-[19px]">Arma tu primer espacio compartido.</p>
          </div>
          {/* Seda trae su propio inline-block: el cambio de tamaño va en envoltorios */}
          <span className="lg:hidden">
            <Seda pose="hola" size={96} />
          </span>
          <span className="hidden lg:block">
            <Seda pose="casa" size={300} />
          </span>
        </div>

        <div className="grid w-full gap-4 lg:max-w-[940px] lg:grid-cols-2 lg:gap-6">
          <section aria-labelledby="crear-grupo" className="flex flex-col gap-3.5 rounded-panel bg-pink px-[18px] py-5 lg:gap-4 lg:p-7">
            <h2 id="crear-grupo" className="m-0 font-display text-[22px] font-semibold lg:text-[26px]">
              Crear un grupo
            </h2>
            <CreateGroupForm />
          </section>
          <section aria-labelledby="tengo-codigo" className="flex flex-col gap-3 rounded-panel bg-surface px-[18px] py-5 shadow-card lg:gap-4 lg:p-7">
            <h2 id="tengo-codigo" className="m-0 font-display text-[22px] font-semibold lg:text-[26px]">
              Tengo un código
            </h2>
            <JoinCodeForm />
            <p className="m-0 text-sm font-semibold text-ink-soft">Si te mandaron un link, ábrelo y entras directo.</p>
          </section>
        </div>
      </main>
    </div>
  );
}

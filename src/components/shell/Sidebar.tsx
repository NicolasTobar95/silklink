import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { Link, NavLink, useMatch } from "react-router";
import type { GroupDetail, MeResponse } from "@shared/api";
import { AvatarFace } from "@/components/ui/Avatar";
import { Blob } from "@/components/ui/Blob";
import { Logo } from "@/components/ui/Logo";
import { Seda } from "@/components/ui/Seda";
import { mapQuery } from "@/features/mapa/queries";
import { cn } from "@/lib/cn";
import { GroupSwitcher } from "./GroupSwitcher";
import { activityItem, groupSections, sidebarShortcuts } from "./nav";

// sistema visual §7.10: barra lateral de escritorio (≥ 1024 px), 290 px flotando con margen de 14 px
type Props = { detail: GroupDetail; me: MeResponse };

export function Sidebar({ detail, me }: Props) {
  const g = detail.group.id;
  const enMapa = useMatch("/g/:groupId/mapa") !== null;
  // Solo lee lo que el mapa ya cargó (enabled: false): la barra no pide nada por su cuenta
  const hilos = useQuery({ ...mapQuery(g), enabled: false, select: (r) => r.edges.length });
  const truco = enMapa && hilos.data !== undefined && hilos.data < 3;
  return (
    <aside className="sticky top-3.5 m-3.5 mr-0 hidden h-[calc(100dvh-28px)] w-[290px] shrink-0 flex-col gap-[18px] overflow-hidden rounded-panel bg-royal px-3.5 pt-[22px] pb-3.5 text-white lg:flex">
      <Blob tone="royal-2" shape={2} width={160} height={160} className="top-[200px] -right-[60px]" />
      <Logo onRoyal withName size={36} nameSize={26} className="relative px-2" />
      <div className="relative">
        <GroupSwitcher detail={detail} groups={me.groups} variant="sidebar" />
      </div>
      <nav aria-label="Secciones del grupo" className="relative flex flex-col gap-0.5">
        {[...groupSections(g), activityItem(g)].map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            className={({ isActive }) =>
              cn("flex h-12 items-center gap-3 rounded-full px-4 font-display text-[17px]", isActive ? "bg-pink font-semibold text-navy" : "font-medium text-white")
            }
          >
            {i.icon}
            {i.label}
          </NavLink>
        ))}
      </nav>
      <div aria-hidden="true" className="relative h-0.5 rounded-full bg-white/20" />
      <nav aria-label="Más" className="relative flex flex-col gap-0.5">
        {sidebarShortcuts(g).map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            className={({ isActive }) =>
              cn("flex h-[46px] items-center gap-3 rounded-full px-4 text-[15px] font-extrabold", isActive ? "bg-pink text-navy" : "text-white")
            }
          >
            {i.icon}
            {i.label}
          </NavLink>
        ))}
      </nav>
      {/* Fondo más oscuro que el mockup (blanco al 14 %): con texto blanco de 13–15 px no llegaba a 4,5:1 (T-36) */}
      {truco && (
        // C1: consejo de Seda mientras el grupo tenga menos de 3 conexiones
        <div className="relative mt-auto flex items-center gap-2 rounded-card bg-navy/30 py-2 pr-3.5 pl-1">
          <Seda pose="tejiendo" size={64} className="shrink-0" />
          <p className="m-0 text-[13px] leading-[1.4] font-semibold">
            <strong className="font-extrabold">Truco</strong> · Arrastra de un recuerdo a otro para unirlos con un hilo.
          </p>
        </div>
      )}
      <Link to="/ajustes" className={cn("relative flex items-center gap-2.5 rounded-card bg-navy/30 py-2 pr-3.5 pl-2 text-white", !truco && "mt-auto")}>
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-cream font-display text-[17px] font-semibold text-navy">
          <AvatarFace name={me.profile.displayName} src={me.profile.avatarUrl} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-extrabold">{me.profile.displayName}</span>
          <span className="text-[13px] font-semibold">Mi cuenta</span>
        </span>
        <ChevronRight size={20} strokeWidth={2.4} aria-hidden="true" />
      </Link>
    </aside>
  );
}

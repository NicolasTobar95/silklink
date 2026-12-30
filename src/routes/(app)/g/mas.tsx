import { useEffect } from "react";
import { ChevronRight } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { AvatarFace } from "@/components/ui/Avatar";
import { Blob } from "@/components/ui/Blob";
import { Seda } from "@/components/ui/Seda";
import { useInstallPrompt } from "@/components/pwa/InstallPromptProvider";
import { installShortcut, moreItems, type NavItem } from "@/components/shell/nav";
import { cn } from "@/lib/cn";
import { useGroup } from "./layout";

// F1 · Más (solo móvil). En escritorio todo esto está en la barra lateral: se redirige al mapa.
const escritorio = () => window.matchMedia("(min-width: 1024px)").matches;

export function Mas() {
  const { detail, me } = useGroup();
  const navigate = useNavigate();
  const g = detail.group.id;
  const { installed } = useInstallPrompt();

  useEffect(() => {
    if (escritorio()) navigate(`/g/${g}/mapa`, { replace: true });
  }, [g, navigate]);

  const filas: NavItem[] = !installed ? [...moreItems(g), installShortcut] : moreItems(g);

  return (
    <main className="relative overflow-hidden">
      <Blob tone="cream" shape={2} width={240} height={220} className="-top-[50px] -right-[70px]" />
      <div className="relative flex flex-col gap-3.5 px-3.5 pt-[18px]">
        <h1 className="mx-1.5 my-0 font-display text-[30px] font-semibold">Más</h1>
        <Link to="/ajustes" className="flex items-center gap-3.5 rounded-card bg-surface py-3 pr-[18px] pl-3 text-navy shadow-card">
          <span aria-hidden="true" className="flex size-[58px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-royal font-display text-2xl font-semibold text-white">
            <AvatarFace name={me.profile.displayName} src={me.profile.avatarUrl} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-display text-[19px] font-semibold">{me.profile.displayName}</span>
            <span className="text-sm font-bold text-ink-soft">Perfil, notificaciones y cuenta</span>
          </span>
          <ChevronRight size={22} strokeWidth={2.4} aria-hidden="true" />
        </Link>
        <nav aria-label="Más opciones" className="flex flex-col gap-2">
          {filas.map((i) => (
            <Link key={i.to} to={i.to} className="flex min-h-16 items-center gap-3.5 rounded-card bg-surface py-2 pr-[18px] pl-2.5 text-navy">
              <span aria-hidden="true" className={cn("flex size-[46px] shrink-0 items-center justify-center rounded-full", i.blob)}>
                {i.icon}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[17px] font-extrabold">{i.label}</span>
                <span className="text-[13px] font-bold text-ink-soft">{i.hint}</span>
              </span>
              <ChevronRight size={20} strokeWidth={2.4} aria-hidden="true" className="text-ink-soft" />
            </Link>
          ))}
        </nav>
        {/* Al pie, en el espacio que queda libre bajo la lista (decorativa) */}
        <div className="flex justify-center pt-2">
          <Seda pose="hamaca" size={150} />
        </div>
        <p className="m-0 text-center text-[13px] font-bold text-ink-soft">SilkLink · datos de pelis y series de TMDB, juegos de IGDB</p>
      </div>
    </main>
  );
}

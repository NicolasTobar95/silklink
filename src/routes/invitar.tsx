import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import type { InvitePreview } from "@shared/api";
import type { ErrorCode } from "@shared/errors";
import { Avatar } from "@/components/ui/Avatar";
import { Banner } from "@/components/ui/Banner";
import { Blob } from "@/components/ui/Blob";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { Seda } from "@/components/ui/Seda";
import { toast } from "@/components/ui/Toast";
import { groupKindLabel } from "@/features/grupos/queries";
import { api } from "@/lib/api";
import { ApiError, toUserMessage } from "@/lib/errors";
import { dayMonth } from "@/lib/fechas";
import { qk, queryClient } from "@/lib/query";
import { fetchMe } from "@/lib/session";

// B2 · Invitación (pantallas.md, R-CG-16..19, AC-CG-04, AC-CG-06). Pública: con o sin sesión.

/** Sin sesión no es un error aquí: devuelve null */
const meOrNull = () => fetchMe().catch((e: unknown) => (e instanceof ApiError && e.status === 401 ? null : Promise.reject(e)));

const boton = "flex h-14 items-center justify-center rounded-full font-display text-lg font-semibold";

export function Invitar() {
  const code = useParams().code ?? "";
  const navigate = useNavigate();
  // Clave propia: un null aquí no debe confundir al loader de sesión, que usa qk.me
  const me = useQuery({ queryKey: [...qk.me, "opcional"], queryFn: meOrNull });
  const preview = useQuery({
    queryKey: ["invitacion", code, me.data?.user.id ?? null],
    queryFn: () => api<InvitePreview>(`/api/invitaciones/${encodeURIComponent(code)}`),
    enabled: me.isFetched,
  });
  const [error, setError] = useState<string | null>(null);
  const [uniendo, setUniendo] = useState(false);

  const p = preview.data;
  if (!p || me.isPending) return <div className="min-h-dvh bg-pink" aria-busy="true" />;
  // Ya integrante: directo al grupo, sin consumir uso (R-CG-19)
  if (p.alreadyMember && p.groupId) return <Navigate to={`/g/${p.groupId}/mapa`} replace />;

  const next = `?next=${encodeURIComponent(`/invitar/${code}`)}`;

  async function unirme() {
    setError(null);
    setUniendo(true);
    try {
      const { groupId } = await api<{ groupId: string }>(`/api/invitaciones/${encodeURIComponent(code)}/aceptar`, { method: "POST" });
      await queryClient.invalidateQueries({ queryKey: qk.me });
      toast(`Te uniste a ${p?.groupName ?? "el grupo"}`);
      navigate(`/g/${groupId}/mapa`, { replace: true });
    } catch (err) {
      setError(toUserMessage(err));
      setUniendo(false);
    }
  }

  if (p.status !== "valid") {
    const motivo = toUserMessage(`invite_invalid:${p.status}` satisfies ErrorCode);
    return (
      <Fondo>
        <Seda pose="enredada" size={160} className="mt-16" />
        <h1 className="mt-6 mb-0 font-display text-[30px] leading-tight font-semibold">{motivo}</h1>
        <div className="mt-auto w-full pt-8 lg:mt-8">
          <Link to="/inicio" className={`${boton} bg-surface text-navy shadow-float`}>
            Ir al inicio
          </Link>
        </div>
      </Fondo>
    );
  }

  // Sin sesión no se muestran datos del grupo (R-CG-17)
  if (!me.data || !p.groupName) {
    return (
      <Fondo>
        <div className="mt-10 flex items-center">
          <Invitado />
        </div>
        <Seda pose="sobre" size={150} className="mt-3" />
        <h1 className="mt-4 mb-0 font-display text-[34px] leading-[1.1] font-semibold">
          Te invitaron a un grupo en <em className="font-accent font-normal text-coral">SilkLink</em>
        </h1>
        <div className="mt-auto flex w-full flex-col gap-2 pt-8 lg:mt-8">
          <Link to={`/registro${next}`} className={`${boton} bg-mustard text-navy shadow-primary`}>
            Crear cuenta
          </Link>
          <Link to={`/entrar${next}`} className="flex h-[50px] items-center justify-center text-base font-extrabold text-navy">
            Entrar
          </Link>
        </div>
      </Fondo>
    );
  }

  const palabras = p.groupName.trim().split(/\s+/);
  const ultima = palabras.pop();
  const n = p.memberCount ?? 0;
  return (
    <Fondo>
      <div className="mt-10 flex items-center">
        <Avatar name={p.inviterName ?? "?"} colorIndex={0} size={56} ring />
        <Invitado className="-ml-3.5" />
      </div>
      <Seda pose="sobre" size={150} className="mt-3" />
      <span className="mt-[18px] text-[17px] font-bold text-navy-2">{p.inviterName} te invitó a</span>
      <h1 className="mt-1.5 mb-0 font-display text-[40px] leading-[1.05] font-semibold break-words">
        {palabras.length > 0 && `${palabras.join(" ")} `}
        <em className="font-accent font-normal text-coral">{ultima}</em>
      </h1>
      <span className="mt-2.5 rounded-full bg-surface px-3.5 py-1.5 text-[15px] font-extrabold">
        {p.groupKind ? groupKindLabel(p.groupKind) : "Grupo"} · {n} {n === 1 ? "integrante" : "integrantes"}
      </span>
      <div className="mt-auto flex w-full flex-col gap-2 pt-8 lg:mt-8">
        {error && <Banner tone="error" className="text-left">{error}</Banner>}
        <Button onClick={unirme} loading={uniendo}>
          Unirme al grupo
        </Button>
        <Link to="/inicio" className="flex h-[50px] items-center justify-center text-base font-extrabold text-navy">
          Ahora no
        </Link>
        {p.expiresAt !== undefined && (
          <span className="text-sm font-semibold text-navy-2">
            Entraste como {me.data.profile.displayName} · vence el {dayMonth(p.expiresAt, me.data.profile.timezone)}
          </span>
        )}
      </div>
    </Fondo>
  );
}

/** Fondo pink; en escritorio, columna centrada de 480 px (B2) */
function Fondo({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-pink text-center">
      <Blob tone="lilac" shape={2} width={260} height={240} className="top-40 -left-20" />
      <Blob tone="cream" shape={1} width={280} height={250} className="top-[300px] -right-[100px]" />
      <main className="relative mx-auto flex w-full max-w-[480px] flex-1 flex-col items-center px-5 pt-[26px] pb-[22px] lg:justify-center lg:py-12">
        <Logo withName size={30} nameSize={20} />
        {children}
      </main>
    </div>
  );
}

/** Círculo punteado "?" que representa a la persona invitada */
function Invitado({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-14 items-center justify-center rounded-full border-4 border-dashed border-royal bg-surface font-display text-[22px] font-semibold ${className ?? ""}`}
    >
      ?
    </span>
  );
}

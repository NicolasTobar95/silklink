import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Outlet, redirect, useNavigate, useOutletContext, useParams, type LoaderFunctionArgs } from "react-router";
import type { GroupDetail, MeResponse } from "@shared/api";
import { BottomNav } from "@/components/shell/BottomNav";
import { InstallBanner } from "@/components/pwa/InstallBanner";
import { Sidebar } from "@/components/shell/Sidebar";
import { toast } from "@/components/ui/Toast";
import { useGroupSocket } from "@/features/grupos/hooks/useGroupSocket";
import type { GroupRealtime } from "@/features/grupos/realtime";
import { groupDetailQuery } from "@/features/grupos/queries";
import { ApiError } from "@/lib/errors";
import { qk, queryClient } from "@/lib/query";
import { fetchMe } from "@/lib/session";

// Espacio de un grupo (/g/:groupId/…): barra lateral en escritorio, barra inferior en móvil y socket del grupo.
// La sesión ya la validó requireSessionLoader; aquí solo la pertenencia (la API la vuelve a validar siempre).

const FUERA = "Ya no eres parte de este grupo.";
// Con id fijo: el loader, el efecto y las consultas que fallan a la vez muestran un solo aviso
const avisarFuera = () => toast(FUERA, { id: "fuera-del-grupo" });

export async function groupLoader({ params }: LoaderFunctionArgs) {
  try {
    await queryClient.ensureQueryData(groupDetailQuery(params.groupId ?? ""));
    return null;
  } catch (error) {
    if (error instanceof ApiError && error.code === "not_member") {
      avisarFuera();
      // /api/me guardado aún puede traer este grupo como el último: /inicio lo devolvería aquí
      queryClient.removeQueries({ queryKey: qk.me });
      throw redirect("/inicio");
    }
    throw error;
  }
}

type GroupContext = { detail: GroupDetail; me: MeResponse; realtime: GroupRealtime };

/** Datos del grupo y de la persona para las páginas hijas */
export const useGroup = () => useOutletContext<GroupContext>();

export function GroupLayout() {
  const groupId = useParams().groupId ?? "";
  const navigate = useNavigate();
  const detail = useQuery(groupDetailQuery(groupId));
  const me = useQuery({ queryKey: qk.me, queryFn: fetchMe });
  const realtime = useGroupSocket(groupId);

  // Lo sacaron, salió o se archivó el grupo mientras miraba (el socket invalida estos datos)
  const perdioAcceso = detail.error instanceof ApiError && detail.error.code === "not_member";
  useEffect(() => {
    if (!perdioAcceso) return;
    avisarFuera();
    queryClient.removeQueries({ queryKey: qk.group(groupId) });
    queryClient.removeQueries({ queryKey: qk.me });
    navigate("/inicio", { replace: true });
  }, [perdioAcceso, groupId, navigate]);

  if (!detail.data || !me.data) return <div className="min-h-dvh bg-sky" aria-busy="true" />;
  const context: GroupContext = { detail: detail.data, me: me.data, realtime };

  return (
    <div className="min-h-dvh bg-sky lg:flex">
      <Sidebar detail={detail.data} me={me.data} />
      {/* 100 px libres sobre la barra inferior en móvil (errores comunes 57) */}
      <div className="min-w-0 flex-1 pb-[calc(100px+env(safe-area-inset-bottom))] lg:pb-0">
        <InstallBanner className="px-3.5 pt-3.5 lg:px-8 lg:pt-[26px]" />
        <Outlet context={context} />
      </div>
      <BottomNav groupId={groupId} />
    </div>
  );
}

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Plus } from "lucide-react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate, useParams } from "react-router";
import { GroupSwitcher } from "@/components/shell/GroupSwitcher";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/Toast";
import { ConfirmDialog } from "@/features/grupos/components/ConfirmDialog";
import { PlanForm, type PlanFormValues } from "@/features/planes/components/PlanForm";
import { PlanTicket } from "@/features/planes/components/PlanTicket";
import { SeHizo } from "@/features/planes/components/SeHizo";
import { partir, plansQuery, useConvertPlan, useCreatePlan, useUpdatePlan, type Plan } from "@/features/planes/planes";
import { cn } from "@/lib/cn";
import { toUserMessage } from "@/lib/errors";
import { useDesktop } from "@/lib/useDesktop";
import { useNow } from "@/lib/useNow";
import { useGroup } from "./layout";

// E1 · Planes y E2 · Nuevo / editar plan (pantallas.md, spec 04). Rutas: /planes, /planes/nuevo y /planes/:planId.
// Móvil: el formulario ocupa la pantalla; escritorio: lista a la izquierda y el plan (o el nuevo) a la derecha.

export function Planes() {
  const { groupId = "", planId } = useParams();
  const nuevo = useLocation().pathname.endsWith("/planes/nuevo");
  const { detail, me } = useGroup();
  const desktop = useDesktop();
  const navigate = useNavigate();
  const tz = me.profile.timezone;
  const base = `/g/${groupId}/planes`;
  const q = useQuery(plansQuery(groupId));
  const crear = useCreatePlan(groupId);
  const editar = useUpdatePlan(groupId);
  const convertir = useConvertPlan(groupId, tz);
  const [verPasados, setVerPasados] = useState(false);
  const [confirmar, setConfirmar] = useState<{ tipo: "cancelar" | "papelera"; plan: Plan } | null>(null);

  const plans = q.data?.plans ?? [];
  const now = useNow();
  const { seHizo, proximos, pasados } = partir(plans, now);
  const seleccionado = planId ? plans.find((p) => p.id === planId) : undefined;
  // Escritorio sin nada elegido: el primer próximo; sin planes, solo el estado vacío
  const enPanel: Plan | null | undefined = nuevo ? null : (seleccionado ?? (desktop && !planId ? proximos[0] : undefined));
  const nombre = (userId: string | null) => detail.members.find((m) => m.userId === userId)?.displayName ?? null;

  function guardar(v: PlanFormValues) {
    const opciones = {
      onSuccess: () => {
        toast(nuevo ? "Plan guardado" : "Cambios guardados");
        if (!desktop) navigate(base);
      },
      onError: (err: unknown) => toast(toUserMessage(err)),
    };
    if (enPanel === null || enPanel === undefined) {
      crear.mutate(v, {
        ...opciones,
        onSuccess: ({ planId: id }) => {
          toast("Plan guardado");
          navigate(desktop ? `${base}/${id}` : base);
        },
      });
    } else editar.mutate({ id: enPanel.id, body: v }, opciones);
  }

  function aRecuerdo(plan: Plan) {
    convertir.mutate(plan, {
      // R-PN-06: se abre el recuerdo para agregar fotos
      onSuccess: (memoryId) => navigate(`/g/${groupId}/mapa?r=${memoryId}`),
      onError: (err) => toast(toUserMessage(err)),
    });
  }

  const estado = (plan: Plan, status: "done" | "cancelled") =>
    editar.mutate({ id: plan.id, body: { status } }, { onSuccess: () => toast(status === "done" ? "Marcado como hecho" : "Marcado como que no se hizo"), onError: (e) => toast(toUserMessage(e)) });

  const formulario = enPanel !== undefined && (
    <PlanForm
      key={enPanel?.id ?? "nuevo"}
      groupId={groupId}
      plan={enPanel}
      tz={tz}
      autor={enPanel ? nombre(enPanel.createdBy) : null}
      desktop={desktop}
      seda={!(desktop && q.isSuccess && plans.length === 0)}
      guardando={crear.isPending || editar.isPending}
      onGuardar={guardar}
      onCancelar={() => navigate(base)}
      onCancelarPlan={() => enPanel && setConfirmar({ tipo: "cancelar", plan: enPanel })}
      onPapelera={() => enPanel && setConfirmar({ tipo: "papelera", plan: enPanel })}
    />
  );

  const dialogo = confirmar && (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && setConfirmar(null)}
      title={
        confirmar.tipo === "papelera" ? (
          <>
            ¿Enviar <em className="font-accent font-normal text-coral">{confirmar.plan.title}</em> a la papelera?
          </>
        ) : (
          <>
            ¿Cancelar <em className="font-accent font-normal text-coral">{confirmar.plan.title}</em>?
          </>
        )
      }
      description={confirmar.tipo === "papelera" ? "Lo puedes recuperar cuando quieras." : "Nadie va a recibir más recordatorios de este plan."}
      confirmLabel={confirmar.tipo === "papelera" ? "Enviar a la papelera" : "Cancelar plan"}
      onConfirm={async () => {
        const { plan, tipo } = confirmar;
        await editar.mutateAsync({ id: plan.id, body: tipo === "papelera" ? { deleted: true } : { status: "cancelled" } });
        toast(tipo === "papelera" ? "Plan enviado a la papelera" : "Plan cancelado");
        navigate(base);
      }}
    />
  );

  // Móvil con un plan o uno nuevo abierto: pantalla completa sobre la barra inferior
  if (!desktop && formulario) {
    return (
      <>
        {createPortal(<div className="fixed inset-0 z-40 overflow-y-auto bg-sky">{formulario}</div>, document.body)}
        {dialogo}
      </>
    );
  }

  const vacio = q.isSuccess && plans.length === 0;
  const nuevoPlan = (
    <Button size="lg" icon={<Plus size={20} strokeWidth={2.8} aria-hidden="true" />} onClick={() => navigate(`${base}/nuevo`)}>
      Nuevo plan
    </Button>
  );

  const lista = (
    <div className="flex min-h-0 min-w-0 flex-col gap-3 lg:gap-3.5 lg:overflow-auto lg:py-6 lg:pr-6 lg:pl-7">
      <div className="lg:hidden">
        <GroupSwitcher detail={detail} groups={me.groups} variant="mobile" />
      </div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="m-0 px-1 font-display text-[30px] leading-tight font-semibold lg:px-0 lg:text-[32px]">
          Lo que <em className="font-accent font-normal text-coral">viene</em>
        </h1>
        {!vacio && <div className="hidden lg:block">{nuevoPlan}</div>}
      </div>

      {q.isPending && (
        <div className="flex flex-col gap-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[104px] rounded-[28px] bg-surface/60" />
          ))}
        </div>
      )}
      {q.isError && (
        <Banner tone="error" action={<Button size="sm" variant="secondary" onClick={() => void q.refetch()}>Reintentar</Button>}>
          {toUserMessage(q.error)}
        </Banner>
      )}
      {vacio && (
        <EmptyState pose="picnic" size={300} title="Todavía no hay planes" action={nuevoPlan}>
          ¿Inventamos uno?
        </EmptyState>
      )}

      {seHizo.map((p) => (
        <SeHizo
          key={p.id}
          plan={p}
          tz={tz}
          ocupado={convertir.isPending || editar.isPending}
          onConvertir={() => aRecuerdo(p)}
          onHecho={() => estado(p, "done")}
          onNoSeHizo={() => estado(p, "cancelled")}
        />
      ))}

      {proximos.length > 0 && (
        <>
          <h2 className="m-0 mx-1.5 mt-1 font-display text-xl font-semibold">Próximos</h2>
          <ul className="m-0 flex flex-col gap-3 p-0">
            {proximos.map((p, i) => (
              <PlanTicket key={p.id} plan={p} tz={tz} index={i} to={`${base}/${p.id}`} current={desktop && enPanel?.id === p.id} />
            ))}
          </ul>
        </>
      )}

      {pasados.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={verPasados}
            onClick={() => setVerPasados((v) => !v)}
            className="mx-1.5 mt-1 flex min-h-11 cursor-pointer items-center gap-2 self-start font-display text-xl font-semibold text-navy"
          >
            Pasados
            <ChevronDown size={20} strokeWidth={2.6} aria-hidden="true" className={cn("transition-transform", verPasados && "rotate-180")} />
          </button>
          {verPasados && (
            <ul className="m-0 flex flex-col gap-3 p-0">
              {pasados.map((p, i) => (
                <PlanTicket
                  key={p.id}
                  plan={p}
                  tz={tz}
                  index={i}
                  to={`${base}/${p.id}`}
                  current={desktop && enPanel?.id === p.id}
                  atenuado
                  resultado={<Resultado plan={p} />}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );

  return (
    <main className={cn("mx-auto max-w-3xl px-3.5 pt-3.5 pb-[calc(84px+env(safe-area-inset-bottom))]", "lg:grid lg:h-dvh lg:max-w-none lg:p-0", !vacio && "lg:grid-cols-2")}>
      {lista}
      {desktop && formulario && <div className="flex min-h-0 py-3.5 pr-3.5">{formulario}</div>}
      {!vacio && (
        <div className="fixed right-3.5 bottom-[calc(108px+env(safe-area-inset-bottom))] z-20 lg:hidden">
          <Button size="lg" icon={<Plus size={20} strokeWidth={2.8} aria-hidden="true" />} onClick={() => navigate(`${base}/nuevo`)}>
            Nuevo plan
          </Button>
        </div>
      )}
      {dialogo}
    </main>
  );
}

/** Resultado de un plan pasado (E1): "Hecho", "Se convirtió en recuerdo" (con link) o "No se hizo" */
function Resultado({ plan }: { plan: Plan }) {
  const clase = "text-[13px] font-extrabold";
  if (plan.status === "cancelled") return <span className={`${clase} text-ink-soft`}>No se hizo</span>;
  // El ticket ya es un link: "Ver el recuerdo" está en el detalle del plan (R-PN-07)
  if (plan.memoryId) return <span className={`${clase} text-success`}>Se convirtió en recuerdo</span>;
  return <span className={`${clase} text-success`}>Hecho</span>;
}

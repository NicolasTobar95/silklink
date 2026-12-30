import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bell, MoreHorizontal, Trash2 } from "lucide-react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Link } from "react-router";
import { cityOf, localDate, localTime, localToUtc } from "@shared/fechas";
import { DEFAULT_OFFSETS, REMINDER_OFFSETS, type ReminderOffset } from "@shared/schemas/planes";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { IconButton } from "@/components/ui/IconButton";
import { Poster } from "@/components/ui/Poster";
import { Seda } from "@/components/ui/Seda";
import { TextArea } from "@/components/ui/TextArea";
import { TextField } from "@/components/ui/TextField";
import { statusLabel } from "@/features/catalogo/estados";
import type { GroupItem } from "@/features/catalogo/queries";
import { groupItemsQuery } from "@/features/mapa/queries";
import { useDevicePush } from "@/features/push/useDevicePush";
import { cn } from "@/lib/cn";
import { OFFSET_LABEL, type Plan } from "../planes";

// E2 · Nuevo / editar plan (pantallas.md). Día y hora en la zona del perfil → UTC con localToUtc (R-PN-02).

export type PlanFormValues = {
  title: string;
  startsAt: number;
  groupItemId: string | null;
  notes: string | null;
  reminderOffsets: ReminderOffset[];
};

type Errores = Partial<Record<"title" | "fecha" | "offsets", string>>;

const DIA = 24 * 60 * 60_000;

/** Un plan nuevo arranca mañana a las 21:00 (hora local) con 1 día y 1 hora de aviso (D-07) */
function inicial(plan: Plan | null, tz: string) {
  if (plan) {
    return {
      title: plan.title,
      dia: localDate(plan.startsAt, tz),
      hora: localTime(plan.startsAt, tz),
      groupItemId: plan.groupItemId,
      itemTitle: plan.item?.title ?? null,
      notes: plan.notes ?? "",
      offsets: plan.reminderOffsets.filter((o): o is ReminderOffset => (REMINDER_OFFSETS as readonly number[]).includes(o)),
    };
  }
  return { title: "", dia: localDate(Date.now() + DIA, tz), hora: "21:00", groupItemId: null, itemTitle: null, notes: "", offsets: DEFAULT_OFFSETS };
}

export function PlanForm({
  groupId,
  plan,
  tz,
  autor,
  desktop,
  guardando,
  onGuardar,
  onCancelar,
  onCancelarPlan,
  onPapelera,
  seda = true,
}: {
  groupId: string;
  /** null = plan nuevo */
  plan: Plan | null;
  tz: string;
  /** "Lo propuso {nombre}" (escritorio, edición) */
  autor: string | null;
  desktop: boolean;
  guardando: boolean;
  onGuardar: (v: PlanFormValues) => void;
  /** Móvil: volver a la lista sin guardar */
  onCancelar: () => void;
  onCancelarPlan: () => void;
  /** Seda con mochila en un plan nuevo; no va si la pantalla ya muestra otra Seda (máximo una, sistema-visual §8) */
  seda?: boolean;
  onPapelera: () => void;
}) {
  const [v, setV] = useState(() => inicial(plan, tz));
  const [errores, setErrores] = useState<Errores>({});
  const [eligiendo, setEligiendo] = useState(false);
  const push = useDevicePush();
  const nuevo = plan === null;
  const formId = `plan-${plan?.id ?? "nuevo"}`;

  function enviar(e: FormEvent) {
    e.preventDefault();
    const title = v.title.trim();
    const err: Errores = {};
    if (!title) err.title = "Escribe qué van a hacer.";
    else if (title.length > 80) err.title = "Máximo 80 caracteres.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.dia) || !/^\d{2}:\d{2}$/.test(v.hora)) err.fecha = "Elige el día y la hora.";
    if (v.offsets.length === 0) err.offsets = "Elige al menos un recordatorio.";
    setErrores(err);
    if (Object.keys(err).length > 0) return;
    onGuardar({
      title,
      startsAt: localToUtc(v.dia, v.hora, tz),
      groupItemId: v.groupItemId,
      notes: v.notes.trim() ? v.notes.trim() : null,
      reminderOffsets: v.offsets,
    });
  }

  const toggle = (o: ReminderOffset) => setV((s) => ({ ...s, offsets: s.offsets.includes(o) ? s.offsets.filter((x) => x !== o) : [...s.offsets, o] }));

  const avisoPush =
    push.estado === "on" ? (
      <div className="flex items-center gap-2.5 rounded-[20px] bg-mint px-4 py-3 text-sm font-extrabold text-success">
        <Bell size={18} strokeWidth={2.6} aria-hidden="true" />
        Notificaciones activas en este dispositivo
      </div>
    ) : push.estado === "off" || push.estado === "ios-needs-install" ? (
      <Banner
        tone="warning"
        action={
          push.estado === "ios-needs-install" ? (
            <Link to="/instalar" className="inline-flex h-11 items-center rounded-full bg-mustard px-4 font-display text-[15px] text-navy">
              Activar
            </Link>
          ) : (
            <Button size="sm" loading={push.ocupado} onClick={() => void push.activar()}>
              Activar
            </Button>
          )
        }
      >
        Activa las notificaciones para recibir los recordatorios.
      </Banner>
    ) : null;

  const papelera = !nuevo && (
    <Menu.Root>
      <Menu.Trigger asChild>
        <IconButton aria-label="Más acciones" icon={<MoreHorizontal size={22} strokeWidth={2.6} aria-hidden="true" />} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={8} className="z-50 min-w-56 rounded-input bg-surface p-1.5 shadow-dialog">
          <Menu.Item
            onSelect={onPapelera}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[14px] px-3.5 text-base font-bold text-coral-dark outline-none data-highlighted:bg-sky"
          >
            <Trash2 size={18} strokeWidth={2.4} aria-hidden="true" />
            Enviar a la papelera
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );

  const campos = (
    <form id={formId} noValidate onSubmit={enviar} className="flex flex-col gap-4">
      <TextField
        label="¿Qué van a hacer?"
        value={v.title}
        maxLength={80}
        onChange={(e) => setV((s) => ({ ...s, title: e.target.value }))}
        error={errores.title}
        onSurface={desktop}
        autoFocus={nuevo && !desktop}
      />
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2.5 lg:gap-3">
          <TextField label="Día" type="date" value={v.dia} onChange={(e) => setV((s) => ({ ...s, dia: e.target.value }))} onSurface={desktop} required />
          <TextField label="Hora" type="time" value={v.hora} onChange={(e) => setV((s) => ({ ...s, hora: e.target.value }))} onSurface={desktop} required />
        </div>
        <span className={cn("text-[13px] font-bold lg:text-sm", errores.fecha ? "text-coral-dark" : "text-ink-soft")}>
          {errores.fecha ?? `Hora de ${cityOf(tz)}. Cada uno la ve en su zona horaria.`}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-[15px] font-extrabold">
          De la lista del grupo <span className="font-semibold text-ink-soft">(opcional)</span>
        </span>
        {v.groupItemId ? (
          <div className={cn("flex items-center gap-3 rounded-3xl p-2", desktop ? "bg-cream" : "bg-surface")}>
            <Poster title={v.itemTitle ?? ""} src={plan?.groupItemId === v.groupItemId ? (plan.item?.imageUrl ?? null) : null} width={44} height={64} className="rounded-[14px]" />
            <span className="min-w-0 grow truncate font-display text-[17px] font-semibold">{v.itemTitle}</span>
            <button type="button" className="h-11 cursor-pointer rounded-full bg-sky px-3.5 text-sm font-extrabold text-navy" onClick={() => setEligiendo(true)}>
              Cambiar
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={cn("h-14 cursor-pointer rounded-input border-2 border-dashed border-dash px-4 text-left text-base font-bold text-ink-soft", desktop ? "bg-sky" : "bg-surface")}
            onClick={() => setEligiendo(true)}
          >
            Elegir de la lista
          </button>
        )}
      </div>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0" aria-describedby={errores.offsets ? `${formId}-offsets` : undefined}>
        <legend className="mb-2 text-[15px] font-extrabold">Recordarles</legend>
        <div className="flex flex-wrap gap-2">
          {REMINDER_OFFSETS.map((o) => {
            const on = v.offsets.includes(o);
            return (
              <label
                key={o}
                className={cn(
                  "relative flex h-11 cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-extrabold text-navy has-focus-visible:outline-3 has-focus-visible:outline-royal",
                  on ? "bg-pink" : desktop ? "bg-sky" : "bg-surface",
                )}
              >
                <input type="checkbox" className="absolute opacity-0" checked={on} onChange={() => toggle(o)} />
                {on && <span aria-hidden="true">✓</span>}
                {OFFSET_LABEL[o]}
              </label>
            );
          })}
        </div>
        {errores.offsets && (
          <span id={`${formId}-offsets`} className="text-sm font-bold text-coral-dark">
            {errores.offsets}
          </span>
        )}
      </fieldset>
      <TextArea label="Notas" optional rows={2} maxLength={2000} value={v.notes} onChange={(e) => setV((s) => ({ ...s, notes: e.target.value }))} onSurface={desktop} />
      {avisoPush}
      <ElegirItem
        groupId={groupId}
        open={eligiendo}
        onOpenChange={setEligiendo}
        actual={v.groupItemId}
        onElegir={(item) => {
          setV((s) => ({ ...s, groupItemId: item?.id ?? null, itemTitle: item?.item.title ?? null }));
          setEligiendo(false);
        }}
      />
    </form>
  );

  const cancelarPlan = plan?.status === "scheduled" && (
    <Button variant="danger-soft" size="lg" onClick={onCancelarPlan} disabled={guardando}>
      Cancelar plan
    </Button>
  );

  if (desktop) {
    return (
      <section aria-labelledby={`${formId}-titulo`} className="flex min-h-0 flex-col gap-[18px] overflow-auto rounded-[36px] bg-surface px-7 py-[26px] shadow-dialog">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            {autor && <span className="text-sm font-bold text-ink-soft">Lo propuso {autor}</span>}
            <h2 id={`${formId}-titulo`} className="m-0 font-display text-[30px] leading-tight font-semibold break-words">
              {nuevo ? "Nuevo plan" : plan.title}
            </h2>
          </div>
          {papelera}
          {nuevo && seda && <Seda pose="mochila" size={72} className="-my-2" />}
        </div>
        <Recuerdo plan={plan} groupId={groupId} />
        {campos}
        <div className="mt-auto flex justify-between gap-2.5">
          {cancelarPlan || <span />}
          <Button type="submit" form={formId} size="lg" loading={guardando}>
            {nuevo ? "Guardar" : "Guardar cambios"}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-sky">
      <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center px-3.5 py-3">
        <button type="button" className="h-[46px] cursor-pointer justify-self-start px-3 text-base font-extrabold text-navy" onClick={onCancelar}>
          Cancelar
        </button>
        <h1 className="m-0 font-display text-xl font-semibold">{nuevo ? "Nuevo plan" : "Editar plan"}</h1>
        <div className="flex items-center gap-1 justify-self-end">
          <Button type="submit" form={formId} size="sm" loading={guardando}>
            Guardar
          </Button>
        </div>
      </header>
      <div className="flex flex-col gap-4 px-4 pt-1.5 pb-8">
        {!nuevo && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-bold text-ink-soft">{autor ? `Lo propuso ${autor}` : ""}</span>
            {papelera}
          </div>
        )}
        <Recuerdo plan={plan} groupId={groupId} />
        {campos}
        {cancelarPlan}
        {nuevo && seda && <Seda pose="mochila" size={120} className="self-center" />}
      </div>
    </div>
  );
}

/** Plan hecho con recuerdo: acceso directo (R-PN-07) */
function Recuerdo({ plan, groupId }: { plan: Plan | null; groupId: string }): ReactNode {
  if (!plan?.memoryId) return null;
  if (!plan.memoryActive) return <Banner tone="warning">El recuerdo de este plan está en la papelera.</Banner>;
  return (
    <Banner
      tone="success"
      action={
        <Link to={`/g/${groupId}/mapa?r=${plan.memoryId}`} className="inline-flex h-11 items-center rounded-full bg-surface px-4 text-sm font-extrabold text-success">
          Ver el recuerdo
        </Link>
      }
    >
      Se convirtió en recuerdo.
    </Banner>
  );
}

/** Selector de item de la lista del grupo (E2 "De la lista del grupo") */
function ElegirItem({
  groupId,
  open,
  onOpenChange,
  actual,
  onElegir,
}: {
  groupId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  actual: string | null;
  onElegir: (item: GroupItem | null) => void;
}) {
  const [q, setQ] = useState("");
  const lista = useQuery({ ...groupItemsQuery(groupId), enabled: open });
  const filtrados = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (lista.data?.items ?? []).filter((i) => !t || i.item.title.toLowerCase().includes(t)).slice(0, 60);
  }, [lista.data, q]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="De la lista del grupo" width="sm">
      <div className="flex flex-col gap-3">
        <TextField label="Buscar en la lista" hideLabel placeholder="Buscar en la lista" value={q} onChange={(e) => setQ(e.target.value)} onSurface />
        {lista.isPending ? (
          <div className="h-40 rounded-input bg-sky" aria-busy="true" />
        ) : filtrados.length === 0 ? (
          <p className="m-0 text-base text-navy-2">{q ? "No hay nada con ese nombre en la lista." : "La lista del grupo está vacía."}</p>
        ) : (
          <ul className="m-0 flex max-h-[50dvh] flex-col gap-1 overflow-y-auto p-0">
            {filtrados.map((i) => (
              <li key={i.id} className="list-none">
                <button
                  type="button"
                  aria-pressed={i.id === actual}
                  onClick={() => onElegir(i)}
                  className={cn("flex w-full cursor-pointer items-center gap-3 rounded-[18px] p-1.5 text-left hover:bg-sky", i.id === actual && "bg-pink")}
                >
                  <Poster title={i.item.title} src={i.customImageUrl ?? i.item.imageUrl} width={36} height={52} className="rounded-[10px]" />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-display text-base font-semibold">{i.item.title}</span>
                    <span className="text-sm font-bold text-ink-soft">
                      {[i.item.year, statusLabel(i.status, i.item.mediaType)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {actual && (
          <Button variant="secondary" size="md" onSurface onClick={() => onElegir(null)}>
            Sin item
          </Button>
        )}
      </div>
    </Dialog>
  );
}

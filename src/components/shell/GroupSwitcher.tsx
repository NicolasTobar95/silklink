import { useState, type ReactNode } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, KeyRound, Plus } from "lucide-react";
import { useNavigate } from "react-router";
import type { GroupDetail, MeResponse } from "@shared/api";
import { AvatarStack } from "@/components/ui/Avatar";
import { Dialog } from "@/components/ui/Dialog";
import { Sheet } from "@/components/ui/Sheet";
import { CreateGroupForm } from "@/features/grupos/components/CreateGroupForm";
import { JoinCodeForm } from "@/features/grupos/components/JoinCodeForm";
import { groupKindLabel, saveLastGroup } from "@/features/grupos/queries";
import { cn } from "@/lib/cn";

// sistema visual §7.8. Móvil: píldora que abre una hoja inferior. Escritorio: tarjeta en la barra lateral
// con menú desplegable. Los grupos vienen de /api/me ya ordenados por actividad (R-CG-12).

type Props = { detail: GroupDetail; groups: MeResponse["groups"]; variant: "mobile" | "sidebar" };

// Crear grupo y unirse con código: los mismos formularios de /inicio (B1), en un diálogo
type Accion = "crear" | "codigo";
const ACCIONES: { value: Accion; label: string; icon: ReactNode }[] = [
  { value: "crear", label: "Crear grupo", icon: <Plus size={20} strokeWidth={2.4} aria-hidden="true" /> },
  { value: "codigo", label: "Tengo un código", icon: <KeyRound size={20} strokeWidth={2.4} aria-hidden="true" /> },
];

export function GroupSwitcher({ detail, groups, variant }: Props) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [accion, setAccion] = useState<Accion | null>(null);
  const abrir = (a: Accion) => {
    setOpen(false);
    setAccion(a);
  };
  const dialogo = (
    <Dialog
      open={accion !== null}
      onOpenChange={(o) => !o && setAccion(null)}
      title={accion === "codigo" ? "Tengo un código" : "Crear un grupo"}
      description={accion === "codigo" ? "Si te mandaron un link, ábrelo y entras directo." : undefined}
      width="sm"
    >
      {accion === "codigo" ? <JoinCodeForm large /> : <CreateGroupForm />}
    </Dialog>
  );
  const { group, members } = detail;
  const people = members.map((m, i) => ({ id: m.userId, name: m.displayName, colorIndex: i, src: m.avatarUrl, deactivated: m.deactivated }));

  const elegir = (id: string) => {
    setOpen(false);
    if (id === group.id) return;
    void saveLastGroup(id);
    navigate(`/g/${id}/mapa`);
  };

  const trigger = (
    <button
      type="button"
      className={cn(
        "relative flex min-w-0 items-center gap-3 bg-surface text-left text-navy cursor-pointer",
        variant === "mobile" ? "h-[54px] rounded-full py-2 pr-4 pl-2 shadow-float" : "w-full rounded-card py-2.5 pr-3.5 pl-2.5",
      )}
    >
      {/* Sin aria-label: el nombre accesible debe incluir el texto visible (WCAG 2.5.3) */}
      <span className="sr-only">Cambiar de grupo. Grupo actual:</span>
      <AvatarStack people={people} size={38} max={3} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn("truncate font-display font-semibold", variant === "mobile" ? "text-lg" : "text-[17px]")}>{group.name}</span>
        {variant === "sidebar" && <span className="text-[13px] font-bold text-ink-soft">{groupKindLabel(group.kind)}</span>}
      </span>
      <ChevronDown size={20} strokeWidth={2.4} aria-hidden="true" className="shrink-0" />
    </button>
  );

  if (variant === "mobile") {
    return (
      <>
        <Sheet open={open} onOpenChange={setOpen} trigger={trigger} title="Tus grupos">
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {groups.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  onClick={() => elegir(g.id)}
                  aria-current={g.id === group.id ? "true" : undefined}
                  className={cn(
                    "flex min-h-14 w-full items-center gap-3 rounded-input px-4 text-left text-navy cursor-pointer",
                    g.id === group.id ? "bg-pink" : "bg-sky",
                  )}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-display text-[17px] font-semibold">{g.name}</span>
                    <span className="text-[13px] font-bold text-ink-soft">{groupKindLabel(g.kind)}</span>
                  </span>
                  {g.id === group.id && <Check size={20} strokeWidth={2.6} aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-col gap-1 border-t-2 border-sky pt-3">
            {ACCIONES.map((a) => (
              <button
                key={a.value}
                type="button"
                onClick={() => abrir(a.value)}
                className="flex min-h-12 items-center gap-3 rounded-input px-4 text-left font-extrabold text-royal cursor-pointer"
              >
                {a.icon}
                {a.label}
              </button>
            ))}
          </div>
        </Sheet>
        {dialogo}
      </>
    );
  }

  return (
    <>
      <Menu.Root open={open} onOpenChange={setOpen}>
        <Menu.Trigger asChild>{trigger}</Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            align="start"
            sideOffset={8}
            className="z-50 w-[262px] rounded-card bg-surface p-2 text-navy shadow-dialog outline-none"
          >
            <Menu.Label className="px-3 pt-1 pb-2 text-[13px] font-extrabold text-ink-soft">Tus grupos</Menu.Label>
            {groups.map((g) => (
              <Menu.Item
                key={g.id}
                onSelect={() => elegir(g.id)}
                className={cn(
                  "flex min-h-12 items-center gap-3 rounded-input px-3 outline-none cursor-pointer data-[highlighted]:bg-sky",
                  g.id === group.id && "bg-pink data-[highlighted]:bg-pink",
                )}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-display text-base font-semibold">{g.name}</span>
                  <span className="text-[13px] font-bold text-ink-soft">{groupKindLabel(g.kind)}</span>
                </span>
                {g.id === group.id && <Check size={18} strokeWidth={2.6} aria-label="Grupo actual" />}
              </Menu.Item>
            ))}
            <Menu.Separator className="mx-2 my-2 h-0.5 bg-sky" />
            {ACCIONES.map((a) => (
              <Menu.Item
                key={a.value}
                onSelect={() => abrir(a.value)}
                className="flex min-h-11 items-center gap-3 rounded-input px-3 font-extrabold text-royal outline-none cursor-pointer data-[highlighted]:bg-sky"
              >
                {a.icon}
                {a.label}
              </Menu.Item>
            ))}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      {dialogo}
    </>
  );
}

import type { ReactNode } from "react";
import { CalendarDays, Camera, Clapperboard, Image, Link2, Users } from "lucide-react";
import { Link } from "react-router";
import type { GroupDetail } from "@shared/api";
import { Avatar } from "@/components/ui/Avatar";
import { horaActividad, porDia } from "../actividad";
import { destino, textoActividad, type Actividad } from "../textos";

// Filas de actividad agrupadas por día (pantallas.md F6, mockup ActividadMovilB): avatar, "**Nombre** acción
// **objeto**" y hora. La fila es un enlace solo si el elemento sigue activo.

// Color e ícono por tipo de acción, en una insignia sobre el avatar (propuesta-color-y-seda.md, punto 1)
const ic = (Cmp: typeof Image) => <Cmp size={12} strokeWidth={2.8} />;
const TIPO: Record<string, { bg: string; icon: ReactNode }> = {
  memory: { bg: "bg-lilac", icon: ic(Image) },
  photo: { bg: "bg-lilac", icon: ic(Camera) },
  edge: { bg: "bg-pink", icon: ic(Link2) },
  group_item: { bg: "bg-cream", icon: ic(Clapperboard) },
  plan: { bg: "bg-mint", icon: ic(CalendarDays) },
  member: { bg: "bg-blue-tint", icon: ic(Users) },
};

type Props = {
  rows: Actividad[];
  groupId: string;
  members: GroupDetail["members"];
  tz: string;
  now: number;
  /** Con tarjeta blanca por día (pantalla propia) o sin ella (columna de la papelera) */
  card?: boolean;
};

export function ActividadLista({ rows, groupId, members, tz, now, card = true }: Props) {
  const visibles = rows.flatMap((r) => {
    const t = textoActividad(r);
    return t ? [{ ...r, texto: t }] : [];
  });
  const color = (userId: string | undefined) => {
    const i = members.findIndex((m) => m.userId === userId);
    return i === -1 ? 7 : i;
  };
  return (
    <>
      {porDia(visibles, tz, now).map((d) => (
        <section key={d.key} aria-label={d.label} className="flex flex-col gap-1">
          <h2 className="mx-1 mt-2 mb-0.5 self-start rounded-full bg-pink px-3.5 py-0.5 font-display text-base font-semibold">{d.label}</h2>
          <ul className={card ? "m-0 flex list-none flex-col gap-0.5 rounded-[28px] bg-surface p-2" : "m-0 flex list-none flex-col gap-0.5 p-0"}>
            {d.items.map((r) => {
              const nombre = r.actor?.displayName ?? "Alguien";
              const to = destino(r, groupId);
              const tipo = TIPO[r.action.split(".")[0] ?? ""];
              const contenido = (
                <>
                  {/* El nombre ya está en el texto: el avatar es decorativo para el lector de pantalla */}
                  <span aria-hidden="true" className="relative flex">
                    <Avatar name={nombre} colorIndex={color(r.actor?.userId)} size={40} />
                    {tipo && (
                      <span className={`absolute -right-1 -bottom-1 flex size-[22px] items-center justify-center rounded-full text-navy ring-2 ring-surface ${tipo.bg}`}>
                        {tipo.icon}
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1 text-[15px] leading-[1.35] font-semibold break-words">
                    <strong className="font-extrabold">{nombre}</strong> {r.texto.what}
                    {r.texto.target && (
                      <>
                        {" "}
                        <strong className="font-extrabold">{r.texto.target}</strong>
                      </>
                    )}
                  </span>
                  <time dateTime={new Date(r.createdAt).toISOString()} className="shrink-0 text-[13px] font-bold whitespace-nowrap text-ink-soft">
                    {horaActividad(r.createdAt, tz, now)}
                  </time>
                </>
              );
              const clase = "flex min-h-14 items-center gap-3 rounded-[20px] p-2 text-navy";
              return (
                <li key={r.id}>
                  {to ? (
                    <Link to={to} className={`${clase} no-underline hover:bg-tint`}>
                      {contenido}
                    </Link>
                  ) : (
                    <div className={clase}>{contenido}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

/** Cuántas filas se pueden mostrar (las acciones sin texto se ocultan) */
export const visiblesCount = (rows: Actividad[]) => rows.filter((r) => textoActividad(r) !== null).length;

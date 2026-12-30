import type { GroupDetail } from "@shared/api";
import { Avatar, AvatarStack } from "@/components/ui/Avatar";
import { usePresence, type GroupRealtime } from "@/features/grupos/realtime";

// Presencia del mapa (C1, R-MR-23): quiénes más tienen el grupo abierto. Solo si hay otra persona.
// Móvil: píldora "{Nombre} está mirando" (o avatares + "{n} personas están mirando"). Escritorio: avatar
// con anillo pink en la cabecera.

type Props = { realtime: GroupRealtime; detail: GroupDetail; myId: string; variant: "mobile" | "desktop" };

export function Presence({ realtime, detail, myId, variant }: Props) {
  const users = usePresence(realtime);
  const people = users
    .filter((u) => u.userId !== myId)
    .map((u) => ({
      id: u.userId,
      name: u.displayName,
      colorIndex: u.colorIndex,
      src: detail.members.find((m) => m.userId === u.userId)?.avatarUrl ?? null,
    }));
  const first = people[0];
  const text = !first ? "" : people.length === 1 ? `${first.name} está mirando` : `${people.length} personas están mirando`;
  // Región aria-live siempre montada: si naciera con el texto, el lector no lo anunciaría (R-PL-05)
  const live = (
    <span role="status" className="sr-only">
      {text}
    </span>
  );
  if (!first) return live;

  if (variant === "desktop") {
    return (
      <>
        {live}
        <span aria-hidden="true" title={text} className="flex shrink-0 items-center">
          {people.slice(0, 3).map((p, i) => (
            <span key={p.id} className={i > 0 ? "-ml-3" : undefined}>
              <Avatar {...p} size={44} className="border-3 border-pink" />
            </span>
          ))}
        </span>
      </>
    );
  }
  return (
    <>
      {live}
      <span aria-hidden="true" className="flex h-11 items-center gap-2 self-start rounded-full bg-surface pr-4 pl-1.5 text-[15px] font-bold text-navy shadow-float">
        {people.length === 1 ? <Avatar {...first} size={32} /> : <AvatarStack people={people} size={32} max={3} />}
        {text}
      </span>
    </>
  );
}

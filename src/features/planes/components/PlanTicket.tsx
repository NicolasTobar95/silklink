import { Bell } from "lucide-react";
import { Link } from "react-router";
import { cn } from "@/lib/cn";
import { TALON_BG, horaPlan, recordatoriosTexto, talon, type Plan } from "../planes";

/**
 * PlanTicket (sistema-visual §7.18): talón pastel con día, número y mes; a la derecha título, hora, chip del item
 * y recordatorios. `atenuado` para "Pasados", con su resultado en vez de los recordatorios.
 */
export function PlanTicket({
  plan,
  tz,
  index,
  to,
  current,
  atenuado,
  resultado,
}: {
  plan: Plan;
  tz: string;
  index: number;
  to: string;
  current?: boolean;
  atenuado?: boolean;
  resultado?: React.ReactNode;
}) {
  const t = talon(plan.startsAt, tz);
  const { hora, original } = horaPlan(plan, tz);
  return (
    <li className="list-none">
      <Link
        to={to}
        aria-current={current ? "true" : undefined}
        className={cn(
          "flex gap-3 rounded-[28px] bg-surface p-2 text-navy no-underline shadow-card lg:gap-3.5",
          current && "ring-3 ring-royal",
          atenuado && "opacity-75",
        )}
      >
        <div className={cn("flex w-[72px] shrink-0 flex-col items-center justify-center rounded-[22px] py-2.5 lg:w-[76px]", TALON_BG[index % TALON_BG.length])}>
          <span className="text-xs font-extrabold tracking-[0.06em]">{t.dow}</span>
          <span className="font-display text-[30px] leading-[1.05] font-semibold">{t.day}</span>
          <span className="text-xs font-extrabold tracking-[0.06em]">{t.month}</span>
        </div>
        <div className="flex min-w-0 grow flex-col gap-1.5 py-2 pr-1.5">
          <span className="font-display text-[17px] leading-tight font-semibold lg:text-lg">{plan.title}</span>
          <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-navy-2 lg:gap-2">
            <span className="font-extrabold text-navy">{hora}</span>
            {original && <span className="text-ink-soft">({original})</span>}
            {plan.item && <span className="max-w-full truncate rounded-xl bg-cream px-2.5 py-0.5 text-[13px] font-extrabold text-amber-dark">{plan.item.title}</span>}
          </div>
          {resultado ?? (
            <span className="flex items-center gap-1.5 text-[13px] font-bold text-ink-soft">
              <Bell size={14} strokeWidth={2.6} aria-hidden="true" />
              {recordatoriosTexto(plan.reminderOffsets)}
            </span>
          )}
        </div>
      </Link>
    </li>
  );
}

import { Button } from "@/components/ui/Button";
import { Seda } from "@/components/ui/Seda";
import { fechaCorta, type Plan } from "../planes";

/** Tarjeta "¿Se hizo?" (E1, R-PN-05): Seda sorprendida, el plan y sus tres acciones */
export function SeHizo({
  plan,
  tz,
  ocupado,
  onConvertir,
  onHecho,
  onNoSeHizo,
}: {
  plan: Plan;
  tz: string;
  ocupado: boolean;
  onConvertir: () => void;
  onHecho: () => void;
  onNoSeHizo: () => void;
}) {
  const suave = "h-[46px] cursor-pointer rounded-full bg-sky px-3 text-[15px] font-extrabold text-navy disabled:opacity-60 lg:h-10 lg:text-[13px]";
  return (
    <section aria-label={`¿Se hizo? ${plan.title}`} className="flex flex-col gap-3 rounded-[30px] bg-surface p-4 shadow-card lg:flex-row lg:items-center lg:gap-3.5 lg:px-[18px]">
      <div className="flex min-w-0 grow items-center gap-3">
        <Seda pose="sorprendida" size={62} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-display text-lg font-semibold">¿Se hizo?</span>
          <span className="text-[15px] font-extrabold">{plan.title}</span>
          <span className="text-[13px] font-bold text-ink-soft">{fechaCorta(plan.startsAt, tz)}</span>
        </div>
      </div>
      <div className="flex flex-col gap-2 lg:shrink-0 lg:gap-1.5">
        <Button size="md" className="w-full lg:h-[46px] lg:text-base" disabled={ocupado} onClick={onConvertir}>
          Convertir en recuerdo
        </Button>
        <div className="grid grid-cols-2 gap-2 lg:flex lg:gap-1.5">
          <button type="button" className={suave} disabled={ocupado} onClick={onHecho}>
            Sí, sin recuerdo
          </button>
          <button type="button" className={suave} disabled={ocupado} onClick={onNoSeHizo}>
            No se hizo
          </button>
        </div>
      </div>
    </section>
  );
}

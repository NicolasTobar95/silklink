import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Sheet } from "@/components/ui/Sheet";
import { TextField } from "@/components/ui/TextField";
import { cn } from "@/lib/cn";
import { searchMemories, shortDate } from "../mapa";
import type { MapData, Memory } from "../queries";

// C6 · Conectar con…: la alternativa al arrastre del lienzo (R-PL-05). Hoja inferior en móvil y diálogo
// pequeño en escritorio. Los ya conectados van al final con "Ya conectado" y no se pueden elegir.

type Props = {
  memory: Memory;
  data: MapData;
  desktop: boolean;
  onOpenChange: (open: boolean) => void;
  onConnect: (otherId: string, label: string | null) => void;
};

export function ConnectDialog({ memory, data, desktop, onOpenChange, onConnect }: Props) {
  const [q, setQ] = useState("");
  const [chosen, setChosen] = useState<Memory | null>(null);
  const [label, setLabel] = useState("");

  const options = useMemo(() => {
    const linked = new Set(data.edges.flatMap((e) => (e.memoryA === memory.id ? [e.memoryB] : e.memoryB === memory.id ? [e.memoryA] : [])));
    const others = searchMemories(
      data.memories.filter((m) => m.id !== memory.id),
      q,
    );
    return [...others.filter((m) => !linked.has(m.id)), ...others.filter((m) => linked.has(m.id))].map((m) => ({ memory: m, linked: linked.has(m.id) }));
  }, [data, memory.id, q]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (chosen) onConnect(chosen.id, label.trim() || null);
  }

  const body = chosen ? (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <button type="button" onClick={() => setChosen(null)} className="flex h-11 cursor-pointer items-center gap-2 self-start rounded-full pr-3 text-[15px] font-extrabold text-royal">
        <ArrowLeft size={18} strokeWidth={2.6} aria-hidden="true" />
        Elegir otro
      </button>
      <Row memory={chosen} data={data} />
      <TextField label="¿Qué los une? (opcional)" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} onSurface autoFocus />
      <Button type="submit" size="lg">
        Conectar
      </Button>
    </form>
  ) : (
    <div className="flex flex-col gap-3">
      <label htmlFor="conectar-buscar" className="sr-only">
        Buscar un recuerdo
      </label>
      <input
        id="conectar-buscar"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar un recuerdo"
        autoFocus={desktop}
        className="h-12 rounded-input border-2 border-transparent bg-sky px-4 text-base font-semibold text-navy outline-none placeholder:text-ink-soft focus:border-royal"
      />
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {options.map(({ memory: m, linked }) => (
          <li key={m.id}>
            <button
              type="button"
              disabled={linked}
              onClick={() => setChosen(m)}
              className={cn("w-full rounded-[22px] text-left", linked ? "cursor-default opacity-60" : "cursor-pointer hover:bg-sky focus-visible:bg-sky")}
            >
              <Row memory={m} data={data} linked={linked} />
            </button>
          </li>
        ))}
        {options.length === 0 && <li className="px-2 py-3 text-[15px] font-semibold text-ink-soft">No hay recuerdos con ese texto.</li>}
      </ul>
    </div>
  );

  const title = "Conectar con…";
  return desktop ? (
    <Dialog open onOpenChange={onOpenChange} title={title} width="sm">
      {body}
    </Dialog>
  ) : (
    <Sheet open onOpenChange={onOpenChange} title={title}>
      {body}
    </Sheet>
  );
}

function Row({ memory, data, linked }: { memory: Memory; data: MapData; linked?: boolean }) {
  const thumb = data.photosByMemory.get(memory.id)?.[0]?.thumbUrl;
  return (
    <span className="flex items-center gap-3 p-1.5">
      {thumb ? (
        <img src={thumb} alt="" loading="lazy" className="size-12 shrink-0 rounded-2xl object-cover" />
      ) : (
        <span aria-hidden="true" className="size-12 shrink-0 rounded-2xl bg-lilac" />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-extrabold text-navy">{memory.title}</span>
        <span className="text-[13px] font-bold text-ink-soft">{shortDate(memory)}</span>
      </span>
      {linked && (
        <span className="flex shrink-0 items-center gap-1 text-[13px] font-bold text-ink-soft">
          <Check size={14} strokeWidth={3} aria-hidden="true" />
          Ya conectado
        </span>
      )}
    </span>
  );
}

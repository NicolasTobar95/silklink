import { useDeferredValue, useMemo, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { TextField } from "@/components/ui/TextField";
import { cn } from "@/lib/cn";
import { etiquetaZona, normalizar, todasLasZonas, zona } from "../zonas";

// Zona horaria con buscador (pantallas.md F3, R-CG-07). Un botón con aspecto de select abre un diálogo
// con un campo de búsqueda y la lista filtrada; cada zona es un botón real.
type Props = { value: string; onChange: (tz: string) => Promise<void> };

export function ZonaHoraria({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [texto, setTexto] = useState("");
  const buscar = useDeferredValue(texto);
  const actual = useMemo(() => zona(value), [value]);

  const lista = useMemo(() => {
    if (!open) return [];
    const q = normalizar(buscar.trim());
    const zonas = todasLasZonas();
    return q ? zonas.filter((z) => z.busqueda.includes(q)) : zonas;
  }, [open, buscar]);

  async function elegir(tz: string) {
    setOpen(false);
    setTexto("");
    if (tz !== value) await onChange(tz);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span id="zona-etiqueta" className="text-sm font-extrabold">
        Zona horaria
      </span>
      <button
        type="button"
        aria-labelledby="zona-etiqueta zona-valor"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="flex h-[50px] items-center gap-2 rounded-[18px] bg-sky px-4 text-left text-base font-bold text-navy cursor-pointer lg:h-[52px]"
      >
        <span id="zona-valor" className="min-w-0 flex-1 truncate">
          {etiquetaZona(actual)}
        </span>
        <ChevronDown size={20} strokeWidth={2.4} aria-hidden="true" />
      </button>

      <Dialog open={open} onOpenChange={setOpen} title="Zona horaria" description="Las fechas y los recordatorios se muestran en esta zona." width="sm">
        <div className="flex flex-col gap-3">
          <TextField label="Buscar zona" hideLabel onSurface type="search" placeholder="Busca tu ciudad o país" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus />
          <ul aria-label="Zonas horarias" className="m-0 flex max-h-[50dvh] list-none flex-col overflow-y-auto p-0">
            {lista.map((z) => {
              const elegida = z.id === value;
              return (
                <li key={z.id}>
                  <button
                    type="button"
                    aria-current={elegida ? "true" : undefined}
                    onClick={() => void elegir(z.id)}
                    className={cn("flex min-h-12 w-full items-center gap-3 rounded-input px-3 py-1.5 text-left cursor-pointer", elegida ? "bg-blue-tint" : "hover:bg-sky")}
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-base font-extrabold text-navy">{etiquetaZona(z)}</span>
                      {z.region && <span className="truncate text-[13px] font-bold text-ink-soft">{z.region}</span>}
                    </span>
                    {elegida && <Check size={20} strokeWidth={2.6} aria-hidden="true" className="text-royal" />}
                  </button>
                </li>
              );
            })}
            {lista.length === 0 && <li className="px-3 py-4 text-base font-semibold text-ink-soft">No encontramos esa zona.</li>}
          </ul>
        </div>
      </Dialog>
    </div>
  );
}

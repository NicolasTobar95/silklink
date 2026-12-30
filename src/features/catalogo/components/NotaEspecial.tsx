import { useState, type FormEvent } from "react";
import { customToRating, isValidCustom, SEASON_MAX } from "@shared/notas";
import { Button } from "@/components/ui/Button";
import { StarRating } from "@/components/ui/StarRating";
import { TextField } from "@/components/ui/TextField";
import { formatNota } from "@/lib/notas";

// D2 · Ficha: nota fuera de escala (R-CA-27, T-92) y notas por temporada de series y anime (R-CA-28..30, T-94).

/** "10", "-10", "4,9" → número; null si no es un número válido para la nota fuera de escala */
export function leerNumero(texto: string): number | null {
  const limpio = texto.trim().replace(",", ".").replace("−", "-");
  if (!/^-?\d+(\.\d+)?$/.test(limpio)) return null;
  const v = Number(limpio);
  return isValidCustom(v) ? v : null;
}

/**
 * Debajo de las estrellas: explica la nota fuera de escala si la hay, y el botón de texto "Nota fuera de escala"
 * abre un campo para escribirla (10, 100, −10…). En los promedios cuenta acotada a 0,5–5.
 */
export function FueraDeEscala({ custom, onSave }: { custom: number | null; onSave: (v: number) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState(custom === null ? "" : formatNota(custom));
  const [error, setError] = useState<string>();

  function guardar(e: FormEvent) {
    e.preventDefault();
    const v = leerNumero(texto);
    if (v === null) return setError("Escribe un número de −1000 a 1000, con un decimal como máximo.");
    setError(undefined);
    setAbierto(false);
    onSave(v);
  }

  if (!abierto)
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {custom !== null && (
          <span className="text-[13px] font-semibold text-ink-soft">
            Fuera de escala: cuenta como {formatNota(customToRating(custom))} en los promedios.
          </span>
        )}
        <Button variant="link" size="sm" className="-ml-2 h-9!" onClick={() => setAbierto(true)}>
          {custom === null ? "Nota fuera de escala" : "Cambiar número"}
        </Button>
      </div>
    );

  return (
    <form onSubmit={guardar} noValidate className="flex flex-col gap-2.5">
      <TextField
        label="Tu número"
        hint="Por ejemplo 10 o −10. En los promedios cuenta como 5 o 0,5."
        inputMode="decimal"
        autoFocus
        onSurface
        value={texto}
        error={error}
        onChange={(e) => setTexto(e.target.value)}
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm">
          Guardar
        </Button>
        <Button variant="link" size="sm" onClick={() => setAbierto(false)} offlineOk>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

type TemporadasProps = {
  seasons: { season: number; rating: number }[];
  onRate: (season: number, rating: number | null) => void;
};

/**
 * Mis temporadas: una fila con estrellas por temporada. "Agregar temporada" suma la siguiente (sin nota hasta que
 * se evalúa). Solo las veo yo; los demás ven la nota de la serie, que es su promedio.
 */
export function Temporadas({ seasons, onRate }: TemporadasProps) {
  const ultima = seasons.at(-1)?.season ?? 0;
  // Temporada agregada que todavía no tiene nota (no existe en la base hasta evaluarla)
  const [nueva, setNueva] = useState<number | null>(null);
  const filas = [...seasons, ...(nueva !== null && nueva > ultima ? [{ season: nueva, rating: null }] : [])];
  const siguiente = Math.max(ultima, nueva ?? 0) + 1;

  return (
    <div className="flex flex-col gap-2">
      {filas.length === 0 && <span className="text-[13px] font-semibold text-ink-soft">Evalúa cada temporada y tu nota será su promedio.</span>}
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {filas.map(({ season, rating }) => (
          <li key={season} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="min-w-[96px] text-[15px] font-extrabold text-navy">Temporada {season}</span>
            <div className="flex items-center gap-1">
              <StarRating value={rating} onChange={(v) => onRate(season, v)} label={`Temporada ${season}`} size={30} />
              {rating !== null && (
                <button
                  type="button"
                  aria-label={`Quitar la nota de la temporada ${season}`}
                  onClick={() => onRate(season, null)}
                  className="h-11 cursor-pointer bg-transparent px-2 text-sm font-extrabold text-royal"
                >
                  Quitar
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {siguiente <= SEASON_MAX && (nueva === null || nueva <= ultima) && (
        <Button variant="link" size="sm" className="-ml-2 self-start" onClick={() => setNueva(siguiente)} offlineOk>
          Agregar temporada
        </Button>
      )}
      {seasons.length > 0 && <span className="text-[13px] font-semibold text-ink-soft">Tu nota es el promedio de tus temporadas. Solo tú las ves.</span>}
    </div>
  );
}

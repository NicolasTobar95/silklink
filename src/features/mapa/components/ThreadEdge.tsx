import { memo, useState } from "react";
import { BaseEdge, EdgeLabelRenderer, type Edge, type EdgeProps } from "@xyflow/react";

// sistema-visual §7.14: curva cuadrática entre los centros de las fotos, con el punto de control 36 px más
// abajo (hilo que cuelga). Puntos royal de 3 px; etiqueta en el punto medio de la curva.

/** Compartida por todos los hilos de una carga del mapa: cuándo se montó el primero (performance.now) */
export type VentanaCoser = { inicio: number | null; cosidos: number };
/** coser (T-90): retraso de la animación de entrada; null = el hilo aparece sin animar */
export type ThreadEdgeType = Edge<
  { label: string | null; coser: { retraso: number; ventana: VentanaCoser } | null },
  "thread"
>;

/** Un hilo que se monta más tarde que esto desde el primero ya no se anima */
const VENTANA_MS = 400;
/** Tope de hilos animados a la vez (cada uno lleva una máscara mientras dura); los demás aparecen sin animar.
 *  Solo cuentan los que se montan: con onlyRenderVisibleElements, los de fuera de la pantalla no existen. */
const COSER_MAX = 150;

function retrasoAlMontar(coser: { retraso: number; ventana: VentanaCoser } | null | undefined): number | null {
  // Con movimiento reducido no hay animación ni máscara
  if (!coser || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches)) return null;
  const ahora = performance.now();
  coser.ventana.inicio ??= ahora;
  if (ahora - coser.ventana.inicio >= VENTANA_MS || coser.ventana.cosidos >= COSER_MAX) return null;
  coser.ventana.cosidos += 1;
  return coser.retraso;
}

const SAG = 36;

export const ThreadEdge = memo(function ThreadEdge({ id, sourceX, sourceY, targetX, targetY, data }: EdgeProps<ThreadEdgeType>) {
  const cx = (sourceX + targetX) / 2;
  const cy = (sourceY + targetY) / 2 + SAG;
  const path = `M${sourceX} ${sourceY} Q${cx} ${cy} ${targetX} ${targetY}`;
  // Punto de la curva en t = 0,5
  const lx = 0.25 * sourceX + 0.5 * cx + 0.25 * targetX;
  const ly = 0.25 * sourceY + 0.5 * cy + 0.25 * targetY;
  // T-90: se decide al montar. Un hilo que entra a la vista al mover el mapa (onlyRenderVisibleElements) o que
  // llega después por el socket ya trae coser = null. Al terminar se quita la máscara.
  const [coser, setCoser] = useState(() => retrasoAlMontar(data?.coser));
  const mascara = `coser-${id}`;
  return (
    <>
      {coser !== null && (
        <defs>
          {/* userSpaceOnUse: con objectBoundingBox un hilo vertical tendría ancho 0 y no se vería */}
          <mask
            id={mascara}
            maskUnits="userSpaceOnUse"
            x={Math.min(sourceX, targetX) - 20}
            y={Math.min(sourceY, targetY) - 20}
            width={Math.abs(targetX - sourceX) + 40}
            height={Math.abs(targetY - sourceY) + SAG + 40}
          >
            <path
              d={path}
              pathLength={1}
              fill="none"
              stroke="white"
              strokeWidth={8}
              className="hilo-cose"
              style={{ animationDelay: `${coser}ms` }}
              onAnimationEnd={() => setCoser(null)}
            />
          </mask>
        </defs>
      )}
      <BaseEdge
        id={id}
        path={path}
        mask={coser !== null ? `url(#${mascara})` : undefined}
        style={{ stroke: "var(--color-royal)", strokeWidth: 3, strokeLinecap: "round", strokeDasharray: "0.5 10" }}
      />
      {data?.label && (
        <EdgeLabelRenderer>
          <span
            className="nopan pointer-events-none absolute rounded-full bg-surface px-3.5 py-[5px] font-accent text-[17px] font-normal whitespace-nowrap text-coral-dark italic shadow-float"
            style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)` }}
          >
            {data.label}
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

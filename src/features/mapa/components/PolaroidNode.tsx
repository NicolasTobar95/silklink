import { memo } from "react";
import { Handle, Position, useConnection, type Node, type NodeHandle, type NodeProps } from "@xyflow/react";
import sol from "@/assets/sticker-sol.svg";
import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/lib/cn";
import { memberColor } from "../mapa";
import { sinFotoTono } from "../sinFoto";

// sistema-visual §7.13. La posición del nodo (pos_x, pos_y) es el centro de la tarjeta (nodeOrigin 0,5).
// Los hilos se dibujan entre los centros de las fotos (asas invisibles "centro"). Para conectar (R-MR-06):
// el asa royal de 14 px del borde derecho (visible al pasar el cursor o con el nodo seleccionado) y, mientras
// se arrastra un hilo, todo el nodo es zona para soltar.

/** Quien arrastra el nodo desde otro dispositivo (R-MR-23) */
export type Dragger = { name: string; colorIndex: number; src: string | null };

export type PolaroidData = {
  title: string;
  date: string;
  thumbUrl: string | null;
  rotation: number;
  sticker: boolean;
  compact: boolean;
  draggedBy: Dragger | null;
  /** No cumple los filtros activos (R-MR-25): al 20 % */
  dimmed?: boolean;
};

export type PolaroidNodeType = Node<PolaroidData, "polaroid">;

export const POLAROID = {
  compact: { width: 128, height: 152, pad: 8, photoW: 112, photoH: 88 },
  wide: { width: 156, height: 172, pad: 9, photoW: 138, photoH: 104 },
} as const;

/**
 * Las asas del nodo declaradas de antemano (coinciden con las de abajo; x/y desde la esquina de la tarjeta).
 * Con ellas React Flow da el nodo por inicializado sin montarlo: con onlyRenderVisibleElements solo monta los
 * visibles en vez de los 300 para medirlos, y los hilos hacia nodos fuera de pantalla se dibujan igual (T-50).
 * Al montar un nodo, React Flow vuelve a medir sus asas en el DOM.
 */
export function polaroidHandles(compact: boolean): NodeHandle[] {
  const s = compact ? POLAROID.compact : POLAROID.wide;
  const cy = s.pad + s.photoH / 2;
  const centro = { id: "centro", x: s.width / 2 - 0.5, y: cy - 0.5, width: 1, height: 1, position: Position.Top };
  return [
    { ...centro, type: "target" },
    { ...centro, type: "source" },
    { id: "soltar", type: "target", x: 0, y: 0, width: s.width, height: s.height, position: Position.Top },
    { id: "asa", type: "source", x: s.width - 7, y: cy - 7, width: 14, height: 14, position: Position.Right },
  ];
}


const handle = "pointer-events-none! size-px! min-h-0! min-w-0! border-0! bg-transparent! opacity-0";

export const PolaroidNode = memo(function PolaroidNode({ id, data, selected }: NodeProps<PolaroidNodeType>) {
  const s = data.compact ? POLAROID.compact : POLAROID.wide;
  const photoCenter = s.pad + s.photoH / 2;
  const connecting = useConnection((c) => c.inProgress);
  const tono = data.thumbUrl ? null : sinFotoTono(id);
  return (
    <div className="group relative" style={{ width: s.width }}>
      <Handle id="centro" type="target" position={Position.Top} isConnectable={false} className={handle} style={{ top: photoCenter, left: "50%" }} />
      <Handle id="centro" type="source" position={Position.Top} isConnectable={false} className={handle} style={{ top: photoCenter, left: "50%" }} />
      <Handle
        id="soltar"
        type="target"
        position={Position.Top}
        className={cn("inset-0! z-10 size-auto! transform-none! rounded-[26px]! border-0! bg-transparent!", !connecting && "pointer-events-none!")}
      />
      <Handle
        id="asa"
        type="source"
        position={Position.Right}
        // Solo con mouse o dedo: con teclado y lector se conecta desde el detalle ("Conectar", R-PL-05)
        aria-hidden="true"
        className={cn(
          "z-20 size-3.5! border-[3px]! border-surface! bg-royal! shadow-float transition-opacity",
          selected ? "opacity-100" : "opacity-0 group-hover:opacity-100",
          connecting && "opacity-0",
        )}
        style={{ top: photoCenter }}
      />
      <button
        type="button"
        aria-pressed={selected}
        className={cn(
          "relative flex w-full cursor-pointer flex-col gap-2 bg-surface text-left text-navy shadow-polaroid",
          data.compact ? "rounded-[22px] px-2 pt-2 pb-3" : "rounded-[26px] px-[9px] pt-[9px] pb-3.5",
          selected && "outline-3 outline-offset-[5px] outline-coral lg:outline-offset-[6px]",
          data.draggedBy && "outline-3 outline-offset-0",
          data.dimmed && "opacity-20 transition-opacity duration-(--duration-base)",
        )}
        style={{ transform: `rotate(${data.rotation}deg)`, ...(data.draggedBy ? { outlineColor: memberColor(data.draggedBy.colorIndex) } : {}) }}
      >
        {/* El nombre del botón empieza con la acción y sigue con lo que se ve (título y fecha), WCAG 2.5.3 */}
        <span className="sr-only">Abrir recuerdo: </span>
        {data.draggedBy && (
          // Fuera del nombre del botón: quién lo mueve ya se anuncia en la presencia del grupo
          <span aria-hidden="true" className="absolute -top-3 -left-3 z-10 flex">
            <Avatar name={data.draggedBy.name} colorIndex={data.draggedBy.colorIndex} src={data.draggedBy.src} size={28} ring />
          </span>
        )}
        {data.thumbUrl ? (
          <img
            src={data.thumbUrl}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className={cn("block object-cover", data.compact ? "rounded-2xl" : "rounded-[18px]")}
            style={{ width: s.photoW, height: s.photoH }}
          />
        ) : (
          <span
            aria-hidden="true"
            className={cn("flex items-center justify-center", tono?.bg, data.compact ? "rounded-2xl" : "rounded-[18px]")}
            style={{ width: s.photoW, height: s.photoH }}
          >
            <img src={tono?.src} alt="" decoding="async" draggable={false} width={data.compact ? 56 : 64} height={data.compact ? 56 : 64} />
          </span>
        )}
        <span className={cn("flex flex-col gap-0.5", data.compact ? "px-1" : "px-[5px]")}>
          <span className={cn("line-clamp-2 font-display leading-[1.2] font-semibold", data.compact ? "text-[15px]" : "text-base")}>{data.title}</span>
          <span className="text-[13px] font-bold text-ink-soft">{data.date}</span>
        </span>
        {data.sticker && (
          <img
            src={sol}
            alt=""
            aria-hidden="true"
            draggable={false}
            className={cn("absolute", data.compact ? "top-16 -right-3 size-[34px]" : "top-20 -right-3.5 size-[38px]")}
          />
        )}
      </button>
    </div>
  );
});

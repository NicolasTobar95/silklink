import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import {
  getViewportForBounds,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  useStoreApi,
  type NodeTypes,
  type EdgeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Maximize, Minus, Plus } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";
import { loadViewport, nodeRotation, saveViewport, shortDate, STICKER_MIN_EDGES } from "../mapa";
import type { RemoteDrag } from "@/features/grupos/realtime";
import type { MapData } from "../queries";
import { EdgePopover } from "./EdgePopover";
import { POLAROID, PolaroidNode, polaroidHandles, type Dragger, type PolaroidNodeType } from "./PolaroidNode";
import { ThreadEdge, type ThreadEdgeType, type VentanaCoser } from "./ThreadEdge";

// Lienzo del mapa (C1, patrones §12.3). Se carga con lazy solo en /g/:id/mapa: React Flow y su CSS no van
// en el bundle inicial. Arrastrar mueve (una escritura al soltar, R-MR-11) y doble clic en vacío crea ahí
// (R-MR-03). Del asa de un recuerdo a otro se tiende un hilo (R-MR-06) y tocar un hilo abre su popover.
// Lo que arrastran los demás se ve en vivo con el borde de su color (R-MR-23).

const nodeTypes: NodeTypes = { polaroid: PolaroidNode };
const edgeTypes: EdgeTypes = { thread: ThreadEdge };

/** El último hilo empieza a coserse a los 500 ms; cada uno dura 700 ms */
const COSER_BARRIDO_MS = 500;

/** Retraso de cada hilo según la posición x de su extremo izquierdo: el mapa se cose de izquierda a derecha */
function retrasosCoser(data: MapData): Map<string, number> {
  const x = new Map(data.memories.map((m) => [m.id, m.posX]));
  const inicio = new Map(data.edges.map((e) => [e.id, Math.min(x.get(e.memoryA) ?? 0, x.get(e.memoryB) ?? 0)]));
  const valores = [...inicio.values()];
  if (valores.length === 0) return new Map();
  const min = Math.min(...valores);
  const rango = Math.max(...valores) - min || 1;
  return new Map([...inicio].map(([id, v]) => [id, Math.round(((v - min) / rango) * COSER_BARRIDO_MS)]));
}

type Props = {
  groupId: string;
  data: MapData;
  selectedId: string | null;
  compact: boolean;
  onOpen: (memoryId: string) => void;
  onMove: (memoryId: string, x: number, y: number) => void;
  onCreateAt: (x: number, y: number) => void;
  onConnect: (a: string, b: string) => void;
  onEdgeLabel: (edgeId: string, label: string | null) => void;
  onEdgeCut: (edgeId: string) => void;
  /** Nodos que otras personas arrastran ahora (o acaban de soltar) */
  remoteDrags: ReadonlyMap<string, RemoteDrag>;
  draggerOf: (userId: string) => Dragger | null;
  onDrag: (memoryId: string, x: number, y: number) => void;
  onDrop: (memoryId: string) => void;
  /** Filtros activos (R-MR-25): ids que cumplen; null = todos. Los demás se atenúan al 20 % y no se arrastran. */
  matching?: ReadonlySet<string> | null;
};

const threadLine = { stroke: "var(--color-royal)", strokeWidth: 3, strokeLinecap: "round", strokeDasharray: "0.5 10" } as const;

export default function MapCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}

/**
 * "Ver todo" (R-MR-12): encuadra los recuerdos con su tamaño inicial. No usa fitView de React Flow: espera a
 * que todos los nodos estén medidos y con onlyRenderVisibleElements los que están fuera nunca se miden (T-50).
 */
function useVerTodo() {
  const flow = useReactFlow();
  const store = useStoreApi();
  return useCallback(
    (duration?: number) => {
      const nodes = flow.getNodes();
      const { width, height, minZoom } = store.getState();
      if (!nodes.length || !width || !height) return;
      const bounds = flow.getNodesBounds(nodes);
      void flow.setViewport(getViewportForBounds(bounds, width, height, minZoom, 1, 0.15), { duration });
    },
    [flow, store],
  );
}

function Canvas(props: Props) {
  const { groupId, data, selectedId, compact, onOpen, onMove, onCreateAt, onConnect, onEdgeLabel, onEdgeCut, remoteDrags, draggerOf, onDrag, onDrop, matching = null } = props;
  const flow = useReactFlow();
  const verTodo = useVerTodo();
  const wrapper = useRef<HTMLDivElement>(null);
  // Hilo tocado y dónde (coordenadas dentro del lienzo)
  const [touched, setTouched] = useState<{ id: string; x: number; y: number } | null>(null);
  const closePopover = useCallback(() => setTouched(null), []);
  // R-MR-12: la vista guardada en este dispositivo; si no hay, todo el mapa a la vista. Se lee una vez por grupo.
  const [saved] = useState(() => loadViewport(groupId));

  const size = compact ? POLAROID.compact : POLAROID.wide;
  const handles = useMemo(() => polaroidHandles(compact), [compact]);
  const built = useMemo<PolaroidNodeType[]>(
    () =>
      data.memories.map((m) => {
        const remote = remoteDrags.get(m.id);
        const dimmed = matching !== null && !matching.has(m.id);
        return {
        id: m.id,
        type: "polaroid",
        position: remote ? { x: remote.x, y: remote.y } : { x: m.posX, y: m.posY },
        // Tamaño aproximado antes de medir: lo usan "ver todo", el minimapa y onlyRenderVisibleElements
        initialWidth: size.width,
        initialHeight: size.height,
        handles,
        selected: m.id === selectedId,
        // AC-MR-07: atenuado y sin arrastre ni hilos nuevos; los hilos existentes se siguen viendo
        draggable: !dimmed,
        connectable: !dimmed,
        data: {
          dimmed,
          title: m.title,
          date: shortDate(m),
          thumbUrl: data.photosByMemory.get(m.id)?.[0]?.thumbUrl ?? null,
          rotation: nodeRotation(m.id),
          sticker: (data.edgeCount.get(m.id) ?? 0) >= STICKER_MIN_EDGES,
          compact,
          draggedBy: remote?.userId ? draggerOf(remote.userId) : null,
        },
        };
      }),
    [data, selectedId, compact, size, handles, remoteDrags, draggerOf, matching],
  );
  // El nodo que esta persona arrastra no vuelve a su posición vieja si el mapa se recarga a mitad (2.6)
  const dragging = useRef<string | null>(null);
  // Estado propio para que el nodo siga al dedo mientras se arrastra; cada cambio del mapa lo reemplaza
  const [nodes, setNodes, onNodesChange] = useNodesState(built);
  // Se conserva lo ya medido: sin `measured` React Flow olvida las asas y no dibuja los hilos hasta que el
  // nodo cambie de tamaño. En el primer montaje `prev` ya es `built`: no se rehacen los 300 nodos (T-50).
  useEffect(() => {
    setNodes((prev) => {
      if (prev === built) return prev;
      const measured = new Map(prev.map((n) => [n.id, n.measured]));
      return built.map((n) => {
        const m = measured.get(n.id);
        const held = n.id === dragging.current ? prev.find((p) => p.id === n.id)?.position : undefined;
        return { ...n, ...(m?.width ? { measured: m } : {}), ...(held ? { position: held } : {}) };
      });
    });
  }, [built, setNodes]);

  const onDoubleClick = (e: MouseEvent) => {
    // Solo en el fondo del lienzo, no sobre un nodo, un control o el minimapa
    if (!(e.target instanceof Element) || !e.target.classList.contains("react-flow__pane")) return;
    const p = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    onCreateAt(Math.round(p.x), Math.round(p.y));
  };

  // T-90: los hilos se cosen solo en la primera carga del mapa, en un barrido de izquierda a derecha. La
  // ventana empieza cuando se monta el primer hilo (React Flow los dibuja tras medir las fotos); los que se
  // montan después (al mover el mapa o por el socket) aparecen sin animar.
  const [coser] = useState(() => ({ ventana: { inicio: null, cosidos: 0 } as VentanaCoser, retrasos: retrasosCoser(data) }));
  const edges = useMemo<ThreadEdgeType[]>(() => {
    return data.edges.map((e) => ({
      id: e.id,
      type: "thread",
      source: e.memoryA,
      target: e.memoryB,
      // Sin sourceHandle/targetHandle: React Flow usa la primera asa de cada tipo ("centro", declarada antes
      // que "asa" y "soltar") y dibuja el hilo aunque el nodo aún no se haya medido
      data: { label: e.label, coser: { retraso: coser.retrasos.get(e.id) ?? 0, ventana: coser.ventana } },
    }));
  }, [data.edges, coser]);

  const touchedEdge = touched ? data.edges.find((e) => e.id === touched.id) : undefined;

  return (
    <ReactFlow
      ref={wrapper}
      className="silklink-map"
      nodes={nodes}
      onNodesChange={onNodesChange}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      nodeOrigin={[0.5, 0.5]}
      minZoom={0.3}
      maxZoom={2}
      onlyRenderVisibleElements
      onInit={() => {
        if (!saved) verTodo();
      }}
      defaultViewport={saved ?? undefined}
      onMoveStart={closePopover}
      onMoveEnd={(_, viewport) => saveViewport(groupId, viewport)}
      onNodeClick={(_, node) => onOpen(node.id)}
      onNodeDragStart={(_, node) => {
        dragging.current = node.id;
      }}
      onNodeDrag={(_, node) => onDrag(node.id, node.position.x, node.position.y)}
      onNodeDragStop={(_, node) => {
        dragging.current = null;
        onDrop(node.id);
        const m = data.memories.find((x) => x.id === node.id);
        const x = Math.round(node.position.x);
        const y = Math.round(node.position.y);
        if (m && (m.posX !== x || m.posY !== y)) onMove(node.id, x, y);
      }}
      onDoubleClick={onDoubleClick}
      nodeDragThreshold={4}
      isValidConnection={(c) => c.source !== c.target}
      onConnect={(c) => c.source !== c.target && onConnect(c.source, c.target)}
      connectionLineStyle={threadLine}
      onEdgeClick={(e, edge) => {
        // Un hilo recién tendido aún no tiene id real: se espera a que llegue
        const box = wrapper.current?.getBoundingClientRect();
        if (!box || edge.id.startsWith("tmp-")) return;
        setTouched({ id: edge.id, x: e.clientX - box.left, y: e.clientY - box.top });
      }}
      nodesFocusable={false}
      edgesFocusable={false}
      elementsSelectable={false}
      zoomOnDoubleClick={false}
      proOptions={{ hideAttribution: true }}
    >
      {touched && touchedEdge && (
        <EdgePopover
          key={touched.id}
          x={touched.x}
          y={touched.y}
          label={touchedEdge.label}
          onClose={closePopover}
          onSaveLabel={(label) => {
            if (label !== touchedEdge.label) onEdgeLabel(touched.id, label);
            closePopover();
          }}
          onCut={() => {
            onEdgeCut(touched.id);
            closePopover();
          }}
        />
      )}
      {!compact && (
        <>
          <MiniMap
            position="bottom-left"
            pannable
            zoomable
            ariaLabel="Minimapa"
            bgColor="var(--color-surface)"
            maskColor="rgb(234 242 252 / 0.7)"
            nodeColor="var(--color-lilac)"
            nodeBorderRadius={12}
            className="m-3.5! overflow-hidden rounded-[20px] shadow-float"
          />
          <ZoomControls />
        </>
      )}
    </ReactFlow>
  );
}

/** Controles de zoom de escritorio (C1): acercar, alejar y ver todo */
function ZoomControls() {
  const flow = useReactFlow();
  const verTodo = useVerTodo();
  // prefers-reduced-motion: el zoom salta sin animación (R-PL-05)
  const ms = { duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 200 };
  return (
    <Panel position="bottom-right" className="m-3.5! flex flex-col gap-2">
      <IconButton aria-label="Acercar" icon={<Plus size={20} strokeWidth={2.6} aria-hidden="true" />} onClick={() => void flow.zoomIn(ms)} />
      <IconButton aria-label="Alejar" icon={<Minus size={20} strokeWidth={2.6} aria-hidden="true" />} onClick={() => void flow.zoomOut(ms)} />
      <IconButton
        aria-label="Ver todo"
        icon={<Maximize size={20} strokeWidth={2.4} aria-hidden="true" />}
        onClick={() => verTodo(ms.duration)}
      />
    </Panel>
  );
}

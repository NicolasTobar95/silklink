import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { serverMessageSchema } from "@shared/realtime";
import { qk } from "@/lib/query";
import { refrescarItem, refrescarPorCatalogo } from "@/features/catalogo/refrescar";
import { GroupRealtime } from "../realtime";

// Socket del grupo activo (spec 05 R-PL-18..21, patrones §7.4). Los mensajes solo dicen qué cambió:
// se invalida la caché del grupo y TanStack Query vuelve a pedir lo que esté en pantalla. La lista del catálogo
// es la excepción (T-100): se vuelve a pedir solo el item que cambió.
// Presencia y arrastre en vivo del mapa (R-MR-23) van al GroupRealtime que devuelve, uno por grupo.

/** Tablas del mapa: su cambio solo vuelve a pedir el mapa (R-MR-21) */
const MAP_TABLES = new Set(["memories", "memory_edges", "memory_photos", "memory_links"]);
/** Tablas que cambian lo que se ve en la lista del catálogo (quiénes son y sus nombres y fotos) */
const CATALOG_TABLES = new Set(["group_members", "profiles"]);
/** Tras este tiempo en segundo plano se vuelve a pedir todo al volver, aunque el socket siga abierto (T-100) */
const VOLVER_MS = 10 * 60_000;

/** Todo lo del grupo menos la lista del catálogo, que se pone al día item por item (T-100) */
const sinCatalogo = (groupId: string) => (q: { queryKey: readonly unknown[] }) =>
  q.queryKey[0] === "group" && q.queryKey[1] === groupId && q.queryKey[2] !== "catalog";

export function useGroupSocket(groupId: string): GroupRealtime {
  const qc = useQueryClient();
  const [rt] = useState(() => new Map<string, GroupRealtime>());
  if (!rt.has(groupId)) rt.set(groupId, new GroupRealtime());
  const realtime = rt.get(groupId) as GroupRealtime;

  useEffect(() => {
    let retry = 0;
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ws: WebSocket | null = null;

    const connect = () => {
      ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}/ws/g/${encodeURIComponent(groupId)}`);
      realtime.attach(ws);
      ws.onopen = () => {
        // Al reconectar pudo perderse algo: estado completo (R-PL-20)
        if (retry > 0) void qc.invalidateQueries({ queryKey: qk.group(groupId) });
        retry = 0;
      };
      ws.onmessage = (e) => {
        let data: unknown;
        try {
          data = JSON.parse(String(e.data));
        } catch {
          return;
        }
        const msg = serverMessageSchema.safeParse(data);
        if (!msg.success) return;
        const m = msg.data;
        if (m.type === "change" && MAP_TABLES.has(m.table)) {
          // Un borrado o una restauración del mapa también cambia la papelera (F5)
          void qc.invalidateQueries({ queryKey: qk.map(groupId) });
          void qc.invalidateQueries({ queryKey: ["group", groupId, "trash"] });
          void qc.invalidateQueries({ queryKey: qk.activity(groupId) });
        } else if (m.type === "change" && m.table === "group_items") {
          // T-100: solo ese item (las etiquetas también avisan así); la papelera y la actividad son chicas
          void refrescarItem(qc, groupId, m.id);
          void qc.invalidateQueries({ queryKey: ["group", groupId, "trash"] });
          void qc.invalidateQueries({ queryKey: qk.activity(groupId) });
        } else if (m.type === "change" && CATALOG_TABLES.has(m.table)) void qc.invalidateQueries({ queryKey: qk.group(groupId) });
        else if (m.type === "change") void qc.invalidateQueries({ predicate: sinCatalogo(groupId) });
        else if (m.type === "signal") {
          // rating_changed (T-07): cambia ese item en la lista y su ficha, no el mapa (volver a firmar fotos cuesta CPU)
          refrescarPorCatalogo(qc, m.catalogItemId, groupId);
          void qc.invalidateQueries({ queryKey: qk.item(m.catalogItemId) });
        }
        else if (m.type === "presence") realtime.setPresence(m.users);
        else realtime.receive(m);
      };
      ws.onclose = (e) => {
        if (closed) return;
        realtime.attach(null);
        // ¿Sigue siendo integrante? Si lo quitaron, salió o se archivó el grupo, el layout ve el 403 y lo saca
        // (AC-CG-08). No basta con mirar el código 4403: algunos proxies (el de Vite en desarrollo) lo
        // cambian por 1006, así que se pregunta ante cualquier cierre inesperado.
        void qc.invalidateQueries({ queryKey: qk.groupDetail(groupId) });
        if (e.code === 4403) {
          void qc.invalidateQueries({ queryKey: qk.me });
          return;
        }
        timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** retry++));
      };
    };
    connect();

    // Al volver de segundo plano (R-PL-20). Si el socket siguió abierto y fue un rato corto, ya llegaron los cambios:
    // no se vuelve a pedir todo (T-100, cupo de lecturas de D1). Si se cerró, al reconectar se pide todo igual.
    let oculto = 0;
    const onVisible = () => {
      if (document.visibilityState === "hidden") {
        oculto = Date.now();
        return;
      }
      const abierto = ws?.readyState === WebSocket.OPEN;
      if (!abierto || Date.now() - oculto >= VOLVER_MS) void qc.invalidateQueries({ queryKey: qk.group(groupId) });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      // Al cambiar de grupo se cierra el socket anterior (R-PL-21)
      closed = true;
      clearTimeout(timer);
      ws?.close(1000);
      realtime.attach(null);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [groupId, qc, realtime]);

  return realtime;
}

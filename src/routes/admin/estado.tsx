import { useQuery } from "@tanstack/react-query";
import type { AdminStatusResponse } from "@shared/api";
import { Banner } from "@/components/ui/Banner";
import { api } from "@/lib/api";
import { ApiError, toUserMessage } from "@/lib/errors";
import { formatInstant } from "@/lib/fechas";
import { NotFound } from "../estados";

// /admin/estado (R-PL-12, AC-PL-04): página interna, solo ADMIN_EMAILS (el Worker responde 404 al resto).
// Sin diseño propio en pantallas.md: tabla simple con los tokens del sistema.

const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

function bytes(n: number | null): string {
  if (n === null) return "—";
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

export function AdminEstado() {
  const q = useQuery({ queryKey: ["admin", "estado"], queryFn: () => api<AdminStatusResponse>("/api/admin/estado"), refetchInterval: 60_000 });
  if (q.error instanceof ApiError && q.error.status === 404) return <NotFound />;

  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col gap-4 bg-sky px-3.5 py-6 lg:px-10">
      <h1 className="m-0 font-display text-[30px] font-semibold">Estado</h1>
      {q.error && <Banner tone="error">{toUserMessage(q.error)}</Banner>}
      {q.data && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              ["Outbox pendiente", String(q.data.outbox.pending)],
              ["Outbox fallida", String(q.data.outbox.failed)],
              ["Base D1", bytes(q.data.dbBytes)],
            ].map(([k, v]) => (
              <div key={k} className="flex flex-col gap-1 rounded-card bg-surface p-4 shadow-card">
                <span className="text-sm font-bold text-navy-2">{k}</span>
                <span className="font-display text-2xl font-semibold">{v}</span>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto rounded-card bg-surface p-2 shadow-card">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="p-2 text-left font-display text-lg font-semibold">Últimos ticks</caption>
              <thead>
                <tr className="text-navy-2">
                  <th className="p-2">Inicio</th>
                  <th className="p-2">Estado</th>
                  <th className="p-2">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {q.data.cronRuns.map((r) => (
                  <tr key={r.id} className="border-t border-sky">
                    <td className="p-2 whitespace-nowrap">{formatInstant(r.startedAt, tz, "d MMM HH:mm:ss")}</td>
                    <td className={`p-2 font-extrabold ${r.ok ? "text-success" : "text-coral-dark"}`}>{r.ok === null ? "En curso" : r.ok ? "Bien" : "Falló"}</td>
                    <td className="p-2 font-mono text-xs break-all text-navy-2">{r.error ?? JSON.stringify(r.stats)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}

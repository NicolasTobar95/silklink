import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import type { GroupDetail } from "@shared/api";
import { GROUP_CAPACITY } from "@shared/enums";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Seda } from "@/components/ui/Seda";
import { TextField } from "@/components/ui/TextField";
import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { toUserMessage } from "@/lib/errors";
import { dayMonth } from "@/lib/fechas";
import { qk, queryClient } from "@/lib/query";
import { formatCode, invitesQuery } from "../queries";

// Invitación activa de F2 (pantallas.md, R-CG-14, R-CG-15, R-CG-22)

type Props = { detail: GroupDetail; timezone: string };

const textButton = "min-h-11 px-2 text-sm font-extrabold cursor-pointer disabled:cursor-not-allowed disabled:opacity-60";

export function InviteCard({ detail, timezone }: Props) {
  const { group, members } = detail;
  const g = group.id;
  const invites = useQuery(invitesQuery(g));
  const [opciones, setOpciones] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const lleno = members.length >= GROUP_CAPACITY[group.kind];

  if (lleno && group.kind === "pareja") {
    return (
      <section aria-labelledby="inv-titulo" className="flex items-center gap-4 rounded-panel bg-pink p-[22px]">
        <Seda pose="corazon" size={110} />
        <div className="flex flex-col gap-1">
          <h2 id="inv-titulo" className="m-0 font-display text-xl font-semibold">
            La pareja está completa
          </h2>
          <p className="m-0 text-[15px] leading-[1.45] font-semibold text-navy-2">
            No se pueden crear invitaciones nuevas. Si quieren sumar a más gente, creen un grupo.
          </p>
        </div>
      </section>
    );
  }
  if (lleno) {
    return (
      <section aria-labelledby="inv-titulo" className="rounded-panel bg-pink p-[22px]">
        <h2 id="inv-titulo" className="m-0 font-display text-xl font-semibold">
          El grupo está completo.
        </h2>
      </section>
    );
  }

  const refrescar = () => queryClient.invalidateQueries({ queryKey: qk.invites(g) });

  async function crear(body: { maxUses?: number; expiresInDays?: number } = {}) {
    setOcupado(true);
    try {
      await api(`/api/g/${g}/invitaciones`, { method: "POST", body });
      await refrescar();
    } catch (err) {
      toast(toUserMessage(err));
    } finally {
      setOcupado(false);
    }
  }

  // En pareja no hay nada que elegir: 1 uso y 7 días (R-CG-15)
  const nueva = () => (group.kind === "grupo" ? setOpciones(true) : void crear());
  const dialogo = <OpcionesInvitacion open={opciones} onOpenChange={setOpciones} onCrear={crear} />;
  const activa = invites.data?.invites[0];

  if (invites.isPending) return <section aria-busy="true" className="h-[220px] rounded-panel bg-pink" />;

  if (!activa) {
    return (
      <section aria-labelledby="inv-titulo" className="flex flex-col gap-3 rounded-panel bg-pink p-4 lg:p-[22px]">
        <h2 id="inv-titulo" className="mx-1 my-0 font-display text-[19px] font-semibold lg:text-xl">
          Invitación activa
        </h2>
        <Button onClick={nueva} loading={ocupado}>
          Crear invitación
        </Button>
        {dialogo}
      </section>
    );
  }

  async function compartir(url: string) {
    // Web Share API en el teléfono; si no existe, copiar (F2)
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `Únete a ${group.name} en SilkLink`, url });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    await copiar(url, "Link copiado");
  }

  async function copiar(texto: string, aviso: string) {
    try {
      await navigator.clipboard.writeText(texto);
      toast(aviso);
    } catch {
      toast("No se pudo copiar. Mantén presionado para copiarlo a mano.");
    }
  }

  async function revocar(id: string) {
    setOcupado(true);
    try {
      await api(`/api/g/${g}/invitaciones/${id}/revocar`, { method: "POST" });
      await refrescar();
    } catch (err) {
      toast(toUserMessage(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section aria-labelledby="inv-titulo" className="flex flex-col gap-3 rounded-panel bg-pink p-4 lg:p-[22px]">
      <h2 id="inv-titulo" className="mx-1 my-0 font-display text-[19px] font-semibold lg:text-xl">
        Invitación activa
      </h2>
      <div className="flex flex-col gap-1 rounded-input bg-surface px-4 py-3.5">
        <span className="font-display text-[28px] font-semibold tracking-[.14em]">{formatCode(activa.code)}</span>
        <span className="text-sm font-bold text-ink-soft">
          {activa.uses} de {activa.maxUses} usos · vence el {dayMonth(activa.expiresAt, timezone)}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button size="md" onClick={() => void compartir(activa.url)}>
          Compartir link
        </Button>
        <Button size="md" variant="secondary" onClick={() => void copiar(activa.code, "Código copiado")}>
          Copiar código
        </Button>
      </div>
      <div className="flex justify-between">
        {/* Botones de texto: el variant "link" del Button es royal y aquí van navy y coral (mockup) */}
        <button type="button" className={textButton} disabled={ocupado} onClick={nueva}>
          Nueva invitación
        </button>
        <button type="button" className={`${textButton} text-coral-dark`} disabled={ocupado} onClick={() => void revocar(activa.id)}>
          Revocar
        </button>
      </div>
      {dialogo}
    </section>
  );
}

/** En grupo se eligen usos (1–20) y días (1–30) (R-CG-15) */
function OpcionesInvitacion({ open, onOpenChange, onCrear }: { open: boolean; onOpenChange: (o: boolean) => void; onCrear: (b: { maxUses: number; expiresInDays: number }) => Promise<void> }) {
  const [usos, setUsos] = useState("10");
  const [dias, setDias] = useState("7");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const maxUses = Number(usos);
    const expiresInDays = Number(dias);
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 20 || !Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 30) {
      return setError("Usos de 1 a 20 y días de 1 a 30.");
    }
    setError(null);
    setEnviando(true);
    await onCrear({ maxUses, expiresInDays });
    setEnviando(false);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Nueva invitación" width="sm">
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {error && <Banner tone="error">{error}</Banner>}
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Usos" type="number" inputMode="numeric" min={1} max={20} value={usos} onChange={(e) => setUsos(e.target.value)} onSurface />
          <TextField label="Días" type="number" inputMode="numeric" min={1} max={30} value={dias} onChange={(e) => setDias(e.target.value)} onSurface />
        </div>
        <Button type="submit" loading={enviando}>
          Crear invitación
        </Button>
      </form>
    </Dialog>
  );
}

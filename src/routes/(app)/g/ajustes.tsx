import { useState, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { GROUP_CAPACITY } from "@shared/enums";
import { groupNameSchema } from "@shared/schemas/grupos";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { toast } from "@/components/ui/Toast";
import { ConfirmDialog } from "@/features/grupos/components/ConfirmDialog";
import { InviteCard } from "@/features/grupos/components/InviteCard";
import { groupKindLabel } from "@/features/grupos/queries";
import { api } from "@/lib/api";
import { toUserMessage } from "@/lib/errors";
import { formatInstant } from "@/lib/fechas";
import { qk, queryClient } from "@/lib/query";
import { useGroup } from "./layout";

// F2 · Ajustes del grupo (pantallas.md; R-CG-11, R-CG-13, R-CG-22..25, R-CG-28)

type Confirmacion = { kind: "quitar"; userId: string; name: string } | { kind: "salir" } | { kind: "archivar" };

const seccion = "flex flex-col rounded-panel bg-surface shadow-card";

export function AjustesGrupo() {
  const { detail, me } = useGroup();
  const { group, members } = detail;
  const navigate = useNavigate();
  const yo = me.user.id;
  const soyOwner = members.some((m) => m.userId === yo && m.role === "owner");
  const [confirmar, setConfirmar] = useState<Confirmacion | null>(null);

  // Al salir, el rol pasa al integrante activo más antiguo (R-CG-23); members viene por orden de ingreso
  const sucesor = members.find((m) => m.userId !== yo && !m.deactivated);

  const refrescar = () => queryClient.invalidateQueries({ queryKey: qk.group(group.id) });
  const irAlInicio = () => {
    queryClient.removeQueries({ queryKey: qk.group(group.id) });
    queryClient.removeQueries({ queryKey: qk.me });
    navigate("/inicio", { replace: true });
  };

  async function onConfirm() {
    if (!confirmar) return;
    if (confirmar.kind === "quitar") {
      await api(`/api/g/${group.id}/integrantes/${confirmar.userId}/quitar`, { method: "POST" });
      await refrescar();
      return;
    }
    await api(`/api/g/${group.id}/${confirmar.kind === "salir" ? "salir" : "archivar"}`, { method: "POST" });
    irAlInicio();
  }

  const textos: Record<Confirmacion["kind"], { title: string; description: string; label: string }> = {
    quitar: {
      title: confirmar?.kind === "quitar" ? `¿Quitar a ${confirmar.name}?` : "",
      description: "Lo que creó se queda en el grupo.",
      label: "Quitar del grupo",
    },
    salir: { title: `¿Salir de ${group.name}?`, description: "Lo que creaste se queda en el grupo.", label: "Salir del grupo" },
    archivar: { title: `¿Archivar ${group.name}?`, description: "El grupo desaparece para todos. Lo que guardaron no se borra.", label: "Archivar grupo" },
  };
  const t = confirmar ? textos[confirmar.kind] : null;

  return (
    <main className="flex flex-col gap-3.5 px-3.5 pt-3.5 lg:gap-5 lg:px-8 lg:pt-[26px] lg:pb-8">
      <header className="flex items-center gap-3 lg:hidden">
        <Link to={`/g/${group.id}/mas`} aria-label="Volver" className="flex size-[52px] items-center justify-center rounded-full bg-surface text-navy shadow-float">
          <ArrowLeft size={22} strokeWidth={2.4} aria-hidden="true" />
        </Link>
        <h1 className="m-0 font-display text-2xl font-semibold">Ajustes del grupo</h1>
      </header>
      <h1 className="m-0 hidden font-display text-[32px] font-semibold lg:block">
        Ajustes del <em className="font-accent font-normal text-coral">grupo</em>
      </h1>

      <div className="grid items-start gap-3.5 lg:grid-cols-[repeat(auto-fit,minmax(min(420px,100%),1fr))] lg:gap-5">
        <div className="flex flex-col gap-3.5 lg:gap-5">
          <Nombre key={group.name} groupId={group.id} name={group.name} meta={`${groupKindLabel(group.kind)} · creado el ${formatInstant(group.createdAt, me.profile.timezone, "d 'de' MMMM 'de' yyyy").toLowerCase()}`} />

          <section aria-labelledby="integrantes" className={`${seccion} gap-1 p-2.5 lg:gap-1.5 lg:p-[18px]`}>
            <h2 id="integrantes" className="mx-2 my-1.5 font-display text-[19px] font-semibold lg:text-xl">
              Integrantes{" "}
              <span className="font-sans text-[15px] font-bold text-ink-soft">
                {members.length} de {GROUP_CAPACITY[group.kind]}
              </span>
            </h2>
            <ul className="m-0 flex list-none flex-col p-0">
              {members.map((m, i) => {
                const etiquetas = [m.role === "owner" ? "Creador/a" : null, m.userId === yo ? "tú" : null].filter(Boolean).join(" · ");
                return (
                  <li key={m.userId} className="flex min-h-[54px] items-center gap-3 px-2 py-1.5">
                    <Avatar name={m.displayName} colorIndex={i} src={m.avatarUrl} deactivated={m.deactivated} size={44} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-base font-extrabold">{m.displayName}</span>
                      {m.deactivated && <span className="text-[13px] font-bold text-ink-soft">cuenta desactivada</span>}
                    </span>
                    {etiquetas && (
                      <span className={`rounded-chip px-2.5 py-1 text-xs font-extrabold ${m.role === "owner" ? "bg-cream" : "bg-blue-tint"}`}>
                        {etiquetas.charAt(0).toUpperCase() + etiquetas.slice(1)}
                      </span>
                    )}
                    {soyOwner && m.userId !== yo && (
                      <button
                        type="button"
                        onClick={() => setConfirmar({ kind: "quitar", userId: m.userId, name: m.displayName })}
                        className="h-11 shrink-0 rounded-full bg-sky px-4 text-sm font-extrabold text-coral-dark cursor-pointer"
                      >
                        Quitar del grupo
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <div className="flex flex-col gap-3.5 lg:gap-5">
          <InviteCard detail={detail} timezone={me.profile.timezone} />

          <section aria-labelledby="salir" className={`${seccion} gap-3 p-[18px] lg:p-[22px]`}>
            <h2 id="salir" className="m-0 font-display text-xl font-semibold">
              Salir o archivar
            </h2>
            <p className="m-0 text-[15px] leading-[1.45] font-semibold text-navy-2">
              Lo que creaste se queda en el grupo.
              {soyOwner && sucesor && ` Si sales, ${sucesor.displayName} pasa a ser quien administra.`}
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Button variant="danger-soft" size="md" onClick={() => setConfirmar({ kind: "salir" })}>
                Salir del grupo
              </Button>
              {soyOwner && (
                <Button variant="danger-soft" size="md" onClick={() => setConfirmar({ kind: "archivar" })}>
                  Archivar grupo
                </Button>
              )}
            </div>
          </section>
        </div>
      </div>

      {t && (
        <ConfirmDialog
          open={confirmar !== null}
          onOpenChange={(o) => !o && setConfirmar(null)}
          title={t.title}
          description={t.description}
          confirmLabel={t.label}
          onConfirm={onConfirm}
        />
      )}
    </main>
  );
}

/** Nombre editable (R-CG-11): en escritorio con "Guardar"; en móvil se guarda al salir del campo */
function Nombre({ groupId, name, meta }: { groupId: string; name: string; meta: string }) {
  const [valor, setValor] = useState(name);
  const [error, setError] = useState<string>();
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    const parsed = groupNameSchema.safeParse(valor);
    if (!parsed.success) return setError("Ponle un nombre de hasta 50 caracteres.");
    setError(undefined);
    if (parsed.data === name) return;
    setGuardando(true);
    try {
      await api(`/api/g/${groupId}`, { method: "PATCH", body: { name: parsed.data } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.groupDetail(groupId) }),
        queryClient.invalidateQueries({ queryKey: qk.me }),
      ]);
      toast("Nombre guardado");
    } catch (err) {
      setError(toUserMessage(err));
    } finally {
      setGuardando(false);
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void guardar();
  };
  const esMovil = () => !window.matchMedia("(min-width: 1024px)").matches;

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-1.5 lg:gap-2.5 lg:rounded-panel lg:bg-surface lg:p-[22px] lg:shadow-card">
      <label htmlFor="nombre-grupo" className="ml-1.5 text-[15px] font-extrabold lg:ml-0 lg:font-display lg:text-xl lg:font-semibold">
        Nombre del grupo
      </label>
      <div className="flex gap-2.5">
        <input
          id="nombre-grupo"
          value={valor}
          maxLength={50}
          onChange={(e) => setValor(e.target.value)}
          onBlur={() => esMovil() && void guardar()}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "nombre-grupo-error" : undefined}
          className="h-14 min-w-0 flex-1 rounded-input border-2 border-transparent bg-surface px-[18px] font-display text-lg font-semibold text-navy outline-none focus:border-royal lg:bg-sky"
        />
        {/* El Button trae inline-flex: el "solo escritorio" va en un envoltorio */}
        <span className="hidden lg:block">
          <Button type="submit" size="lg" loading={guardando}>
            Guardar
          </Button>
        </span>
      </div>
      {error && (
        <p id="nombre-grupo-error" className="m-0 text-sm font-bold text-coral-dark">
          {error}
        </p>
      )}
      <span className="hidden text-sm font-bold text-ink-soft lg:inline">{meta}</span>
    </form>
  );
}

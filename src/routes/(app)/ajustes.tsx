import { useState, type FormEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check } from "lucide-react";
import { Link, useNavigate } from "react-router";
import type { MeResponse } from "@shared/api";
import { displayNameSchema, type UpdateProfileInput } from "@shared/schemas/perfil";
import { Sidebar } from "@/components/shell/Sidebar";
import { Button } from "@/components/ui/Button";
import { Seda } from "@/components/ui/Seda";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/Toast";
import { CambiarContrasena } from "@/features/cuentas/components/CambiarContrasena";
import { CambiarFoto } from "@/features/cuentas/components/CambiarFoto";
import { Desactivar } from "@/features/cuentas/components/Desactivar";
import { ZonaHoraria } from "@/features/cuentas/components/ZonaHoraria";
import { groupDetailQuery } from "@/features/grupos/queries";
import { desactivarPush } from "@/features/push/push";
import { useDevicePush } from "@/features/push/useDevicePush";
import { api } from "@/lib/api";
import { signOut } from "@/lib/auth";
import { toUserMessage } from "@/lib/errors";
import { borrarPortadas } from "@/lib/portadas";
import { qk, queryClient } from "@/lib/query";
import { fetchMe } from "@/lib/session";

// F3 · Mi cuenta (pantallas.md; R-CG-07, R-CG-26). En escritorio va con la barra lateral del último grupo.

const seccion = "flex flex-col rounded-panel bg-surface";

const guardarPerfil = (body: UpdateProfileInput) => api("/api/perfil", { method: "PATCH", body });

export function AjustesCuenta() {
  const { data: me } = useQuery({ queryKey: qk.me, queryFn: fetchMe });
  const grupo = me && (me.groups.find((g) => g.id === me.profile.lastGroupId) ?? me.groups[0]);
  const detail = useQuery({ ...groupDetailQuery(grupo?.id ?? ""), enabled: Boolean(grupo) });

  if (!me) return <div className="min-h-dvh bg-sky" aria-busy="true" />;

  return (
    <div className="min-h-dvh bg-sky lg:flex">
      {detail.data && <Sidebar detail={detail.data} me={me} />}
      <main className="mx-auto flex w-full max-w-[1100px] min-w-0 flex-1 flex-col gap-3.5 px-3.5 pt-3.5 pb-5 lg:gap-5 lg:px-8 lg:pt-[26px]">
        <header className="flex items-center gap-3 lg:hidden">
          <Link
            to={grupo ? `/g/${grupo.id}/mas` : "/inicio"}
            aria-label="Volver"
            className="flex size-[52px] items-center justify-center rounded-full bg-surface text-navy shadow-float"
          >
            <ArrowLeft size={22} strokeWidth={2.4} aria-hidden="true" />
          </Link>
          <h1 className="m-0 font-display text-2xl font-semibold">Mi cuenta</h1>
        </header>
        <h1 className="m-0 hidden font-display text-[32px] font-semibold lg:block">
          Mi <em className="font-accent font-normal text-coral">cuenta</em>
        </h1>
        {!grupo && (
          <Link to="/inicio" className="hidden self-start text-[15px] font-extrabold text-royal lg:inline">
            Volver al inicio
          </Link>
        )}

        <div className="flex flex-col gap-3.5 lg:grid lg:grid-cols-[repeat(auto-fit,minmax(min(420px,100%),1fr))] lg:items-start lg:gap-5">
          <Perfil me={me} />
          <Notificaciones me={me} className="lg:order-3" />
          <Cuenta email={me.user.email} />
        </div>
      </main>
    </div>
  );
}

function Seccion({ id, title, adorno, className, children }: { id: string; title: string; adorno?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={`${seccion} ${className ?? ""}`}>
      <h2 id={id} className={`m-0 font-display text-[19px] font-semibold lg:text-xl ${adorno ? "flex items-center justify-between gap-2" : ""}`}>
        {adorno ? <span>{title}</span> : title}
        {adorno}
      </h2>
      {children}
    </section>
  );
}

function Perfil({ me }: { me: MeResponse }) {
  async function zona(timezone: string) {
    try {
      await guardarPerfil({ timezone });
      await queryClient.invalidateQueries({ queryKey: qk.me });
      toast("Zona horaria guardada");
    } catch (err) {
      toast(toUserMessage(err));
    }
  }

  return (
    <Seccion id="c-perfil" title="Perfil" className="gap-3 p-4 lg:gap-3.5 lg:p-[22px] [&>h2]:mx-1 lg:[&>h2]:mx-0">
      <div className="flex items-center gap-3.5 rounded-[24px] bg-pink p-3 lg:gap-4 lg:p-3.5">
        <CambiarFoto name={me.profile.displayName} src={me.profile.avatarUrl} size={70} />
        <Nombre key={me.profile.displayName} name={me.profile.displayName} />
      </div>
      <ZonaHoraria value={me.profile.timezone} onChange={zona} />
    </Seccion>
  );
}

/** Se guarda al salir del campo o con Enter, como el nombre del grupo en móvil */
function Nombre({ name }: { name: string }) {
  const [valor, setValor] = useState(name);
  const [error, setError] = useState<string>();

  async function guardar() {
    const parsed = displayNameSchema.safeParse(valor);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);
    if (parsed.data === name) return;
    try {
      await guardarPerfil({ displayName: parsed.data });
      // Los grupos muestran el nombre: se refrescan junto con /api/me
      await Promise.all([queryClient.invalidateQueries({ queryKey: qk.me }), queryClient.invalidateQueries({ queryKey: ["group"] })]);
      toast("Nombre guardado");
    } catch (err) {
      setError(toUserMessage(err));
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void guardar();
  };

  return (
    <form noValidate onSubmit={onSubmit} className="flex min-w-0 flex-1 flex-col gap-1.5">
      <label htmlFor="c-nombre" className="text-sm font-extrabold">
        Nombre
      </label>
      <input
        id="c-nombre"
        value={valor}
        maxLength={40}
        autoComplete="name"
        onChange={(e) => setValor(e.target.value)}
        onBlur={() => void guardar()}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "c-nombre-error" : undefined}
        className="h-[50px] min-w-0 rounded-[18px] border-2 border-transparent bg-surface px-4 text-base font-bold text-navy outline-none focus:border-royal lg:h-[52px]"
      />
      {error && (
        <p id="c-nombre-error" className="m-0 text-sm font-bold text-coral-dark">
          {error}
        </p>
      )}
    </form>
  );
}

type Aviso = "notifyPlanReminders" | "notifyPlanCreated" | "notifyMemoryActivity";
const AVISOS: { key: Aviso; label: string; hint: string }[] = [
  { key: "notifyPlanReminders", label: "Recordatorios de planes", hint: "Antes de cada plan" },
  { key: "notifyPlanCreated", label: "Planes nuevos", hint: "Cuando alguien propone uno" },
  { key: "notifyMemoryActivity", label: "Recuerdos nuevos", hint: "Cuando alguien agrega uno" },
];

const esTelefono = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

function Notificaciones({ me, className }: { me: MeResponse; className?: string }) {
  async function cambiar(key: Aviso, value: boolean) {
    // Optimista: el interruptor cambia al tiro y vuelve atrás si falla
    const antes = queryClient.getQueryData<MeResponse>(qk.me);
    queryClient.setQueryData<MeResponse>(qk.me, (old) => old && { ...old, profile: { ...old.profile, [key]: value } });
    try {
      await guardarPerfil({ [key]: value });
    } catch (err) {
      queryClient.setQueryData(qk.me, antes);
      toast(toUserMessage(err));
    }
  }

  return (
    <Seccion id="c-notif" title="Notificaciones" adorno={<Seda pose="campana" size={64} className="-my-3" />} className={`gap-1.5 p-4 lg:gap-2.5 lg:p-[22px] [&>h2]:mx-1 [&>h2]:mb-1.5 lg:[&>h2]:mx-0 ${className ?? ""}`}>
      <EstadoDispositivo />
      {AVISOS.map((a) => (
        <Switch key={a.key} label={a.label} description={a.hint} checked={me.profile[a.key]} onCheckedChange={(v) => void cambiar(a.key, v)} className="min-h-[52px] px-1.5" />
      ))}
    </Seccion>
  );
}

/** Estado de push de este dispositivo (R-PN-18..20, AC-PN-06): mint si está activo, cream si no */
function EstadoDispositivo() {
  const push = useDevicePush();
  const aparato = esTelefono() ? "teléfono" : "computador";
  const caja = "flex flex-wrap items-center gap-2.5 rounded-[20px] px-3.5 py-2.5 lg:rounded-[22px] lg:px-4 lg:py-3";
  const texto = "min-w-0 flex-1 text-sm font-bold lg:text-[15px]";

  if (push.estado === null) return <div className={`${caja} min-h-[58px] bg-sky`} aria-busy="true" />;
  if (push.estado === "on") {
    return (
      <div className={`${caja} bg-mint text-success`}>
        <Check size={18} strokeWidth={2.6} aria-hidden="true" />
        <span className={`${texto} font-extrabold`}>Activas en este {aparato}</span>
        <button type="button" className="h-11 cursor-pointer rounded-full bg-surface px-3.5 text-[13px] font-extrabold text-success disabled:opacity-60" disabled={push.ocupado} onClick={() => void push.probar()}>
          Probar
        </button>
        <button type="button" className="h-11 w-full cursor-pointer rounded-full px-2 text-left text-[13px] font-extrabold text-success underline disabled:opacity-60 lg:w-auto" disabled={push.ocupado} onClick={() => void push.desactivar()}>
          Desactivar en este dispositivo
        </button>
      </div>
    );
  }
  return (
    <div className={`${caja} bg-cream`}>
      <span className={`${texto} text-amber-text`}>
        {push.estado === "denied"
          ? `Este ${aparato} bloqueó las notificaciones de SilkLink. Puedes permitirlas en los ajustes del navegador, en los permisos del sitio.`
          : push.estado === "unsupported"
            ? `Este navegador no puede recibir notificaciones.`
            : `Este ${aparato} todavía no recibe notificaciones.`}
      </span>
      {push.estado === "ios-needs-install" ? (
        <Link to="/instalar" className="inline-flex h-11 items-center rounded-full bg-mustard px-4 font-display text-[15px] text-navy shadow-primary">
          Instalar la app
        </Link>
      ) : push.estado === "off" ? (
        <Button size="sm" loading={push.ocupado} onClick={() => void push.activar()}>
          Activar
        </Button>
      ) : null}
    </div>
  );
}

function Cuenta({ email }: { email: string }) {
  const navigate = useNavigate();
  const [dialogo, setDialogo] = useState<"contrasena" | "desactivar" | null>(null);
  const [saliendo, setSaliendo] = useState(false);

  async function cerrarSesion() {
    setSaliendo(true);
    // Antes de cerrar la sesión: si no, la siguiente persona en este navegador recibiría las notificaciones
    await desactivarPush().catch(() => undefined);
    await signOut().catch(() => undefined);
    queryClient.clear();
    // T-89: las fotos guardadas por el service worker no quedan para la siguiente persona
    await borrarPortadas();
    navigate("/entrar", { replace: true });
  }

  // Móvil: filas de lista; escritorio: píldoras sky (AjustesCuentaEscritorioB)
  const boton =
    "h-12 rounded-[18px] px-2.5 text-left text-base font-extrabold cursor-pointer disabled:opacity-60 lg:rounded-full lg:bg-sky lg:px-[18px] lg:text-[15px]";

  return (
    <Seccion id="c-cuenta" title="Cuenta" className="gap-0.5 p-2.5 lg:gap-2 lg:p-[22px] [&>h2]:mx-2.5 [&>h2]:my-1.5 lg:[&>h2]:mx-0 lg:[&>h2]:mt-0">
      <span className="px-2.5 pb-1.5 text-[15px] font-bold text-navy-2 lg:px-0 lg:pb-0">{email}</span>
      <div className="flex flex-col gap-0.5 lg:mt-1.5 lg:flex-row lg:flex-wrap lg:gap-2">
        <button type="button" className={`${boton} text-navy`} onClick={() => setDialogo("contrasena")}>
          Cambiar contraseña
        </button>
        <button type="button" className={`${boton} text-navy`} disabled={saliendo} onClick={() => void cerrarSesion()}>
          Cerrar sesión
        </button>
        <button type="button" className={`${boton} text-coral-dark`} onClick={() => setDialogo("desactivar")}>
          Desactivar cuenta
        </button>
      </div>
      <CambiarContrasena open={dialogo === "contrasena"} onOpenChange={(o) => setDialogo(o ? "contrasena" : null)} />
      <Desactivar open={dialogo === "desactivar"} onOpenChange={(o) => setDialogo(o ? "desactivar" : null)} />
    </Seccion>
  );
}

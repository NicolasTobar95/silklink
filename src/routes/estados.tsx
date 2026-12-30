import { Link, useRouteError } from "react-router";
import { Button } from "@/components/ui/Button";
import { Seda } from "@/components/ui/Seda";

// Estados globales (pantallas.md G): error inesperado, 404 y sin conexión.

function Centro({ children }: { children: React.ReactNode }) {
  return <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">{children}</main>;
}

const irAlInicio = "inline-flex h-12 items-center rounded-full bg-surface px-5 font-display text-base font-semibold text-navy shadow-float";

/** errorElement de React Router */
export function RouteError() {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);
  return (
    <Centro>
      <Seda pose="enredada" size={160} />
      <h1 className="m-0 font-display text-[30px] leading-tight font-semibold">Algo se enredó</h1>
      <p className="m-0 max-w-sm text-base leading-[1.55] text-navy-2">Ya lo estamos revisando. Prueba de nuevo.</p>
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <Button size="md" offlineOk onClick={() => window.location.reload()}>Reintentar</Button>
        <Link to="/inicio" className={irAlInicio}>Ir al inicio</Link>
      </div>
    </Centro>
  );
}

export function NotFound() {
  return (
    <Centro>
      <Seda pose="lupa" size={160} />
      <h1 className="m-0 font-display text-[30px] leading-tight font-semibold">No encontramos esta página</h1>
      <Link to="/inicio" className={irAlInicio}>Ir al inicio</Link>
    </Centro>
  );
}

/** /offline: la muestra el service worker cuando no hay conexión (R-PL-07, tarea 0.6) */
export function Offline() {
  return (
    <Centro>
      <Seda pose="lata" size={160} eager />
      <h1 className="m-0 font-display text-[30px] leading-tight font-semibold">Sin conexión</h1>
      <p className="m-0 max-w-sm text-base leading-[1.55] text-navy-2">Revisa tu conexión y vuelve a intentarlo.</p>
      <Button size="md" offlineOk onClick={() => window.location.reload()}>Reintentar</Button>
    </Centro>
  );
}

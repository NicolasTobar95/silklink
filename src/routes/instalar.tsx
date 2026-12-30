import type { ReactNode } from "react";
import { Bell, Share, SquarePlus } from "lucide-react";
import { useNavigate } from "react-router";
import { useInstallPrompt } from "@/components/pwa/InstallPromptProvider";
import { Banner } from "@/components/ui/Banner";
import { Blob } from "@/components/ui/Blob";
import { Button } from "@/components/ui/Button";
import { Seda } from "@/components/ui/Seda";
import { toast } from "@/components/ui/Toast";

// F4 · Instalar la app (pantallas.md, R-PL-08, R-PN-20). Pública: se puede abrir con o sin sesión.
// iPhone/iPad: los tres pasos de InstalarMovilB. Android/escritorio: el diálogo nativo de beforeinstallprompt.

const PASOS = [
  { titulo: "Toca Compartir", ayuda: "El cuadrado con la flecha, abajo en Safari", mancha: "bg-blue-tint", icono: Share },
  { titulo: "Agregar a inicio", ayuda: "Baja en el menú hasta encontrarlo", mancha: "bg-pink", icono: SquarePlus },
  { titulo: "Ábrela desde el ícono", ayuda: "Y activa las notificaciones en Mi cuenta", mancha: "bg-cream", icono: Bell },
] as const;

const texto = "relative mx-1 mt-3 mb-0 text-base leading-normal font-semibold text-navy-2";

export function Instalar() {
  const navigate = useNavigate();
  const { installed, ios, safari, canPrompt, prompt } = useInstallPrompt();

  // React Router guarda la posición en el historial: si se llegó desde la app, "Ahora no" vuelve atrás
  const volver = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate("/inicio");
  };

  async function instalar() {
    if (await prompt()) toast("¡Listo! Abre SilkLink desde su ícono.");
  }

  let titulo: ReactNode;
  let cuerpo: ReactNode;
  if (installed) {
    titulo = (
      <>
        SilkLink ya está <em className="font-accent font-normal text-coral">instalada</em>
      </>
    );
    cuerpo = <p className={texto}>Ábrela desde su ícono para recibir los recordatorios.</p>;
  } else if (ios) {
    titulo = (
      <>
        Instala
        <br />
        SilkLink en tu <em className="font-accent font-normal text-coral">{/iPhone|iPod/.test(navigator.userAgent) ? "iPhone" : "iPad"}</em>
      </>
    );
    cuerpo = (
      <>
        <p className={texto}>En iPhone, los recordatorios solo llegan si la app está en tu pantalla de inicio. Son tres pasos:</p>
        {!safari && (
          <Banner tone="warning" className="mt-4">
            Abre esta página en Safari para instalarla.
          </Banner>
        )}
        <ol className="m-0 mt-[18px] flex list-none flex-col gap-3 p-0">
          {PASOS.map((p, i) => (
            <li key={p.titulo} className="flex items-center gap-3.5 rounded-card bg-surface px-4 py-3.5 shadow-float">
              <span aria-hidden="true" className={`flex size-10 shrink-0 items-center justify-center rounded-full font-display text-[19px] font-semibold ${p.mancha}`}>
                {i + 1}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-base font-extrabold">{p.titulo}</span>
                <span className="text-sm font-semibold text-ink-soft">{p.ayuda}</span>
              </span>
              <p.icono size={22} strokeWidth={2.4} aria-hidden="true" className="shrink-0" />
            </li>
          ))}
        </ol>
      </>
    );
  } else {
    titulo = (
      <>
        Instala <em className="font-accent font-normal text-coral">SilkLink</em>
      </>
    );
    cuerpo = (
      <>
        <p className={texto}>Se abre desde su ícono, en su propia ventana, y así te llegan los recordatorios.</p>
        {!canPrompt && <p className={`${texto} mt-4`}>Usa el menú del navegador y elige Instalar app.</p>}
      </>
    );
  }

  return (
    // La mancha va en el contenedor de ancho completo: dentro de la columna de 560 px quedaba cortada en escritorio
    <div className="relative min-h-dvh overflow-hidden bg-sky">
      <Blob tone="mint" shape={1} width={260} height={240} className="top-[60px] -right-[90px]" />
      <main className="relative mx-auto flex min-h-dvh max-w-[560px] flex-col px-4 pt-3.5 pb-[calc(20px+env(safe-area-inset-bottom))] lg:justify-center">
        <div className="relative mt-[18px] flex items-end justify-between gap-3 px-1">
          <h1 className="m-0 font-display text-[32px] leading-[1.05] font-semibold">{titulo}</h1>
          <Seda pose={installed ? "corazon" : "celular"} size={110} />
        </div>
        <div className="relative">{cuerpo}</div>
        <div className="relative mt-auto flex flex-col gap-2 pt-6 lg:mt-8">
          {ios && !installed && <span className="text-center text-sm font-bold text-ink-soft">Requiere iOS 16.4 o superior.</span>}
          {!ios && !installed && canPrompt && <Button onClick={() => void instalar()}>Instalar SilkLink</Button>}
          <Button variant="secondary" onClick={volver}>
            {installed ? "Volver" : "Ahora no"}
          </Button>
        </div>
      </main>
    </div>
  );
}

import { useState } from "react";
import { X } from "lucide-react";
import { Link } from "react-router";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { useInstallPrompt } from "./InstallPromptProvider";

// Banner de instalación propio (R-PL-08) en las pantallas del grupo. Android/escritorio con Chromium:
// abre el diálogo nativo. iPhone/iPad: lleva a la guía de /instalar (R-PN-20). Al descartarlo no vuelve
// en 30 días; la fecha vive en localStorage, que puede no existir (modo privado): entonces se muestra.

const KEY = "silklink:instalar-descartado";
export const DESCARTE_MS = 30 * 24 * 60 * 60 * 1000;

function descartadoHace(): number | null {
  try {
    const v = Number(localStorage.getItem(KEY));
    return Number.isFinite(v) && v > 0 ? Date.now() - v : null;
  } catch {
    return null;
  }
}

function guardarDescarte() {
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Sin almacenamiento solo se oculta mientras dure la página
  }
}

export function InstallBanner({ className }: { className?: string }) {
  const { installed, ios, canPrompt, prompt } = useInstallPrompt();
  const [oculto, setOculto] = useState(() => {
    const hace = descartadoHace();
    return hace !== null && hace < DESCARTE_MS;
  });

  if (oculto || installed || !(canPrompt || ios)) return null;

  const descartar = () => {
    guardarDescarte();
    setOculto(true);
  };

  return (
    <div className={className}>
      <Banner
        tone="warning"
        action={
          <span className="flex items-center gap-1.5">
            {ios ? (
              <Link to="/instalar" className="flex h-11 items-center rounded-full bg-mustard px-4 font-display text-[15px] font-semibold text-navy">
                Cómo instalar
              </Link>
            ) : (
              <Button size="sm" onClick={() => void prompt()}>
                Instalar
              </Button>
            )}
            <button
              type="button"
              aria-label="Ocultar aviso de instalación"
              onClick={descartar}
              className="flex size-11 items-center justify-center rounded-full text-amber-dark cursor-pointer"
            >
              <X size={20} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </span>
        }
      >
        Instala SilkLink para recibir los recordatorios.
      </Banner>
    </div>
  );
}

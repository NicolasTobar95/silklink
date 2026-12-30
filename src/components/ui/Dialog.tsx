import type { ReactNode } from "react";
import * as RDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useReturnFocus } from "@/lib/useReturnFocus";

// sistema-visual.md §7.12 (escritorio): centrado, radio 40, fondo blanco, padding 28–30,
// fondo detrás --overlay, botón cerrar circular sky arriba a la derecha.
// Radix atrapa el foco, cierra con Escape y devuelve el foco al disparador.
type Props = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** Acciones destructivas: role="alertdialog" (§7.12) */
  alert?: boolean;
  width?: "sm" | "md" | "lg";
};

export function Dialog({ open, onOpenChange, trigger, title, description, children, footer, alert, width = "md" }: Props) {
  const onCloseAutoFocus = useReturnFocus(open, Boolean(trigger));
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <RDialog.Trigger asChild>{trigger}</RDialog.Trigger>}
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-40 bg-(--overlay)" />
        <RDialog.Content
          onCloseAutoFocus={onCloseAutoFocus}
          role={alert ? "alertdialog" : "dialog"}
          className={cn(
            "fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto",
            "rounded-dialog bg-surface p-7 shadow-dialog outline-none",
            width === "sm" ? "max-w-[480px]" : width === "md" ? "max-w-[820px]" : "max-w-[1000px]",
          )}
        >
          <div className="mb-5 flex items-start gap-4 pr-14">
            <div className="flex flex-col gap-1.5">
              <RDialog.Title className="m-0 font-display text-[26px] leading-tight font-semibold text-navy">{title}</RDialog.Title>
              {description ? (
                <RDialog.Description className="m-0 text-base leading-[1.55] text-navy-2">{description}</RDialog.Description>
              ) : (
                <RDialog.Description className="sr-only">{typeof title === "string" ? title : "Diálogo"}</RDialog.Description>
              )}
            </div>
          </div>
          <RDialog.Close
            aria-label="Cerrar"
            className="absolute top-6 right-6 flex size-12 items-center justify-center rounded-full bg-sky text-navy cursor-pointer"
          >
            <X size={22} strokeWidth={2.4} aria-hidden="true" />
          </RDialog.Close>
          {children}
          {footer && <div className="mt-6 flex flex-wrap justify-end gap-3">{footer}</div>}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export const DialogClose = RDialog.Close;

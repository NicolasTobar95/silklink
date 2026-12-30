import type { ReactNode } from "react";
import * as RDialog from "@radix-ui/react-dialog";
import { cn } from "@/lib/cn";
import { useReturnFocus } from "@/lib/useReturnFocus";

// sistema-visual.md §7.12 (móvil): hoja inferior para selecciones cortas (cambiar grupo, filtros, estado),
// radio superior 32 y asa. Los formularios largos en móvil van a pantalla completa, no en esta hoja.
type Props = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
  title: ReactNode;
  /** Visible arriba; si es false, el título queda solo para lectores de pantalla */
  showTitle?: boolean;
  children?: ReactNode;
};

export function Sheet({ open, onOpenChange, trigger, title, showTitle = true, children }: Props) {
  const onCloseAutoFocus = useReturnFocus(open, Boolean(trigger));
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <RDialog.Trigger asChild>{trigger}</RDialog.Trigger>}
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-40 bg-(--overlay)" />
        <RDialog.Content
          onCloseAutoFocus={onCloseAutoFocus}
          // Al abrir, el foco va a la hoja y no al primer campo: en el teléfono no se abre el teclado hasta que la
          // persona toca el buscador (T-54)
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement | null)?.focus();
          }}
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-[32px] bg-surface px-4 pt-3 shadow-dialog outline-none",
            "pb-[calc(16px+env(safe-area-inset-bottom))]",
            "transition-transform duration-(--duration-base) ease-(--ease-soft) data-[state=closed]:translate-y-full",
          )}
        >
          <div aria-hidden="true" className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-switch-off" />
          <RDialog.Title className={cn("m-0 mb-3 font-display text-xl font-semibold text-navy", !showTitle && "sr-only")}>
            {title}
          </RDialog.Title>
          <RDialog.Description className="sr-only">{typeof title === "string" ? title : "Opciones"}</RDialog.Description>
          {children}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export const SheetClose = RDialog.Close;

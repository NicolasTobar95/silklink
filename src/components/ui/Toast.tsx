import { Toaster as Sonner, toast } from "sonner";

// sistema-visual.md §7.22: píldora navy, texto blanco 15 px 700, abajo al centro, 4 s.
// En móvil queda por encima de la barra inferior (76 px + 16 px de margen).
export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      duration={4000}
      offset={{ bottom: 24 }}
      mobileOffset={{ bottom: 108 }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: "flex items-center gap-3 rounded-full bg-navy px-5 py-3.5 text-[15px] font-bold text-white shadow-float",
          // "Deshacer" en mustard (§7.22)
          actionButton: "ml-1 rounded-full bg-mustard px-3.5 py-1.5 font-display text-navy cursor-pointer",
          cancelButton: "ml-1 rounded-full bg-white/15 px-3.5 py-1.5 text-white cursor-pointer",
        },
      }}
    />
  );
}

export { toast };

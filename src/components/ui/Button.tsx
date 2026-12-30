import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useCanSave } from "@/lib/online";

// sistema-visual.md §7.1
export type ButtonVariant = "primary" | "secondary" | "royal" | "danger" | "danger-soft" | "link";
export type ButtonSize = "lg" | "md" | "sm";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-mustard text-navy font-display shadow-primary",
  secondary: "bg-surface text-navy font-display shadow-float",
  royal: "bg-royal text-white font-display",
  danger: "bg-coral-dark text-white font-display",
  "danger-soft": "bg-tint text-coral-dark font-sans font-extrabold",
  link: "bg-transparent text-royal font-sans font-extrabold px-2!",
};

const sizes: Record<ButtonSize, string> = {
  lg: "h-14 px-6 text-[17px]",
  md: "h-12 px-5 text-base",
  sm: "h-11 px-4 text-[15px]",
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Dentro de tarjetas blancas: el secundario va en sky y sin sombra */
  onSurface?: boolean;
  icon?: ReactNode;
  loading?: boolean;
  /**
   * Sin conexión los botones que guardan (principal, royal, peligro o submit) se deshabilitan (pantallas.md G).
   * true para los que sirven igual sin red ("Reintentar", navegar).
   */
  offlineOk?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = "primary", size = "lg", onSurface, icon, loading, disabled, className, children, type = "button", offlineOk, ...rest },
  ref,
) {
  const canSave = useCanSave();
  const guarda = type === "submit" || (variant !== "secondary" && variant !== "link");
  const isDisabled = disabled || loading || (!canSave && guarda && !offlineOk);
  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        "relative inline-flex min-h-11 items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap",
        "transition-[transform,filter] duration-(--duration-fast) ease-(--ease-soft)",
        "enabled:hover:brightness-96 enabled:active:scale-97 cursor-pointer disabled:cursor-not-allowed",
        sizes[size],
        // Una sola clase de color por estado: en Tailwind no gana la última clase escrita
        isDisabled && !loading
          ? cn("bg-surface text-ink-soft shadow-none", variant === "link" ? "font-sans font-extrabold px-2!" : "font-display")
          : variant === "secondary" && onSurface
            ? "bg-sky text-navy font-display"
            : variants[variant],
        className,
      )}
      {...rest}
    >
      {/* cargando: tres puntos animados con el mismo ancho del texto */}
      <span className={cn("inline-flex items-center gap-2", loading && "invisible")}>
        {icon}
        {children}
      </span>
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center gap-1" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-2 rounded-full bg-current animate-puntos" style={{ animationDelay: `${i * 0.15}s` }} />
          ))}
        </span>
      )}
      {loading && <span className="sr-only">Cargando</span>}
    </button>
  );
});

import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/cn";
import { FieldError, FieldLabel } from "./Field";

// sistema-visual.md §7.3
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
  label: string;
  /** Búsqueda u otro contexto evidente: la etiqueta existe pero no se ve */
  hideLabel?: boolean;
  optional?: boolean;
  hint?: ReactNode;
  error?: string;
  /** Sobre una tarjeta blanca el campo va en sky */
  onSurface?: boolean;
  /** Código de invitación: Fredoka grande, mayúsculas y espaciado (§7.3) */
  code?: boolean;
};

export const fieldBox = (onSurface: boolean | undefined, error: boolean) =>
  cn(
    "w-full rounded-input border-2 text-navy placeholder:text-ink-soft outline-none",
    "transition-colors duration-(--duration-fast)",
    onSurface ? "bg-sky" : "bg-surface",
    error ? "border-coral-dark" : "border-transparent focus:border-royal",
  );

export const TextField = forwardRef<HTMLInputElement, Props>(function TextField(
  { label, hideLabel, optional, hint, error, onSurface, code, type = "text", className, id, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = hint ? `${inputId}-ayuda` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <FieldLabel htmlFor={inputId} hidden={hideLabel} optional={optional}>
        {label}
      </FieldLabel>
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          type={isPassword && showPassword ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
          className={cn(
            fieldBox(onSurface, Boolean(error)),
            "h-14 px-[18px] text-base font-semibold",
            isPassword && "pr-14",
            code && "font-display text-2xl uppercase tracking-[.14em]",
          )}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            aria-pressed={showPassword}
            className="absolute top-1/2 right-1 flex size-12 -translate-y-1/2 items-center justify-center rounded-full text-ink-soft cursor-pointer"
          >
            {showPassword ? <EyeOff size={20} strokeWidth={2.4} /> : <Eye size={20} strokeWidth={2.4} />}
          </button>
        )}
      </div>
      {hint && !error && (
        <p id={hintId} className="text-sm font-bold text-ink-soft">
          {hint}
        </p>
      )}
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
});

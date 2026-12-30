import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

// sistema-visual.md §7.2: siempre con aria-label
type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> & {
  "aria-label": string;
  icon: ReactNode;
  /** Dentro de tarjetas blancas: fondo sky sin sombra */
  onSurface?: boolean;
  size?: "md" | "lg";
};

export const IconButton = forwardRef<HTMLButtonElement, Props>(function IconButton(
  { icon, onSurface, size = "md", className, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full text-navy cursor-pointer",
        "transition-transform duration-(--duration-fast) ease-(--ease-soft) active:scale-97",
        size === "md" ? "size-12" : "size-[54px]",
        onSurface ? "bg-sky" : "bg-surface shadow-float",
        className,
      )}
      {...rest}
    >
      {icon}
    </button>
  );
});

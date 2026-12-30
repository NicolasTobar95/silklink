import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";

// sistema-visual.md §7.21: input checkbox real con role="switch"; toda la fila es clicable
type Props = {
  label: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
};

export function Switch({ label, description, checked, onCheckedChange, disabled, className }: Props) {
  const id = useId();
  const descId = description ? `${id}-desc` : undefined;
  return (
    <label htmlFor={id} className={cn("flex min-h-11 items-center gap-4 cursor-pointer", disabled && "cursor-not-allowed opacity-60", className)}>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-base font-bold text-navy">{label}</span>
        {description && <span id={descId} className="text-sm font-semibold text-ink-soft">{description}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          aria-describedby={descId}
          onChange={(e) => onCheckedChange(e.target.checked)}
          className="peer absolute inset-0 m-0 size-full cursor-[inherit] opacity-0"
        />
        <span
          aria-hidden="true"
          className={cn(
            "h-8 w-[54px] rounded-2xl transition-colors duration-(--duration-fast)",
            "peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-royal",
            checked ? "bg-royal" : "bg-switch-off",
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-[3px] left-[3px] size-[26px] rounded-full bg-white shadow-float transition-transform duration-(--duration-fast) ease-(--ease-soft)",
            checked && "translate-x-[22px]",
          )}
        />
      </span>
    </label>
  );
}

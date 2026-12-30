import { useId } from "react";
import * as RSelect from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { FieldError, FieldLabel } from "./Field";
import { fieldBox } from "./TextField";

// sistema-visual.md §7.3, con Radix Select (teclado y lector de pantalla)
export type SelectOption = { value: string; label: string; disabled?: boolean };

type Props = {
  label: string;
  hideLabel?: boolean;
  optional?: boolean;
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  error?: string;
  onSurface?: boolean;
  disabled?: boolean;
  name?: string;
  className?: string;
};

export function Select({ label, hideLabel, optional, options, error, onSurface, placeholder = "Elige una opción", className, ...rest }: Props) {
  const id = useId();
  const labelId = `${id}-etiqueta`;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <FieldLabel id={labelId} hidden={hideLabel} optional={optional}>
        {label}
      </FieldLabel>
      <RSelect.Root {...rest}>
        <RSelect.Trigger
          aria-labelledby={labelId}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          className={cn(
            fieldBox(onSurface, Boolean(error)),
            "flex h-14 items-center justify-between gap-2 px-[18px] text-left text-base font-semibold cursor-pointer data-placeholder:text-ink-soft",
          )}
        >
          <RSelect.Value placeholder={placeholder} />
          <RSelect.Icon>
            <ChevronDown size={20} strokeWidth={2.4} aria-hidden="true" />
          </RSelect.Icon>
        </RSelect.Trigger>
        <RSelect.Portal>
          <RSelect.Content
            position="popper"
            sideOffset={8}
            className="z-50 max-h-80 min-w-(--radix-select-trigger-width) overflow-hidden rounded-input bg-surface p-1.5 shadow-dialog"
          >
            <RSelect.Viewport>
              {options.map((o) => (
                <RSelect.Item
                  key={o.value}
                  value={o.value}
                  disabled={o.disabled}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-[14px] px-3.5 text-base font-semibold text-navy outline-none cursor-pointer data-highlighted:bg-sky data-[state=checked]:font-extrabold data-disabled:cursor-default data-disabled:text-ink-soft"
                >
                  <RSelect.ItemText>{o.label}</RSelect.ItemText>
                  <RSelect.ItemIndicator>
                    <Check size={18} strokeWidth={2.4} aria-hidden="true" />
                  </RSelect.ItemIndicator>
                </RSelect.Item>
              ))}
            </RSelect.Viewport>
          </RSelect.Content>
        </RSelect.Portal>
      </RSelect.Root>
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}

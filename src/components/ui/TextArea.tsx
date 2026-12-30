import { forwardRef, useId, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { FieldError, FieldLabel } from "./Field";
import { fieldBox } from "./TextField";

// sistema-visual.md §7.3: alto automático, padding 14 × 18, radio 20
type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  hideLabel?: boolean;
  optional?: boolean;
  error?: string;
  onSurface?: boolean;
};

export const TextArea = forwardRef<HTMLTextAreaElement, Props>(function TextArea(
  { label, hideLabel, optional, error, onSurface, className, id, rows = 4, ...rest },
  ref,
) {
  const autoId = useId();
  const areaId = id ?? autoId;
  const errorId = error ? `${areaId}-error` : undefined;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <FieldLabel htmlFor={areaId} hidden={hideLabel} optional={optional}>
        {label}
      </FieldLabel>
      <textarea
        ref={ref}
        id={areaId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        className={cn(fieldBox(onSurface, Boolean(error)), "field-sizing-content min-h-28 resize-none px-[18px] py-3.5 text-base leading-[1.55] font-semibold")}
        {...rest}
      />
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
});

/** Une clases condicionales. Sin dependencia nueva (no usamos clsx). */
export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

// Formularios de acceso (spec 01 R-CG-01), compartidos entre la SPA y el Worker.
import { z } from "zod";

export const PASSWORD_RULE = "Mínimo 8 caracteres, con una letra y un número.";

export const passwordSchema = z
  .string()
  .min(8, PASSWORD_RULE)
  .regex(/\p{L}/u, PASSWORD_RULE)
  .regex(/\d/, PASSWORD_RULE);

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Revisa el correo."));

export const signUpSchema = z.object({
  name: z.string().trim().min(1, "Escribe tu nombre.").max(40, "Máximo 40 caracteres."),
  email: emailSchema,
  password: passwordSchema,
});

export const signInSchema = z.object({ email: emailSchema, password: z.string().min(1, "Escribe tu contraseña.") });

/** `next` solo acepta rutas internas: empieza con "/" y no con "//" (patrones §1.5) */
export function safeNext(next: string | null | undefined, fallback = "/inicio"): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

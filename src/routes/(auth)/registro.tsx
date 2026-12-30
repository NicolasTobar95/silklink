import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Clock } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { z } from "zod";
import { passwordSchema, PASSWORD_RULE, safeNext, signUpSchema } from "@shared/schemas/cuentas";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { AuthLayout, AuthTitle } from "@/features/cuentas/components/AuthLayout";
import { api } from "@/lib/api";
import { signUp } from "@/lib/auth";
import { toUserMessage } from "@/lib/errors";
import { qk, queryClient } from "@/lib/query";

// A2 · Crear cuenta (pantallas.md, R-CG-01..03, R-CG-18). Un solo paso: sin verificación de correo (D-19).

/** Zona del navegador (R-CG-02); el Worker usa UTC si no es válida */
const timezone = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
})();
const ciudad = (timezone.split("/").pop() ?? timezone).replace(/_/g, " ");

const inviteCode = (next: string | null) => next?.match(/^\/invitar\/([^/?#]+)$/)?.[1] ?? null;

export function Registro() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next");
  const code = inviteCode(next);
  // A un anónimo la vista previa solo le dice si la invitación es válida (R-CG-17, T-35)
  const invitacion = useQuery({
    queryKey: ["invitacion", code],
    queryFn: () => api<{ status: string }>(`/api/invitaciones/${encodeURIComponent(code ?? "")}`),
    enabled: code !== null,
  });

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Validación en vivo de la contraseña al salir del campo (A2)
  const validarPassword = () =>
    setErrors((e) => ({ ...e, password: password && !passwordSchema.safeParse(password).success ? PASSWORD_RULE : undefined }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = signUpSchema.safeParse({ name, email, password });
    if (!parsed.success) {
      const f = z.flattenError(parsed.error).fieldErrors;
      setErrors({ name: f.name?.[0], email: f.email?.[0], password: f.password?.[0] });
      return;
    }
    setErrors({});
    setError(null);
    setEnviando(true);
    try {
      await signUp({ ...parsed.data, timezone });
      queryClient.removeQueries({ queryKey: qk.me });
      // R-CG-18: si venía de una invitación, se acepta al terminar sin volver a ingresar el código.
      // Si ya no sirve (vencida, grupo lleno…), /invitar/{code} muestra el motivo.
      if (code) {
        const unido = await api<{ groupId: string }>(`/api/invitaciones/${encodeURIComponent(code)}/aceptar`, { method: "POST" }).catch(() => null);
        if (unido) return navigate(`/g/${unido.groupId}/mapa`, { replace: true });
      }
      navigate(safeNext(next), { replace: true });
    } catch (err) {
      setError(toUserMessage(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <AuthLayout tab="registro">
      <div className="-mt-2.5 flex items-center lg:hidden">
        <Link
          to={{ pathname: "/entrar", search: next ? `?next=${encodeURIComponent(next)}` : "" }}
          aria-label="Volver"
          className="flex size-[52px] items-center justify-center rounded-full bg-surface text-navy shadow-float"
        >
          <ArrowLeft size={22} strokeWidth={2.4} aria-hidden="true" />
        </Link>
      </div>
      {invitacion.data?.status === "valid" && (
        <div className="mt-[18px] rounded-card bg-pink px-4 py-3 text-[15px] leading-snug font-bold lg:mt-0">
          Te invitaron a un grupo. Al terminar entras directo.
        </div>
      )}
      <div className="mt-[22px] lg:mt-0">
        <AuthTitle>
          Crea tu <em className="font-accent font-normal text-coral">cuenta</em>
        </AuthTitle>
      </div>
      <form noValidate onSubmit={onSubmit} className="mt-5 flex flex-1 flex-col gap-3.5 lg:mt-0 lg:flex-none">
        {error && <Banner tone="error">{error}</Banner>}
        <TextField
          label="¿Cómo te llamamos?"
          autoComplete="nickname"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
        />
        <TextField
          label="Correo"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />
        <TextField
          label="Contraseña"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onBlur={validarPassword}
          hint={PASSWORD_RULE}
          error={errors.password}
        />
        <div className="flex items-center gap-2.5 rounded-input bg-surface px-3.5 py-3 text-sm text-navy-2">
          <Clock size={18} strokeWidth={2.4} aria-hidden="true" className="shrink-0 text-royal" />
          <span>
            Tu zona horaria: <strong className="font-extrabold">{ciudad}</strong>. La puedes cambiar después.
          </span>
        </div>
        <Button type="submit" loading={enviando} className="mt-auto lg:mt-2">
          Crear cuenta
        </Button>
      </form>
    </AuthLayout>
  );
}

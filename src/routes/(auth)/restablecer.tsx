import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { passwordSchema, PASSWORD_RULE } from "@shared/schemas/cuentas";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { toast } from "@/components/ui/Toast";
import { CenterCard } from "@/features/cuentas/components/CenterCard";
import { resetPassword } from "@/lib/auth";
import { ApiError, toUserMessage } from "@/lib/errors";

// A4 · Nueva contraseña con el enlace que generó el administrador (R-CG-05)
export function Restablecer() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const [vencido, setVencido] = useState(token === "");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!passwordSchema.safeParse(password).success) return setFieldError(PASSWORD_RULE);
    setFieldError(undefined);
    setError(null);
    setEnviando(true);
    try {
      await resetPassword(token, password);
      toast("Listo, ya puedes entrar.");
      navigate("/entrar", { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === "invalid_token") setVencido(true);
      else setError(toUserMessage(err));
    } finally {
      setEnviando(false);
    }
  }

  const volver = (
    <Link to="/entrar" className="flex h-14 items-center justify-center rounded-full bg-surface font-display text-[17px] font-semibold text-navy shadow-float lg:bg-sky lg:shadow-none">
      Volver a entrar
    </Link>
  );

  const titulo = (
    <>
      Nueva <em className="font-accent font-normal text-coral">contraseña</em>
    </>
  );

  if (vencido) {
    return (
      <CenterCard pose="enredada" title={titulo} actions={volver}>
        <Banner tone="error" className="mt-5 w-full text-left">
          Ese enlace ya no sirve. Pide uno nuevo.
        </Banner>
      </CenterCard>
    );
  }

  return (
    <CenterCard pose="llave" title={titulo}>
      <form noValidate onSubmit={onSubmit} className="mt-6 flex w-full flex-1 flex-col gap-4 text-left lg:flex-none">
        {error && <Banner tone="error">{error}</Banner>}
        <TextField
          label="Contraseña"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onBlur={() => setFieldError(password && !passwordSchema.safeParse(password).success ? PASSWORD_RULE : undefined)}
          hint={PASSWORD_RULE}
          error={fieldError}
          onSurface
        />
        <Button type="submit" loading={enviando} className="mt-auto lg:mt-2">
          Guardar contraseña
        </Button>
      </form>
    </CenterCard>
  );
}

import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { z } from "zod";
import { safeNext, signInSchema } from "@shared/schemas/cuentas";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { Seda } from "@/components/ui/Seda";
import { TextField } from "@/components/ui/TextField";
import { AuthLayout, AuthTitle } from "@/features/cuentas/components/AuthLayout";
import { signIn } from "@/lib/auth";
import { ApiError, toUserMessage } from "@/lib/errors";
import { qk, queryClient } from "@/lib/query";

// A1 · Entrar (pantallas.md, R-CG-04)
export function Entrar() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next");
  const conNext = next ? `?next=${encodeURIComponent(next)}` : "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    await entrar({ email, password });
  }

  async function entrar(datos: { email: string; password: string }) {
    const parsed = signInSchema.safeParse(datos);
    if (!parsed.success) {
      const f = z.flattenError(parsed.error).fieldErrors;
      setErrors({ email: f.email?.[0], password: f.password?.[0] });
      return;
    }
    setErrors({});
    setError(null);
    setEnviando(true);
    try {
      await signIn(parsed.data);
      queryClient.removeQueries({ queryKey: qk.me });
      navigate(safeNext(next), { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === "account_deactivated") return navigate("/cuenta-desactivada");
      setError(toUserMessage(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <AuthLayout tab="entrar">
      <Logo withName size={34} nameSize={22} className="lg:hidden" />
      <div className="mt-9 flex items-end justify-between lg:mt-0">
        <AuthTitle>
          Hola de
          <br className="lg:hidden" /> <em className="font-accent font-normal text-coral">nuevo</em>
        </AuthTitle>
        <Seda pose="hola" size={120} eager className="lg:hidden" />
      </div>
      <form noValidate onSubmit={onSubmit} className="mt-7 flex flex-col gap-4 lg:mt-0">
        {error && <Banner tone="error">{error}</Banner>}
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
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <Link to={`/recuperar${conNext}`} className="self-end text-[15px] font-extrabold text-royal">
          ¿Olvidaste tu contraseña?
        </Link>
        <Button type="submit" loading={enviando} className="mt-1.5">
          Entrar
        </Button>
        {/* Cuentas de worker/seed.sql: solo existen en la base local */}
        {import.meta.env.DEV && (
          <div className="grid grid-cols-2 gap-3">
            {["Ana", "Beto"].map((nombre) => (
              <Button
                key={nombre}
                variant="secondary"
                disabled={enviando}
                onClick={() => entrar({ email: `${nombre.toLowerCase()}@silklink.test`, password: "silklink123" })}
              >
                Probar como {nombre}
              </Button>
            ))}
          </div>
        )}
      </form>
      <p className="mt-auto flex justify-center gap-1.5 pt-8 text-[15px] lg:hidden">
        ¿Primera vez?
        <Link to={`/registro${conNext}`} className="font-extrabold text-royal">
          Crear una cuenta
        </Link>
      </p>
    </AuthLayout>
  );
}

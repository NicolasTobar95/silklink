import { useState, type FormEvent } from "react";
import { PASSWORD_RULE, passwordSchema } from "@shared/schemas/cuentas";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose } from "@/components/ui/Dialog";
import { TextField } from "@/components/ui/TextField";
import { toast } from "@/components/ui/Toast";
import { changePassword } from "@/lib/auth";
import { ApiError, toUserMessage } from "@/lib/errors";

// "Cambiar contraseña" de Mi cuenta (F3): cierra las demás sesiones (revokeOtherSessions) y deja esta abierta.
type Props = { open: boolean; onOpenChange: (open: boolean) => void };

export function CambiarContrasena({ open, onOpenChange }: Props) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [errores, setErrores] = useState<{ actual?: string; nueva?: string; general?: string }>({});
  const [enviando, setEnviando] = useState(false);

  function cambiarOpen(o: boolean) {
    if (!o) {
      setActual("");
      setNueva("");
      setErrores({});
    }
    onOpenChange(o);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const regla = passwordSchema.safeParse(nueva);
    const faltan = { actual: actual ? undefined : "Escribe tu contraseña.", nueva: regla.success ? undefined : PASSWORD_RULE };
    if (faltan.actual || faltan.nueva) return setErrores(faltan);
    setErrores({});
    setEnviando(true);
    try {
      await changePassword(actual, nueva);
      toast("Contraseña cambiada");
      cambiarOpen(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === "wrong_password") setErrores({ actual: toUserMessage(err) });
      else setErrores({ general: toUserMessage(err) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={cambiarOpen}
      width="sm"
      title="Cambiar contraseña"
      description="Se cerrará la sesión en tus otros dispositivos."
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <TextField label="Contraseña actual" type="password" autoComplete="current-password" onSurface value={actual} onChange={(e) => setActual(e.target.value)} error={errores.actual} />
        <TextField label="Contraseña nueva" type="password" autoComplete="new-password" onSurface value={nueva} onChange={(e) => setNueva(e.target.value)} hint={PASSWORD_RULE} error={errores.nueva} />
        {errores.general && (
          <p role="alert" className="m-0 font-bold text-coral-dark">
            {errores.general}
          </p>
        )}
        <div className="mt-2 flex flex-wrap justify-end gap-3">
          <DialogClose asChild>
            <Button variant="secondary" size="md" onSurface>
              Cancelar
            </Button>
          </DialogClose>
          <Button type="submit" size="md" loading={enviando}>
            Cambiar contraseña
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

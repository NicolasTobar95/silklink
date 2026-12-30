import { useState, type FormEvent } from "react";
import * as RDialog from "@radix-ui/react-dialog";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/Button";
import { Seda } from "@/components/ui/Seda";
import { TextField } from "@/components/ui/TextField";
import { api } from "@/lib/api";
import { ApiError, toUserMessage } from "@/lib/errors";
import { queryClient } from "@/lib/query";

// Diálogo "¿Desactivar tu cuenta?" (pantallas.md F3, R-CG-26..28). alertdialog con Seda sorprendida,
// centrado como en AjustesCuentaEscritorioB; sin botón cerrar: se sale con "Cancelar" o Escape.
type Props = { open: boolean; onOpenChange: (open: boolean) => void };

export function Desactivar({ open, onOpenChange }: Props) {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [enviando, setEnviando] = useState(false);

  function cambiarOpen(o: boolean) {
    if (!o) {
      setPassword("");
      setError(undefined);
    }
    onOpenChange(o);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!password) return setError("Escribe tu contraseña.");
    setError(undefined);
    setEnviando(true);
    try {
      await api("/api/cuenta/desactivar", { method: "POST", body: { password } });
      // Sus sesiones ya no existen: nada de lo guardado sirve
      queryClient.clear();
      navigate("/cuenta-desactivada", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError && err.code === "wrong_password" ? "Esa no es tu contraseña." : toUserMessage(err));
      setEnviando(false);
    }
  }

  return (
    <RDialog.Root open={open} onOpenChange={cambiarOpen}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-40 bg-(--overlay)" />
        <RDialog.Content
          role="alertdialog"
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[520px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-dialog bg-surface p-6 shadow-dialog outline-none lg:p-[30px]"
        >
          <Seda pose="despedida" size={130} className="self-center" />
          <RDialog.Title className="m-0 text-center font-display text-[26px] leading-tight font-semibold text-navy lg:text-[28px]">¿Desactivar tu cuenta?</RDialog.Title>
          <RDialog.Description asChild>
            <ul className="m-0 flex list-disc flex-col gap-2 pl-[22px] text-base leading-[1.45] font-semibold text-navy-2">
              <li>No vas a poder entrar ni recibir notificaciones.</li>
              <li>No se borra nada: tus recuerdos y fotos se quedan en tus grupos con tu nombre.</li>
              <li>Si eres quien administra un grupo, el rol pasa a quien lleve más tiempo.</li>
            </ul>
          </RDialog.Description>
          <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
            <TextField
              label="Escribe tu contraseña para confirmar"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={error}
              onSurface
            />
            <div className="mt-1 grid grid-cols-2 gap-2.5">
              <RDialog.Close asChild>
                <Button variant="secondary" size="md" onSurface>
                  Cancelar
                </Button>
              </RDialog.Close>
              <Button type="submit" variant="danger" size="md" loading={enviando}>
                Desactivar
              </Button>
            </div>
          </form>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

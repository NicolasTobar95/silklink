import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose } from "@/components/ui/Dialog";
import { toUserMessage } from "@/lib/errors";

// Confirmación de una acción destructiva (sistema visual §7.12: role="alertdialog").
// Si la acción falla, el error se muestra dentro del diálogo y no se cierra.
type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
};

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, onConfirm }: Props) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmar() {
    setError(null);
    setEnviando(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (err) {
      setError(toUserMessage(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setError(null);
        onOpenChange(o);
      }}
      alert
      width="sm"
      title={title}
      description={description}
      footer={
        <>
          <DialogClose asChild>
            <Button variant="secondary" size="md" onSurface>
              Cancelar
            </Button>
          </DialogClose>
          <Button variant="danger" size="md" loading={enviando} onClick={confirmar}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {error && (
        <p role="alert" className="m-0 font-bold text-coral-dark">
          {error}
        </p>
      )}
    </Dialog>
  );
}

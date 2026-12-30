import { useId, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import type { GroupKind } from "@shared/enums";
import { createGroupSchema } from "@shared/schemas/grupos";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { toUserMessage } from "@/lib/errors";
import { qk, queryClient } from "@/lib/query";

// "Crear un grupo" (pantallas.md B1, R-CG-09): crea el grupo y su primera invitación, y abre los ajustes
// del grupo con la invitación lista para compartir. Se usa en /inicio y en el diálogo del GroupSwitcher.

const TIPOS: { value: GroupKind; label: string; hint: string }[] = [
  { value: "pareja", label: "Pareja", hint: "Solo ustedes dos" },
  { value: "grupo", label: "Grupo", hint: "Amigos o familia, hasta 20" },
];

export function CreateGroupForm({ large }: { large?: boolean }) {
  const navigate = useNavigate();
  const radioName = useId();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<GroupKind>("pareja");
  const [nameError, setNameError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = createGroupSchema.safeParse({ name, kind });
    if (!parsed.success) return setNameError("Ponle un nombre de hasta 50 caracteres.");
    setNameError(undefined);
    setError(null);
    setEnviando(true);
    try {
      const { groupId } = await api<{ groupId: string }>("/api/grupos", { method: "POST", body: parsed.data });
      // La invitación por defecto (R-CG-15). Si falla, igual se puede crear desde los ajustes.
      await api(`/api/g/${groupId}/invitaciones`, { method: "POST", body: {} }).catch(() => undefined);
      // Primero navegar: si /inicio ve el grupo nuevo en /api/me antes, redirigiría al mapa
      navigate(`/g/${groupId}/ajustes`);
      void queryClient.invalidateQueries({ queryKey: qk.me });
    } catch (err) {
      setError(toUserMessage(err));
      setEnviando(false);
    }
  }

  return (
    <form noValidate onSubmit={onSubmit} className={cn("flex flex-col", large ? "gap-4" : "gap-3.5")}>
      {error && <Banner tone="error">{error}</Banner>}
      <TextField label="Nombre" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} error={nameError} autoComplete="off" />
      <fieldset className="m-0 grid grid-cols-2 gap-2.5 border-0 p-0">
        <legend className="mb-1.5 p-0 text-[15px] font-extrabold">¿Para quiénes?</legend>
        {TIPOS.map((t) => (
          <label
            key={t.value}
            className={cn(
              "flex cursor-pointer flex-col gap-0.5 rounded-input bg-surface px-3.5 py-3",
              "has-checked:ring-3 has-checked:ring-royal has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-royal",
            )}
          >
            <span className={cn("flex items-center gap-2 font-display font-semibold", large ? "text-lg" : "text-[17px]")}>
              <input
                type="radio"
                name={radioName}
                value={t.value}
                checked={kind === t.value}
                onChange={() => setKind(t.value)}
                className="m-0 size-[18px] accent-royal"
              />
              {t.label}
            </span>
            <span className={cn("font-semibold text-ink-soft", large ? "text-sm" : "text-[13px]")}>{t.hint}</span>
          </label>
        ))}
      </fieldset>
      <Button type="submit" loading={enviando} size={large ? "lg" : "md"} className={large ? undefined : "h-14"}>
        Crear y obtener invitación
      </Button>
    </form>
  );
}

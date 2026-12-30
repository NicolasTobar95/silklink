import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { INVITE_CODE_RE, normalizeInviteCode } from "@shared/schemas/grupos";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { api } from "@/lib/api";
import { toUserMessage } from "@/lib/errors";
import { qk, queryClient } from "@/lib/query";

// "Tengo un código" (pantallas.md B1, R-CG-21): mismo flujo que abrir el link de la invitación.
// Los errores van debajo del campo.
export function JoinCodeForm({ large }: { large?: boolean }) {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!INVITE_CODE_RE.test(code)) return setError("El código tiene 8 letras y números.");
    setError(undefined);
    setEnviando(true);
    try {
      const { groupId } = await api<{ groupId: string }>(`/api/invitaciones/${code}/aceptar`, { method: "POST" });
      navigate(`/g/${groupId}/mapa`);
      void queryClient.invalidateQueries({ queryKey: qk.me });
    } catch (err) {
      setError(toUserMessage(err));
      setEnviando(false);
    }
  }

  return (
    <form noValidate onSubmit={onSubmit} className={large ? "flex flex-1 flex-col gap-4" : "flex flex-col gap-3"}>
      <div className={large ? "flex flex-col" : "flex items-start gap-2"}>
        <TextField
          label="Código de invitación"
          hideLabel={!large}
          code
          onSurface
          className="min-w-0 flex-1"
          placeholder="K7MQ3XPA"
          value={code}
          // Al pegar o escribir: mayúsculas, sin espacios ni guiones, máximo 8
          onChange={(e) => setCode(normalizeInviteCode(e.target.value).slice(0, 8))}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          error={error}
        />
        {!large && (
          <Button type="submit" variant="royal" loading={enviando} className="shrink-0">
            Unirme
          </Button>
        )}
      </div>
      {large && (
        <Button type="submit" variant="royal" loading={enviando} className="mt-auto">
          Unirme
        </Button>
      )}
    </form>
  );
}

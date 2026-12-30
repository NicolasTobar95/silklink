// Lista cerrada de registro (R-CG-03, D-19). Entradas separadas por coma: un correo completo o "*@dominio".
// Lista vacía o sin definir = nadie puede registrarse.
export function emailPermitido(lista: string | undefined, correo: string): boolean {
  const email = correo.trim().toLowerCase();
  const at = email.lastIndexOf("@");
  if (at < 1) return false;
  const dominio = email.slice(at + 1);
  return (lista ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .some((e) => e !== "" && (e === email || e === `*@${dominio}`));
}

// Reactivar una cuenta (R-CG-29). Lo usan scripts/reactivate-user.ts (por wrangler d1 execute) y su prueba.
// Solo quita deactivated_at: el rol de owner que se traspasó no vuelve (queda como member).

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** wrangler d1 execute --command no admite parámetros: el correo va escapado en el texto */
export const sqlReactivar = (email: string, now = Date.now()) =>
  `UPDATE profiles SET deactivated_at = NULL, updated_at = ${now}
WHERE deactivated_at IS NOT NULL AND id = (SELECT id FROM "user" WHERE email = ${q(email.trim().toLowerCase())})
RETURNING id`;

// Token de restablecer contraseña con el formato de Better Auth 1.7 (R-CG-05, D-19). Lo usan
// scripts/enlace-restablecer.ts (por wrangler d1 execute) y su prueba. Si Better Auth cambia el formato
// (identifier "reset-password:{token}", value = id del usuario), worker/test/auth/restablecer.test.ts falla.

export const RESET_TTL_MS = 60 * 60 * 1000; // igual que resetPasswordTokenExpiresIn en auth.ts

/** 32 bytes aleatorios en base64url: solo [A-Za-z0-9_-], seguro en una URL y dentro de SQL entre comillas */
export function nuevoToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** wrangler d1 execute --command no admite parámetros: los valores van escapados en el texto */
export const sqlBuscarUsuario = (email: string) => `SELECT id FROM "user" WHERE email = ${q(email.trim().toLowerCase())}`;

export function sqlInsertarToken(userId: string, token: string, now = Date.now()): string {
  return `INSERT INTO verification (id, identifier, value, expires_at, created_at, updated_at)
VALUES (${q(crypto.randomUUID())}, ${q(`reset-password:${token}`)}, ${q(userId)}, ${now + RESET_TTL_MS}, ${now}, ${now})`;
}

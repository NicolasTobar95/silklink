/**
 * Comparación de tiempo constante. Propia (no crypto.subtle.timingSafeEqual) para correr también en Node,
 * donde la reutiliza scripts/hash-seed.ts. Con 32–64 bytes no cuesta CPU.
 */
export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

const enc = new TextEncoder();

/** Compara dos textos (p. ej. un secreto recibido) sin filtrar por tiempo cuánto coinciden */
export const constantTimeEqualText = (a: string, b: string) => constantTimeEqual(enc.encode(a), enc.encode(b));

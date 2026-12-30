// Contraseñas con PBKDF2 de Web Crypto (D-14, patrones §4.2).
// 100.000 iteraciones (máximo de Workers). Cuesta 28–55 ms de CPU: se acepta porque con dos usuarios
// casi nunca se vuelve a entrar (sesiones de 30 días). Plan B: 50.000 y avisar al dueño (T-25).
// Las iteraciones quedan en cada hash: cambiarlas no rompe contraseñas existentes.
import { constantTimeEqual } from "./crypto";

export const PBKDF2_ITERATIONS = 100_000;

const enc = new TextEncoder();
const b64 = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${b64(salt)}$${b64(hash)}`;
}

export async function verifyPassword({ hash, password }: { hash: string; password: string }): Promise<boolean> {
  const [alg, iter, salt, want] = hash.split("$");
  const iterations = Number(iter);
  if (alg !== "pbkdf2-sha256" || !salt || !want || !Number.isInteger(iterations) || iterations < 1 || iterations > 100_000) return false;
  const got = new Uint8Array(await derive(password, unb64(salt), iterations));
  return constantTimeEqual(got, unb64(want));
}

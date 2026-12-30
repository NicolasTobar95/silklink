// Ayudas para pruebas de acceso (patrones §6.2). Las pruebas SÍ pueden usar env.DB directamente.
import { env, exports } from "cloudflare:workers";
import type { Actor } from "../src/types";

export const ORIGIN = "http://localhost:5173";
export const PASSWORD = "silklink123";

type CallInit = { method?: string; body?: unknown; cookie?: string; raw?: Uint8Array<ArrayBuffer>; contentType?: string };

/** Llama a la API real del Worker (lo mismo que haría el navegador). `raw` manda bytes en vez de JSON. */
export function call(path: string, init: CallInit = {}) {
  const headers: Record<string, string> = { origin: ORIGIN };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.contentType) headers["content-type"] = init.contentType;
  if (init.cookie) headers.cookie = init.cookie;
  const body = init.raw ?? (init.body === undefined ? undefined : JSON.stringify(init.body));
  return exports.default.fetch(
    new Request(`${ORIGIN}${path}`, {
      method: init.method ?? (body === undefined ? "GET" : "POST"),
      headers,
      body,
      redirect: "manual",
    }),
  );
}

/** Saca solo "nombre=valor" de las cookies que devuelve una respuesta */
export function cookieFrom(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

export async function signUp(email: string, name = email.split("@")[0] ?? "Prueba", timezone = "America/Santiago") {
  return call("/api/auth/sign-up/email", { body: { email, password: PASSWORD, name, timezone } });
}

export async function signIn(email: string, password = PASSWORD) {
  return call("/api/auth/sign-in/email", { body: { email, password } });
}

/** Crea un usuario con sesión. El correo debe caber en ALLOWED_EMAILS de las pruebas (*@silklink.test). */
export async function crearUsuario(email: string, name?: string): Promise<{ actor: Actor; cookie: string }> {
  const res = await signUp(email, name);
  if (!res.ok) throw new Error(`registro falló: ${res.status} ${await res.text()}`);
  const login = await signIn(email);
  if (!login.ok) throw new Error(`entrada falló: ${login.status} ${await login.text()}`);
  const { user } = await login.json<{ user: { id: string } }>();
  return { actor: { userId: user.id, email }, cookie: cookieFrom(login) };
}

/** Crea un grupo con su owner directamente en la base (los servicios de grupos llegan en la Fase 1) */
export async function crearGrupo(owner: Actor, kind: "pareja" | "grupo" = "pareja", now = Date.now()): Promise<string> {
  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO groups (id, name, kind, created_by, created_at, updated_at) VALUES (?1, 'Prueba', ?2, ?3, ?4, ?4)").bind(id, kind, owner.userId, now),
    env.DB.prepare("INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?1, ?2, 'owner', ?3)").bind(id, owner.userId, now),
  ]);
  return id;
}

export async function agregarIntegrante(groupId: string, user: Actor, now = Date.now()) {
  await env.DB.prepare("INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?1, ?2, 'member', ?3)").bind(groupId, user.userId, now).run();
}

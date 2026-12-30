// Better Auth sobre D1 (D-14, patrones §4.1). Junto con data/, el único módulo que accede a env.DB.
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./db/schema";
import { createProfile, isDeactivated } from "./data/profiles";
import { emailPermitido } from "./lib/acceso";
import { hashPassword, verifyPassword } from "./lib/password";

const DAY = 60 * 60 * 24;

function buildAuth(env: Env) {
  const dev = env.ENVIRONMENT === "development";
  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    // En desarrollo se deduce de cada petición (Vite y Playwright usan puertos distintos)
    baseURL: dev ? undefined : env.APP_URL,
    basePath: "/api/auth",
    trustedOrigins: (request) => {
      const origin = request?.headers.get("origin");
      return dev && origin && /^http:\/\/localhost:\d+$/.test(origin) ? [env.APP_URL, origin] : [env.APP_URL];
    },
    database: drizzleAdapter(drizzle(env.DB, { schema }), { provider: "sqlite", schema }),
    emailAndPassword: {
      enabled: true,
      // Sin correos (D-19): la lista ALLOWED_EMAILS reemplaza la verificación y se entra al registrarse
      requireEmailVerification: false,
      autoSignIn: true,
      minPasswordLength: 8, // + letra y número con Zod en el formulario (R-CG-01)
      password: { hash: hashPassword, verify: verifyPassword },
      // El token lo crea scripts/enlace-restablecer.ts con este mismo vencimiento (R-CG-05)
      resetPasswordTokenExpiresIn: 60 * 60,
    },
    // Dos usuarios: se entra pocas veces. 30 días que se renuevan solos con el uso (T-25).
    // La sesión se guarda 5 minutos en una cookie firmada: ahorra las dos consultas de sesión y usuario en
    // casi todas las peticiones (CPU, T-51). Una sesión revocada sigue entrando hasta 5 minutos; la cuenta
    // activa y la membresía las siguen revisando las guardas de data/ en cada petición.
    session: { expiresIn: 30 * DAY, updateAge: DAY, cookieCache: { enabled: true, maxAge: 5 * 60 } },
    user: { additionalFields: { timezone: { type: "string", required: false, input: true } } },
    databaseHooks: {
      // Antes handle_new_user: crea el perfil con nombre y zona horaria (R-CG-01, R-CG-02)
      user: {
        create: {
          // Lista cerrada (R-CG-03): sin correo permitido no se crea ni user ni account
          before: async (user) => {
            if (!emailPermitido(env.ALLOWED_EMAILS, user.email)) throw new APIError("FORBIDDEN", { message: "registration_closed" });
          },
          after: async (user) => createProfile(env.DB, { id: user.id, name: user.name, timezone: user.timezone }),
        },
      },
      // Una cuenta desactivada no puede iniciar sesión (R-CG-27)
      session: { create: { before: async (s) => !(await isDeactivated(env.DB, s.userId)) } },
    },
    advanced: { cookiePrefix: "silklink" },
  });
}

export type Auth = ReturnType<typeof buildAuth>;

// La instancia se reutiliza mientras viva el isolate (env es el mismo objeto entre peticiones)
let cached: { env: Env; auth: Auth } | null = null;

export function getAuth(env: Env): Auth {
  if (cached?.env !== env) cached = { env, auth: buildAuth(env) };
  return cached.auth;
}

// Lo que necesita desactivar la cuenta (R-CG-27). Usa el adaptador interno de Better Auth 1.7, el mismo
// camino que su /change-password (findCredentialAccount + password.verify, deleteUserSessions).

/** ¿Es la contraseña actual de la persona? (PBKDF2: 28–55 ms de CPU, se acepta por ser una acción rara, T-25) */
export async function verifyCurrentPassword(env: Env, userId: string, password: string): Promise<boolean> {
  const ctx = await getAuth(env).$context;
  const account = await ctx.internalAdapter.findCredentialAccount(userId);
  if (!account?.password) return false;
  return ctx.password.verify({ hash: account.password, password });
}

/** Revoca todas sus sesiones (todos sus dispositivos) */
export async function revokeAllSessions(env: Env, userId: string): Promise<void> {
  const ctx = await getAuth(env).$context;
  await ctx.internalAdapter.deleteUserSessions(userId);
}

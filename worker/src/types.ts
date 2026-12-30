/** Usuario autenticado de la petición. Las guardas de data/ deciden qué puede hacer (spec 00 §4). */
export type Actor = { userId: string; email: string };

/** Tipos de Hono para todo el Worker: bindings de wrangler.jsonc y variables por petición */
export type AppEnv = {
  Bindings: Env;
  Variables: { actor: Actor | null };
};

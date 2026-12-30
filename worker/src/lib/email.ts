// Envío de correos (patrones §4.4, D-15).
// En desarrollo no sale nada: el correo queda en R2 (dev-mail/) y se lee en GET /api/dev/correos (T-18).
import type { Correo } from "./plantillas";

export const DEV_MAIL_PREFIX = "dev-mail/";

export async function sendEmail(env: Env, correo: Correo): Promise<void> {
  if (env.ENVIRONMENT === "development") {
    const key = `${DEV_MAIL_PREFIX}${Date.now()}-${crypto.randomUUID()}.json`;
    await env.BUCKET.put(key, JSON.stringify({ ...correo, at: Date.now() }), { httpMetadata: { contentType: "application/json" } });
    return;
  }
  // Cloudflare Email Service. Sin probar en remoto hasta tener dominio (P-04); respaldo: Resend (D-15).
  await env.EMAIL.send({ from: env.EMAIL_FROM, to: correo.to, subject: correo.subject, html: correo.html, text: correo.text });
}

// Envío Web Push (R-PN-22, patrones §13.4): VAPID + cifrado aes128gcm con Web Crypto (@block65/webcrypto-web-push).
// Un destinatario con 3 dispositivos = 3 fetch en la misma invocación.
import { buildPushPayload } from "@block65/webcrypto-web-push";
import type { OutboxRow, SubscriptionRow } from "../data/push";

export type PushResult = "sent" | "gone" | "failed";

export async function sendPush(env: Env, s: SubscriptionRow, n: OutboxRow): Promise<{ result: PushResult; error?: string }> {
  const recordatorio = n.kind === "plan_reminder";
  try {
    const payload = await buildPushPayload(
      {
        data: { title: n.title, body: n.body, url: n.url, tag: n.tag },
        // TTL de 4 h para recordatorios (después ya no sirven) y 24 h para el resto
        options: { ttl: recordatorio ? 4 * 3600 : 24 * 3600, urgency: recordatorio ? "high" : "normal" },
      },
      { endpoint: s.endpoint, expirationTime: null, keys: { p256dh: s.p256dh, auth: s.auth } },
      { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY },
    );
    const res = await fetch(s.endpoint, payload);
    // R-PN-21: el servicio de push dice que esa suscripción ya no existe
    if (res.status === 404 || res.status === 410) return { result: "gone" };
    if (res.ok) return { result: "sent" };
    return { result: "failed", error: `push ${res.status}` };
  } catch (err) {
    // Nunca se registra el endpoint ni las claves: solo el tipo de error
    return { result: "failed", error: err instanceof Error ? err.name : "error" };
  }
}

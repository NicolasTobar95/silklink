import { api } from "@/lib/api";
import { isIOS, isStandalone } from "@/components/pwa/InstallPromptProvider";

// Push en este dispositivo (R-PN-18..20, patrones §13.1). El permiso se pide SOLO desde un onClick.

/** unsupported: el navegador no tiene Web Push · ios-needs-install: iPhone/iPad sin la app instalada (R-PN-20) */
export type DevicePush = "unsupported" | "ios-needs-install" | "denied" | "off" | "on";

const soportado = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Clave pública VAPID en base64url → bytes (applicationServerKey) */
export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const vapidKey = (): string => {
  const key: unknown = import.meta.env.VITE_VAPID_PUBLIC_KEY;
  return typeof key === "string" ? key : "";
};

/** Suscripción actual del navegador (sin pedir permiso). En desarrollo no hay service worker (patrones §14). */
async function suscripcionActual(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export async function leerEstado(): Promise<DevicePush> {
  if (isIOS() && !isStandalone()) return "ios-needs-install";
  if (!soportado() || !vapidKey()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted") return "off";
  const sub = await suscripcionActual();
  if (!sub) return "off";
  const { active } = await api<{ active: boolean }>("/api/push/estado", { method: "POST", body: { endpoint: sub.endpoint } });
  return active ? "on" : "off";
}

/** Solo desde el onClick de "Activar" (R-PN-18, errores comunes 48) */
export async function activarPush(): Promise<DevicePush> {
  const permission = await Notification.requestPermission();
  if (permission === "denied") return "denied";
  if (permission !== "granted") return "off";
  // Sin service worker registrado (pnpm dev, patrones §14) no hay a qué suscribir
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return "unsupported";
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidKey()) }));
  await api("/api/push/suscribir", { method: "POST", body: sub.toJSON() as Record<string, unknown> });
  return "on";
}

/** "Desactivar en este dispositivo" y al cerrar sesión: la siguiente persona en este navegador no recibe las de la anterior */
export async function desactivarPush(): Promise<void> {
  if (!soportado()) return;
  const sub = await suscripcionActual();
  if (!sub) return;
  await api("/api/push/desuscribir", { method: "POST", body: { endpoint: sub.endpoint } }).catch(() => undefined);
  await sub.unsubscribe().catch(() => false);
}

export const probarPush = () => api("/api/push/probar", { method: "POST" });

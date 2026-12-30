// Textos de las notificaciones push (R-PN-13..15). Se arman en JS porque en SQL no hay zonas horarias:
// cada destinatario recibe la fecha en SU zona.
import { cuandoEs } from "./fechas";

export type TextoNotificacion = { title: string; body: string; url: string; tag: string | null };

/** Recordatorio (R-PN-13): título del plan y "{Grupo} · hoy a las 21:00" */
export function textoRecordatorio(p: { groupId: string; groupName: string; planId: string; title: string; startsAt: number }, now: number, tz: string): TextoNotificacion {
  return {
    title: p.title,
    body: `${p.groupName} · ${cuandoEs(p.startsAt, now, tz)}`,
    url: `/g/${p.groupId}/planes/${p.planId}`,
    tag: `plan:${p.planId}`,
  };
}

/** Nuevo plan (R-PN-14): "{Nombre} propuso: {título}" con la fecha en la zona de quien la recibe */
export function textoPlanNuevo(
  p: { groupId: string; groupName: string; planId: string; title: string; startsAt: number; autor: string },
  now: number,
  tz: string,
): TextoNotificacion {
  return {
    title: `${p.autor} propuso: ${p.title}`,
    body: `${p.groupName} · ${cuandoEs(p.startsAt, now, tz)}`,
    url: `/g/${p.groupId}/planes/${p.planId}`,
    tag: `plan:${p.planId}`,
  };
}

/** Nuevo recuerdo (R-PN-15): "{Nombre} agregó un recuerdo: {título}" */
export function textoRecuerdoNuevo(p: { groupId: string; groupName: string; memoryId: string; title: string; autor: string }): TextoNotificacion {
  return {
    title: `${p.autor} agregó un recuerdo: ${p.title}`,
    body: p.groupName,
    url: `/g/${p.groupId}/mapa?r=${p.memoryId}`,
    tag: null,
  };
}

/** Prueba desde Mi cuenta ("Probar") */
export const textoPrueba = (): TextoNotificacion => ({
  title: "Las notificaciones funcionan",
  body: "Así te llegarán los recordatorios de los planes.",
  url: "/ajustes#notificaciones",
  tag: "prueba",
});

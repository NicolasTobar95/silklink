// Valores enumerados (spec 00 §2). Una sola fuente para Drizzle (CHECK) y Zod.
export const groupKind = ["pareja", "grupo"] as const;
export const memberRole = ["owner", "member"] as const;
export const mediaType = ["movie", "series", "anime", "game"] as const;
export const catalogSource = ["tmdb", "igdb", "anilist", "manual"] as const;
export const itemStatus = ["pending", "in_progress", "done"] as const;
export const datePrecision = ["day", "month", "year"] as const;
export const planStatus = ["scheduled", "done", "cancelled"] as const;
export const notificationKind = ["plan_reminder", "plan_created", "memory_activity"] as const;

export type GroupKind = (typeof groupKind)[number];
export type MemberRole = (typeof memberRole)[number];
export type MediaType = (typeof mediaType)[number];
export type CatalogSource = (typeof catalogSource)[number];
export type ItemStatus = (typeof itemStatus)[number];
export type DatePrecision = (typeof datePrecision)[number];
export type PlanStatus = (typeof planStatus)[number];
export type NotificationKind = (typeof notificationKind)[number];

/** Capacidad por tipo de grupo (D-01) */
export const GROUP_CAPACITY: Record<GroupKind, number> = { pareja: 2, grupo: 20 };

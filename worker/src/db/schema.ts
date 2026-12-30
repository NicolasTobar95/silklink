// Esquema de D1 (spec 00 §3). Fuente de los tipos y de las migraciones (pnpm db:generate).
// Convenciones (spec 00 §1): ids text (UUID), instantes integer en ms UTC, enums como text + CHECK.
// Los triggers (forbid_delete, set_updated_at, …) no los genera Drizzle: van a mano en cada migración.
import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, real, sqliteTable, text, uniqueIndex, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";
// Ruta relativa (no "@shared"): drizzle-kit carga este archivo sin los alias de Vite
import { catalogSource, datePrecision, groupKind, itemStatus, mediaType, memberRole, notificationKind, planStatus } from "../../../shared/enums";

/** Instante en milisegundos UTC. Nunca mode "timestamp" en nuestras tablas (errores comunes 18). */
const ms = (name: string) => integer(name, { mode: "number" });
/** Booleano 0/1 */
const flag = (name: string) => integer(name, { mode: "boolean" });
/** Lista SQL para CHECK (col IN (...)) a partir de un enum de shared/enums.ts */
const inList = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(", "));

// ---------------------------------------------------------------------------
// 3.1 Autenticación (Better Auth). Las fechas de estas tablas las maneja Better Auth como Date:
// se guardan igual en ms (mode "timestamp_ms").
// ---------------------------------------------------------------------------
const authTs = (name: string) => integer(name, { mode: "timestamp_ms" });

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  // Campo adicional del registro (R-CG-02); el perfil lo copia y lo valida
  timezone: text("timezone"),
  createdAt: authTs("created_at").notNull(),
  updatedAt: authTs("updated_at").notNull(),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: authTs("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: authTs("created_at").notNull(),
    updatedAt: authTs("updated_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id").notNull().references(() => user.id),
  },
  (t) => [index("session_by_user").on(t.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id").notNull().references(() => user.id),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: authTs("access_token_expires_at"),
    refreshTokenExpiresAt: authTs("refresh_token_expires_at"),
    scope: text("scope"),
    // Hash PBKDF2 "pbkdf2-sha256$iter$salt$hash" (patrones §4.2)
    password: text("password"),
    createdAt: authTs("created_at").notNull(),
    updatedAt: authTs("updated_at").notNull(),
  },
  (t) => [index("account_by_user").on(t.userId)],
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: authTs("expires_at").notNull(),
    createdAt: authTs("created_at"),
    updatedAt: authTs("updated_at"),
  },
  (t) => [index("verification_by_identifier").on(t.identifier)],
);

// ---------------------------------------------------------------------------
// 3.2 Cuentas
// ---------------------------------------------------------------------------
export const profiles = sqliteTable(
  "profiles",
  {
    id: text("id").primaryKey().references(() => user.id),
    displayName: text("display_name").notNull(),
    avatarKey: text("avatar_key"),
    timezone: text("timezone").notNull().default("UTC"),
    notifyPlanReminders: flag("notify_plan_reminders").notNull().default(true),
    notifyPlanCreated: flag("notify_plan_created").notNull().default(true),
    notifyMemoryActivity: flag("notify_memory_activity").notNull().default(false),
    // Se agrega en 0001 (depende de groups)
    lastGroupId: text("last_group_id").references((): AnySQLiteColumn => groups.id),
    deactivatedAt: ms("deactivated_at"),
    createdAt: ms("created_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
  },
  (t) => [
    check("profiles_display_name_len", sql`length(${t.displayName}) between 1 and 40`),
    check("profiles_flags", sql`${t.notifyPlanReminders} in (0, 1) and ${t.notifyPlanCreated} in (0, 1) and ${t.notifyMemoryActivity} in (0, 1)`),
  ],
);

// ---------------------------------------------------------------------------
// 3.2 Grupos
// ---------------------------------------------------------------------------
export const groups = sqliteTable(
  "groups",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    kind: text("kind", { enum: groupKind }).notNull(),
    createdBy: text("created_by").notNull().references(() => profiles.id),
    archivedAt: ms("archived_at"),
    createdAt: ms("created_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
  },
  (t) => [
    check("groups_name_len", sql`length(${t.name}) between 1 and 50`),
    check("groups_kind", sql`${t.kind} in (${inList(groupKind)})`),
  ],
);

export const groupMembers = sqliteTable(
  "group_members",
  {
    groupId: text("group_id").notNull().references(() => groups.id),
    userId: text("user_id").notNull().references(() => profiles.id),
    role: text("role", { enum: memberRole }).notNull().default("member"),
    joinedAt: ms("joined_at").notNull(),
    leftAt: ms("left_at"),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.userId] }),
    check("group_members_role", sql`${t.role} in (${inList(memberRole)})`),
    // Exactamente un owner activo por grupo (DB-T08)
    uniqueIndex("one_active_owner").on(t.groupId).where(sql`${t.role} = 'owner' and ${t.leftAt} is null`),
    index("members_by_user").on(t.userId).where(sql`${t.leftAt} is null`),
  ],
);

export const groupInvites = sqliteTable(
  "group_invites",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id").notNull().references(() => groups.id),
    // 8 caracteres del alfabeto sin ambiguos (R-CG-14)
    code: text("code").notNull().unique(),
    createdBy: text("created_by").notNull().references(() => profiles.id),
    expiresAt: ms("expires_at").notNull(),
    maxUses: integer("max_uses").notNull(),
    uses: integer("uses").notNull().default(0),
    revokedAt: ms("revoked_at"),
    // Marca de operación del último canje (patrones §5.2, T-15)
    lastRedeemOp: text("last_redeem_op"),
    createdAt: ms("created_at").notNull(),
  },
  (t) => [
    check("group_invites_max_uses", sql`${t.maxUses} between 1 and 20`),
    check("group_invites_uses", sql`${t.uses} <= ${t.maxUses}`),
    // D1 limita los patrones GLOB a 50 bytes: ocho clases seguidas no caben (0003)
    check("group_invites_code", sql`length(${t.code}) = 8 and ${t.code} not glob '*[^A-HJ-NP-Z2-9]*'`),
    index("invites_by_group").on(t.groupId),
  ],
);

// ---------------------------------------------------------------------------
// 3.3 Catálogo (se crea entero en la Fase 2 aunque la Fase 3 use la mayoría, T-14)
// ---------------------------------------------------------------------------
export const catalogItems = sqliteTable(
  "catalog_items",
  {
    id: text("id").primaryKey(),
    source: text("source", { enum: catalogSource }).notNull(),
    // En 'manual' es un uuid generado
    externalId: text("external_id").notNull(),
    mediaType: text("media_type", { enum: mediaType }).notNull(),
    title: text("title").notNull(),
    originalTitle: text("original_title"),
    year: integer("year"),
    genres: text("genres").notNull().default("[]"),
    overview: text("overview"),
    globalRating5: real("global_rating_5"),
    // URL externa (TMDB/IGDB) o clave covers/{userId}/… de R2 (T-08)
    imageUrl: text("image_url"),
    imageOptions: text("image_options").notNull().default("[]"),
    rawSnapshot: text("raw_snapshot"),
    // Solo en 'manual'; la importación es un proceso del sistema
    createdBy: text("created_by").references(() => profiles.id),
    fetchedAt: ms("fetched_at").notNull(),
  },
  (t) => [
    uniqueIndex("catalog_items_source_external").on(t.source, t.externalId),
    check("catalog_items_source", sql`${t.source} in (${inList(catalogSource)})`),
    check("catalog_items_media_type", sql`${t.mediaType} in (${inList(mediaType)})`),
    check("catalog_items_title_len", sql`length(${t.title}) between 1 and 300`),
    check("catalog_items_year", sql`${t.year} between 1870 and 2100`),
    check("catalog_items_genres_json", sql`json_valid(${t.genres})`),
    check("catalog_items_rating", sql`${t.globalRating5} between 0 and 5`),
    check("catalog_items_image_options_json", sql`json_valid(${t.imageOptions})`),
    check("catalog_items_raw_json", sql`${t.rawSnapshot} is null or json_valid(${t.rawSnapshot})`),
  ],
);

/** Una nota por persona e item, visible en todos sus grupos (R-CA-20). Privada: solo se lee la propia. */
export const userRatings = sqliteTable(
  "user_ratings",
  {
    userId: text("user_id").notNull().references(() => profiles.id),
    catalogItemId: text("catalog_item_id").notNull().references(() => catalogItems.id),
    rating: real("rating").notNull(),
    // T-92: nota fuera de escala tal como la escribió la persona (10, 100, −10, 4,9). `rating` guarda su valor
    // acotado a 0,5–5 en pasos de 0,5, que es el que cuenta en promedios y filtros.
    ratingCustom: real("rating_custom"),
    ratedAt: ms("rated_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
    deletedAt: ms("deleted_at"),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.catalogItemId] }),
    // 0,5 a 5 en pasos de 0,5 (D-08)
    check("user_ratings_rating", sql`${t.rating} between 0.5 and 5 and ${t.rating} * 2 = cast(${t.rating} * 2 as integer)`),
    check(
      "user_ratings_rating_custom",
      sql`${t.ratingCustom} is null or (${t.ratingCustom} between -1000 and 1000 and abs(${t.ratingCustom} * 10 - round(${t.ratingCustom} * 10)) < 0.000001)`,
    ),
    index("ratings_by_item").on(t.catalogItemId).where(sql`${t.deletedAt} is null`),
  ],
);

/**
 * T-94: notas por temporada de series y anime (privadas, como user_ratings). Mientras haya alguna activa, la
 * nota del item en user_ratings es su promedio redondeado a 0,5; los demás solo ven esa nota.
 */
export const userSeasonRatings = sqliteTable(
  "user_season_ratings",
  {
    userId: text("user_id").notNull().references(() => profiles.id),
    catalogItemId: text("catalog_item_id").notNull().references(() => catalogItems.id),
    season: integer("season").notNull(),
    rating: real("rating").notNull(),
    ratedAt: ms("rated_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
    deletedAt: ms("deleted_at"),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.catalogItemId, t.season] }),
    check("user_season_ratings_season", sql`${t.season} between 1 and 200`),
    check("user_season_ratings_rating", sql`${t.rating} between 0.5 and 5 and ${t.rating} * 2 = cast(${t.rating} * 2 as integer)`),
  ],
);

/** Biblioteca personal (privada) */
export const userItems = sqliteTable(
  "user_items",
  {
    userId: text("user_id").notNull().references(() => profiles.id),
    catalogItemId: text("catalog_item_id").notNull().references(() => catalogItems.id),
    // null = solo evaluado ("Sin estado")
    status: text("status", { enum: itemStatus }),
    notes: text("notes"),
    customImageUrl: text("custom_image_url"),
    createdAt: ms("created_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
    deletedAt: ms("deleted_at"),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.catalogItemId] }),
    check("user_items_status", sql`${t.status} in (${inList(itemStatus)})`),
    check("user_items_notes_len", sql`length(${t.notes}) <= 2000`),
  ],
);

/** Lista compartida del grupo, con su propio estado (R-CA-15, R-CA-16) */
export const groupItems = sqliteTable(
  "group_items",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id").notNull().references(() => groups.id),
    catalogItemId: text("catalog_item_id").notNull().references(() => catalogItems.id),
    status: text("status", { enum: itemStatus }).notNull().default("pending"),
    customImageUrl: text("custom_image_url"),
    addedBy: text("added_by").notNull().references(() => profiles.id),
    createdAt: ms("created_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
    updatedBy: text("updated_by").references(() => profiles.id),
    deletedAt: ms("deleted_at"),
    deletedBy: text("deleted_by").references(() => profiles.id),
    // R-CA-26 (T-66): cuándo y quién lo puso en la lista por última vez (alta o restauración). Las notas
    // previas a ese momento no se ven en el grupo, salvo la de quien lo puso.
    listedAt: ms("listed_at").notNull().default(0),
    listedBy: text("listed_by").references(() => profiles.id),
    // T-97: cuándo se marcó como terminado (visto/jugado). Se pone al pasar a 'done', se borra al salir de
    // 'done' y se puede cambiar a mano desde la ficha. Lo terminado antes de existir la columna queda en null.
    doneAt: ms("done_at"),
  },
  (t) => [
    uniqueIndex("group_items_group_item").on(t.groupId, t.catalogItemId),
    check("group_items_status", sql`${t.status} in (${inList(itemStatus)})`),
    index("group_items_by_group").on(t.groupId).where(sql`${t.deletedAt} is null`),
    index("group_items_by_item").on(t.catalogItemId).where(sql`${t.deletedAt} is null`),
  ],
);

/**
 * T-93: etiquetas libres de un item de la lista del grupo ("SOLOS", "Remote Play", "4 jugadores"…). Son del
 * grupo: cualquier integrante las ve, agrega y quita. Una etiqueta activa no se repite en el mismo item
 * (sin distinguir mayúsculas).
 */
export const groupItemTags = sqliteTable(
  "group_item_tags",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id").notNull().references(() => groups.id),
    groupItemId: text("group_item_id").notNull().references(() => groupItems.id),
    label: text("label").notNull(),
    createdBy: text("created_by").notNull().references(() => profiles.id),
    createdAt: ms("created_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
    deletedAt: ms("deleted_at"),
    deletedBy: text("deleted_by").references(() => profiles.id),
  },
  (t) => [
    check("group_item_tags_label_len", sql`length(${t.label}) between 1 and 40`),
    uniqueIndex("group_item_tags_unique_label").on(t.groupItemId, sql`lower(${t.label})`).where(sql`${t.deletedAt} is null`),
    index("group_item_tags_by_group").on(t.groupId).where(sql`${t.deletedAt} is null`),
    // T-100: las etiquetas de un item, ya en su orden; sin esto la lista recorría todas las del grupo por item
    index("group_item_tags_by_item").on(t.groupItemId, t.createdAt).where(sql`${t.deletedAt} is null`),
  ],
);

// ---------------------------------------------------------------------------
// 3.4 Mapa de recuerdos. Las hijas repiten group_id a propósito: toda consulta filtra por una columna
// y el trigger check_group_consistency (en la migración) exige que coincida con el del padre.
// ---------------------------------------------------------------------------
export const memories = sqliteTable(
  "memories",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id").notNull().references(() => groups.id),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    // YYYY-MM-DD; con precisión mes o año, día 1 (R-MR-02)
    happenedOn: text("happened_on").notNull(),
    happenedPrecision: text("happened_precision", { enum: datePrecision }).notNull().default("day"),
    posX: real("pos_x").notNull(),
    posY: real("pos_y").notNull(),
    createdBy: text("created_by").references(() => profiles.id),
    updatedBy: text("updated_by").references(() => profiles.id),
    createdAt: ms("created_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
    deletedAt: ms("deleted_at"),
    deletedBy: text("deleted_by").references(() => profiles.id),
  },
  (t) => [
    index("memories_by_group").on(t.groupId).where(sql`${t.deletedAt} is null`),
    check("memories_title_len", sql`length(${t.title}) between 1 and 80`),
    check("memories_body_len", sql`length(${t.body}) <= 5000`),
    check("memories_precision", sql`${t.happenedPrecision} in (${inList(datePrecision)})`),
    // Fecha real (date() normaliza el 30 de febrero, así que no coincide) y día 1 según la precisión (R-MR-02)
    check(
      "memories_happened_on",
      sql`${t.happenedOn} glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' and date(${t.happenedOn}) = ${t.happenedOn}
        and (${t.happenedPrecision} = 'day' or substr(${t.happenedOn}, 9, 2) = '01')
        and (${t.happenedPrecision} <> 'year' or substr(${t.happenedOn}, 6, 2) = '01')`,
    ),
    check("memories_pos", sql`abs(${t.posX}) <= 1000000 and abs(${t.posY}) <= 1000000`),
  ],
);

export const memoryEdges = sqliteTable(
  "memory_edges",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id").notNull().references(() => groups.id),
    memoryA: text("memory_a").notNull().references(() => memories.id),
    memoryB: text("memory_b").notNull().references(() => memories.id),
    label: text("label"),
    createdBy: text("created_by").references(() => profiles.id),
    createdAt: ms("created_at").notNull(),
    deletedAt: ms("deleted_at"),
    deletedBy: text("deleted_by").references(() => profiles.id),
  },
  (t) => [
    // Incluye las borradas: reconectar = restaurar (R-MR-07)
    uniqueIndex("memory_edges_pair").on(t.memoryA, t.memoryB),
    index("memory_edges_by_group").on(t.groupId).where(sql`${t.deletedAt} is null`),
    // Arista no dirigida normalizada; impide lazos
    check("memory_edges_order", sql`${t.memoryA} < ${t.memoryB}`),
    check("memory_edges_label_len", sql`length(${t.label}) between 1 and 40`),
  ],
);

export const memoryLinks = sqliteTable(
  "memory_links",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id").notNull().references(() => groups.id),
    memoryId: text("memory_id").notNull().references(() => memories.id),
    groupItemId: text("group_item_id").references(() => groupItems.id),
    placeText: text("place_text"),
    createdBy: text("created_by").references(() => profiles.id),
    createdAt: ms("created_at").notNull(),
    deletedAt: ms("deleted_at"),
    deletedBy: text("deleted_by").references(() => profiles.id),
  },
  (t) => [
    index("memory_links_by_group").on(t.groupId).where(sql`${t.deletedAt} is null`),
    check("memory_links_place_len", sql`length(${t.placeText}) between 1 and 80`),
    // Un item de la lista o un lugar, nunca ambos ni ninguno
    check("memory_links_kind", sql`(${t.groupItemId} is null) <> (${t.placeText} is null)`),
  ],
);

export const memoryPhotos = sqliteTable(
  "memory_photos",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id").notNull().references(() => groups.id),
    memoryId: text("memory_id").notNull().references(() => memories.id),
    r2Key: text("r2_key").notNull().unique(),
    r2ThumbKey: text("r2_thumb_key").notNull().unique(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    bytes: integer("bytes").notNull(),
    // La menor activa es la portada (R-MR-16)
    position: integer("position").notNull().default(0),
    uploadedBy: text("uploaded_by").references(() => profiles.id),
    createdAt: ms("created_at").notNull(),
    deletedAt: ms("deleted_at"),
    deletedBy: text("deleted_by").references(() => profiles.id),
  },
  (t) => [
    index("memory_photos_by_group").on(t.groupId).where(sql`${t.deletedAt} is null`),
    index("memory_photos_by_memory").on(t.memoryId).where(sql`${t.deletedAt} is null`),
    check("memory_photos_dims", sql`${t.width} > 0 and ${t.height} > 0 and ${t.bytes} > 0`),
  ],
);

// ---------------------------------------------------------------------------
// 3.5 Planes y notificaciones
// ---------------------------------------------------------------------------
export const plans = sqliteTable(
  "plans",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id").notNull().references(() => groups.id),
    title: text("title").notNull(),
    startsAt: ms("starts_at").notNull(),
    groupItemId: text("group_item_id").references(() => groupItems.id),
    notes: text("notes"),
    // Minutos de anticipación, JSON (R-PN-03). Los valores permitidos los vigila un trigger: SQLite no acepta
    // subconsultas (json_each) dentro de un CHECK
    reminderOffsets: text("reminder_offsets").notNull().default("[1440,60]"),
    status: text("status", { enum: planStatus }).notNull().default("scheduled"),
    memoryId: text("memory_id").references(() => memories.id),
    createdBy: text("created_by").references(() => profiles.id),
    updatedBy: text("updated_by").references(() => profiles.id),
    createdAt: ms("created_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
    deletedAt: ms("deleted_at"),
    deletedBy: text("deleted_by").references(() => profiles.id),
  },
  (t) => [
    index("plans_by_group").on(t.groupId, t.startsAt).where(sql`${t.deletedAt} is null`),
    uniqueIndex("plans_memory_unique").on(t.memoryId),
    check("plans_title_len", sql`length(${t.title}) between 1 and 80`),
    check("plans_notes_len", sql`length(${t.notes}) <= 2000`),
    check("plans_offsets_json", sql`json_valid(${t.reminderOffsets}) and json_type(${t.reminderOffsets}) = 'array'`),
    check("plans_status", sql`${t.status} in (${inList(planStatus)})`),
  ],
);

/** Una fila por plan × integrante × anticipación (R-PN-08). Ninguna ruta de usuario la lee. */
export const planReminders = sqliteTable(
  "plan_reminders",
  {
    id: text("id").primaryKey(),
    planId: text("plan_id").notNull().references(() => plans.id),
    userId: text("user_id").notNull().references(() => profiles.id),
    offsetMinutes: integer("offset_minutes").notNull(),
    remindAt: ms("remind_at").notNull(),
    // Reclamado por un tick; se libera si pasan 10 min sin sent_at (R-PL-10)
    claimedAt: ms("claimed_at"),
    sentAt: ms("sent_at"),
    skippedAt: ms("skipped_at"),
  },
  (t) => [
    uniqueIndex("plan_reminders_unique").on(t.planId, t.userId, t.offsetMinutes),
    index("due_reminders").on(t.remindAt).where(sql`${t.sentAt} is null and ${t.skippedAt} is null`),
  ],
);

/** Una por dispositivo (R-PN-19). Lectura y escritura propias. */
export const pushSubscriptions = sqliteTable(
  "push_subscriptions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => profiles.id),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: ms("created_at").notNull(),
    lastUsedAt: ms("last_used_at"),
    disabledAt: ms("disabled_at"),
  },
  (t) => [index("push_by_user").on(t.userId).where(sql`${t.disabledAt} is null`)],
);

/** Notificaciones por enviar (R-PN-12..16). Ninguna ruta de usuario la lee; el tick la reparte. */
export const notificationOutbox = sqliteTable(
  "notification_outbox",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => profiles.id),
    kind: text("kind", { enum: notificationKind }).notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    // Ruta interna, ej. /g/{id}/planes/{planId}
    url: text("url").notNull(),
    tag: text("tag"),
    createdAt: ms("created_at").notNull(),
    claimedAt: ms("claimed_at"),
    sentAt: ms("sent_at"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
  },
  (t) => [
    index("pending_outbox").on(t.createdAt).where(sql`${t.sentAt} is null`),
    check("notification_outbox_kind", sql`${t.kind} in (${inList(notificationKind)})`),
  ],
);

// ---------------------------------------------------------------------------
// 3.6 Técnicas
// ---------------------------------------------------------------------------
export const activityLog = sqliteTable(
  "activity_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    groupId: text("group_id").notNull().references(() => groups.id),
    actorId: text("actor_id").references(() => profiles.id),
    // 'memory.created', 'member.joined', … (textos en pantallas.md F6)
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    // {"title": "Viaje a Pucón"}: para mostrar sin joins aunque luego se borre
    summary: text("summary").notNull().default("{}"),
    createdAt: ms("created_at").notNull(),
  },
  (t) => [
    check("activity_log_summary_json", sql`json_valid(${t.summary})`),
    index("activity_by_group").on(t.groupId, sql`${t.id} desc`),
  ],
);

/** Límite de búsquedas externas por usuario (30/min, T-04). Se purga lo de más de 1 día. */
export const apiRateLimits = sqliteTable(
  "api_rate_limits",
  {
    userId: text("user_id").notNull().references(() => profiles.id),
    // minuto truncado, en ms
    bucket: ms("bucket").notNull(),
    hits: integer("hits").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.bucket] })],
);

/** Tokens de servicios externos cacheados (Twitch/IGDB) */
export const serviceTokens = sqliteTable("service_tokens", {
  name: text("name").primaryKey(),
  value: text("value").notNull(),
  expiresAt: ms("expires_at").notNull(),
});

/** Una fila por ejecución del tick (R-PL-12). Se purga lo de más de 90 días. */
export const cronRuns = sqliteTable(
  "cron_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    startedAt: ms("started_at").notNull(),
    finishedAt: ms("finished_at"),
    ok: flag("ok"),
    stats: text("stats").notNull().default("{}"),
    error: text("error"),
  },
  (t) => [
    check("cron_runs_stats_json", sql`json_valid(${t.stats})`),
    // T-100: el tick busca las corridas de hoy cada 5 min; sin índice recorría la tabla entera (hasta 90 días)
    index("cron_runs_by_started").on(t.startedAt),
  ],
);

export { inList };

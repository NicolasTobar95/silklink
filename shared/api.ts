import type { CatalogSource, DatePrecision, GroupKind, ItemStatus, MediaType, MemberRole, PlanStatus } from "./enums";

// Tipos de las respuestas de la API, compartidos entre el Worker y la SPA (T-29).
// Cada módulo agrega aquí sus tipos o, si tiene esquema Zod, los infiere con z.infer en shared/schemas/.

export type SaludResponse = { ok: true };


/** GET /api/me (spec 01). Los grupos vienen ordenados por actividad reciente (R-CG-12). */
export type MeResponse = {
  user: { id: string; email: string };
  profile: {
    displayName: string;
    /** Firmada por 24 h (R-PL-15); la clave de R2 no sale del Worker */
    avatarUrl: string | null;
    timezone: string;
    lastGroupId: string | null;
    notifyPlanReminders: boolean;
    notifyPlanCreated: boolean;
    notifyMemoryActivity: boolean;
  };
  groups: { id: string; name: string; kind: GroupKind; role: MemberRole; lastActivityAt: number }[];
};

/** GET /api/g/:groupId: el grupo y sus integrantes activos, por orden de ingreso (color del avatar, §7.7) */
export type GroupDetail = {
  group: { id: string; name: string; kind: GroupKind; createdAt: number };
  members: { userId: string; displayName: string; avatarUrl: string | null; role: MemberRole; joinedAt: number; deactivated: boolean }[];
};

export type InviteStatus = "valid" | "expired" | "revoked" | "used_up" | "full" | "archived" | "not_found";

/** GET /api/invitaciones/:code. A anónimos solo `status` (R-CG-17). */
export type InvitePreview = {
  status: InviteStatus;
  groupId?: string;
  groupName?: string;
  groupKind?: GroupKind;
  inviterName?: string;
  memberCount?: number;
  expiresAt?: number;
  alreadyMember?: boolean;
};

/** GET /api/g/:groupId/invitaciones (R-CG-22): vigentes, la más nueva primero */
export type ActiveInvitesResponse = {
  invites: { id: string; code: string; url: string; uses: number; maxUses: number; expiresAt: number; createdAt: number }[];
};

/**
 * GET /api/g/:groupId/catalogo (groupItemsWithRatings, spec 03): la lista activa, la más reciente primero.
 * Las imágenes llegan resueltas: portadas propias firmadas por 24 h, las de TMDB/IGDB tal cual (T-08).
 * `ratings` solo trae a integrantes activos con nota; la SPA muestra "sin evaluar" para el resto.
 */
export type GroupItemsResponse = {
  items: {
    id: string;
    status: ItemStatus;
    /** Cuándo se marcó como terminado (T-97); null si no está terminado o se terminó antes de guardarse */
    doneAt: number | null;
    updatedAt: number;
    customImageUrl: string | null;
    item: {
      id: string;
      source: CatalogSource;
      /** Id en TMDB o IGDB tal como lo devuelve la búsqueda (en manuales, un uuid) */
      externalId: string;
      mediaType: MediaType;
      title: string;
      year: number | null;
      genres: string[];
      globalRating5: number | null;
      imageUrl: string | null;
    };
    /** Notas visibles en el grupo (R-CA-23, R-CA-26). `custom`: nota fuera de escala, si la hay (R-CA-27) */
    ratings: { userId: string; rating: number; custom: number | null }[];
    groupAvg: number | null;
    /** La nota de quien pide, aunque todavía no se vea en el grupo (R-CA-26) */
    myRating: number | null;
    myCustom: number | null;
    /** Quién lo puso en la lista por última vez (alta o restauración); para el filtro "Agregado por" (T-70) */
    addedBy: string;
    /** Etiquetas del grupo (R-CA-31), en el orden en que se pusieron */
    tags: { id: string; label: string }[];
  }[];
};

/** GET /api/catalogo/buscar (R-CA-03): forma común de TMDB e IGDB, máximo 20 */
export type CatalogSearchResult = {
  source: "tmdb" | "igdb";
  externalId: string;
  mediaType: MediaType;
  title: string;
  originalTitle: string | null;
  year: number | null;
  posterUrl: string | null;
};
export type SearchResponse = CatalogSearchResult[];

/** Opción de imagen de un item importado (R-CA-06): póster o portada, o una captura/fondo */
export type ImageOption = { url: string; kind: "poster" | "cover" | "artwork" | "screenshot" };

/** POST /api/catalogo/importar (R-CA-04) */
export type ImportResponse = { catalogItemId: string; imageOptions: ImageOption[] };

/** Datos de un item del catálogo como los muestran las listas (imágenes ya resueltas, T-08) */
export type CatalogItemSummary = GroupItemsResponse["items"][number]["item"];

/**
 * GET /api/biblioteca (R-CA-11, R-CA-12): solo lo propio. Items activos con estado, nota activa o notas
 * privadas, el más reciente primero. Las notas privadas solo vienen en la ficha.
 */
export type LibraryResponse = {
  items: {
    catalogItemId: string;
    status: ItemStatus | null;
    rating: number | null;
    ratingCustom: number | null;
    customImageUrl: string | null;
    updatedAt: number;
    item: CatalogItemSummary;
  }[];
};

/**
 * GET /api/catalogo/:catalogItemId (ficha D2): el item, lo mío (estado, nota, notas privadas) y mis grupos
 * activos donde el item está en la lista, con su estado y el promedio de sus integrantes activos.
 */
export type ItemDetailResponse = {
  item: CatalogItemSummary & { originalTitle: string | null; overview: string | null; imageOptions: ImageOption[] };
  mine: {
    inLibrary: boolean;
    status: ItemStatus | null;
    notes: string | null;
    rating: number | null;
    /** Nota fuera de escala (R-CA-27) */
    ratingCustom: number | null;
    /** Mis notas por temporada (R-CA-28): solo series y anime, solo las mías */
    seasons: { season: number; rating: number }[];
    customImageUrl: string | null;
  };
  groups: { groupId: string; groupName: string; groupItemId: string; status: ItemStatus; groupAvg: number | null; doneAt: number | null }[];
};

/**
 * GET /api/g/:groupId/papelera (R-MR-26): lo borrado del grupo, lo más reciente primero, máx. 200.
 * `title`: recuerdo, título del recuerdo de la foto, item del catálogo; en un hilo, los dos recuerdos (`other`).
 * `blocked`: no se puede restaurar todavía porque su recuerdo (o uno de los extremos del hilo) está borrado (R-MR-09).
 */
export type TrashResponse = {
  items: {
    type: "memory" | "photo" | "edge" | "item" | "plan";
    id: string;
    title: string;
    other: string | null;
    mediaType: MediaType | null;
    thumbUrl: string | null;
    deletedAt: number;
    deletedBy: { userId: string; displayName: string } | null;
    blocked: boolean;
  }[];
};

/**
 * GET /api/g/:groupId/actividad?antes=&limite= (R-PL-22): últimas acciones del grupo, de la más nueva a la más vieja.
 * `targetId` es a dónde lleva tocar la fila, solo si el elemento sigue activo (`linkable`): el recuerdo (también para
 * fotos e hilos), el item del catálogo (`catalogItemId`, para `/item/:id`) o el plan. `next` es el cursor de "Ver más".
 */
export type ActivityResponse = {
  items: {
    id: number;
    action: string;
    entityType: string;
    actor: { userId: string; displayName: string } | null;
    title: string | null;
    other: string | null;
    count: number | null;
    status: ItemStatus | null;
    mediaType: MediaType | null;
    createdAt: number;
    linkable: boolean;
    targetId: string | null;
  }[];
  next: number | null;
};

/**
 * GET /api/g/:groupId/mapa (spec 02 "Lectura del mapa"): recuerdos activos, hilos con ambos extremos activos,
 * fotos (solo miniaturas, firmadas por 1 h, R-MR-17) y vínculos de esos recuerdos.
 * GET /api/g/:groupId/recuerdos/:id devuelve lo mismo filtrado a un recuerdo (para aplicar un evento change).
 */
export type MapResponse = {
  memories: {
    id: string;
    title: string;
    body: string;
    happenedOn: string;
    happenedPrecision: DatePrecision;
    posX: number;
    posY: number;
    createdBy: string | null;
    updatedBy: string | null;
    /** Para el pie del detalle: "{nombre} lo editó …" solo si cambió después de crearse */
    createdAt: number;
    updatedAt: number;
  }[];
  edges: { id: string; memoryA: string; memoryB: string; label: string | null }[];
  /** `thumbUrl` firmada solo en la portada de cada recuerdo (en `/recuerdos/:id`, en todas); null en las demás (T-53) */
  photos: { id: string; memoryId: string; thumbUrl: string | null; width: number; height: number; position: number }[];
  /** `item`: título y tipo del item vinculado; `removed` si lo quitaron de la lista (R-MR-20) */
  links: {
    id: string;
    memoryId: string;
    groupItemId: string | null;
    placeText: string | null;
    item: { title: string; mediaType: MediaType; removed: boolean } | null;
  }[];
};

/**
 * Un plan del grupo (spec 04). `item`: el de la lista del grupo, si tiene; `memoryActive`: el recuerdo en que se
 * convirtió sigue activo (para el acceso "Ver el recuerdo", R-PN-07).
 */
export type PlanDto = {
  id: string;
  title: string;
  startsAt: number;
  groupItemId: string | null;
  item: { title: string; mediaType: MediaType; imageUrl: string | null; removed: boolean } | null;
  notes: string | null;
  reminderOffsets: number[];
  status: PlanStatus;
  memoryId: string | null;
  memoryActive: boolean;
  createdBy: string | null;
  /** Zona del perfil de quien lo creó: si difiere de la mía se muestra también "21:00 en Santiago" (R-PN-02) */
  creatorTimezone: string | null;
  createdAt: number;
  updatedAt: number;
};

/** GET /api/g/:groupId/planes: todos los activos; la SPA los separa en "¿Se hizo?", "Próximos" y "Pasados" */
export type PlansResponse = { plans: PlanDto[] };

/** GET /api/admin/estado (R-PL-12) */
export type AdminStatusResponse = {
  cronRuns: { id: number; startedAt: number; finishedAt: number | null; ok: boolean | null; stats: Record<string, unknown>; error: string | null }[];
  outbox: { pending: number; failed: number };
  dbBytes: number | null;
};

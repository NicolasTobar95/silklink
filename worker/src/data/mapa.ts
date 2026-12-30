// Mapa de recuerdos (spec 02, spec 00 §5). Todo con requireMember; las escrituras van en un batch con su
// actividad, que lee el estado anterior y por eso va antes del UPDATE. El WHERE lleva siempre group_id.
import type { MapResponse } from "@shared/api";
import type { ChangeOp } from "@shared/realtime";
import type { ConnectInput, CreateLinkInput, CreateMemoryInput, UpdateEdgeInput, UpdateMemoryInput } from "@shared/schemas/mapa";
import { textoRecuerdoNuevo } from "@shared/textos-notificaciones";
import { z } from "zod";
import { AppError } from "../lib/errors";
import { PHOTO_TTL_S, signGet } from "../lib/r2";
import type { Actor } from "../types";
import { requireMember } from "./guards";
import { contextoNotificacion, insertOutbox } from "./notificaciones";

/** Qué avisar al GroupRoom después de guardar (null = no cambió nada) */
export type MapChange = { id: string; op: ChangeOp } | null;

const ACTIVITY = "INSERT INTO activity_log (group_id, actor_id, action, entity_type, entity_id, summary, created_at)";
/** 1 = borrar, 0 = restaurar, null = sin cambio */
const deletedFlag = (deleted: boolean | undefined) => (deleted === undefined ? null : deleted ? 1 : 0);

export async function createMemory(env: Env, actor: Actor, groupId: string, input: CreateMemoryInput, now = Date.now()): Promise<string> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const id = crypto.randomUUID();
  // "Nuevo recuerdo" a los demás con la preferencia encendida (R-PN-15, R-PN-16)
  const aviso = await contextoNotificacion(db, groupId, actor.userId, "memory_activity");
  const texto = textoRecuerdoNuevo({ groupId, groupName: aviso.groupName, memoryId: id, title: input.title, autor: aviso.autor });
  await db.batch([
    db
      .prepare(
        `INSERT INTO memories (id, group_id, title, body, happened_on, happened_precision, pos_x, pos_y, created_by, updated_by, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9, ?10, ?10)`,
      )
      .bind(id, groupId, input.title, input.body ?? "", input.happenedOn, input.happenedPrecision, input.posX, input.posY, actor.userId, now),
    db.prepare(`${ACTIVITY} VALUES (?1, ?2, 'memory.created', 'memory', ?3, json_object('title', ?4), ?5)`).bind(groupId, actor.userId, id, input.title, now),
    ...aviso.destinatarios.map((d) => insertOutbox(db, d.userId, "memory_activity", texto, now)),
  ]);
  return id;
}

/**
 * Editar, mover, borrar o restaurar (R-MR-04, R-MR-05, R-MR-11). Un recuerdo borrado solo acepta restaurarse.
 * Mover no registra actividad (T-11); editar sin cambios tampoco escribe.
 */
export async function updateMemory(env: Env, actor: Actor, groupId: string, id: string, input: UpdateMemoryInput, now = Date.now()): Promise<MapChange> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const del = deletedFlag(input.deleted);
  // ?1 grupo · ?2 id · ?3 actor · ?4 ahora · ?5 título · ?6 cuerpo · ?7 fecha · ?8 precisión · ?9 x · ?10 y · ?11 borrar/restaurar
  const params = [groupId, id, actor.userId, now, input.title ?? null, input.body ?? null, input.happenedOn ?? null, input.happenedPrecision ?? null, input.posX ?? null, input.posY ?? null, del];
  // Borrado: solo se puede borrar (de nuevo, sin efecto) o restaurar
  const row = "id = ?2 AND group_id = ?1 AND (deleted_at IS NULL OR ?11 IS NOT NULL)";
  const content = `((?5 IS NOT NULL AND title IS NOT ?5) OR (?6 IS NOT NULL AND body IS NOT ?6)
    OR (?7 IS NOT NULL AND (happened_on IS NOT ?7 OR happened_precision IS NOT ?8)))`;
  const log = (action: string, summary: string, when: string) =>
    db.prepare(`${ACTIVITY} SELECT ?1, ?3, '${action}', 'memory', id, ${summary}, ?4 FROM memories WHERE ${row} AND ${when}`).bind(...params);

  const results = await db.batch([
    log("memory.updated", "json_object('title', COALESCE(?5, title))", `deleted_at IS NULL AND ${content}`),
    log("memory.deleted", "json_object('title', title)", "?11 = 1 AND deleted_at IS NULL"),
    log("memory.restored", "json_object('title', title)", "?11 = 0 AND deleted_at IS NOT NULL"),
    db
      .prepare(
        `UPDATE memories SET
           title = COALESCE(?5, title), body = COALESCE(?6, body),
           happened_on = COALESCE(?7, happened_on), happened_precision = COALESCE(?8, happened_precision),
           pos_x = COALESCE(?9, pos_x), pos_y = COALESCE(?10, pos_y),
           deleted_by = CASE WHEN ?11 = 1 AND deleted_at IS NULL THEN ?3 WHEN ?11 = 0 THEN NULL ELSE deleted_by END,
           deleted_at = CASE WHEN ?11 = 1 THEN COALESCE(deleted_at, ?4) WHEN ?11 = 0 THEN NULL ELSE deleted_at END,
           updated_at = ?4, updated_by = ?3
         WHERE ${row} AND (${content}
           OR (?9 IS NOT NULL AND (pos_x IS NOT ?9 OR pos_y IS NOT ?10))
           OR (?11 = 1 AND deleted_at IS NULL) OR (?11 = 0 AND deleted_at IS NOT NULL))`,
      )
      .bind(...params),
    db.prepare(`SELECT 1 AS ok FROM memories WHERE ${row}`).bind(...params),
  ]);
  if ((results[4]?.results.length ?? 0) === 0) throw new AppError("not_found");
  if ((results[3]?.meta.changes ?? 0) === 0) return null;
  return { id, op: del === 1 ? "delete" : "update" };
}

// Títulos de ambos extremos para el resumen de la actividad: "conectó {A} con {B}" (pantallas.md F6)
const EDGE_SUMMARY = "json_object('a', ma.title, 'b', mb.title)";
const EDGE_FROM = "FROM memory_edges e JOIN memories ma ON ma.id = e.memory_a JOIN memories mb ON mb.id = e.memory_b";
const ENDS_ACTIVE = (e: string) =>
  `EXISTS (SELECT 1 FROM memories WHERE id = ${e}.memory_a AND deleted_at IS NULL)
   AND EXISTS (SELECT 1 FROM memories WHERE id = ${e}.memory_b AND deleted_at IS NULL)`;

/**
 * connectMemories (R-MR-07, DB-T07): normaliza el par, crea o restaura. Ambos recuerdos activos y del grupo;
 * si no, no escribe nada y responde not_found. Conectar dos ya conectados devuelve la misma conexión.
 */
export async function connectMemories(env: Env, actor: Actor, groupId: string, input: ConnectInput, now = Date.now()): Promise<{ id: string; change: MapChange }> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  if (input.a === input.b) throw new AppError("invalid_input");
  const [x, y] = input.a < input.b ? [input.a, input.b] : [input.b, input.a];
  const newId = crypto.randomUUID();
  const label = input.label ?? null;
  const [restored, upsert, created, row] = await db.batch([
    db
      .prepare(
        `${ACTIVITY} SELECT ?1, ?4, 'edge.restored', 'edge', e.id, ${EDGE_SUMMARY}, ?5 ${EDGE_FROM}
         WHERE e.memory_a = ?2 AND e.memory_b = ?3 AND e.group_id = ?1 AND e.deleted_at IS NOT NULL
           AND ma.deleted_at IS NULL AND mb.deleted_at IS NULL`,
      )
      .bind(groupId, x, y, actor.userId, now),
    db
      .prepare(
        `INSERT INTO memory_edges (id, group_id, memory_a, memory_b, label, created_by, created_at)
         SELECT ?6, ?1, ma.id, mb.id, ?7, ?4, ?5 FROM memories ma JOIN memories mb ON mb.id = ?3
         WHERE ma.id = ?2 AND ma.group_id = ?1 AND mb.group_id = ?1 AND ma.deleted_at IS NULL AND mb.deleted_at IS NULL
         ON CONFLICT (memory_a, memory_b) DO UPDATE SET
           deleted_at = NULL, deleted_by = NULL, label = COALESCE(excluded.label, memory_edges.label)
         WHERE memory_edges.deleted_at IS NOT NULL OR (excluded.label IS NOT NULL AND memory_edges.label IS NOT excluded.label)`,
      )
      .bind(groupId, x, y, actor.userId, now, newId, label),
    db.prepare(`${ACTIVITY} SELECT ?1, ?2, 'edge.created', 'edge', e.id, ${EDGE_SUMMARY}, ?3 ${EDGE_FROM} WHERE e.id = ?4`).bind(groupId, actor.userId, now, newId),
    db
      .prepare(
        `SELECT e.id FROM memory_edges e JOIN memories ma ON ma.id = e.memory_a AND ma.deleted_at IS NULL
         JOIN memories mb ON mb.id = e.memory_b AND mb.deleted_at IS NULL
         WHERE e.memory_a = ?2 AND e.memory_b = ?3 AND e.group_id = ?1 AND e.deleted_at IS NULL`,
      )
      .bind(groupId, x, y),
  ]);
  const id = (row?.results[0] as { id: string } | undefined)?.id;
  if (!id) throw new AppError("not_found");
  if ((created?.meta.changes ?? 0) > 0) return { id, change: { id, op: "insert" } };
  if ((restored?.meta.changes ?? 0) > 0 || (upsert?.meta.changes ?? 0) > 0) return { id, change: { id, op: "update" } };
  return { id, change: null };
}

/** Etiqueta, cortar o restaurar un hilo (R-MR-08, R-MR-09). Solo se restaura con ambos recuerdos activos. */
export async function updateEdge(env: Env, actor: Actor, groupId: string, id: string, input: UpdateEdgeInput, now = Date.now()): Promise<MapChange> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const del = deletedFlag(input.deleted);
  // ?1 grupo · ?2 id · ?3 actor · ?4 ahora · ?5 cambia etiqueta · ?6 etiqueta · ?7 borrar/restaurar
  const params = [groupId, id, actor.userId, now, input.label === undefined ? 0 : 1, input.label ?? null, del];
  const row = `e.id = ?2 AND e.group_id = ?1 AND (e.deleted_at IS NULL OR ?7 IS NOT NULL) AND (?7 IS NOT 0 OR (${ENDS_ACTIVE("e")}))`;
  const log = (action: string, when: string) =>
    db.prepare(`${ACTIVITY} SELECT ?1, ?3, '${action}', 'edge', e.id, ${EDGE_SUMMARY}, ?4 ${EDGE_FROM} WHERE ${row} AND ${when}`).bind(...params);

  const results = await db.batch([
    log("edge.deleted", "?7 = 1 AND e.deleted_at IS NULL"),
    log("edge.restored", "?7 = 0 AND e.deleted_at IS NOT NULL"),
    db
      .prepare(
        `UPDATE memory_edges AS e SET
           label = CASE WHEN ?5 = 1 THEN ?6 ELSE label END,
           deleted_by = CASE WHEN ?7 = 1 AND deleted_at IS NULL THEN ?3 WHEN ?7 = 0 THEN NULL ELSE deleted_by END,
           deleted_at = CASE WHEN ?7 = 1 THEN COALESCE(deleted_at, ?4) WHEN ?7 = 0 THEN NULL ELSE deleted_at END
         WHERE ${row} AND ((?5 = 1 AND label IS NOT ?6) OR (?7 = 1 AND deleted_at IS NULL) OR (?7 = 0 AND deleted_at IS NOT NULL))`,
      )
      .bind(...params),
    db.prepare(`SELECT e.deleted_at IS NOT NULL AS borrada, (${ENDS_ACTIVE("e")}) AS extremos FROM memory_edges e WHERE e.id = ?2 AND e.group_id = ?1`).bind(groupId, id),
  ]);
  const state = results[3]?.results[0] as { borrada: number; extremos: number } | undefined;
  if (!state) throw new AppError("not_found");
  if ((results[2]?.meta.changes ?? 0) > 0) return { id, op: del === 1 ? "delete" : "update" };
  // "Primero restaura el recuerdo" (pantallas.md F5): el hilo sigue borrado
  if (del === 0 && state.borrada && !state.extremos) throw new AppError("invalid_input");
  // Editar solo la etiqueta de un hilo cortado: para la API no existe
  if (state.borrada && del === null) throw new AppError("not_found");
  return null;
}

/**
 * Vínculo a un item activo de la lista del grupo o a un lugar (R-MR-19). Si ya existe uno activo igual,
 * devuelve ese. Recuerdo o item de otro grupo (o borrados): not_found.
 */
export async function createLink(env: Env, actor: Actor, groupId: string, memoryId: string, input: CreateLinkInput, now = Date.now()): Promise<{ id: string; change: MapChange }> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const groupItemId = "groupItemId" in input ? input.groupItemId : null;
  const placeText = "placeText" in input ? input.placeText : null;
  const newId = crypto.randomUUID();
  const same = "l.memory_id = ?2 AND l.group_id = ?1 AND l.deleted_at IS NULL AND ((?3 IS NOT NULL AND l.group_item_id = ?3) OR (?4 IS NOT NULL AND l.place_text = ?4))";
  const [inserted, row] = await db.batch([
    db
      .prepare(
        `INSERT INTO memory_links (id, group_id, memory_id, group_item_id, place_text, created_by, created_at)
         SELECT ?7, ?1, m.id, ?3, ?4, ?5, ?6 FROM memories m
         WHERE m.id = ?2 AND m.group_id = ?1 AND m.deleted_at IS NULL
           AND (?3 IS NULL OR EXISTS (SELECT 1 FROM group_items gi WHERE gi.id = ?3 AND gi.group_id = ?1 AND gi.deleted_at IS NULL))
           AND NOT EXISTS (SELECT 1 FROM memory_links l WHERE ${same})`,
      )
      .bind(groupId, memoryId, groupItemId, placeText, actor.userId, now, newId),
    db.prepare(`SELECT l.id FROM memory_links l WHERE ${same} ORDER BY l.created_at LIMIT 1`).bind(groupId, memoryId, groupItemId, placeText),
  ]);
  const id = (row?.results[0] as { id: string } | undefined)?.id;
  if (!id) throw new AppError("not_found");
  return { id, change: (inserted?.meta.changes ?? 0) > 0 ? { id, op: "insert" } : null };
}

/** Quitar o restaurar un vínculo (borrado suave). No registra actividad: es parte de editar el recuerdo. */
export async function updateLink(env: Env, actor: Actor, groupId: string, id: string, deleted: boolean, now = Date.now()): Promise<MapChange> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const del = deleted ? 1 : 0;
  const [updated, exists] = await db.batch([
    db
      .prepare(
        `UPDATE memory_links SET
           deleted_by = CASE WHEN ?5 = 1 THEN ?3 ELSE NULL END,
           deleted_at = CASE WHEN ?5 = 1 THEN ?4 ELSE NULL END
         WHERE id = ?2 AND group_id = ?1 AND (deleted_at IS NULL) = (?5 = 1)`,
      )
      .bind(groupId, id, actor.userId, now, del),
    db.prepare("SELECT 1 AS ok FROM memory_links WHERE id = ?2 AND group_id = ?1").bind(groupId, id),
  ]);
  if ((exists?.results.length ?? 0) === 0) throw new AppError("not_found");
  if ((updated?.meta.changes ?? 0) === 0) return null;
  return { id, op: deleted ? "delete" : "update" };
}

type PhotoRow = { id: string; memory_id: string; r2_thumb_key: string; width: number; height: number; position: number };

/**
 * Lectura del mapa (spec 02 "Lectura del mapa", R-MR-17): cuatro consultas de solo lectura en un batch, todas
 * con group_id y deleted_at. Hilos, fotos y vínculos solo de recuerdos activos. Con memoryId, lo mismo para
 * un recuerdo (GET /recuerdos/:id); si no existe o está borrado: not_found.
 *
 * Devuelve el `MapResponse` ya como texto JSON. Recuerdos, hilos y vínculos los arma SQLite (json_object): con
 * 300 recuerdos, decodificar las filas de D1 una a una y volver a serializarlas era lo más caro de la ruta y la
 * dejaba sobre los 10 ms de CPU (T-50). Las fotos van como filas porque cada miniatura se firma aquí.
 * `json(...)` mantiene como JSON (y no como texto) lo que pasa por una subconsulta o un CASE.
 */
export async function getMapJson(env: Env, actor: Actor, groupId: string, memoryId: string | null = null, now = Date.now()): Promise<string> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const active = (col: string) => `EXISTS (SELECT 1 FROM memories m WHERE m.id = ${col} AND m.group_id = ?1 AND m.deleted_at IS NULL)`;
  const [json, photos] = await db.batch([
    db
      .prepare(
        `SELECT
           (SELECT json_group_array(json(o)) FROM (
              SELECT json_object('id', id, 'title', title, 'body', body, 'happenedOn', happened_on,
                       'happenedPrecision', happened_precision, 'posX', pos_x, 'posY', pos_y, 'createdBy', created_by,
                       'updatedBy', updated_by, 'createdAt', created_at, 'updatedAt', updated_at) AS o
              FROM memories WHERE group_id = ?1 AND deleted_at IS NULL AND (?2 IS NULL OR id = ?2))) AS memories,
           (SELECT json_group_array(json(o)) FROM (
              SELECT json_object('id', e.id, 'memoryA', e.memory_a, 'memoryB', e.memory_b, 'label', e.label) AS o
              FROM memory_edges e
              WHERE e.group_id = ?1 AND e.deleted_at IS NULL AND ${active("e.memory_a")} AND ${active("e.memory_b")}
                AND (?2 IS NULL OR e.memory_a = ?2 OR e.memory_b = ?2))) AS edges,
           (SELECT json_group_array(json(o)) FROM (
              -- R-MR-20: el título del item se muestra aunque lo hayan quitado de la lista
              SELECT json_object('id', l.id, 'memoryId', l.memory_id, 'groupItemId', l.group_item_id, 'placeText', l.place_text,
                       'item', json(CASE WHEN ci.title IS NOT NULL AND ci.media_type IS NOT NULL THEN json_object(
                         'title', ci.title, 'mediaType', ci.media_type,
                         'removed', json(CASE WHEN gi.deleted_at IS NOT NULL THEN 'true' ELSE 'false' END)) END)) AS o
              FROM memory_links l
              LEFT JOIN group_items gi ON gi.id = l.group_item_id AND gi.group_id = ?1
              LEFT JOIN catalog_items ci ON ci.id = gi.catalog_item_id
              WHERE l.group_id = ?1 AND l.deleted_at IS NULL AND ${active("l.memory_id")} AND (?2 IS NULL OR l.memory_id = ?2)
              ORDER BY l.created_at)) AS links`,
      )
      .bind(groupId, memoryId),
    db
      .prepare(
        `SELECT p.id, p.memory_id, p.r2_thumb_key, p.width, p.height, p.position FROM memory_photos p
         WHERE p.group_id = ?1 AND p.deleted_at IS NULL AND ${active("p.memory_id")} AND (?2 IS NULL OR p.memory_id = ?2)
         ORDER BY p.memory_id, p.position, p.created_at`,
      )
      .bind(groupId, memoryId),
  ]);
  const parts = jsonParts.parse(json?.results[0]);
  if (memoryId !== null && parts.memories === "[]") throw new AppError("not_found");
  // El mapa firma solo la portada de cada recuerdo (R-MR-16): firmar hasta 10 miniaturas por recuerdo lo dejaba
  // sobre los 10 ms de CPU. El detalle pide las demás con POST /api/fotos/firmar. Un solo recuerdo las trae todas (T-53).
  const rows = (photos?.results ?? []) as PhotoRow[];
  const signed: MapResponse["photos"] = await Promise.all(
    rows.map(async (p, i) => ({
      id: p.id,
      memoryId: p.memory_id,
      thumbUrl: memoryId !== null || rows[i - 1]?.memory_id !== p.memory_id ? await signGet(env, p.r2_thumb_key, PHOTO_TTL_S, now) : null,
      width: p.width,
      height: p.height,
      position: p.position,
    })),
  );
  return `{"memories":${parts.memories},"edges":${parts.edges},"photos":${JSON.stringify(signed)},"links":${parts.links}}`;
}

const jsonParts = z.object({ memories: z.string(), edges: z.string(), links: z.string() });

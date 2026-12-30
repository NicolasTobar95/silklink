// Notas y biblioteca (Fase 3, tarea 3.1): DB-T05, DB-T06, R-CA-11..13, R-CA-20..25. Escritas antes que la UI:
// sin RLS, estas pruebas son la única red para la privacidad de las notas (errores comunes 16).
import { env, exports } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";
import { agregarIntegrante, call, crearGrupo, crearUsuario, ORIGIN } from "../helpers";

type Usuario = Awaited<ReturnType<typeof crearUsuario>>;
type GroupItem = { id: string; status: string; item: { id: string }; ratings: { userId: string; rating: number }[]; groupAvg: number | null; myRating: number | null };
type LibraryItem = { catalogItemId: string; status: string | null; rating: number | null; item: { id: string; title: string } };
type Detail = {
  item: { id: string; title: string };
  mine: { inLibrary: boolean; status: string | null; notes: string | null; rating: number | null };
  groups: { groupId: string; groupItemId: string; status: string; groupAvg: number | null }[];
};

const uid = () => crypto.randomUUID().slice(0, 8);
const usuario = (nombre: string) => crearUsuario(`${nombre}.nt.${uid()}@silklink.test`, nombre);

async function itemManual(cookie: string, title = "Amélie") {
  const res = await call("/api/catalogo/manual", { body: { mediaType: "movie", title, year: 2001 }, cookie });
  expect(res.status).toBe(201);
  return (await res.json<{ catalogItemId: string }>()).catalogItemId;
}

async function agregar(groupId: string, catalogItemId: string, cookie: string) {
  const res = await call(`/api/g/${groupId}/catalogo`, { body: { catalogItemId }, cookie });
  expect(res.status).toBe(201);
  return (await res.json<{ groupItemId: string }>()).groupItemId;
}

const evaluar = (catalogItemId: string, rating: number, cookie: string) => call(`/api/notas/${catalogItemId}`, { method: "PUT", body: { rating }, cookie });
const quitarNota = (catalogItemId: string, cookie: string) => call(`/api/notas/${catalogItemId}`, { method: "DELETE", cookie });

async function lista(groupId: string, cookie: string) {
  const res = await call(`/api/g/${groupId}/catalogo`, { cookie });
  expect(res.status).toBe(200);
  return (await res.json<{ items: GroupItem[] }>()).items;
}

async function biblioteca(cookie: string, query = "") {
  const res = await call(`/api/biblioteca${query}`, { cookie });
  expect(res.status).toBe(200);
  return (await res.json<{ items: LibraryItem[] }>()).items;
}

async function ficha(catalogItemId: string, cookie: string) {
  const res = await call(`/api/catalogo/${catalogItemId}`, { cookie });
  expect(res.status).toBe(200);
  return res.json<Detail>();
}

const fila = (tabla: "user_items" | "user_ratings", userId: string, catalogItemId: string) =>
  env.DB.prepare(`SELECT * FROM ${tabla} WHERE user_id = ?1 AND catalog_item_id = ?2`).bind(userId, catalogItemId).first<Record<string, unknown>>();

/** Pareja Ana y Beto con un grupo común */
async function pareja() {
  const ana = await usuario("ana");
  const beto = await usuario("beto");
  const g = await crearGrupo(ana.actor);
  await agregarIntegrante(g, beto.actor);
  return { ana, beto, g };
}

describe("rateItem y unrateItem (R-CA-20..22)", () => {
  it("solo acepta 0,5 a 5 en pasos de 0,5; evaluar dos veces actualiza la misma fila", async () => {
    const ana = await usuario("ana");
    const item = await itemManual(ana.cookie);
    for (const malo of [4.3, 0, 5.5, -1]) {
      const res = await evaluar(item, malo, ana.cookie);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_rating" });
    }
    expect((await evaluar(item, 4.5, ana.cookie)).status).toBe(204);
    expect((await evaluar(item, 3, ana.cookie)).status).toBe(204);
    const { results } = await env.DB.prepare("SELECT rating FROM user_ratings WHERE user_id = ?1 AND catalog_item_id = ?2").bind(ana.actor.userId, item).all();
    expect(results).toEqual([{ rating: 3 }]);
  });

  it("evaluar crea user_items sin estado y no cambia un estado existente ni las notas privadas", async () => {
    const ana = await usuario("ana");
    const item = await itemManual(ana.cookie);
    await evaluar(item, 4, ana.cookie);
    expect(await fila("user_items", ana.actor.userId, item)).toMatchObject({ status: null, deleted_at: null });

    expect((await call(`/api/biblioteca/${item}`, { method: "PUT", body: { status: "done", notes: "La vimos en el cine" }, cookie: ana.cookie })).status).toBe(204);
    // Quitada de la biblioteca: evaluar la restaura sin tocar su estado ni sus notas
    expect((await call(`/api/biblioteca/${item}`, { method: "PATCH", body: { deleted: true }, cookie: ana.cookie })).status).toBe(204);
    await evaluar(item, 3.5, ana.cookie);
    expect(await fila("user_items", ana.actor.userId, item)).toMatchObject({ status: "done", notes: "La vimos en el cine", deleted_at: null });
  });

  it("evaluar nunca toca group_items, y cambiar el estado del grupo no toca la biblioteca (R-CA-16, AC-CA-02)", async () => {
    const { ana, beto, g } = await pareja();
    const item = await itemManual(ana.cookie);
    const gi = await agregar(g, item, ana.cookie);
    await call(`/api/biblioteca/${item}`, { method: "PUT", body: { status: "pending" }, cookie: ana.cookie });
    const antes = await env.DB.prepare("SELECT status, updated_at FROM group_items WHERE id = ?1").bind(gi).first();

    await evaluar(item, 4, ana.cookie);
    expect(await env.DB.prepare("SELECT status, updated_at FROM group_items WHERE id = ?1").bind(gi).first()).toEqual(antes);

    expect((await call(`/api/g/${g}/catalogo/${gi}`, { method: "PATCH", body: { status: "done" }, cookie: beto.cookie })).status).toBe(204);
    expect((await fila("user_items", ana.actor.userId, item))?.status).toBe("pending");
    expect(await fila("user_items", beto.actor.userId, item)).toBeNull();

    // Y al revés: el estado personal no cambia el del grupo
    await call(`/api/biblioteca/${item}`, { method: "PUT", body: { status: "in_progress" }, cookie: ana.cookie });
    expect((await lista(g, ana.cookie))[0]?.status).toBe("done");
  });

  it("quitar la nota es borrado suave y la saca de todos los contextos; no toca la biblioteca", async () => {
    const { ana, beto, g } = await pareja();
    const item = await itemManual(ana.cookie);
    await agregar(g, item, ana.cookie);
    await evaluar(item, 4, ana.cookie);
    expect((await quitarNota(item, ana.cookie)).status).toBe(204);
    expect((await fila("user_ratings", ana.actor.userId, item))?.deleted_at).not.toBeNull();
    expect((await fila("user_items", ana.actor.userId, item))?.deleted_at).toBeNull();
    expect((await lista(g, beto.cookie))[0]).toMatchObject({ ratings: [], groupAvg: null });
    expect((await ficha(item, ana.cookie)).mine.rating).toBeNull();
    // Quitar una nota que no existe no falla
    expect((await quitarNota(await itemManual(ana.cookie, "Otra"), ana.cookie)).status).toBe(204);
  });

  it("evaluar un item que no existe responde not_found", async () => {
    const ana = await usuario("ana");
    const res = await evaluar(crypto.randomUUID(), 4, ana.cookie);
    expect(res.status).toBe(404);
  });

  it("sin sesión 401 en notas, biblioteca y ficha", async () => {
    const id = crypto.randomUUID();
    expect((await evaluar(id, 4, "")).status).toBe(401);
    expect((await quitarNota(id, "")).status).toBe(401);
    expect((await call("/api/biblioteca")).status).toBe(401);
    expect((await call(`/api/biblioteca/${id}`, { method: "PUT", body: { status: "pending" } })).status).toBe(401);
    expect((await call(`/api/catalogo/${id}`)).status).toBe(401);
  });
});

describe("DB-T05: nadie lee la biblioteca ni las notas de otro (R-CA-11, AC-CA-05)", () => {
  it("B no obtiene user_items ni user_ratings de A por ninguna ruta", async () => {
    const { ana, beto, g } = await pareja();
    const privado = await itemManual(ana.cookie, "Solo de Ana");
    await evaluar(privado, 5, ana.cookie);
    await call(`/api/biblioteca/${privado}`, { method: "PUT", body: { status: "in_progress", notes: "secreto" }, cookie: ana.cookie });

    // Biblioteca de Beto: vacía, con cualquier filtro
    for (const q of ["", "?tipo=movie", "?estado=in_progress", "?evaluados=1"]) expect(await biblioteca(beto.cookie, q)).toEqual([]);
    // Ficha: el item se ve (catálogo público), pero "mine" es de Beto y no hay grupos con él
    const f = await ficha(privado, beto.cookie);
    expect(f.item.title).toBe("Solo de Ana");
    expect(f.mine).toEqual({ inLibrary: false, status: null, notes: null, rating: null, ratingCustom: null, seasons: [], customImageUrl: null });
    expect(f.groups).toEqual([]);
    expect(JSON.stringify(f)).not.toContain("secreto");
    // Lista del grupo: el item no está, así que no aparece ni su nota
    expect(await lista(g, beto.cookie)).toEqual([]);
    // Los parámetros no permiten pedir datos de otro usuario
    for (const q of [`?userId=${ana.actor.userId}`, `?user_id=${ana.actor.userId}`]) {
      const res = await call(`/api/biblioteca${q}`, { cookie: beto.cookie });
      expect(JSON.stringify(await res.json())).not.toContain(privado);
    }
    // Las escrituras de Beto sobre ese item solo tocan su propia fila
    await call(`/api/biblioteca/${privado}`, { method: "PATCH", body: { deleted: true }, cookie: beto.cookie });
    await quitarNota(privado, beto.cookie);
    expect(await fila("user_items", ana.actor.userId, privado)).toMatchObject({ status: "in_progress", deleted_at: null });
    expect(await fila("user_ratings", ana.actor.userId, privado)).toMatchObject({ rating: 5, deleted_at: null });
  });

  it("la biblioteca y la ficha de A muestran lo suyo", async () => {
    const ana = await usuario("ana");
    const item = await itemManual(ana.cookie);
    await evaluar(item, 4, ana.cookie);
    await call(`/api/biblioteca/${item}`, { method: "PUT", body: { notes: "Volver a verla" }, cookie: ana.cookie });
    expect(await biblioteca(ana.cookie)).toEqual([expect.objectContaining({ catalogItemId: item, status: null, rating: 4 })]);
    expect((await ficha(item, ana.cookie)).mine).toEqual({ inLibrary: true, status: null, notes: "Volver a verla", rating: 4, ratingCustom: null, seasons: [], customImageUrl: null });
  });
});

describe("DB-T06: la nota se ve en el grupo solo mientras el item está en su lista (R-CA-23)", () => {
  it("evaluado fuera de la lista no aparece; agregado aparece; quitado desaparece", async () => {
    const { ana, beto, g } = await pareja();
    const item = await itemManual(ana.cookie);
    await evaluar(item, 4, ana.cookie);
    expect(await lista(g, beto.cookie)).toEqual([]);

    // Quien agrega comparte su nota previa (R-CA-26)
    const gi = await agregar(g, item, ana.cookie);
    expect((await lista(g, beto.cookie))[0]).toMatchObject({ id: gi, ratings: [{ userId: ana.actor.userId, rating: 4 }], groupAvg: 4 });
    expect((await ficha(item, ana.cookie)).groups).toEqual([{ groupId: g, groupName: "Prueba", groupItemId: gi, status: "pending", groupAvg: 4, doneAt: null }]);

    await call(`/api/g/${g}/catalogo/${gi}`, { method: "PATCH", body: { deleted: true }, cookie: beto.cookie });
    expect(await lista(g, beto.cookie)).toEqual([]);
    expect((await ficha(item, ana.cookie)).groups).toEqual([]);
  });

  it("R-CA-24: si A sale del grupo o desactiva su cuenta, su nota deja de verse y de contar", async () => {
    const ana = await usuario("ana");
    const beto = await usuario("beto");
    const caro = await usuario("caro");
    const g = await crearGrupo(ana.actor, "grupo");
    await agregarIntegrante(g, beto.actor);
    await agregarIntegrante(g, caro.actor);
    const item = await itemManual(ana.cookie);
    await agregar(g, item, ana.cookie);
    await evaluar(item, 5, ana.cookie);
    await evaluar(item, 3, beto.cookie);
    await evaluar(item, 2, caro.cookie);
    expect((await lista(g, caro.cookie))[0]?.groupAvg).toBe(3.3);

    await env.DB.prepare("UPDATE group_members SET left_at = ?3 WHERE group_id = ?1 AND user_id = ?2").bind(g, ana.actor.userId, Date.now()).run();
    expect((await lista(g, caro.cookie))[0]).toMatchObject({ groupAvg: 2.5 });
    expect((await lista(g, caro.cookie))[0]?.ratings.map((r) => r.userId)).not.toContain(ana.actor.userId);

    await env.DB.prepare("UPDATE profiles SET deactivated_at = ?2 WHERE id = ?1").bind(beto.actor.userId, Date.now()).run();
    expect((await lista(g, caro.cookie))[0]).toMatchObject({ ratings: [{ userId: caro.actor.userId, rating: 2 }], groupAvg: 2 });
  });

  it("GET /api/g/:id/catalogo de un grupo ajeno responde 403 not_member", async () => {
    const { g } = await pareja();
    const ajeno = await usuario("ajeno");
    const res = await call(`/api/g/${g}/catalogo`, { cookie: ajeno.cookie });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "not_member" });
  });
});

describe("R-CA-26: la lista solo muestra notas puestas desde que el item entró (H1, T-66)", () => {
  // Las marcas son milisegundos: una pausa evita que dos pasos caigan en el mismo instante
  const pausa = () => new Promise((r) => setTimeout(r, 5));
  const mia = (items: GroupItem[], userId: string) => items[0]?.ratings.find((r) => r.userId === userId)?.rating;

  it("sondeo: agregar a la lista no revela la nota previa de otro; quitar y volver a agregar tampoco", async () => {
    const { ana, beto, g } = await pareja();
    const item = await itemManual(ana.cookie);
    await evaluar(item, 2, ana.cookie);
    await pausa();
    const gi = await agregar(g, item, beto.cookie);
    expect((await lista(g, beto.cookie))[0]).toMatchObject({ id: gi, ratings: [], groupAvg: null });
    expect((await ficha(item, beto.cookie)).groups[0]?.groupAvg).toBeNull();

    // Visible tras agregar, luego quitado: una nota puesta mientras no está en la lista no se cuela al volver
    await evaluar(item, 4, ana.cookie);
    expect(mia(await lista(g, beto.cookie), ana.actor.userId)).toBe(4);
    await call(`/api/g/${g}/catalogo/${gi}`, { method: "PATCH", body: { deleted: true }, cookie: beto.cookie });
    await evaluar(item, 1, ana.cookie);
    await pausa();
    await call(`/api/g/${g}/catalogo/${gi}`, { method: "PATCH", body: { deleted: false }, cookie: beto.cookie });
    expect((await lista(g, beto.cookie))[0]).toMatchObject({ ratings: [], groupAvg: null });
    await call(`/api/g/${g}/catalogo/${gi}`, { method: "PATCH", body: { deleted: true }, cookie: beto.cookie });
    await pausa();
    await agregar(g, item, beto.cookie);
    expect((await lista(g, beto.cookie))[0]).toMatchObject({ ratings: [], groupAvg: null });
  });

  it("quien agrega o restaura comparte su nota previa", async () => {
    const { ana, beto, g } = await pareja();
    const item = await itemManual(ana.cookie);
    await evaluar(item, 4.5, ana.cookie);
    await evaluar(item, 3, beto.cookie);
    await pausa();
    const gi = await agregar(g, item, ana.cookie);
    expect((await lista(g, beto.cookie))[0]).toMatchObject({ ratings: [{ userId: ana.actor.userId, rating: 4.5 }], groupAvg: 4.5, addedBy: ana.actor.userId });
    expect((await ficha(item, ana.cookie)).groups[0]?.groupAvg).toBe(4.5);

    await call(`/api/g/${g}/catalogo/${gi}`, { method: "PATCH", body: { deleted: true }, cookie: ana.cookie });
    await pausa();
    await call(`/api/g/${g}/catalogo/${gi}`, { method: "PATCH", body: { deleted: false }, cookie: beto.cookie });
    expect((await lista(g, ana.cookie))[0]).toMatchObject({ ratings: [{ userId: beto.actor.userId, rating: 3 }], groupAvg: 3, addedBy: beto.actor.userId });
  });

  it("al unirse a un grupo, las notas previas del nuevo integrante quedan ocultas", async () => {
    const { ana, g } = await pareja();
    const caro = await usuario("caro");
    const item = await itemManual(ana.cookie);
    await agregar(g, item, ana.cookie);
    await evaluar(item, 5, caro.cookie);
    await pausa();
    await agregarIntegrante(g, caro.actor);
    expect(mia(await lista(g, ana.cookie), caro.actor.userId)).toBeUndefined();
    // Caro ve su propia nota aparte (myRating), sin que cuente en el grupo
    expect((await lista(g, caro.cookie))[0]).toMatchObject({ myRating: 5, groupAvg: null });
  });

  it("volver a guardar la nota (Mostrarla) o cambiarla la muestra en el grupo", async () => {
    const { ana, beto, g } = await pareja();
    const item = await itemManual(ana.cookie);
    await evaluar(item, 3.5, ana.cookie);
    await pausa();
    await agregar(g, item, beto.cookie);
    expect((await lista(g, ana.cookie))[0]).toMatchObject({ ratings: [], myRating: 3.5 });
    await pausa();
    await evaluar(item, 3.5, ana.cookie);
    expect((await lista(g, beto.cookie))[0]).toMatchObject({ ratings: [{ userId: ana.actor.userId, rating: 3.5 }], groupAvg: 3.5 });
    // myRating es solo del que pide: nunca trae la nota de otro
    expect((await lista(g, beto.cookie))[0]?.myRating).toBeNull();
  });
});

describe("biblioteca (R-CA-12, R-CA-13)", () => {
  it("muestra items con estado, nota o notas privadas; filtra por tipo, estado y evaluados", async () => {
    const ana = await usuario("ana");
    const conEstado = await itemManual(ana.cookie, "Con estado");
    const conNota = await itemManual(ana.cookie, "Con nota");
    const conNotas = await itemManual(ana.cookie, "Con notas privadas");
    const vacio = await itemManual(ana.cookie, "Vacío");
    await call(`/api/biblioteca/${conEstado}`, { method: "PUT", body: { status: "pending" }, cookie: ana.cookie });
    await evaluar(conNota, 4, ana.cookie);
    await call(`/api/biblioteca/${conNotas}`, { method: "PUT", body: { notes: "algo" }, cookie: ana.cookie });
    await call(`/api/biblioteca/${vacio}`, { method: "PUT", body: { status: "done" }, cookie: ana.cookie });
    await call(`/api/biblioteca/${vacio}`, { method: "PUT", body: { status: null }, cookie: ana.cookie });

    const ids = (items: LibraryItem[]) => items.map((i) => i.catalogItemId).sort();
    expect(ids(await biblioteca(ana.cookie))).toEqual([conEstado, conNota, conNotas].sort());
    expect(ids(await biblioteca(ana.cookie, "?estado=pending"))).toEqual([conEstado]);
    expect(ids(await biblioteca(ana.cookie, "?evaluados=1"))).toEqual([conNota]);
    expect(ids(await biblioteca(ana.cookie, "?tipo=game"))).toEqual([]);
    expect((await call("/api/biblioteca?estado=otro", { cookie: ana.cookie })).status).toBe(400);
  });

  it("quitar un item es borrado suave y mantiene la nota en los grupos; restaurar lo devuelve", async () => {
    const { ana, beto, g } = await pareja();
    const item = await itemManual(ana.cookie);
    await agregar(g, item, ana.cookie);
    await evaluar(item, 4, ana.cookie);
    expect((await call(`/api/biblioteca/${item}`, { method: "PATCH", body: { deleted: true }, cookie: ana.cookie })).status).toBe(204);
    expect(await biblioteca(ana.cookie)).toEqual([]);
    expect((await fila("user_items", ana.actor.userId, item))?.deleted_at).not.toBeNull();
    expect((await lista(g, beto.cookie))[0]?.groupAvg).toBe(4);
    expect((await call(`/api/biblioteca/${item}`, { method: "PATCH", body: { deleted: false }, cookie: ana.cookie })).status).toBe(204);
    expect(await biblioteca(ana.cookie)).toHaveLength(1);
    // Sin fila no hay nada que quitar
    expect((await call(`/api/biblioteca/${await itemManual(ana.cookie, "Otra")}`, { method: "PATCH", body: { deleted: true }, cookie: ana.cookie })).status).toBe(404);
  });

  it("PUT valida: notas hasta 2000, imagen propia o de TMDB/IGDB, item existente", async () => {
    const ana = await usuario("ana");
    const item = await itemManual(ana.cookie);
    const put = (body: Record<string, unknown>, id = item) => call(`/api/biblioteca/${id}`, { method: "PUT", body, cookie: ana.cookie });
    expect((await put({ notes: "x".repeat(2001) })).status).toBe(400);
    expect((await put({ customImageUrl: "https://evil.example/a.jpg" })).status).toBe(400);
    expect((await put({ customImageUrl: "https://image.tmdb.org/t/p/w500/a.jpg" })).status).toBe(204);
    expect((await put({ status: "pending" }, crypto.randomUUID())).status).toBe(404);
  });
});

describe("límite de búsquedas (patrones §5.5)", () => {
  it("hitRateLimit cuenta por usuario y minuto", async () => {
    const { hitRateLimit } = await import("../../src/data/limites");
    const ana = await usuario("ana");
    const t = Date.UTC(2026, 10, 2, 12, 0, 30);
    for (let i = 0; i < 3; i++) await hitRateLimit(env, ana.actor, 3, t);
    await expect(hitRateLimit(env, ana.actor, 3, t)).rejects.toMatchObject({ code: "rate_limited" });
    // El minuto siguiente empieza de cero
    await expect(hitRateLimit(env, ana.actor, 3, t + 60_000)).resolves.toBeUndefined();
  });
});

describe("señal rating_changed (R-CA-25, T-07)", () => {
  function abrir(groupId: string, cookie: string) {
    return exports.default.fetch(new Request(`${ORIGIN}/ws/g/${groupId}`, { headers: { upgrade: "websocket", cookie, origin: ORIGIN } }));
  }
  function escuchar(res: Response) {
    const ws = res.webSocket;
    if (!ws) throw new Error(`sin socket: ${res.status}`);
    ws.accept();
    const mensajes: Record<string, unknown>[] = [];
    ws.addEventListener("message", (e) => {
      mensajes.push(JSON.parse(String(e.data)) as Record<string, unknown>);
    });
    return { ws, señales: () => mensajes.filter((m) => m.type === "signal") };
  }
  const hasta = (assertion: () => void) => vi.waitFor(assertion, { timeout: 5_000, interval: 20 });

  it("llega sin la nota y solo a grupos cuya lista contiene el item", async () => {
    const ana: Usuario = await usuario("ana");
    const conItem = await crearGrupo(ana.actor);
    const sinItem = await crearGrupo(ana.actor);
    const item = await itemManual(ana.cookie);
    await agregar(conItem, item, ana.cookie);
    const a = escuchar(await abrir(conItem, ana.cookie));
    const b = escuchar(await abrir(sinItem, ana.cookie));

    await evaluar(item, 4.5, ana.cookie);
    await hasta(() => expect(a.señales()).toEqual([{ type: "signal", kind: "rating_changed", catalogItemId: item }]));
    await quitarNota(item, ana.cookie);
    await hasta(() => expect(a.señales()).toHaveLength(2));
    // El otro grupo no recibe nada (se espera a que el primero ya tenga las dos)
    expect(b.señales()).toEqual([]);
    a.ws.close(1000);
    b.ws.close(1000);
  });
});

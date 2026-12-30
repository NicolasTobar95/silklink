// Perfil y avatar (spec 01 R-CG-07, R-CG-08; spec 05 R-PL-13..15).
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { GroupDetail, MeResponse } from "@shared/api";
import { agregarIntegrante, call, crearGrupo, crearUsuario } from "../helpers";

const me = async (cookie: string) => (await call("/api/me", { cookie })).json<MeResponse>();
const patch = (cookie: string, body: unknown) => call("/api/perfil", { method: "PATCH", body, cookie });

/** Pide la URL firmada y sube los bytes como lo haría el navegador */
async function subirAvatar(cookie: string, bytes = 1200, contentType = "image/webp") {
  const res = await call("/api/subidas/avatar", { body: { contentType, bytes }, cookie });
  expect(res.status).toBe(200);
  const { uploadUrl, key } = await res.json<{ uploadUrl: string; key: string }>();
  const put = await call(uploadUrl, { method: "PUT", raw: new Uint8Array(bytes), contentType });
  return { key, uploadUrl, put };
}

describe("PATCH /api/perfil", () => {
  it("guarda nombre, zona horaria y avisos", async () => {
    const ana = await crearUsuario("ana.pf@silklink.test", "Ana");
    const res = await patch(ana.cookie, {
      displayName: "  Ana María ",
      timezone: "Europe/Madrid",
      notifyPlanCreated: false,
      notifyMemoryActivity: true,
    });
    expect(res.status).toBe(204);
    expect((await me(ana.cookie)).profile).toMatchObject({
      displayName: "Ana María",
      timezone: "Europe/Madrid",
      notifyPlanReminders: true,
      notifyPlanCreated: false,
      notifyMemoryActivity: true,
    });
  });

  it("rechaza zonas que no existen, nombres vacíos o largos y campos desconocidos", async () => {
    const ana = await crearUsuario("ana.pf2@silklink.test");
    for (const body of [{ timezone: "Marte/Olympus" }, { displayName: "   " }, { displayName: "x".repeat(41) }, { email: "otra@silklink.test" }, {}]) {
      const res = await patch(ana.cookie, body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_input" });
    }
  });

  it("sin sesión 401; con la cuenta desactivada 403", async () => {
    expect((await patch("", { displayName: "X" })).status).toBe(401);
    const beto = await crearUsuario("beto.pf@silklink.test");
    await env.DB.prepare("UPDATE profiles SET deactivated_at = 1 WHERE id = ?1").bind(beto.actor.userId).run();
    expect((await patch(beto.cookie, { displayName: "X" })).status).toBe(403);
  });
});

describe("avatar (R-PL-13..15)", () => {
  it("sube a avatars/{userId}/…, lo guarda y GET /api/me lo devuelve firmado", async () => {
    const ana = await crearUsuario("ana.av@silklink.test");
    const { key, put } = await subirAvatar(ana.cookie);
    expect(key).toMatch(new RegExp(`^avatars/${ana.actor.userId}/[0-9a-f-]{36}\\.webp$`));
    expect(put.status).toBe(204);
    expect((await patch(ana.cookie, { avatarKey: key })).status).toBe(204);

    const { profile } = await me(ana.cookie);
    expect(profile.avatarUrl).toBeTruthy();
    const img = await call(profile.avatarUrl ?? "");
    expect(img.status).toBe(200);
    expect(img.headers.get("content-type")).toBe("image/webp");
    expect((await img.arrayBuffer()).byteLength).toBe(1200);
  });

  it("acepta JPEG cuando el navegador no sabe codificar WebP", async () => {
    const ana = await crearUsuario("ana.av2@silklink.test");
    const { key, put } = await subirAvatar(ana.cookie, 800, "image/jpeg");
    expect(key).toMatch(/\.jpg$/);
    expect(put.status).toBe(204);
    expect((await patch(ana.cookie, { avatarKey: key })).status).toBe(204);
  });

  it("rechaza tipos y tamaños fuera de rango", async () => {
    const ana = await crearUsuario("ana.av3@silklink.test");
    for (const body of [{ contentType: "image/png", bytes: 100 }, { contentType: "image/webp", bytes: 0 }, { contentType: "image/webp", bytes: 600_000 }]) {
      expect((await call("/api/subidas/avatar", { body, cookie: ana.cookie })).status, JSON.stringify(body)).toBe(400);
    }
  });

  it("la subida firmada no acepta otro tamaño, otro tipo ni una firma alterada", async () => {
    const ana = await crearUsuario("ana.av4@silklink.test");
    const res = await call("/api/subidas/avatar", { body: { contentType: "image/webp", bytes: 500 }, cookie: ana.cookie });
    const { uploadUrl } = await res.json<{ uploadUrl: string }>();
    expect((await call(uploadUrl, { method: "PUT", raw: new Uint8Array(501), contentType: "image/webp" })).status).toBe(403);
    expect((await call(uploadUrl, { method: "PUT", raw: new Uint8Array(500), contentType: "image/jpeg" })).status).toBe(403);
    const alterada = uploadUrl.replace(/sig=[0-9a-f]{4}/, "sig=0000");
    expect((await call(alterada, { method: "PUT", raw: new Uint8Array(500), contentType: "image/webp" })).status).toBe(403);
  });

  it("no acepta claves de otra persona ni claves que no se subieron (upload_missing)", async () => {
    const ana = await crearUsuario("ana.av5@silklink.test");
    const beto = await crearUsuario("beto.av5@silklink.test");
    const { key } = await subirAvatar(ana.cookie);
    const ajena = await patch(beto.cookie, { avatarKey: key });
    expect(ajena.status).toBe(400);
    expect(await ajena.json()).toEqual({ error: "invalid_input" });

    const falta = await patch(ana.cookie, { avatarKey: `avatars/${ana.actor.userId}/${crypto.randomUUID()}.webp` });
    expect(falta.status).toBe(400);
    expect(await falta.json()).toEqual({ error: "upload_missing" });
  });

  it("GET /api/g/:groupId firma los avatares de los integrantes (R-CG-08)", async () => {
    const ana = await crearUsuario("ana.av6@silklink.test");
    const beto = await crearUsuario("beto.av6@silklink.test");
    const g = await crearGrupo(ana.actor);
    await agregarIntegrante(g, beto.actor);
    const { key } = await subirAvatar(ana.cookie);
    await patch(ana.cookie, { avatarKey: key });

    const detail = await (await call(`/api/g/${g}`, { cookie: beto.cookie })).json<GroupDetail>();
    const deAna = detail.members.find((m) => m.userId === ana.actor.userId);
    const deBeto = detail.members.find((m) => m.userId === beto.actor.userId);
    expect(deAna?.avatarUrl).toBeTruthy();
    expect(deBeto?.avatarUrl).toBeNull();
    // La clave interna no sale en la respuesta
    expect(JSON.stringify(detail)).not.toContain("avatarKey");
  });
});

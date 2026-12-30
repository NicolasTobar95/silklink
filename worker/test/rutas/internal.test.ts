// Tick y rutas internas (spec 05 §5): AC-PL-02 y registro en cron_runs.
import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import worker from "../../src/index";
import { lastCronRuns } from "../../src/data/cron";
import { call } from "../helpers";

const cuentaRuns = async () => (await env.DB.prepare("SELECT count(*) AS n FROM cron_runs").first<{ n: number }>())?.n ?? 0;

async function internal(authorization?: string) {
  return worker.fetch(
    new Request("http://localhost:5173/internal/ping", { method: "POST", headers: authorization ? { authorization } : {} }),
    env,
    createExecutionContext(),
  );
}

describe("AC-PL-02: /internal/* sin el secreto correcto", () => {
  it.each([
    ["sin cabecera", undefined],
    ["secreto equivocado", "Bearer otro-secreto"],
    ["secreto sin 'Bearer'", env.TICK_SECRET],
    ["Bearer vacío", "Bearer "],
  ])("%s → 401 y no cambia ninguna fila", async (_caso, auth) => {
    const antes = await cuentaRuns();
    const res = await internal(auth);
    expect(res.status).toBe(401);
    expect(await cuentaRuns()).toBe(antes);
  });

  it("con el secreto correcto → 204", async () => {
    expect((await internal(`Bearer ${env.TICK_SECRET}`)).status).toBe(204);
  });

  it("una sesión de usuario no sirve en /internal (no pasa por la sesión)", async () => {
    expect((await call("/internal/ping", { method: "POST" })).status).toBe(401);
  });
});

describe("tick programado", () => {
  it("cada ejecución deja una fila completa en cron_runs", async () => {
    const antes = await cuentaRuns();
    const ctx = createExecutionContext();
    await worker.scheduled(createScheduledController({ cron: "*/5 * * * *", scheduledTime: Date.now() }), env, ctx);
    await waitOnExecutionContext(ctx);

    expect(await cuentaRuns()).toBe(antes + 1);
    const [run] = await lastCronRuns(env, 1);
    expect(run?.ok).toBe(1);
    expect(run?.finished_at).toBeGreaterThanOrEqual(run?.started_at ?? Infinity);
    expect(JSON.parse(run?.stats ?? "{}")).toHaveProperty("ms");
  });
});

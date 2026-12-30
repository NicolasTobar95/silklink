// DB-T10 (spec 00 §9): ningún archivo fuera de worker/src/data/ (y auth.ts) usa env.DB.
// Se prueba que la regla de ESLint lo marca, para que no se pueda quitar sin que falle CI.
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint();
const CODIGO = 'export const a = (env: Env) => env.DB.prepare("select 1");\nexport const b = ({ DB }: Env) => DB;\n';
const MENSAJE = /Solo worker\/src\/data\//;

async function errores(filePath: string) {
  const [result] = await eslint.lintText(CODIGO, { filePath });
  return (result?.messages ?? []).filter((m) => m.ruleId === "no-restricted-syntax").map((m) => m.message);
}

// La primera llamada levanta ESLint con análisis de tipos en frío: junto con el resto de la suite pasa de los 5 s
// por defecto en una máquina ocupada, aunque la regla funcione.
describe("DB-T10: D1 solo se usa desde worker/src/data/", { timeout: 20_000 }, () => {
  it.each(["worker/src/routes/grupos.ts", "worker/src/services/grupos.ts", "worker/src/realtime/GroupRoom.ts", "worker/src/lib/r2.ts"])(
    "%s no puede tocar env.DB",
    async (file) => {
      const msgs = await errores(file);
      expect(msgs).toHaveLength(2);
      expect(msgs[0]).toMatch(MENSAJE);
    },
  );

  it.each(["worker/src/data/grupos.ts", "worker/src/auth.ts"])("%s sí puede", async (file) => {
    expect(await errores(file)).toEqual([]);
  });

  it("tampoco se puede crear un cliente de Drizzle para D1 fuera de data/", async () => {
    const [result] = await eslint.lintText('import { drizzle } from "drizzle-orm/d1";\nexport const x = drizzle;\n', { filePath: "worker/src/routes/x.ts" });
    expect(result?.messages.some((m) => m.ruleId === "no-restricted-imports")).toBe(true);
  });
});

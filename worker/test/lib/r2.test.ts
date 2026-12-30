// Firmador SigV4 propio (T-26). Se compara con el ejemplo de URL prefirmada de la documentación de AWS S3
// ("Authenticating Requests: Using Query Parameters"), que publica la firma esperada.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { AVATAR_TTL_S, PHOTO_TTL_S, presign, signGet } from "../../src/lib/r2";

const AWS_EXAMPLE = {
  accessKeyId: "AKIAIOSFODNN7EXAMPLE",
  secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
  region: "us-east-1",
};

describe("presign (SigV4 por query)", () => {
  it("coincide con el ejemplo de AWS", async () => {
    const url = await presign(AWS_EXAMPLE, {
      method: "GET",
      url: new URL("https://examplebucket.s3.amazonaws.com/test.txt"),
      signedAt: Date.UTC(2013, 4, 24),
      expiresIn: 86400,
    });
    expect(url.searchParams.get("X-Amz-Signature")).toBe("aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
    expect(url.searchParams.get("X-Amz-Credential")).toBe("AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request");
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("host");
  });

  it("un PUT firma tipo y tamaño", async () => {
    const url = await presign(AWS_EXAMPLE, {
      method: "PUT",
      url: new URL("https://examplebucket.s3.amazonaws.com/avatars/u/a.webp"),
      signedAt: Date.UTC(2013, 4, 24),
      expiresIn: 600,
      headers: { "content-type": "image/webp", "content-length": "1200" },
    });
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("signGet fuera de desarrollo (T-53)", () => {
  const prod = { ...env, ENVIRONMENT: "staging", R2_ACCOUNT_ID: "cuenta", R2_BUCKET: "fotos", R2_ACCESS_KEY_ID: "id", R2_SECRET_ACCESS_KEY: "secreto" } as Env;
  const HOUR = 60 * 60 * 1000;
  const t = Date.UTC(2026, 10, 2, 15);

  it("dentro de la hora devuelve la misma URL y la recuerda; en la hora siguiente firma otra", async () => {
    const a = await signGet(prod, "photos/g/m/t.webp", PHOTO_TTL_S, t + 1000);
    expect(await signGet(prod, "photos/g/m/t.webp", PHOTO_TTL_S, t + 50 * 60 * 1000)).toBe(a);
    // Igual a firmar desde cero con la hora redondeada
    const fresh = await presign(
      { accessKeyId: "id", secretAccessKey: "secreto", region: "auto" },
      { method: "GET", url: new URL("https://cuenta.r2.cloudflarestorage.com/fotos/photos/g/m/t.webp"), signedAt: t, expiresIn: PHOTO_TTL_S },
    );
    expect(a).toBe(fresh.toString());
    const next = await signGet(prod, "photos/g/m/t.webp", PHOTO_TTL_S, t + HOUR);
    expect(next).not.toBe(a);
    expect(new URL(next).searchParams.get("X-Amz-Date")).toBe("20261102T160000Z");
  });

  it("otra clave o vencimiento no reutiliza la URL", async () => {
    const a = await signGet(prod, "photos/g/m/t.webp", PHOTO_TTL_S, t);
    expect(await signGet(prod, "photos/g/m2/t.webp", PHOTO_TTL_S, t)).not.toBe(a);
    expect(await signGet(prod, "photos/g/m/t.webp", AVATAR_TTL_S, t)).not.toBe(a);
  });
});

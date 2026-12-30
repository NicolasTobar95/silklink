// URLs firmadas de R2 (spec 05 R-PL-13..15, patrones §10). Firmador SigV4 propio en vez de aws4fetch (T-26):
// la clave de firma se deriva una vez por día y se reutiliza, así cada URL cuesta 1 HMAC en vez de 5.
// En desarrollo (y en las pruebas) no hay R2 real: las URLs apuntan a /api/dev/r2/*, que guarda en el
// binding BUCKET local con una firma HMAC equivalente (T-39). Las imágenes nunca pasan por el Worker fuera de desarrollo.
import { constantTimeEqualText } from "./crypto";

const HOUR = 60 * 60 * 1000;
export const AVATAR_TTL_S = 24 * 60 * 60; // avatares y portadas (R-PL-15)
// Fotos del mapa (R-MR-17): la firma se redondea a la hora, así que 2 h dejan siempre al menos 1 h de vida (T-43)
export const PHOTO_TTL_S = 2 * 60 * 60;
const PUT_TTL_S = 10 * 60; // subidas (R-PL-14)

export type UploadType = "image/webp" | "image/jpeg";
export const EXTENSION: Record<UploadType, string> = { "image/webp": "webp", "image/jpeg": "jpg" };

const enc = new TextEncoder();
const HEX = Array.from({ length: 256 }, (_, b) => b.toString(16).padStart(2, "0"));
const hex = (buf: ArrayBuffer) => {
  let out = "";
  for (const b of new Uint8Array(buf)) out += HEX[b];
  return out;
};
const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));

const importHmac = (key: BufferSource) => crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

async function hmac(key: BufferSource, data: string): Promise<ArrayBuffer> {
  return crypto.subtle.sign("HMAC", await importHmac(key), enc.encode(data));
}

/** RFC 3986 como lo pide SigV4: encodeURIComponent también deja sin codificar !'()* */
const uriEncode = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

// Clave de firma por día (credencial + fecha + región), ya importada: vive lo que viva el isolate
const signingKeys = new Map<string, Promise<CryptoKey>>();

function signingKey(secret: string, date: string, region: string): Promise<CryptoKey> {
  const id = `${secret}|${date}|${region}`;
  let key = signingKeys.get(id);
  if (!key) {
    key = (async () => {
      const kDate = await hmac(enc.encode(`AWS4${secret}`), date);
      return importHmac(await hmac(await hmac(await hmac(kDate, region), "s3"), "aws4_request"));
    })();
    if (signingKeys.size > 8) signingKeys.clear();
    signingKeys.set(id, key);
  }
  return key;
}

export type Credentials = { accessKeyId: string; secretAccessKey: string; region: string };
type PresignInput = { method: "GET" | "PUT"; url: URL; signedAt: number; expiresIn: number; headers?: Record<string, string> };

/** URL prefirmada SigV4 (firma por query, cuerpo sin firmar). Exportada para probarla con el ejemplo de AWS. */
export async function presign(creds: Credentials, { method, url, signedAt, expiresIn, headers = {} }: PresignInput): Promise<URL> {
  const amzDate = new Date(signedAt).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const date = amzDate.slice(0, 8);
  const scope = `${date}/${creds.region}/s3/aws4_request`;
  const all: Record<string, string> = { ...headers, host: url.host };
  const names = Object.keys(all).map((n) => n.toLowerCase()).sort();
  const signedHeaders = names.join(";");

  const out = new URL(url);
  out.search = "";
  const query: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${creds.accessKeyId}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expiresIn),
    "X-Amz-SignedHeaders": signedHeaders,
  };
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((k) => `${uriEncode(k)}=${uriEncode(query[k] ?? "")}`)
    .join("&");
  const canonicalPath = url.pathname.split("/").map((seg) => uriEncode(decodeURIComponent(seg))).join("/");
  const lower = Object.fromEntries(Object.entries(all).map(([k, v]) => [k.toLowerCase(), v.trim()]));
  const canonicalHeaders = names.map((n) => `${n}:${lower[n] ?? ""}\n`).join("");
  const canonicalRequest = [method, canonicalPath, canonicalQuery, canonicalHeaders, signedHeaders, "UNSIGNED-PAYLOAD"].join("\n");

  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256(canonicalRequest)].join("\n");
  const key = await signingKey(creds.secretAccessKey, date, creds.region);
  const signature = hex(await crypto.subtle.sign("HMAC", key, enc.encode(stringToSign)));
  out.search = `${canonicalQuery}&X-Amz-Signature=${signature}`;
  return out;
}

const dev = (env: Env) => env.ENVIRONMENT === "development";
const credentials = (env: Env): Credentials => ({ accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, region: "auto" });
const objectUrl = (env: Env, key: string) => new URL(`https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET}/${key}`);

// --- Desarrollo: firma propia para /api/dev/r2/* ---

/** Lo que firma una URL de desarrollo: método, clave, vencimiento y, en subidas, tipo y tamaño */
const devPayload = (method: string, key: string, exp: number, type = "", len = "") => [method, key, exp, type, len].join("\n");
const devSign = async (env: Env, payload: string) => hex(await hmac(enc.encode(env.BETTER_AUTH_SECRET), `r2-dev\n${payload}`));

async function devUrl(env: Env, method: "GET" | "PUT", key: string, exp: number, type?: string, len?: string): Promise<string> {
  const params = new URLSearchParams({ exp: String(exp) });
  if (type) params.set("type", type);
  if (len) params.set("len", len);
  params.set("sig", await devSign(env, devPayload(method, key, exp, type, len)));
  return `/api/dev/r2/${key}?${params}`;
}

/** Comprueba una URL de /api/dev/r2/* (la usa routes/dev.ts) */
export async function verifyDevUrl(env: Env, method: "GET" | "PUT", key: string, query: URLSearchParams, now = Date.now()): Promise<boolean> {
  const exp = Number(query.get("exp"));
  const sig = query.get("sig") ?? "";
  if (!Number.isFinite(exp) || exp < now) return false;
  const want = await devSign(env, devPayload(method, key, exp, query.get("type") ?? undefined, query.get("len") ?? undefined));
  return constantTimeEqualText(sig, want);
}

// --- API para el resto del Worker ---

/** PUT firmado por 10 min con tipo y tamaño fijos (R-PL-14). El navegador sube directo a R2. */
export async function signPut(env: Env, key: string, contentType: UploadType, bytes: number, now = Date.now()): Promise<string> {
  if (dev(env)) return devUrl(env, "PUT", key, now + PUT_TTL_S * 1000, contentType, String(bytes));
  const url = await presign(credentials(env), {
    method: "PUT",
    url: objectUrl(env, key),
    signedAt: now,
    expiresIn: PUT_TTL_S,
    headers: { "content-type": contentType, "content-length": String(bytes) },
  });
  return url.toString();
}

/**
 * GET firmado (R-PL-15). La hora de firma se redondea a la hora: la URL no cambia en esa hora, así el
 * navegador reutiliza la imagen de su caché, y le quedan al menos 23 h de vida.
 */
export async function signGet(env: Env, key: string, expiresIn = AVATAR_TTL_S, now = Date.now()): Promise<string> {
  const signedAt = Math.floor(now / HOUR) * HOUR;
  if (dev(env)) return devUrl(env, "GET", key, signedAt + expiresIn * 1000);
  // Dentro de la hora la URL es la misma: se recuerda mientras viva el isolate (T-53)
  if (signedGetsHour !== signedAt) {
    signedGets.clear();
    signedGetsHour = signedAt;
  }
  const id = `${env.R2_ACCESS_KEY_ID}|${env.R2_BUCKET}|${key}|${expiresIn}`;
  let url = signedGets.get(id);
  if (!url) {
    url = (await presign(credentials(env), { method: "GET", url: objectUrl(env, key), signedAt, expiresIn })).toString();
    if (signedGets.size >= MAX_SIGNED_GETS) signedGets.clear();
    signedGets.set(id, url);
  }
  return url;
}

// URLs GET firmadas en la hora en curso (T-53). 5.000 URLs son unos 2 MB, lejos de los 128 MB del isolate.
const MAX_SIGNED_GETS = 5000;
const signedGets = new Map<string, string>();
let signedGetsHour = 0;

// --- Imágenes del catálogo (T-08) ---

// El id de usuario lo genera Better Auth (no es un UUID); el nombre del archivo sí
const COVER_FILE = /^[0-9a-f-]{36}\.(webp|jpg)$/;
const EXTERNAL_IMAGE = /^https:\/\/(image\.tmdb\.org|images\.igdb\.com)\//;

/** Portada subida por esta persona (POST /api/subidas/portada): covers/{userId}/{uuid}.webp */
export function isOwnCoverKey(value: string, userId: string): boolean {
  const prefix = `covers/${userId}/`;
  return value.startsWith(prefix) && COVER_FILE.test(value.slice(prefix.length));
}

/** Imagen propia de un item del grupo: una portada propia o una de las opciones de TMDB/IGDB */
export const isAllowedItemImage = (value: string, userId: string) => isOwnCoverKey(value, userId) || EXTERNAL_IMAGE.test(value);

/** En la base se guarda la clave covers/…; al responder se firma por 24 h. Las URLs externas van tal cual. */
export async function catalogImageUrl(env: Env, value: string | null, now = Date.now()): Promise<string | null> {
  if (!value) return null;
  return value.startsWith("covers/") ? signGet(env, value, AVATAR_TTL_S, now) : value;
}

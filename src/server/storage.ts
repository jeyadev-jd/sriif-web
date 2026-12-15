import "server-only";
// File storage: local disk (dev, Docker volume) or Zoho Catalyst Stratus (production on Cloudflare).
// Stratus is reached over its REST API with a Zoho OAuth refresh token (Self Client), so it works from any host.
// Env: STORAGE=stratus, STRATUS_BUCKET_URL (e.g. https://sriif-portal-files-development.zohostratus.in),
//      ZOHO_ACCOUNTS_URL (default https://accounts.zoho.in), ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN.
// Token scopes: Stratus.fileop.CREATE,Stratus.fileop.READ
import path from "node:path";
import { UPLOAD_DIR } from "./uploads";

const env = (k: string) => process.env[k] ?? "";
const onStratus = () => env("STORAGE") === "stratus" && !!env("STRATUS_BUCKET_URL");

let token: { value: string; exp: number } | null = null;
async function accessToken(): Promise<string> {
  if (token && token.exp > Date.now() + 60_000) return token.value;
  const body = new URLSearchParams({
    refresh_token: env("ZOHO_REFRESH_TOKEN"), client_id: env("ZOHO_CLIENT_ID"),
    client_secret: env("ZOHO_CLIENT_SECRET"), grant_type: "refresh_token",
  });
  const r = await fetch(`${env("ZOHO_ACCOUNTS_URL") || "https://accounts.zoho.in"}/oauth/v2/token`, { method: "POST", body });
  const j = (await r.json()) as { access_token?: string; expires_in?: number; error?: string };
  if (!r.ok || !j.access_token) throw new Error(`zoho token: ${j.error ?? r.status}`);
  token = { value: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return token.value;
}

const objectUrl = (key: string) => `${env("STRATUS_BUCKET_URL").replace(/\/$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}`;
const auth = async () => ({ Authorization: `Zoho-oauthtoken ${await accessToken()}` });

/** key: "files/<uuid>" or "<uuid>.mp4"; callers validate it first. */
export async function putFile(_req: Request, key: string, body: Buffer) {
  if (onStratus()) {
    const r = await fetch(objectUrl(key), { method: "PUT", headers: { ...(await auth()), overwrite: "true", "content-length": String(body.length) }, body: new Uint8Array(body) });
    if (!r.ok) throw new Error(`stratus put ${r.status}`);
    return;
  }
  const { mkdir, writeFile } = await import("node:fs/promises");
  const p = path.join(UPLOAD_DIR, key);
  await mkdir(path.dirname(p), { recursive: true });
  await writeFile(p, body);
}

/** Stream of a stored file (optionally a byte range), or null if missing. */
export async function getFile(_req: Request, key: string, range?: { start: number; end: number }): Promise<ReadableStream | null> {
  try {
    if (onStratus()) {
      const r = await fetch(objectUrl(key), { headers: { ...(await auth()), ...(range ? { Range: `bytes=${range.start}-${range.end}` } : {}) } });
      return r.ok && r.body ? r.body : null;
    }
    const { createReadStream } = await import("node:fs");
    const { stat } = await import("node:fs/promises");
    const { Readable } = await import("node:stream");
    const p = path.join(UPLOAD_DIR, key);
    await stat(p);
    return Readable.toWeb(createReadStream(p, range)) as ReadableStream;
  } catch { return null; }
}

/** Size in bytes, or null if missing. */
export async function fileSize(key: string): Promise<number | null> {
  try {
    if (onStratus()) {
      const r = await fetch(objectUrl(key), { method: "HEAD", headers: await auth() });
      const n = Number(r.headers.get("content-length"));
      return r.ok && n > 0 ? n : null;
    }
    const { stat } = await import("node:fs/promises");
    return (await stat(path.join(UPLOAD_DIR, key))).size;
  } catch { return null; }
}

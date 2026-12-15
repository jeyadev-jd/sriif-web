import { fileSize, getFile } from "@/server/storage";
import { safeName } from "@/server/uploads";

/** Serves uploaded videos, with Range support (local disk) so browsers can seek and stream. */
export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!safeName(name)) return new Response("Not found", { status: 404 });
  const type = name.endsWith(".webm") ? "video/webm" : "video/mp4";
  const base = { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable" };
  const size = await fileSize(name);
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") ?? "");
  if (size !== null && m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const body = await getFile(req, name, { start, end });
    if (!body) return new Response("Not found", { status: 404 });
    return new Response(body, { status: 206, headers: { ...base, "Accept-Ranges": "bytes", "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  const body = await getFile(req, name);
  if (!body) return new Response("Not found", { status: 404 });
  return new Response(body, { headers: { ...base, ...(size !== null ? { "Accept-Ranges": "bytes", "Content-Length": String(size) } : {}) } });
}

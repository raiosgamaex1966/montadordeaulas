import { readFile, stat } from "node:fs/promises";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { videoRenders, videos } from "@/db/schema";
import { resolveStorage } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return new Response("ID inválido", { status: 400 });

  const [render] = await db.select().from(videoRenders).where(eq(videoRenders.id, id));
  if (!render?.file) return new Response("Vídeo não encontrado", { status: 404 });
  const full = resolveStorage(render.file);
  if (!full) return new Response("Arquivo não encontrado", { status: 404 });

  try {
    const size = (await stat(full)).size;
    const [video] = render.videoId ? await db.select().from(videos).where(eq(videos.id, render.videoId)) : [];
    const download = new URL(req.url).searchParams.get("download") === "1";
    const base = (video?.name ?? "video").replace(/[\\/:*?"<>|]+/g, "").trim() || "video";
    const suffix = render.kind === "subtitles" ? "legendado" : render.kind === "trim" ? "cortado" : "novo";
    const name = `${base}-${suffix}.mp4`;
    const commonHeaders: Record<string, string> = {
      "Content-Type": "video/mp4",
      "Accept-Ranges": "bytes",
      ...(download ? { "Content-Disposition": `attachment; filename="${encodeURIComponent(name)}"` } : {}),
      "Cache-Control": "no-store",
    };

    const range = req.headers.get("range");
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
        if (start > end || start >= size) return new Response(null, { status: 416 });
        const buf = await readFile(full);
        const slice = buf.subarray(start, end + 1);
        return new Response(new Uint8Array(slice), {
          status: 206,
          headers: {
            ...commonHeaders,
            "Content-Range": `bytes ${start}-${end}/${size}`,
            "Content-Length": String(slice.length),
          },
        });
      }
    }

    const buf = await readFile(full);
    return new Response(new Uint8Array(buf), {
      headers: {
        ...commonHeaders,
        "Content-Length": String(size),
      },
    });
  } catch {
    return new Response("Arquivo não encontrado", { status: 404 });
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "ID inválido" }, { status: 400 });
  await db.delete(videoRenders).where(eq(videoRenders.id, id));
  return Response.json({ ok: true });
}

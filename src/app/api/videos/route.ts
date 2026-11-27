import { writeFile } from "node:fs/promises";
import path from "node:path";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { videos } from "@/db/schema";
import { STORAGE_DIR, resolveStorage } from "@/lib/storage";
import { ensureDir, makeThumb, probe, VIDEO_DIR } from "@/lib/video";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_BYTES = 400 * 1024 * 1024;
const ALLOWED = /\.(mp4|webm|mov|m4v|ogv|mkv|avi)$/i;

export async function GET() {
  const rows = await db.select().from(videos).orderBy(desc(videos.id));
  return Response.json({ videos: rows });
}

export async function POST(req: Request) {
  try {
    const ct = req.headers.get("content-type") ?? "";
    let buf: Buffer;
    let name = "";
    let ext = ".mp4";
    let origin: string | null = null;

    if (ct.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return Response.json({ error: "Envie um arquivo de vídeo." }, { status: 400 });
      if (file.size > MAX_BYTES) return Response.json({ error: "Arquivo maior que 400 MB. Use um vídeo mais curto." }, { status: 400 });
      if (!ALLOWED.test(file.name)) {
        return Response.json({ error: "Formato não suportado. Use .mp4, .webm, .mov, .m4v ou .mkv." }, { status: 400 });
      }
      buf = Buffer.from(await file.arrayBuffer());
      ext = path.extname(file.name).toLowerCase();
      name = file.name.replace(/\.[^.]+$/, "");
    } else {
      const body = (await req.json().catch(() => null)) as { url?: string; name?: string } | null;
      const url = (body?.url ?? "").trim();
      if (!url) return Response.json({ error: "Envie o arquivo ou informe uma URL de vídeo direta." }, { status: 400 });
      const res = await fetch(url, { redirect: "follow" });
      if (!res.ok) throw new Error(`Não foi possível baixar o vídeo (${res.status}).`);
      buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > MAX_BYTES) return Response.json({ error: "O vídeo é maior que 400 MB." }, { status: 400 });
      const fromPath = path.extname(new URL(url).pathname).toLowerCase();
      ext = ALLOWED.test(fromPath) ? fromPath : ".mp4";
      origin = url;
      name = (body?.name ?? "").trim() || decodeURIComponent(new URL(url).pathname.split("/").pop() || "Vídeo").replace(/\.[^.]+$/, "");
    }

    const [row] = await db
      .insert(videos)
      .values({ name: name || "Vídeo", origin, file: "pending", mime: "video/mp4", sizeBytes: buf.length })
      .returning();

    const dir = VIDEO_DIR(row.id);
    await ensureDir(dir);
    const fileRel = path.posix.join("videos", String(row.id), `source${ext}`);
    const fileAbs = path.join(STORAGE_DIR, fileRel);
    await writeFile(fileAbs, buf);

    const info = await probe(fileAbs);
    const thumbRel = path.posix.join("videos", String(row.id), "thumb.jpg");
    try {
      await makeThumb(fileAbs, path.join(STORAGE_DIR, thumbRel), Math.min(1, Math.max(0, info.duration / 3)));
    } catch {
      // vídeo sem frame legível
    }

    const [updated] = await db
      .update(videos)
      .set({
        file: fileRel,
        durationSec: Math.round(info.duration),
        width: info.width,
        height: info.height,
        hasAudio: info.hasAudio ? 1 : 0,
        thumb: thumbRel,
      })
      .where(eq(videos.id, row.id))
      .returning();

    return Response.json({ id: updated.id, name: updated.name, durationSec: updated.durationSec });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha ao enviar o vídeo.";
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id)) return Response.json({ error: "ID inválido" }, { status: 400 });
  await db.delete(videos).where(eq(videos.id, id));
  return Response.json({ ok: true });
}

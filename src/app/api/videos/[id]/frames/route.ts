import { rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { importFramesAsSource } from "@/lib/importFrames";
import { resolveStorage } from "@/lib/storage";
import { extractFrames } from "@/lib/video";
import { videos } from "@/db/schema";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "ID inválido" }, { status: 400 });

  const [video] = await db.select().from(videos).where(eq(videos.id, id));
  if (!video) return Response.json({ error: "Vídeo não encontrado." }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as { count?: number; addToLibrary?: boolean };
  const count = Math.max(2, Math.min(30, Number(body.count) || 8));
  const addToLibrary = body.addToLibrary !== false;

  const full = resolveStorage(video.file);
  if (!full) return Response.json({ error: "Arquivo do vídeo não encontrado." }, { status: 404 });

  const tmpDir = path.join(os.tmpdir(), `frames_${id}_${Date.now()}`);
  try {
    const frames = await extractFrames(full, tmpDir, count, 1600);
    if (frames.length === 0) throw new Error("Não foi possível extrair imagens deste vídeo.");

    if (!addToLibrary) return Response.json({ count: frames.length, sourceId: null });

    const name = `Frames do vídeo: ${video.name}`;
    const sourceId = await importFramesAsSource(frames, name, video.origin ?? video.name);
    return Response.json({ count: frames.length, sourceId });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Falha ao extrair frames." }, { status: 500 });
  } finally {
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

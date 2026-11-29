import { readFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { videoCaptions, videos } from "@/db/schema";
import { transcribeAudio, transcribeConfig, type TranscriptSegment } from "@/lib/speech";
import { resolveStorage } from "@/lib/storage";
import { extractSpeechAudio, VIDEO_DIR } from "@/lib/video";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "ID inválido" }, { status: 400 });

  const [video] = await db.select().from(videos).where(eq(videos.id, id));
  if (!video) return Response.json({ error: "Vídeo não encontrado." }, { status: 404 });

  const cfg = transcribeConfig();
  if (!cfg) {
    return Response.json(
      {
        error:
          "Transcrição automática precisa de uma chave de IA. Adicione OPENAI_API_KEY (Whisper, recomendado) ou GEMINI_API_KEY. Você também pode colar as legendas manualmente.",
      },
      { status: 503 },
    );
  }

  const full = resolveStorage(video.file);
  if (!full) return Response.json({ error: "Arquivo do vídeo não encontrado." }, { status: 404 });

  try {
    const dir = VIDEO_DIR(id);
    const mp3Abs = path.join(dir, "speech.mp3");
    try {
      await extractSpeechAudio(full, mp3Abs);
    } catch {
      return Response.json({ error: "Este vídeo não tem faixa de áudio para transcrever." }, { status: 400 });
    }
    const mp3 = await readFile(mp3Abs);
    if (mp3.length < 1024) {
      return Response.json({ error: "Este vídeo não tem áudio audível." }, { status: 400 });
    }

    const result = await transcribeAudio(cfg, mp3, "pt", video.durationSec);
    await db.delete(videoCaptions).where(eq(videoCaptions.videoId, id));
    await db.insert(videoCaptions).values({
      videoId: id,
      language: "pt",
      provider: result.provider,
      text: result.text,
      segments: JSON.stringify(result.segments),
    });

    return Response.json({ text: result.text, segments: result.segments, provider: result.provider });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha na transcrição.";
    return Response.json({ error: message }, { status: 500 });
  }
}

/** Salva legendas informadas manualmente (texto simples). */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "ID inválido" }, { status: 400 });
  const [video] = await db.select().from(videos).where(eq(videos.id, id));
  if (!video) return Response.json({ error: "Vídeo não encontrado." }, { status: 404 });

  const body = (await req.json().catch(() => null)) as { text?: string; segments?: TranscriptSegment[] } | null;
  const text = String(body?.text ?? "").slice(0, 20000);
  if (!text.trim()) return Response.json({ error: "Informe o texto das legendas." }, { status: 400 });

  // distribui o texto em segmentos proporcionais à duração do vídeo
  const paras = text.split(/\n+|(?<=\.)\s+/).map((p) => p.trim()).filter(Boolean);
  const dur = Math.max(1, video.durationSec);
  const per = dur / Math.max(1, paras.length);
  const segments: TranscriptSegment[] = paras.map((p, i) => ({
    start: Number((i * per).toFixed(2)),
    end: Number(((i + 1) * per).toFixed(2)),
    text: p,
  }));

  await db.delete(videoCaptions).where(eq(videoCaptions.videoId, id));
  await db.insert(videoCaptions).values({
    videoId: id,
    language: "pt",
    provider: "manual",
    text,
    segments: JSON.stringify(segments),
  });
  return Response.json({ ok: true, segments });
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "ID inválido" }, { status: 400 });
  const [cap] = await db.select().from(videoCaptions).where(eq(videoCaptions.videoId, id));
  if (!cap) return Response.json({ text: "", segments: [], provider: null });
  return Response.json({ text: cap.text, segments: JSON.parse(cap.segments), provider: cap.provider });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "ID inválido" }, { status: 400 });
  await db.delete(videoCaptions).where(eq(videoCaptions.videoId, id));
  return Response.json({ ok: true });
}

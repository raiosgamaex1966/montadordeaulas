import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { db } from "@/db";
import { librarySlides, videoCaptions, videoRenders, videos } from "@/db/schema";
import { aiConfig, writeVideoScript } from "@/lib/ai";
import { audioDuration, pcmToMp3, synthesizeSpeech, ttsConfig } from "@/lib/speech";
import { STORAGE_DIR, resolveStorage } from "@/lib/storage";
import { buildSlideshow, burnSubtitles, cleanVideoAudio, extractAudio, run, trimVideo, VIDEO_DIR, writeSrt, type SceneInput } from "@/lib/video";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 600;

interface RenderBody {
  kind: "subtitles" | "slideshow" | "trim" | "clean_audio";
  mode?: "same" | "modified";
  length?: "short" | "full";
  removeSilences?: boolean;
  level?: string;
  tone?: string;
  instructions?: string;
  narration?: "ai" | "original" | "none";
  slideIds?: number[];
  start?: number;
  end?: number;
}

async function renderSceneImage(title: string, abs: string, idx: number, total: number) {
  const w = 1280;
  const h = 720;
  const wrap = (t: string, max: number) => {
    const words = t.split(/\s+/);
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      if ((line + " " + word).trim().length > max) {
        lines.push(line.trim());
        line = word;
      } else line += " " + word;
    }
    if (line.trim()) lines.push(line.trim());
    return lines.slice(0, 4);
  };
  const titleLines = wrap(title || `Cena ${idx}`, 34);
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const titleSvg = titleLines
    .map(
      (l, i) =>
        `<text x="${w / 2}" y="${h / 2 - 40 + i * 62}" font-family="DejaVu Sans, Arial, sans-serif" font-size="52" font-weight="700" fill="#FFFFFF" text-anchor="middle">${esc(l)}</text>`,
    )
    .join("");

  const svg = `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#0d2419"/><stop offset="100%" stop-color="#08110d"/>
  </linearGradient></defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/>
  <rect x="90" y="${h / 2 - 150}" width="80" height="6" fill="#5BEB5B"/>
  ${titleSvg}
  <text x="${w - 90}" y="${h - 60}" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" fill="#3F7A55" text-anchor="end">${idx} / ${total}</text>
</svg>`;
  await sharp(Buffer.from(svg)).jpeg({ quality: 92 }).toFile(abs);
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const videoId = Number((await params).id);
  if (!Number.isInteger(videoId)) return Response.json({ error: "ID inválido" }, { status: 400 });

  const body = (await req.json().catch(() => null)) as RenderBody | null;
  if (!body?.kind) return Response.json({ error: "Informe o tipo de renderização." }, { status: 400 });

  const [video] = await db.select().from(videos).where(eq(videos.id, videoId));
  if (!video) return Response.json({ error: "Vídeo não encontrado." }, { status: 404 });

  const srcAbs = resolveStorage(video.file);
  if (!srcAbs) return Response.json({ error: "Arquivo do vídeo não encontrado." }, { status: 404 });

  const [render] = await db
    .insert(videoRenders)
    .values({ videoId, kind: body.kind, status: "processing", params: JSON.stringify(body) })
    .returning();

  const outDir = VIDEO_DIR(videoId);
  const outRel = path.posix.join("videos", String(videoId), `render_${render.id}.mp4`);
  const outAbs = path.join(STORAGE_DIR, outRel);

  try {
    if (body.kind === "subtitles") {
      const [cap] = await db.select().from(videoCaptions).where(eq(videoCaptions.videoId, videoId));
      const segs = cap ? (JSON.parse(cap.segments) as { start: number; end: number; text: string }[]) : [];
      if (segs.length === 0) {
        throw new Error("Este vídeo ainda não tem legendas. Transcreva com IA ou cole o texto antes de gerar.");
      }
      const srtAbs = path.join(outDir, `subs_${render.id}.srt`);
      await writeSrt(segs, srtAbs);
      await burnSubtitles(srcAbs, srtAbs, outAbs);
    } else if (body.kind === "clean_audio") {
      await cleanVideoAudio(srcAbs, outAbs, !!body.removeSilences);
    } else if (body.kind === "trim") {
      const start = Math.max(0, Number(body.start) || 0);
      const end = Math.max(start + 1, Number(body.end) || video.durationSec);
      await trimVideo(srcAbs, outAbs, start, end);
    } else if (body.kind === "slideshow") {
      const mode = body.mode ?? "modified";
      const narration = body.narration ?? (mode === "same" ? "original" : "ai");
      const [cap] = await db.select().from(videoCaptions).where(eq(videoCaptions.videoId, videoId));

      // 1) define as cenas (títulos + narração)
      let scenes: { title: string; narration: string; imageSlideId: number | null }[];
      if (mode === "same") {
        const text = cap?.text?.trim();
        if (!text) throw new Error("Este vídeo ainda não tem transcrição. Faça a transcrição antes de gerar o vídeo.");
        const paras = text.split(/\n+|(?<=\.)\s+/).map((p) => p.trim()).filter(Boolean).slice(0, 10);
        scenes = paras.map((p) => ({ title: p.split(/(?<=\.)\s/)[0].slice(0, 60), narration: p, imageSlideId: null }));
      } else {
        const cfg = aiConfig();
        if (!cfg) {
          throw new Error(
            "Para a IA reescrever o roteiro é preciso uma chave (ANTHROPIC_API_KEY, OPENAI_API_KEY ou GEMINI_API_KEY).",
          );
        }
        if (!cap?.text?.trim()) {
          throw new Error("Este vídeo ainda não tem transcrição. Faça a transcrição antes de gerar o vídeo.");
        }
        scenes = await writeVideoScript(cfg, {
          transcript: cap.text,
          level: body.level ?? "Ensino Médio",
          tone: body.tone ?? "Didático e acolhedor",
          instructions: body.instructions ?? "",
          keepSame: false,
          slideIds: body.slideIds ?? [],
          length: body.length ?? "short",
        });
      }

      // 2) narração: IA (TTS), original ou sem áudio
      const workDir = path.join(outDir, `work_${render.id}`);
      const tts = narration === "ai" ? ttsConfig() : null;
      const sceneInputs: SceneInput[] = [];
      const slideIds = (body.slideIds ?? []).filter((n) => Number.isInteger(n));
      const slideRows = slideIds.length
        ? await db.select().from(librarySlides).where(eq(librarySlides.sourceId, slideIds[0]))
        : [];

      for (let i = 0; i < scenes.length; i++) {
        const s = scenes[i];
        const imgAbs = path.join(workDir, `scene_${i}.jpg`);
        await mkdir(workDir, { recursive: true });

        // imagem: slide da biblioteca (se indicado) ou cartão gerado
        const slide = s.imageSlideId
          ? slideRows.find((r) => r.id === s.imageSlideId)
          : slideRows[i] ?? null;
        if (slide?.image) {
          const p = resolveStorage(slide.image);
          if (p) await sharp(await readFile(p)).resize({ width: 1600 }).jpeg({ quality: 88 }).toFile(imgAbs);
          else await renderSceneImage(s.title, imgAbs, i + 1, scenes.length);
        } else {
          await renderSceneImage(s.title, imgAbs, i + 1, scenes.length);
        }

        if (tts) {
          try {
            const audio = await synthesizeSpeech(tts, s.narration);
            const mp3Abs = path.join(workDir, `nar_${i}.mp3`);
            if (tts.provider === "gemini") await pcmToMp3(audio, mp3Abs, 24000);
            else await writeFile(mp3Abs, audio);
            const dur = await audioDuration(mp3Abs);
            sceneInputs.push({ image: imgAbs, text: s.narration, audio: mp3Abs, durationSec: Math.max(2.5, dur + 0.6) });
          } catch (ttsErr) {
            console.error(`[TTS] Cena ${i} falhou:`, ttsErr);
            sceneInputs.push({ image: imgAbs, text: s.narration });
          }
        } else {
          sceneInputs.push({ image: imgAbs, text: s.narration });
        }
      }

      // 3) áudio de fundo: usa o do vídeo original quando não há narração IA
      if (!tts && narration === "original" && video.hasAudio) {
        // montagem muda, depois sobrepõe o áudio original encurtado
        const tmpAbs = path.join(workDir, "silent.mp4");
        await buildSlideshow(sceneInputs, tmpAbs, workDir);
        const dur = await audioDuration(tmpAbs);
        const origMp3 = path.join(workDir, "orig.mp3");
        await extractAudio(srcAbs, origMp3);
        try {
          await run([
            "-i", tmpAbs, "-i", origMp3, "-t", String(dur),
            "-map", "0:v", "-map", "1:a",
            "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", outAbs,
          ]);
        } catch {
          await copyFile(tmpAbs, outAbs);
        }
      } else {
        await buildSlideshow(sceneInputs, outAbs, workDir);
      }
    } else {
      throw new Error("Tipo de renderização desconhecido.");
    }

    const st = await stat(outAbs);
    const dur = await audioDuration(outAbs).catch(() => 0);
    await db
      .update(videoRenders)
      .set({ status: "done", file: outRel, sizeBytes: st.size, durationSec: Math.round(dur) })
      .where(eq(videoRenders.id, render.id));
    return Response.json({ id: render.id, file: outRel, sizeBytes: st.size, durationSec: Math.round(dur) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha ao gerar o vídeo.";
    await db.update(videoRenders).set({ status: "error", error: message.slice(0, 900) }).where(eq(videoRenders.id, render.id));
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const videoId = Number((await params).id);
  if (!Number.isInteger(videoId)) return Response.json({ error: "ID inválido" }, { status: 400 });
  const rows = await db.select().from(videoRenders).where(eq(videoRenders.videoId, videoId));
  return Response.json({ renders: rows });
}

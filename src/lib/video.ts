import { execFile } from "node:child_process";
import { mkdir, rm, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import ffmpegPath from "ffmpeg-static";
import { STORAGE_DIR } from "./storage";

export const FFMPEG: string = (ffmpegPath as unknown as string) || "ffmpeg";

export function run(args: string[], timeoutMs = 600_000): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...args], { timeout: timeoutMs, maxBuffer: 1 << 26 }, (err, stdout, stderr) => {
      if (err) reject(new Error(stderr?.toString().slice(-600) || err.message));
      else resolve(stdout?.toString() ?? "");
    });
  });
}

/** ffprobe via ffmpeg (o binário estático não traz ffprobe). */
export async function probe(file: string): Promise<{ duration: number; width: number; height: number; hasAudio: boolean }> {
  return new Promise((resolve, reject) => {
    execFile(FFMPEG, ["-hide_banner", "-i", file], { timeout: 60_000, maxBuffer: 1 << 22 }, (err, _out, stderr) => {
      const out = stderr?.toString() ?? "";
      const dur = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(out);
      const v = /Stream #\d+:\d+.*?: Video: .*?, (\d+)x(\d+)/.exec(out);
      const a = /Stream #\d+:\d+.*?: Audio:/.test(out);
      if (!dur) return reject(new Error("Não foi possível ler o vídeo. Formato não suportado ou arquivo corrompido."));
      const seconds = Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]);
      resolve({
        duration: Math.round(seconds),
        width: v ? Number(v[1]) : 0,
        height: v ? Number(v[2]) : 0,
        hasAudio: a,
      });
    });
    // ffmpeg sem -y retorna código 1 quando só informa dados: ignoramos o erro e lemos o stderr
  });
}

export const VIDEO_DIR = (id: number) => path.join(STORAGE_DIR, "videos", String(id));

export async function ensureDir(p: string) {
  await mkdir(p, { recursive: true });
}

/** Gera a miniatura do vídeo (frame de 1s, 640px). */
export async function makeThumb(videoFile: string, outAbs: string, atSec = 1) {
  await run(["-ss", String(atSec), "-i", videoFile, "-frames:v", "1", "-vf", "scale=640:-1", outAbs], 120_000);
}

/** Extrai N frames distribuídos no vídeo e devolve os caminhos absolutos. */
export async function extractFrames(videoFile: string, dirAbs: string, count: number, width = 1280) {
  const { duration } = await probe(videoFile);
  await ensureDir(dirAbs);
  const files: string[] = [];
  const n = Math.max(1, Math.min(count, 60));
  for (let i = 0; i < n; i++) {
    const t = Math.min(duration - 0.1, (duration / n) * (i + 0.5));
    if (t <= 0) continue;
    const out = path.join(dirAbs, `frame_${String(i + 1).padStart(2, "0")}.jpg`);
    try {
      await run(["-ss", t.toFixed(2), "-i", videoFile, "-frames:v", "1", "-vf", `scale=${width}:-1`, out], 120_000);
      files.push(out);
    } catch {
      // frame falho é ignorado
    }
  }
  return files;
}

/** Extrai o áudio do vídeo como MP3. */
export async function extractAudio(videoFile: string, outAbs: string) {
  await run(["-i", videoFile, "-vn", "-c:a", "libmp3lame", "-q:a", "4", outAbs], 600_000);
}

/** Extrai o áudio otimizado para transcrição (mono 16kHz 32kbps, bem menor e mais rápido). */
export async function extractSpeechAudio(videoFile: string, outAbs: string) {
  await run(["-i", videoFile, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "libmp3lame", "-b:a", "32k", outAbs], 600_000);
}

/** Queima legendas (SRT) no vídeo original. */
export async function burnSubtitles(videoFile: string, srtAbs: string, outAbs: string) {
  const esc = srtAbs.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
  await run(
    [
      "-i", videoFile,
      "-vf", `subtitles='${esc}':force_style='FontName=Arial,FontSize=22,PrimaryColour=&H00FFFFFF,OutlineColour=&HAA000000,BorderStyle=1,Outline=2,Shadow=1,MarginV=28'`,
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart",
      outAbs,
    ],
    900_000,
  );
}

/** Corta um trecho do vídeo (start/end em segundos). */
export async function trimVideo(videoFile: string, outAbs: string, start: number, end: number) {
  const dur = Math.max(0.1, end - start);
  await run(
    ["-ss", String(start), "-i", videoFile, "-t", String(dur), "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", outAbs],
    900_000,
  );
}

/** Detecta trechos de fala (removendo pausas > minSilenceSec) usando silencedetect do FFmpeg. */
async function detectSpeechSegments(videoFile: string, duration: number, minSilenceSec = 1.0): Promise<{ start: number; end: number }[]> {
  const stderr = await new Promise<string>((resolve) => {
    execFile(
      FFMPEG,
      ["-hide_banner", "-i", videoFile, "-af", `silencedetect=noise=-32dB:d=${minSilenceSec}`, "-f", "null", "-"],
      { timeout: 180_000, maxBuffer: 1 << 24 },
      (_err, _out, errStr) => resolve(errStr?.toString() ?? ""),
    );
  });

  const silences: { start: number; end: number }[] = [];
  let curStart: number | null = null;
  for (const line of stderr.split(/\r?\n/)) {
    const ms = /silence_start:\s*([\d.]+)/.exec(line);
    if (ms) curStart = Number(ms[1]);
    const me = /silence_end:\s*([\d.]+)/.exec(line);
    if (me && curStart !== null) {
      silences.push({ start: curStart, end: Number(me[1]) });
      curStart = null;
    }
  }
  if (curStart !== null) silences.push({ start: curStart, end: duration });
  if (silences.length === 0) return [];

  const pad = 0.15;
  const speech: { start: number; end: number }[] = [];
  let pos = 0;
  for (const s of silences) {
    const end = Math.min(duration, s.start + pad);
    if (end - pos >= 0.4) {
      const start = Math.max(0, pos - (speech.length > 0 ? pad : 0));
      if (speech.length > 0 && start - speech[speech.length - 1].end < 0.3) {
        speech[speech.length - 1].end = end;
      } else {
        speech.push({ start, end });
      }
    }
    pos = s.end;
  }
  if (duration - pos >= 0.4) {
    const start = Math.max(0, pos - pad);
    if (speech.length > 0 && start - speech[speech.length - 1].end < 0.3) {
      speech[speech.length - 1].end = duration;
    } else {
      speech.push({ start, end: duration });
    }
  }
  return speech;
}

/**
 * Limpa ruídos/chiados do áudio mantendo a imagem original do vídeo,
 * e opcionalmente corta pausas longas mantendo vídeo e áudio sincronizados.
 */
export async function cleanVideoAudio(videoFile: string, outAbs: string, removeSilences = false) {
  const { duration, hasAudio } = await probe(videoFile);
  if (!hasAudio) throw new Error("Este vídeo não possui faixa de áudio para limpar.");

  const cleanFilter = "highpass=f=80,lowpass=f=12000,afftdn=nf=-25,loudnorm=I=-16:TP=-1.5:LRA=11";
  const segments = removeSilences ? await detectSpeechSegments(videoFile, duration, 1.0) : [];

  if (segments.length > 0 && segments.length <= 45) {
    const filterParts: string[] = [];
    const concatInputs: string[] = [];
    segments.forEach((seg, i) => {
      filterParts.push(`[0:v]trim=start=${seg.start.toFixed(2)}:end=${seg.end.toFixed(2)},setpts=PTS-STARTPTS[v${i}]`);
      filterParts.push(`[0:a]atrim=start=${seg.start.toFixed(2)}:end=${seg.end.toFixed(2)},asetpts=PTS-STARTPTS,${cleanFilter}[a${i}]`);
      concatInputs.push(`[v${i}][a${i}]`);
    });
    filterParts.push(`${concatInputs.join("")}concat=n=${segments.length}:v=1:a=1[outv][outa]`);

    await run(
      [
        "-i", videoFile,
        "-filter_complex", filterParts.join(";"),
        "-map", "[outv]", "-map", "[outa]",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
        outAbs,
      ],
      900_000,
    );
    return;
  }

  // Sem corte de pausas: mantém o stream de vídeo original intacto (-c:v copy) e limpa só o áudio
  await run(
    [
      "-i", videoFile,
      "-c:v", "copy",
      "-af", cleanFilter,
      "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
      outAbs,
    ],
    900_000,
  );
}

export interface SceneInput {
  /** caminho absoluto da imagem do slide */
  image: string | null;
  /** texto narrado (usado só para estimar duração quando não há áudio) */
  text: string;
  /** caminho absoluto do áudio da cena (mp3), se houver */
  audio?: string | null;
  /** duração forçada em segundos */
  durationSec?: number;
}

/** Monta um vídeo novo a partir de cenas (imagem + narração opcional) e devolve o arquivo final. */
export async function buildSlideshow(scenes: SceneInput[], outAbs: string, workDir: string, size = "1280x720") {
  if (scenes.length === 0) throw new Error("Nenhuma cena para montar.");
  const [w, h] = size.split("x").map(Number);
  await ensureDir(workDir);

  const segFiles: string[] = [];
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    if (!s.image) continue;
    const seg = path.join(workDir, `seg_${String(i).padStart(3, "0")}.mp4`);
    const hasAudio = !!s.audio;
    const dur =
      s.durationSec ??
      (hasAudio ? undefined : Math.max(2.5, Math.min(15, (s.text.split(/\s+/).filter(Boolean).length || 10) / 2.6)));
    if (!dur) throw new Error("Duração da cena não pôde ser calculada.");

    const a = [
      "-loop", "1",
      "-i", s.image,
      ...(hasAudio ? ["-i", s.audio!] : []),
      "-t", String(dur),
      "-vf", `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=0x0B1511`,
      "-r", "25",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-pix_fmt", "yuv420p",
      ...(hasAudio
        ? ["-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2", "-shortest"]
        : ["-an"]),
      "-movflags", "+faststart",
      seg,
    ];
    await run(a, 600_000);
    segFiles.push(seg);
  }

  if (segFiles.length === 0) throw new Error("Nenhuma cena com imagem para montar.");

  const listFile = path.join(workDir, "list.txt");
  await writeFile(listFile, segFiles.map((f) => `file '${f.replace(/'/g, "")}'`).join("\n"), "utf8");
  await run(["-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", "-movflags", "+faststart", outAbs], 600_000);
}

/** Converte segmentos em arquivo SRT. */
export async function writeSrt(segments: { start: number; end: number; text: string }[], outAbs: string) {
  const fmt = (t: number) => {
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const s = Math.floor(t % 60);
    const ms = Math.round((t - Math.floor(t)) * 1000);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
  };
  const body = segments
    .filter((s) => s.text.trim())
    .map((s, i) => `${i + 1}\n${fmt(s.start)} --> ${fmt(Math.max(s.end, s.start + 0.6))}\n${s.text.trim()}\n`)
    .join("\n");
  await writeFile(outAbs, body || "1\n00:00:00,000 --> 00:00:02,000\n\n", "utf8");
}

export async function safeUnlink(p: string) {
  await rm(p, { force: true });
}

export async function readIfExists(p: string): Promise<Buffer | null> {
  try {
    return await readFile(p);
  } catch {
    return null;
  }
}

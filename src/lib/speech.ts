import { execFile } from "node:child_process";
import path from "node:path";
import { writeFile } from "node:fs/promises";
import { FFMPEG, run, safeUnlink } from "./video";

interface GeminiAudioPart {
  inlineData?: { data?: string; mimeType?: string };
}

interface GeminiAudioResponse {
  candidates?: { content?: { parts?: GeminiAudioPart[] } }[];
  error?: { message?: string };
}

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export type TranscribeProvider = "gemini" | "openai";

export function transcribeConfig(): { provider: TranscribeProvider; key: string; model: string } | null {
  const gemini = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const openai = process.env.OPENAI_API_KEY;
  const forced = process.env.TRANSCRIBE_PROVIDER;
  const envModel = process.env.TRANSCRIBE_MODEL;
  const openaiModel = envModel && !envModel.startsWith("gemini") ? envModel : "whisper-1";
  const geminiModel = envModel && envModel.startsWith("gemini") ? envModel : "gemini-3.8-flash";
  if (forced === "openai" && openai) return { provider: "openai", key: openai, model: openaiModel };
  if (forced === "gemini" && gemini) return { provider: "gemini", key: gemini, model: geminiModel };
  if (openai) return { provider: "openai", key: openai, model: openaiModel };
  if (gemini) return { provider: "gemini", key: gemini, model: geminiModel };
  return null;
}

/**
 * Transcreve o áudio do vídeo. Usa Whisper (OpenAI) quando disponível — devolve
 * segmentos com tempo — ou Gemini. O áudio chega como MP3 em base64.
 */
export async function transcribeAudio(
  cfg: { provider: TranscribeProvider; key: string; model: string },
  mp3: Buffer,
  language = "pt",
  durationSec = 0,
): Promise<{ text: string; segments: TranscriptSegment[]; provider: string }> {
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

  if (cfg.provider === "openai") {
    try {
      const form = new FormData();
      form.append("file", new Blob([new Uint8Array(mp3)], { type: "audio/mpeg" }), "audio.mp3");
      form.append("model", cfg.model);
      form.append("language", language);
      form.append("response_format", "verbose_json");
      const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.key}` },
        body: form,
        signal: AbortSignal.timeout(120_000),
      });
      const data = (await res.json()) as {
        text?: string;
        segments?: { start: number; end: number; text: string }[];
        error?: { message?: string };
      };
      if (!res.ok) throw new Error(data.error?.message ?? `Erro ${res.status} na transcrição.`);
      return {
        text: data.text ?? "",
        segments: (data.segments ?? []).map((s) => ({ start: s.start, end: s.end, text: s.text.trim() })),
        provider: "openai-whisper",
      };
    } catch (err) {
      if (!geminiKey) throw err;
      // Se OpenAI falhar (ex.: sem créditos/cota), faz fallback automático para Gemini
    }
  }

  // Gemini: pede transcrição segmentada em JSON com fallback automático entre modelos
  const effectiveKey = cfg.provider === "gemini" ? cfg.key : geminiKey!;
  const geminiModels = Array.from(
    new Set([
      ...(cfg.provider === "gemini" ? [cfg.model] : []),
      "gemini-3.8-flash",
      "gemini-3.5-transcribe",
      "gemini-flash-latest",
      "gemini-3-flash-preview",
    ]),
  );
  const prompt = `Transcreva este áudio em português. Responda SOMENTE com JSON válido, sem markdown:
{"text":"transcrição completa","segments":[{"start":0.0,"end":3.2,"text":"frase 1"}]}
Use start/end em segundos (números). Agrupe em frases naturais de até 12 segundos.`;

  let raw = "";
  let usedModel = geminiModels[0];
  let lastErr = "Erro na transcrição.";

  for (const model of geminiModels) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": effectiveKey, "content-type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ inline_data: { mime_type: "audio/mpeg", data: mp3.toString("base64") } }, { text: prompt }] }],
          generationConfig: { maxOutputTokens: 8000 },
        }),
        signal: AbortSignal.timeout(120_000),
      });
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
        error?: { message?: string };
      };
      if (res.ok) {
        raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
        usedModel = model;
        break;
      }
      lastErr = data.error?.message ?? `Erro ${res.status} na transcrição.`;
      const retryable = res.status === 503 || res.status === 429 || res.status === 404 || /high demand|unavailable|not found/i.test(lastErr);
      if (!retryable) throw new Error(lastErr);
    } catch (err) {
      lastErr = err instanceof Error ? err.message : "Falha na conexão com a IA.";
      const isNetworkOrAbort = /fetch failed|aborted|timeout|network/i.test(lastErr);
      if (!isNetworkOrAbort) throw err;
    }
  }

  if (!raw.trim()) throw new Error(lastErr);
  const m = /\{[\s\S]*\}/.exec(raw);
  if (m) {
    try {
      const j = JSON.parse(m[0]) as { text?: string; segments?: TranscriptSegment[] };
      if (j.text || (j.segments && j.segments.length > 0)) {
        return {
          text: String(j.text ?? ""),
          segments: (j.segments ?? []).map((s) => ({ start: Number(s.start) || 0, end: Number(s.end) || 0, text: String(s.text ?? "").trim() })),
          provider: `gemini (${usedModel})`,
        };
      }
    } catch {
      // cai para texto puro abaixo
    }
  }

  // Fallback caso o modelo (ex.: gemini-3.5-transcribe) retorne texto puro sem JSON
  const cleanText = raw.replace(/^```[\s\S]*?\n/, "").replace(/```$/, "").trim();
  if (!cleanText) throw new Error("A IA não retornou a transcrição. Tente novamente ou informe as legendas manualmente.");
  const parts = cleanText.split(/\n+|(?<=[.!?])\s+/).map((p) => p.trim()).filter(Boolean);
  const totalDur = Math.max(1, durationSec || parts.length * 4);
  const per = totalDur / Math.max(1, parts.length);
  return {
    text: cleanText,
    segments: parts.map((p, i) => ({
      start: Number((i * per).toFixed(2)),
      end: Number(((i + 1) * per).toFixed(2)),
      text: p,
    })),
    provider: `gemini (${usedModel})`,
  };
}

export type TtsProvider = "openai" | "gemini";

export function ttsConfig(): { provider: TtsProvider; key: string; model: string; voice: string } | null {
  const openai = process.env.OPENAI_API_KEY;
  const gemini = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const forced = process.env.TTS_PROVIDER;
  const envModel = process.env.TTS_MODEL;
  const openaiModel = envModel && !envModel.startsWith("gemini") ? envModel : "gpt-4o-mini-tts";
  const geminiModel = envModel && envModel.startsWith("gemini") ? envModel : "gemini-3.8-flash-tts";
  if (forced === "openai" && openai)
    return { provider: "openai", key: openai, model: openaiModel, voice: process.env.TTS_VOICE || "alloy" };
  if (forced === "gemini" && gemini)
    return { provider: "gemini", key: gemini, model: geminiModel, voice: process.env.TTS_VOICE || "Kore" };
  if (openai)
    return { provider: "openai", key: openai, model: openaiModel, voice: process.env.TTS_VOICE || "alloy" };
  if (gemini)
    return { provider: "gemini", key: gemini, model: geminiModel, voice: process.env.TTS_VOICE || "Kore" };
  return null;
}

/** Gera o áudio da narração (MP3) de um texto. */
export async function synthesizeSpeech(
  cfg: { provider: TtsProvider; key: string; model: string; voice: string },
  text: string,
): Promise<Buffer> {
  if (cfg.provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: cfg.model, voice: cfg.voice, input: text, response_format: "mp3" }),
    });
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      throw new Error(j.error?.message ?? `Erro ${res.status} na narração.`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  // Gemini TTS: devolve PCM 24kHz; convertida para MP3 pelo ffmpeg depois
  const ttsModels = Array.from(new Set([cfg.model, "gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"]));
  let lastErr = "Erro na narração.";
  for (const model of ttsModels) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": cfg.key, "content-type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text }] }],
        generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: cfg.voice } } } },
      }),
    });
    const data = (await res.json()) as GeminiAudioResponse;
    if (res.ok) {
      const allParts: GeminiAudioPart[] = data.candidates?.[0]?.content?.parts ?? [];
      const b64: string | undefined = allParts.find((p) => !!p?.inlineData?.data)?.inlineData?.data;
      if (!b64) throw new Error("A IA não retornou o áudio da narração.");
      return Buffer.from(b64, "base64");
    }
    lastErr = data.error?.message ?? `Erro ${res.status} na narração.`;
    const retryable = res.status === 503 || res.status === 429 || res.status === 404 || /high demand|unavailable|not found/i.test(lastErr);
    if (!retryable) throw new Error(lastErr);
  }
  throw new Error(lastErr);
}

/** Áudio cru do Gemini TTS é PCM; converte para MP3. */
export async function pcmToMp3(pcm: Buffer, outAbs: string, sampleRate = 24000) {
  const raw = path.join(path.dirname(outAbs), "raw.pcm");
  await writeFile(raw, pcm);
  await run(["-f", "s16le", "-ar", String(sampleRate), "-ac", "1", "-i", raw, "-c:a", "libmp3lame", "-q:a", "4", outAbs], 120_000);
  await safeUnlink(raw);
}

/** Duração real de um arquivo de áudio. */
export function audioDuration(file: string): Promise<number> {
  return new Promise((resolve, reject) => {
    execFile(FFMPEG, ["-hide_banner", "-i", file], { timeout: 60_000, maxBuffer: 1 << 20 }, (_err, _o, stderr) => {
      const out = stderr?.toString() ?? "";
      const m = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(out);
      if (!m) return reject(new Error("Não foi possível medir o áudio gerado."));
      resolve(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]));
    });
  });
}

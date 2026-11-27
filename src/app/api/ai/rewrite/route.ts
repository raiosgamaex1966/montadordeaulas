import { readFile } from "node:fs/promises";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { db } from "@/db";
import { librarySlides } from "@/db/schema";
import { aiConfig, rewriteSlide } from "@/lib/ai";
import { resolveStorage } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

// Limite simples por IP para proteger o custo da API (120 chamadas por hora).
const hits = new Map<string, number[]>();
function allowed(ip: string) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  if (list.length >= 120) return false;
  list.push(now);
  hits.set(ip, list);
  return true;
}

export async function POST(req: Request) {
  const cfg = aiConfig();
  if (!cfg) {
    return Response.json(
      { error: "A IA ainda não foi configurada. Adicione a variável ANTHROPIC_API_KEY (ou GEMINI_API_KEY)." },
      { status: 503 },
    );
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!allowed(ip)) return Response.json({ error: "Limite de uso por hora atingido. Tente mais tarde." }, { status: 429 });

  const body = (await req.json().catch(() => null)) as {
    libSlideId?: number | null;
    currentText?: string;
    level?: string;
    tone?: string;
    instructions?: string;
    slideNumber?: number;
    total?: number;
  } | null;
  if (!body) return Response.json({ error: "Dados inválidos" }, { status: 400 });

  try {
    let imageBase64: string | null = null;
    if (typeof body.libSlideId === "number") {
      const [row] = await db.select().from(librarySlides).where(eq(librarySlides.id, body.libSlideId));
      const full = row?.image ? resolveStorage(row.image) : null;
      if (full) {
        const buf = await sharp(await readFile(full)).resize({ width: 1400, withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
        imageBase64 = buf.toString("base64");
      }
    }
    const currentText = String(body.currentText ?? "").slice(0, 4000);
    if (!imageBase64 && !currentText.trim()) {
      return Response.json({ error: "Este slide não tem conteúdo para reescrever." }, { status: 400 });
    }

    const result = await rewriteSlide(cfg, {
      imageBase64,
      currentText,
      level: String(body.level ?? "Ensino Médio").slice(0, 100),
      tone: String(body.tone ?? "Didático e acolhedor").slice(0, 100),
      instructions: String(body.instructions ?? "").slice(0, 1000),
      slideNumber: Number(body.slideNumber) || 1,
      total: Number(body.total) || 1,
    });
    return Response.json(result);
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Falha ao usar a IA." }, { status: 500 });
  }
}

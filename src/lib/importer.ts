import { rm } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { librarySlides, sources } from "@/db/schema";
import { STORAGE_DIR } from "./storage";
import { storeSlides, type SlideInput } from "./storeSlides";

function decode(s: string) {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
}

function attr(tag: string, name: string) {
  const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag);
  return m ? m[1] : undefined;
}

function parseRels(xml: string) {
  const out = new Map<string, { target: string; type: string }>();
  for (const m of xml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(m[0], "Id");
    const target = attr(m[0], "Target");
    const type = attr(m[0], "Type") ?? "";
    if (id && target) out.set(id, { target, type });
  }
  return out;
}

function resolveTarget(baseDir: string, target: string) {
  return target.startsWith("/")
    ? target.slice(1)
    : path.posix.normalize(path.posix.join(baseDir, target));
}

function slideText(xml: string) {
  const paras: string[] = [];
  for (const p of xml.matchAll(/<a:p\b[\s\S]*?<\/a:p>/g)) {
    const t = [...p[0].matchAll(/<a:t[^>]*>([^<]*)<\/a:t>/g)]
      .map((m) => decode(m[1]))
      .join("")
      .trim();
    if (t) paras.push(t);
  }
  return paras.join("\n");
}

/**
 * Importa um arquivo .pptx: extrai a ordem dos slides, a imagem principal e o texto de
 * cada um. As imagens são otimizadas (JPEG 1920px + miniatura) e gravadas no storage.
 */
export async function importPptx(buf: Buffer, name: string, origin?: string | null) {
  const zip = await JSZip.loadAsync(buf);
  const presFile = zip.file("ppt/presentation.xml");
  const presRelsFile = zip.file("ppt/_rels/presentation.xml.rels");
  if (!presFile || !presRelsFile) throw new Error("Arquivo inválido: não é uma apresentação PowerPoint.");

  const presXml = await presFile.async("string");
  const presRels = parseRels(await presRelsFile.async("string"));
  const slidePaths = [...presXml.matchAll(/<p:sldId\b[^>]*>/g)]
    .map((m) => attr(m[0], "r:id"))
    .map((rid) => (rid ? presRels.get(rid) : undefined))
    .filter((r): r is { target: string; type: string } => !!r)
    .map((r) => resolveTarget("ppt", r.target));

  if (slidePaths.length === 0) throw new Error("A apresentação não tem slides.");

  const [src] = await db
    .insert(sources)
    .values({ name, origin: origin ?? null, slideCount: slidePaths.length })
    .returning();

  try {
    const inputs: SlideInput[] = [];
    for (let i = 0; i < slidePaths.length; i++) {
      const slidePath = slidePaths[i];
      const pos = i + 1;
      const xml = (await zip.file(slidePath)?.async("string")) ?? "";
      const relsFile = zip.file(
        path.posix.join(path.posix.dirname(slidePath), "_rels", path.posix.basename(slidePath) + ".rels"),
      );
      const rels = relsFile ? parseRels(await relsFile.async("string")) : new Map();

      // escolhe a maior imagem usada no slide
      let best: Buffer | null = null;
      for (const m of xml.matchAll(/r:embed="([^"]+)"/g)) {
        const rel = rels.get(m[1]);
        if (!rel || !rel.type.endsWith("/image")) continue;
        const file = zip.file(resolveTarget(path.posix.dirname(slidePath), rel.target));
        if (!file) continue;
        const data = await file.async("nodebuffer");
        if (!best || data.length > best.length) best = data;
      }

      if (best) {
        inputs.push({ position: pos, source: best, text: slideText(xml) });
      } else {
        inputs.push({ position: pos, source: null, text: slideText(xml) });
      }
    }

    const stored = await storeSlides(src.id, inputs);
    const rows = stored.map((s) => ({ sourceId: src.id, position: s.position, image: s.image, thumb: s.thumb, text: s.text }));
    // para slides sem imagem, não há buffer válido — storeSlides devolve null de image
    await db.insert(librarySlides).values(rows);
    return { id: src.id, name, slideCount: rows.length };
  } catch (err) {
    await db.delete(sources).where(eq(sources.id, src.id));
    throw err;
  }
}

export async function removeSourceFiles(sourceId: number) {
  await rm(path.join(STORAGE_DIR, "slides", String(sourceId)), { recursive: true, force: true });
}

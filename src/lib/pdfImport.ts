import path from "node:path";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { eq } from "drizzle-orm";
import { rm } from "node:fs/promises";
import { db } from "@/db";
import { librarySlides, sources } from "@/db/schema";
import { STORAGE_DIR } from "./storage";
import { storeSlides } from "./storeSlides";

const MAX_PAGES = 100;

function standardFontDataUrl() {
  const dir = path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts");
  return fs.existsSync(dir) ? pathToFileURL(dir + path.sep).href : undefined;
}

/**
 * Importa um arquivo .pdf: renderiza cada página como imagem (1920px) e salva na
 * biblioteca, exatamente como um slide de um deck do PowerPoint.
 */
export async function importPdf(buf: Buffer, name: string, origin?: string | null) {
  if (buf.length < 5 || buf.subarray(0, 5).toString("latin1") !== "%PDF-") {
    throw new Error("O arquivo não é um PDF válido.");
  }

  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const { createCanvas } = await import("@napi-rs/canvas");

  let loadingTask: import("pdfjs-dist").PDFDocumentLoadingTask | null = null;
  const [src] = await db
    .insert(sources)
    .values({ name, origin: origin ?? null, slideCount: 0 })
    .returning();

  try {
    const data = new Uint8Array(buf);
    loadingTask = getDocument({
      data,
      standardFontDataUrl: standardFontDataUrl(),
      useWorkerFetch: false,
      disableFontFace: true,
      stopAtErrors: true,
    });
    const doc = await loadingTask.promise;

    if (!doc) throw new Error("Não foi possível abrir o PDF.");
    const numPages = Math.min(doc.numPages, MAX_PAGES);
    if (numPages === 0) throw new Error("O PDF não tem páginas.");

    const inputs: { position: number; source: Buffer; text: string }[] = [];

    for (let i = 1; i <= numPages; i++) {
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      // alvo de 1920px na maior dimensão
      const scale = 1920 / Math.max(base.width, base.height);
      const vp = page.getViewport({ scale });

      const tc = await page.getTextContent();
      const text = tc.items
        .map((it) => ("str" in it ? it.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();

      const canvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
      // tipo do context difere do esperado pelo pdfjs — cast seguro
      const ctx = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport: vp }).promise;
      const png = canvas.toBuffer("image/png");
      await page.cleanup();

      inputs.push({ position: i, source: png, text });
    }

    const stored = await storeSlides(src.id, inputs);

    const rows = stored.map((s) => ({
      sourceId: src.id,
      position: s.position,
      image: s.image,
      thumb: s.thumb,
      text: s.text,
    }));
    await db.insert(librarySlides).values(rows);
    await db
      .update(sources)
      .set({ slideCount: rows.length })
      .where(eq(sources.id, src.id));

    return { id: src.id, name, slideCount: rows.length };
  } catch (err) {
    await db.delete(sources).where(eq(sources.id, src.id));
    await rm(path.join(STORAGE_DIR, "slides", String(src.id)), { recursive: true, force: true });
    throw err;
  } finally {
    try {
      await loadingTask?.destroy();
    } catch {
      // ignorar
    }
  }
}

import { rm } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { librarySlides, sources } from "@/db/schema";
import { STORAGE_DIR } from "./storage";
import { storeSlides } from "./storeSlides";

/** Cria um "deck" na biblioteca a partir de imagens (frames de vídeo ou arquivos). */
export async function importFramesAsSource(imagePaths: string[], name: string, origin?: string | null) {
  const [src] = await db
    .insert(sources)
    .values({ name, origin: origin ?? null, slideCount: imagePaths.length })
    .returning();

  try {
    const buffers = await Promise.all(
      imagePaths.map(async (p) => {
        const { readFile } = await import("node:fs/promises");
        return readFile(p);
      }),
    );
    const stored = await storeSlides(
      src.id,
      buffers.map((b, i) => ({ position: i + 1, source: b, text: "" })),
    );
    await db.insert(librarySlides).values(
      stored.map((s) => ({
        sourceId: src.id,
        position: s.position,
        image: s.image,
        thumb: s.thumb,
        text: s.text,
      })),
    );
    return src.id;
  } catch (err) {
    await db.delete(sources).where(eq(sources.id, src.id));
    await rm(path.join(STORAGE_DIR, "slides", String(src.id)), { recursive: true, force: true });
    throw err;
  }
}

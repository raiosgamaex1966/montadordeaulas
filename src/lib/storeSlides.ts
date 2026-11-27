import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { STORAGE_DIR } from "./storage";

export interface SlideInput {
  position: number;
  /** buffer da imagem do slide (qualquer formato de imagem) — null se não houver imagem */
  source: Buffer | null;
  text: string;
}

export interface StoredSlide {
  position: number;
  image: string | null;
  thumb: string | null;
  text: string;
}

/**
 * Salva cada slide como JPEG otimizada (full + miniatura) dentro de
 * storage/slides/<sourceId>/ e devolve os dados para inserir na tabela library_slides.
 * Slides cuja imagem não é processável ficam sem imagem (mantêm só o texto).
 */
export async function storeSlides(sourceId: number, inputs: SlideInput[]): Promise<StoredSlide[]> {
  const dirRel = path.posix.join("slides", String(sourceId));
  const dirAbs = path.join(STORAGE_DIR, dirRel);
  await mkdir(dirAbs, { recursive: true });

  const out: StoredSlide[] = [];
  for (const item of inputs) {
    const pos = item.position;
    let image: string | null = null;
    let thumb: string | null = null;
    if (!item.source) {
      out.push({ position: pos, image: null, thumb: null, text: item.text });
      continue;
    }
    try {
      const full = await sharp(item.source)
        .rotate()
        .resize({ width: 1920, withoutEnlargement: true })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 86, mozjpeg: true })
        .toBuffer();
      const small = await sharp(item.source)
        .rotate()
        .resize({ width: 480 })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 72 })
        .toBuffer();
      await writeFile(path.join(dirAbs, `${pos}.jpg`), full);
      await writeFile(path.join(dirAbs, `${pos}_t.jpg`), small);
      image = path.posix.join(dirRel, `${pos}.jpg`);
      thumb = path.posix.join(dirRel, `${pos}_t.jpg`);
    } catch {
      // imagem não decodificável — mantém só o texto
    }
    out.push({ position: pos, image, thumb, text: item.text });
  }
  return out;
}

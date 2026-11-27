import { readFile } from "node:fs/promises";
import sharp from "sharp";
import PptxGenJS from "pptxgenjs";
import { resolveStorage } from "./storage";
import type { CaptionStyle, EditorSlide } from "./types";

const W = 13.333;
const H = 7.5;
const BG = "0B1511";
const GREEN = "5BEB5B";

const CAPTION: Record<CaptionStyle, { fill: string; transparency: number; color: string }> = {
  dark: { fill: "000000", transparency: 25, color: "FFFFFF" },
  green: { fill: GREEN, transparency: 0, color: "06130C" },
  light: { fill: "FFFFFF", transparency: 8, color: "111827" },
};

async function readImage(rel: string) {
  const full = resolveStorage(rel);
  if (!full) return null;
  try {
    const buf = await readFile(full);
    const meta = await sharp(buf).metadata();
    if (!meta.width || !meta.height) return null;
    const aspect = meta.width / meta.height;
    const boxAspect = W / H;
    let w: number, h: number;
    if (aspect > boxAspect) {
      w = W;
      h = W / aspect;
    } else {
      h = H;
      w = H * aspect;
    }
    return { data: "image/jpeg;base64," + buf.toString("base64"), x: (W - w) / 2, y: (H - h) / 2, w, h };
  } catch {
    return null;
  }
}

/** Gera o arquivo .pptx (16:9) da aula com todas as modificações aplicadas. */
export async function buildPptx(title: string, slides: EditorSlide[]): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = title;

  for (const s of slides) {
    const slide = pptx.addSlide();
    slide.background = { color: BG };

    if (s.kind === "image") {
      const img = s.image ? await readImage(s.image) : null;
      if (img) {
        slide.addImage({ data: img.data, x: img.x, y: img.y, w: img.w, h: img.h });
      } else {
        slide.addText("Imagem indisponível", { x: 1, y: 3, w: W - 2, h: 1, color: "9CA3AF", fontSize: 24, align: "center" });
      }
      if (s.caption.trim()) {
        const st = CAPTION[s.captionStyle] ?? CAPTION.dark;
        const h = 0.95;
        slide.addText(s.caption.trim(), {
          x: 0,
          y: s.captionPos === "top" ? 0 : H - h,
          w: W,
          h,
          fontFace: "Arial",
          fontSize: 24,
          bold: true,
          color: st.color,
          fill: { color: st.fill, transparency: st.transparency },
          align: "center",
          valign: "middle",
          margin: [0, 0.6, 0, 0.6],
        });
      }
    } else if (s.kind === "section") {
      slide.addShape(pptx.ShapeType.rect, { x: 0.9, y: 2.55, w: 0.9, h: 0.07, fill: { color: GREEN }, line: { color: GREEN, width: 0 } });
      slide.addText(s.title || " ", {
        x: 0.9, y: 2.75, w: W - 1.8, h: 1.8,
        fontFace: "Arial", fontSize: 54, bold: true, color: "FFFFFF", valign: "top", margin: 0,
      });
      if (s.body.trim()) {
        slide.addText(s.body.trim().replace(/\n+/g, " "), {
          x: 0.9, y: 4.6, w: W - 1.8, h: 1.2,
          fontFace: "Arial", fontSize: 26, color: "A7F3B0", valign: "top", margin: 0,
        });
      }
    } else {
      slide.addShape(pptx.ShapeType.rect, { x: 0.8, y: 0.6, w: 0.9, h: 0.07, fill: { color: GREEN }, line: { color: GREEN, width: 0 } });
      slide.addText(s.title || " ", {
        x: 0.8, y: 0.8, w: W - 1.6, h: 1.2,
        fontFace: "Arial", fontSize: 40, bold: true, color: "FFFFFF", valign: "top", margin: 0,
      });
      const lines = s.body.split("\n").map((l) => l.trim()).filter(Boolean);
      if (lines.length > 0) {
        slide.addText(
          lines.map((l) => ({
            text: l,
            options: { bullet: { code: "25CF" }, breakLine: true, paraSpaceAfter: 10 },
          })),
          {
            x: 0.8, y: 2.2, w: W - 1.6, h: H - 2.9,
            fontFace: "Arial", fontSize: 26, color: "E5E7EB", valign: "top", margin: 0,
          },
        );
      }
    }

    if (s.notes.trim()) slide.addNotes(s.notes.trim());
  }

  if (slides.length === 0) {
    const slide = pptx.addSlide();
    slide.background = { color: BG };
    slide.addText(title || "Aula", { x: 1, y: 3, w: W - 2, h: 1.5, fontSize: 44, bold: true, color: "FFFFFF", align: "center" });
  }

  const out = await pptx.write({ outputType: "nodebuffer" });
  return out as Buffer;
}

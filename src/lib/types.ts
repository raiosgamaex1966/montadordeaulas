export type SlideKind = "image" | "text" | "section";
export type CaptionPos = "top" | "bottom";
export type CaptionStyle = "dark" | "green" | "light";

export interface EditorSlide {
  key: string;
  kind: SlideKind;
  libSlideId: number | null;
  image: string | null;
  thumb: string | null;
  origin: string;
  title: string;
  body: string;
  caption: string;
  captionPos: CaptionPos;
  captionStyle: CaptionStyle;
  notes: string;
}

export interface LibrarySlideInfo {
  id: number;
  position: number;
  image: string | null;
  thumb: string | null;
  text: string;
}

export interface LibrarySource {
  id: number;
  name: string;
  slides: LibrarySlideInfo[];
}

export interface ProjectSummary {
  id: number;
  title: string;
  updatedAt: string;
  slideCount: number;
  cover: string | null;
}

export const mediaUrl = (rel: string) => `/api/media/${rel}`;

/** Separa um texto extraído em título (1ª linha) e corpo (demais linhas). */
export function splitText(text: string): { title: string; body: string } {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  return { title: lines[0] ?? "", body: lines.slice(1).join("\n") };
}

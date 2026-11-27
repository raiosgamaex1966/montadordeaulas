import { mediaUrl, type CaptionStyle, type EditorSlide } from "@/lib/types";

const CAPTION_STYLES: Record<CaptionStyle, { background: string; color: string }> = {
  dark: { background: "rgba(0,0,0,0.75)", color: "#ffffff" },
  green: { background: "#5beb5b", color: "#06130c" },
  light: { background: "rgba(255,255,255,0.92)", color: "#111827" },
};

type Props = {
  slide: Pick<EditorSlide, "kind" | "image" | "thumb" | "title" | "body" | "caption" | "captionPos" | "captionStyle">;
  small?: boolean;
};

/** Pré-visualização 16:9 fiel ao que será exportado. Usa unidades `cqw` para escalar. */
export function SlidePreview({ slide, small }: Props) {
  const bodyLines = slide.body.split("\n").map((l) => l.trim()).filter(Boolean);
  const imgSrc = small ? (slide.thumb ?? slide.image) : slide.image;

  return (
    <div
      className="relative aspect-video w-full overflow-hidden bg-[#0b1511]"
      style={{ containerType: "inline-size" }}
    >
      {slide.kind === "image" && (
        <>
          {imgSrc ? (
            <div className="absolute inset-0 flex items-center justify-center bg-black/45">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaUrl(imgSrc)} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
            </div>
          ) : (
            <div className="absolute inset-0 grid place-items-center text-[3cqw] text-slate-500">Imagem indisponível</div>
          )}
          {slide.caption.trim() && (
            <div
              className="absolute left-0 right-0 flex items-center justify-center text-center font-bold"
              style={{
                [slide.captionPos === "top" ? "top" : "bottom"]: 0,
                height: "12.7cqw",
                padding: "0 4.5cqw",
                fontSize: "2.4cqw",
                lineHeight: 1.2,
                ...CAPTION_STYLES[slide.captionStyle],
              }}
            >
              {slide.caption}
            </div>
          )}
        </>
      )}

      {slide.kind === "text" && (
        <div className="absolute inset-0" style={{ padding: "6cqw 6cqw" }}>
          <div style={{ width: "6.7cqw", height: "0.5cqw", background: "#5beb5b" }} />
          <div style={{ marginTop: "1.6cqw", fontSize: "4.2cqw", fontWeight: 800, color: "#fff", lineHeight: 1.1 }}>
            {slide.title || <span className="opacity-30">Título</span>}
          </div>
          <ul style={{ marginTop: "3cqw", fontSize: "2.4cqw", color: "#e5e7eb", lineHeight: 1.35 }}>
            {bodyLines.map((l, i) => (
              <li key={i} style={{ display: "flex", gap: "1.2cqw", marginBottom: "1cqw" }}>
                <span style={{ color: "#5beb5b" }}>●</span>
                <span>{l}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {slide.kind === "section" && (
        <div className="absolute inset-0 flex flex-col justify-center" style={{ padding: "0 6.7cqw" }}>
          <div style={{ width: "6.7cqw", height: "0.5cqw", background: "#5beb5b", marginBottom: "1.5cqw" }} />
          <div style={{ fontSize: "6cqw", fontWeight: 800, color: "#fff", lineHeight: 1.05 }}>
            {slide.title || <span className="opacity-30">Título da seção</span>}
          </div>
          {slide.body.trim() && (
            <div style={{ marginTop: "2cqw", fontSize: "2.5cqw", color: "#a7f3b0" }}>{slide.body}</div>
          )}
        </div>
      )}
    </div>
  );
}

/** Resolve um link do Google Slides/Drive em { id, kind } ou null se não for um link Google. */
export function parseGoogleLink(url: string): { id: string; kind: "slides" | "drive"; direct?: boolean } | null {
  try {
    const u = new URL(url);
    if (u.hostname === "docs.google.com" && u.pathname.startsWith("/presentation/d/")) {
      const id = u.pathname.split("/")[3];
      if (id) return { id, kind: "slides" };
    }
    if (u.hostname === "drive.google.com") {
      // /file/d/<id>/view, /file/d/<id>/edit, /open?id=<id>, /drive/folders/<id>...
      const m = /\/file\/d\/([^/?#]+)/.exec(u.pathname) ?? /[?&]id=([^&]+)/.exec(u.search);
      if (m?.[1]) return { id: m[1], kind: "drive" };
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Baixa um arquivo compartilhado no Google Drive.
 * Para Google Slides, o endpoint de download do Drive devolve o arquivo .pptx já exportado.
 */
export async function downloadGoogleFile(id: string): Promise<Buffer> {
  const res = await fetch(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`, {
    redirect: "follow",
    headers: { "User-Agent": "Mozilla/5.0 (compatible; MontadorDeAulas/1.0)" },
  });
  const buf = Buffer.from(await res.arrayBuffer());
  if (!res.ok) throw new Error(`Não foi possível baixar o arquivo do Google Drive (${res.status}).`);
  return buf;
}

import { readFile } from "node:fs/promises";
import { resolveStorage } from "@/lib/storage";

export const dynamic = "force-dynamic";

const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/x-m4v",
  ".mp3": "audio/mpeg",
  ".mkv": "video/x-matroska",
};

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segs } = await params;
  const full = resolveStorage(segs.join("/"));
  const ext = full ? full.slice(full.lastIndexOf(".")).toLowerCase() : "";
  if (!full || !MIME[ext]) return new Response("Not found", { status: 404 });
  try {
    const buf = await readFile(full);
    const isVideo = [".mp4", ".webm", ".mov", ".m4v", ".mkv"].includes(ext);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": MIME[ext],
        "Accept-Ranges": "bytes",
        "Cache-Control": isVideo ? "public, max-age=604800" : "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

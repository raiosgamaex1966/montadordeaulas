import { getProject } from "@/lib/data";
import { buildPptx } from "@/lib/export";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return new Response("ID inválido", { status: 400 });
  const project = await getProject(id);
  if (!project) return new Response("Aula não encontrada", { status: 404 });

  const buf = await buildPptx(project.title, project.slides);
  const safe = project.title.replace(/[\\/:*?"<>|]+/g, "").trim() || "aula";
  const ascii = safe.normalize("NFD").replace(/[^\x20-\x7e]/g, "") || "aula";

  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "Content-Disposition": `attachment; filename="${ascii}.pptx"; filename*=UTF-8''${encodeURIComponent(safe)}.pptx`,
      "Cache-Control": "no-store",
    },
  });
}

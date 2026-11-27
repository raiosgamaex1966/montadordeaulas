import { createProject } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { title?: string; sourceId?: number | null };
  const title = (body.title ?? "").trim() || "Nova aula";
  const sourceId = typeof body.sourceId === "number" ? body.sourceId : null;
  const project = await createProject(title, sourceId);
  return Response.json({ id: project.id });
}

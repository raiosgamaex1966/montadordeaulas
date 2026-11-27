import { eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { saveProject, type SaveSlideInput } from "@/lib/data";

export const dynamic = "force-dynamic";

const KINDS = ["image", "text", "section"];
const POS = ["top", "bottom"];
const STYLES = ["dark", "green", "light"];

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "ID inválido" }, { status: 400 });

  const body = (await req.json().catch(() => null)) as { title?: string; slides?: Partial<SaveSlideInput>[] } | null;
  if (!body || !Array.isArray(body.slides)) return Response.json({ error: "Dados inválidos" }, { status: 400 });

  const slides: SaveSlideInput[] = body.slides.map((s) => ({
    kind: KINDS.includes(s.kind ?? "") ? s.kind! : "image",
    libSlideId: typeof s.libSlideId === "number" ? s.libSlideId : null,
    title: String(s.title ?? ""),
    body: String(s.body ?? ""),
    caption: String(s.caption ?? ""),
    captionPos: POS.includes(s.captionPos ?? "") ? s.captionPos! : "bottom",
    captionStyle: STYLES.includes(s.captionStyle ?? "") ? s.captionStyle! : "dark",
    notes: String(s.notes ?? ""),
  }));

  try {
    await saveProject(id, (body.title ?? "").trim() || "Aula sem título", slides);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Falha ao salvar" }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "ID inválido" }, { status: 400 });
  await db.delete(projects).where(eq(projects.id, id));
  return Response.json({ ok: true });
}

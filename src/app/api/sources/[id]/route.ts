import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { librarySlides, projectSlides, sources } from "@/db/schema";
import { removeSourceFiles } from "@/lib/importer";

export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "ID inválido" }, { status: 400 });

  const ids = (await db.select({ id: librarySlides.id }).from(librarySlides).where(eq(librarySlides.sourceId, id))).map(
    (r) => r.id,
  );
  if (ids.length > 0) {
    const used = await db
      .select({ id: projectSlides.id })
      .from(projectSlides)
      .where(inArray(projectSlides.libSlideId, ids))
      .limit(1);
    if (used.length > 0) {
      return Response.json(
        { error: "Este deck está sendo usado em uma aula. Remova esses slides da aula antes de excluí-lo." },
        { status: 409 },
      );
    }
  }
  await db.delete(sources).where(eq(sources.id, id));
  await removeSourceFiles(id);
  return Response.json({ ok: true });
}

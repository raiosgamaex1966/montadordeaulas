import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { librarySlides, projectSlides, projects, sources } from "@/db/schema";
import {
  splitText,
  type CaptionPos,
  type CaptionStyle,
  type EditorSlide,
  type LibrarySource,
  type ProjectSummary,
  type SlideKind,
} from "./types";

export async function listLibrary(): Promise<LibrarySource[]> {
  const srcs = await db.select().from(sources).orderBy(asc(sources.id));
  const slides = await db
    .select()
    .from(librarySlides)
    .orderBy(asc(librarySlides.sourceId), asc(librarySlides.position));
  return srcs.map((s) => ({
    id: s.id,
    name: s.name,
    slides: slides
      .filter((x) => x.sourceId === s.id)
      .map((x) => ({ id: x.id, position: x.position, image: x.image, thumb: x.thumb, text: x.text })),
  }));
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const rows = await db
    .select({
      id: projects.id,
      title: projects.title,
      updatedAt: projects.updatedAt,
      slideCount: sql<number>`(select count(*)::int from project_slides ps where ps.project_id = ${projects.id})`,
    })
    .from(projects)
    .orderBy(sql`${projects.updatedAt} desc`);

  const covers = await db
    .select({ projectId: projectSlides.projectId, thumb: librarySlides.thumb })
    .from(projectSlides)
    .leftJoin(librarySlides, eq(projectSlides.libSlideId, librarySlides.id))
    .orderBy(asc(projectSlides.position));
  const coverMap = new Map<number, string | null>();
  for (const c of covers) if (!coverMap.has(c.projectId)) coverMap.set(c.projectId, c.thumb);

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    updatedAt: r.updatedAt.toISOString(),
    slideCount: r.slideCount,
    cover: coverMap.get(r.id) ?? null,
  }));
}

export async function getProject(id: number) {
  const [project] = await db.select().from(projects).where(eq(projects.id, id));
  if (!project) return null;

  const rows = await db
    .select({
      slide: projectSlides,
      image: librarySlides.image,
      thumb: librarySlides.thumb,
      libPosition: librarySlides.position,
      sourceName: sources.name,
    })
    .from(projectSlides)
    .leftJoin(librarySlides, eq(projectSlides.libSlideId, librarySlides.id))
    .leftJoin(sources, eq(librarySlides.sourceId, sources.id))
    .where(eq(projectSlides.projectId, id))
    .orderBy(asc(projectSlides.position));

  const slides: EditorSlide[] = rows.map(({ slide: s, image, thumb, libPosition, sourceName }) => ({
    key: `p${s.id}`,
    kind: s.kind as SlideKind,
    libSlideId: s.libSlideId,
    image,
    thumb,
    origin: sourceName ? `${sourceName} · slide ${libPosition}` : "Slide novo",
    title: s.title,
    body: s.body,
    caption: s.caption,
    captionPos: s.captionPos as CaptionPos,
    captionStyle: s.captionStyle as CaptionStyle,
    notes: s.notes,
  }));

  return { id: project.id, title: project.title, slides };
}

export interface SaveSlideInput {
  kind: SlideKind;
  libSlideId: number | null;
  title: string;
  body: string;
  caption: string;
  captionPos: CaptionPos;
  captionStyle: CaptionStyle;
  notes: string;
}

export async function saveProject(id: number, title: string, slides: SaveSlideInput[]) {
  await db.transaction(async (tx) => {
    await tx.update(projects).set({ title, updatedAt: new Date() }).where(eq(projects.id, id));
    await tx.delete(projectSlides).where(eq(projectSlides.projectId, id));
    if (slides.length > 0) {
      await tx.insert(projectSlides).values(
        slides.map((s, i) => ({
          projectId: id,
          position: i,
          kind: s.kind,
          libSlideId: s.libSlideId,
          title: s.title,
          body: s.body,
          caption: s.caption,
          captionPos: s.captionPos,
          captionStyle: s.captionStyle,
          notes: s.notes,
        })),
      );
    }
  });
}

export async function createProject(title: string, sourceId?: number | null) {
  const [project] = await db.insert(projects).values({ title }).returning();
  if (sourceId) {
    const lib = await db
      .select()
      .from(librarySlides)
      .where(eq(librarySlides.sourceId, sourceId))
      .orderBy(asc(librarySlides.position));
    if (lib.length > 0) {
      await db.insert(projectSlides).values(
        lib.map((l, i) => {
          const hasImage = !!l.image;
          const { title: t, body } = splitText(l.text);
          return {
            projectId: project.id,
            position: i,
            kind: hasImage ? "image" : "text",
            libSlideId: l.id,
            title: hasImage ? "" : t,
            body: hasImage ? "" : body,
          };
        }),
      );
    }
  }
  return project;
}

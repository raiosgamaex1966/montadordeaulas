import { notFound } from "next/navigation";
import { Editor } from "@/components/Editor";
import { getProject, listLibrary } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ia?: string }>;
}) {
  const id = Number((await params).id);
  const { ia } = await searchParams;
  if (!Number.isInteger(id)) notFound();

  const [project, library] = await Promise.all([getProject(id), listLibrary()]);
  if (!project) notFound();

  return (
    <Editor
      projectId={project.id}
      initialTitle={project.title}
      initialSlides={project.slides}
      library={library}
      autoOpenAi={ia === "1"}
    />
  );
}

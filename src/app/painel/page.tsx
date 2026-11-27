import Link from "next/link";
import { DeleteButton, NewProjectForm } from "@/components/Actions";
import { ImportForm } from "@/components/ImportForm";
import { listLibrary, listProjects } from "@/lib/data";
import { mediaUrl } from "@/lib/types";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function PainelPage() {
  const [projects, library] = await Promise.all([listProjects(), listLibrary()]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-10">
        <Link href="/" className="text-xs text-slate-500 hover:text-slate-300">
          ← Página inicial
        </Link>
        <div className="mb-3 mt-4 h-1 w-12 rounded bg-emerald-400" />
        <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">{SITE.name}</h1>
        <p className="mt-1 text-sm font-medium text-emerald-300">do {SITE.owner}</p>
        <p className="mt-3 max-w-2xl text-slate-400">
          Importe seus materiais (PDF, PowerPoint ou link do Google Drive), reescreva com IA, reordene, remova ou
          duplique slides, adicione anotações — e baixe tudo como um novo arquivo PowerPoint.
        </p>
        <Link
          href="/videos"
          className="mt-4 inline-block rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-4 py-2 text-sm font-semibold text-emerald-200 hover:bg-emerald-400/20"
        >
          🎬 Abrir o Estúdio de Vídeos →
        </Link>
      </header>

      {/* Aulas */}
      <section className="mb-12">
        <h2 className="mb-4 text-xl font-bold text-white">Minhas aulas</h2>
        <div className="mb-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <NewProjectForm sources={library.map((s) => ({ id: s.id, name: s.name }))} />
        </div>

        {projects.length === 0 ? (
          <p className="text-sm text-slate-500">
            Nenhuma aula criada ainda. Escolha um deck acima para começar a partir dele.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <div key={p.id} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
                <Link href={`/aulas/${p.id}`} className="block">
                  <div className="aspect-video bg-[#0b1511]">
                    {p.cover && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={mediaUrl(p.cover)} alt="" className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="p-4 pb-2">
                    <h3 className="line-clamp-2 font-semibold text-white">{p.title}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {p.slideCount} slides · editado em {new Date(p.updatedAt).toLocaleDateString("pt-BR")}
                    </p>
                  </div>
                </Link>
                <div className="flex items-center justify-between px-4 pb-4">
                  <Link href={`/aulas/${p.id}`} className="text-sm font-medium text-emerald-300 hover:text-emerald-200">
                    Abrir editor →
                  </Link>
                  <div className="flex items-center gap-4">
                    <a href={`/api/projects/${p.id}/export`} className="text-xs text-slate-400 hover:text-white">
                      Baixar .pptx
                    </a>
                    <DeleteButton url={`/api/projects/${p.id}`} confirmText={`Excluir a aula “${p.title}”?`} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Biblioteca */}
      <section>
        <h2 className="mb-4 text-xl font-bold text-white">Biblioteca de decks</h2>
        <div className="mb-6">
          <ImportForm prefill={library.length === 0} />
        </div>

        <div className="space-y-4">
          {library.map((s) => (
            <div key={s.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-white">{s.name}</h3>
                  <p className="text-xs text-slate-500">{s.slides.length} slides importados</p>
                </div>
                <DeleteButton
                  url={`/api/sources/${s.id}`}
                  confirmText={`Excluir o deck “${s.name}” da biblioteca?`}
                  label="Excluir deck"
                />
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {s.slides.slice(0, 12).map((l) => (
                  <div key={l.id} className="w-40 shrink-0 overflow-hidden rounded-md border border-white/10">
                    <div className="aspect-video bg-[#0b1511]">
                      {l.thumb && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={mediaUrl(l.thumb)} alt="" loading="lazy" className="h-full w-full object-cover" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

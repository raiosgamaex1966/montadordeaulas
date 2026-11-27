"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  mediaUrl,
  splitText,
  type CaptionPos,
  type CaptionStyle,
  type EditorSlide,
  type LibrarySlideInfo,
  type LibrarySource,
} from "@/lib/types";
import { SlidePreview } from "./SlidePreview";
import { AiPanel, type AiResult } from "./AiPanel";

type Status = "saved" | "dirty" | "saving" | "error";

let counter = 0;
const newKey = () => `n${Date.now().toString(36)}${counter++}`;

const blank = (kind: "text" | "section"): EditorSlide => ({
  key: newKey(),
  kind,
  libSlideId: null,
  image: null,
  thumb: null,
  origin: "Slide novo",
  title: kind === "text" ? "Novo slide" : "Nova seção",
  body: kind === "text" ? "Primeiro tópico\nSegundo tópico" : "",
  caption: "",
  captionPos: "bottom",
  captionStyle: "dark",
  notes: "",
});

const STATUS_LABEL: Record<Status, string> = {
  saved: "Salvo",
  dirty: "Alterações pendentes…",
  saving: "Salvando…",
  error: "Erro ao salvar",
};

const inputCls =
  "w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-emerald-400";
const btnCls =
  "rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-slate-200 transition hover:bg-white/10 disabled:opacity-30";

export function Editor({
  projectId,
  initialTitle,
  initialSlides,
  library,
  autoOpenAi = false,
}: {
  projectId: number;
  initialTitle: string;
  initialSlides: EditorSlide[];
  library: LibrarySource[];
  autoOpenAi?: boolean;
}) {
  const [aiOpen, setAiOpen] = useState(autoOpenAi);
  const [title, setTitle] = useState(initialTitle);
  const [slides, setSlides] = useState<EditorSlide[]>(initialSlides);
  const [selected, setSelected] = useState(0);
  const [status, setStatus] = useState<Status>("saved");
  const [libOpen, setLibOpen] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const latest = useRef({ title: initialTitle, slides: initialSlides });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const first = useRef(true);

  const persist = useCallback(() => {
    chain.current = chain.current.then(async () => {
      const { title: t, slides: s } = latest.current;
      setStatus("saving");
      try {
        const res = await fetch(`/api/projects/${projectId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: t, slides: s }),
        });
        if (!res.ok) throw new Error("save");
        setStatus((cur) => (cur === "saving" ? "saved" : cur));
      } catch {
        setStatus("error");
      }
    });
    return chain.current;
  }, [projectId]);

  useEffect(() => {
    latest.current = { title, slides };
    if (first.current) {
      first.current = false;
      return;
    }
    setStatus("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void persist(), 900);
  }, [title, slides, persist]);

  const safeSel = Math.min(selected, Math.max(0, slides.length - 1));
  const current: EditorSlide | undefined = slides[safeSel];

  const update = (patch: Partial<EditorSlide>) =>
    setSlides((prev) => prev.map((s, i) => (i === safeSel ? { ...s, ...patch } : s)));

  const move = (from: number, to: number) => {
    if (to < 0 || to >= slides.length || from === to) return;
    setSlides((prev) => {
      const a = [...prev];
      const [it] = a.splice(from, 1);
      a.splice(to, 0, it);
      return a;
    });
    setSelected(to);
  };

  const remove = (i: number) => {
    setSlides((prev) => prev.filter((_, idx) => idx !== i));
    setSelected(Math.max(0, Math.min(i, slides.length - 2)));
  };

  const insertAt = (items: EditorSlide[]) => {
    const at = slides.length === 0 ? 0 : safeSel + 1;
    setSlides((prev) => [...prev.slice(0, at), ...items, ...prev.slice(at)]);
    setSelected(at);
  };

  const applyAi = (key: string, r: AiResult) =>
    setSlides((prev) =>
      prev.map((s) =>
        s.key === key
          ? {
              ...s,
              kind: "text",
              title: r.title,
              body: r.body,
              caption: "",
              notes: s.notes.trim() ? s.notes : r.notes,
            }
          : s,
      ),
    );

  const restoreOriginal = () => update({ kind: "image", title: "", body: "" });

  const duplicate = (i: number) => {
    const copy = { ...slides[i], key: newKey() };
    setSlides((prev) => [...prev.slice(0, i + 1), copy, ...prev.slice(i + 1)]);
    setSelected(i + 1);
  };

  const addFromLibrary = (src: LibrarySource, items: LibrarySlideInfo[]) => {
    insertAt(
      items.map((l) => {
        const { title: t, body } = splitText(l.text);
        const hasImage = !!l.image;
        return {
          key: newKey(),
          kind: hasImage ? "image" : "text",
          libSlideId: l.id,
          image: l.image,
          thumb: l.thumb,
          origin: `${src.name} · slide ${l.position}`,
          title: hasImage ? "" : t,
          body: hasImage ? "" : body,
          caption: "",
          captionPos: "bottom",
          captionStyle: "dark",
          notes: "",
        } satisfies EditorSlide;
      }),
    );
    setLibOpen(false);
  };

  async function exportPptx() {
    if (timer.current) clearTimeout(timer.current);
    await persist();
    window.location.href = `/api/projects/${projectId}/export`;
  }

  return (
    <div className="flex h-screen flex-col bg-[#08110d] text-slate-100">
      {/* Barra superior */}
      <header className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-3">
        <Link href="/painel" className="text-sm text-slate-400 hover:text-white">
          ← Aulas
        </Link>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="min-w-[240px] flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-lg font-semibold text-white outline-none hover:border-white/10 focus:border-emerald-400"
          aria-label="Título da aula"
        />
        <span
          className={`text-xs ${status === "error" ? "text-red-400" : status === "saved" ? "text-emerald-300" : "text-slate-400"}`}
        >
          {STATUS_LABEL[status]}
        </span>
        <button
          onClick={() => setAiOpen(true)}
          className="rounded-lg border border-emerald-400/50 bg-emerald-400/10 px-3 py-1.5 text-sm font-medium text-emerald-200 transition hover:bg-emerald-400/20"
        >
          ✨ Reescrever com IA
        </button>
        <button onClick={() => insertAt([blank("text")])} className={btnCls}>
          + Slide de texto
        </button>
        <button onClick={() => insertAt([blank("section")])} className={btnCls}>
          + Slide de seção
        </button>
        <button onClick={() => setLibOpen(true)} className={btnCls}>
          + Da biblioteca
        </button>
        <button
          onClick={exportPptx}
          className="rounded-lg bg-emerald-400 px-4 py-1.5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
        >
          ⬇ Baixar .pptx
        </button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[250px_1fr] lg:grid-cols-[290px_1fr]">
        {/* Lista de slides */}
        <aside className="overflow-y-auto border-r border-white/10 p-3">
          <p className="mb-2 px-1 text-xs uppercase tracking-wider text-slate-500">
            {slides.length} slide{slides.length === 1 ? "" : "s"} · arraste para reordenar
          </p>
          {slides.length === 0 && (
            <p className="px-1 py-6 text-sm text-slate-500">Aula vazia. Adicione slides pela barra acima.</p>
          )}
          <ol className="space-y-3">
            {slides.map((s, i) => (
              <li
                key={s.key}
                draggable
                onDragStart={() => setDragFrom(i)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(i);
                }}
                onDragEnd={() => {
                  setDragFrom(null);
                  setDragOver(null);
                }}
                onDrop={() => {
                  if (dragFrom !== null) move(dragFrom, i);
                  setDragFrom(null);
                  setDragOver(null);
                }}
                onClick={() => setSelected(i)}
                className={`flex cursor-pointer gap-2 rounded-xl p-1.5 transition ${
                  i === safeSel ? "bg-emerald-400/15 ring-1 ring-emerald-400" : "hover:bg-white/5"
                } ${dragOver === i && dragFrom !== i ? "ring-2 ring-sky-400" : ""} ${dragFrom === i ? "opacity-40" : ""}`}
              >
                <span className="w-5 pt-1 text-right text-xs text-slate-500">{i + 1}</span>
                <div className="min-w-0 flex-1 overflow-hidden rounded-md border border-white/10">
                  <SlidePreview slide={s} small />
                </div>
              </li>
            ))}
          </ol>
        </aside>

        {/* Área de edição */}
        <main className="overflow-y-auto p-5">
          {!current ? (
            <div className="grid h-full place-items-center text-slate-500">Nenhum slide selecionado.</div>
          ) : (
            <div className="mx-auto grid max-w-6xl gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
              <div>
                <div className="overflow-hidden rounded-xl border border-white/10 shadow-2xl shadow-black/50">
                  <SlidePreview slide={current} />
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Slide {safeSel + 1} de {slides.length} · Origem: {current.origin}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className={btnCls} disabled={safeSel === 0} onClick={() => move(safeSel, safeSel - 1)}>
                    ↑ Subir
                  </button>
                  <button
                    className={btnCls}
                    disabled={safeSel >= slides.length - 1}
                    onClick={() => move(safeSel, safeSel + 1)}
                  >
                    ↓ Descer
                  </button>
                  <button className={btnCls} onClick={() => duplicate(safeSel)}>
                    Duplicar
                  </button>
                  {current.kind !== "image" && current.image && (
                    <button className={btnCls} onClick={restoreOriginal}>
                      ↺ Restaurar slide original
                    </button>
                  )}
                  <button
                    className={`${btnCls} hover:!bg-red-500/20 hover:!text-red-300`}
                    onClick={() => remove(safeSel)}
                  >
                    Remover da aula
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {current.kind === "image" ? (
                  <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                    <h3 className="text-sm font-semibold text-white">Faixa de texto sobre o slide</h3>
                    <p className="text-xs text-slate-400">
                      Adicione uma observação, aviso ou título sobre a imagem original. Deixe vazio para não exibir.
                    </p>
                    <textarea
                      rows={2}
                      value={current.caption}
                      onChange={(e) => update({ caption: e.target.value })}
                      placeholder="Ex.: Atividade em duplas — 10 minutos"
                      className={inputCls}
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <label className="text-xs text-slate-400">
                        Posição
                        <select
                          value={current.captionPos}
                          onChange={(e) => update({ captionPos: e.target.value as CaptionPos })}
                          className={`${inputCls} mt-1`}
                        >
                          <option value="bottom">Rodapé</option>
                          <option value="top">Topo</option>
                        </select>
                      </label>
                      <label className="text-xs text-slate-400">
                        Estilo
                        <select
                          value={current.captionStyle}
                          onChange={(e) => update({ captionStyle: e.target.value as CaptionStyle })}
                          className={`${inputCls} mt-1`}
                        >
                          <option value="dark">Escuro</option>
                          <option value="green">Verde</option>
                          <option value="light">Claro</option>
                        </select>
                      </label>
                    </div>
                  </section>
                ) : (
                  <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                    <h3 className="text-sm font-semibold text-white">
                      {current.kind === "text" ? "Conteúdo do slide" : "Slide de seção"}
                    </h3>
                    <label className="block text-xs text-slate-400">
                      Título
                      <input
                        value={current.title}
                        onChange={(e) => update({ title: e.target.value })}
                        className={`${inputCls} mt-1`}
                      />
                    </label>
                    <label className="block text-xs text-slate-400">
                      {current.kind === "text" ? "Tópicos (um por linha)" : "Subtítulo"}
                      <textarea
                        rows={current.kind === "text" ? 7 : 3}
                        value={current.body}
                        onChange={(e) => update({ body: e.target.value })}
                        className={`${inputCls} mt-1`}
                      />
                    </label>
                  </section>
                )}

                <section className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <h3 className="text-sm font-semibold text-white">Anotações do professor</h3>
                  <p className="text-xs text-slate-400">Vão para as notas do apresentador no PowerPoint.</p>
                  <textarea
                    rows={5}
                    value={current.notes}
                    onChange={(e) => update({ notes: e.target.value })}
                    placeholder="O que falar, perguntas para a turma, tempo estimado…"
                    className={inputCls}
                  />
                </section>
              </div>
            </div>
          )}
        </main>
      </div>

      {aiOpen && (
        <AiPanel slides={slides} selectedIndex={safeSel} onApply={applyAi} onClose={() => setAiOpen(false)} />
      )}
      {libOpen && <LibraryModal library={library} onClose={() => setLibOpen(false)} onAdd={addFromLibrary} />}
    </div>
  );
}

function LibraryModal({
  library,
  onClose,
  onAdd,
}: {
  library: LibrarySource[];
  onClose: () => void;
  onAdd: (src: LibrarySource, items: LibrarySlideInfo[]) => void;
}) {
  const [srcId, setSrcId] = useState<number | null>(library[0]?.id ?? null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const src = library.find((s) => s.id === srcId) ?? null;

  const toggle = (id: number) =>
    setPicked((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={onClose}>
      <div
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0c1913]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center gap-3 border-b border-white/10 p-4">
          <h2 className="text-lg font-semibold text-white">Biblioteca de slides</h2>
          <select
            value={srcId ?? ""}
            onChange={(e) => {
              setSrcId(Number(e.target.value));
              setPicked(new Set());
            }}
            className="max-w-[360px] rounded-lg border border-white/10 bg-black/30 px-3 py-1.5 text-sm text-white"
          >
            {library.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.slides.length})
              </option>
            ))}
          </select>
          <button
            className={btnCls}
            onClick={() => src && setPicked(new Set(src.slides.map((s) => s.id)))}
            disabled={!src}
          >
            Selecionar todos
          </button>
          <button className={btnCls} onClick={() => setPicked(new Set())}>
            Limpar
          </button>
          <button onClick={onClose} className="ml-auto text-slate-400 hover:text-white" aria-label="Fechar">
            ✕
          </button>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-3 overflow-y-auto p-4 md:grid-cols-4">
          {!src && <p className="col-span-full text-slate-400">Nenhum deck importado ainda.</p>}
          {src?.slides.map((l) => {
            const on = picked.has(l.id);
            const { title } = splitText(l.text);
            return (
              <button
                key={l.id}
                onClick={() => toggle(l.id)}
                className={`relative overflow-hidden rounded-lg border text-left transition ${
                  on ? "border-emerald-400 ring-2 ring-emerald-400" : "border-white/10 hover:border-white/30"
                }`}
              >
                <div className="relative aspect-video bg-[#0b1511]">
                  {l.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={mediaUrl(l.thumb)} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <div className="p-2 text-xs text-slate-300">{title || "Slide sem imagem"}</div>
                  )}
                </div>
                <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 text-xs text-white">
                  {l.position}
                </span>
                {on && (
                  <span className="absolute right-1.5 top-1.5 rounded-full bg-emerald-400 px-1.5 text-xs font-bold text-emerald-950">
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-white/10 p-4">
          <span className="text-sm text-slate-400">{picked.size} selecionado(s) · serão inseridos após o slide atual</span>
          <button
            disabled={!src || picked.size === 0}
            onClick={() => src && onAdd(src, src.slides.filter((s) => picked.has(s.id)))}
            className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300 disabled:opacity-40"
          >
            Adicionar à aula
          </button>
        </div>
      </div>
    </div>
  );
}

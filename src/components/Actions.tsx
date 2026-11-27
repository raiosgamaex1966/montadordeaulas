"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { LibrarySource } from "@/lib/types";

export function NewProjectForm({ sources }: { sources: Pick<LibrarySource, "id" | "name">[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [sourceId, setSourceId] = useState<string>(sources[0] ? String(sources[0].id) : "");
  const [busy, setBusy] = useState(false);
  const [useAi, setUseAi] = useState(true);

  async function create() {
    setBusy(true);
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, sourceId: sourceId ? Number(sourceId) : null }),
    });
    const data = (await res.json()) as { id: number };
    router.push(`/aulas/${data.id}${useAi && sourceId ? "?ia=1" : ""}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Título da nova aula"
        className="min-w-[220px] flex-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-emerald-400"
      />
      <select
        value={sourceId}
        onChange={(e) => setSourceId(e.target.value)}
        className="max-w-[320px] rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-emerald-400"
      >
        <option value="">Começar em branco</option>
        {sources.map((s) => (
          <option key={s.id} value={s.id}>
            Partir do deck: {s.name}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-2 text-sm text-slate-300">
        <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />
        ✨ Reescrever com IA ao criar
      </label>
      <button
        onClick={create}
        disabled={busy}
        className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300 disabled:opacity-40"
      >
        {busy ? "Criando…" : "Criar aula"}
      </button>
    </div>
  );
}

export function DeleteButton({
  url,
  confirmText,
  label = "Excluir",
}: {
  url: string;
  confirmText: string;
  label?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      onClick={async () => {
        if (!confirm(confirmText)) return;
        setBusy(true);
        const res = await fetch(url, { method: "DELETE" });
        if (!res.ok) {
          const d = (await res.json().catch(() => ({}))) as { error?: string };
          alert(d.error ?? "Não foi possível excluir.");
        }
        setBusy(false);
        router.refresh();
      }}
      className="text-xs text-slate-400 transition hover:text-red-400 disabled:opacity-40"
    >
      {label}
    </button>
  );
}

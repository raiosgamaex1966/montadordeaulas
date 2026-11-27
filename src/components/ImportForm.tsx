"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

const SUGGESTED = "https://docs.google.com/presentation/d/103yzzsdrIoIcCNNfFfindRri3dGAcem7/edit";

export function ImportForm({ prefill }: { prefill: boolean }) {
  const router = useRouter();
  const [url, setUrl] = useState(prefill ? SUGGESTED : "");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function send(init: RequestInit) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/sources", { method: "POST", ...init });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Falha ao importar.");
      setUrl("");
      setName("");
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao importar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <h3 className="text-base font-semibold text-white">Importar um material de aula</h3>
      <p className="mt-1 text-sm text-slate-400">
        Domine os formatos: <b>.pdf</b> (cada página vira um slide), <b>.pptx</b> (PowerPoint do computador) ou o{" "}
        <b>link de compartilhamento do Google Drive</b> (Google Slides, PDF ou PowerPoint compartilhado).
      </p>

      <div className="mt-4 grid gap-3 md:grid-cols-[1fr_220px_auto]">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Cole o link do Google Slides/Drive, ou um endereço .pdf/.pptx"
          className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-emerald-400"
        />
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome do deck (opcional)"
          className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-emerald-400"
        />
        <button
          disabled={busy || !url.trim()}
          onClick={() =>
            send({ headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url, name }) })
          }
          className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300 disabled:opacity-40"
        >
          Importar
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-400">
        <span>ou</span>
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.pptx"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const fd = new FormData();
            fd.append("file", f);
            if (name.trim()) fd.append("name", name.trim());
            void send({ body: fd });
          }}
          className="text-xs file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-white hover:file:bg-white/20"
        />
      </div>

      {busy && (
        <p className="mt-3 flex items-center gap-2 text-sm text-emerald-300">
          <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-emerald-300 border-t-transparent" />
          Importando e otimizando os slides… isso pode levar até 1 minuto.
        </p>
      )}
      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
    </div>
  );
}

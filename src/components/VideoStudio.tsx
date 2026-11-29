"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface VideoRow {
  id: number;
  name: string;
  origin: string | null;
  file: string;
  durationSec: number;
  width: number;
  height: number;
  sizeBytes: number;
  hasAudio: number;
  thumb: string | null;
}

interface Caption {
  text: string;
  segments: { start: number; end: number; text: string }[];
  provider: string | null;
}

interface Render {
  id: number;
  videoId: number | null;
  kind: string;
  status: string;
  error: string;
  file: string | null;
  durationSec: number;
  sizeBytes: number;
}

const fmtTime = (s: number) => {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
};
const fmtSize = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);

const btn =
  "rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-slate-200 transition hover:bg-white/10 disabled:opacity-30";
const input =
  "w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-emerald-400";

export function VideoStudio({
  initialVideos,
  aiConfigured,
  ttsConfigured,
  transcribeConfigured,
}: {
  initialVideos: VideoRow[];
  aiConfigured: boolean;
  ttsConfigured: boolean;
  transcribeConfigured: boolean;
}) {
  const router = useRouter();
  const [list, setList] = useState<VideoRow[]>(initialVideos);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [openId, setOpenId] = useState<number | null>(initialVideos[0]?.id ?? null);
  const [cap, setCap] = useState<Caption | null>(null);
  const [manualText, setManualText] = useState("");
  const [renders, setRenders] = useState<Render[]>([]);
  const [working, setWorking] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [level, setLevel] = useState("Ensino Médio");
  const [tone, setTone] = useState("Didático e acolhedor");
  const [instructions, setInstructions] = useState("");
  const [narration, setNarration] = useState<"ai" | "original" | "none">("ai");
  const [length, setLength] = useState<"short" | "full">("short");
  const [removeSilences, setRemoveSilences] = useState(true);
  const [trim, setTrim] = useState({ start: 0, end: 0 });
  const [framesCount, setFramesCount] = useState(8);

  const current = list.find((v) => v.id === openId) ?? null;

  useEffect(() => {
    if (openId == null) return;
    fetch(`/api/videos/${openId}/captions`)
      .then((r) => r.json())
      .then(setCap)
      .catch(() => setCap({ text: "", segments: [], provider: null }));
    fetch(`/api/videos/${openId}/render`)
      .then((r) => r.json())
      .then((d: { renders: Render[] }) => setRenders(d.renders ?? []))
      .catch(() => setRenders([]));
  }, [openId]);

  useEffect(() => {
    if (current && trim.end === 0) setTrim({ start: 0, end: current.durationSec });
  }, [current, trim.end]);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/videos", { method: "POST", body: fd });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error ?? "Falha no envio.");
      const listRes = await fetch("/api/videos");
      const ld = (await listRes.json()) as { videos: VideoRow[] };
      setList(ld.videos);
      setOpenId(ld.videos[0]?.id ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha no envio.");
    } finally {
      setBusy(false);
    }
  }

  async function importByUrl() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error ?? "Falha ao importar.");
      setUrl("");
      const listRes = await fetch("/api/videos");
      const ld = (await listRes.json()) as { videos: VideoRow[] };
      setList(ld.videos);
      setOpenId(ld.videos[0]?.id ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao importar.");
    } finally {
      setBusy(false);
    }
  }

  async function call(path: string, body?: unknown, method = "POST") {
    setWorking(path);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(path, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const d = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(d.error ?? "Falha na operação.");
      return d;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Falha na operação.";
      setError(msg);
      return null;
    } finally {
      setWorking(null);
    }
  }

  async function doRender(kind: "subtitles" | "slideshow" | "trim" | "clean_audio", extra: Record<string, unknown> = {}) {
    if (!current) return;
    const d = await call(`/api/videos/${current.id}/render`, { kind, ...extra });
    if (d) {
      setNotice("Vídeo gerado com sucesso!");
      const rd = await fetch(`/api/videos/${current.id}/render`).then((r) => r.json());
      setRenders((rd as { renders: Render[] }).renders ?? []);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <Link href="/painel" className="text-xs text-slate-500 hover:text-slate-300">
        ← Voltar ao painel
      </Link>
      <div className="mt-4 mb-2 h-1 w-12 rounded bg-emerald-400" />
      <h1 className="text-3xl font-extrabold text-white">Estúdio de Vídeos</h1>
      <p className="mt-2 max-w-3xl text-slate-400">
        Envie um vídeo, transcreva a fala, e gere um vídeo novo — igual ao original ou modificado pela IA, com roteiro
        reescrito e narração. Também dá para queimar legendas, cortar trechos e aproveitar frames como slides.
      </p>

      {/* envio */}
      <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <div className="grid gap-3 md:grid-cols-[auto_1fr_auto] md:items-center">
          <label className="cursor-pointer rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-950 hover:bg-emerald-300">
            {busy ? "Enviando…" : "Enviar vídeo do computador"}
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/x-matroska,.mp4,.webm,.mov,.m4v,.mkv"
              className="hidden"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
              }}
            />
          </label>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="ou cole uma URL direta de vídeo (.mp4 / .webm)"
            className={input}
          />
          <button onClick={importByUrl} disabled={busy || !url.trim()} className={btn}>
            Importar URL
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          MP4, WebM, MOV ou MKV até 400 MB. Para vídeos do Google Drive, use o link de download direto do arquivo.
        </p>
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      </div>

      {/* lista */}
      {list.length === 0 ? (
        <p className="mt-8 text-sm text-slate-500">Nenhum vídeo enviado ainda.</p>
      ) : (
        <div className="mt-8 grid gap-5 lg:grid-cols-[280px_1fr]">
          <aside className="space-y-3">
            {list.map((v) => (
              <button
                key={v.id}
                onClick={() => setOpenId(v.id)}
                className={`flex w-full gap-3 rounded-xl p-2 text-left transition ${
                  v.id === openId ? "bg-emerald-400/15 ring-1 ring-emerald-400" : "bg-white/[0.03] hover:bg-white/[0.06]"
                }`}
              >
                <div className="aspect-video w-24 shrink-0 overflow-hidden rounded-md bg-black/50">
                  {v.thumb && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/media/${v.thumb}`} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">{v.name}</p>
                  <p className="text-xs text-slate-500">
                    {fmtTime(v.durationSec)} · {v.width}×{v.height} · {fmtSize(v.sizeBytes)}
                  </p>
                </div>
              </button>
            ))}
          </aside>

          {current && (
            <div className="space-y-5">
              {/* player */}
              <div className="overflow-hidden rounded-xl border border-white/10 bg-black">
                <video controls className="aspect-video w-full" src={`/api/media/${current.file}`} preload="metadata" />
              </div>

              {/* transcrição */}
              <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-semibold text-white">1. Fala do vídeo (transcrição)</h2>
                  <span className="text-xs text-slate-500">
                    {cap?.provider ? `origem: ${cap.provider}` : "não transcrito"}
                  </span>
                </div>
                {cap?.text ? (
                  <p className="mt-3 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-black/30 p-3 text-sm text-slate-300">
                    {cap.text}
                  </p>
                ) : (
                  <p className="mt-3 text-sm text-slate-500">
                    Sem transcrição. A IA usa a fala do vídeo para gerar legendas e o roteiro novo.
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    className={btn}
                    disabled={working === `/api/videos/${current.id}/captions`}
                    onClick={async () => {
                      const d = await call(`/api/videos/${current.id}/captions`);
                      if (d) {
                        const c = await fetch(`/api/videos/${current.id}/captions`).then((r) => r.json());
                        setCap(c as Caption);
                        setNotice("Transcrição concluída!");
                      }
                    }}
                  >
                    {working === `/api/videos/${current.id}/captions` ? "Transcrevendo…" : "🎙️ Transcrever com IA"}
                  </button>
                  {cap?.text && (
                    <button
                      className={btn}
                      disabled={working !== null}
                      onClick={async () => {
                        const d = await call(`/api/videos/${current.id}/captions`, undefined, "DELETE");
                        if (d) {
                          setCap({ text: "", segments: [], provider: null });
                          setManualText("");
                          setNotice("Transcrição apagada!");
                        }
                      }}
                    >
                      🗑️ Apagar transcrição
                    </button>
                  )}
                  <details className="w-full">
                    <summary className="cursor-pointer text-sm text-slate-400">ou colar legendas manualmente</summary>
                    <textarea
                      rows={4}
                      value={manualText}
                      onChange={(e) => setManualText(e.target.value)}
                      placeholder="Cole aqui o texto falado no vídeo (pode ser por parágrafo)."
                      className={`${input} mt-2`}
                    />
                    <button
                      className={`${btn} mt-2`}
                      disabled={!manualText.trim()}
                      onClick={async () => {
                        const d = await call(`/api/videos/${current.id}/captions`, { text: manualText }, "PUT");
                        if (d) {
                          const c = await fetch(`/api/videos/${current.id}/captions`).then((r) => r.json());
                          setCap(c as Caption);
                          setNotice("Legendas salvas!");
                        }
                      }}
                    >
                      Salvar legendas
                    </button>
                  </details>
                </div>
                {!transcribeConfigured && (
                  <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/5 p-2 text-xs text-amber-200">
                    Transcrição automática exige OPENAI_API_KEY ou GEMINI_API_KEY. Sem chave, cole as legendas
                    manualmente — o restante funciona normalmente.
                  </p>
                )}
              </section>

              {/* gerar vídeo novo */}
              <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                <h2 className="font-semibold text-white">2. Gerar vídeo novo</h2>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <button
                    onClick={() => doRender("slideshow", { mode: "same", narration: "original" })}
                    disabled={working !== null || !cap?.text}
                    className="rounded-xl border border-white/10 bg-white/5 p-4 text-left transition hover:bg-white/10 disabled:opacity-40"
                  >
                    <p className="font-semibold text-white">🎞️ Deixar igual ao original</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Monta um vídeo novo com cenas do próprio conteúdo, narração original e visual limpo. Precisa de
                      transcrição.
                    </p>
                  </button>
                  <button
                    onClick={() => doRender("slideshow", { mode: "modified", narration, level, tone, instructions, length })}
                    disabled={working !== null || !cap?.text || !aiConfigured}
                    className="rounded-xl border border-emerald-400/40 bg-emerald-400/10 p-4 text-left transition hover:bg-emerald-400/20 disabled:opacity-40"
                  >
                    <p className="font-semibold text-emerald-200">✨ Modificar com IA</p>
                    <p className="mt-1 text-xs text-slate-400">
                      A IA reescreve o roteiro em cenas novas, no nível e no tom da sua turma, e narra com voz
                      sintética (se houver chave de TTS).
                    </p>
                  </button>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="text-xs text-slate-400">
                    Nível da turma
                    <select value={level} onChange={(e) => setLevel(e.target.value)} className={`${input} mt-1`}>
                      {["Ensino Fundamental I (6 a 10 anos)", "Ensino Fundamental II (11 a 14 anos)", "Ensino Médio", "Curso técnico ou Superior"].map(
                        (l) => (
                          <option key={l}>{l}</option>
                        ),
                      )}
                    </select>
                  </label>
                  <label className="text-xs text-slate-400">
                    Tom da explicação
                    <select value={tone} onChange={(e) => setTone(e.target.value)} className={`${input} mt-1`}>
                      {["Didático e acolhedor", "Direto e objetivo", "Descontraído, com exemplos do dia a dia", "Formal"].map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-slate-400">
                    Narração do vídeo novo
                    <select value={narration} onChange={(e) => setNarration(e.target.value as typeof narration)} className={`${input} mt-1`}>
                      <option value="ai">Voz sintética da IA {ttsConfigured ? "" : "(precisa de chave)"}</option>
                      <option value="original">Áudio original do vídeo</option>
                      <option value="none">Sem áudio (silencioso)</option>
                    </select>
                  </label>
                  <label className="text-xs text-slate-400">
                    Duração do vídeo novo
                    <select value={length} onChange={(e) => setLength(e.target.value as typeof length)} className={`${input} mt-1`}>
                      <option value="short">Resumo curto (1–2 min)</option>
                      <option value="full">Aula detalhada (próxima do original)</option>
                    </select>
                  </label>
                  <label className="text-xs text-slate-400">
                    Instruções extras
                    <input
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="Ex.: foque em exemplos de mercado de trabalho"
                      className={`${input} mt-1`}
                    />
                  </label>
                </div>

                {working?.endsWith("/render") && (
                  <p className="mt-3 rounded-lg border border-emerald-400/30 bg-emerald-400/10 p-2.5 text-xs text-emerald-200">
                    ⏳ Gerando vídeo... isso pode levar de 1 a 3 minutos. Aguarde sem fechar esta aba.
                  </p>
                )}

                {!aiConfigured && (
                  <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/5 p-2 text-xs text-amber-200">
                    Para modificar o roteiro com IA é preciso configurar ANTHROPIC_API_KEY, OPENAI_API_KEY ou
                    GEMINI_API_KEY. Enquanto isso, use “Deixar igual ao original”.
                  </p>
                )}
              </section>

              {/* outras ferramentas */}
              <section className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                  <h3 className="font-semibold text-white">Legendas queimadas</h3>
                  <p className="mt-1 text-xs text-slate-400">Grava a transcrição como legenda no próprio vídeo.</p>
                  <button
                    className={`${btn} mt-3`}
                    disabled={working !== null || !cap?.segments?.length}
                    onClick={() => doRender("subtitles")}
                  >
                    Gerar vídeo com legendas
                  </button>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                  <h3 className="font-semibold text-white">Cortar trecho</h3>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <label className="text-xs text-slate-400">
                      Início (s)
                      <input
                        type="number"
                        min={0}
                        max={current.durationSec}
                        value={trim.start}
                        onChange={(e) => setTrim({ ...trim, start: Number(e.target.value) })}
                        className={`${input} mt-1`}
                      />
                    </label>
                    <label className="text-xs text-slate-400">
                      Fim (s)
                      <input
                        type="number"
                        min={1}
                        max={current.durationSec}
                        value={trim.end}
                        onChange={(e) => setTrim({ ...trim, end: Number(e.target.value) })}
                        className={`${input} mt-1`}
                      />
                    </label>
                  </div>
                  <button className={`${btn} mt-3`} disabled={working !== null} onClick={() => doRender("trim", trim)}>
                    Gerar vídeo cortado
                  </button>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5 md:col-span-2">
                  <h3 className="font-semibold text-white">🧹 Limpar áudio do vídeo original</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Mantém você e o vídeo original, remove chiados/ruídos de fundo, normaliza o volume da voz e pode cortar pausas longas.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-4">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={removeSilences}
                        onChange={(e) => setRemoveSilences(e.target.checked)}
                        className="accent-emerald-400"
                      />
                      Cortar pausas/silêncios longos (&gt; 1s)
                    </label>
                    <button
                      className={btn}
                      disabled={working !== null || !current.hasAudio}
                      onClick={() => doRender("clean_audio", { removeSilences })}
                    >
                      🧹 Gerar vídeo com áudio limpo
                    </button>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5 md:col-span-2">
                  <h3 className="font-semibold text-white">Aproveitar imagens do vídeo como slides</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Extrai frames e os coloca na biblioteca de slides, para usar no editor de aulas.
                  </p>
                  <div className="mt-3 flex flex-wrap items-end gap-3">
                    <label className="text-xs text-slate-400">
                      Quantidade
                      <input
                        type="number"
                        min={2}
                        max={30}
                        value={framesCount}
                        onChange={(e) => setFramesCount(Number(e.target.value))}
                        className={`${input} mt-1 w-24`}
                      />
                    </label>
                    <button
                      className={btn}
                      disabled={working !== null}
                      onClick={async () => {
                        const d = await call(`/api/videos/${current.id}/frames`, { count: framesCount });
                        if (d) setNotice("Frames enviados para a biblioteca de slides!");
                      }}
                    >
                      🖼️ Extrair e enviar para a biblioteca
                    </button>
                    <Link href="/painel" className="text-sm text-emerald-300 hover:text-emerald-200">
                      Ver biblioteca →
                    </Link>
                  </div>
                </div>
              </section>

              {/* renders */}
              {renders.length > 0 && (
                <section className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                  <h2 className="font-semibold text-white">Vídeos gerados</h2>
                  <div className="mt-3 space-y-3">
                    {renders.map((r) => (
                      <div key={r.id} className="rounded-lg border border-white/10 bg-black/20 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm text-white">
                            {r.kind === "subtitles"
                              ? "🎬 Com legendas"
                              : r.kind === "trim"
                                ? "✂️ Cortado"
                                : r.kind === "clean_audio"
                                  ? "🧹 Áudio limpo"
                                  : "🎞️ Vídeo novo"}{" "}
                            ·{" "}
                            {r.status === "done" ? (
                              <span className="text-emerald-300">pronto</span>
                            ) : r.status === "error" ? (
                              <span className="text-red-400">erro</span>
                            ) : (
                              "processando"
                            )}
                          </p>
                          <div className="flex items-center gap-3">
                            {r.status === "done" && (
                              <>
                                <a href={`/api/renders/${r.id}`} className="text-xs text-slate-300 hover:text-white">
                                  Assistir
                                </a>
                                <a
                                  href={`/api/renders/${r.id}?download=1`}
                                  className="rounded-lg bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-300"
                                >
                                  ⬇ Baixar MP4
                                </a>
                              </>
                            )}
                            <button
                              className="text-xs text-slate-500 hover:text-red-400"
                              onClick={async () => {
                                await fetch(`/api/renders/${r.id}`, { method: "DELETE" });
                                setRenders((prev) => prev.filter((x) => x.id !== r.id));
                              }}
                            >
                              excluir
                            </button>
                          </div>
                        </div>
                        {r.error && <p className="mt-2 text-xs text-red-400">{r.error}</p>}
                        {r.status === "done" && (
                          <video controls className="mt-3 aspect-video w-full rounded-md bg-black" src={`/api/renders/${r.id}`} preload="metadata" />
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {notice && <p className="text-sm text-emerald-300">{notice}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

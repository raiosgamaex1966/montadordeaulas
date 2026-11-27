"use client";

import { useEffect, useRef, useState } from "react";
import type { EditorSlide } from "@/lib/types";

export interface AiResult {
  title: string;
  body: string;
  notes: string;
}

interface ApiResult {
  keepOriginal: boolean;
  title: string;
  bullets: string[];
  notes: string;
  error?: string;
}

const LEVELS = [
  "Ensino Fundamental I (6 a 10 anos)",
  "Ensino Fundamental II (11 a 14 anos)",
  "Ensino Médio",
  "Curso técnico ou Superior",
  "Manter o nível original",
];
const TONES = [
  "Didático e acolhedor",
  "Direto e objetivo",
  "Descontraído, com exemplos do dia a dia",
  "Formal",
];

const selectCls =
  "mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-emerald-400";

export function AiPanel({
  slides,
  selectedIndex,
  onApply,
  onClose,
}: {
  slides: EditorSlide[];
  selectedIndex: number;
  onApply: (key: string, r: AiResult) => void;
  onClose: () => void;
}) {
  const [info, setInfo] = useState<{ configured: boolean; provider: string | null; model: string | null } | null>(null);
  const [scope, setScope] = useState<"current" | "all">("all");
  const [level, setLevel] = useState(LEVELS[2]);
  const [tone, setTone] = useState(TONES[0]);
  const [question, setQuestion] = useState(true);
  const [example, setExample] = useState(false);
  const [extra, setExtra] = useState("");
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [kept, setKept] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const cancel = useRef(false);

  useEffect(() => {
    fetch("/api/ai/status")
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => setInfo({ configured: false, provider: null, model: null }));
  }, []);

  async function run() {
    const targets = scope === "current" ? [slides[selectedIndex]] : slides;
    const queue = targets
      .map((s) => ({ s, number: slides.findIndex((x) => x.key === s.key) + 1 }))
      .filter((t) => t.s);
    cancel.current = false;
    setRunning(true);
    setFinished(false);
    setDone(0);
    setKept(0);
    setErrors([]);
    setTotal(queue.length);

    const instructions = [
      question ? "Inclua, como último tópico, uma pergunta curta para a turma refletir." : "",
      example ? "Inclua um exemplo prático do cotidiano." : "",
      extra,
    ]
      .filter(Boolean)
      .join(" ");

    let next = 0;
    const worker = async () => {
      while (!cancel.current) {
        const idx = next++;
        if (idx >= queue.length) return;
        const { s, number } = queue[idx];
        try {
          const res = await fetch("/api/ai/rewrite", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              libSlideId: s.libSlideId,
              currentText: s.kind === "image" ? "" : `${s.title}\n${s.body}`,
              level,
              tone,
              instructions,
              slideNumber: number,
              total: slides.length,
            }),
          });
          const data = (await res.json()) as ApiResult;
          if (!res.ok) throw new Error(data.error ?? "Falha na IA.");
          if (data.keepOriginal || (!data.title && data.bullets.length === 0)) {
            setKept((k) => k + 1);
          } else {
            onApply(s.key, { title: data.title, body: data.bullets.join("\n"), notes: data.notes });
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Falha na IA.";
          setErrors((prev) => [...prev, `Slide ${number}: ${msg}`]);
          // erro de configuração/limite: interrompe a fila
          if (/configurad|Limite|api[ _-]?key|authentication|credit/i.test(msg)) cancel.current = true;
        }
        setDone((d) => d + 1);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setRunning(false);
    setFinished(true);
  }

  const pct = total ? Math.round((done / total) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={() => !running && onClose()}>
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#0c1913] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white">✨ Reescrever com IA</h2>
            <p className="mt-1 text-sm text-slate-400">
              A IA lê a imagem de cada slide, entende o conteúdo e cria uma versão nova, com outras palavras, e um
              roteiro para você. O resultado vira um slide editável.
            </p>
          </div>
          <button onClick={onClose} disabled={running} className="text-slate-400 hover:text-white disabled:opacity-30">
            ✕
          </button>
        </div>

        {info && !info.configured && (
          <div className="mt-4 rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">
            <b>IA ainda não configurada.</b> Cadastre a variável de ambiente <code>ANTHROPIC_API_KEY</code> (Claude,
            recomendado) ou <code>GEMINI_API_KEY</code> (Google) e reinicie o app.
          </div>
        )}
        {info?.configured && (
          <p className="mt-3 text-xs text-slate-500">
            Motor: {info.provider === "anthropic" ? "Claude (Anthropic)" : "Gemini (Google)"} · modelo {info.model}
          </p>
        )}

        <div className="mt-5 space-y-4">
          <fieldset className="grid grid-cols-2 gap-3">
            {(
              [
                ["all", `Aula inteira (${slides.length} slides)`],
                ["current", `Só o slide ${selectedIndex + 1}`],
              ] as const
            ).map(([v, label]) => (
              <label
                key={v}
                className={`cursor-pointer rounded-lg border p-3 text-sm ${
                  scope === v ? "border-emerald-400 bg-emerald-400/10 text-white" : "border-white/10 text-slate-300"
                }`}
              >
                <input type="radio" className="mr-2" checked={scope === v} onChange={() => setScope(v)} />
                {label}
              </label>
            ))}
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-slate-400">
              Nível da turma
              <select value={level} onChange={(e) => setLevel(e.target.value)} className={selectCls}>
                {LEVELS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-400">
              Tom da explicação
              <select value={tone} onChange={(e) => setTone(e.target.value)} className={selectCls}>
                {TONES.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap gap-5 text-sm text-slate-300">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={question} onChange={(e) => setQuestion(e.target.checked)} />
              Pergunta para a turma em cada slide
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={example} onChange={(e) => setExample(e.target.checked)} />
              Exemplo prático do dia a dia
            </label>
          </div>

          <label className="block text-xs text-slate-400">
            Instruções extras (opcional)
            <textarea
              rows={2}
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              placeholder="Ex.: use analogias com receitas de bolo; evite termos em inglês; turma do noturno…"
              className={selectCls}
            />
          </label>
        </div>

        {(running || finished) && (
          <div className="mt-5">
            <div className="h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-emerald-400 transition-all" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-2 text-sm text-slate-300">
              {running ? "Reescrevendo…" : "Concluído."} {done}/{total} slides
              {kept > 0 && ` · ${kept} mantido(s) como original (ex.: direitos autorais)`}
            </p>
            {errors.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs text-red-400">
                {errors.slice(0, 4).map((e) => (
                  <li key={e}>{e}</li>
                ))}
                {errors.length > 4 && <li>… e mais {errors.length - 4} erro(s)</li>}
              </ul>
            )}
            {finished && errors.length === 0 && (
              <p className="mt-2 text-sm text-emerald-300">
                Revise os slides na lista. Em qualquer um deles você pode editar o texto ou restaurar o original.
              </p>
            )}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          {running ? (
            <button
              onClick={() => (cancel.current = true)}
              className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-200 hover:bg-white/10"
            >
              Parar
            </button>
          ) : (
            <>
              <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-slate-300 hover:text-white">
                {finished ? "Fechar" : "Cancelar"}
              </button>
              <button
                onClick={run}
                disabled={!info?.configured}
                className="rounded-lg bg-emerald-400 px-5 py-2 text-sm font-semibold text-emerald-950 hover:bg-emerald-300 disabled:opacity-40"
              >
                ✨ {finished ? "Gerar novamente" : "Reescrever agora"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

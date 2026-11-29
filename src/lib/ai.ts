export type Provider = "anthropic" | "gemini" | "openrouter";

export interface AiConfig {
  provider: Provider;
  key: string;
  model: string;
}

export interface RewriteInput {
  imageBase64: string | null;
  currentText: string;
  level: string;
  tone: string;
  instructions: string;
  slideNumber: number;
  total: number;
}

export interface RewriteOutput {
  keepOriginal: boolean;
  title: string;
  bullets: string[];
  notes: string;
}

/**
 * Lê a configuração de IA das variáveis de ambiente.
 *  - ANTHROPIC_API_KEY  → Claude (padrão recomendado, modelo claude-sonnet-5-5)
 *  - GEMINI_API_KEY     → Google Gemini (alternativa mais econômica)
 *  - AI_PROVIDER        → força "anthropic" ou "gemini" se houver as duas chaves
 *  - AI_MODEL           → troca o modelo (ex.: claude-opus-5-5, claude-haiku-5-5)
 */
export function aiConfig(): AiConfig | null {
  const anthropic = process.env.ANTHROPIC_API_KEY;
  const gemini = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const openrouter = process.env.OPENROUTER_API_KEY;
  const forced = process.env.AI_PROVIDER as Provider | undefined;
  const provider: Provider | null =
    forced === "openrouter" && openrouter
      ? "openrouter"
      : forced === "gemini" && gemini
        ? "gemini"
        : forced === "anthropic" && anthropic
          ? "anthropic"
          : anthropic
            ? "anthropic"
            : gemini
              ? "gemini"
              : openrouter
                ? "openrouter"
                : null;
  if (!provider) return null;
  const model =
    provider === "openrouter"
      ? process.env.OPENROUTER_MODEL || "google/gemini-2.5-flash"
      : process.env.AI_MODEL || (provider === "anthropic" ? "claude-sonnet-5-5" : "gemini-3.8-flash");
  const key = provider === "anthropic" ? anthropic! : provider === "openrouter" ? openrouter! : gemini!;
  return { provider, key, model };
}

const GEMINI_FALLBACK_MODELS = ["gemini-3.8-flash", "gemini-flash-latest", "gemini-3-flash-preview"];

async function callGeminiWithFallback(key: string, primaryModel: string, body: Record<string, unknown>): Promise<string> {
  const models = Array.from(new Set([primaryModel, ...GEMINI_FALLBACK_MODELS]));
  let lastErr = "Erro na API do Gemini.";
  for (const model of models) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      error?: { message?: string };
    };
    if (res.ok) {
      return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    }
    lastErr = data.error?.message ?? `Erro ${res.status} na API do Gemini.`;
    const retryable = res.status === 503 || res.status === 429 || res.status === 404 || /high demand|unavailable|not found/i.test(lastErr);
    if (!retryable) throw new Error(lastErr);
  }
  throw new Error(lastErr);
}

async function callOpenRouter(key: string, model: string, system: string, userContent: unknown): Promise<string> {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: userContent },
      ],
    }),
  });
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(data.error?.message ?? `Erro ${res.status} na API do OpenRouter.`);
  return data.choices?.[0]?.message?.content ?? "";
}

const SYSTEM = `Você é um designer instrucional e professor experiente, especialista em criar slides claros para sala de aula, em português do Brasil.

Você receberá a IMAGEM de um slide de uma aula pronta (e, às vezes, um texto). Sua tarefa:
1. Leia todo o conteúdo do slide (títulos, textos, código, fluxogramas, tabelas, exemplos).
2. Reescreva o slide com NOVAS palavras e uma nova estrutura de tópicos — não copie frases literais do original — preservando o conteúdo conceitual e corrigindo qualquer imprecisão.
3. Adapte ao nível, ao tom e às instruções pedidas.
4. Escreva também um roteiro curto para o professor (2 a 4 frases: o que falar, como introduzir, uma dica de condução).

Regras:
- "title": até 70 caracteres.
- "bullets": de 3 a 6 itens, cada um com até 110 caracteres, frases objetivas. Se o slide mostra código ou fluxograma, descreva a ideia em palavras e inclua o trecho essencial como item curto.
- Se o slide for sobre direitos autorais, licença de uso, termos legais ou créditos, responda keepOriginal=true (os demais campos podem ficar vazios).
- Responda SOMENTE com um objeto JSON válido, sem markdown, neste formato exato:
{"keepOriginal": false, "title": "...", "bullets": ["...", "..."], "notes": "..."}`;

function userPrompt(i: RewriteInput) {
  return [
    `Slide ${i.slideNumber} de ${i.total}.`,
    `Nível do público: ${i.level}.`,
    `Tom: ${i.tone}.`,
    i.instructions.trim() ? `Instruções extras do professor: ${i.instructions.trim()}` : "",
    i.currentText.trim() ? `Texto atual do slide:\n${i.currentText.trim()}` : "",
    i.imageBase64 ? "A imagem do slide está anexada." : "Não há imagem; use apenas o texto acima.",
  ]
    .filter(Boolean)
    .join("\n");
}

function parseOutput(raw: string): RewriteOutput {
  const m = /\{[\s\S]*\}/.exec(raw);
  if (!m) throw new Error("A IA não retornou um resultado válido. Tente novamente.");
  const j = JSON.parse(m[0]) as Partial<RewriteOutput>;
  return {
    keepOriginal: !!j.keepOriginal,
    title: String(j.title ?? "").trim(),
    bullets: Array.isArray(j.bullets) ? j.bullets.map((b) => String(b).trim()).filter(Boolean).slice(0, 8) : [],
    notes: String(j.notes ?? "").trim(),
  };
}

export async function rewriteSlide(cfg: AiConfig, input: RewriteInput): Promise<RewriteOutput> {
  let raw = "";

  if (cfg.provider === "anthropic") {
    const content: unknown[] = [];
    if (input.imageBase64) {
      content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: input.imageBase64 } });
    }
    content.push({ type: "text", text: userPrompt(input) });
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": cfg.key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: 1500,
        system: SYSTEM,
        messages: [{ role: "user", content }],
      }),
    });
    const data = (await res.json()) as { content?: { type: string; text?: string }[]; error?: { message?: string } };
    if (!res.ok) throw new Error(data.error?.message ?? `Erro ${res.status} na API da Anthropic.`);
    raw = data.content?.find((c) => c.type === "text")?.text ?? "";
  } else if (cfg.provider === "openrouter") {
    const content: unknown[] = [];
    if (input.imageBase64) {
      content.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${input.imageBase64}` } });
    }
    content.push({ type: "text", text: userPrompt(input) });
    raw = await callOpenRouter(cfg.key, cfg.model, SYSTEM, content);
  } else {
    const parts: unknown[] = [];
    if (input.imageBase64) parts.push({ inline_data: { mime_type: "image/jpeg", data: input.imageBase64 } });
    parts.push({ text: userPrompt(input) });
    raw = await callGeminiWithFallback(cfg.key, cfg.model, {
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: "user", parts }],
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: 1500 },
    });
  }

  return parseOutput(raw);
}

export interface ScriptScene {
  title: string;
  narration: string;
  imageSlideId: number | null;
}

/**
 * Transforma a transcrição de um vídeo em um NOVO roteiro, dividido em cenas.
 * Retorna JSON com cenas contendo título, narração e o slide da biblioteca (opcional).
 */
export async function writeVideoScript(
  cfg: AiConfig,
  input: { transcript: string; level: string; tone: string; instructions: string; keepSame: boolean; slideIds: number[]; length?: "short" | "full" },
): Promise<ScriptScene[]> {
  const isFull = input.length === "full";
  const mode = input.keepSame
    ? "MANTER o conteúdo e a ordem: apenas corrija erros de fala, rodeios e repetições, deixando o texto pronto para ser narrado."
    : "REESCREVA o conteúdo com outras palavras, melhorando clareza e didática. Mantenha os pontos essenciais, mas não copie frases literais.";

  const lengthRules = isFull
    ? `- Divida em 10 a 24 cenas detalhadas, na ordem lógica do conteúdo.
- Cada cena tem "title" (até 60 caracteres, para aparecer na tela) e "narration" (3 a 6 frases, o que será falado).
- Total de narração deve ficar entre 450 e 1000 palavras, cobrindo todas as explicações, exemplos e detalhes importantes da aula sem resumir demais.`
    : `- Divida em 4 a 12 cenas curtas, na ordem lógica do conteúdo.
- Cada cena tem "title" (até 60 caracteres, para aparecer na tela) e "narration" (2 a 4 frases, o que será falado).
- Total de narração deve ficar entre 60 e 200 palavras, adequado para um vídeo curto.
- Se o vídeo de origem parecer longo demais, faça uma versão resumida e didática.`;

  const system = `Você é roteirista de vídeos educacionais, especialista em aulas, em português do Brasil.
Você receberá a transcrição de um vídeo de aula e transformará em um NOVO roteiro, dividido em cenas.
${mode}
Adapte ao nível "${input.level}" e ao tom "${input.tone}".
${input.instructions.trim() ? `Instruções extras do professor: ${input.instructions.trim()}` : ""}

Regras:
${lengthRules}
- Responda SOMENTE com JSON válido, sem markdown, neste formato exato:
{"scenes":[{"title":"...","narration":"..."}]}`;

  let raw = "";
  const userText = `Transcrição do vídeo de origem:\n\n${input.transcript.slice(0, isFull ? 24000 : 12000)}`;
  const maxTokens = isFull ? 6000 : 2500;

  if (cfg.provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": cfg.key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: maxTokens,
        system,
        messages: [{ role: "user", content: userText }],
      }),
    });
    const data = (await res.json()) as { content?: { type: string; text?: string }[]; error?: { message?: string } };
    if (!res.ok) throw new Error(data.error?.message ?? `Erro ${res.status} na API da Anthropic.`);
    raw = data.content?.find((c) => c.type === "text")?.text ?? "";
  } else if (cfg.provider === "openrouter") {
    raw = await callOpenRouter(cfg.key, cfg.model, system, userText);
  } else {
    raw = await callGeminiWithFallback(cfg.key, cfg.model, {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: userText }] }],
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: maxTokens },
    });
  }

  const m = /\{[\s\S]*\}/.exec(raw);
  if (!m) throw new Error("A IA não retornou o roteiro. Tente novamente.");
  const j = JSON.parse(m[0]) as { scenes?: { title?: string; narration?: string; imageSlideId?: number }[] };
  const scenes = (j.scenes ?? [])
    .map((s) => ({
      title: String(s.title ?? "").trim().slice(0, 90),
      narration: String(s.narration ?? "").trim(),
      imageSlideId: typeof s.imageSlideId === "number" ? s.imageSlideId : null,
    }))
    .filter((s) => s.narration.length > 0);
  if (scenes.length === 0) throw new Error("O roteiro gerado ficou vazio. Tente novamente.");
  return scenes.slice(0, isFull ? 24 : 12);
}

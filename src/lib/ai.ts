export type Provider = "anthropic" | "gemini";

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
  const forced = process.env.AI_PROVIDER as Provider | undefined;
  const provider: Provider | null =
    forced === "gemini" && gemini ? "gemini" : forced === "anthropic" && anthropic ? "anthropic" : anthropic ? "anthropic" : gemini ? "gemini" : null;
  if (!provider) return null;
  const model =
    process.env.AI_MODEL || (provider === "anthropic" ? "claude-sonnet-5-5" : "gemini-2.5-flash");
  return { provider, key: provider === "anthropic" ? anthropic! : gemini!, model };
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
  } else {
    const parts: unknown[] = [];
    if (input.imageBase64) parts.push({ inline_data: { mime_type: "image/jpeg", data: input.imageBase64 } });
    parts.push({ text: userPrompt(input) });
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": cfg.key, "content-type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: "user", parts }],
        generationConfig: { responseMimeType: "application/json", maxOutputTokens: 1500 },
      }),
    });
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      error?: { message?: string };
    };
    if (!res.ok) throw new Error(data.error?.message ?? `Erro ${res.status} na API do Gemini.`);
    raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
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
  input: { transcript: string; level: string; tone: string; instructions: string; keepSame: boolean; slideIds: number[] },
): Promise<ScriptScene[]> {
  const mode = input.keepSame
    ? "MANTER o conteúdo e a ordem: apenas corrija erros de fala, rodeios e repetições, deixando o texto pronto para ser narrado."
    : "REESCREVA o conteúdo com outras palavras, melhorando clareza e didática. Mantenha os pontos essenciais, mas não copie frases literais.";

  const system = `Você é roteirista de vídeos educacionais, especialista em aulas, em português do Brasil.
Você receberá a transcrição de um vídeo de aula e transformará em um NOVO roteiro, dividido em cenas.
${mode}
Adapte ao nível "${input.level}" e ao tom "${input.tone}".
${input.instructions.trim() ? `Instruções extras do professor: ${input.instructions.trim()}` : ""}

Regras:
- Divida em 4 a 12 cenas curtas, na ordem lógica do conteúdo.
- Cada cena tem "title" (até 60 caracteres, para aparecer na tela) e "narration" (2 a 4 frases, o que será falado).
- Total de narração deve ficar entre 60 e 200 palavras, adequado para um vídeo curto.
- Se o vídeo de origem parecer longo demais, faça uma versão resumida e didática.
- Responda SOMENTE com JSON válido, sem markdown, neste formato exato:
{"scenes":[{"title":"...","narration":"..."}]}`;

  let raw = "";
  const userText = `Transcrição do vídeo de origem:\n\n${input.transcript.slice(0, 12000)}`;

  if (cfg.provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": cfg.key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: 2500,
        system,
        messages: [{ role: "user", content: userText }],
      }),
    });
    const data = (await res.json()) as { content?: { type: string; text?: string }[]; error?: { message?: string } };
    if (!res.ok) throw new Error(data.error?.message ?? `Erro ${res.status} na API da Anthropic.`);
    raw = data.content?.find((c) => c.type === "text")?.text ?? "";
  } else {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": cfg.key, "content-type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: userText }] }],
        generationConfig: { responseMimeType: "application/json", maxOutputTokens: 2500 },
      }),
    });
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      error?: { message?: string };
    };
    if (!res.ok) throw new Error(data.error?.message ?? `Erro ${res.status} na API do Gemini.`);
    raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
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
  return scenes.slice(0, 12);
}

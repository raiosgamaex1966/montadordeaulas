import Link from "next/link";
import type { ReactNode } from "react";
import { SlidePreview } from "@/components/SlidePreview";
import { listLibrary } from "@/lib/data";
import { SITE } from "@/lib/site";
import { mediaUrl } from "@/lib/types";

export const dynamic = "force-dynamic";

const STEPS = [
  {
    t: "Importe a aula pronta",
    d: "Cole o link do Google Drive ou do Google Slides (compartilhado com “qualquer pessoa com o link”) ou envie um arquivo .pdf ou .pptx. O Montador lê cada página ou slide, otimiza as imagens e guarda tudo na sua biblioteca. Você pode importar quantos materiais quiser.",
  },
  {
    t: "Crie a sua aula",
    d: "Comece em branco ou partindo de um deck inteiro. Sua aula é uma cópia independente: nada que você fizer altera o material original.",
  },
  {
    t: "Reescreva com inteligência artificial",
    d: "A IA enxerga a imagem de cada slide, entende o conteúdo (textos, código, fluxogramas) e escreve uma versão nova, com outras palavras, no nível e no tom que você escolher, além de um roteiro para você falar.",
  },
  {
    t: "Ajuste do seu jeito",
    d: "Reordene arrastando, remova, duplique, edite qualquer texto, adicione slides de texto ou de seção, misture slides de decks diferentes e escreva anotações do professor.",
  },
  {
    t: "Baixe o PowerPoint",
    d: "Com um clique você baixa um arquivo .pptx em 16:9, pronto para apresentar no PowerPoint ou abrir no Google Slides, com as anotações nas notas do apresentador.",
  },
];

const FEATURES: { icon: string; t: string; d: string }[] = [
  { icon: "🔗", t: "Importa PDF, PowerPoint e links do Google Drive", d: "Por link ou upload. O .pdf vira um slide por página. Decks de qualquer tamanho viram uma biblioteca organizada e leve." },
  { icon: "✨", t: "Reescrita com IA", d: "Slide a slide ou a aula inteira de uma vez, com barra de progresso. Você revisa tudo antes de baixar." },
  { icon: "🎯", t: "Nível e tom da turma", d: "Fundamental I e II, Médio, Técnico/Superior. Didático, direto, descontraído ou formal." },
  { icon: "🗣️", t: "Roteiro do professor", d: "A IA sugere o que falar em cada slide, e isso vai para as notas do apresentador do PowerPoint." },
  { icon: "❓", t: "Pergunta e exemplo prático", d: "Peça um questionamento para a turma e/ou um exemplo do cotidiano em cada slide." },
  { icon: "↕️", t: "Arrastar e reordenar", d: "Monte a sequência ideal com drag-and-drop, botões de subir/descer e duplicação." },
  { icon: "🧩", t: "Misture decks", d: "Pegue os melhores slides de aulas diferentes e junte em uma só, pela biblioteca." },
  { icon: "🏷️", t: "Faixas de texto sobre o slide", d: "Avisos como “Atividade em duplas — 10 min” no topo ou no rodapé, em 3 estilos." },
  { icon: "➕", t: "Slides novos", d: "Slides de texto e de seção no mesmo visual escuro e verde, editáveis a qualquer momento." },
  { icon: "↺", t: "Restaurar o original", d: "Não gostou da versão da IA? Volte ao slide original com um clique ou gere outra versão." },
  { icon: "💾", t: "Salvamento automático", d: "Cada alteração é gravada sozinha. Feche e volte quando quiser, a aula continua lá." },
  { icon: "⬇️", t: "Exporta .pptx 16:9", d: "Arquivo novo e independente, com o seu título, suas modificações e suas anotações." },
  { icon: "🎬", t: "Estúdio de vídeos", d: "Envie o vídeo da aula, gere um vídeo novo (igual ou modificado por IA), queime legendas ou corte trechos." },
];

const FAQ = [
  {
    q: "Preciso entender de inteligência artificial?",
    a: "Não. Você escolhe o nível da turma e o tom em menus simples e clica em “Reescrever agora”. Se quiser, escreve uma instrução em português comum, como “use analogias com receitas de bolo”.",
  },
  {
    q: "A IA vai mudar o sentido do conteúdo?",
    a: "Ela é orientada a preservar o conteúdo conceitual e reescrever com outras palavras. Mesmo assim, o professor é quem decide: todos os slides ficam editáveis, você revisa na tela, pode restaurar o original ou gerar outra versão.",
  },
  {
    q: "Meus slides são imagens. Funciona?",
    a: "Sim, foi pensado para isso. Muitas aulas prontas vêm como imagens de página inteira, que não dá para editar no PowerPoint. A IA lê a imagem (inclusive código e fluxogramas) e devolve texto editável.",
  },
  {
    q: "Os slides originais ou a minha aula são alterados?",
    a: "Nunca. A biblioteca guarda o original intacto. A sua aula é uma cópia com as suas modificações.",
  },
  {
    q: "Como fica o visual dos slides reescritos?",
    a: "Os slides gerados usam um visual limpo, escuro com destaque verde, com título e tópicos. Elementos puramente gráficos do original, como ilustrações e diagramas, não são recriados. Para mantê-los, restaure o slide original ou deixe esse slide sem reescrever.",
  },
  {
    q: "Como funciona o transformador de vídeos?",
    a: "Você envia o vídeo, o sistema transcreve a fala e a IA cria um roteiro dividido em cenas. Cada cena vira um quadro com título e narração, e tudo é montado em um MP4 novo, que você assiste e baixa. É possível deixar igual ao original ou modificar com IA, além de queimar legendas e cortar trechos.",
  },
  {
    q: "Abre no Google Slides e no PowerPoint?",
    a: "O arquivo exportado é um .pptx padrão 16:9. Abre no PowerPoint e pode ser importado no Google Slides.",
  },
  {
    q: "Posso usar com qualquer material?",
    a: "Use materiais que você tem o direito de adaptar: de sua autoria, de licença livre ou cuja licença permita adaptação para uso educacional. Respeitar os direitos autorais é responsabilidade de quem usa. O sistema não remove nem burla nenhuma proteção.",
  },
  {
    q: "Quantas aulas e decks posso criar?",
    a: "Quantos precisar. Cada deck importado vira parte da sua biblioteca e dele você pode criar várias aulas diferentes.",
  },
];

function Section({ id, eyebrow, title, intro, children }: { id?: string; eyebrow: string; title: string; intro?: string; children: ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-6xl scroll-mt-20 px-6 py-16 sm:py-20">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">{eyebrow}</p>
      <h2 className="mt-3 max-w-3xl text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">{title}</h2>
      {intro && <p className="mt-4 max-w-3xl text-lg text-slate-400">{intro}</p>}
      <div className="mt-10">{children}</div>
    </section>
  );
}

export default async function LandingPage() {
  const library = await listLibrary().catch(() => []);
  const slidesOfFirst = library[0]?.slides ?? [];
  const pick = (pos: number) => slidesOfFirst.find((s) => s.position === pos && s.thumb)?.thumb ?? null;
  const strip = [1, 8, 10, 13, 16].map(pick);
  const mainImg = slidesOfFirst.find((s) => s.position === 1)?.image ?? null;
  const beforeImg = pick(8);

  const buy = SITE.checkoutUrl;
  const primaryHref = buy || "/painel";
  const primaryLabel = buy ? "Quero o meu acesso" : "Começar agora";

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,#0f2a1c_0%,#08110d_55%)]">
      {/* NAV */}
      <header className="sticky top-0 z-40 border-b border-white/5 bg-[#08110d]/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
          <Link href="/" className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-400 text-lg font-black text-emerald-950">M</span>
            <span className="leading-tight">
              <span className="block text-sm font-bold text-white">{SITE.name}</span>
              <span className="block text-[11px] text-slate-400">do {SITE.owner}</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-slate-300 md:flex">
            <a href="#como-funciona" className="hover:text-white">Como funciona</a>
            <a href="#ia" className="hover:text-white">Inteligência artificial</a>
            <a href="#videos" className="hover:text-white">Vídeos</a>
            <a href="#recursos" className="hover:text-white">Recursos</a>
            <a href="#faq" className="hover:text-white">Perguntas</a>
          </nav>
          <div className="flex items-center gap-3">
            {buy && (
              <Link href="/painel" className="hidden text-sm text-slate-300 hover:text-white sm:inline">
                Já tenho acesso
              </Link>
            )}
            <a href={primaryHref} className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-bold text-emerald-950 transition hover:bg-emerald-300">
              {primaryLabel}
            </a>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="mx-auto max-w-6xl px-6 pb-10 pt-16 sm:pt-24">
        <div className="mx-auto max-w-4xl text-center">
          <p className="inline-block rounded-full border border-emerald-400/30 bg-emerald-400/10 px-4 py-1 text-xs font-semibold text-emerald-300">
            Para professores · com inteligência artificial
          </p>
          <h1 className="mt-6 text-4xl font-black leading-[1.05] tracking-tight text-white sm:text-6xl">
            Transforme qualquer aula pronta em uma aula <span className="text-emerald-400">só sua</span>, em minutos.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-300 sm:text-xl">
            Importe PDF, PowerPoint ou o link do Google Drive, deixe a IA reescrever cada slide com outras palavras,
            no nível da sua turma, ajuste do seu jeito e baixe um arquivo novo, com roteiro de fala incluso.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a href={primaryHref} className="w-full rounded-xl bg-emerald-400 px-8 py-4 text-base font-bold text-emerald-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-300 sm:w-auto">
              {primaryLabel}
              {SITE.priceLabel && <span className="ml-2 font-semibold opacity-80">· {SITE.priceLabel}</span>}
            </a>
            <a href="#como-funciona" className="w-full rounded-xl border border-white/15 px-8 py-4 text-base font-semibold text-white transition hover:bg-white/5 sm:w-auto">
              Ver como funciona
            </a>
          </div>
          <p className="mt-4 text-sm text-slate-500">
            PDF · PowerPoint · Google Drive · <span className="text-emerald-300">vídeos de aula</span>
          </p>
        </div>

        {/* Mock do editor */}
        <div className="mx-auto mt-14 max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-[#0a1610] shadow-2xl shadow-emerald-900/30">
          <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
            <span className="h-3 w-3 rounded-full bg-red-400/80" />
            <span className="h-3 w-3 rounded-full bg-yellow-400/80" />
            <span className="h-3 w-3 rounded-full bg-emerald-400/80" />
            <span className="ml-3 text-xs text-slate-500">{SITE.name} · Editor de aula</span>
            <span className="ml-auto rounded-md bg-emerald-400/15 px-2 py-0.5 text-xs text-emerald-300">✨ Reescrever com IA</span>
          </div>
          <div className="grid grid-cols-[28%_1fr] gap-4 p-4">
            <div className="space-y-2">
              {strip.map((t, i) => (
                <div key={i} className={`aspect-video overflow-hidden rounded-md border ${i === 0 ? "border-emerald-400" : "border-white/10"} bg-[#0b1511]`}>
                  {t && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={mediaUrl(t)} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
              ))}
            </div>
            <div className="overflow-hidden rounded-lg border border-white/10 bg-[#0b1511]">
              <div className="aspect-video">
                {mainImg ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaUrl(mainImg)} alt="Exemplo de slide no editor" className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full place-items-center text-sm text-slate-600">Pré-visualização do slide</div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PROBLEMA / SOLUÇÃO */}
      <Section
        eyebrow="O problema"
        title="Aula pronta é prática, mas todo mundo ensina igual, e você não pode mexer."
      >
        <div className="grid gap-5 md:grid-cols-3">
          {[
            ["😩", "Slides que são só imagem", "Você não consegue trocar nem uma palavra. Para adaptar, teria de refazer tudo do zero."],
            ["🕒", "Horas adaptando", "Reescrever textos, ajustar o nível, criar perguntas e roteiro consome o seu fim de semana."],
            ["👥", "Aula igual à de todo mundo", "Quando o material é o mesmo para todos, a sua aula perde a sua identidade."],
          ].map(([i, t, d]) => (
            <div key={t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <div className="text-3xl">{i}</div>
              <h3 className="mt-3 text-lg font-bold text-white">{t}</h3>
              <p className="mt-2 text-slate-400">{d}</p>
            </div>
          ))}
        </div>
        <p className="mt-8 max-w-3xl text-lg text-slate-300">
          O <b className="text-white">{SITE.name}</b> resolve isso: ele <b className="text-emerald-300">lê</b> o slide,{" "}
          <b className="text-emerald-300">reescreve</b> com a IA e <b className="text-emerald-300">devolve</b> um
          arquivo editável, que você ainda pode ajustar do seu jeito.
        </p>
      </Section>

      {/* COMO FUNCIONA */}
      <Section
        id="como-funciona"
        eyebrow="Passo a passo"
        title="Como funciona, do link ao PowerPoint pronto"
        intro="Cinco passos simples. Sem instalar nada e sem precisar de conhecimento técnico."
      >
        <ol className="grid gap-5 md:grid-cols-2">
          {STEPS.map((s, i) => (
            <li key={s.t} className={`flex gap-5 rounded-2xl border border-white/10 bg-white/[0.03] p-6 ${i === STEPS.length - 1 ? "md:col-span-2" : ""}`}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-400 text-lg font-black text-emerald-950">{i + 1}</span>
              <div>
                <h3 className="text-lg font-bold text-white">{s.t}</h3>
                <p className="mt-2 text-slate-400">{s.d}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      {/* IA */}
      <Section
        id="ia"
        eyebrow="Inteligência artificial"
        title="A IA lê o slide e escreve uma versão nova, não uma cópia"
        intro="Usamos modelos de IA com visão (como o Claude, da Anthropic) que entendem imagens e escrevem muito bem em português."
      >
        <div className="grid items-center gap-8 lg:grid-cols-[1fr_auto_1fr]">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Antes · slide original (imagem)</p>
            <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0b1511]">
              <div className="aspect-video">
                {beforeImg ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaUrl(beforeImg)} alt="Slide original" className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full place-items-center text-sm text-slate-600">Slide original</div>
                )}
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">Texto preso na imagem: não dá para editar.</p>
          </div>
          <div className="text-center text-4xl text-emerald-400 lg:rotate-0">✨ →</div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">Depois · slide reescrito (editável)</p>
            <div className="overflow-hidden rounded-xl border border-emerald-400/40">
              <SlidePreview
                slide={{
                  kind: "text",
                  image: null,
                  thumb: null,
                  title: "Por que a ordem dos passos importa?",
                  body: "Um algoritmo só funciona se cada passo vier na hora certa\nCalcular a média antes de ler as notas gera um resultado sem sentido\nPrimeiro entram os dados, depois o cálculo, por fim a resposta\nPense: o que acontece se eu trocar dois passos da minha receita?",
                  caption: "",
                  captionPos: "bottom",
                  captionStyle: "dark",
                }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-500">Exemplo ilustrativo do tipo de resultado. O texto real varia conforme o slide e as suas opções.</p>
          </div>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {[
            ["1. Você escolhe", "Aula inteira ou só um slide. Nível da turma (Fundamental I, II, Médio, Técnico/Superior), tom da explicação e instruções livres, como “use analogias com futebol”."],
            ["2. A IA trabalha", "Cada slide é analisado como imagem: títulos, textos, código e fluxogramas. A IA escreve novo título, de 3 a 6 tópicos e um roteiro de fala. Slides de direitos autorais são mantidos como estão."],
            ["3. Você decide", "Os resultados aparecem como slides editáveis. Corrija o que quiser, gere outra versão ou restaure o slide original. Nada vai para o arquivo sem a sua revisão."],
          ].map(([t, d]) => (
            <div key={t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <h3 className="text-lg font-bold text-emerald-300">{t}</h3>
              <p className="mt-2 text-slate-400">{d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* VÍDEOS */}
      <Section
        id="videos"
        eyebrow="Novidade · estúdio de vídeos"
        title="Envie o vídeo da sua aula e receba um vídeo novo, igual ou modificado"
        intro="O sistema lê a fala do vídeo pela transcrição, cria um roteiro em cenas e monta um MP4 novo — com narração em voz sintética, legendas queimadas ou corte de trechos."
      >
        <div className="grid gap-5 md:grid-cols-3">
          {[
            ["🎙️", "Transcreve a fala", "Extraímos o áudio e a IA escreve a transcrição do vídeo, pronta para virar legenda e roteiro. Você também pode colar o texto manualmente."],
            ["🎞️", "Deixar igual ao original", "Recria o vídeo em cenas limpas com o mesmo conteúdo e a narração original. Bom para repaginar uma aula antiga sem mudar nada."],
            ["✨", "Modificar com IA", "A IA reescreve o roteiro em 4 a 12 cenas, no nível e no tom da turma, e narra cada cena com voz sintética. Um vídeo novo, com o seu jeito de ensinar."],
            ["💬", "Legendas queimadas", "Grava a transcrição como legenda dentro do MP4, com estilo legível. Ideal para publicar em redes sociais ou para alunos surdos."],
            ["✂️", "Cortar trechos", "Escolhe o início e o fim em segundos e gera um MP4 do trecho, sem precisar de programa de edição."],
            ["🖼️", "Frames viram slides", "Extrai imagens do vídeo e as manda direto para a biblioteca de slides, para montar a aula no editor."],
          ].map(([i, t, d]) => (
            <div key={t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <div className="text-2xl">{i}</div>
              <h3 className="mt-2 font-bold text-white">{t}</h3>
              <p className="mt-1 text-sm text-slate-400">{d}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 max-w-3xl rounded-2xl border border-amber-400/25 bg-amber-400/5 p-5 text-sm text-slate-300">
          <b className="text-amber-200">Sobre a narração e a transcrição por IA:</b> o envio do vídeo, a geração de
          legendas queimadas, o corte de trechos e a extração de frames funcionam sem nenhum serviço externo. A
          transcrição automática, a reescrita do roteiro e a voz sintética dependem de chaves de IA configuradas no
          ambiente (Whisper, Claude ou Gemini). Sem elas, você pode colar as legendas manualmente e gerar o vídeo novo
          com o áudio original.
        </p>
      </Section>

      {/* RECURSOS */}
      <Section id="recursos" eyebrow="Recursos" title="Tudo o que você precisa para montar a aula do seu jeito">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <div className="text-2xl">{f.icon}</div>
              <h3 className="mt-2 font-bold text-white">{f.t}</h3>
              <p className="mt-1 text-sm text-slate-400">{f.d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* PARA QUEM */}
      <Section eyebrow="Para quem é" title="Feito por professor, para professores">
        <div className="grid gap-5 md:grid-cols-2">
          {[
            ["Quem usa aulas prontas", "e quer personalizar sem refazer tudo do zero."],
            ["Quem dá a mesma disciplina para turmas diferentes", "e precisa adaptar o nível e o tom de cada uma."],
            ["Quem produz material didático", "e quer variar, atualizar e reaproveitar o próprio conteúdo."],
            ["Quem tem pouco tempo", "e precisa de roteiro, perguntas e exemplos prontos para a aula."],
          ].map(([t, d]) => (
            <div key={t} className="flex gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <span className="mt-0.5 text-emerald-400">✔</span>
              <p className="text-slate-400">
                <b className="text-white">{t}</b> {d}
              </p>
            </div>
          ))}
        </div>
      </Section>

      {/* RESPONSABILIDADE */}
      <section className="mx-auto max-w-6xl px-6 py-6">
        <div className="rounded-2xl border border-amber-400/25 bg-amber-400/5 p-6">
          <h3 className="font-bold text-amber-200">Uso responsável e direitos autorais</h3>
          <p className="mt-2 text-sm text-slate-300">
            O Montador é uma ferramenta de adaptação. Utilize materiais que você tenha o direito de modificar, como os de
            sua autoria, de licença livre ou cujo uso educacional e adaptação sejam permitidos pela licença do produto. A
            revenda ou a distribuição pública de material de terceiros continua proibida. Revise sempre o conteúdo gerado
            pela IA antes de usar em sala.
          </p>
        </div>
      </section>

      {/* FAQ */}
      <Section id="faq" eyebrow="Perguntas frequentes" title="Ficou com dúvida?">
        <div className="space-y-3">
          {FAQ.map((f) => (
            <details key={f.q} className="group rounded-2xl border border-white/10 bg-white/[0.03] p-5 open:border-emerald-400/40">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-white">
                {f.q}
                <span className="text-emerald-400 transition group-open:rotate-45">＋</span>
              </summary>
              <p className="mt-3 text-slate-400">{f.a}</p>
            </details>
          ))}
        </div>
      </Section>

      {/* CTA FINAL */}
      <section className="mx-auto max-w-4xl px-6 pb-24 pt-10">
        <div className="rounded-3xl border border-emerald-400/30 bg-gradient-to-br from-emerald-400/15 to-transparent p-10 text-center">
          <h2 className="text-3xl font-extrabold text-white sm:text-4xl">Sua próxima aula pode ser só sua. Comece agora.</h2>
          <p className="mx-auto mt-4 max-w-xl text-slate-300">
            Importe o seu primeiro deck, deixe a IA reescrever e baixe o PowerPoint pronto, com o seu jeito de ensinar.
          </p>
          {SITE.priceLabel && <p className="mt-4 text-2xl font-black text-emerald-300">{SITE.priceLabel}</p>}
          <a href={primaryHref} className="mt-7 inline-block rounded-xl bg-emerald-400 px-10 py-4 text-base font-bold text-emerald-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-300">
            {primaryLabel}
          </a>
        </div>
      </section>

      <footer className="border-t border-white/10 px-6 py-8 text-center text-sm text-slate-500">
        <p className="font-semibold text-slate-300">{SITE.full}</p>
        <p className="mt-1">© {new Date().getFullYear()} {SITE.owner}. Todos os direitos reservados.</p>
      </footer>
    </div>
  );
}

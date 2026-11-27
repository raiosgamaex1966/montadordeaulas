import { importPptx } from "@/lib/importer";
import { importPdf } from "@/lib/pdfImport";
import { parseGoogleLink, downloadGoogleFile } from "@/lib/drive";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

function looksPdf(buf: Buffer) {
  return buf.length >= 5 && buf.subarray(0, 5).toString("latin1") === "%PDF-";
}
function looksPptx(buf: Buffer) {
  return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
}

function fileNameFromHeader(h: string | null) {
  if (!h) return null;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(h);
  if (star) {
    try {
      return decodeURIComponent(star[1]);
    } catch {
      /* ignore */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(h);
  return plain ? plain[1] : null;
}

async function dispatch(buf: Buffer, name: string, origin: string | null) {
  if (looksPdf(buf)) return importPdf(buf, name, origin);
  if (looksPptx(buf)) return importPptx(buf, name, origin);
  throw new Error("Formato não reconhecido. Use um arquivo .pdf ou .pptx.");
}

export async function POST(req: Request) {
  try {
    const ct = req.headers.get("content-type") ?? "";

    if (ct.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return Response.json({ error: "Envie um arquivo .pdf ou .pptx." }, { status: 400 });
      const buf = Buffer.from(await file.arrayBuffer());
      const name = String(form.get("name") ?? "").trim() || file.name.replace(/\.(pdf|pptx?)$/i, "");
      const result = await dispatch(buf, name || "Importado", null);
      return Response.json(result);
    }

    const body = (await req.json().catch(() => null)) as { url?: string; name?: string } | null;
    const url = (body?.url ?? "").trim();
    if (!url) return Response.json({ error: "Informe o link do Google Slides/Drive ou um endereço .pdf/.pptx." }, { status: 400 });

    const google = parseGoogleLink(url);
    let buf: Buffer;
    let origin: string | null = url;
    let fileName: string | null = null;

    if (google?.kind === "slides") {
      // Google Slides: exporta como .pptx (mantido para compatibilidade com o fluxo antigo)
      const res = await fetch(`https://docs.google.com/presentation/d/${google.id}/export/pptx`, {
        redirect: "follow",
        headers: { "User-Agent": "Mozilla/5.0 (compatible; MontadorDeAulas/1.0)" },
      });
      fileName = fileNameFromHeader(res.headers.get("content-disposition"));
      if (!res.ok) throw new Error(`Não foi possível baixar o Google Slides (${res.status}). Verifique o compartilhamento.`);
      buf = Buffer.from(await res.arrayBuffer());
    } else if (google?.kind === "drive") {
      buf = await downloadGoogleFile(google.id);
    } else {
      const res = await fetch(url, { redirect: "follow", headers: { "User-Agent": "Mozilla/5.0 (compatible; MontadorDeAulas/1.0)" } });
      if (!res.ok) throw new Error(`Não foi possível baixar o arquivo (${res.status}). Verifique o link.`);
      fileName = fileNameFromHeader(res.headers.get("content-disposition"));
      buf = Buffer.from(await res.arrayBuffer());
    }

    const name =
      (body?.name ?? "").trim() ||
      (fileName ? fileName.replace(/\.(pdf|pptx?)$/i, "") : "") ||
      "Importado";

    if (looksPdf(buf)) {
      const result = await importPdf(buf, name, origin);
      return Response.json(result);
    }
    if (looksPptx(buf)) {
      const result = await importPptx(buf, name, origin);
      return Response.json(result);
    }
    if (buf.length > 0 && buf[0] === 0x3c && buf.subarray(0, 200).toString("latin1").toLowerCase().includes("<html")) {
      throw new Error(
        "O Google retornou uma página HTML em vez do arquivo. Confira se o arquivo está compartilhado como “Qualquer pessoa com o link”.",
      );
    }
    throw new Error("Formato não reconhecido. Envie um .pdf ou .pptx, ou o link do Google Slides/Drive.");
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha ao importar.";
    // erros de base de dados/storage: 500; erros normais de formato/link: 400
    const status = /inválido|Não foi possível|Formato|não tem|não é|HTML|Formato não/i.test(message) ? 400 : 500;
    return Response.json({ error: message }, { status });
  }
}

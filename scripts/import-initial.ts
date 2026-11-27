import "dotenv/config";
import { readFile } from "node:fs/promises";
import { importPptx } from "../src/lib/importer";

async function main() {
  const [file, name, origin] = process.argv.slice(2);
  if (!file) throw new Error("Uso: tsx scripts/import-initial.ts <arquivo.pptx> [nome] [origem]");
  const buf = await readFile(file);
  const res = await importPptx(buf, name ?? "Deck importado", origin ?? null);
  console.log("Importado:", res);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

import path from "node:path";

export const STORAGE_DIR: string =
  process.env.STORAGE_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "storage");

/** Resolve um caminho relativo dentro do storage, bloqueando path traversal. */
export function resolveStorage(rel: string): string | null {
  const root = path.resolve(/*turbopackIgnore: true*/ STORAGE_DIR);
  const full = path.resolve(/*turbopackIgnore: true*/ root, rel);
  if (!full.startsWith(root + path.sep)) return null;
  return full;
}

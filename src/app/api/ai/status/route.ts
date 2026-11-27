import { aiConfig } from "@/lib/ai";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = aiConfig();
  return Response.json({ configured: !!cfg, provider: cfg?.provider ?? null, model: cfg?.model ?? null });
}

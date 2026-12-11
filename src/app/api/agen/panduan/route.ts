import { agentGuard } from "../../../../lib/agen/auth";
import { PANDUAN } from "../../../../lib/agen/panduan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;
  return new Response(PANDUAN, {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
}

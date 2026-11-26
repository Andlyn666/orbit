import { log } from "@/lib/log";
import { reviseProject } from "@/lib/pipeline";
import { allowRequest, clientKey } from "@/lib/rate-limit";
import { sseResponse } from "@/lib/sse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  if (!allowRequest(clientKey(request))) {
    log("warn", "revise.limited", { projectId });
    return Response.json(
      { error: "Too many builds were started from this network. Wait a few minutes and try again." },
      { status: 429 },
    );
  }
  const body = (await request.json().catch(() => null)) as { message?: unknown } | null;
  const message = typeof body?.message === "string" ? body.message : "";
  return sseResponse((send) => reviseProject(projectId, message, send));
}

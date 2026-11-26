import { getProjectDetail } from "@/lib/db";
import { log } from "@/lib/log";
import { generateProject } from "@/lib/pipeline";
import { allowRequest, clientKey } from "@/lib/rate-limit";
import { sseResponse } from "@/lib/sse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  const detail = await getProjectDetail(projectId);
  if (!detail) return Response.json({ error: "Project not found." }, { status: 404 });
  const needsModel = !(detail.project.status === "ready" && (detail.version?.files.length ?? 0) > 0);
  if (needsModel && !allowRequest(clientKey(request))) {
    log("warn", "generate.limited", { projectId });
    return Response.json(
      { error: "Too many builds were started from this network. Wait a few minutes and try again." },
      { status: 429 },
    );
  }
  return sseResponse((send) => generateProject(projectId, send));
}

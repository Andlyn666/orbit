import { getPreviewFiles } from "@/lib/db";
import { htmlResponse } from "@/lib/serve-html";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ projectId: string; path?: string[] }> }) {
  const { projectId, path } = await context.params;
  const files = await getPreviewFiles(projectId);
  return htmlResponse(files, path, `/api/preview/${projectId}/`);
}

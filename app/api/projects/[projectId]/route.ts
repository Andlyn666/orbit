import { getProjectDetail } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  const detail = await getProjectDetail(projectId);
  if (!detail) return Response.json({ error: "Project not found." }, { status: 404 });
  return Response.json(detail);
}

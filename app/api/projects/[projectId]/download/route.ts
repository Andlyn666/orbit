import { getPreviewFiles } from "@/lib/db";
import { zipFiles } from "@/lib/zip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  const files = await getPreviewFiles(projectId);
  if (!files || files.length === 0) {
    return Response.json({ error: "There are no files to download yet." }, { status: 400 });
  }
  const archive = zipFiles(files);
  return new Response(Buffer.from(archive), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="site.zip"',
    },
  });
}

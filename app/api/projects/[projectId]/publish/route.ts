import { getProjectDetail, publishProject } from "@/lib/db";
import { slugify } from "@/lib/html";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_request: Request, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  const detail = await getProjectDetail(projectId);
  if (!detail?.version?.plan || detail.version.files.length === 0) {
    return Response.json({ error: "Build the site before publishing." }, { status: 400 });
  }
  const slug = detail.project.publishedSlug || slugify(detail.version.plan.title);
  try {
    await publishProject(projectId, detail.version.id, slug);
  } catch {
    const fallback = slugify(detail.version.plan.title);
    await publishProject(projectId, detail.version.id, fallback);
    return Response.json({ slug: fallback, path: `/p/${fallback}` });
  }
  return Response.json({ slug, path: `/p/${slug}` });
}

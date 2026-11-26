import { getPublishedFiles } from "@/lib/db";
import { htmlResponse } from "@/lib/serve-html";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ slug: string; path?: string[] }> }) {
  const { slug, path } = await context.params;
  const files = await getPublishedFiles(slug);
  return htmlResponse(files, path, `/p/${slug}/`);
}

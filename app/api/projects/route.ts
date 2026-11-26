import { createProject } from "@/lib/db";
import { log } from "@/lib/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { prompt?: unknown } | null;
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  if (prompt.length < 8) {
    return Response.json({ error: "Describe the site in a bit more detail." }, { status: 400 });
  }
  if (prompt.length > 4000) {
    return Response.json({ error: "That description is too long." }, { status: 400 });
  }
  try {
    const id = await createProject(prompt);
    log("info", "project.create", { projectId: id, promptLength: prompt.length });
    return Response.json({ id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the project.";
    log("error", "project.create", { message });
    return Response.json({ error: message }, { status: 500 });
  }
}

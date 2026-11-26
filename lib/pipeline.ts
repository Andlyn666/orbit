import { addMessage, getProjectDetail, insertVersion, setProjectStatus, updateVersionFiles } from "./db";
import { assertFiles, assertPlan } from "./html";
import { chat, parseModelJson } from "./llm";
import type { SiteFile, SitePlan } from "./types";

export type Complete = (messages: { role: "system" | "user"; content: string }[], maxTokens: number) => Promise<string>;

type Send = (event: string, data: unknown) => void;

const running = new Set<string>();

const PLANNER_SYSTEM = `You are Mira, the planner for Orbit, a website studio.
Return only JSON with this shape:
{"title":"short product title","audience":"who it is for","brief":"2-4 sentences","pages":[{"path":"index.html","name":"Home","title":"browser title","description":"meta description","sections":["Hero","Offer","Contact"]}]}
Rules:
- Include 3 to 5 pages. The first path must be index.html. Other paths are lowercase kebab-case and end in .html.
- Write in the same language as the user's idea.
- Sections are short labels for what appears on that page.
- Do not plan ads, analytics, accounts, or a checkout.`;

const BUILDER_SYSTEM = `You are Kai, the builder for Orbit. Return only JSON:
{"summary":"one or two sentences","files":[{"path":"index.html","html":"<!doctype html>..."}]}
Rules:
- Return one complete HTML document for every page in the plan, using the same paths.
- Each document has doctype, head, and body. Put all CSS in one style tag in the head.
- No external stylesheets, fonts, images, or scripts. No script src. No base tag. No iframes.
- A small inline script is allowed for a menu or a form that confirms on the page. No fetch, cookies, or parent-window access.
- Link between pages with relative hrefs such as about.html.
- Use inline SVG or CSS for visuals. Make the pages distinct, responsive, and visually coherent.
- Include each page title and meta description from the plan.
- Write visible copy in the same language as the plan.
- Keep CSS compact so the JSON fits in one response.`;

export async function generateProject(projectId: string, send: Send, complete: Complete = chat): Promise<void> {
  if (running.has(projectId)) {
    send("error", { code: "already_running", message: "This project is already building." });
    return;
  }
  running.add(projectId);
  try {
    const detail = await getProjectDetail(projectId);
    if (!detail) {
      send("error", { message: "Project not found." });
      return;
    }
    if (detail.project.status === "ready" && detail.version?.files.length) {
      send("agent", { agent: "kai", status: "done" });
      send("done", {});
      return;
    }

    let plan = detail.version?.plan ?? null;
    let versionId = detail.version?.id ?? null;

    if (!plan) {
      await setProjectStatus(projectId, "planning");
      send("agent", { agent: "mira", status: "started" });
      const raw = await complete(
        [
          { role: "system", content: PLANNER_SYSTEM },
          { role: "user", content: detail.project.prompt },
        ],
        2000,
      );
      plan = assertPlan(parseModelJson(raw));
      versionId = await insertVersion(projectId, plan, []);
      await setProjectStatus(projectId, "building", plan.title);
      await addMessage(projectId, "mira", plan.brief);
      send("agent", { agent: "mira", status: "done" });
    } else {
      await setProjectStatus(projectId, "building");
    }

    send("agent", { agent: "kai", status: "started" });
    const built = await buildFromPlan(plan, complete);
    if (!versionId) versionId = await insertVersion(projectId, plan, built.files);
    else await updateVersionFiles(versionId, built.files);
    await addMessage(projectId, "kai", built.summary);
    await setProjectStatus(projectId, "ready", plan.title);
    send("agent", { agent: "kai", status: "done" });
    send("done", {});
  } catch (error) {
    const message = error instanceof Error ? error.message : "The build failed.";
    await setProjectStatus(projectId, "error").catch(() => undefined);
    await addMessage(projectId, "system", message).catch(() => undefined);
    send("error", { message });
  } finally {
    running.delete(projectId);
  }
}

export async function reviseProject(projectId: string, instruction: string, send: Send, complete: Complete = chat): Promise<void> {
  const text = instruction.trim();
  if (text.length < 2) {
    send("error", { message: "Describe the change you want." });
    return;
  }
  if (text.length > 4000) {
    send("error", { message: "That note is too long." });
    return;
  }
  if (running.has(projectId)) {
    send("error", { code: "already_running", message: "This project is already building." });
    return;
  }
  running.add(projectId);
  try {
    const detail = await getProjectDetail(projectId);
    if (!detail?.version?.plan || detail.version.files.length === 0) {
      send("error", { message: "Build the site before asking for a change." });
      return;
    }
    await setProjectStatus(projectId, "revising");
    await addMessage(projectId, "user", text);
    send("agent", { agent: "kai", status: "started" });
    const raw = await complete(
      [
        { role: "system", content: BUILDER_SYSTEM },
        {
          role: "user",
          content: `Revise the site. Return every page, including pages you did not change.\n\nChange requested:\n${text}\n\nCurrent plan:\n${JSON.stringify(detail.version.plan)}\n\nCurrent files:\n${JSON.stringify(detail.version.files)}`,
        },
      ],
      12000,
    );
    const built = assertFiles(parseModelJson(raw), detail.version.plan);
    await insertVersion(projectId, detail.version.plan, built.files);
    await addMessage(projectId, "kai", built.summary);
    await setProjectStatus(projectId, "ready");
    send("agent", { agent: "kai", status: "done" });
    send("done", {});
  } catch (error) {
    const message = error instanceof Error ? error.message : "The revision failed.";
    const current = await getProjectDetail(projectId).catch(() => null);
    if (current?.version?.files.length) await setProjectStatus(projectId, "ready").catch(() => undefined);
    else await setProjectStatus(projectId, "error").catch(() => undefined);
    await addMessage(projectId, "system", message).catch(() => undefined);
    send("error", { message });
  } finally {
    running.delete(projectId);
  }
}

async function buildFromPlan(plan: SitePlan, complete: Complete): Promise<{ summary: string; files: SiteFile[] }> {
  const raw = await complete(
    [
      { role: "system", content: BUILDER_SYSTEM },
      { role: "user", content: JSON.stringify(plan) },
    ],
    12000,
  );
  return assertFiles(parseModelJson(raw), plan);
}

import { addMessage, getProjectDetail, insertVersion, setProjectStatus, updateVersionFiles } from "./db";
import { assertFiles, assertPlan } from "./html";
import { chat, parseModelJson } from "./llm";
import { log } from "./log";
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
- Keep CSS compact so the JSON fits in one response.
- When asked for one page, return only that page.`;

export async function generateProject(projectId: string, send: Send, complete: Complete = chat): Promise<void> {
  const started = Date.now();
  if (running.has(projectId)) {
    log("warn", "generate.busy", { projectId });
    send("error", { code: "already_running", message: "This project is already building." });
    return;
  }
  running.add(projectId);
  log("info", "generate.start", { projectId });
  try {
    const detail = await getProjectDetail(projectId);
    if (!detail) {
      log("warn", "generate.missing", { projectId });
      send("error", { message: "Project not found." });
      return;
    }
    if (detail.project.status === "ready" && detail.version?.files.length) {
      log("info", "generate.ready", { projectId, skipped: true, ms: Date.now() - started });
      send("agent", { agent: "kai", status: "done" });
      send("done", {});
      return;
    }

    let plan = detail.version?.plan ?? null;
    let versionId = detail.version?.id ?? null;

    if (!plan) {
      await setProjectStatus(projectId, "planning");
      send("agent", { agent: "mira", status: "started" });
      log("info", "mira.start", { projectId });
      const miraStarted = Date.now();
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
      log("info", "mira.done", { projectId, pages: plan.pages.length, ms: Date.now() - miraStarted });
      send("agent", { agent: "mira", status: "done" });
    } else {
      await setProjectStatus(projectId, "building");
    }

    if (!versionId) versionId = await insertVersion(projectId, plan, []);
    send("agent", { agent: "kai", status: "started" });
    log("info", "kai.start", { projectId, pages: plan.pages.length, mode: "build" });
    const built = await buildFromPlan(projectId, plan, detail.version?.files ?? [], complete, async (files) => {
      await updateVersionFiles(versionId!, files);
    }, send);
    await addMessage(projectId, "kai", built.summary);
    await setProjectStatus(projectId, "ready", plan.title);
    log("info", "generate.ready", { projectId, pages: built.files.length, ms: Date.now() - started });
    send("agent", { agent: "kai", status: "done" });
    send("done", {});
  } catch (error) {
    const message = error instanceof Error ? error.message : "The build failed.";
    log("error", "generate.failed", { projectId, message, ms: Date.now() - started });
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
    log("warn", "revise.busy", { projectId });
    send("error", { code: "already_running", message: "This project is already building." });
    return;
  }
  running.add(projectId);
  const started = Date.now();
  log("info", "revise.start", { projectId });
  try {
    const detail = await getProjectDetail(projectId);
    if (!detail?.version?.plan || detail.version.files.length === 0) {
      log("warn", "revise.missing", { projectId });
      send("error", { message: "Build the site before asking for a change." });
      return;
    }
    await setProjectStatus(projectId, "revising");
    await addMessage(projectId, "user", text);
    send("agent", { agent: "kai", status: "started" });
    log("info", "kai.start", { projectId, pages: detail.version.plan.pages.length, mode: "revise" });
    const built = await reviseFromPlan(projectId, detail.version.plan, detail.version.files, text, complete, send);
    await insertVersion(projectId, detail.version.plan, built.files);
    await addMessage(projectId, "kai", built.summary);
    await setProjectStatus(projectId, "ready");
    log("info", "revise.ready", { projectId, pages: built.files.length, ms: Date.now() - started });
    send("agent", { agent: "kai", status: "done" });
    send("done", {});
  } catch (error) {
    const message = error instanceof Error ? error.message : "The revision failed.";
    log("error", "revise.failed", { projectId, message, ms: Date.now() - started });
    const current = await getProjectDetail(projectId).catch(() => null);
    if (current?.version?.files.length) await setProjectStatus(projectId, "ready").catch(() => undefined);
    else await setProjectStatus(projectId, "error").catch(() => undefined);
    await addMessage(projectId, "system", message).catch(() => undefined);
    send("error", { message });
  } finally {
    running.delete(projectId);
  }
}

async function buildFromPlan(
  projectId: string,
  plan: SitePlan,
  existingFiles: SiteFile[],
  complete: Complete,
  onProgress: (files: SiteFile[]) => Promise<void>,
  send: Send,
): Promise<{ summary: string; files: SiteFile[] }> {
  const saved = new Map(existingFiles.map((file) => [file.path, file.html]));
  const files: SiteFile[] = [];
  const total = plan.pages.length;
  for (const [offset, page] of plan.pages.entries()) {
    const index = offset + 1;
    const kept = saved.get(page.path);
    const pageStarted = Date.now();
    if (!kept) {
      send("page", { path: page.path, index, total, status: "started" });
      log("info", "page.start", { projectId, path: page.path, index, total, mode: "build" });
    }
    const html = kept ?? (await writePage(plan, page, complete));
    saved.set(page.path, html);
    files.push({ path: page.path, html });
    await onProgress(files);
    log("info", kept ? "page.kept" : "page.done", { projectId, path: page.path, index, total, mode: "build", ms: Date.now() - pageStarted });
    send("page", { path: page.path, index, total, status: kept ? "kept" : "done", saved: true });
  }
  return { summary: `Built ${files.length} pages.`, files };
}

async function reviseFromPlan(
  projectId: string,
  plan: SitePlan,
  currentFiles: SiteFile[],
  instruction: string,
  complete: Complete,
  send: Send,
): Promise<{ summary: string; files: SiteFile[] }> {
  const files: SiteFile[] = [];
  const total = plan.pages.length;
  for (const [offset, page] of plan.pages.entries()) {
    const index = offset + 1;
    const pageStarted = Date.now();
    send("page", { path: page.path, index, total, status: "started" });
    log("info", "page.start", { projectId, path: page.path, index, total, mode: "revise" });
    const current = currentFiles.find((file) => file.path === page.path);
    const raw = await complete(
      [
        { role: "system", content: BUILDER_SYSTEM },
        {
          role: "user",
          content: `Change requested:\n${instruction}\n\nReturn only this page: ${page.path}\n\nSite plan:\n${JSON.stringify(plan)}\n\nCurrent page:\n${current?.html ?? ""}`,
        },
      ],
      5000,
    );
    files.push(assertFiles(parseModelJson(raw), { ...plan, pages: [page] }).files[0]);
    log("info", "page.done", { projectId, path: page.path, index, total, mode: "revise", ms: Date.now() - pageStarted });
    send("page", { path: page.path, index, total, status: "done", saved: false });
  }
  return { summary: "Updated the site.", files };
}

async function writePage(plan: SitePlan, page: SitePlan["pages"][number], complete: Complete): Promise<string> {
  const raw = await complete(
    [
      { role: "system", content: BUILDER_SYSTEM },
      {
        role: "user",
        content: `Build only ${page.path}. Other pages: ${plan.pages.map((item) => item.path).join(", ")}.\n\n${JSON.stringify({ title: plan.title, audience: plan.audience, brief: plan.brief, page })}`,
      },
    ],
    5000,
  );
  return assertFiles(parseModelJson(raw), { ...plan, pages: [page] }).files[0].html;
}

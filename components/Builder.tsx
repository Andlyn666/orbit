"use client";

import { statusLabel } from "@/lib/labels";
import type { ProjectDetail } from "@/lib/types";
import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";

type SseData = {
  agent?: "mira" | "kai";
  status?: "started" | "done" | "kept";
  code?: string;
  message?: string;
  path?: string;
  index?: number;
  total?: number;
  saved?: boolean;
};

type PageProgress = {
  path: string;
  index: number;
  total: number;
  status: "started" | "done" | "kept";
};

export function Builder({ detail }: { detail: ProjectDetail }) {
  const [project, setProject] = useState(detail.project);
  const [version, setVersion] = useState(detail.version);
  const [messages, setMessages] = useState(detail.messages);
  const [logs, setLogs] = useState<string[]>(seedLogs(detail));
  const [tab, setTab] = useState<"chat" | "plan" | "files">("chat");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [page, setPage] = useState(detail.version?.files[0]?.path || detail.version?.plan?.pages[0]?.path || "index.html");
  const [selectedFile, setSelectedFile] = useState(detail.version?.files[0]?.path || "index.html");
  const [refreshKey, setRefreshKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState("");
  const [livePath, setLivePath] = useState(detail.project.publishedSlug ? `/p/${detail.project.publishedSlug}` : "");
  const [pageProgress, setPageProgress] = useState<PageProgress | null>(null);
  const started = useRef(false);
  const filesKey = useRef(fileSignature(detail.version));

  async function refresh() {
    const response = await fetch(`/api/projects/${detail.project.id}`);
    if (!response.ok) return;
    const data = (await response.json()) as ProjectDetail;
    setProject(data.project);
    setVersion(data.version);
    setMessages(data.messages);
    if (data.project.publishedSlug) setLivePath(`/p/${data.project.publishedSlug}`);
    const files = data.version?.files ?? [];
    setPage((current) => (files.some((file) => file.path === current) ? current : files[0]?.path || current));
    setSelectedFile((current) => (files.some((file) => file.path === current) ? current : files[0]?.path || current));
    const signature = fileSignature(data.version);
    if (signature !== filesKey.current) {
      filesKey.current = signature;
      setRefreshKey((value) => value + 1);
    }
  }

  async function poll() {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const response = await fetch(`/api/projects/${detail.project.id}`);
      if (!response.ok) continue;
      const data = (await response.json()) as ProjectDetail;
      setProject(data.project);
      setVersion(data.version);
      setMessages(data.messages);
      const signature = fileSignature(data.version);
      if (signature !== filesKey.current) {
        filesKey.current = signature;
        setRefreshKey((value) => value + 1);
      }
      if (data.project.status === "ready" || data.project.status === "error") return;
    }
  }

  async function runStream(url: string, body?: unknown) {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => ({ error: "The request failed." }))) as { error?: string };
        setNotice(data.error || "The request failed.");
        return;
      }
      await readSse(response, async (event, data) => {
        if (event === "agent" && data.status === "started") {
          setLogs((current) => [...current, data.agent === "mira" ? "Mira is writing the plan." : "Kai is building the pages."]);
        }
        if (event === "agent" && data.status === "done") {
          setLogs((current) => [...current, data.agent === "mira" ? "Mira finished the plan." : "Kai finished the pages."]);
          if (data.agent === "kai") setPageProgress(null);
          await refresh();
          setRefreshKey((value) => value + 1);
        }
        if (event === "page" && data.path && data.index && data.total && data.status) {
          const progress = { path: data.path, index: data.index, total: data.total, status: data.status };
          setPageProgress(progress);
          setLogs((current) => [...current, pageLog(progress)]);
          if (data.status !== "started") setPage(data.path);
          if (data.saved) await refresh();
        }
        if (event === "error") {
          if (data.code === "already_running") {
            setLogs((current) => [...current, "A build is already running. Waiting for it."]);
            await poll();
            await refresh();
          } else if (data.message) {
            setNotice(data.message);
          }
        }
      });
      await refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The request failed.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (started.current) return;
    if (project.status === "draft" || project.status === "planning" || project.status === "building") {
      started.current = true;
      void runStream(`/api/projects/${project.id}/generate`);
    }
    // The first status decides whether this project still needs a build.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onRevise(event: FormEvent) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || busy) return;
    setDraft("");
    await runStream(`/api/projects/${project.id}/revise`, { message });
  }

  async function onPublish() {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(`/api/projects/${project.id}/publish`, { method: "POST" });
      const data = (await response.json()) as { path?: string; error?: string };
      if (!response.ok || !data.path) {
        setNotice(data.error || "Could not publish.");
        return;
      }
      setLivePath(data.path);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const files = version?.files ?? [];
  const plan = version?.plan ?? null;
  const previewSrc = `/api/preview/${project.id}/${page}?v=${version?.id ?? "0"}-${refreshKey}`;
  const stale = Boolean(livePath && version && project.publishedVersionId && project.publishedVersionId !== version.id);
  const file = files.find((item) => item.path === selectedFile) ?? files[0];

  return (
    <div className="flex h-screen flex-col bg-[#121212] text-white">
      <header className="flex items-center justify-between gap-3 border-b border-[#2a2a2a] px-4 py-3">
        <div className="min-w-0">
          <Link href="/studio" className="text-xs text-[#a3a3a3] hover:text-white">
            Studio
          </Link>
          <div className="truncate text-lg font-semibold">{project.title}</div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-[#343434] px-3 py-1 text-xs text-[#a3a3a3]">
            {busy ? workingLabel(pageProgress) : statusLabel(project.status)}
          </span>
          <button
            type="button"
            onClick={() => void onPublish()}
            disabled={busy || files.length === 0}
            className="rounded-full bg-[#3b82f6] px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            Publish
          </button>
        </div>
      </header>

      {livePath ? (
        <div className="flex flex-wrap items-center gap-3 border-b border-[#2a2a2a] px-4 py-2 text-sm">
          <a href={livePath} target="_blank" rel="noreferrer" className="text-[#7eb6ff] hover:underline">
            {livePath}
          </a>
          <button
            type="button"
            className="text-[#a3a3a3] hover:text-white"
            onClick={() => void navigator.clipboard.writeText(new URL(livePath, window.location.origin).toString())}
          >
            Copy link
          </button>
          {stale ? <span className="text-[#f0b429]">Publish again to update the live link.</span> : null}
        </div>
      ) : null}

      {notice ? <div className="border-b border-[#5c4514] bg-[#2a210f] px-4 py-2 text-sm text-[#f0b429]">{notice}</div> : null}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="flex min-h-0 w-full flex-col border-[#2a2a2a] lg:w-[380px] lg:border-r">
          <div className="flex gap-1 border-b border-[#2a2a2a] p-2">
            {(["chat", "plan", "files"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setTab(item)}
                className={`rounded-full px-3 py-1.5 text-sm capitalize ${tab === item ? "bg-white text-[#121212]" : "text-[#a3a3a3]"}`}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-4">
            {tab === "chat" ? (
              <div className="space-y-3">
                {messages.map((message) => (
                  <article key={message.id} className={`rounded-2xl px-3 py-2 text-sm ${bubbleClass(message.role)}`}>
                    <div className="mb-1 text-xs uppercase tracking-wide text-[#a3a3a3]">{speaker(message.role)}</div>
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  </article>
                ))}
                {project.status === "error" ? (
                  <button
                    type="button"
                    onClick={() => void runStream(`/api/projects/${project.id}/generate`)}
                    disabled={busy}
                    className="rounded-full border border-[#343434] px-3 py-1.5 text-sm disabled:opacity-50"
                  >
                    Retry build
                  </button>
                ) : null}
              </div>
            ) : null}
            {tab === "plan" ? (
              plan ? (
                <div className="space-y-4 text-sm">
                  <p className="text-[#a3a3a3]">{plan.audience}</p>
                  <p>{plan.brief}</p>
                  <ul className="space-y-3">
                    {plan.pages.map((item) => (
                      <li key={item.path} className="rounded-xl border border-[#2a2a2a] p-3">
                        <div className="font-medium">
                          {item.name} <span className="text-[#6b6b6b]">{item.path}</span>
                        </div>
                        <div className="mt-1 text-[#a3a3a3]">{item.title}</div>
                        <div className="mt-2 text-[#d4d4d4]">{item.sections.join(" · ")}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-[#a3a3a3]">Mira has not written a plan yet.</p>
              )
            ) : null}
            {tab === "files" ? (
              files.length === 0 ? (
                <p className="text-sm text-[#a3a3a3]">Kai has not written any files yet.</p>
              ) : (
                <div>
                  <div className="mb-3 flex flex-wrap gap-2">
                    {files.map((item) => (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => setSelectedFile(item.path)}
                        className={`rounded-full px-3 py-1 text-xs ${selectedFile === item.path ? "bg-white text-[#121212]" : "border border-[#343434] text-[#a3a3a3]"}`}
                      >
                        {item.path}
                      </button>
                    ))}
                    <a href={`/api/projects/${project.id}/download`} className="rounded-full border border-[#343434] px-3 py-1 text-xs text-[#7eb6ff]">
                      Download zip
                    </a>
                  </div>
                  <pre className="overflow-auto rounded-xl bg-[#0e0e0e] p-3 text-xs leading-5 text-[#d4d4d4]">{file?.html}</pre>
                </div>
              )
            ) : null}
          </div>
          {tab === "chat" ? (
            <form onSubmit={(event) => void onRevise(event)} className="border-t border-[#2a2a2a] p-3">
              <label htmlFor="revision" className="sr-only">
                Ask Kai for a change
              </label>
              <textarea
                id="revision"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Ask Kai for a change"
                disabled={busy || files.length === 0}
                className="min-h-20 w-full resize-none rounded-2xl border border-[#2e2e2e] bg-[#1c1c1c] px-3 py-2 text-sm outline-none placeholder:text-[#6b6b6b] disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={busy || files.length === 0 || draft.trim().length < 2}
                className="mt-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-[#121212] disabled:opacity-40"
              >
                Send
              </button>
            </form>
          ) : null}
        </aside>

        <section className="flex min-h-[70vh] min-w-0 flex-1 flex-col lg:min-h-0">
          <div className="flex flex-wrap items-center gap-2 border-b border-[#2a2a2a] px-3 py-2">
            <button type="button" onClick={() => setDevice("desktop")} className={deviceButton(device === "desktop")}>
              Desktop
            </button>
            <button type="button" onClick={() => setDevice("mobile")} className={deviceButton(device === "mobile")}>
              Mobile
            </button>
            <button type="button" onClick={() => setRefreshKey((value) => value + 1)} className={deviceButton(false)}>
              Refresh
            </button>
            <button type="button" onClick={() => setPage("index.html")} className={deviceButton(false)}>
              Home
            </button>
            <label className="sr-only" htmlFor="page">
              Page
            </label>
            <select
              id="page"
              value={page}
              onChange={(event) => setPage(event.target.value)}
              className="rounded-full border border-[#343434] bg-[#121212] px-3 py-1 text-sm"
            >
              {(plan?.pages ?? files).map((item) => (
                <option key={item.path} value={item.path}>
                  {item.path}
                </option>
              ))}
            </select>
            <a href={previewSrc} target="_blank" rel="noreferrer" className="ml-auto text-sm text-[#7eb6ff]">
              Open in new tab
            </a>
          </div>
          <div className="min-h-0 flex-1 overflow-auto bg-[#0e0e0e] p-4">
            {files.length === 0 ? (
              <div className="flex h-full items-center justify-center px-6 text-center text-sm text-[#a3a3a3]">
                {busy ? workingLabel(pageProgress) : "No preview yet."}
              </div>
            ) : (
              <div className={device === "mobile" ? "mx-auto h-full w-[390px] max-w-full" : "h-full w-full"}>
                {pageProgress?.status === "started" ? (
                  <p className="mb-3 text-sm text-[#a3a3a3]">{pageLog(pageProgress)}</p>
                ) : null}
                <iframe title="Site preview" sandbox="allow-scripts" src={previewSrc} className="h-full min-h-[640px] w-full rounded-xl bg-white" />
              </div>
            )}
          </div>
          <pre className="max-h-28 overflow-auto border-t border-[#2a2a2a] bg-[#101010] px-4 py-3 text-xs leading-5 text-[#a3a3a3]">
            {logs.join("\n") || "Build log"}
          </pre>
        </section>
      </div>
    </div>
  );
}

function fileSignature(version: ProjectDetail["version"]): string {
  return (version?.files ?? []).map((file) => `${file.path}:${file.html.length}`).join("|");
}

function pageLog(progress: PageProgress): string {
  const place = `${progress.index} of ${progress.total}`;
  if (progress.status === "started") return `Kai is writing ${progress.path} (${place}).`;
  if (progress.status === "kept") return `Kai kept ${progress.path} (${place}).`;
  return `Kai wrote ${progress.path} (${place}).`;
}

function workingLabel(progress: PageProgress | null): string {
  if (!progress) return "Kai is preparing the pages.";
  return pageLog(progress);
}

function seedLogs(detail: ProjectDetail): string[] {
  return detail.messages.flatMap((message) => {
    if (message.role === "mira") return ["Mira finished the plan."];
    if (message.role === "kai") return ["Kai finished the pages."];
    return [];
  });
}

function speaker(role: ProjectDetail["messages"][number]["role"]): string {
  if (role === "mira") return "Mira";
  if (role === "kai") return "Kai";
  if (role === "system") return "Orbit";
  return "You";
}

function bubbleClass(role: ProjectDetail["messages"][number]["role"]): string {
  if (role === "user") return "bg-[#1d4ed8]";
  if (role === "system") return "bg-[#2a210f] text-[#f0b429]";
  return "bg-[#1c1c1c]";
}

function deviceButton(active: boolean): string {
  return `rounded-full px-3 py-1 text-sm ${active ? "bg-white text-[#121212]" : "border border-[#343434] text-[#d4d4d4]"}`;
}

async function readSse(response: Response, onEvent: (event: string, data: SseData) => Promise<void> | void) {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";
    for (const chunk of chunks) {
      let event = "message";
      let data = "";
      for (const line of chunk.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      if (!data) continue;
      await onEvent(event, JSON.parse(data) as SseData);
    }
  }
}

import type { PagePlan, SiteFile, SitePlan } from "./types";

const PATH_PATTERN = /^[a-z0-9-]+\.html$/;
const MAX_HTML = 200_000;

export function sanitizeHtml(html: string): string {
  return html
    .replace(/<script\b[^>]*\bsrc\s*=[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<link\b[^>]*>/gi, "")
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, "")
    .replace(/<iframe\b[^>]*\/?>/gi, "")
    .replace(/<object\b[\s\S]*?<\/object>/gi, "")
    .replace(/<embed\b[^>]*\/?>/gi, "")
    .replace(/<base\b[^>]*\/?>/gi, "")
    .replace(/\s(?:href|src)\s*=\s*(['"])\s*javascript:[\s\S]*?\1/gi, "");
}

export function pagePath(parts?: string[]): string {
  if (!parts || parts.length === 0) return "index.html";
  const joined = parts.join("/").replace(/^\/+/, "");
  if (joined.includes("..") || joined.includes("\\")) {
    throw new Error("Invalid path");
  }
  if (joined.endsWith("/")) return `${joined}index.html`;
  if (!joined.includes(".")) return `${joined}.html`;
  return joined;
}

export function assertPlan(value: unknown): SitePlan {
  if (!value || typeof value !== "object") {
    throw new Error("The plan was not valid JSON.");
  }
  const record = value as Record<string, unknown>;
  if (typeof record.title !== "string" || typeof record.audience !== "string" || typeof record.brief !== "string") {
    throw new Error("The plan is missing a title, audience, or brief.");
  }
  if (!Array.isArray(record.pages) || record.pages.length < 1 || record.pages.length > 5) {
    throw new Error("The plan must include 1 to 5 pages.");
  }

  const pages: PagePlan[] = record.pages.map((page, index) => {
    if (!page || typeof page !== "object") {
      throw new Error("A page in the plan was empty.");
    }
    const item = page as Record<string, unknown>;
    const rawPath = typeof item.path === "string" ? item.path.trim().toLowerCase() : "";
    const path = index === 0 && rawPath === "" ? "index.html" : rawPath;
    if (!PATH_PATTERN.test(path)) {
      throw new Error(`Invalid page path: ${rawPath || "(empty)"}`);
    }
    const sections = Array.isArray(item.sections)
      ? item.sections.filter((section): section is string => typeof section === "string" && section.trim().length > 0).slice(0, 8)
      : [];
    if (sections.length === 0) {
      throw new Error(`Page ${path} has no sections.`);
    }
    return {
      path,
      name: clip(item.name, 60) || path.replace(".html", ""),
      title: clip(item.title, 80) || clip(record.title, 80),
      description: clip(item.description, 180),
      sections,
    };
  });

  if (!pages.some((page) => page.path === "index.html")) {
    pages[0] = { ...pages[0], path: "index.html" };
  }
  const seen = new Set<string>();
  for (const page of pages) {
    if (seen.has(page.path)) throw new Error(`Duplicate page: ${page.path}`);
    seen.add(page.path);
  }

  return {
    title: clip(record.title, 80),
    audience: clip(record.audience, 300),
    brief: clip(record.brief, 1200),
    pages,
  };
}

export function assertFiles(value: unknown, plan: SitePlan): { summary: string; files: SiteFile[] } {
  if (!value || typeof value !== "object") {
    throw new Error("The build was not valid JSON.");
  }
  const record = value as Record<string, unknown>;
  if (!Array.isArray(record.files)) {
    throw new Error("The build did not include files.");
  }
  const byPath = new Map<string, string>();
  for (const file of record.files) {
    if (!file || typeof file !== "object") continue;
    const item = file as Record<string, unknown>;
    if (typeof item.path !== "string" || typeof item.html !== "string") continue;
    const path = item.path.trim().toLowerCase();
    if (!PATH_PATTERN.test(path)) continue;
    if (item.html.length > MAX_HTML) {
      throw new Error(`${path} is too large.`);
    }
    if (!/<\s*html[\s>]/i.test(item.html)) {
      throw new Error(`${path} is not a complete HTML document.`);
    }
    byPath.set(path, sanitizeHtml(item.html));
  }

  const files = plan.pages.map((page) => {
    const html = byPath.get(page.path);
    if (!html) throw new Error(`Missing ${page.path}.`);
    return { path: page.path, html };
  });

  return {
    summary: clip(record.summary, 500) || "The site is ready to preview.",
    files,
  };
}

export function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "site"}-${suffix}`;
}

function clip(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

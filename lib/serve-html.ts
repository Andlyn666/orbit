import { pagePath } from "./html";
import type { SiteFile } from "./types";

const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; script-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
};

export function htmlResponse(files: SiteFile[] | null, parts: string[] | undefined, assetBase: string): Response {
  if (!files) return new Response("Not found", { status: 404 });
  let name: string;
  try {
    name = pagePath(parts);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  const file = files.find((item) => item.path === name);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(rewriteRelativeUrls(file.html, assetBase), { headers });
}

function rewriteRelativeUrls(html: string, assetBase: string): string {
  return html.replace(
    /(\s(?:href|src)\s*=\s*)(['"])(?![a-z]+:|#|\/)([^'"]+)\2/gi,
    (_match, prefix: string, quote: string, value: string) => `${prefix}${quote}${assetBase}${value}${quote}`,
  );
}

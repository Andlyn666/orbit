import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { strFromU8, unzipSync } from "fflate";

async function main() {
  process.env.ORBIT_DATA_DIR = await mkdtemp(path.join(tmpdir(), "orbit-verify-"));
  delete process.env.DATABASE_URL;

  const { createProject, getDb, getProjectDetail, getPublishedFiles, publishProject, resetDb } = await import("../lib/db");
  const { versions } = await import("../lib/schema");
  const { generateProject, reviseProject } = await import("../lib/pipeline");
  const { assertPlan, sanitizeHtml } = await import("../lib/html");

  const dirty = `<html><head><script src="https://evil.example/a.js"></script><link rel="stylesheet" href="https://evil.example/a.css"></head><body><a href="javascript:alert(1)">x</a><iframe src="https://evil.example"></iframe><script>console.log("ok")</script></body></html>`;
  const cleaned = sanitizeHtml(dirty);
  assert.equal(cleaned.includes("evil.example"), false);
  assert.equal(cleaned.includes('console.log("ok")'), true);
  assert.throws(() => assertPlan({ title: "A", audience: "B", brief: "C", pages: [] }));

  const id = await createProject("Build a site for Hearth Bike Shop with a visit page and a booking form.");
  const events: string[] = [];
  await generateProject(id, (event) => events.push(event), fakeComplete);
  let detail = await getProjectDetail(id);
  assert.equal(detail?.project.status, "ready");
  assert.equal(detail?.project.title, "Hearth Bike Shop");
  assert.equal(detail?.version?.files.length, 2);
  assert.equal(detail?.messages.some((message) => message.role === "mira"), true);
  assert.equal(detail?.messages.some((message) => message.role === "kai"), true);
  assert.equal(events.includes("done"), true);
  assert.equal(events.includes("page"), true);

  await resetDb();
  detail = await getProjectDetail(id);
  assert.match(detail?.version?.files[0]?.html ?? "", /Repair, tune, ride/);

  await reviseProject(id, "Change the home headline to Updated headline.", () => undefined, fakeComplete);
  await resetDb();
  detail = await getProjectDetail(id);
  assert.match(detail?.version?.files[0]?.html ?? "", /Updated headline/);
  assert.equal(detail?.project.status, "ready");

  const { db } = await getDb();
  const stored = await db.select().from(versions).where(eq(versions.projectId, id));
  assert.equal(stored.length, 2);

  await publishProject(id, detail!.version!.id, "hearth-bike");
  const published = await getPublishedFiles("hearth-bike");
  assert.match(published?.[0]?.html ?? "", /Updated headline/);

  const { zipFiles } = await import("../lib/zip");
  const unpacked = unzipSync(zipFiles(detail!.version!.files));
  assert.match(strFromU8(unpacked["index.html"]), /Updated headline/);
  assert.match(strFromU8(unpacked["visit.html"]), /Tuesday to Saturday/);

  await resetDb();
  const reopened = await getPublishedFiles("hearth-bike");
  assert.equal(reopened?.length, 2);

  await resetDb();
  await rm(process.env.ORBIT_DATA_DIR, { recursive: true, force: true });
  console.log("verify ok");
}

function page(title: string, body: string, href: string) {
  return `<!doctype html><html><head><title>${title}</title><meta name="description" content="${title}"><style>body{font-family:sans-serif;margin:0}main{padding:24px}a{color:#1d4ed8}</style></head><body><main><h1>${body}</h1><a href="${href}">Next</a><form onsubmit="event.preventDefault();this.querySelector('p').hidden=false"><input name="name" aria-label="Name"><button>Send</button><p hidden>Thanks, we received that.</p></form></main></body></html>`;
}

function fakeComplete(messages: { role: string; content: string }[]): Promise<string> {
  const system = messages[0]?.content ?? "";
  const user = messages[1]?.content ?? "";
  if (system.includes("Mira")) {
    return Promise.resolve(
      JSON.stringify({
        title: "Hearth Bike Shop",
        audience: "Neighbors who ride",
        brief: "A repair shop site with services and a visit page.",
        pages: [
          {
            path: "index.html",
            name: "Home",
            title: "Hearth Bike Shop",
            description: "Neighborhood repair",
            sections: ["Hero", "Services"],
          },
          {
            path: "visit.html",
            name: "Visit",
            title: "Visit Hearth",
            description: "Hours and address",
            sections: ["Hours", "Form"],
          },
        ],
      }),
    );
  }
  const headline = user.includes("Change requested") ? "Updated headline" : "Repair, tune, ride";
  return Promise.resolve(
    JSON.stringify({
      summary: headline === "Updated headline" ? "Updated the headline." : "Built the shop site.",
      files: [
        { path: "index.html", html: page("Hearth Bike Shop", headline, "visit.html") },
        { path: "visit.html", html: page("Visit Hearth", "Tuesday to Saturday", "index.html") },
      ],
    }),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

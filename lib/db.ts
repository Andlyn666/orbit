import { desc, eq } from "drizzle-orm";
import fs from "fs";
import path from "path";
import { log } from "./log";
import { messages, projects, versions } from "./schema";
import type { ChatMessage, ProjectDetail, ProjectStatus, ProjectSummary, SiteFile, SitePlan, VersionSnapshot } from "./types";

const SCHEMA_SQL = [
  `CREATE TABLE IF NOT EXISTS projects (
    id text PRIMARY KEY,
    title text NOT NULL,
    prompt text NOT NULL,
    status text NOT NULL,
    published_slug text UNIQUE,
    published_version_id text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS versions (
    id text PRIMARY KEY,
    project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    plan jsonb,
    files jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS messages (
    id text PRIMARY KEY,
    project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    role text NOT NULL,
    content text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
];

type OrbitDb = {
  insert: typeof import("drizzle-orm/node-postgres").NodePgDatabase.prototype.insert;
  select: typeof import("drizzle-orm/node-postgres").NodePgDatabase.prototype.select;
  update: typeof import("drizzle-orm/node-postgres").NodePgDatabase.prototype.update;
};

type Handle = {
  db: OrbitDb;
  close: () => Promise<void>;
};

const globalForDb = globalThis as unknown as { orbitDb?: Promise<Handle> };

export function getDb(): Promise<Handle> {
  if (!globalForDb.orbitDb) globalForDb.orbitDb = openDb();
  return globalForDb.orbitDb;
}

export async function resetDb(): Promise<void> {
  const current = globalForDb.orbitDb;
  globalForDb.orbitDb = undefined;
  if (!current) return;
  const handle = await current;
  await handle.close();
}

async function openDb(): Promise<Handle> {
  if (process.env.VERCEL && !process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required on Vercel.");
  }

  if (process.env.DATABASE_URL) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
    for (const statement of SCHEMA_SQL) await pool.query(statement);
    log("info", "db.open", { driver: "postgres" });
    return {
      db: drizzle(pool) as unknown as OrbitDb,
      close: () => pool.end(),
    };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const dataDir = process.env.ORBIT_DATA_DIR || path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  await client.waitReady;
  for (const statement of SCHEMA_SQL) await client.exec(statement);
  log("info", "db.open", { driver: "pglite" });
  return {
    db: drizzle(client) as unknown as OrbitDb,
    close: () => client.close(),
  };
}

export async function createProject(prompt: string): Promise<string> {
  const { db } = await getDb();
  const id = crypto.randomUUID();
  const title = prompt.trim().slice(0, 60);
  const now = new Date();
  await db.insert(projects).values({
    id,
    title,
    prompt: prompt.trim(),
    status: "draft",
    createdAt: now,
    updatedAt: now,
  });
  await addMessage(id, "user", prompt.trim());
  return id;
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const { db } = await getDb();
  const rows = await db.select().from(projects).orderBy(desc(projects.updatedAt));
  return rows.map(toSummary);
}

export async function getProjectDetail(id: string): Promise<ProjectDetail | null> {
  const { db } = await getDb();
  const [project] = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  if (!project) return null;
  const [version] = await db
    .select()
    .from(versions)
    .where(eq(versions.projectId, id))
    .orderBy(desc(versions.createdAt))
    .limit(1);
  const messageRows = await db.select().from(messages).where(eq(messages.projectId, id)).orderBy(messages.createdAt);
  return {
    project: toSummary(project),
    version: version ? toVersion(version) : null,
    messages: messageRows.map(toMessage),
  };
}

export async function setProjectStatus(id: string, status: ProjectStatus, title?: string): Promise<void> {
  const { db } = await getDb();
  await db
    .update(projects)
    .set({ status, updatedAt: new Date(), ...(title ? { title } : {}) })
    .where(eq(projects.id, id));
}

export async function insertVersion(projectId: string, plan: SitePlan | null, files: SiteFile[]): Promise<string> {
  const { db } = await getDb();
  const id = crypto.randomUUID();
  await db.insert(versions).values({
    id,
    projectId,
    plan,
    files,
    createdAt: new Date(),
  });
  await db.update(projects).set({ updatedAt: new Date() }).where(eq(projects.id, projectId));
  return id;
}

export async function updateVersionFiles(versionId: string, files: SiteFile[]): Promise<void> {
  const { db } = await getDb();
  await db.update(versions).set({ files }).where(eq(versions.id, versionId));
}

export async function addMessage(projectId: string, role: ChatMessage["role"], content: string): Promise<void> {
  const { db } = await getDb();
  await db.insert(messages).values({
    id: crypto.randomUUID(),
    projectId,
    role,
    content,
    createdAt: new Date(),
  });
}

export async function publishProject(projectId: string, versionId: string, slug: string): Promise<void> {
  const { db } = await getDb();
  await db
    .update(projects)
    .set({
      publishedSlug: slug,
      publishedVersionId: versionId,
      updatedAt: new Date(),
    })
    .where(eq(projects.id, projectId));
}

export async function getPublishedFiles(slug: string): Promise<SiteFile[] | null> {
  const { db } = await getDb();
  const [project] = await db.select().from(projects).where(eq(projects.publishedSlug, slug)).limit(1);
  if (!project?.publishedVersionId) return null;
  const [version] = await db.select().from(versions).where(eq(versions.id, project.publishedVersionId)).limit(1);
  return version ? normalizeFiles(version.files) : null;
}

export async function getPreviewFiles(projectId: string): Promise<SiteFile[] | null> {
  const detail = await getProjectDetail(projectId);
  return detail?.version?.files ?? null;
}

function toSummary(row: typeof projects.$inferSelect): ProjectSummary {
  return {
    id: row.id,
    title: row.title,
    prompt: row.prompt,
    status: row.status as ProjectStatus,
    publishedSlug: row.publishedSlug,
    publishedVersionId: row.publishedVersionId,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function toVersion(row: typeof versions.$inferSelect): VersionSnapshot {
  return {
    id: row.id,
    plan: normalizePlan(row.plan),
    files: normalizeFiles(row.files),
    createdAt: toIso(row.createdAt),
  };
}

function toMessage(row: typeof messages.$inferSelect): ChatMessage {
  return {
    id: row.id,
    role: row.role as ChatMessage["role"],
    content: row.content,
    createdAt: toIso(row.createdAt),
  };
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function normalizePlan(value: unknown): SitePlan | null {
  if (!value) return null;
  if (typeof value === "string") return JSON.parse(value) as SitePlan;
  return value as SitePlan;
}

function normalizeFiles(value: unknown): SiteFile[] {
  const parsed = typeof value === "string" ? JSON.parse(value) : value;
  return Array.isArray(parsed) ? (parsed as SiteFile[]) : [];
}

import { Header } from "@/components/Header";
import { listProjects } from "@/lib/db";
import { statusLabel } from "@/lib/labels";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function StudioPage() {
  const projects = await listProjects();

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-5xl px-6 py-16">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl font-semibold tracking-tight">Studio</h1>
            <p className="mt-3 text-[#a3a3a3]">Every saved project on this deployment. Open one to restore the chat, plan, and preview.</p>
          </div>
          <Link href="/" className="rounded-full bg-[#3b82f6] px-4 py-2 text-sm font-medium">
            New site
          </Link>
        </div>

        {projects.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-[#343434] p-8 text-[#a3a3a3]">
            No projects yet. Describe a site on the home page or start from a template.
          </div>
        ) : (
          <ul className="mt-10 divide-y divide-[#2a2a2a] border-y border-[#2a2a2a]">
            {projects.map((project) => (
              <li key={project.id} className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <Link href={`/studio/${project.id}`} className="text-lg font-medium hover:underline">
                    {project.title}
                  </Link>
                  <p className="mt-1 text-sm text-[#a3a3a3]">
                    {statusLabel(project.status)} · Updated {new Date(project.updatedAt).toLocaleString()}
                  </p>
                </div>
                {project.publishedSlug ? (
                  <Link href={`/p/${project.publishedSlug}`} className="text-sm text-[#7eb6ff] hover:underline">
                    /p/{project.publishedSlug}
                  </Link>
                ) : (
                  <span className="text-sm text-[#6b6b6b]">Not published</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}

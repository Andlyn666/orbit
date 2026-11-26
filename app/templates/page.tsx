import { Header } from "@/components/Header";
import { TemplateButton } from "@/components/TemplateButton";
import { templates } from "@/lib/templates";

export default function TemplatesPage() {
  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-5xl px-6 py-16">
        <h1 className="text-4xl font-semibold tracking-tight">Templates</h1>
        <p className="mt-3 max-w-2xl text-[#a3a3a3]">
          Each template is a brief. Orbit starts a project with that text and runs Mira and Kai from there.
        </p>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {templates.map((template) => (
            <article key={template.id} className="flex flex-col rounded-2xl border border-[#2a2a2a] bg-[#1c1c1c] p-5">
              <h2 className="text-xl font-semibold">{template.name}</h2>
              <p className="mt-2 text-[#a3a3a3]">{template.blurb}</p>
              <p className="mt-4 flex-1 text-sm leading-6 text-[#d4d4d4]">{template.prompt}</p>
              <div className="mt-5">
                <TemplateButton prompt={template.prompt} />
              </div>
            </article>
          ))}
        </div>
      </main>
    </div>
  );
}

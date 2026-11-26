import { Header } from "@/components/Header";

export default function AgentsPage() {
  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-5xl px-6 py-16">
        <p className="text-sm text-[#7eb6ff]">Two roles</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">A planner and a builder</h1>
        <p className="mt-4 max-w-2xl text-lg text-[#a3a3a3]">
          Orbit keeps the team small. Mira decides what the site is. Kai turns that plan into pages. A revision goes straight back to Kai.
        </p>

        <ol className="mt-10 grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-center">
          <li className="rounded-2xl border border-[#2a2a2a] bg-[#1c1c1c] p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f5c16c] font-semibold text-[#121212]">M</div>
            <h2 className="mt-4 text-2xl font-semibold">Mira, Planner</h2>
            <p className="mt-2 text-[#a3a3a3]">
              One pass over your prompt. She returns the audience, a short brief, and a blueprint of three to five pages with titles and sections.
            </p>
          </li>
          <li className="hidden text-center text-2xl text-[#5a5a5a] md:block" aria-hidden>
            →
          </li>
          <li className="rounded-2xl border border-[#2a2a2a] bg-[#1c1c1c] p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#7eb6ff] font-semibold text-[#121212]">K</div>
            <h2 className="mt-4 text-2xl font-semibold">Kai, Builder</h2>
            <p className="mt-2 text-[#a3a3a3]">
              One pass over the blueprint. He writes the HTML, including titles, descriptions, and headings. Later changes call Kai only.
            </p>
          </li>
        </ol>
      </main>
    </div>
  );
}

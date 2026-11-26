import { Header } from "@/components/Header";
import { PromptForm } from "@/components/PromptForm";

const faqs = [
  [
    "What is Orbit?",
    "Orbit is a small website studio. You describe a site, Mira writes a page plan, and Kai builds static pages you can preview and publish.",
  ],
  [
    "What gets built?",
    "A multi-page static website with layout, copy, and simple on-page forms. The generated site does not have its own database, accounts, or checkout.",
  ],
  [
    "Do I need an account?",
    "No. This demo has no signup. Every project is saved in one shared studio.",
  ],
  [
    "Can I change a page later?",
    "Yes. Ask Kai for a change in the project chat, check the preview, and publish again to update the live link.",
  ],
  [
    "Where does the data live?",
    "Projects, plans, chat, and files are stored in Postgres. A published link keeps serving the version you last published until you publish again.",
  ],
];

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-5xl px-6 pb-24">
        <section className="pt-16 text-center sm:pt-24">
          <div className="mb-8 flex items-center justify-center gap-6">
            <Agent name="Mira" role="Planner" initial="M" color="#f5c16c" />
            <Agent name="Kai" role="Builder" initial="K" color="#7eb6ff" />
          </div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">Turn an idea into a site you can publish</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-[#a3a3a3]">
            Mira plans the pages. Kai builds them. You revise in chat and publish a link.
          </p>
          <div className="mx-auto mt-10 max-w-3xl text-left">
            <PromptForm />
          </div>
        </section>

        <section className="mt-24">
          <h2 className="text-3xl font-semibold tracking-tight">What can Orbit build?</h2>
          <p className="mt-3 max-w-2xl text-[#a3a3a3]">
            Marketing pages, local shops, portfolios, courses, catalogs, and event sites. Each result is a small static site you can open immediately.
          </p>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <PreviewCard label="SaaS landing" kicker="Northstar" title="Weekly goals, without the noise" tint="#1d4ed8" />
            <PreviewCard label="Local service" kicker="Hearth" title="Repair, tune, and ride home" tint="#b45309" />
            <PreviewCard label="Portfolio" kicker="Elena Voss" title="Selected product work" tint="#0f766e" />
          </div>
        </section>

        <section id="product" className="mt-24 scroll-mt-24">
          <h2 className="text-3xl font-semibold tracking-tight">Plan, build, publish</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <Step n="01" title="Mira writes the plan" body="A short brief, the audience, and three to five pages with the sections each one needs." />
            <Step n="02" title="Kai builds the pages" body="Static HTML you can preview on a desktop or a phone, then ask to change in chat." />
            <Step n="03" title="You publish a link" body="The current version gets a public URL. Later edits stay private until you publish again." />
          </div>
        </section>

        <section className="mt-24">
          <h2 className="text-3xl font-semibold tracking-tight">Questions</h2>
          <div className="mt-6 divide-y divide-[#2a2a2a] border-y border-[#2a2a2a]">
            {faqs.map(([question, answer]) => (
              <details key={question} className="group py-4">
                <summary className="cursor-pointer list-none text-lg font-medium">{question}</summary>
                <p className="mt-3 max-w-3xl text-[#a3a3a3]">{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

function Agent({ name, role, initial, color }: { name: string; role: string; initial: string; color: string }) {
  return (
    <div className="text-center">
      <div
        className="mx-auto flex h-14 w-14 items-center justify-center rounded-full text-lg font-semibold text-[#121212]"
        style={{ background: color }}
      >
        {initial}
      </div>
      <div className="mt-2 text-sm font-medium">{name}</div>
      <div className="text-xs text-[#a3a3a3]">{role}</div>
    </div>
  );
}

function PreviewCard({ label, kicker, title, tint }: { label: string; kicker: string; title: string; tint: string }) {
  return (
    <article className="overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#1c1c1c]">
      <div className="flex items-center gap-2 border-b border-[#2a2a2a] px-3 py-2 text-xs text-[#a3a3a3]">
        <span className="h-2 w-2 rounded-full bg-[#3a3a3a]" />
        <span className="h-2 w-2 rounded-full bg-[#3a3a3a]" />
        <span className="h-2 w-2 rounded-full bg-[#3a3a3a]" />
        <span className="ml-2">{label}</span>
      </div>
      <div className="p-4">
        <div className="rounded-xl p-4 text-white" style={{ background: tint }}>
          <p className="text-xs uppercase tracking-wider text-white/80">{kicker}</p>
          <p className="mt-3 text-xl font-semibold leading-tight">{title}</p>
        </div>
        <div className="mt-3 space-y-2">
          <div className="h-2 w-4/5 rounded bg-[#2a2a2a]" />
          <div className="h-2 w-3/5 rounded bg-[#2a2a2a]" />
        </div>
      </div>
    </article>
  );
}

function Step({ n, title, body }: { n: string; title: string; body: string }) {
  return (
    <article className="rounded-2xl border border-[#2a2a2a] bg-[#1c1c1c] p-5">
      <p className="text-sm text-[#7eb6ff]">{n}</p>
      <h3 className="mt-3 text-xl font-semibold">{title}</h3>
      <p className="mt-2 text-[#a3a3a3]">{body}</p>
    </article>
  );
}

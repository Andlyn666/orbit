"use client";

import { examples } from "@/lib/templates";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

export function PromptForm() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function start(nextPrompt: string) {
    const text = nextPrompt.trim();
    if (text.length < 8) {
      setError("Describe the site in a bit more detail.");
      return;
    }
    setPending(true);
    setError("");
    const response = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: text }),
    });
    const data = (await response.json()) as { id?: string; error?: string };
    if (!response.ok || !data.id) {
      setError(data.error || "Could not start the project.");
      setPending(false);
      return;
    }
    router.push(`/studio/${data.id}`);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void start(prompt);
  }

  return (
    <form onSubmit={onSubmit} className="rounded-3xl border border-[#2e2e2e] bg-[#1c1c1c] p-4 shadow-[0_20px_80px_rgba(0,0,0,0.25)]">
      <label htmlFor="idea" className="sr-only">
        Tell Orbit what you want to build
      </label>
      <textarea
        id="idea"
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
            event.preventDefault();
            void start(prompt);
          }
        }}
        placeholder="Tell Orbit what you want to build"
        className="min-h-32 w-full resize-none bg-transparent text-base outline-none placeholder:text-[#6b6b6b]"
      />
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {examples.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => setPrompt(example)}
              className="rounded-full border border-[#343434] px-3 py-1 text-left text-xs text-[#a3a3a3] hover:border-[#5a5a5a] hover:text-white"
            >
              {example}
            </button>
          ))}
        </div>
        <button
          type="submit"
          disabled={pending}
          className="shrink-0 rounded-full bg-[#3b82f6] px-5 py-2.5 font-medium text-white disabled:opacity-60"
        >
          {pending ? "Starting" : "Start"}
        </button>
      </div>
      {error ? <p className="mt-3 text-sm text-[#f0b429]">{error}</p> : null}
    </form>
  );
}

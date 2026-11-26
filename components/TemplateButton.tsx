"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function TemplateButton({ prompt }: { prompt: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    setPending(true);
    setError("");
    const response = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    });
    const data = (await response.json()) as { id?: string; error?: string };
    if (!response.ok || !data.id) {
      setError(data.error || "Could not start the project.");
      setPending(false);
      return;
    }
    router.push(`/studio/${data.id}`);
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => void start()}
        disabled={pending}
        className="rounded-full bg-[#3b82f6] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
      >
        {pending ? "Starting" : "Use this brief"}
      </button>
      {error ? <p className="mt-2 text-sm text-[#f0b429]">{error}</p> : null}
    </div>
  );
}

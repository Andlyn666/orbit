"use client";

export default function StudioError({ error }: { error: Error }) {
  return (
    <main className="mx-auto max-w-xl px-6 py-24">
      <h1 className="text-2xl font-semibold">The studio could not open its database</h1>
      <p className="mt-3 text-[#a3a3a3]">{error.message}</p>
    </main>
  );
}

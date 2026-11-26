import { Header } from "@/components/Header";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-xl px-6 py-24">
        <h1 className="text-3xl font-semibold">That page is not here</h1>
        <Link href="/" className="mt-6 inline-block text-[#7eb6ff]">
          Back home
        </Link>
      </main>
    </div>
  );
}

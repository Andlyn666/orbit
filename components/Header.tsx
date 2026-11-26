"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/#product", label: "Product", match: "/" },
  { href: "/agents", label: "Agents", match: "/agents" },
  { href: "/templates", label: "Templates", match: "/templates" },
  { href: "/studio", label: "Studio", match: "/studio" },
];

export function Header() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-20 border-b border-[#2a2a2a] bg-[#121212]/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-4">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="h-3 w-3 rounded-full bg-[#3b82f6]" />
          Orbit
        </Link>
        <nav className="flex flex-wrap items-center justify-end gap-1 rounded-full border border-[#2e2e2e] bg-[#1c1c1c] p-1 text-sm text-[#d4d4d4]">
          {links.map((link) => {
            const active = link.match === "/" ? pathname === "/" : pathname.startsWith(link.match);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-full px-3 py-1.5 ${active ? "bg-white text-[#121212]" : "hover:text-white"}`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

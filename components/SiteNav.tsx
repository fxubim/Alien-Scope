"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/", "Screener"],
  ["/leaderboard", "Leaderboard wallet"],
  ["/sinyal", "Sinyal koin"],
] as const;

export default function SiteNav() {
  const path = usePathname();
  return (
    <nav aria-label="Halaman utama" className="border-b border-line bg-canvas/80">
      <ul className="mx-auto flex max-w-[1500px] gap-1 overflow-x-auto px-3 sm:px-6">
        {LINKS.map(([href, label]) => {
          const on = path === href;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={on ? "page" : undefined}
                className={`block whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition-colors ${on ? "border-brand text-ink" : "border-transparent text-ink-2 hover:text-ink"}`}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

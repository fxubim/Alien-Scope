"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/", "Screener", ""],
  ["/sinyal", "Sinyal", " koin"],
  ["/leaderboard", "Leaderboard", " wallet"],
] as const;

export default function SiteNav() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur-md">
      <nav aria-label="Halaman utama" className="mx-auto flex max-w-[1500px] items-center gap-2 px-3 sm:gap-6 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2 py-2.5 text-[15px] font-semibold text-ink">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={26} height={26} className="h-[26px] w-[26px]" />
          <span className="hidden sm:inline">Alien Scope</span>
        </Link>
        <ul className="flex min-w-0 gap-0.5 overflow-x-auto [scrollbar-width:none]">
          {LINKS.map(([href, label, more]) => {
            const on = path === href;
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={on ? "page" : undefined}
                  className={`block border-b-2 px-2.5 py-3.5 text-[15px] whitespace-nowrap transition-colors sm:px-3 ${on ? "border-brand font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink"}`}
                >
                  {label}
                  <span className="hidden sm:inline">{more}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}

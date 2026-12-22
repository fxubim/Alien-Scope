"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ago } from "@/lib/format";

/** "Diperbarui x menit lalu", and re-reads the page's data every minute while the tab is visible. */
export default function AutoRefresh({ t }: { t: number }) {
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const a = setInterval(() => setNow(Date.now()), 10_000);
    const b = setInterval(() => document.visibilityState === "visible" && router.refresh(), 60_000);
    return () => [a, b].forEach(clearInterval);
  }, [router]);
  const late = now !== null && now - t > 45 * 60_000;
  return (
    <p className={`text-sm ${late ? "text-warn" : "text-muted"}`}>
      Diperbarui {now === null ? "tiap ±15 menit" : ago(t, now)}
      {late ? ". Robot sedang tertunda, angka di bawah bisa sudah berubah." : ""}
    </p>
  );
}

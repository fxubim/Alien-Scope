import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Halaman tidak ditemukan" };

export default function NotFound() {
  return (
    <main className="mx-auto max-w-[1500px] px-3 py-16 sm:px-6">
      <h1 className="text-xl font-semibold text-ink sm:text-2xl">Halaman tidak ditemukan</h1>
      <p className="mt-2 text-sm">Alamatnya salah atau halamannya sudah dipindah.</p>
      <Link href="/" className="mt-4 inline-block text-sm text-brand hover:underline">
        Buka screener
      </Link>
    </main>
  );
}

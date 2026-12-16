import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Crypto Screener Live — sinyal Buy/Sell 10.000 koin",
  description: "Screener crypto live 24/7: ribuan koin dan token DEX semua chain dengan sinyal teknikal otomatis.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
